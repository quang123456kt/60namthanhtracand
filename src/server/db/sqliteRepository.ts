import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import type {
  AccountStatus,
  ApprovalDecision,
  ApprovalRecord,
  AuditLogRecord,
  CaseAssignmentRecord,
  CaseAttachmentRecord,
  CaseCategoryRecord,
  CaseHistoryRecord,
  CaseLifecycleStatus,
  CaseMessageRecord,
  CaseRecord,
  CaseResponseRecord,
  DepartmentRecord,
  InternalNoteRecord,
  NotificationRecord,
  OperationalPetitionType,
  RoleCode,
  SatisfactionRatingRecord,
  ScanStatus,
  SiteMediaOverrideRecord,
  StaffAssignmentAuditItem,
  StaffTransferRecord,
  SystemSettingRecord,
  TeamOrgCard,
  TeamStatsRow,
  UserAuthRecord,
  UserPublicRecord,
} from '../types.ts';
import { computeDueDateIso, computeSlaBadge, ROLE_LABELS, ROLE_PERMISSIONS } from '../workflow.ts';
import { generateUnpredictableCaseCode, hashToken } from '../security.ts';
import {
  COMMUNE_COMMAND_TEAM,
  COMMUNE_POLICE_DEPT_ID,
  COMMUNE_WORK_TEAMS,
  computeDateRangeForPeriod,
  getWorkTeamName,
  isFiveOperationalTeamCode,
  isTeamLeaderPosition,
} from '../organization.ts';
import { Nd273Store } from './nd273Store.ts';

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  return crypto.randomUUID();
}

const REQUIRED_CORE_TABLES = [
  'roles',
  'permissions',
  'departments',
  'users',
  'citizen_profiles',
  'staff_profiles',
  'case_categories',
  'legal_documents',
  'cases',
  'case_attachments',
  'case_assignments',
  'case_history',
  'case_messages',
  'internal_notes',
  'case_responses',
  'approvals',
  'notifications',
  'satisfaction_ratings',
  'audit_logs',
  'system_settings',
];

export class SqliteRepository {
  public readonly dbPath: string;
  private db: DatabaseSync;
  public nd273: Nd273Store;

  constructor(dbPath: string) {
    this.dbPath = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.db = this.openDatabase(this.dbPath);
    this.initSchema();
    this.runMigrations();
    this.seedMasterData();
    this.nd273 = new Nd273Store(this.db);
  }

  private openDatabase(filePath: string): DatabaseSync {
    const db = new DatabaseSync(filePath);
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
    return db;
  }

  public changeCount(): number {
    return (this.db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
  }

  public close(): void {
    try {
      this.db.close();
    } catch {
      // ignore close errors
    }
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS roles (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS permissions (
        code TEXT PRIMARY KEY,
        module TEXT NOT NULL,
        description TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS role_permissions (
        role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
        permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
        PRIMARY KEY (role_code, permission_code)
      );

      CREATE TABLE IF NOT EXISTS departments (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        level TEXT NOT NULL,
        parent_id TEXT NULL REFERENCES departments(id),
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        email TEXT NULL UNIQUE,
        phone TEXT NULL,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role_code TEXT NOT NULL REFERENCES roles(code),
        department_id TEXT NULL REFERENCES departments(id),
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED', 'PENDING_VERIFY')),
        mfa_enabled INTEGER NOT NULL DEFAULT 0,
        mfa_secret_enc TEXT NULL,
        failed_login_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until TEXT NULL,
        must_change_password INTEGER NOT NULL DEFAULT 0,
        last_login_at TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS citizen_profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        masked_cccd TEXT NULL,
        contact_address TEXT NULL,
        ward_province TEXT NULL,
        otp_verified_at TEXT NULL,
        preferred_channel TEXT NOT NULL DEFAULT 'PORTAL',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS staff_profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        badge_number TEXT NOT NULL UNIQUE,
        rank_title TEXT NOT NULL,
        position_title TEXT NOT NULL,
        department_id TEXT NOT NULL REFERENCES departments(id),
        can_sign_digital INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS case_categories (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        petition_type TEXT NOT NULL CHECK (petition_type IN ('Phản ánh', 'Kiến nghị', 'Khiếu nại', 'Tố cáo')),
        name TEXT NOT NULL,
        legal_basis TEXT NOT NULL,
        default_sla_days INTEGER NOT NULL,
        online_enabled INTEGER NOT NULL DEFAULT 1,
        requires_formal_approval INTEGER NOT NULL DEFAULT 0,
        default_department_id TEXT NULL REFERENCES departments(id),
        description TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS legal_documents (
        id TEXT PRIMARY KEY,
        doc_number TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        issuer TEXT NOT NULL,
        issued_date TEXT NULL,
        effective_date TEXT NULL,
        legal_status TEXT NOT NULL,
        applied_scope TEXT NOT NULL,
        official_url TEXT NULL,
        last_verified_date TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cases (
        id TEXT PRIMARY KEY,
        case_code TEXT NOT NULL UNIQUE,
        citizen_user_id TEXT NOT NULL REFERENCES users(id),
        category_id TEXT NOT NULL REFERENCES case_categories(id),
        petition_type TEXT NOT NULL CHECK (petition_type IN ('Phản ánh', 'Kiến nghị', 'Khiếu nại', 'Tố cáo')),
        domain_name TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        request_text TEXT NOT NULL,
        occurred_at_text TEXT NOT NULL DEFAULT '',
        location_text TEXT NOT NULL,
        related_party TEXT NOT NULL DEFAULT '',
        sender_name_snapshot TEXT NOT NULL,
        sender_phone_snapshot TEXT NOT NULL DEFAULT '',
        sender_email_snapshot TEXT NOT NULL DEFAULT '',
        sender_address_snapshot TEXT NOT NULL DEFAULT '',
        is_anonymous_protected INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('NHAP', 'DA_GUI', 'CHO_BO_SUNG', 'DA_TIEP_NHAN', 'DANG_XU_LY', 'CHO_PHE_DUYET', 'YEU_CAU_CHINH_SUA', 'DA_CO_KET_QUA', 'HOAN_THANH', 'CHUYEN_CO_QUAN_THAM_QUYEN')),
        priority TEXT NOT NULL DEFAULT 'BINH_THUONG' CHECK (priority IN ('BINH_THUONG', 'UU_TIEN', 'KHAN')),
        current_department_id TEXT NULL REFERENCES departments(id),
        assigned_staff_id TEXT NULL REFERENCES users(id),
        submitted_at TEXT NULL,
        received_at TEXT NULL,
        due_at TEXT NULL,
        completed_at TEXT NULL,
        citizen_viewed_at TEXT NULL,
        ai_summary_hint TEXT NULL,
        duplicate_hint_code TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS case_attachments (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        uploaded_by TEXT NOT NULL REFERENCES users(id),
        owner_scope TEXT NOT NULL CHECK (owner_scope IN ('CITIZEN_SUBMISSION', 'CITIZEN_SUPPLEMENT', 'OFFICER_RESPONSE')),
        original_filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        sha256_hash TEXT NOT NULL,
        storage_rel_path TEXT NOT NULL UNIQUE,
        encryption_iv TEXT NOT NULL,
        encryption_tag TEXT NOT NULL,
        scan_status TEXT NOT NULL DEFAULT 'CLEAN' CHECK (scan_status IN ('PENDING', 'CLEAN', 'QUARANTINED')),
        is_public_to_citizen INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS case_assignments (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        department_id TEXT NOT NULL REFERENCES departments(id),
        primary_staff_id TEXT NOT NULL REFERENCES users(id),
        co_handler_staff_id TEXT NULL REFERENCES users(id),
        assigned_by TEXT NOT NULL REFERENCES users(id),
        directive_note TEXT NOT NULL DEFAULT '',
        due_at TEXT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS case_history (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        from_status TEXT NULL,
        to_status TEXT NOT NULL,
        actor_user_id TEXT NOT NULL REFERENCES users(id),
        actor_role TEXT NOT NULL,
        department_name TEXT NOT NULL DEFAULT '',
        public_summary TEXT NOT NULL,
        internal_detail TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS case_messages (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        sender_user_id TEXT NOT NULL REFERENCES users(id),
        sender_role TEXT NOT NULL,
        sender_display_label TEXT NOT NULL,
        message_type TEXT NOT NULL DEFAULT 'MESSAGE' CHECK (message_type IN ('MESSAGE', 'SUPPLEMENT_REQUEST', 'SUPPLEMENT_REPLY')),
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS internal_notes (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        author_user_id TEXT NOT NULL REFERENCES users(id),
        note_text TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS case_responses (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        version_no INTEGER NOT NULL DEFAULT 1,
        drafted_by TEXT NOT NULL REFERENCES users(id),
        legal_basis_text TEXT NOT NULL DEFAULT '',
        response_title TEXT NOT NULL,
        response_body TEXT NOT NULL,
        attachment_id TEXT NULL REFERENCES case_attachments(id),
        signature_mode TEXT NOT NULL DEFAULT 'WEB_APPROVAL' CHECK (signature_mode IN ('WEB_APPROVAL', 'DIGITAL_SIGNATURE')),
        is_published_to_citizen INTEGER NOT NULL DEFAULT 0,
        published_at TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS approvals (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        response_id TEXT NOT NULL REFERENCES case_responses(id) ON DELETE CASCADE,
        submitted_by TEXT NOT NULL REFERENCES users(id),
        reviewer_id TEXT NULL REFERENCES users(id),
        decision TEXT NOT NULL DEFAULT 'PENDING' CHECK (decision IN ('PENDING', 'APPROVED', 'REVISION_REQUESTED', 'REJECTED')),
        decision_note TEXT NOT NULL DEFAULT '',
        signature_mode TEXT NOT NULL DEFAULT 'WEB_APPROVAL' CHECK (signature_mode IN ('WEB_APPROVAL', 'DIGITAL_SIGNATURE')),
        reviewed_at TEXT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_id TEXT NULL REFERENCES cases(id) ON DELETE CASCADE,
        case_code TEXT NULL,
        channel TEXT NOT NULL DEFAULT 'WEB' CHECK (channel IN ('WEB', 'EMAIL_HOOK', 'SMS_HOOK')),
        title TEXT NOT NULL,
        message_preview TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        read_at TEXT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS satisfaction_ratings (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL UNIQUE REFERENCES cases(id) ON DELETE CASCADE,
        citizen_user_id TEXT NOT NULL REFERENCES users(id),
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_user_id TEXT NULL REFERENCES users(id),
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        ip_address TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT '',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS system_settings (
        setting_key TEXT PRIMARY KEY,
        setting_value TEXT NOT NULL,
        value_type TEXT NOT NULL DEFAULT 'string',
        description TEXT NOT NULL DEFAULT '',
        updated_by TEXT NULL REFERENCES users(id),
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        revoked_at TEXT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS otp_challenges (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL,
        purpose TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        verified_at TEXT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS idempotency_keys (
        idem_key TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cases_citizen ON cases(citizen_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_cases_status_due ON cases(status, due_at);
      CREATE INDEX IF NOT EXISTS idx_cases_dept_staff ON cases(current_department_id, assigned_staff_id);
      CREATE INDEX IF NOT EXISTS idx_case_history_case ON case_history(case_id, created_at ASC);
      CREATE INDEX IF NOT EXISTS idx_case_messages_case ON case_messages(case_id, created_at ASC);
      CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC, action);
    `);
  }

  private getTableColumns(tableName: string): Set<string> {
    const rows = this.db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
    return new Set(rows.map((r) => r.name));
  }

  private addColumnIfMissing(tableName: string, columnName: string, definitionSql: string): void {
    const cols = this.getTableColumns(tableName);
    if (!cols.has(columnName)) {
      this.db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definitionSql};`);
    }
  }

  private runMigrations(): void {
    // Non-destructive migrations: legacy staff rows retain NULL work_team_code / province_name / commune_unit_name.
    this.addColumnIfMissing('staff_profiles', 'province_name', 'TEXT NULL');
    this.addColumnIfMissing('staff_profiles', 'commune_unit_name', 'TEXT NULL');
    this.addColumnIfMissing('staff_profiles', 'work_team_code', 'TEXT NULL');
    this.addColumnIfMissing('staff_profiles', 'work_team_name', 'TEXT NULL');
    this.addColumnIfMissing('staff_profiles', 'work_phone', 'TEXT NULL');
    this.addColumnIfMissing('staff_profiles', 'work_email', 'TEXT NULL');

    this.addColumnIfMissing('cases', 'assigned_team_code', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'assigned_team_name', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'co_team_code', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'co_team_name', 'TEXT NULL');

    this.addColumnIfMissing('case_assignments', 'lead_team_code', 'TEXT NULL');
    this.addColumnIfMissing('case_assignments', 'lead_team_name', 'TEXT NULL');
    this.addColumnIfMissing('case_assignments', 'co_department_id', 'TEXT NULL');
    this.addColumnIfMissing('case_assignments', 'co_team_code', 'TEXT NULL');
    this.addColumnIfMissing('case_assignments', 'co_team_name', 'TEXT NULL');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS staff_transfer_history (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        from_department_id TEXT NULL,
        to_department_id TEXT NULL,
        from_team_code TEXT NULL,
        to_team_code TEXT NULL,
        from_position TEXT NULL,
        to_position TEXT NULL,
        reason TEXT NOT NULL DEFAULT '',
        transferred_by TEXT NULL REFERENCES users(id),
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cases_teams ON cases(assigned_team_code, co_team_code);
      CREATE INDEX IF NOT EXISTS idx_staff_profiles_team ON staff_profiles(work_team_code);
      CREATE INDEX IF NOT EXISTS idx_staff_transfer_user ON staff_transfer_history(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS site_media_overrides (
        asset_id TEXT PRIMARY KEY,
        src TEXT NOT NULL DEFAULT '',
        storage_filename TEXT NULL,
        mime_type TEXT NULL,
        byte_size INTEGER NULL,
        caption TEXT NULL,
        provider TEXT NULL,
        time_period TEXT NULL,
        source_article_url TEXT NULL,
        author TEXT NULL,
        verification_status TEXT NULL,
        updated_by TEXT NULL REFERENCES users(id),
        updated_at TEXT NOT NULL
      );
    `);
  }

  private seedMasterData(): void {
    const ts = nowIso();

    const insertRole = this.db.prepare(
      'INSERT OR IGNORE INTO roles (code, name, description, created_at) VALUES (?, ?, ?, ?)'
    );
    const roleDescriptions: Record<RoleCode, string> = {
      CONG_DAN: 'Công dân gửi phản ánh, kiến nghị, theo dõi hồ sơ cá nhân, bổ sung tài liệu và đánh giá kết quả.',
      CAN_BO_TIEP_NHAN: 'Cán bộ tiếp nhận, rà soát thông tin ban đầu, phân loại đơn và chuyển lãnh đạo phụ trách.',
      CAN_BO_XU_LY: 'Cán bộ được phân công xác minh, trao đổi công dân, dự thảo kết quả trả lời trình lãnh đạo.',
      LANH_DAO: 'Lãnh đạo phụ trách duyệt phân công, theo dõi hạn xử lý, thẩm định và duyệt phát hành kết quả.',
      QUAN_TRI_VIEN: 'Quản trị kỹ thuật hệ thống, tài khoản, danh mục, cấu hình và sao lưu/phục hồi dữ liệu.',
    };
    (Object.keys(ROLE_LABELS) as RoleCode[]).forEach((code) => {
      insertRole.run(code, ROLE_LABELS[code], roleDescriptions[code], ts);
    });

    const insertPerm = this.db.prepare(
      'INSERT OR IGNORE INTO permissions (code, module, description) VALUES (?, ?, ?)'
    );
    const insertRolePerm = this.db.prepare(
      'INSERT OR IGNORE INTO role_permissions (role_code, permission_code) VALUES (?, ?)'
    );
    (Object.keys(ROLE_PERMISSIONS) as RoleCode[]).forEach((roleCode) => {
      for (const perm of ROLE_PERMISSIONS[roleCode]) {
        const mod = perm.split(':')[0] || 'general';
        insertPerm.run(perm, mod, `Quyền ${perm}`);
        insertRolePerm.run(roleCode, perm);
      }
    });

    const deptCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get() as { cnt: number }).cnt;
    if (deptCount === 0) {
      const insertDept = this.db.prepare(
        'INSERT INTO departments (id, code, name, level, parent_id, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      const rootId = 'dept-tt-bca';
      insertDept.run(rootId, 'TT-CAND', 'Thanh tra Bộ / Đơn vị Trung tâm', 'Cấp Bộ', null, 1, ts);
      insertDept.run('dept-tiep-cong-dan', 'TCD-01', 'Phòng Tiếp công dân và Xử lý đơn', 'Phòng nghiệp vụ', rootId, 1, ts);
      insertDept.run('dept-hanh-chinh', 'TT-HC', 'Đội Thanh tra Hành chính & Cư trú', 'Đội nghiệp vụ', rootId, 1, ts);
      insertDept.run('dept-giao-thong', 'TT-GT', 'Tổ Thanh tra chuyên ngành Giao thông & Trật tự', 'Tổ công tác', rootId, 1, ts);
      insertDept.run('dept-dieu-lenh', 'TT-DL', 'Tổ Thanh tra Điều lệnh & Kỷ luật công vụ', 'Tổ công tác', rootId, 1, ts);
    }

    // Ensure commune-level police unit always exists even on upgraded legacy DBs
    this.db
      .prepare(
        'INSERT OR IGNORE INTO departments (id, code, name, level, parent_id, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        COMMUNE_POLICE_DEPT_ID,
        'CA-XA',
        'Công an xã, phường, đặc khu',
        'Công an cấp xã',
        'dept-tt-bca',
        1,
        ts
      );

    // Ensure Học viện Cảnh sát nhân dân exists idempotently (no overwrite on existing DBs)
    this.db
      .prepare(
        'INSERT OR IGNORE INTO departments (id, code, name, level, parent_id, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        'dept-hv-csnd',
        'HV-CSND',
        'Học viện Cảnh sát nhân dân',
        'Học viện / Đơn vị đào tạo',
        'dept-tt-bca',
        1,
        ts
      );

    const catCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM case_categories').get() as { cnt: number }).cnt;
    if (catCount === 0) {
      const insertCat = this.db.prepare(`
        INSERT INTO case_categories
          (id, code, petition_type, name, legal_basis, default_sla_days, online_enabled, requires_formal_approval, default_department_id, description, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertCat.run(
        'cat-pa-hanhchinh',
        'PA-HC',
        'Phản ánh',
        'Phản ánh về thái độ, tác phong, thủ tục hành chính',
        'Luật Tiếp công dân 42/2013/QH13 (sửa đổi bởi Luật 136/2025/QH15); Thông tư 131/2026/TT-BCA; Thông tư 176/2026/TT-BCA',
        10,
        1,
        0,
        'dept-dieu-lenh',
        'Phản ánh khách quan về quy trình giải quyết thủ tục, điều lệnh, thái độ phục vụ của cán bộ, chiến sĩ.',
        ts
      );
      insertCat.run(
        'cat-pa-trat-tu',
        'PA-TT',
        'Phản ánh',
        'Phản ánh về trật tự, an toàn giao thông, cư trú, PCCC',
        'Luật Tiếp công dân 42/2013/QH13 (sửa đổi bởi Luật 136/2025/QH15); Nghị định 154/2026/NĐ-CP; Thông tư 176/2026/TT-BCA',
        10,
        1,
        0,
        'dept-giao-thong',
        'Phản ánh tình hình trật tự công cộng, biển báo giao thông, bất cập PCCC, giải quyết cư trú tại cơ sở.',
        ts
      );
      insertCat.run(
        'cat-kn-caitien',
        'KN-CT',
        'Kiến nghị',
        'Kiến nghị hoàn thiện quy trình tiếp công dân và cải cách hành chính',
        'Luật Tiếp công dân 42/2013/QH13 (sửa đổi Luật 136/2025/QH15); Thông tư 131/2026/TT-BCA; Thông tư 176/2026/TT-BCA',
        15,
        1,
        0,
        'dept-tiep-cong-dan',
        'Đề xuất giải pháp nâng cao chất lượng dịch vụ công, ứng dụng chuyển đổi số trong lực lượng CAND.',
        ts
      );
      insertCat.run(
        'cat-kl-hanhchinh',
        'KL-HC',
        'Khiếu nại',
        'Khiếu nại quyết định hành chính, hành vi hành chính (Cần phê duyệt mở cổng)',
        'Luật Khiếu nại 02/2011/QH13 (sửa đổi Luật 136/2025/QH15); Nghị định 155/2026/NĐ-CP; Thông tư 172/2026/TT-BCA',
        30,
        0,
        1,
        'dept-tiep-cong-dan',
        'Quy trình thụ lý khiếu nại trực tuyến chỉ kích hoạt khi đơn vị có thẩm quyền phê duyệt quy trình định danh & ký số.',
        ts
      );
      insertCat.run(
        'cat-tc-vipham',
        'TC-VP',
        'Tố cáo',
        'Tố cáo hành vi vi phạm pháp luật trong thực thi công vụ (Cần phê duyệt mở cổng)',
        'Luật Tố cáo 25/2018/QH14 (sửa đổi Luật 136/2025/QH15); Nghị định 224/2025/NĐ-CP; Thông tư 176/2026/TT-BCA',
        30,
        0,
        1,
        'dept-dieu-lenh',
        'Quy trình tiếp nhận tố cáo trực tuyến đòi hỏi phê duyệt chính thức cơ chế bảo vệ bí mật người tố cáo theo Luật Tố cáo.',
        ts
      );
    }

    const docCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM legal_documents').get() as { cnt: number }).cnt;
    if (docCount === 0) {
      const insertDoc = this.db.prepare(`
        INSERT INTO legal_documents (id, doc_number, title, issuer, issued_date, effective_date, legal_status, applied_scope, official_url, last_verified_date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertDoc.run(
        'doc-176-2026',
        '176/2026/TT-BCA',
        'Thông tư quy định công tác tiếp nhận, phân loại, xử lý đơn khiếu nại, tố cáo, kiến nghị, phản ánh trong Công an nhân dân',
        'Bộ Công an',
        '2026-10-30',
        '2026-12-14',
        'Còn hiệu lực',
        'Quy trình tiếp nhận, phân loại, xử lý đơn và biểu mẫu áp dụng trong CAND (thay thế TT 01/2023/TT-BCA)',
        'https://bocongan.gov.vn',
        '2026-12-17',
        ts
      );
      insertDoc.run(
        'doc-131-2026',
        '131/2026/TT-BCA',
        'Thông tư quy định công tác tiếp công dân đến khiếu nại, tố cáo, kiến nghị, phản ánh trong Công an nhân dân',
        'Bộ Công an',
        '2026-08-20',
        '2026-10-05',
        'Còn hiệu lực',
        'Công tác tiếp công dân định kỳ, đột xuất và phản hồi công dân',
        'https://bocongan.gov.vn',
        '2026-12-17',
        ts
      );
      insertDoc.run(
        'doc-136-2025',
        '136/2025/QH15',
        'Luật sửa đổi, bổ sung một số điều của Luật Tiếp công dân, Luật Khiếu nại, Luật Tố cáo',
        'Quốc hội',
        '2025-12-10',
        '2026-07-01',
        'Còn hiệu lực',
        'Điều chỉnh thẩm quyền, hình thức tiếp công dân, khiếu nại, tố cáo trên môi trường điện tử',
        'https://vbpl.vn',
        '2026-12-17',
        ts
      );
      insertDoc.run(
        'doc-91-2025',
        '91/2025/QH15',
        'Luật Bảo vệ dữ liệu cá nhân',
        'Quốc hội',
        '2025-06-26',
        '2026-01-01',
        'Còn hiệu lực',
        'Mã hóa, ẩn thông tin công dân, kiểm soát truy cập theo vai trò',
        'https://vbpl.vn',
        '2026-12-17',
        ts
      );
    }

    const insertSetting = this.db.prepare(`
      INSERT OR IGNORE INTO system_settings (setting_key, setting_value, value_type, description, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const defaultSettings: Array<[string, string, string, string]> = [
      ['max_file_size_mb', '10', 'number', 'Dung lượng tối đa mỗi tệp đính kèm (MB)'],
      ['max_files_per_case', '5', 'number', 'Số lượng tệp tối đa cho mỗi lần gửi/bổ sung'],
      ['allowed_extensions', 'pdf,jpg,png,docx', 'string', 'Danh sách phần mở rộng tệp được phép tải lên'],
      ['staging_otp_enabled', 'true', 'boolean', 'Bật xác thực OTP thử nghiệm cho tài khoản công dân ở STAGING'],
      ['unit_display_name', 'Thanh tra Công an nhân dân', 'string', 'Tên cơ quan hiển thị trên phiếu xác nhận'],
    ];
    for (const [k, v, t, d] of defaultSettings) {
      insertSetting.run(k, v, t, d, null, ts);
    }
  }

  // -------------------------------------------------------------------------
  // Settings & Master Data
  // -------------------------------------------------------------------------
  public getSettingsMap(): Record<string, string> {
    const rows = this.db.prepare('SELECT setting_key, setting_value FROM system_settings').all() as Array<{
      setting_key: string;
      setting_value: string;
    }>;
    const out: Record<string, string> = {};
    for (const r of rows) out[r.setting_key] = r.setting_value;
    return out;
  }

  public listSettings(): SystemSettingRecord[] {
    const rows = this.db.prepare('SELECT * FROM system_settings ORDER BY setting_key').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      settingKey: String(r.setting_key),
      settingValue: String(r.setting_value),
      valueType: String(r.value_type),
      description: String(r.description),
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      updatedAt: String(r.updated_at),
    }));
  }

  public updateSetting(key: string, value: string, actorUserId: string): void {
    const ts = nowIso();
    this.db
      .prepare('UPDATE system_settings SET setting_value = ?, updated_by = ?, updated_at = ? WHERE setting_key = ?')
      .run(value, actorUserId, ts, key);
  }

  public listDepartments(): DepartmentRecord[] {
    const rows = this.db.prepare('SELECT * FROM departments ORDER BY code ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      level: String(r.level),
      parentId: r.parent_id ? String(r.parent_id) : null,
      isActive: Number(r.is_active) === 1,
      createdAt: String(r.created_at),
    }));
  }

  public getDepartmentById(id: string): DepartmentRecord | null {
    const r = this.db.prepare('SELECT * FROM departments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      level: String(r.level),
      parentId: r.parent_id ? String(r.parent_id) : null,
      isActive: Number(r.is_active) === 1,
      createdAt: String(r.created_at),
    };
  }

  public getDepartmentByCode(code: string): DepartmentRecord | null {
    const r = this.db
      .prepare('SELECT * FROM departments WHERE LOWER(code) = LOWER(?)')
      .get(code.trim()) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      level: String(r.level),
      parentId: r.parent_id ? String(r.parent_id) : null,
      isActive: Number(r.is_active) === 1,
      createdAt: String(r.created_at),
    };
  }

  public createDepartment(input: {
    id?: string;
    code: string;
    name: string;
    level: string;
    parentId?: string | null;
    isActive?: boolean;
  }): DepartmentRecord {
    const id = input.id?.trim() || `dept-${crypto.randomUUID().slice(0, 8)}`;
    const ts = nowIso();
    this.db
      .prepare(
        'INSERT INTO departments (id, code, name, level, parent_id, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        input.code.trim().toUpperCase(),
        input.name.trim(),
        input.level.trim(),
        input.parentId?.trim() || null,
        input.isActive === false ? 0 : 1,
        ts
      );
    return this.getDepartmentById(id)!;
  }

  public updateDepartment(
    id: string,
    patch: { name?: string; level?: string; isActive?: boolean; parentId?: string | null }
  ): DepartmentRecord | null {
    const existing = this.getDepartmentById(id);
    if (!existing) return null;
    const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
    const nextLevel = patch.level !== undefined ? patch.level.trim() : existing.level;
    const nextActive = patch.isActive !== undefined ? (patch.isActive ? 1 : 0) : existing.isActive ? 1 : 0;
    const nextParent = patch.parentId !== undefined ? (patch.parentId?.trim() || null) : existing.parentId;
    this.db
      .prepare('UPDATE departments SET name = ?, level = ?, is_active = ?, parent_id = ? WHERE id = ?')
      .run(nextName, nextLevel, nextActive, nextParent, id);
    return this.getDepartmentById(id);
  }

  public listCategories(includeDisabled = true): CaseCategoryRecord[] {
    const sql = includeDisabled
      ? 'SELECT * FROM case_categories ORDER BY petition_type, code'
      : 'SELECT * FROM case_categories WHERE online_enabled = 1 ORDER BY petition_type, code';
    const rows = this.db.prepare(sql).all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      petitionType: String(r.petition_type) as OperationalPetitionType,
      name: String(r.name),
      legalBasis: String(r.legal_basis),
      defaultSlaDays: Number(r.default_sla_days),
      onlineEnabled: Number(r.online_enabled) === 1,
      requiresFormalApproval: Number(r.requires_formal_approval) === 1,
      defaultDepartmentId: r.default_department_id ? String(r.default_department_id) : null,
      description: String(r.description),
    }));
  }

  public getCategoryById(id: string): CaseCategoryRecord | null {
    const r = this.db.prepare('SELECT * FROM case_categories WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      code: String(r.code),
      petitionType: String(r.petition_type) as OperationalPetitionType,
      name: String(r.name),
      legalBasis: String(r.legal_basis),
      defaultSlaDays: Number(r.default_sla_days),
      onlineEnabled: Number(r.online_enabled) === 1,
      requiresFormalApproval: Number(r.requires_formal_approval) === 1,
      defaultDepartmentId: r.default_department_id ? String(r.default_department_id) : null,
      description: String(r.description),
    };
  }

  public updateCategory(
    id: string,
    patch: { defaultSlaDays?: number; onlineEnabled?: boolean; legalBasis?: string }
  ): CaseCategoryRecord | null {
    const existing = this.getCategoryById(id);
    if (!existing) return null;
    const nextSla = patch.defaultSlaDays !== undefined ? patch.defaultSlaDays : existing.defaultSlaDays;
    const nextEnabled = patch.onlineEnabled !== undefined ? (patch.onlineEnabled ? 1 : 0) : existing.onlineEnabled ? 1 : 0;
    const nextBasis = patch.legalBasis !== undefined ? patch.legalBasis : existing.legalBasis;
    this.db
      .prepare('UPDATE case_categories SET default_sla_days = ?, online_enabled = ?, legal_basis = ?, updated_at = ? WHERE id = ?')
      .run(nextSla, nextEnabled, nextBasis, nowIso(), id);
    return this.getCategoryById(id);
  }

  // -------------------------------------------------------------------------
  // Users, Bootstrap & Auth
  // -------------------------------------------------------------------------
  public hasAnyAdmin(): boolean {
    const row = this.db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role_code = 'QUAN_TRI_VIEN'").get() as { cnt: number };
    return row.cnt > 0;
  }

  /**
   * Atomically initializes the very first QUAN_TRI_VIEN account inside BEGIN IMMEDIATE.
   * Refuses without overwriting or escalating if:
   *  - Any QUAN_TRI_VIEN account already exists, OR
   *  - The target username already exists (case-insensitive), OR
   *  - The target email already exists (case-insensitive).
   */
  public bootstrapInitialAdminOnce(input: {
    username: string;
    fullName: string;
    email?: string | null;
    passwordHash: string;
    departmentId: string;
    badgeNumber?: string;
    rankTitle?: string;
    positionTitle?: string;
  }):
    | { created: true; user: UserPublicRecord }
    | { created: false; reason: 'ADMIN_ALREADY_EXISTS' | 'USERNAME_ALREADY_EXISTS' | 'EMAIL_ALREADY_EXISTS' } {
    const normalizedUsername = input.username.trim().toLowerCase();
    const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;
    const id = newId();
    const ts = nowIso();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const adminRow = this.db
        .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role_code = 'QUAN_TRI_VIEN'")
        .get() as { cnt: number };
      if (adminRow.cnt > 0) {
        this.db.exec('ROLLBACK;');
        return { created: false, reason: 'ADMIN_ALREADY_EXISTS' };
      }

      const usernameRow = this.db
        .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1')
        .get(normalizedUsername) as { id: string } | undefined;
      if (usernameRow) {
        this.db.exec('ROLLBACK;');
        return { created: false, reason: 'USERNAME_ALREADY_EXISTS' };
      }

      if (normalizedEmail) {
        const emailRow = this.db
          .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
          .get(normalizedEmail) as { id: string } | undefined;
        if (emailRow) {
          this.db.exec('ROLLBACK;');
          return { created: false, reason: 'EMAIL_ALREADY_EXISTS' };
        }
      }

      const dept = this.getDepartmentById(input.departmentId);
      const effectiveDeptId = dept ? dept.id : 'dept-tt-bca';

      this.db
        .prepare(`
          INSERT INTO users (
            id, username, email, phone, full_name, password_hash, role_code, department_id,
            status, mfa_enabled, mfa_secret_enc, failed_login_attempts, locked_until,
            must_change_password, last_login_at, created_at, updated_at
          ) VALUES (?, ?, ?, NULL, ?, ?, 'QUAN_TRI_VIEN', ?, 'ACTIVE', 0, NULL, 0, NULL, 0, NULL, ?, ?)
        `)
        .run(id, normalizedUsername, normalizedEmail, input.fullName.trim(), input.passwordHash, effectiveDeptId, ts, ts);

      this.db
        .prepare(`
          INSERT INTO staff_profiles (
            user_id, badge_number, rank_title, position_title, department_id,
            province_name, commune_unit_name, work_team_code, work_team_name, work_phone, work_email,
            can_sign_digital, updated_at
          ) VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, 0, ?)
        `)
        .run(
          id,
          (input.badgeNumber || 'QTV-0001').trim(),
          (input.rankTitle || 'Quản trị hệ thống').trim(),
          (input.positionTitle || 'Quản trị viên hệ thống Thanh tra số').trim(),
          effectiveDeptId,
          normalizedEmail,
          ts
        );

      this.db.exec('COMMIT;');
      const created = this.findUserById(id);
      return { created: true, user: this.toPublicUser(created!) };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  private mapUserRow(r: Record<string, unknown>): UserAuthRecord {
    const roleCode = String(r.role_code) as RoleCode;
    return {
      id: String(r.id),
      username: String(r.username),
      email: r.email ? String(r.email) : null,
      phone: r.phone ? String(r.phone) : null,
      fullName: String(r.full_name),
      roleCode,
      roleName: r.role_name ? String(r.role_name) : ROLE_LABELS[roleCode],
      departmentId: r.department_id ? String(r.department_id) : null,
      departmentName: r.department_name ? String(r.department_name) : null,
      status: String(r.status) as AccountStatus,
      mfaEnabled: Number(r.mfa_enabled) === 1,
      mustChangePassword: Number(r.must_change_password) === 1,
      otpVerifiedAt: r.otp_verified_at ? String(r.otp_verified_at) : null,
      maskedCccd: r.masked_cccd ? String(r.masked_cccd) : null,
      contactAddress: r.contact_address ? String(r.contact_address) : null,
      wardProvince: r.ward_province ? String(r.ward_province) : null,
      badgeNumber: r.badge_number ? String(r.badge_number) : null,
      rankTitle: r.rank_title ? String(r.rank_title) : null,
      positionTitle: r.position_title ? String(r.position_title) : null,
      provinceName: r.province_name ? String(r.province_name) : null,
      communeUnitName: r.commune_unit_name ? String(r.commune_unit_name) : null,
      workTeamCode: r.work_team_code ? String(r.work_team_code) : null,
      workTeamName: r.work_team_name
        ? String(r.work_team_name)
        : r.work_team_code
        ? getWorkTeamName(String(r.work_team_code))
        : null,
      workPhone: r.work_phone ? String(r.work_phone) : null,
      workEmail: r.work_email ? String(r.work_email) : null,
      lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
      createdAt: String(r.created_at),
      passwordHash: String(r.password_hash),
      mfaSecretEnc: r.mfa_secret_enc ? String(r.mfa_secret_enc) : null,
      failedLoginAttempts: Number(r.failed_login_attempts),
      lockedUntil: r.locked_until ? String(r.locked_until) : null,
    };
  }

  public toPublicUser(auth: UserAuthRecord): UserPublicRecord {
    const {
      passwordHash: _p,
      mfaSecretEnc: _m,
      failedLoginAttempts: _f,
      lockedUntil,
      ...pub
    } = auth;
    return {
      ...pub,
      isTemporarilyLocked: Boolean(lockedUntil && Date.parse(lockedUntil) > Date.now()),
    };
  }

  private getUserSelectBase(): string {
    return `
      SELECT u.*,
        r.name AS role_name,
        d.name AS department_name,
        cp.masked_cccd, cp.contact_address, cp.ward_province, cp.otp_verified_at,
        sp.badge_number, sp.rank_title, sp.position_title,
        sp.province_name, sp.commune_unit_name, sp.work_team_code, sp.work_team_name, sp.work_phone, sp.work_email
      FROM users u
      JOIN roles r ON r.code = u.role_code
      LEFT JOIN departments d ON d.id = u.department_id
      LEFT JOIN citizen_profiles cp ON cp.user_id = u.id
      LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    `;
  }

  public findUserByIdentifier(identifier: string): UserAuthRecord | null {
    const clean = identifier.trim().toLowerCase();
    const row = this.db
      .prepare(`${this.getUserSelectBase()} WHERE LOWER(u.username) = ? OR LOWER(u.email) = ? LIMIT 1`)
      .get(clean, clean) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  public findUserById(userId: string): UserAuthRecord | null {
    const row = this.db
      .prepare(`${this.getUserSelectBase()} WHERE u.id = ? LIMIT 1`)
      .get(userId) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  public createUser(input: {
    username: string;
    email?: string | null;
    phone?: string | null;
    fullName: string;
    passwordHash: string;
    roleCode: RoleCode;
    departmentId?: string | null;
    mfaEnabled?: boolean;
    mfaSecretEnc?: string | null;
    mustChangePassword?: boolean;
    citizenProfile?: {
      maskedCccd?: string | null;
      contactAddress?: string | null;
      wardProvince?: string | null;
    };
    staffProfile?: {
      badgeNumber: string;
      rankTitle: string;
      positionTitle: string;
      departmentId: string;
      provinceName?: string | null;
      communeUnitName?: string | null;
      workTeamCode?: string | null;
      workTeamName?: string | null;
      workPhone?: string | null;
      workEmail?: string | null;
    };
  }): UserPublicRecord {
    const id = newId();
    const ts = nowIso();
    const normalizedUsername = input.username.trim().toLowerCase();
    const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(`
          INSERT INTO users (
            id, username, email, phone, full_name, password_hash, role_code, department_id,
            status, mfa_enabled, mfa_secret_enc, failed_login_attempts, locked_until,
            must_change_password, last_login_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, 0, NULL, ?, NULL, ?, ?)
        `)
        .run(
          id,
          normalizedUsername,
          normalizedEmail,
          input.phone?.trim() || input.staffProfile?.workPhone?.trim() || null,
          input.fullName.trim(),
          input.passwordHash,
          input.roleCode,
          input.departmentId ?? null,
          input.mfaEnabled ? 1 : 0,
          input.mfaSecretEnc ?? null,
          input.mustChangePassword ? 1 : 0,
          ts,
          ts
        );

      if (input.roleCode === 'CONG_DAN') {
        this.db
          .prepare(`
            INSERT INTO citizen_profiles (user_id, masked_cccd, contact_address, ward_province, otp_verified_at, preferred_channel, updated_at)
            VALUES (?, ?, ?, ?, NULL, 'PORTAL', ?)
          `)
          .run(
            id,
            input.citizenProfile?.maskedCccd ?? null,
            input.citizenProfile?.contactAddress ?? null,
            input.citizenProfile?.wardProvince ?? null,
            ts
          );
      } else if (input.staffProfile) {
        const teamCode = input.staffProfile.workTeamCode?.trim() || null;
        const teamName = input.staffProfile.workTeamName?.trim() || (teamCode ? getWorkTeamName(teamCode) : null);
        this.db
          .prepare(`
            INSERT INTO staff_profiles (
              user_id, badge_number, rank_title, position_title, department_id,
              province_name, commune_unit_name, work_team_code, work_team_name, work_phone, work_email,
              can_sign_digital, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
          `)
          .run(
            id,
            input.staffProfile.badgeNumber,
            input.staffProfile.rankTitle,
            input.staffProfile.positionTitle,
            input.staffProfile.departmentId,
            input.staffProfile.provinceName?.trim() || null,
            input.staffProfile.communeUnitName?.trim() || null,
            teamCode,
            teamName,
            input.staffProfile.workPhone?.trim() || null,
            input.staffProfile.workEmail?.trim() || null,
            ts
          );
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    const created = this.findUserById(id);
    if (!created) throw new Error('User creation failed');
    return this.toPublicUser(created);
  }

  public recordLoginFailure(userId: string, maxAttempts = 5, lockMinutes = 15): { lockedUntil: string | null; attempts: number } {
    const row = this.db.prepare('SELECT failed_login_attempts FROM users WHERE id = ?').get(userId) as { failed_login_attempts: number } | undefined;
    const nextAttempts = (row?.failed_login_attempts ?? 0) + 1;
    const lockedUntil = nextAttempts >= maxAttempts ? new Date(Date.now() + lockMinutes * 60_000).toISOString() : null;
    this.db
      .prepare('UPDATE users SET failed_login_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?')
      .run(nextAttempts, lockedUntil, nowIso(), userId);
    return { lockedUntil, attempts: nextAttempts };
  }

  public recordLoginSuccess(userId: string): void {
    const ts = nowIso();
    this.db
      .prepare('UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?')
      .run(ts, ts, userId);
  }

  public updatePassword(userId: string, newPasswordHash: string): void {
    const ts = nowIso();
    this.db
      .prepare('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?')
      .run(newPasswordHash, ts, userId);
  }

  public updateCitizenProfile(
    userId: string,
    patch: { fullName?: string; phone?: string; contactAddress?: string; wardProvince?: string; maskedCccd?: string }
  ): UserPublicRecord | null {
    const existing = this.findUserById(userId);
    if (!existing) return null;
    const ts = nowIso();
    this.db
      .prepare('UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?')
      .run(patch.fullName ?? existing.fullName, patch.phone ?? existing.phone, ts, userId);
    this.db
      .prepare(`
        INSERT INTO citizen_profiles (user_id, masked_cccd, contact_address, ward_province, otp_verified_at, preferred_channel, updated_at)
        VALUES (?, ?, ?, ?, ?, 'PORTAL', ?)
        ON CONFLICT(user_id) DO UPDATE SET
          masked_cccd = excluded.masked_cccd,
          contact_address = excluded.contact_address,
          ward_province = excluded.ward_province,
          updated_at = excluded.updated_at
      `)
      .run(
        userId,
        patch.maskedCccd ?? existing.maskedCccd,
        patch.contactAddress ?? existing.contactAddress,
        patch.wardProvince ?? existing.wardProvince,
        existing.otpVerifiedAt,
        ts
      );
    const updated = this.findUserById(userId);
    return updated ? this.toPublicUser(updated) : null;
  }

  public listUsers(roleFilter?: RoleCode): UserPublicRecord[] {
    const sql = roleFilter
      ? `${this.getUserSelectBase()} WHERE u.role_code = ? ORDER BY u.created_at DESC`
      : `${this.getUserSelectBase()} ORDER BY u.created_at DESC`;
    const rows = (roleFilter ? this.db.prepare(sql).all(roleFilter) : this.db.prepare(sql).all()) as Array<Record<string, unknown>>;
    return rows.map((r) => this.toPublicUser(this.mapUserRow(r)));
  }

  public listAssignableStaff(filters: { workTeamCode?: string; departmentId?: string; includeInactive?: boolean } = {}): UserPublicRecord[] {
    const where: string[] = ["u.role_code IN ('CAN_BO_XU_LY', 'CAN_BO_TIEP_NHAN', 'LANH_DAO')"];
    const params: string[] = [];
    if (!filters.includeInactive) {
      where.push("u.status = 'ACTIVE'");
    }
    if (filters.workTeamCode && filters.workTeamCode !== 'ALL') {
      where.push('sp.work_team_code = ?');
      params.push(filters.workTeamCode);
    }
    if (filters.departmentId && filters.departmentId !== 'ALL') {
      where.push('u.department_id = ?');
      params.push(filters.departmentId);
    }
    const rows = this.db
      .prepare(`${this.getUserSelectBase()} WHERE ${where.join(' AND ')} ORDER BY u.full_name`)
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.toPublicUser(this.mapUserRow(r)));
  }

  public updateUserAdmin(
    userId: string,
    patch: {
      roleCode?: RoleCode;
      departmentId?: string | null;
      status?: AccountStatus;
      fullName?: string;
      email?: string | null;
      phone?: string | null;
      unlockAccount?: boolean;
      rankTitle?: string | null;
      positionTitle?: string | null;
      badgeNumber?: string | null;
      provinceName?: string | null;
      communeUnitName?: string | null;
      workTeamCode?: string | null;
      workPhone?: string | null;
      workEmail?: string | null;
      transferReason?: string;
      actorUserId?: string | null;
    }
  ): UserPublicRecord | null {
    const existing = this.findUserById(userId);
    if (!existing) return null;
    const ts = nowIso();
    const shouldClearLockout = patch.unlockAccount === true || patch.status === 'ACTIVE';
    const nextRole = patch.roleCode ?? existing.roleCode;
    const nextDeptId = patch.departmentId !== undefined ? patch.departmentId : existing.departmentId;
    const nextStatus = patch.status ?? (patch.unlockAccount ? 'ACTIVE' : existing.status);
    const nextFullName = patch.fullName !== undefined ? patch.fullName : existing.fullName;
    const nextEmail = patch.email !== undefined ? (patch.email ? patch.email.trim().toLowerCase() : null) : existing.email;
    const nextPhone =
      patch.phone !== undefined
        ? patch.phone?.trim() || null
        : patch.workPhone !== undefined
        ? patch.workPhone?.trim() || existing.phone
        : existing.phone;

    const nextRank = patch.rankTitle !== undefined ? (patch.rankTitle?.trim() || existing.rankTitle || 'Cán bộ') : (existing.rankTitle || 'Cán bộ');
    const nextPosition =
      patch.positionTitle !== undefined ? (patch.positionTitle?.trim() || existing.positionTitle || 'Cán bộ') : (existing.positionTitle || 'Cán bộ');
    const nextBadge = patch.badgeNumber !== undefined ? (patch.badgeNumber?.trim() || existing.badgeNumber || `CB-${Date.now().toString().slice(-4)}`) : (existing.badgeNumber || `CB-${Date.now().toString().slice(-4)}`);
    const nextProvince = patch.provinceName !== undefined ? (patch.provinceName?.trim() || null) : existing.provinceName;
    const nextCommune = patch.communeUnitName !== undefined ? (patch.communeUnitName?.trim() || null) : existing.communeUnitName;
    const nextTeamCode = patch.workTeamCode !== undefined ? (patch.workTeamCode?.trim() || null) : existing.workTeamCode;
    const nextTeamName = nextTeamCode ? getWorkTeamName(nextTeamCode) : null;
    const nextWorkPhone = patch.workPhone !== undefined ? (patch.workPhone?.trim() || null) : existing.workPhone;
    const nextWorkEmail = patch.workEmail !== undefined ? (patch.workEmail?.trim() || null) : existing.workEmail;

    const hasOrgChange =
      nextDeptId !== existing.departmentId ||
      nextTeamCode !== existing.workTeamCode ||
      nextPosition !== existing.positionTitle;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          shouldClearLockout
            ? 'UPDATE users SET role_code = ?, department_id = ?, status = ?, full_name = ?, email = ?, phone = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
            : 'UPDATE users SET role_code = ?, department_id = ?, status = ?, full_name = ?, email = ?, phone = ?, updated_at = ? WHERE id = ?'
        )
        .run(nextRole, nextDeptId, nextStatus, nextFullName, nextEmail, nextPhone, ts, userId);

      if (nextRole !== 'CONG_DAN') {
        const staffDeptId = nextDeptId || 'dept-tiep-cong-dan';
        this.db
          .prepare(`
            INSERT INTO staff_profiles (
              user_id, badge_number, rank_title, position_title, department_id,
              province_name, commune_unit_name, work_team_code, work_team_name, work_phone, work_email,
              can_sign_digital, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              badge_number = excluded.badge_number,
              rank_title = excluded.rank_title,
              position_title = excluded.position_title,
              department_id = excluded.department_id,
              province_name = excluded.province_name,
              commune_unit_name = excluded.commune_unit_name,
              work_team_code = excluded.work_team_code,
              work_team_name = excluded.work_team_name,
              work_phone = excluded.work_phone,
              work_email = excluded.work_email,
              updated_at = excluded.updated_at
          `)
          .run(
            userId,
            nextBadge,
            nextRank,
            nextPosition,
            staffDeptId,
            nextProvince ?? null,
            nextCommune ?? null,
            nextTeamCode ?? null,
            nextTeamName ?? null,
            nextWorkPhone ?? null,
            nextWorkEmail ?? null,
            ts
          );

        if (hasOrgChange) {
          this.db
            .prepare(`
              INSERT INTO staff_transfer_history (
                id, user_id, from_department_id, to_department_id,
                from_team_code, to_team_code, from_position, to_position,
                reason, transferred_by, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              newId(),
              userId,
              existing.departmentId ?? null,
              nextDeptId ?? null,
              existing.workTeamCode ?? null,
              nextTeamCode ?? null,
              existing.positionTitle ?? null,
              nextPosition ?? null,
              patch.transferReason?.trim() || 'Điều chuyển / cập nhật cơ cấu đơn vị',
              patch.actorUserId ?? null,
              ts
            );
        }
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    const updated = this.findUserById(userId);
    return updated ? this.toPublicUser(updated) : null;
  }

  public revokeAllSessionsForUser(userId: string): void {
    this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .run(nowIso(), userId);
  }

  public resetUserCredentials(
    userId: string,
    opts: {
      passwordHash?: string;
      mfaEnabled?: boolean;
      mfaSecretEnc?: string | null;
      mustChangePassword?: boolean;
    }
  ): UserPublicRecord | null {
    const existing = this.findUserById(userId);
    if (!existing) return null;
    const ts = nowIso();
    const nextPasswordHash = opts.passwordHash ?? existing.passwordHash;
    const nextMfaEnabled = opts.mfaEnabled !== undefined ? (opts.mfaEnabled ? 1 : 0) : existing.mfaEnabled ? 1 : 0;
    const nextMfaSecretEnc = opts.mfaSecretEnc !== undefined ? opts.mfaSecretEnc : existing.mfaSecretEnc;
    const nextMustChange = opts.mustChangePassword ? 1 : 0;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `UPDATE users
           SET password_hash = ?,
               mfa_enabled = ?,
               mfa_secret_enc = ?,
               must_change_password = ?,
               status = 'ACTIVE',
               failed_login_attempts = 0,
               locked_until = NULL,
               updated_at = ?
           WHERE id = ?`
        )
        .run(nextPasswordHash, nextMfaEnabled, nextMfaSecretEnc, nextMustChange, ts, userId);

      this.db
        .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
        .run(ts, userId);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    const updated = this.findUserById(userId);
    return updated ? this.toPublicUser(updated) : null;
  }

  // Sessions & OTP
  public createSession(userId: string, rawToken: string, ttlHours = 12): { id: string; expiresAt: string } {
    const id = newId();
    const ts = nowIso();
    const expiresAt = new Date(Date.now() + ttlHours * 3600_000).toISOString();
    this.db
      .prepare('INSERT INTO sessions (id, token_hash, user_id, expires_at, revoked_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)')
      .run(id, hashToken(rawToken), userId, expiresAt, ts);
    return { id, expiresAt };
  }

  public ensureCitizenProfile(userId: string): void {
    this.db
      .prepare(`
        INSERT OR IGNORE INTO citizen_profiles (user_id, preferred_channel, updated_at)
        VALUES (?, 'PORTAL', ?)
      `)
      .run(userId, nowIso());
  }

  public findUserBySessionToken(rawToken: string): UserPublicRecord | null {
    const row = this.db
      .prepare('SELECT user_id, expires_at, revoked_at FROM sessions WHERE token_hash = ? LIMIT 1')
      .get(hashToken(rawToken)) as { user_id: string; expires_at: string; revoked_at: string | null } | undefined;
    if (!row || row.revoked_at) return null;
    if (Date.parse(row.expires_at) <= Date.now()) return null;
    const user = this.findUserById(row.user_id);
    if (!user || user.status !== 'ACTIVE') return null;
    if (user.roleCode === 'CONG_DAN') {
      this.ensureCitizenProfile(user.id);
    }
    return this.toPublicUser(user);
  }

  public revokeSession(rawToken: string): void {
    this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?')
      .run(nowIso(), hashToken(rawToken));
  }

  public createOtpChallenge(userId: string, rawOtp: string, purpose: string, ttlMinutes = 10): string {
    const id = newId();
    const ts = nowIso();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000).toISOString();
    this.db
      .prepare('INSERT INTO otp_challenges (id, user_id, code_hash, purpose, expires_at, verified_at, attempts, created_at) VALUES (?, ?, ?, ?, ?, NULL, 0, ?)')
      .run(id, userId, hashToken(rawOtp), purpose, expiresAt, ts);
    return id;
  }

  public verifyOtpChallenge(userId: string, rawOtp: string, purpose: string): boolean {
    const row = this.db
      .prepare('SELECT * FROM otp_challenges WHERE user_id = ? AND purpose = ? AND verified_at IS NULL ORDER BY created_at DESC LIMIT 1')
      .get(userId, purpose) as Record<string, unknown> | undefined;
    if (!row) return false;
    const id = String(row.id);
    if (Date.parse(String(row.expires_at)) <= Date.now() || Number(row.attempts) >= 5) {
      return false;
    }
    if (String(row.code_hash) !== hashToken(rawOtp.trim())) {
      this.db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(id);
      return false;
    }
    const ts = nowIso();
    this.db.prepare('UPDATE otp_challenges SET verified_at = ? WHERE id = ?').run(ts, id);
    this.db.prepare('UPDATE citizen_profiles SET otp_verified_at = ?, updated_at = ? WHERE user_id = ?').run(ts, ts, userId);
    return true;
  }

  // Idempotency
  public getIdempotentResponse(userId: string, idemKey: string, endpoint: string): unknown | null {
    const row = this.db
      .prepare('SELECT response_json FROM idempotency_keys WHERE idem_key = ? AND user_id = ? AND endpoint = ?')
      .get(idemKey, userId, endpoint) as { response_json: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.response_json);
    } catch {
      return null;
    }
  }

  public saveIdempotentResponse(userId: string, idemKey: string, endpoint: string, payload: unknown): void {
    this.db
      .prepare('INSERT OR IGNORE INTO idempotency_keys (idem_key, user_id, endpoint, response_json, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(idemKey, userId, endpoint, JSON.stringify(payload), nowIso());
  }

  // -------------------------------------------------------------------------
  // Cases & Workflow
  // -------------------------------------------------------------------------
  private mapCaseRow(r: Record<string, unknown>): CaseRecord {
    const status = String(r.status) as CaseLifecycleStatus;
    const dueAt = r.due_at ? String(r.due_at) : null;
    return {
      id: String(r.id),
      caseCode: String(r.case_code),
      citizenUserId: String(r.citizen_user_id),
      categoryId: String(r.category_id),
      categoryName: r.category_name ? String(r.category_name) : undefined,
      petitionType: String(r.petition_type) as OperationalPetitionType,
      domainName: String(r.domain_name),
      title: String(r.title),
      content: String(r.content),
      requestText: String(r.request_text),
      occurredAtText: String(r.occurred_at_text),
      locationText: String(r.location_text),
      relatedParty: String(r.related_party),
      senderNameSnapshot: String(r.sender_name_snapshot),
      senderPhoneSnapshot: String(r.sender_phone_snapshot),
      senderEmailSnapshot: String(r.sender_email_snapshot),
      senderAddressSnapshot: String(r.sender_address_snapshot),
      isAnonymousProtected: Number(r.is_anonymous_protected) === 1,
      status,
      priority: String(r.priority) as CaseRecord['priority'],
      currentDepartmentId: r.current_department_id ? String(r.current_department_id) : null,
      currentDepartmentName: r.current_department_name ? String(r.current_department_name) : null,
      assignedStaffId: r.assigned_staff_id ? String(r.assigned_staff_id) : null,
      assignedStaffName: r.assigned_staff_name ? String(r.assigned_staff_name) : null,
      assignedTeamCode: r.assigned_team_code ? String(r.assigned_team_code) : null,
      assignedTeamName: r.assigned_team_name
        ? String(r.assigned_team_name)
        : r.assigned_team_code
        ? getWorkTeamName(String(r.assigned_team_code))
        : null,
      coTeamCode: r.co_team_code ? String(r.co_team_code) : null,
      coTeamName: r.co_team_name
        ? String(r.co_team_name)
        : r.co_team_code
        ? getWorkTeamName(String(r.co_team_code))
        : null,
      submittedAt: r.submitted_at ? String(r.submitted_at) : null,
      receivedAt: r.received_at ? String(r.received_at) : null,
      dueAt,
      completedAt: r.completed_at ? String(r.completed_at) : null,
      citizenViewedAt: r.citizen_viewed_at ? String(r.citizen_viewed_at) : null,
      aiSummaryHint: r.ai_summary_hint ? String(r.ai_summary_hint) : null,
      duplicateHintCode: r.duplicate_hint_code ? String(r.duplicate_hint_code) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      slaBadge: computeSlaBadge(dueAt, status),
    };
  }

  private caseSelectSql(): string {
    return `
      SELECT c.*,
        cat.name AS category_name,
        d.name AS current_department_name,
        u.full_name AS assigned_staff_name
      FROM cases c
      LEFT JOIN case_categories cat ON cat.id = c.category_id
      LEFT JOIN departments d ON d.id = c.current_department_id
      LEFT JOIN users u ON u.id = c.assigned_staff_id
    `;
  }

  public createOrSubmitCase(input: {
    draftId?: string;
    citizenUserId: string;
    category: CaseCategoryRecord;
    title: string;
    content: string;
    requestText: string;
    occurredAtText: string;
    locationText: string;
    relatedParty: string;
    senderNameSnapshot: string;
    senderPhoneSnapshot: string;
    senderEmailSnapshot: string;
    senderAddressSnapshot: string;
    isAnonymousProtected: boolean;
    submitImmediately: boolean;
    aiSummaryHint?: string | null;
    duplicateHintCode?: string | null;
  }): CaseRecord {
    const ts = nowIso();
    const targetStatus: CaseLifecycleStatus = input.submitImmediately ? 'DA_GUI' : 'NHAP';
    const submittedAt = input.submitImmediately ? ts : null;
    const dueAt = input.submitImmediately ? computeDueDateIso(ts, input.category.defaultSlaDays) : null;
    const deptId = input.category.defaultDepartmentId ?? 'dept-tiep-cong-dan';

    if (input.draftId) {
      const existing = this.getCaseById(input.draftId);
      if (existing && existing.citizenUserId === input.citizenUserId && existing.status === 'NHAP') {
        this.db.exec('BEGIN IMMEDIATE;');
        try {
          this.db
            .prepare(`
              UPDATE cases SET
                category_id = ?, petition_type = ?, domain_name = ?, title = ?, content = ?,
                request_text = ?, occurred_at_text = ?, location_text = ?, related_party = ?,
                sender_name_snapshot = ?, sender_phone_snapshot = ?, sender_email_snapshot = ?, sender_address_snapshot = ?,
                is_anonymous_protected = ?, status = ?, current_department_id = ?,
                submitted_at = ?, due_at = ?, ai_summary_hint = ?, duplicate_hint_code = ?, updated_at = ?
              WHERE id = ?
            `)
            .run(
              input.category.id,
              input.category.petitionType,
              input.category.name,
              input.title,
              input.content,
              input.requestText,
              input.occurredAtText,
              input.locationText,
              input.relatedParty,
              input.senderNameSnapshot,
              input.senderPhoneSnapshot,
              input.senderEmailSnapshot,
              input.senderAddressSnapshot,
              input.isAnonymousProtected ? 1 : 0,
              targetStatus,
              deptId,
              submittedAt,
              dueAt,
              input.aiSummaryHint ?? null,
              input.duplicateHintCode ?? null,
              ts,
              existing.id
            );

          if (input.submitImmediately) {
            this.db
              .prepare(`
                INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
                VALUES (?, ?, 'NHAP', 'DA_GUI', ?, 'CONG_DAN', 'Cổng tiếp nhận Thanh tra số', ?, ?, ?)
              `)
              .run(
                newId(),
                existing.id,
                input.citizenUserId,
                `Công dân gửi hồ sơ trực tuyến thành công (${existing.caseCode}).`,
                'Chờ cán bộ tiếp nhận kiểm tra điều kiện xử lý.',
                ts
              );
          }

          this.db.exec('COMMIT;');
        } catch (err) {
          this.db.exec('ROLLBACK;');
          throw err;
        }
        return this.getCaseById(existing.id)!;
      }
    }

    const id = newId();
    let caseCode = generateUnpredictableCaseCode(input.category.petitionType);
    while (this.getCaseByCode(caseCode)) {
      caseCode = generateUnpredictableCaseCode(input.category.petitionType);
    }

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(`
          INSERT INTO cases (
            id, case_code, citizen_user_id, category_id, petition_type, domain_name,
            title, content, request_text, occurred_at_text, location_text, related_party,
            sender_name_snapshot, sender_phone_snapshot, sender_email_snapshot, sender_address_snapshot,
            is_anonymous_protected, status, priority, current_department_id, assigned_staff_id,
            submitted_at, received_at, due_at, completed_at, citizen_viewed_at,
            ai_summary_hint, duplicate_hint_code, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BINH_THUONG', ?, NULL, ?, NULL, ?, NULL, NULL, ?, ?, ?, ?)
        `)
        .run(
          id,
          caseCode,
          input.citizenUserId,
          input.category.id,
          input.category.petitionType,
          input.category.name,
          input.title,
          input.content,
          input.requestText,
          input.occurredAtText,
          input.locationText,
          input.relatedParty,
          input.senderNameSnapshot,
          input.senderPhoneSnapshot,
          input.senderEmailSnapshot,
          input.senderAddressSnapshot,
          input.isAnonymousProtected ? 1 : 0,
          targetStatus,
          deptId,
          submittedAt,
          dueAt,
          input.aiSummaryHint ?? null,
          input.duplicateHintCode ?? null,
          ts,
          ts
        );

      this.db
        .prepare(`
          INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
          VALUES (?, ?, NULL, ?, ?, 'CONG_DAN', 'Cổng tiếp nhận Thanh tra số', ?, ?, ?)
        `)
        .run(
          newId(),
          id,
          targetStatus,
          input.citizenUserId,
          input.submitImmediately
            ? `Công dân gửi hồ sơ trực tuyến (${caseCode}).`
            : `Lưu nháp hồ sơ (${caseCode}).`,
          input.submitImmediately ? 'Hồ sơ đã ghi nhận vào hàng đợi tiếp nhận.' : 'Bản nháp cá nhân của công dân.',
          ts
        );

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getCaseById(id)!;
  }

  public getCaseById(id: string): CaseRecord | null {
    const row = this.db.prepare(`${this.caseSelectSql()} WHERE c.id = ? LIMIT 1`).get(id) as Record<string, unknown> | undefined;
    return row ? this.mapCaseRow(row) : null;
  }

  public getCaseByCode(caseCode: string): CaseRecord | null {
    const row = this.db
      .prepare(`${this.caseSelectSql()} WHERE UPPER(c.case_code) = ? LIMIT 1`)
      .get(caseCode.trim().toUpperCase()) as Record<string, unknown> | undefined;
    return row ? this.mapCaseRow(row) : null;
  }

  public listCoHandlerIdsForCase(caseId: string): string[] {
    const rows = this.db
      .prepare('SELECT co_handler_staff_id FROM case_assignments WHERE case_id = ? AND is_active = 1 AND co_handler_staff_id IS NOT NULL')
      .all(caseId) as Array<{ co_handler_staff_id: string }>;
    return rows.map((r) => r.co_handler_staff_id);
  }

  public listCasesForUser(
    user: UserPublicRecord,
    filters: {
      status?: string;
      petitionType?: string;
      departmentId?: string;
      assignedOnly?: boolean;
      search?: string;
      fromDate?: string;
      toDate?: string;
      slaFilter?: string;
    } = {}
  ): CaseRecord[] {
    if (user.roleCode === 'QUAN_TRI_VIEN') {
      return [];
    }

    const where: string[] = [];
    const params: Array<string> = [];

    if (user.roleCode === 'CONG_DAN') {
      where.push('c.citizen_user_id = ?');
      params.push(user.id);
    } else if (user.roleCode === 'CAN_BO_XU_LY') {
      where.push("c.status <> 'NHAP'");
      if (
        isTeamLeaderPosition(user.positionTitle) &&
        user.workTeamCode &&
        isFiveOperationalTeamCode(user.workTeamCode)
      ) {
        where.push(
          `(c.assigned_staff_id = ? OR c.assigned_team_code = ? OR c.co_team_code = ? OR EXISTS (SELECT 1 FROM case_assignments ca WHERE ca.case_id = c.id AND ca.is_active = 1 AND ca.co_handler_staff_id = ?))`
        );
        params.push(user.id, user.workTeamCode, user.workTeamCode, user.id);
      } else {
        where.push(
          `(c.assigned_staff_id = ? OR EXISTS (SELECT 1 FROM case_assignments ca WHERE ca.case_id = c.id AND ca.is_active = 1 AND ca.co_handler_staff_id = ?))`
        );
        params.push(user.id, user.id);
      }
    } else {
      where.push("c.status <> 'NHAP'");
      if (filters.assignedOnly) {
        where.push('c.assigned_staff_id = ?');
        params.push(user.id);
      }
    }

    if (filters.status && filters.status !== 'ALL') {
      where.push('c.status = ?');
      params.push(filters.status);
    }
    if (filters.petitionType && filters.petitionType !== 'ALL') {
      where.push('c.petition_type = ?');
      params.push(filters.petitionType);
    }
    if (filters.departmentId && filters.departmentId !== 'ALL') {
      where.push('c.current_department_id = ?');
      params.push(filters.departmentId);
    }
    if (filters.fromDate) {
      where.push('c.created_at >= ?');
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      where.push('c.created_at <= ?');
      params.push(filters.toDate + 'T23:59:59.999Z');
    }
    if (filters.search?.trim()) {
      const like = `%${filters.search.trim().toLowerCase()}%`;
      where.push('(LOWER(c.case_code) LIKE ? OR LOWER(c.title) LIKE ? OR LOWER(c.location_text) LIKE ?)');
      params.push(like, like, like);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`${this.caseSelectSql()} ${whereClause} ORDER BY c.updated_at DESC`)
      .all(...params) as Array<Record<string, unknown>>;

    let list = rows.map((r) => this.mapCaseRow(r));
    if (filters.slaFilter && filters.slaFilter !== 'ALL') {
      list = list.filter((c) => c.slaBadge === filters.slaFilter);
    }
    return list;
  }

  public countCasesByKeywordOverlap(excludeId: string | null, domainName: string, title: string): string | null {
    const keywords = title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    if (keywords.length < 2) return null;
    const rows = this.db
      .prepare("SELECT id, case_code, title FROM cases WHERE domain_name = ? AND status <> 'NHAP' ORDER BY created_at DESC LIMIT 40")
      .all(domainName) as Array<{ id: string; case_code: string; title: string }>;
    for (const r of rows) {
      if (excludeId && r.id === excludeId) continue;
      const lower = r.title.toLowerCase();
      const hits = keywords.filter((k) => lower.includes(k));
      if (hits.length >= 2) return r.case_code;
    }
    return null;
  }

  public transitionCase(input: {
    caseId: string;
    toStatus: CaseLifecycleStatus;
    actorUserId: string;
    actorRole: RoleCode;
    departmentName: string;
    publicSummary: string;
    internalDetail?: string;
    updates?: {
      petitionType?: OperationalPetitionType;
      categoryId?: string;
      domainName?: string;
      currentDepartmentId?: string | null;
      assignedStaffId?: string | null;
      priority?: CaseRecord['priority'];
      receivedAt?: string | null;
      dueAt?: string | null;
      completedAt?: string | null;
    };
  }): CaseRecord {
    const existing = this.getCaseById(input.caseId);
    if (!existing) throw new Error('Case not found');
    const ts = nowIso();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(`
          UPDATE cases SET
            status = ?,
            petition_type = ?,
            category_id = ?,
            domain_name = ?,
            current_department_id = ?,
            assigned_staff_id = ?,
            priority = ?,
            received_at = ?,
            due_at = ?,
            completed_at = ?,
            updated_at = ?
          WHERE id = ?
        `)
        .run(
          input.toStatus,
          input.updates?.petitionType ?? existing.petitionType,
          input.updates?.categoryId ?? existing.categoryId,
          input.updates?.domainName ?? existing.domainName,
          input.updates?.currentDepartmentId !== undefined
            ? input.updates.currentDepartmentId
            : existing.currentDepartmentId,
          input.updates?.assignedStaffId !== undefined
            ? input.updates.assignedStaffId
            : existing.assignedStaffId,
          input.updates?.priority ?? existing.priority,
          input.updates?.receivedAt !== undefined ? input.updates.receivedAt : existing.receivedAt,
          input.updates?.dueAt !== undefined ? input.updates.dueAt : existing.dueAt,
          input.updates?.completedAt !== undefined ? input.updates.completedAt : existing.completedAt,
          ts,
          existing.id
        );

      this.db
        .prepare(`
          INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          newId(),
          existing.id,
          existing.status,
          input.toStatus,
          input.actorUserId,
          input.actorRole,
          input.departmentName,
          input.publicSummary,
          input.internalDetail ?? '',
          ts
        );

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getCaseById(existing.id)!;
  }

  public assignCase(input: {
    caseId: string;
    departmentId: string;
    departmentName: string;
    leadTeamCode?: string | null;
    leadTeamName?: string | null;
    coDepartmentId?: string | null;
    coTeamCode?: string | null;
    coTeamName?: string | null;
    primaryStaffId: string;
    coHandlerStaffId?: string | null;
    assignedBy: string;
    assignedByRole: RoleCode;
    directiveNote: string;
    dueAt: string;
  }): { caseRecord: CaseRecord; assignment: CaseAssignmentRecord } {
    const existing = this.getCaseById(input.caseId);
    if (!existing) throw new Error('Case not found');
    const ts = nowIso();
    const assignmentId = newId();
    const leadTeamCode = input.leadTeamCode?.trim() || null;
    const leadTeamName = input.leadTeamName?.trim() || (leadTeamCode ? getWorkTeamName(leadTeamCode) : null);
    const coTeamCode = input.coTeamCode?.trim() || null;
    const coTeamName = input.coTeamName?.trim() || (coTeamCode ? getWorkTeamName(coTeamCode) : null);
    const nextStatus: CaseLifecycleStatus =
      existing.status === 'DA_GUI' || existing.status === 'DA_TIEP_NHAN' ? 'DANG_XU_LY' : existing.status;

    const unitLabel = leadTeamName ? `${input.departmentName} — ${leadTeamName}` : input.departmentName;
    const coLabel = coTeamName ? ` (Phối hợp: ${coTeamName})` : '';

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare('UPDATE case_assignments SET is_active = 0 WHERE case_id = ?').run(existing.id);
      this.db
        .prepare(`
          INSERT INTO case_assignments (
            id, case_id, department_id, primary_staff_id, co_handler_staff_id,
            lead_team_code, lead_team_name, co_department_id, co_team_code, co_team_name,
            assigned_by, directive_note, due_at, is_active, created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `)
        .run(
          assignmentId,
          existing.id,
          input.departmentId,
          input.primaryStaffId,
          input.coHandlerStaffId ?? null,
          leadTeamCode,
          leadTeamName,
          input.coDepartmentId ?? null,
          coTeamCode,
          coTeamName,
          input.assignedBy,
          input.directiveNote,
          input.dueAt,
          ts
        );

      this.db
        .prepare(`
          UPDATE cases SET
            current_department_id = ?,
            assigned_staff_id = ?,
            assigned_team_code = ?,
            assigned_team_name = ?,
            co_team_code = ?,
            co_team_name = ?,
            status = ?,
            received_at = COALESCE(received_at, ?),
            due_at = ?,
            updated_at = ?
          WHERE id = ?
        `)
        .run(
          input.departmentId,
          input.primaryStaffId,
          leadTeamCode,
          leadTeamName,
          coTeamCode,
          coTeamName,
          nextStatus,
          ts,
          input.dueAt,
          ts,
          existing.id
        );

      this.db
        .prepare(`
          INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          newId(),
          existing.id,
          existing.status,
          nextStatus,
          input.assignedBy,
          input.assignedByRole,
          unitLabel,
          `Hồ sơ đã được phân công về ${input.departmentName}${leadTeamName ? ` (${leadTeamName})` : ''} để kiểm tra, xử lý.`,
          `Chỉ đạo lãnh đạo${coLabel}: ${input.directiveNote || 'Thực hiện theo quy trình nghiệp vụ.'}`,
          ts
        );

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    const assignment = this.listAssignmentsForCase(existing.id)[0];
    return { caseRecord: this.getCaseById(existing.id)!, assignment };
  }

  public listAssignmentsForCase(caseId: string): CaseAssignmentRecord[] {
    const rows = this.db
      .prepare(`
        SELECT ca.*,
          d.name AS department_name,
          u1.full_name AS primary_staff_name,
          u2.full_name AS co_handler_staff_name,
          u3.full_name AS assigned_by_name
        FROM case_assignments ca
        LEFT JOIN departments d ON d.id = ca.department_id
        LEFT JOIN users u1 ON u1.id = ca.primary_staff_id
        LEFT JOIN users u2 ON u2.id = ca.co_handler_staff_id
        LEFT JOIN users u3 ON u3.id = ca.assigned_by
        WHERE ca.case_id = ?
        ORDER BY ca.created_at DESC
      `)
      .all(caseId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      departmentId: String(r.department_id),
      departmentName: r.department_name ? String(r.department_name) : undefined,
      leadTeamCode: r.lead_team_code ? String(r.lead_team_code) : null,
      leadTeamName: r.lead_team_name
        ? String(r.lead_team_name)
        : r.lead_team_code
        ? getWorkTeamName(String(r.lead_team_code))
        : null,
      coDepartmentId: r.co_department_id ? String(r.co_department_id) : null,
      coTeamCode: r.co_team_code ? String(r.co_team_code) : null,
      coTeamName: r.co_team_name
        ? String(r.co_team_name)
        : r.co_team_code
        ? getWorkTeamName(String(r.co_team_code))
        : null,
      primaryStaffId: String(r.primary_staff_id),
      primaryStaffName: r.primary_staff_name ? String(r.primary_staff_name) : undefined,
      coHandlerStaffId: r.co_handler_staff_id ? String(r.co_handler_staff_id) : null,
      coHandlerStaffName: r.co_handler_staff_name ? String(r.co_handler_staff_name) : null,
      assignedBy: String(r.assigned_by),
      assignedByName: r.assigned_by_name ? String(r.assigned_by_name) : undefined,
      directiveNote: String(r.directive_note),
      dueAt: r.due_at ? String(r.due_at) : null,
      isActive: Number(r.is_active) === 1,
      createdAt: String(r.created_at),
    }));
  }

  public listHistoryForCase(caseId: string, includeInternal: boolean): CaseHistoryRecord[] {
    const rows = this.db
      .prepare(`
        SELECT ch.*, u.full_name AS actor_name
        FROM case_history ch
        LEFT JOIN users u ON u.id = ch.actor_user_id
        WHERE ch.case_id = ?
        ORDER BY ch.created_at ASC
      `)
      .all(caseId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      fromStatus: r.from_status ? String(r.from_status) : null,
      toStatus: String(r.to_status),
      actorUserId: includeInternal ? String(r.actor_user_id) : '',
      actorRole: String(r.actor_role),
      actorDisplay: includeInternal ? String(r.actor_name || r.actor_role) : String(r.department_name || 'Thanh tra CAND'),
      departmentName: String(r.department_name),
      publicSummary: String(r.public_summary),
      internalDetail: includeInternal ? String(r.internal_detail) : '',
      createdAt: String(r.created_at),
    }));
  }

  // Attachments
  public createAttachment(input: {
    caseId: string;
    uploadedBy: string;
    ownerScope: CaseAttachmentRecord['ownerScope'];
    originalFilename: string;
    mimeType: string;
    byteSize: number;
    sha256Hash: string;
    storageRelPath: string;
    encryptionIv: string;
    encryptionTag: string;
    scanStatus: ScanStatus;
    isPublicToCitizen: boolean;
  }): CaseAttachmentRecord {
    const id = newId();
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO case_attachments (
          id, case_id, uploaded_by, owner_scope, original_filename, mime_type, byte_size,
          sha256_hash, storage_rel_path, encryption_iv, encryption_tag, scan_status, is_public_to_citizen, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.caseId,
        input.uploadedBy,
        input.ownerScope,
        input.originalFilename,
        input.mimeType,
        input.byteSize,
        input.sha256Hash,
        input.storageRelPath,
        input.encryptionIv,
        input.encryptionTag,
        input.scanStatus,
        input.isPublicToCitizen ? 1 : 0,
        ts
      );
    return this.getAttachmentById(id)!;
  }

  public getAttachmentById(id: string): CaseAttachmentRecord | null {
    const r = this.db.prepare('SELECT * FROM case_attachments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      caseId: String(r.case_id),
      uploadedBy: String(r.uploaded_by),
      ownerScope: String(r.owner_scope) as CaseAttachmentRecord['ownerScope'],
      originalFilename: String(r.original_filename),
      mimeType: String(r.mime_type),
      byteSize: Number(r.byte_size),
      sha256Hash: String(r.sha256_hash),
      storageRelPath: String(r.storage_rel_path),
      encryptionIv: String(r.encryption_iv),
      encryptionTag: String(r.encryption_tag),
      scanStatus: String(r.scan_status) as ScanStatus,
      isPublicToCitizen: Number(r.is_public_to_citizen) === 1,
      createdAt: String(r.created_at),
    };
  }

  public listAttachmentsForCase(caseId: string, role: RoleCode): CaseAttachmentRecord[] {
    const sql =
      role === 'CONG_DAN'
        ? "SELECT * FROM case_attachments WHERE case_id = ? AND (owner_scope IN ('CITIZEN_SUBMISSION', 'CITIZEN_SUPPLEMENT') OR is_public_to_citizen = 1) ORDER BY created_at ASC"
        : 'SELECT * FROM case_attachments WHERE case_id = ? ORDER BY created_at ASC';
    const rows = this.db.prepare(sql).all(caseId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      uploadedBy: String(r.uploaded_by),
      ownerScope: String(r.owner_scope) as CaseAttachmentRecord['ownerScope'],
      originalFilename: String(r.original_filename),
      mimeType: String(r.mime_type),
      byteSize: Number(r.byte_size),
      sha256Hash: String(r.sha256_hash),
      storageRelPath: String(r.storage_rel_path),
      encryptionIv: String(r.encryption_iv),
      encryptionTag: String(r.encryption_tag),
      scanStatus: String(r.scan_status) as ScanStatus,
      isPublicToCitizen: Number(r.is_public_to_citizen) === 1,
      createdAt: String(r.created_at),
    }));
  }

  // Messages & Internal Notes
  public addMessage(input: {
    caseId: string;
    senderUserId: string;
    senderRole: RoleCode;
    senderDisplayLabel: string;
    messageType: CaseMessageRecord['messageType'];
    body: string;
  }): CaseMessageRecord {
    const id = newId();
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO case_messages (id, case_id, sender_user_id, sender_role, sender_display_label, message_type, body, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, input.caseId, input.senderUserId, input.senderRole, input.senderDisplayLabel, input.messageType, input.body, ts);
    return {
      id,
      caseId: input.caseId,
      senderUserId: input.senderUserId,
      senderRole: input.senderRole,
      senderDisplayLabel: input.senderDisplayLabel,
      messageType: input.messageType,
      body: input.body,
      createdAt: ts,
    };
  }

  public listMessagesForCase(caseId: string): CaseMessageRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM case_messages WHERE case_id = ? ORDER BY created_at ASC')
      .all(caseId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      senderUserId: String(r.sender_user_id),
      senderRole: String(r.sender_role),
      senderDisplayLabel: String(r.sender_display_label),
      messageType: String(r.message_type) as CaseMessageRecord['messageType'],
      body: String(r.body),
      createdAt: String(r.created_at),
    }));
  }

  public addInternalNote(caseId: string, authorUserId: string, noteText: string): InternalNoteRecord {
    const id = newId();
    const ts = nowIso();
    this.db
      .prepare('INSERT INTO internal_notes (id, case_id, author_user_id, note_text, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, caseId, authorUserId, noteText, ts);
    const user = this.findUserById(authorUserId);
    return {
      id,
      caseId,
      authorUserId,
      authorName: user?.fullName,
      noteText,
      createdAt: ts,
    };
  }

  public listInternalNotesForCase(caseId: string): InternalNoteRecord[] {
    const rows = this.db
      .prepare(`
        SELECT n.*, u.full_name AS author_name
        FROM internal_notes n
        LEFT JOIN users u ON u.id = n.author_user_id
        WHERE n.case_id = ?
        ORDER BY n.created_at DESC
      `)
      .all(caseId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      authorUserId: String(r.author_user_id),
      authorName: r.author_name ? String(r.author_name) : undefined,
      noteText: String(r.note_text),
      createdAt: String(r.created_at),
    }));
  }

  // Responses & Approvals
  public saveDraftResponse(input: {
    caseId: string;
    draftedBy: string;
    legalBasisText: string;
    responseTitle: string;
    responseBody: string;
    attachmentId?: string | null;
    signatureMode?: 'WEB_APPROVAL' | 'DIGITAL_SIGNATURE';
  }): CaseResponseRecord {
    const ts = nowIso();
    const id = newId();
    const prevCount = (
      this.db.prepare('SELECT COALESCE(MAX(version_no), 0) AS maxv FROM case_responses WHERE case_id = ?').get(input.caseId) as {
        maxv: number;
      }
    ).maxv;
    const versionNo = prevCount + 1;

    this.db
      .prepare(`
        INSERT INTO case_responses (
          id, case_id, version_no, drafted_by, legal_basis_text, response_title, response_body,
          attachment_id, signature_mode, is_published_to_citizen, published_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
      `)
      .run(
        id,
        input.caseId,
        versionNo,
        input.draftedBy,
        input.legalBasisText,
        input.responseTitle,
        input.responseBody,
        input.attachmentId ?? null,
        input.signatureMode ?? 'WEB_APPROVAL',
        ts,
        ts
      );

    return this.listResponsesForCase(input.caseId, true)[0];
  }

  public listResponsesForCase(caseId: string, includeUnpublished: boolean): CaseResponseRecord[] {
    const sql = includeUnpublished
      ? `SELECT cr.*, u.full_name AS drafted_by_name, ca.original_filename AS attachment_filename
         FROM case_responses cr
         LEFT JOIN users u ON u.id = cr.drafted_by
         LEFT JOIN case_attachments ca ON ca.id = cr.attachment_id
         WHERE cr.case_id = ? ORDER BY cr.version_no DESC`
      : `SELECT cr.*, u.full_name AS drafted_by_name, ca.original_filename AS attachment_filename
         FROM case_responses cr
         LEFT JOIN users u ON u.id = cr.drafted_by
         LEFT JOIN case_attachments ca ON ca.id = cr.attachment_id
         WHERE cr.case_id = ? AND cr.is_published_to_citizen = 1 ORDER BY cr.version_no DESC`;
    const rows = this.db.prepare(sql).all(caseId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      versionNo: Number(r.version_no),
      draftedBy: includeUnpublished ? String(r.drafted_by) : '',
      draftedByName: includeUnpublished && r.drafted_by_name ? String(r.drafted_by_name) : 'Thanh tra CAND',
      legalBasisText: String(r.legal_basis_text),
      responseTitle: String(r.response_title),
      responseBody: String(r.response_body),
      attachmentId: r.attachment_id ? String(r.attachment_id) : null,
      attachmentFilename: r.attachment_filename ? String(r.attachment_filename) : null,
      signatureMode: String(r.signature_mode) as CaseResponseRecord['signatureMode'],
      isPublishedToCitizen: Number(r.is_published_to_citizen) === 1,
      publishedAt: r.published_at ? String(r.published_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public submitResponseForApproval(input: {
    caseId: string;
    responseId: string;
    submittedBy: string;
    submittedByRole: RoleCode;
    departmentName: string;
  }): ApprovalRecord {
    const existing = this.getCaseById(input.caseId);
    if (!existing) throw new Error('Case not found');
    const ts = nowIso();
    const approvalId = newId();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(`
          INSERT INTO approvals (id, case_id, response_id, submitted_by, reviewer_id, decision, decision_note, signature_mode, reviewed_at, created_at)
          VALUES (?, ?, ?, ?, NULL, 'PENDING', '', 'WEB_APPROVAL', NULL, ?)
        `)
        .run(approvalId, input.caseId, input.responseId, input.submittedBy, ts);

      this.db
        .prepare("UPDATE cases SET status = 'CHO_PHE_DUYET', updated_at = ? WHERE id = ?")
        .run(ts, input.caseId);

      this.db
        .prepare(`
          INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
          VALUES (?, ?, ?, 'CHO_PHE_DUYET', ?, ?, ?, ?, ?, ?)
        `)
        .run(
          newId(),
          input.caseId,
          existing.status,
          input.submittedBy,
          input.submittedByRole,
          input.departmentName,
          'Dự thảo văn bản trả lời đã được trình Lãnh đạo xem xét, phê duyệt.',
          `Trình duyệt dự thảo phản hồi #${input.responseId.slice(0, 8)}`,
          ts
        );

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.listApprovalsForCase(input.caseId)[0];
  }

  public reviewApprovalAndOptionallyPublish(input: {
    approvalId: string;
    reviewerId: string;
    reviewerRole: RoleCode;
    departmentName: string;
    decision: Exclude<ApprovalDecision, 'PENDING'>;
    decisionNote: string;
    publishToCitizen: boolean;
    signatureMode: 'WEB_APPROVAL' | 'DIGITAL_SIGNATURE';
  }): { approval: ApprovalRecord; caseRecord: CaseRecord } {
    const appRow = this.db.prepare('SELECT * FROM approvals WHERE id = ?').get(input.approvalId) as Record<string, unknown> | undefined;
    if (!appRow) throw new Error('Approval record not found');
    const caseId = String(appRow.case_id);
    const responseId = String(appRow.response_id);
    const existing = this.getCaseById(caseId);
    if (!existing) throw new Error('Case not found');

    const ts = nowIso();
    let nextStatus: CaseLifecycleStatus = 'YEU_CAU_CHINH_SUA';
    if (input.decision === 'APPROVED') {
      nextStatus = input.publishToCitizen ? 'DA_CO_KET_QUA' : 'DA_CO_KET_QUA';
    }

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare('UPDATE approvals SET reviewer_id = ?, decision = ?, decision_note = ?, signature_mode = ?, reviewed_at = ? WHERE id = ?')
        .run(input.reviewerId, input.decision, input.decisionNote, input.signatureMode, ts, input.approvalId);

      if (input.decision === 'APPROVED') {
        const respRow = this.db.prepare('SELECT attachment_id FROM case_responses WHERE id = ?').get(responseId) as
          | { attachment_id: string | null }
          | undefined;

        this.db
          .prepare('UPDATE case_responses SET signature_mode = ?, is_published_to_citizen = ?, published_at = ?, updated_at = ? WHERE id = ?')
          .run(input.signatureMode, input.publishToCitizen ? 1 : 0, input.publishToCitizen ? ts : null, ts, responseId);

        if (input.publishToCitizen && respRow?.attachment_id) {
          this.db
            .prepare('UPDATE case_attachments SET is_public_to_citizen = 1 WHERE id = ?')
            .run(respRow.attachment_id);
        }

        this.db
          .prepare('UPDATE cases SET status = ?, completed_at = COALESCE(completed_at, ?), updated_at = ? WHERE id = ?')
          .run(nextStatus, ts, ts, caseId);

        this.db
          .prepare(`
            INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            newId(),
            caseId,
            existing.status,
            nextStatus,
            input.reviewerId,
            input.reviewerRole,
            input.departmentName,
            input.publishToCitizen
              ? 'Lãnh đạo đã phê duyệt kết quả giải quyết và trả kết quả chính thức cho công dân.'
              : 'Lãnh đạo đã phê duyệt nội dung văn bản kết quả (chờ phát hành cho công dân).',
            `Quyết định phê duyệt (${input.signatureMode}): ${input.decisionNote}`,
            ts
          );
      } else {
        this.db
          .prepare("UPDATE cases SET status = 'YEU_CAU_CHINH_SUA', updated_at = ? WHERE id = ?")
          .run(ts, caseId);

        this.db
          .prepare(`
            INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
            VALUES (?, ?, ?, 'YEU_CAU_CHINH_SUA', ?, ?, ?, ?, ?, ?)
          `)
          .run(
            newId(),
            caseId,
            existing.status,
            input.reviewerId,
            input.reviewerRole,
            input.departmentName,
            'Hồ sơ đang được cán bộ rà soát, hoàn thiện văn bản trả lời trước khi phát hành.',
            `Lãnh đạo yêu cầu chỉnh sửa: ${input.decisionNote}`,
            ts
          );
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return {
      approval: this.listApprovalsForCase(caseId).find((a) => a.id === input.approvalId)!,
      caseRecord: this.getCaseById(caseId)!,
    };
  }

  public listApprovalsForCase(caseId: string): ApprovalRecord[] {
    const rows = this.db
      .prepare(`
        SELECT a.*, u1.full_name AS submitted_by_name, u2.full_name AS reviewer_name
        FROM approvals a
        LEFT JOIN users u1 ON u1.id = a.submitted_by
        LEFT JOIN users u2 ON u2.id = a.reviewer_id
        WHERE a.case_id = ?
        ORDER BY a.created_at DESC
      `)
      .all(caseId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      responseId: String(r.response_id),
      submittedBy: String(r.submitted_by),
      submittedByName: r.submitted_by_name ? String(r.submitted_by_name) : undefined,
      reviewerId: r.reviewer_id ? String(r.reviewer_id) : null,
      reviewerName: r.reviewer_name ? String(r.reviewer_name) : null,
      decision: String(r.decision) as ApprovalDecision,
      decisionNote: String(r.decision_note),
      signatureMode: String(r.signature_mode) as ApprovalRecord['signatureMode'],
      reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
      createdAt: String(r.created_at),
    }));
  }

  public markCitizenViewedResult(caseId: string, citizenUserId: string): CaseRecord | null {
    const existing = this.getCaseById(caseId);
    if (!existing || existing.citizenUserId !== citizenUserId) return null;
    if (existing.citizenViewedAt) return existing;
    const ts = nowIso();
    this.db
      .prepare('UPDATE cases SET citizen_viewed_at = ?, updated_at = ? WHERE id = ?')
      .run(ts, ts, caseId);
    return this.getCaseById(caseId);
  }

  public saveSatisfactionRating(caseId: string, citizenUserId: string, rating: number, comment: string): SatisfactionRatingRecord {
    const ts = nowIso();
    const id = newId();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(`
          INSERT INTO satisfaction_ratings (id, case_id, citizen_user_id, rating, comment, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(case_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment
        `)
        .run(id, caseId, citizenUserId, rating, comment, ts);

      const existing = this.getCaseById(caseId);
      if (existing && existing.status === 'DA_CO_KET_QUA') {
        this.db.prepare("UPDATE cases SET status = 'HOAN_THANH', completed_at = COALESCE(completed_at, ?), updated_at = ? WHERE id = ?").run(ts, ts, caseId);
        this.db
          .prepare(`
            INSERT INTO case_history (id, case_id, from_status, to_status, actor_user_id, actor_role, department_name, public_summary, internal_detail, created_at)
            VALUES (?, ?, 'DA_CO_KET_QUA', 'HOAN_THANH', ?, 'CONG_DAN', 'Công dân phản hồi', ?, ?, ?)
          `)
          .run(newId(), caseId, citizenUserId, `Công dân đã xem kết quả và gửi đánh giá ${rating}/5 sao.`, comment, ts);
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
    return this.getRatingForCase(caseId)!;
  }

  public getRatingForCase(caseId: string): SatisfactionRatingRecord | null {
    const r = this.db.prepare('SELECT * FROM satisfaction_ratings WHERE case_id = ?').get(caseId) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      caseId: String(r.case_id),
      citizenUserId: String(r.citizen_user_id),
      rating: Number(r.rating),
      comment: String(r.comment),
      createdAt: String(r.created_at),
    };
  }

  // Notifications & Dispatch Hooks (NEVER include PII or petition content)
  public createNotification(input: {
    userId: string;
    caseId?: string | null;
    caseCode?: string | null;
    channel?: NotificationRecord['channel'];
    title: string;
    messagePreview: string;
  }): NotificationRecord {
    const id = newId();
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO notifications (id, user_id, case_id, case_code, channel, title, message_preview, is_read, read_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)
      `)
      .run(id, input.userId, input.caseId ?? null, input.caseCode ?? null, input.channel ?? 'WEB', input.title, input.messagePreview, ts);
    return {
      id,
      userId: input.userId,
      caseId: input.caseId ?? null,
      caseCode: input.caseCode ?? null,
      channel: input.channel ?? 'WEB',
      title: input.title,
      messagePreview: input.messagePreview,
      isRead: false,
      readAt: null,
      createdAt: ts,
    };
  }

  public listNotificationsForUser(userId: string): { items: NotificationRecord[]; unreadCount: number } {
    const rows = this.db
      .prepare("SELECT * FROM notifications WHERE user_id = ? AND channel = 'WEB' ORDER BY created_at DESC LIMIT 60")
      .all(userId) as Array<Record<string, unknown>>;
    const items = rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      caseId: r.case_id ? String(r.case_id) : null,
      caseCode: r.case_code ? String(r.case_code) : null,
      channel: String(r.channel) as NotificationRecord['channel'],
      title: String(r.title),
      messagePreview: String(r.message_preview),
      isRead: Number(r.is_read) === 1,
      readAt: r.read_at ? String(r.read_at) : null,
      createdAt: String(r.created_at),
    }));
    const unreadCount = items.filter((i) => !i.isRead).length;
    return { items, unreadCount };
  }

  public markNotificationRead(userId: string, notifId: string | 'ALL'): void {
    const ts = nowIso();
    if (notifId === 'ALL') {
      this.db.prepare('UPDATE notifications SET is_read = 1, read_at = ? WHERE user_id = ? AND is_read = 0').run(ts, userId);
    } else {
      this.db.prepare('UPDATE notifications SET is_read = 1, read_at = ? WHERE id = ? AND user_id = ?').run(ts, notifId, userId);
    }
  }

  // Audit Logs
  public addAuditLog(input: {
    actorUserId: string | null;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    ipAddress?: string;
    userAgent?: string;
    metadata?: Record<string, unknown>;
  }): AuditLogRecord {
    const id = newId();
    const ts = nowIso();
    const metaStr = JSON.stringify(input.metadata ?? {});
    this.db
      .prepare(`
        INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, ip_address, user_agent, metadata_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.actorUserId,
        input.actorRole,
        input.action,
        input.targetType,
        input.targetId,
        input.ipAddress ?? '',
        input.userAgent ?? '',
        metaStr,
        ts
      );
    return {
      id,
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      ipAddress: input.ipAddress ?? '',
      userAgent: input.userAgent ?? '',
      metadataJson: metaStr,
      createdAt: ts,
    };
  }

  public listAuditLogs(limit = 100, actionFilter?: string): AuditLogRecord[] {
    const sql = actionFilter
      ? `SELECT a.*, u.username AS actor_username FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id WHERE a.action = ? ORDER BY a.created_at DESC LIMIT ?`
      : `SELECT a.*, u.username AS actor_username FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id ORDER BY a.created_at DESC LIMIT ?`;
    const rows = (actionFilter
      ? this.db.prepare(sql).all(actionFilter, limit)
      : this.db.prepare(sql).all(limit)) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      actorUsername: r.actor_username ? String(r.actor_username) : null,
      actorRole: String(r.actor_role),
      action: String(r.action),
      targetType: String(r.target_type),
      targetId: String(r.target_id),
      ipAddress: String(r.ip_address),
      userAgent: String(r.user_agent),
      metadataJson: String(r.metadata_json),
      createdAt: String(r.created_at),
    }));
  }

  // Live SQL-Computed Analytics & 10 KPIs
  public computeLiveOverviewAnalytics(filters: {
    departmentId?: string;
    petitionType?: string;
    fromDate?: string;
    toDate?: string;
  } = {}) {
    const where: string[] = ["c.status <> 'NHAP'"];
    const params: string[] = [];

    if (filters.departmentId && filters.departmentId !== 'ALL') {
      where.push('c.current_department_id = ?');
      params.push(filters.departmentId);
    }
    if (filters.petitionType && filters.petitionType !== 'ALL') {
      where.push('c.petition_type = ?');
      params.push(filters.petitionType);
    }
    if (filters.fromDate) {
      where.push('c.created_at >= ?');
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      where.push('c.created_at <= ?');
      params.push(filters.toDate + 'T23:59:59.999Z');
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const rows = this.db.prepare(`${this.caseSelectSql()} ${whereSql}`).all(...params) as Array<Record<string, unknown>>;
    const cases = rows.map((r) => this.mapCaseRow(r));

    const ratingRows = this.db
      .prepare(`
        SELECT sr.rating FROM satisfaction_ratings sr
        JOIN cases c ON c.id = sr.case_id
        ${whereSql}
      `)
      .all(...params) as Array<{ rating: number }>;

    const nowMs = Date.now();
    const todayPrefix = new Date(nowMs).toISOString().slice(0, 10);

    let receivedToday = 0;
    let awaitingReceive = 0;
    let awaitingSupplement = 0;
    let inProgress = 0;
    let awaitingApproval = 0;
    let nearDeadline = 0;
    let overdue = 0;
    let completed = 0;

    for (const c of cases) {
      if ((c.submittedAt || c.createdAt).startsWith(todayPrefix)) receivedToday += 1;
      if (c.status === 'DA_GUI') awaitingReceive += 1;
      if (c.status === 'CHO_BO_SUNG') awaitingSupplement += 1;
      if (c.status === 'DA_TIEP_NHAN' || c.status === 'DANG_XU_LY' || c.status === 'YEU_CAU_CHINH_SUA') inProgress += 1;
      if (c.status === 'CHO_PHE_DUYET') awaitingApproval += 1;
      if (c.status === 'DA_CO_KET_QUA' || c.status === 'HOAN_THANH' || c.status === 'CHUYEN_CO_QUAN_THAM_QUYEN') {
        completed += 1;
      } else {
        const badge = computeSlaBadge(c.dueAt, c.status, nowMs);
        if (badge === 'SAP_DEN_HAN') nearDeadline += 1;
        if (badge === 'QUA_HAN') overdue += 1;
      }
    }

    const avgRating =
      ratingRows.length > 0
        ? Number((ratingRows.reduce((s, r) => s + r.rating, 0) / ratingRows.length).toFixed(1))
        : 0;
    const satisfactionRate =
      ratingRows.length > 0
        ? Math.round((ratingRows.filter((r) => r.rating >= 4).length / ratingRows.length) * 100)
        : 0;

    const byType = ['Phản ánh', 'Kiến nghị', 'Khiếu nại', 'Tố cáo'].map((t) => ({
      name: t,
      value: cases.filter((c) => c.petitionType === t).length,
    }));

    const byStatus = [
      'DA_GUI',
      'CHO_BO_SUNG',
      'DA_TIEP_NHAN',
      'DANG_XU_LY',
      'CHO_PHE_DUYET',
      'YEU_CAU_CHINH_SUA',
      'DA_CO_KET_QUA',
      'HOAN_THANH',
    ].map((st) => ({
      status: st,
      count: cases.filter((c) => c.status === st).length,
    }));

    const deptCountsMap = new Map<string, number>();
    for (const c of cases) {
      const dn = c.currentDepartmentName || 'Chưa phân đơn vị';
      deptCountsMap.set(dn, (deptCountsMap.get(dn) || 0) + 1);
    }
    const byDepartment = Array.from(deptCountsMap.entries()).map(([department, count]) => ({
      department,
      count,
    }));

    const monthMap = new Map<string, { received: number; completed: number }>();
    for (const c of cases) {
      const ym = (c.submittedAt || c.createdAt).slice(0, 7);
      const cur = monthMap.get(ym) || { received: 0, completed: 0 };
      cur.received += 1;
      if (c.status === 'DA_CO_KET_QUA' || c.status === 'HOAN_THANH') {
        cur.completed += 1;
      }
      monthMap.set(ym, cur);
    }
    const monthlyTrend = Array.from(monthMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({
        month,
        received: v.received,
        completed: v.completed,
        completionRate: v.received > 0 ? Math.round((v.completed / v.received) * 100) : 0,
      }));

    const ratingBreakdown = [5, 4, 3, 2, 1].map((star) => ({
      stars: `${star} sao`,
      count: ratingRows.filter((r) => r.rating === star).length,
    }));

    return {
      kpis: {
        totalReceived: cases.length,
        receivedToday,
        awaitingReceive,
        awaitingSupplement,
        inProgress,
        awaitingApproval,
        nearDeadline,
        overdue,
        completed,
        satisfactionRate,
        avgRating,
        ratedCount: ratingRows.length,
      },
      charts: {
        byType,
        byStatus,
        byDepartment,
        monthlyTrend,
        ratingBreakdown,
      },
      filteredCases: cases,
    };
  }

  // -------------------------------------------------------------------------
  // Organization Overview, Staff Transfer/Assignment History & Team Stats
  // -------------------------------------------------------------------------
  public getOrgOverview(filters: { provinceName?: string; communeUnitName?: string } = {}): {
    teams: TeamOrgCard[];
    legacyUnassignedCount: number;
    totalStaffCount: number;
    activeStaffCount: number;
  } {
    const staffWhere: string[] = ["u.role_code IN ('CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO', 'QUAN_TRI_VIEN')"];
    const staffParams: string[] = [];
    if (filters.provinceName && filters.provinceName !== 'ALL') {
      staffWhere.push('sp.province_name = ?');
      staffParams.push(filters.provinceName);
    }
    if (filters.communeUnitName && filters.communeUnitName.trim()) {
      staffWhere.push('LOWER(sp.commune_unit_name) LIKE ?');
      staffParams.push(`%${filters.communeUnitName.trim().toLowerCase()}%`);
    }

    const staffRows = this.db
      .prepare(`${this.getUserSelectBase()} WHERE ${staffWhere.join(' AND ')} ORDER BY u.full_name ASC`)
      .all(...staffParams) as Array<Record<string, unknown>>;
    const staffList = staffRows.map((r) => this.toPublicUser(this.mapUserRow(r)));

    // Counts only — safe for QUAN_TRI_VIEN without exposing any citizen case content or PII.
    const caseRows = this.db
      .prepare("SELECT status, due_at, assigned_team_code, co_team_code FROM cases WHERE status <> 'NHAP'")
      .all() as Array<{
      status: CaseLifecycleStatus;
      due_at: string | null;
      assigned_team_code: string | null;
      co_team_code: string | null;
    }>;

    const nowMs = Date.now();
    const allDefs = [COMMUNE_COMMAND_TEAM, ...COMMUNE_WORK_TEAMS];

    const teams: TeamOrgCard[] = allDefs.map((def) => {
      const members = staffList.filter((s) => s.workTeamCode === def.code);
      const activeMembers = members.filter((s) => s.status === 'ACTIVE');

      const leader = members.find((s) => {
        const p = (s.positionTitle || '').trim().toLowerCase();
        return def.isCommand ? p === 'trưởng công an cấp xã' : p === 'tổ trưởng';
      });
      const deputy = members.find((s) => {
        const p = (s.positionTitle || '').trim().toLowerCase();
        return def.isCommand ? p === 'phó trưởng công an cấp xã' : p === 'phó tổ trưởng';
      });

      let totalCases = 0;
      let inProgressCases = 0;
      let completedCases = 0;
      let overdueCases = 0;

      for (const c of caseRows) {
        if (c.assigned_team_code === def.code || c.co_team_code === def.code) {
          totalCases += 1;
          const isDone =
            c.status === 'DA_CO_KET_QUA' ||
            c.status === 'HOAN_THANH' ||
            c.status === 'CHUYEN_CO_QUAN_THAM_QUYEN';
          if (isDone) {
            completedCases += 1;
          } else {
            inProgressCases += 1;
            if (computeSlaBadge(c.due_at, c.status, nowMs) === 'QUA_HAN') {
              overdueCases += 1;
            }
          }
        }
      }

      return {
        teamCode: def.code,
        teamName: def.name,
        shortName: def.shortName,
        order: def.order,
        isCommand: def.isCommand,
        leaderName: leader?.fullName ?? null,
        leaderRank: leader?.rankTitle ?? null,
        deputyName: deputy?.fullName ?? null,
        deputyRank: deputy?.rankTitle ?? null,
        totalStaff: members.length,
        activeStaff: activeMembers.length,
        totalCases,
        inProgressCases,
        completedCases,
        overdueCases,
      };
    });

    const legacyUnassignedCount = staffList.filter((s) => !s.workTeamCode).length;

    return {
      teams,
      legacyUnassignedCount,
      totalStaffCount: staffList.length,
      activeStaffCount: staffList.filter((s) => s.status === 'ACTIVE').length,
    };
  }

  public listStaffHistory(userId: string): {
    transfers: StaffTransferRecord[];
    assignments: StaffAssignmentAuditItem[];
  } {
    const transferRows = this.db
      .prepare(`
        SELECT t.*,
          d1.name AS from_department_name,
          d2.name AS to_department_name,
          u.full_name AS transferred_by_name
        FROM staff_transfer_history t
        LEFT JOIN departments d1 ON d1.id = t.from_department_id
        LEFT JOIN departments d2 ON d2.id = t.to_department_id
        LEFT JOIN users u ON u.id = t.transferred_by
        WHERE t.user_id = ?
        ORDER BY t.created_at DESC
        LIMIT 100
      `)
      .all(userId) as Array<Record<string, unknown>>;

    const transfers: StaffTransferRecord[] = transferRows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      fromDepartmentId: r.from_department_id ? String(r.from_department_id) : null,
      fromDepartmentName: r.from_department_name ? String(r.from_department_name) : null,
      toDepartmentId: r.to_department_id ? String(r.to_department_id) : null,
      toDepartmentName: r.to_department_name ? String(r.to_department_name) : null,
      fromTeamCode: r.from_team_code ? String(r.from_team_code) : null,
      fromTeamName: r.from_team_code ? getWorkTeamName(String(r.from_team_code)) : null,
      toTeamCode: r.to_team_code ? String(r.to_team_code) : null,
      toTeamName: r.to_team_code ? getWorkTeamName(String(r.to_team_code)) : null,
      fromPosition: r.from_position ? String(r.from_position) : null,
      toPosition: r.to_position ? String(r.to_position) : null,
      reason: String(r.reason || ''),
      transferredBy: r.transferred_by ? String(r.transferred_by) : null,
      transferredByName: r.transferred_by_name ? String(r.transferred_by_name) : null,
      createdAt: String(r.created_at),
    }));

    // Non-PII assignment metadata only (no citizen title, content, sender info, or attachments)
    const assignRows = this.db
      .prepare(`
        SELECT ca.id, ca.case_id, c.case_code, c.status AS case_status,
          ca.primary_staff_id, ca.lead_team_name, ca.co_team_name,
          ca.due_at, ca.is_active, ca.created_at,
          u.full_name AS assigned_by_name
        FROM case_assignments ca
        JOIN cases c ON c.id = ca.case_id
        LEFT JOIN users u ON u.id = ca.assigned_by
        WHERE ca.primary_staff_id = ? OR ca.co_handler_staff_id = ?
        ORDER BY ca.created_at DESC
        LIMIT 100
      `)
      .all(userId, userId) as Array<Record<string, unknown>>;

    const assignments: StaffAssignmentAuditItem[] = assignRows.map((r) => ({
      id: String(r.id),
      caseId: String(r.case_id),
      caseCode: String(r.case_code),
      caseStatus: String(r.case_status) as CaseLifecycleStatus,
      roleInCase: String(r.primary_staff_id) === userId ? 'PRIMARY' : 'CO_HANDLER',
      leadTeamName: r.lead_team_name ? String(r.lead_team_name) : null,
      coTeamName: r.co_team_name ? String(r.co_team_name) : null,
      assignedByName: r.assigned_by_name ? String(r.assigned_by_name) : null,
      dueAt: r.due_at ? String(r.due_at) : null,
      isActive: Number(r.is_active) === 1,
      createdAt: String(r.created_at),
    }));

    return { transfers, assignments };
  }

  public computeTeamStatsAnalytics(filters: {
    period?: string;
    fromDate?: string;
    toDate?: string;
  } = {}): {
    period: string;
    fromDate: string | null;
    toDate: string | null;
    teams: TeamStatsRow[];
    totals: {
      totalCases: number;
      receivedCount: number;
      inProgressCount: number;
      completedCount: number;
      overdueCount: number;
      onTimeRate: number;
      avgProcessingDays: number;
      avgRating: number;
      satisfactionRate: number;
      ratedCount: number;
      unassignedTeamCases: number;
    };
  } {
    const range = computeDateRangeForPeriod(filters.period, filters.fromDate, filters.toDate);
    const where: string[] = ["c.status <> 'NHAP'"];
    const params: string[] = [];

    if (range.fromDate) {
      where.push('c.created_at >= ?');
      params.push(range.fromDate);
    }
    if (range.toDate) {
      where.push('c.created_at <= ?');
      params.push(range.toDate + 'T23:59:59.999Z');
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const rows = this.db
      .prepare(`
        SELECT c.id, c.status, c.assigned_team_code, c.received_at, c.submitted_at, c.created_at, c.due_at, c.completed_at,
               sr.rating
        FROM cases c
        LEFT JOIN satisfaction_ratings sr ON sr.case_id = c.id
        ${whereSql}
      `)
      .all(...params) as Array<{
      id: string;
      status: CaseLifecycleStatus;
      assigned_team_code: string | null;
      received_at: string | null;
      submitted_at: string | null;
      created_at: string;
      due_at: string | null;
      completed_at: string | null;
      rating: number | null;
    }>;

    const nowMs = Date.now();

    const buildStats = (list: typeof rows) => {
      let receivedCount = 0;
      let inProgressCount = 0;
      let completedCount = 0;
      let overdueCount = 0;
      let completedOnTime = 0;
      let totalProcessingDays = 0;
      let processingDaysCount = 0;
      const ratings: number[] = [];

      for (const c of list) {
        const isDone =
          c.status === 'DA_CO_KET_QUA' ||
          c.status === 'HOAN_THANH' ||
          c.status === 'CHUYEN_CO_QUAN_THAM_QUYEN';
        if (c.status === 'DA_GUI' || c.status === 'CHO_BO_SUNG') {
          receivedCount += 1;
        }
        if (isDone) {
          completedCount += 1;
          if (c.completed_at && c.due_at) {
            if (Date.parse(c.completed_at) <= Date.parse(c.due_at)) {
              completedOnTime += 1;
            }
          } else {
            completedOnTime += 1;
          }
          const startIso = c.received_at || c.submitted_at || c.created_at;
          const endIso = c.completed_at;
          if (startIso && endIso) {
            const diffDays = (Date.parse(endIso) - Date.parse(startIso)) / 86_400_000;
            if (Number.isFinite(diffDays) && diffDays >= 0) {
              totalProcessingDays += diffDays;
              processingDaysCount += 1;
            }
          }
        } else {
          if (c.status === 'DA_TIEP_NHAN' || c.status === 'DANG_XU_LY' || c.status === 'CHO_PHE_DUYET' || c.status === 'YEU_CAU_CHINH_SUA') {
            inProgressCount += 1;
          }
          if (computeSlaBadge(c.due_at, c.status, nowMs) === 'QUA_HAN') {
            overdueCount += 1;
          }
        }
        if (typeof c.rating === 'number' && Number.isFinite(c.rating)) {
          ratings.push(c.rating);
        }
      }

      const onTimeRate = completedCount > 0 ? Math.round((completedOnTime / completedCount) * 100) : 0;
      const avgProcessingDays =
        processingDaysCount > 0 ? Number((totalProcessingDays / processingDaysCount).toFixed(1)) : 0;
      const avgRating =
        ratings.length > 0 ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)) : 0;
      const satisfactionRate =
        ratings.length > 0 ? Math.round((ratings.filter((r) => r >= 4).length / ratings.length) * 100) : 0;

      return {
        totalCases: list.length,
        receivedCount,
        inProgressCount,
        completedCount,
        overdueCount,
        onTimeRate,
        avgProcessingDays,
        avgRating,
        satisfactionRate,
        ratedCount: ratings.length,
      };
    };

    const teams: TeamStatsRow[] = COMMUNE_WORK_TEAMS.map((def) => {
      const subset = rows.filter((r) => r.assigned_team_code === def.code);
      return {
        teamCode: def.code,
        teamName: def.name,
        shortName: def.shortName,
        ...buildStats(subset),
      };
    });

    const unassignedTeamCases = rows.filter(
      (r) => !r.assigned_team_code || !COMMUNE_WORK_TEAMS.some((t) => t.code === r.assigned_team_code)
    ).length;

    const totals = {
      ...buildStats(rows),
      unassignedTeamCases,
    };

    return {
      period: filters.period || 'all',
      fromDate: range.fromDate ?? null,
      toDate: range.toDate ?? null,
      teams,
      totals,
    };
  }

  // -------------------------------------------------------------------------
  // Site Media Overrides (Persistent Archival & Missing Image Uploads)
  // -------------------------------------------------------------------------
  private mapMediaOverrideRow(row: Record<string, unknown>): SiteMediaOverrideRecord {
    return {
      assetId: String(row.asset_id),
      src: String(row.src ?? ''),
      storageFilename: row.storage_filename ? String(row.storage_filename) : null,
      mimeType: row.mime_type ? String(row.mime_type) : null,
      byteSize: row.byte_size !== null && row.byte_size !== undefined ? Number(row.byte_size) : null,
      caption: row.caption !== null && row.caption !== undefined ? String(row.caption) : null,
      provider: row.provider !== null && row.provider !== undefined ? String(row.provider) : null,
      timePeriod: row.time_period !== null && row.time_period !== undefined ? String(row.time_period) : null,
      sourceArticleUrl:
        row.source_article_url !== null && row.source_article_url !== undefined
          ? String(row.source_article_url)
          : null,
      author: row.author !== null && row.author !== undefined ? String(row.author) : null,
      verificationStatus:
        row.verification_status !== null && row.verification_status !== undefined
          ? String(row.verification_status)
          : null,
      updatedBy: row.updated_by ? String(row.updated_by) : null,
      updatedByName: row.updated_by_name ? String(row.updated_by_name) : null,
      updatedAt: String(row.updated_at),
    };
  }

  public listSiteMediaOverrides(): SiteMediaOverrideRecord[] {
    const rows = this.db
      .prepare(`
        SELECT m.*, u.full_name AS updated_by_name
        FROM site_media_overrides m
        LEFT JOIN users u ON u.id = m.updated_by
        ORDER BY m.updated_at DESC
      `)
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapMediaOverrideRow(r));
  }

  public getSiteMediaOverride(assetId: string): SiteMediaOverrideRecord | null {
    const row = this.db
      .prepare(`
        SELECT m.*, u.full_name AS updated_by_name
        FROM site_media_overrides m
        LEFT JOIN users u ON u.id = m.updated_by
        WHERE m.asset_id = ?
        LIMIT 1
      `)
      .get(assetId) as Record<string, unknown> | undefined;
    return row ? this.mapMediaOverrideRow(row) : null;
  }

  public upsertSiteMediaOverride(input: {
    assetId: string;
    src: string;
    storageFilename?: string | null;
    mimeType?: string | null;
    byteSize?: number | null;
    caption?: string | null;
    provider?: string | null;
    timePeriod?: string | null;
    sourceArticleUrl?: string | null;
    author?: string | null;
    verificationStatus?: string | null;
    updatedBy: string;
  }): SiteMediaOverrideRecord {
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO site_media_overrides (
          asset_id, src, storage_filename, mime_type, byte_size,
          caption, provider, time_period, source_article_url,
          author, verification_status, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(asset_id) DO UPDATE SET
          src = excluded.src,
          storage_filename = excluded.storage_filename,
          mime_type = excluded.mime_type,
          byte_size = excluded.byte_size,
          caption = excluded.caption,
          provider = excluded.provider,
          time_period = excluded.time_period,
          source_article_url = excluded.source_article_url,
          author = excluded.author,
          verification_status = excluded.verification_status,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at
      `)
      .run(
        input.assetId,
        input.src,
        input.storageFilename ?? null,
        input.mimeType ?? null,
        input.byteSize ?? null,
        input.caption ?? null,
        input.provider ?? null,
        input.timePeriod ?? null,
        input.sourceArticleUrl ?? null,
        input.author ?? null,
        input.verificationStatus ?? null,
        input.updatedBy,
        ts
      );
    const saved = this.getSiteMediaOverride(input.assetId);
    if (!saved) {
      throw new Error('Không thể lưu cấu hình ảnh tư liệu.');
    }
    return saved;
  }

  public deleteSiteMediaOverride(assetId: string): SiteMediaOverrideRecord | null {
    const existing = this.getSiteMediaOverride(assetId);
    if (!existing) return null;
    this.db.prepare('DELETE FROM site_media_overrides WHERE asset_id = ?').run(assetId);
    return existing;
  }

  public countMediaFilenameRefs(filename: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM site_media_overrides WHERE storage_filename = ?')
      .get(filename) as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  // -------------------------------------------------------------------------
  // Atomic Database Backup & Verified Restore
  // -------------------------------------------------------------------------
  public async createBackupBuffer(): Promise<{ buffer: Buffer; sha256: string; filename: string; createdAt: string }> {
    const tmpFile = path.join(os.tmpdir(), `thanhtraso-backup-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.sqlite`);
    try {
      await backup(this.db, tmpFile);
      const buffer = fs.readFileSync(tmpFile);
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      return {
        buffer,
        sha256,
        filename: `thanhtraso-backup-${stamp}.sqlite`,
        createdAt: nowIso(),
      };
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  }

  public restoreFromBackupBuffer(buffer: Buffer): { tableCount: number; restoredCasesCount: number; restoredUsersCount: number } {
    if (buffer.length < 100 || buffer.subarray(0, 15).toString('ascii') !== 'SQLite format 3') {
      throw new Error('Tệp sao lưu không phải định dạng cơ sở dữ liệu SQLite hợp lệ.');
    }

    const stagingFile = path.join(os.tmpdir(), `thanhtraso-restore-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.sqlite`);
    fs.writeFileSync(stagingFile, buffer);

    let testDb: DatabaseSync | null = null;
    try {
      testDb = new DatabaseSync(stagingFile);
      const integrity = testDb.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
      if (!integrity || integrity.integrity_check !== 'ok') {
        throw new Error('Kiểm tra toàn vẹn cơ sở dữ liệu (integrity_check) thất bại.');
      }

      const tables = (
        testDb.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>
      ).map((t) => t.name);

      for (const reqTable of REQUIRED_CORE_TABLES) {
        if (!tables.includes(reqTable)) {
          throw new Error(`Bản sao lưu thiếu bảng cấu trúc bắt buộc: ${reqTable}`);
        }
      }

      const restoredCasesCount = (testDb.prepare('SELECT COUNT(*) AS cnt FROM cases').get() as { cnt: number }).cnt;
      const restoredUsersCount = (testDb.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
      testDb.close();
      testDb = null;

      // Atomically replace live DB
      this.close();
      for (const suffix of ['', '-wal', '-shm']) {
        const target = `${this.dbPath}${suffix}`;
        if (suffix === '') {
          fs.copyFileSync(stagingFile, target);
        } else if (fs.existsSync(target)) {
          fs.unlinkSync(target);
        }
      }
      this.db = this.openDatabase(this.dbPath);
      this.runMigrations();
      this.seedMasterData();
      this.nd273 = new Nd273Store(this.db);

      return {
        tableCount: tables.length,
        restoredCasesCount,
        restoredUsersCount,
      };
    } catch (err) {
      if (testDb) {
        try {
          testDb.close();
        } catch {
          // ignore
        }
      }
      // Ensure live db stays open if failure happened before close
      throw err;
    } finally {
      if (fs.existsSync(stagingFile)) fs.unlinkSync(stagingFile);
    }
  }
}
