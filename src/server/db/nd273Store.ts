import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  evaluateUnitInspectionStaffing,
  INSPECTION_AGENCY_REGISTRY,
  isForbiddenNewInspectionAgencyName,
  isLegacyDeprecatedUnitName,
} from '../organization.ts';
import {
  checkTransition2027Flag,
  DEFAULT_DEADLINE_RULES,
  DEFAULT_HOLIDAYS_VN,
  toVnDateString,
} from '../deadlineEngine.ts';
import type {
  CaseTaskRecord,
  CrimeSourceRecord,
  DeadlineRuleRecord,
  HolidayCalendarRecord,
  InspectionAgencyRecord,
  InspectionCaseRecord,
  InspectorProfileRecord,
  IntakeChannel,
  ProceduralDelegationRecord,
  SubmissionSheetRecord,
  UnitStaffingConfigRecord,
} from '../types.ts';

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  return crypto.randomUUID();
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw ?? '')) as T;
  } catch {
    return fallback;
  }
}

export interface CaseGovernancePatch {
  intakeChoice?: string | null;
  intakeChannel?: IntakeChannel;
  actualReceivedAt?: string | null;
  registeredAt?: string | null;
  incomingRegisterNo?: string | null;
  acceptedAt?: string | null;
  transferredAt?: string | null;
  workflowBranch?: string | null;
  proposedAction?: string | null;
  resolvingAuthority?: string | null;
  signingAuthority?: string | null;
  legalBasis?: string | null;
  deadlineRuleCode?: string | null;
  isImmediateAlert?: boolean;
  needsAuthorityReview?: boolean;
  legacyUnitName?: string | null;
  isLegacyReview?: boolean;
  isUrgent?: boolean;
  conflictExcludeTeamCode?: string | null;
  excludeWardChiefDeputy?: boolean;
  complaintInstance?: number | null;
  hasFirstInstanceDecision?: boolean;
  inspectionCaseId?: string | null;
  inspectionSubKind?: string | null;
  isReferringSpecialAgency?: boolean;
  transition2027Flag?: boolean;
  transferStatus?: string | null;
  handoverReceiptNo?: string | null;
  handoverConfirmedAt?: string | null;
  deliveryError?: string | null;
  senderType?: string | null;
}

export interface CaseGovernanceRow {
  caseId: string;
  intakeChoice: string | null;
  intakeChannel: string;
  actualReceivedAt: string | null;
  registeredAt: string | null;
  incomingRegisterNo: string | null;
  acceptedAt: string | null;
  transferredAt: string | null;
  workflowBranch: string | null;
  proposedAction: string | null;
  resolvingAuthority: string | null;
  signingAuthority: string | null;
  legalBasis: string | null;
  deadlineRuleCode: string | null;
  isImmediateAlert: boolean;
  needsAuthorityReview: boolean;
  legacyUnitName: string | null;
  isLegacyReview: boolean;
  isUrgent: boolean;
  versionNo: number;
  conflictExcludeTeamCode: string | null;
  excludeWardChiefDeputy: boolean;
  complaintInstance: number | null;
  hasFirstInstanceDecision: boolean;
  inspectionCaseId: string | null;
  inspectionSubKind: string | null;
  isReferringSpecialAgency: boolean;
  transition2027Flag: boolean;
  transferStatus: string | null;
  handoverReceiptNo: string | null;
  handoverConfirmedAt: string | null;
  deliveryError: string | null;
  senderType: string | null;
}

export class Nd273Store {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.runAdditiveMigrations();
    this.seedDefaults();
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

  public runAdditiveMigrations(): void {
    // Non-destructive columns on existing tables (all existing records preserved)
    this.addColumnIfMissing('staff_profiles', 'inspection_agency_code', 'TEXT NULL');
    this.addColumnIfMissing('staff_profiles', 'inspector_position', 'TEXT NULL');
    this.addColumnIfMissing('staff_profiles', 'inspector_grade', 'TEXT NULL');

    this.addColumnIfMissing('cases', 'intake_choice', "TEXT NULL DEFAULT 'A'");
    this.addColumnIfMissing('cases', 'intake_channel', "TEXT NOT NULL DEFAULT 'WEB'");
    this.addColumnIfMissing('cases', 'actual_received_at', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'registered_at', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'incoming_register_no', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'accepted_at', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'transferred_at', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'workflow_branch', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'proposed_action', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'resolving_authority', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'signing_authority', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'legal_basis', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'deadline_rule_code', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'is_immediate_alert', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'needs_authority_review', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'legacy_unit_name', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'is_legacy_review', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'is_urgent', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'version_no', 'INTEGER NOT NULL DEFAULT 1');
    this.addColumnIfMissing('cases', 'conflict_exclude_team_code', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'exclude_ward_chief_deputy', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'complaint_instance', 'INTEGER NULL');
    this.addColumnIfMissing('cases', 'has_first_instance_decision', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'inspection_case_id', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'inspection_sub_kind', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'is_referring_special_agency', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'transition_2027_flag', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('cases', 'transfer_status', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'handover_receipt_no', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'handover_confirmed_at', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'delivery_error', 'TEXT NULL');
    this.addColumnIfMissing('cases', 'sender_type', "TEXT NULL DEFAULT 'CA_NHAN'");

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS inspection_agencies (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        group_code TEXT NOT NULL CHECK (group_code IN ('THANH_TRA_BO', 'THANH_TRA_TINH', 'THANH_TRA_CUC')),
        name TEXT NOT NULL,
        short_name TEXT NOT NULL,
        advises_title TEXT NOT NULL,
        legal_basis TEXT NOT NULL,
        scope_summary TEXT NOT NULL,
        is_internal_only INTEGER NOT NULL DEFAULT 0,
        has_delegated_state_inspection INTEGER NOT NULL DEFAULT 0,
        province_name TEXT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        is_legacy_deprecated INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inspector_profiles (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        inspection_agency_code TEXT NULL,
        inspector_position TEXT NOT NULL,
        inspector_grade TEXT NULL,
        team_role TEXT NULL,
        inspection_decision_no TEXT NULL,
        effective_from TEXT NOT NULL,
        effective_to TEXT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS unit_staffing_configs (
        id TEXT PRIMARY KEY,
        unit_code TEXT NOT NULL UNIQUE,
        unit_name TEXT NOT NULL,
        province_name TEXT NULL,
        staff_count_simulated INTEGER NULL,
        is_confirmed_by_unit INTEGER NOT NULL DEFAULT 0,
        assigned_mode TEXT NOT NULL DEFAULT 'CHUA_XAC_NHAN' CHECK (assigned_mode IN ('CHUYEN_TRACH', 'KIEM_NHIEM', 'CHUA_XAC_NHAN')),
        assigned_officer_count INTEGER NULL,
        decision_note TEXT NOT NULL DEFAULT '',
        updated_by TEXT NULL REFERENCES users(id),
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS procedural_delegations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        investigator_grade TEXT NOT NULL CHECK (investigator_grade IN ('DIEU_TRA_VIEN_TRUNG_CAP', 'DIEU_TRA_VIEN_CAO_CAP', 'DIEU_TRA_VIEN_SO_CAP', 'KHONG')),
        position_at_ward TEXT NOT NULL CHECK (position_at_ward IN ('TRUONG_CA_XA', 'PHO_TRUONG_CA_XA', 'KHAC')),
        chief_unavailable_basis TEXT NULL,
        scope_type TEXT NOT NULL CHECK (scope_type IN ('UY_QUYEN_TUNG_HOAT_DONG', 'PHAN_CONG_THU_LY_GIAI_QUYET')),
        allowed_crime_severity TEXT NOT NULL DEFAULT 'IT_NGHIEM_TRONG,NGHIEM_TRONG',
        area_scope TEXT NOT NULL,
        multi_commune_assignment_no TEXT NULL,
        delegation_doc_no TEXT NOT NULL,
        issued_by_title TEXT NOT NULL,
        issued_by_name TEXT NOT NULL DEFAULT '',
        vks_notified_at TEXT NULL,
        vks_notice_doc_no TEXT NULL,
        effective_from TEXT NOT NULL,
        effective_to TEXT NULL,
        signing_format_note TEXT NOT NULL DEFAULT 'Gắn với Cơ quan CSĐT Công an cấp tỉnh; không dùng con dấu phường',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_by TEXT NULL REFERENCES users(id),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inspection_cases (
        id TEXT PRIMARY KEY,
        decision_no TEXT NOT NULL,
        title TEXT NOT NULL,
        agency_code TEXT NOT NULL,
        agency_name TEXT NOT NULL,
        decision_maker_title TEXT NOT NULL,
        team_leader_name TEXT NOT NULL,
        team_leader_user_id TEXT NULL REFERENCES users(id),
        subject_name TEXT NOT NULL,
        inspection_basis TEXT NOT NULL,
        conclusion_no TEXT NULL,
        conclusion_announced_at TEXT NULL,
        appraisal_required INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'DE_XUAT',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS crime_sources (
        id TEXT PRIMARY KEY,
        register_code TEXT NOT NULL UNIQUE,
        source_kind TEXT NOT NULL CHECK (source_kind IN ('TO_GIAC', 'TIN_BAO', 'KIEN_NGHI_KHOI_TO', 'PHAT_HIEN_QUA_THANH_TRA')),
        intake_channel TEXT NOT NULL DEFAULT 'WEB',
        sender_type TEXT NOT NULL DEFAULT 'CA_NHAN',
        sender_name TEXT NULL,
        sender_contact TEXT NULL,
        sender_original_label TEXT NULL,
        originating_agency TEXT NULL,
        originating_doc_no TEXT NULL,
        originating_doc_date TEXT NULL,
        signer_title TEXT NULL,
        incident_time_text TEXT NOT NULL DEFAULT '',
        incident_location TEXT NOT NULL DEFAULT '',
        area_status TEXT NOT NULL DEFAULT 'CHUA_RO_DIA_BAN' CHECK (area_status IN ('TRONG_DIA_BAN', 'NGOAI_DIA_BAN', 'CHUA_RO_DIA_BAN')),
        is_duplicate_with_new_facts INTEGER NOT NULL DEFAULT 0,
        is_urgent INTEGER NOT NULL DEFAULT 0,
        needs_protection INTEGER NOT NULL DEFAULT 0,
        summary TEXT NOT NULL,
        evidence_checklist_json TEXT NOT NULL DEFAULT '[]',
        linked_case_id TEXT NULL REFERENCES cases(id) ON DELETE SET NULL,
        linked_inspection_id TEXT NULL REFERENCES inspection_cases(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'MOI_GHI_NHAN',
        target_cqdt_name TEXT NULL,
        target_vks_name TEXT NULL,
        handover_by_user_id TEXT NULL REFERENCES users(id),
        handover_receiver_name TEXT NULL,
        handover_channel TEXT NULL,
        handover_protocol_no TEXT NULL,
        handover_confirmed_at TEXT NULL,
        vks_notified_at TEXT NULL,
        vks_deadline_at TEXT NULL,
        cqdt_due_at TEXT NULL,
        procedural_decision_type TEXT NULL,
        procedural_decision_doc_no TEXT NULL,
        submitted_at TEXT NOT NULL,
        actual_received_at TEXT NOT NULL,
        registered_at TEXT NULL,
        incoming_register_no TEXT NULL,
        created_by_user_id TEXT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS case_tasks (
        id TEXT PRIMARY KEY,
        parent_case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        task_kind TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        target_agency TEXT NOT NULL,
        target_role_title TEXT NOT NULL DEFAULT '',
        assigned_user_id TEXT NULL REFERENCES users(id),
        status TEXT NOT NULL DEFAULT 'PENDING',
        due_at TEXT NULL,
        is_immediate_alert INTEGER NOT NULL DEFAULT 0,
        handover_receipt_no TEXT NULL,
        handover_confirmed_at TEXT NULL,
        delivery_error TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS submission_sheets (
        id TEXT PRIMARY KEY,
        sheet_code TEXT NOT NULL,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        version_no INTEGER NOT NULL DEFAULT 1,
        submission_type TEXT NOT NULL,
        case_kind_label TEXT NOT NULL,
        summary TEXT NOT NULL,
        sender_request TEXT NOT NULL DEFAULT '',
        classification_note TEXT NOT NULL DEFAULT '',
        legal_basis TEXT NOT NULL DEFAULT '',
        proposed_action TEXT NOT NULL DEFAULT '',
        proposed_department TEXT NOT NULL DEFAULT '',
        proposed_lead_user_id TEXT NULL REFERENCES users(id),
        target_approver_id TEXT NULL REFERENCES users(id),
        target_approver_title TEXT NOT NULL DEFAULT '',
        deadline_summary TEXT NOT NULL DEFAULT '',
        deadline_at TEXT NULL,
        confidentiality_level TEXT NOT NULL DEFAULT 'THUONG',
        draft_body TEXT NOT NULL DEFAULT '',
        template_code TEXT NULL,
        status TEXT NOT NULL DEFAULT 'CHO_DUYET',
        submitted_by TEXT NOT NULL REFERENCES users(id),
        reviewed_by TEXT NULL REFERENCES users(id),
        review_note TEXT NOT NULL DEFAULT '',
        decision_action TEXT NULL,
        reviewed_at TEXT NULL,
        signed_at TEXT NULL,
        published_at TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS deadline_rules (
        id TEXT PRIMARY KEY,
        rule_code TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        case_type TEXT NOT NULL,
        stage TEXT NOT NULL,
        responsible_subject TEXT NOT NULL,
        legal_basis TEXT NOT NULL,
        effective_from TEXT NOT NULL,
        effective_to TEXT NULL,
        start_event TEXT NOT NULL,
        duration_value INTEGER NOT NULL,
        duration_unit TEXT NOT NULL,
        max_extension_note TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS holiday_calendar (
        holiday_date TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        year INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_crime_sources_status ON crime_sources(status, is_urgent);
      CREATE INDEX IF NOT EXISTS idx_case_tasks_parent ON case_tasks(parent_case_id, status);
      CREATE INDEX IF NOT EXISTS idx_submission_sheets_case ON submission_sheets(case_id, version_no DESC);
      CREATE INDEX IF NOT EXISTS idx_procedural_delegations_user ON procedural_delegations(user_id, is_active);
    `);
  }

  public seedDefaults(): void {
    const ts = nowIso();

    // 1. Seed 3 parallel groups / 4 agencies per Điều 6–10 NĐ 273/2025/NĐ-CP
    const insAgency = this.db.prepare(`
      INSERT OR IGNORE INTO inspection_agencies (
        id, code, group_code, name, short_name, advises_title, legal_basis, scope_summary,
        is_internal_only, has_delegated_state_inspection, province_name, is_active, is_legacy_deprecated, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
    `);
    for (const a of INSPECTION_AGENCY_REGISTRY) {
      insAgency.run(
        `agency-${a.code.toLowerCase()}`,
        a.code,
        a.group,
        a.name,
        a.shortName,
        a.advisesTitle,
        a.legalBasis,
        a.scopeSummary,
        a.isInternalOnly ? 1 : 0,
        a.hasDelegatedStateInspection ? 1 : 0,
        a.provinceName ?? null,
        ts
      );
    }

    // 2. Seed unit staffing config for Tân Định — CHƯA XÁC NHẬN quân số (không đoán quân số thật!)
    this.db
      .prepare(`
        INSERT OR IGNORE INTO unit_staffing_configs (
          id, unit_code, unit_name, province_name, staff_count_simulated, is_confirmed_by_unit,
          assigned_mode, assigned_officer_count, decision_note, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, NULL, 0, 'CHUA_XAC_NHAN', NULL, ?, NULL, ?)
      `)
      .run(
        'staffing-tan-dinh',
        'CA-P-TAN-DINH',
        'Công an phường Tân Định (Đơn vị minh họa thử nghiệm)',
        'Thành phố Hồ Chí Minh',
        'Chưa xác nhận quân số thực tế. Tuyệt đối không đưa quân số thật lên bản thử nghiệm; đơn vị cấu hình ngưỡng >=200 (chuyên trách) hoặc <200 (kiêm nhiệm) khi triển khai chính thức.',
        ts
      );

    // 3. Seed statutory deadline rules (incl. 01/03/2027 transition row marked inactive)
    const insRule = this.db.prepare(`
      INSERT OR IGNORE INTO deadline_rules (
        id, rule_code, title, case_type, stage, responsible_subject, legal_basis,
        effective_from, effective_to, start_event, duration_value, duration_unit, max_extension_note, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of DEFAULT_DEADLINE_RULES) {
      insRule.run(
        r.id,
        r.ruleCode,
        r.title,
        r.caseType,
        r.stage,
        r.responsibleSubject,
        r.legalBasis,
        r.effectiveFrom,
        r.effectiveTo,
        r.startEvent,
        r.durationValue,
        r.durationUnit,
        r.maxExtensionNote,
        r.isActive ? 1 : 0
      );
    }

    // 4. Seed Vietnam holiday calendar
    const insHoliday = this.db.prepare(`
      INSERT OR IGNORE INTO holiday_calendar (holiday_date, label, year) VALUES (?, ?, ?)
    `);
    for (const h of DEFAULT_HOLIDAYS_VN) {
      insHoliday.run(h.holidayDate, h.label, h.year);
    }
  }

  // -------------------------------------------------------------------------
  // Inspection Agencies (NĐ 273/2025/NĐ-CP)
  // -------------------------------------------------------------------------
  public listInspectionAgencies(): InspectionAgencyRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM inspection_agencies ORDER BY group_code ASC, code ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      groupCode: String(r.group_code) as InspectionAgencyRecord['groupCode'],
      name: String(r.name),
      shortName: String(r.short_name),
      advisesTitle: String(r.advises_title),
      legalBasis: String(r.legal_basis),
      scopeSummary: String(r.scope_summary),
      isInternalOnly: Number(r.is_internal_only) === 1,
      hasDelegatedStateInspection: Number(r.has_delegated_state_inspection) === 1,
      provinceName: r.province_name ? String(r.province_name) : null,
      isActive: Number(r.is_active) === 1,
      isLegacyDeprecated: Number(r.is_legacy_deprecated) === 1,
      createdAt: String(r.created_at),
    }));
  }

  public createInspectionAgency(input: {
    code: string;
    groupCode: 'THANH_TRA_BO' | 'THANH_TRA_TINH' | 'THANH_TRA_CUC';
    name: string;
    shortName: string;
    advisesTitle: string;
    legalBasis: string;
    scopeSummary?: string;
    provinceName?: string | null;
  }): InspectionAgencyRecord {
    if (isForbiddenNewInspectionAgencyName(input.name) || isForbiddenNewInspectionAgencyName(input.shortName)) {
      throw new Error(
        'Theo Nghị định 273/2025/NĐ-CP, không được khởi tạo Thanh tra huyện, Thanh tra xã/phường hoặc Chánh Thanh tra phường.'
      );
    }
    const id = `agency-${input.code.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`;
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO inspection_agencies (
          id, code, group_code, name, short_name, advises_title, legal_basis, scope_summary,
          is_internal_only, has_delegated_state_inspection, province_name, is_active, is_legacy_deprecated, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, 1, 0, ?)
      `)
      .run(
        id,
        input.code.trim().toUpperCase(),
        input.groupCode,
        input.name.trim(),
        input.shortName.trim(),
        input.advisesTitle.trim(),
        input.legalBasis.trim(),
        (input.scopeSummary || '').trim(),
        input.provinceName ?? null,
        ts
      );
    return this.listInspectionAgencies().find((a) => a.id === id)!;
  }

  // -------------------------------------------------------------------------
  // Inspector Profiles (Điều 13–17 NĐ 273)
  // -------------------------------------------------------------------------
  public listInspectorProfiles(userId?: string): InspectorProfileRecord[] {
    const sql = userId
      ? `SELECT ip.*, u.full_name AS user_full_name FROM inspector_profiles ip JOIN users u ON u.id = ip.user_id WHERE ip.user_id = ? ORDER BY ip.effective_from DESC`
      : `SELECT ip.*, u.full_name AS user_full_name FROM inspector_profiles ip JOIN users u ON u.id = ip.user_id ORDER BY ip.effective_from DESC`;
    const rows = (userId ? this.db.prepare(sql).all(userId) : this.db.prepare(sql).all()) as Array<
      Record<string, unknown>
    >;
    return rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      userFullName: r.user_full_name ? String(r.user_full_name) : undefined,
      inspectionAgencyCode: r.inspection_agency_code ? String(r.inspection_agency_code) : null,
      inspectorPosition: String(r.inspector_position),
      inspectorGrade: r.inspector_grade ? String(r.inspector_grade) : null,
      teamRole: r.team_role ? String(r.team_role) : null,
      inspectionDecisionNo: r.inspection_decision_no ? String(r.inspection_decision_no) : null,
      effectiveFrom: String(r.effective_from),
      effectiveTo: r.effective_to ? String(r.effective_to) : null,
      isActive: Number(r.is_active) === 1,
      createdAt: String(r.created_at),
    }));
  }

  public addInspectorProfile(input: {
    userId: string;
    inspectionAgencyCode?: string | null;
    inspectorPosition: string;
    inspectorGrade?: string | null;
    teamRole?: string | null;
    inspectionDecisionNo?: string | null;
    effectiveFrom?: string;
    effectiveTo?: string | null;
  }): InspectorProfileRecord {
    const id = newId();
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO inspector_profiles (
          id, user_id, inspection_agency_code, inspector_position, inspector_grade,
          team_role, inspection_decision_no, effective_from, effective_to, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `)
      .run(
        id,
        input.userId,
        input.inspectionAgencyCode ?? null,
        input.inspectorPosition,
        input.inspectorGrade ?? null,
        input.teamRole ?? null,
        input.inspectionDecisionNo ?? null,
        input.effectiveFrom || ts,
        input.effectiveTo ?? null,
        ts
      );
    // Sync latest snapshot onto staff_profiles safely if row exists
    this.db
      .prepare(
        'UPDATE staff_profiles SET inspection_agency_code = ?, inspector_position = ?, inspector_grade = ? WHERE user_id = ?'
      )
      .run(input.inspectionAgencyCode ?? null, input.inspectorPosition, input.inspectorGrade ?? null, input.userId);
    return this.listInspectorProfiles(input.userId).find((p) => p.id === id)!;
  }

  // -------------------------------------------------------------------------
  // Unit Staffing Config (>=200 chuyên trách vs <200 kiêm nhiệm)
  // -------------------------------------------------------------------------
  public listUnitStaffingConfigs(): UnitStaffingConfigRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM unit_staffing_configs ORDER BY unit_code ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      unitCode: String(r.unit_code),
      unitName: String(r.unit_name),
      provinceName: r.province_name ? String(r.province_name) : null,
      staffCountSimulated: r.staff_count_simulated !== null ? Number(r.staff_count_simulated) : null,
      isConfirmedByUnit: Number(r.is_confirmed_by_unit) === 1,
      assignedMode: String(r.assigned_mode) as UnitStaffingConfigRecord['assignedMode'],
      assignedOfficerCount: r.assigned_officer_count !== null ? Number(r.assigned_officer_count) : null,
      decisionNote: String(r.decision_note || ''),
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      updatedAt: String(r.updated_at),
    }));
  }

  public upsertUnitStaffingConfig(input: {
    unitCode: string;
    unitName: string;
    provinceName?: string | null;
    staffCountSimulated: number | null;
    isConfirmedByUnit: boolean;
    assignedOfficerCount?: number | null;
    decisionNote?: string;
    updatedBy: string;
  }): UnitStaffingConfigRecord {
    const evalResult = evaluateUnitInspectionStaffing(input.staffCountSimulated, input.isConfirmedByUnit);
    const ts = nowIso();
    const existing = this.db
      .prepare('SELECT id FROM unit_staffing_configs WHERE unit_code = ?')
      .get(input.unitCode) as { id: string } | undefined;

    if (existing) {
      this.db
        .prepare(`
          UPDATE unit_staffing_configs
          SET unit_name = ?, province_name = ?, staff_count_simulated = ?, is_confirmed_by_unit = ?,
              assigned_mode = ?, assigned_officer_count = ?, decision_note = ?, updated_by = ?, updated_at = ?
          WHERE unit_code = ?
        `)
        .run(
          input.unitName,
          input.provinceName ?? null,
          input.staffCountSimulated,
          input.isConfirmedByUnit ? 1 : 0,
          evalResult.mode,
          input.assignedOfficerCount ?? null,
          (input.decisionNote || evalResult.label).trim(),
          input.updatedBy,
          ts,
          input.unitCode
        );
    } else {
      this.db
        .prepare(`
          INSERT INTO unit_staffing_configs (
            id, unit_code, unit_name, province_name, staff_count_simulated, is_confirmed_by_unit,
            assigned_mode, assigned_officer_count, decision_note, updated_by, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          newId(),
          input.unitCode,
          input.unitName,
          input.provinceName ?? null,
          input.staffCountSimulated,
          input.isConfirmedByUnit ? 1 : 0,
          evalResult.mode,
          input.assignedOfficerCount ?? null,
          (input.decisionNote || evalResult.label).trim(),
          input.updatedBy,
          ts
        );
    }
    return this.listUnitStaffingConfigs().find((c) => c.unitCode === input.unitCode)!;
  }

  // -------------------------------------------------------------------------
  // Procedural Delegations (BLTTHS khoản 1a Điều 37 & Điều 6 TTLT 04/2025)
  // -------------------------------------------------------------------------
  private mapDelegationRow(r: Record<string, unknown>): ProceduralDelegationRecord {
    return {
      id: String(r.id),
      userId: String(r.user_id),
      userFullName: r.user_full_name ? String(r.user_full_name) : undefined,
      investigatorGrade: String(r.investigator_grade) as ProceduralDelegationRecord['investigatorGrade'],
      positionAtWard: String(r.position_at_ward) as ProceduralDelegationRecord['positionAtWard'],
      chiefUnavailableBasis: r.chief_unavailable_basis ? String(r.chief_unavailable_basis) : null,
      scopeType: String(r.scope_type) as ProceduralDelegationRecord['scopeType'],
      allowedCrimeSeverity: String(r.allowed_crime_severity),
      areaScope: String(r.area_scope),
      multiCommuneAssignmentNo: r.multi_commune_assignment_no ? String(r.multi_commune_assignment_no) : null,
      delegationDocNo: String(r.delegation_doc_no),
      issuedByTitle: String(r.issued_by_title),
      issuedByName: String(r.issued_by_name || ''),
      vksNotifiedAt: r.vks_notified_at ? String(r.vks_notified_at) : null,
      vksNoticeDocNo: r.vks_notice_doc_no ? String(r.vks_notice_doc_no) : null,
      effectiveFrom: String(r.effective_from),
      effectiveTo: r.effective_to ? String(r.effective_to) : null,
      signingFormatNote: String(r.signing_format_note || ''),
      isActive: Number(r.is_active) === 1,
      createdBy: r.created_by ? String(r.created_by) : null,
      createdAt: String(r.created_at),
    };
  }

  public listProceduralDelegations(userId?: string): ProceduralDelegationRecord[] {
    const sql = userId
      ? `SELECT pd.*, u.full_name AS user_full_name FROM procedural_delegations pd JOIN users u ON u.id = pd.user_id WHERE pd.user_id = ? ORDER BY pd.created_at DESC`
      : `SELECT pd.*, u.full_name AS user_full_name FROM procedural_delegations pd JOIN users u ON u.id = pd.user_id ORDER BY pd.created_at DESC`;
    const rows = (userId ? this.db.prepare(sql).all(userId) : this.db.prepare(sql).all()) as Array<
      Record<string, unknown>
    >;
    return rows.map((r) => this.mapDelegationRow(r));
  }

  public getDelegationById(id: string): ProceduralDelegationRecord | null {
    const r = this.db
      .prepare(
        `SELECT pd.*, u.full_name AS user_full_name FROM procedural_delegations pd JOIN users u ON u.id = pd.user_id WHERE pd.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    return r ? this.mapDelegationRow(r) : null;
  }

  public createProceduralDelegation(input: {
    userId: string;
    investigatorGrade: ProceduralDelegationRecord['investigatorGrade'];
    positionAtWard: ProceduralDelegationRecord['positionAtWard'];
    chiefUnavailableBasis?: string | null;
    scopeType: ProceduralDelegationRecord['scopeType'];
    allowedCrimeSeverity?: string;
    areaScope: string;
    multiCommuneAssignmentNo?: string | null;
    delegationDocNo: string;
    issuedByTitle: string;
    issuedByName?: string;
    vksNotifiedAt?: string | null;
    vksNoticeDocNo?: string | null;
    effectiveFrom: string;
    effectiveTo?: string | null;
    createdBy: string;
  }): ProceduralDelegationRecord {
    const id = newId();
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO procedural_delegations (
          id, user_id, investigator_grade, position_at_ward, chief_unavailable_basis,
          scope_type, allowed_crime_severity, area_scope, multi_commune_assignment_no,
          delegation_doc_no, issued_by_title, issued_by_name, vks_notified_at, vks_notice_doc_no,
          effective_from, effective_to, signing_format_note, is_active, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `)
      .run(
        id,
        input.userId,
        input.investigatorGrade,
        input.positionAtWard,
        input.chiefUnavailableBasis ?? null,
        input.scopeType,
        input.allowedCrimeSeverity || 'IT_NGHIEM_TRONG,NGHIEM_TRONG',
        input.areaScope,
        input.multiCommuneAssignmentNo ?? null,
        input.delegationDocNo,
        input.issuedByTitle,
        input.issuedByName || '',
        input.vksNotifiedAt ?? null,
        input.vksNoticeDocNo ?? null,
        input.effectiveFrom,
        input.effectiveTo ?? null,
        'Thể thức ký gắn với Cơ quan CSĐT Công an cấp tỉnh; không dùng con dấu phường thay thế.',
        input.createdBy,
        ts
      );
    return this.getDelegationById(id)!;
  }

  public revokeProceduralDelegation(id: string): ProceduralDelegationRecord | null {
    this.db.prepare('UPDATE procedural_delegations SET is_active = 0 WHERE id = ?').run(id);
    return this.getDelegationById(id);
  }

  // -------------------------------------------------------------------------
  // Case Governance Metadata (additive fields on cases)
  // -------------------------------------------------------------------------
  public updateCaseGovernance(caseId: string, patch: CaseGovernancePatch): void {
    const fields: string[] = [];
    const values: Array<string | number | null> = [];
    const set = (col: string, val: string | number | null | undefined) => {
      if (val !== undefined) {
        fields.push(`${col} = ?`);
        values.push(val);
      }
    };
    set('intake_choice', patch.intakeChoice);
    set('intake_channel', patch.intakeChannel);
    set('actual_received_at', patch.actualReceivedAt);
    set('registered_at', patch.registeredAt);
    set('incoming_register_no', patch.incomingRegisterNo);
    set('accepted_at', patch.acceptedAt);
    set('transferred_at', patch.transferredAt);
    set('workflow_branch', patch.workflowBranch);
    set('proposed_action', patch.proposedAction);
    set('resolving_authority', patch.resolvingAuthority);
    set('signing_authority', patch.signingAuthority);
    set('legal_basis', patch.legalBasis);
    set('deadline_rule_code', patch.deadlineRuleCode);
    set('is_immediate_alert', patch.isImmediateAlert !== undefined ? (patch.isImmediateAlert ? 1 : 0) : undefined);
    set('needs_authority_review', patch.needsAuthorityReview !== undefined ? (patch.needsAuthorityReview ? 1 : 0) : undefined);
    set('legacy_unit_name', patch.legacyUnitName);
    set('is_legacy_review', patch.isLegacyReview !== undefined ? (patch.isLegacyReview ? 1 : 0) : undefined);
    set('is_urgent', patch.isUrgent !== undefined ? (patch.isUrgent ? 1 : 0) : undefined);
    set('conflict_exclude_team_code', patch.conflictExcludeTeamCode);
    set('exclude_ward_chief_deputy', patch.excludeWardChiefDeputy !== undefined ? (patch.excludeWardChiefDeputy ? 1 : 0) : undefined);
    set('complaint_instance', patch.complaintInstance);
    set('has_first_instance_decision', patch.hasFirstInstanceDecision !== undefined ? (patch.hasFirstInstanceDecision ? 1 : 0) : undefined);
    set('inspection_case_id', patch.inspectionCaseId);
    set('inspection_sub_kind', patch.inspectionSubKind);
    set('is_referring_special_agency', patch.isReferringSpecialAgency !== undefined ? (patch.isReferringSpecialAgency ? 1 : 0) : undefined);
    set('transition_2027_flag', patch.transition2027Flag !== undefined ? (patch.transition2027Flag ? 1 : 0) : undefined);
    set('transfer_status', patch.transferStatus);
    set('handover_receipt_no', patch.handoverReceiptNo);
    set('handover_confirmed_at', patch.handoverConfirmedAt);
    set('delivery_error', patch.deliveryError);
    set('sender_type', patch.senderType);

    if (fields.length === 0) return;
    values.push(caseId);
    this.db.prepare(`UPDATE cases SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }

  public getCaseGovernance(caseId: string): CaseGovernanceRow | null {
    const r = this.db.prepare('SELECT * FROM cases WHERE id = ?').get(caseId) as Record<string, unknown> | undefined;
    if (!r) return null;
    return this.mapCaseGovernance(r);
  }

  public getCaseGovernanceMap(): Map<string, CaseGovernanceRow> {
    const rows = this.db.prepare('SELECT * FROM cases').all() as Array<Record<string, unknown>>;
    const m = new Map<string, CaseGovernanceRow>();
    for (const r of rows) {
      const gov = this.mapCaseGovernance(r);
      m.set(gov.caseId, gov);
    }
    return m;
  }

  private mapCaseGovernance(r: Record<string, unknown>): CaseGovernanceRow {
    const legacyName = r.legacy_unit_name ? String(r.legacy_unit_name) : null;
    return {
      caseId: String(r.id),
      intakeChoice: r.intake_choice ? String(r.intake_choice) : 'A',
      intakeChannel: String(r.intake_channel || 'WEB'),
      actualReceivedAt: r.actual_received_at ? String(r.actual_received_at) : null,
      registeredAt: r.registered_at ? String(r.registered_at) : null,
      incomingRegisterNo: r.incoming_register_no ? String(r.incoming_register_no) : null,
      acceptedAt: r.accepted_at ? String(r.accepted_at) : null,
      transferredAt: r.transferred_at ? String(r.transferred_at) : null,
      workflowBranch: r.workflow_branch ? String(r.workflow_branch) : null,
      proposedAction: r.proposed_action ? String(r.proposed_action) : null,
      resolvingAuthority: r.resolving_authority ? String(r.resolving_authority) : null,
      signingAuthority: r.signing_authority ? String(r.signing_authority) : null,
      legalBasis: r.legal_basis ? String(r.legal_basis) : null,
      deadlineRuleCode: r.deadline_rule_code ? String(r.deadline_rule_code) : null,
      isImmediateAlert: Number(r.is_immediate_alert || 0) === 1,
      needsAuthorityReview: Number(r.needs_authority_review || 0) === 1,
      legacyUnitName: legacyName,
      isLegacyReview: Number(r.is_legacy_review || 0) === 1 || isLegacyDeprecatedUnitName(legacyName),
      isUrgent: Number(r.is_urgent || 0) === 1,
      versionNo: Number(r.version_no || 1),
      conflictExcludeTeamCode: r.conflict_exclude_team_code ? String(r.conflict_exclude_team_code) : null,
      excludeWardChiefDeputy: Number(r.exclude_ward_chief_deputy || 0) === 1,
      complaintInstance: r.complaint_instance !== null && r.complaint_instance !== undefined ? Number(r.complaint_instance) : null,
      hasFirstInstanceDecision: Number(r.has_first_instance_decision || 0) === 1,
      inspectionCaseId: r.inspection_case_id ? String(r.inspection_case_id) : null,
      inspectionSubKind: r.inspection_sub_kind ? String(r.inspection_sub_kind) : null,
      isReferringSpecialAgency: Number(r.is_referring_special_agency || 0) === 1,
      transition2027Flag: Number(r.transition_2027_flag || 0) === 1,
      transferStatus: r.transfer_status ? String(r.transfer_status) : null,
      handoverReceiptNo: r.handover_receipt_no ? String(r.handover_receipt_no) : null,
      handoverConfirmedAt: r.handover_confirmed_at ? String(r.handover_confirmed_at) : null,
      deliveryError: r.delivery_error ? String(r.delivery_error) : null,
      senderType: r.sender_type ? String(r.sender_type) : 'CA_NHAN',
    };
  }

  public insertLegacyHistoricalCase(input: {
    citizenUserId: string;
    categoryId: string;
    title: string;
    content: string;
    legacyUnitName: string;
    originalDueAtIso?: string | null;
    createdAtIso?: string;
  }): { id: string; caseCode: string } {
    const id = newId();
    const caseCode = `LEGACY-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const ts = input.createdAtIso || nowIso();
    this.db
      .prepare(`
        INSERT INTO cases (
          id, case_code, citizen_user_id, category_id, petition_type, domain_name,
          title, content, request_text, occurred_at_text, location_text, related_party,
          sender_name_snapshot, status, priority, submitted_at, received_at, due_at,
          created_at, updated_at, legacy_unit_name, is_legacy_review, needs_authority_review,
          workflow_branch, proposed_action, resolving_authority, signing_authority
        ) VALUES (?, ?, ?, ?, 'Phản ánh', 'Hồ sơ đơn vị cũ', ?, ?, 'Đề nghị rà soát theo NĐ 273', ?, 'TP.HCM', ?,
          'Hồ sơ chuyển tiếp (Lịch sử)', 'DA_TIEP_NHAN', 'BINH_THUONG', ?, ?, ?, ?, ?, ?, 1, 1,
          'NEEDS_AUTHORITY_REVIEW', 'CAN_XAC_DINH_THAM_QUYEN', 'Cần xác định thẩm quyền', 'Không tự gán người ký mới')
      `)
      .run(
        id,
        caseCode,
        input.citizenUserId,
        input.categoryId,
        input.title,
        input.content,
        toVnDateString(ts),
        input.legacyUnitName,
        ts,
        ts,
        input.originalDueAtIso ?? null,
        ts,
        ts,
        input.legacyUnitName
      );
    return { id, caseCode };
  }

  // -------------------------------------------------------------------------
  // Case Linked Tasks (Multi-content Điều 20 & Dual CQĐT/VKS Điều 29 khoản 2)
  // -------------------------------------------------------------------------
  private mapTaskRow(r: Record<string, unknown>): CaseTaskRecord {
    return {
      id: String(r.id),
      parentCaseId: String(r.parent_case_id),
      parentCaseCode: r.parent_case_code ? String(r.parent_case_code) : undefined,
      taskKind: String(r.task_kind) as CaseTaskRecord['taskKind'],
      title: String(r.title),
      description: String(r.description || ''),
      targetAgency: String(r.target_agency),
      targetRoleTitle: String(r.target_role_title || ''),
      assignedUserId: r.assigned_user_id ? String(r.assigned_user_id) : null,
      assignedUserName: r.assigned_user_name ? String(r.assigned_user_name) : null,
      status: String(r.status) as CaseTaskRecord['status'],
      dueAt: r.due_at ? String(r.due_at) : null,
      isImmediateAlert: Number(r.is_immediate_alert) === 1,
      handoverReceiptNo: r.handover_receipt_no ? String(r.handover_receipt_no) : null,
      handoverConfirmedAt: r.handover_confirmed_at ? String(r.handover_confirmed_at) : null,
      deliveryError: r.delivery_error ? String(r.delivery_error) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  public createCaseTask(input: {
    parentCaseId: string;
    taskKind: CaseTaskRecord['taskKind'];
    title: string;
    description?: string;
    targetAgency: string;
    targetRoleTitle?: string;
    assignedUserId?: string | null;
    dueAt?: string | null;
    isImmediateAlert?: boolean;
  }): CaseTaskRecord {
    const id = newId();
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO case_tasks (
          id, parent_case_id, task_kind, title, description, target_agency, target_role_title,
          assigned_user_id, status, due_at, is_immediate_alert, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?)
      `)
      .run(
        id,
        input.parentCaseId,
        input.taskKind,
        input.title,
        input.description || '',
        input.targetAgency,
        input.targetRoleTitle || '',
        input.assignedUserId ?? null,
        input.dueAt ?? null,
        input.isImmediateAlert ? 1 : 0,
        ts,
        ts
      );
    return this.listCaseTasks(input.parentCaseId).find((t) => t.id === id)!;
  }

  public listCaseTasks(parentCaseId?: string): CaseTaskRecord[] {
    const sql = parentCaseId
      ? `SELECT ct.*, c.case_code AS parent_case_code, u.full_name AS assigned_user_name
         FROM case_tasks ct
         JOIN cases c ON c.id = ct.parent_case_id
         LEFT JOIN users u ON u.id = ct.assigned_user_id
         WHERE ct.parent_case_id = ? ORDER BY ct.is_immediate_alert DESC, ct.created_at ASC`
      : `SELECT ct.*, c.case_code AS parent_case_code, u.full_name AS assigned_user_name
         FROM case_tasks ct
         JOIN cases c ON c.id = ct.parent_case_id
         LEFT JOIN users u ON u.id = ct.assigned_user_id
         ORDER BY ct.is_immediate_alert DESC, ct.created_at DESC`;
    const rows = (parentCaseId ? this.db.prepare(sql).all(parentCaseId) : this.db.prepare(sql).all()) as Array<
      Record<string, unknown>
    >;
    return rows.map((r) => this.mapTaskRow(r));
  }

  public updateCaseTask(
    taskId: string,
    patch: {
      status?: CaseTaskRecord['status'];
      handoverReceiptNo?: string | null;
      handoverConfirmedAt?: string | null;
      deliveryError?: string | null;
    }
  ): CaseTaskRecord | null {
    const existing = this.db.prepare('SELECT parent_case_id FROM case_tasks WHERE id = ?').get(taskId) as
      | { parent_case_id: string }
      | undefined;
    if (!existing) return null;
    const fields: string[] = ['updated_at = ?'];
    const vals: Array<string | null> = [nowIso()];
    if (patch.status !== undefined) {
      fields.push('status = ?');
      vals.push(patch.status);
    }
    if (patch.handoverReceiptNo !== undefined) {
      fields.push('handover_receipt_no = ?');
      vals.push(patch.handoverReceiptNo);
    }
    if (patch.handoverConfirmedAt !== undefined) {
      fields.push('handover_confirmed_at = ?');
      vals.push(patch.handoverConfirmedAt);
    }
    if (patch.deliveryError !== undefined) {
      fields.push('delivery_error = ?');
      vals.push(patch.deliveryError);
    }
    vals.push(taskId);
    this.db.prepare(`UPDATE case_tasks SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
    return this.listCaseTasks(existing.parent_case_id).find((t) => t.id === taskId) ?? null;
  }

  // -------------------------------------------------------------------------
  // Separate Crime Sources Register (BLTTHS Điều 144–149 & Luật Thanh tra Điều 29 khoản 2)
  // -------------------------------------------------------------------------
  private mapCrimeSourceRow(r: Record<string, unknown>): CrimeSourceRecord {
    return {
      id: String(r.id),
      registerCode: String(r.register_code),
      sourceKind: String(r.source_kind) as CrimeSourceRecord['sourceKind'],
      intakeChannel: String(r.intake_channel) as IntakeChannel,
      senderType: String(r.sender_type) as CrimeSourceRecord['senderType'],
      senderName: r.sender_name ? String(r.sender_name) : null,
      senderContact: r.sender_contact ? String(r.sender_contact) : null,
      senderOriginalLabel: r.sender_original_label ? String(r.sender_original_label) : null,
      originatingAgency: r.originating_agency ? String(r.originating_agency) : null,
      originatingDocNo: r.originating_doc_no ? String(r.originating_doc_no) : null,
      originatingDocDate: r.originating_doc_date ? String(r.originating_doc_date) : null,
      signerTitle: r.signer_title ? String(r.signer_title) : null,
      incidentTimeText: String(r.incident_time_text || ''),
      incidentLocation: String(r.incident_location || ''),
      areaStatus: String(r.area_status) as CrimeSourceRecord['areaStatus'],
      isDuplicateWithNewFacts: Number(r.is_duplicate_with_new_facts) === 1,
      isUrgent: Number(r.is_urgent) === 1,
      needsProtection: Number(r.needs_protection) === 1,
      summary: String(r.summary),
      evidenceChecklistJson: String(r.evidence_checklist_json || '[]'),
      linkedCaseId: r.linked_case_id ? String(r.linked_case_id) : null,
      linkedInspectionId: r.linked_inspection_id ? String(r.linked_inspection_id) : null,
      status: String(r.status) as CrimeSourceRecord['status'],
      targetCqdtName: r.target_cqdt_name ? String(r.target_cqdt_name) : null,
      targetVksName: r.target_vks_name ? String(r.target_vks_name) : null,
      handoverByUserId: r.handover_by_user_id ? String(r.handover_by_user_id) : null,
      handoverReceiverName: r.handover_receiver_name ? String(r.handover_receiver_name) : null,
      handoverChannel: r.handover_channel ? String(r.handover_channel) : null,
      handoverProtocolNo: r.handover_protocol_no ? String(r.handover_protocol_no) : null,
      handoverConfirmedAt: r.handover_confirmed_at ? String(r.handover_confirmed_at) : null,
      vksNotifiedAt: r.vks_notified_at ? String(r.vks_notified_at) : null,
      vksDeadlineAt: r.vks_deadline_at ? String(r.vks_deadline_at) : null,
      cqdtDueAt: r.cqdt_due_at ? String(r.cqdt_due_at) : null,
      proceduralDecisionType: r.procedural_decision_type ? String(r.procedural_decision_type) : null,
      proceduralDecisionDocNo: r.procedural_decision_doc_no ? String(r.procedural_decision_doc_no) : null,
      submittedAt: String(r.submitted_at),
      actualReceivedAt: String(r.actual_received_at),
      registeredAt: r.registered_at ? String(r.registered_at) : null,
      incomingRegisterNo: r.incoming_register_no ? String(r.incoming_register_no) : null,
      createdByUserId: r.created_by_user_id ? String(r.created_by_user_id) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  public createCrimeSource(input: {
    sourceKind: CrimeSourceRecord['sourceKind'];
    intakeChannel?: IntakeChannel;
    senderType?: CrimeSourceRecord['senderType'];
    senderName?: string | null;
    senderContact?: string | null;
    senderOriginalLabel?: string | null;
    originatingAgency?: string | null;
    originatingDocNo?: string | null;
    originatingDocDate?: string | null;
    signerTitle?: string | null;
    incidentTimeText?: string;
    incidentLocation?: string;
    areaStatus?: CrimeSourceRecord['areaStatus'];
    isDuplicateWithNewFacts?: boolean;
    isUrgent?: boolean;
    needsProtection?: boolean;
    summary: string;
    evidenceChecklist?: string[];
    linkedCaseId?: string | null;
    linkedInspectionId?: string | null;
    incomingRegisterNo?: string | null;
    actualReceivedAt?: string | null;
    createdByUserId?: string | null;
  }): CrimeSourceRecord {
    const id = newId();
    const ts = nowIso();
    const prefix = input.sourceKind === 'KIEN_NGHI_KHOI_TO' ? 'KNKT' : 'NTTP';
    const registerCode = `${prefix}-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const initialStatus: CrimeSourceRecord['status'] =
      input.sourceKind === 'KIEN_NGHI_KHOI_TO' ||
      input.sourceKind === 'PHAT_HIEN_QUA_THANH_TRA' ||
      input.isUrgent
        ? 'CAN_CHUYEN_NGAY'
        : 'MOI_GHI_NHAN';

    this.db
      .prepare(`
        INSERT INTO crime_sources (
          id, register_code, source_kind, intake_channel, sender_type, sender_name, sender_contact,
          sender_original_label, originating_agency, originating_doc_no, originating_doc_date,
          signer_title, incident_time_text, incident_location, area_status,
          is_duplicate_with_new_facts, is_urgent, needs_protection, summary, evidence_checklist_json,
          linked_case_id, linked_inspection_id, status, submitted_at, actual_received_at,
          registered_at, incoming_register_no, created_by_user_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        registerCode,
        input.sourceKind,
        input.intakeChannel || 'WEB',
        input.senderType || (input.senderName ? 'CA_NHAN' : 'AN_DANH'),
        input.senderName ?? null,
        input.senderContact ?? null,
        input.senderOriginalLabel ?? null,
        input.originatingAgency ?? null,
        input.originatingDocNo ?? null,
        input.originatingDocDate ?? null,
        input.signerTitle ?? null,
        input.incidentTimeText || '',
        input.incidentLocation || '',
        input.areaStatus || 'CHUA_RO_DIA_BAN',
        input.isDuplicateWithNewFacts ? 1 : 0,
        input.isUrgent ? 1 : 0,
        input.needsProtection ? 1 : 0,
        input.summary.trim(),
        JSON.stringify(input.evidenceChecklist || []),
        input.linkedCaseId ?? null,
        input.linkedInspectionId ?? null,
        initialStatus,
        ts,
        input.actualReceivedAt || ts,
        input.incomingRegisterNo ? ts : null,
        input.incomingRegisterNo ?? null,
        input.createdByUserId ?? null,
        ts,
        ts
      );
    return this.getCrimeSourceById(id)!;
  }

  public getCrimeSourceById(idOrCode: string): CrimeSourceRecord | null {
    const r = this.db
      .prepare('SELECT * FROM crime_sources WHERE id = ? OR register_code = ? LIMIT 1')
      .get(idOrCode, idOrCode) as Record<string, unknown> | undefined;
    return r ? this.mapCrimeSourceRow(r) : null;
  }

  public listCrimeSources(): CrimeSourceRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM crime_sources ORDER BY is_urgent DESC, created_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapCrimeSourceRow(r));
  }

  public updateCrimeSource(
    id: string,
    patch: Partial<{
      status: CrimeSourceRecord['status'];
      targetCqdtName: string | null;
      targetVksName: string | null;
      handoverByUserId: string | null;
      handoverReceiverName: string | null;
      handoverChannel: string | null;
      handoverProtocolNo: string | null;
      handoverConfirmedAt: string | null;
      vksNotifiedAt: string | null;
      vksDeadlineAt: string | null;
      cqdtDueAt: string | null;
      proceduralDecisionType: string | null;
      proceduralDecisionDocNo: string | null;
      registeredAt: string | null;
      incomingRegisterNo: string | null;
      evidenceChecklistJson: string;
    }>
  ): CrimeSourceRecord | null {
    const fields: string[] = ['updated_at = ?'];
    const vals: Array<string | null> = [nowIso()];
    const set = (col: string, val: string | null | undefined) => {
      if (val !== undefined) {
        fields.push(`${col} = ?`);
        vals.push(val);
      }
    };
    set('status', patch.status);
    set('target_cqdt_name', patch.targetCqdtName);
    set('target_vks_name', patch.targetVksName);
    set('handover_by_user_id', patch.handoverByUserId);
    set('handover_receiver_name', patch.handoverReceiverName);
    set('handover_channel', patch.handoverChannel);
    set('handover_protocol_no', patch.handoverProtocolNo);
    set('handover_confirmed_at', patch.handoverConfirmedAt);
    set('vks_notified_at', patch.vksNotifiedAt);
    set('vks_deadline_at', patch.vksDeadlineAt);
    set('cqdt_due_at', patch.cqdtDueAt);
    set('procedural_decision_type', patch.proceduralDecisionType);
    set('procedural_decision_doc_no', patch.proceduralDecisionDocNo);
    set('registered_at', patch.registeredAt);
    set('incoming_register_no', patch.incomingRegisterNo);
    set('evidence_checklist_json', patch.evidenceChecklistJson);
    vals.push(id);
    this.db.prepare(`UPDATE crime_sources SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
    return this.getCrimeSourceById(id);
  }

  // -------------------------------------------------------------------------
  // Submission Sheets ("Phiếu trình") with Optimistic Concurrency & Versioning
  // -------------------------------------------------------------------------
  private mapSheetRow(r: Record<string, unknown>): SubmissionSheetRecord {
    return {
      id: String(r.id),
      sheetCode: String(r.sheet_code),
      caseId: String(r.case_id),
      versionNo: Number(r.version_no),
      submissionType: String(r.submission_type) as SubmissionSheetRecord['submissionType'],
      caseKindLabel: String(r.case_kind_label),
      summary: String(r.summary),
      senderRequest: String(r.sender_request || ''),
      classificationNote: String(r.classification_note || ''),
      legalBasis: String(r.legal_basis || ''),
      proposedAction: String(r.proposed_action || ''),
      proposedDepartment: String(r.proposed_department || ''),
      proposedLeadUserId: r.proposed_lead_user_id ? String(r.proposed_lead_user_id) : null,
      proposedLeadName: r.proposed_lead_name ? String(r.proposed_lead_name) : null,
      targetApproverId: r.target_approver_id ? String(r.target_approver_id) : null,
      targetApproverTitle: String(r.target_approver_title || ''),
      targetApproverName: r.target_approver_name ? String(r.target_approver_name) : null,
      deadlineSummary: String(r.deadline_summary || ''),
      deadlineAt: r.deadline_at ? String(r.deadline_at) : null,
      confidentialityLevel: String(r.confidentiality_level) as SubmissionSheetRecord['confidentialityLevel'],
      draftBody: String(r.draft_body || ''),
      templateCode: r.template_code ? String(r.template_code) : null,
      status: String(r.status) as SubmissionSheetRecord['status'],
      submittedBy: String(r.submitted_by),
      submittedByName: r.submitted_by_name ? String(r.submitted_by_name) : null,
      reviewedBy: r.reviewed_by ? String(r.reviewed_by) : null,
      reviewedByName: r.reviewed_by_name ? String(r.reviewed_by_name) : null,
      reviewNote: String(r.review_note || ''),
      decisionAction: r.decision_action ? String(r.decision_action) : null,
      reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
      signedAt: r.signed_at ? String(r.signed_at) : null,
      publishedAt: r.published_at ? String(r.published_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  public createSubmissionSheet(input: {
    caseId: string;
    submissionType: SubmissionSheetRecord['submissionType'];
    caseKindLabel: string;
    summary: string;
    senderRequest?: string;
    classificationNote?: string;
    legalBasis: string;
    proposedAction: string;
    proposedDepartment: string;
    proposedLeadUserId?: string | null;
    targetApproverId?: string | null;
    targetApproverTitle: string;
    deadlineSummary: string;
    deadlineAt?: string | null;
    confidentialityLevel?: SubmissionSheetRecord['confidentialityLevel'];
    draftBody?: string;
    templateCode?: string | null;
    submittedBy: string;
  }): SubmissionSheetRecord {
    const prev = this.db
      .prepare('SELECT COALESCE(MAX(version_no), 0) AS max_ver FROM submission_sheets WHERE case_id = ?')
      .get(input.caseId) as { max_ver: number };
    const nextVersion = Number(prev.max_ver) + 1;

    // Invalidate previous approved/pending sheets on new version creation (thay nội dung sau duyệt -> vô hiệu duyệt cũ!)
    this.db
      .prepare(
        `UPDATE submission_sheets SET status = 'VO_HIEU', updated_at = ?
         WHERE case_id = ? AND status IN ('DA_DONG_Y', 'CHO_DUYET', 'DA_KY_THU_NGHIEM')`
      )
      .run(nowIso(), input.caseId);

    const id = newId();
    const sheetCode = `PT-${Date.now().toString().slice(-6)}-V${nextVersion}`;
    const ts = nowIso();
    this.db
      .prepare(`
        INSERT INTO submission_sheets (
          id, sheet_code, case_id, version_no, submission_type, case_kind_label, summary,
          sender_request, classification_note, legal_basis, proposed_action, proposed_department,
          proposed_lead_user_id, target_approver_id, target_approver_title, deadline_summary,
          deadline_at, confidentiality_level, draft_body, template_code, status, submitted_by,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CHO_DUYET', ?, ?, ?)
      `)
      .run(
        id,
        sheetCode,
        input.caseId,
        nextVersion,
        input.submissionType,
        input.caseKindLabel,
        input.summary,
        input.senderRequest || '',
        input.classificationNote || '',
        input.legalBasis,
        input.proposedAction,
        input.proposedDepartment,
        input.proposedLeadUserId ?? null,
        input.targetApproverId ?? null,
        input.targetApproverTitle,
        input.deadlineSummary,
        input.deadlineAt ?? null,
        input.confidentialityLevel || 'THUONG',
        input.draftBody || '',
        input.templateCode ?? null,
        input.submittedBy,
        ts,
        ts
      );

    // Sync case version number (do NOT touch due_at!)
    this.db.prepare('UPDATE cases SET version_no = ?, updated_at = ? WHERE id = ?').run(nextVersion, ts, input.caseId);

    return this.getSubmissionSheetById(id)!;
  }

  public getSubmissionSheetById(id: string): SubmissionSheetRecord | null {
    const r = this.db
      .prepare(`
        SELECT ss.*,
          u1.full_name AS submitted_by_name,
          u2.full_name AS reviewed_by_name,
          u3.full_name AS proposed_lead_name,
          u4.full_name AS target_approver_name
        FROM submission_sheets ss
        LEFT JOIN users u1 ON u1.id = ss.submitted_by
        LEFT JOIN users u2 ON u2.id = ss.reviewed_by
        LEFT JOIN users u3 ON u3.id = ss.proposed_lead_user_id
        LEFT JOIN users u4 ON u4.id = ss.target_approver_id
        WHERE ss.id = ?
      `)
      .get(id) as Record<string, unknown> | undefined;
    return r ? this.mapSheetRow(r) : null;
  }

  public listSubmissionSheets(caseId?: string): SubmissionSheetRecord[] {
    const base = `
      SELECT ss.*,
        u1.full_name AS submitted_by_name,
        u2.full_name AS reviewed_by_name,
        u3.full_name AS proposed_lead_name,
        u4.full_name AS target_approver_name
      FROM submission_sheets ss
      LEFT JOIN users u1 ON u1.id = ss.submitted_by
      LEFT JOIN users u2 ON u2.id = ss.reviewed_by
      LEFT JOIN users u3 ON u3.id = ss.proposed_lead_user_id
      LEFT JOIN users u4 ON u4.id = ss.target_approver_id
    `;
    const rows = (
      caseId
        ? this.db.prepare(`${base} WHERE ss.case_id = ? ORDER BY ss.version_no DESC`).all(caseId)
        : this.db.prepare(`${base} ORDER BY ss.created_at DESC`).all()
    ) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapSheetRow(r));
  }

  /**
   * Thao tác duyệt có kiểm soát đồng thời (optimistic concurrency) —
   * chặn hai người cùng duyệt một phiên bản cũ!
   */
  public actOnSubmissionSheet(input: {
    sheetId: string;
    expectedVersion: number;
    actorId: string;
    action: 'DONG_Y' | 'CHO_Y_KIEN' | 'TRA_CHINH_SUA' | 'KY_THU_NGHIEM' | 'PHAT_HANH';
    note: string;
  }): { conflict: boolean; error?: string; sheet: SubmissionSheetRecord | null } {
    const existing = this.getSubmissionSheetById(input.sheetId);
    if (!existing) {
      return { conflict: false, error: 'Không tìm thấy phiếu trình.', sheet: null };
    }
    if (existing.versionNo !== input.expectedVersion) {
      return {
        conflict: true,
        error: `Xung đột phiên bản: phiếu trình đã thay đổi lên phiên bản v${existing.versionNo} (bạn đang thao tác trên v${input.expectedVersion}). Vui lòng tải lại trước khi duyệt.`,
        sheet: existing,
      };
    }
    if (existing.status === 'VO_HIEU') {
      return {
        conflict: true,
        error: 'Phiếu trình này đã bị vô hiệu do có phiên bản mới hơn.',
        sheet: existing,
      };
    }
    if (
      (input.action === 'DONG_Y' || input.action === 'TRA_CHINH_SUA') &&
      existing.status !== 'CHO_DUYET'
    ) {
      return {
        conflict: true,
        error: `Phiếu trình đã được xử lý trước đó (trạng thái hiện tại: ${existing.status}). Không cho phép duyệt trùng.`,
        sheet: existing,
      };
    }
    if (input.action === 'KY_THU_NGHIEM' && existing.status !== 'DA_DONG_Y' && existing.status !== 'CHO_DUYET') {
      return {
        conflict: true,
        error: `Không thể ký thử nghiệm từ trạng thái ${existing.status}.`,
        sheet: existing,
      };
    }
    if (input.action === 'PHAT_HANH' && existing.status !== 'DA_KY_THU_NGHIEM' && existing.status !== 'DA_DONG_Y') {
      return {
        conflict: true,
        error: `Cần duyệt/ký trước khi phát hành (trạng thái hiện tại: ${existing.status}).`,
        sheet: existing,
      };
    }

    const nextStatusMap: Record<typeof input.action, SubmissionSheetRecord['status']> = {
      DONG_Y: 'DA_DONG_Y',
      CHO_Y_KIEN: 'DA_CHO_Y_KIEN',
      TRA_CHINH_SUA: 'DA_TRA_LAI',
      KY_THU_NGHIEM: 'DA_KY_THU_NGHIEM',
      PHAT_HANH: 'DA_PHAT_HANH',
    };
    const nextStatus = nextStatusMap[input.action];
    const ts = nowIso();

    const updateRes = this.db
      .prepare(`
        UPDATE submission_sheets
        SET status = ?, reviewed_by = ?, review_note = ?, decision_action = ?,
            reviewed_at = ?,
            signed_at = CASE WHEN ? = 'KY_THU_NGHIEM' THEN ? ELSE signed_at END,
            published_at = CASE WHEN ? = 'PHAT_HANH' THEN ? ELSE published_at END,
            updated_at = ?
        WHERE id = ? AND version_no = ? AND status = ?
      `)
      .run(
        nextStatus,
        input.actorId,
        input.note,
        input.action,
        ts,
        input.action,
        ts,
        input.action,
        ts,
        ts,
        input.sheetId,
        input.expectedVersion,
        existing.status
      );

    if (updateRes.changes === 0) {
      return {
        conflict: true,
        error: 'Một lãnh đạo khác vừa thao tác trên phiếu trình này. Hệ thống đã chặn duyệt trùng.',
        sheet: this.getSubmissionSheetById(input.sheetId),
      };
    }

    return { conflict: false, sheet: this.getSubmissionSheetById(input.sheetId) };
  }

  // -------------------------------------------------------------------------
  // Inspection Cases (separate from petitions — NĐ 273 Điều 20, 22, 24, 26, 31–32)
  // -------------------------------------------------------------------------
  public listInspectionCases(): InspectionCaseRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM inspection_cases ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      decisionNo: String(r.decision_no),
      title: String(r.title),
      agencyCode: String(r.agency_code),
      agencyName: String(r.agency_name),
      decisionMakerTitle: String(r.decision_maker_title),
      teamLeaderName: String(r.team_leader_name),
      teamLeaderUserId: r.team_leader_user_id ? String(r.team_leader_user_id) : null,
      subjectName: String(r.subject_name),
      inspectionBasis: String(r.inspection_basis),
      conclusionNo: r.conclusion_no ? String(r.conclusion_no) : null,
      conclusionAnnouncedAt: r.conclusion_announced_at ? String(r.conclusion_announced_at) : null,
      appraisalRequired: Number(r.appraisal_required) === 1,
      status: String(r.status) as InspectionCaseRecord['status'],
      createdAt: String(r.created_at),
    }));
  }

  public createInspectionCase(input: {
    decisionNo: string;
    title: string;
    agencyCode: string;
    agencyName: string;
    decisionMakerTitle: string;
    teamLeaderName: string;
    teamLeaderUserId?: string | null;
    subjectName: string;
    inspectionBasis: string;
    conclusionNo?: string | null;
    conclusionAnnouncedAt?: string | null;
  }): InspectionCaseRecord {
    const id = newId();
    const appraisalRequired = input.agencyCode === 'TT_BO' ? 1 : 0; // Điều 31 khoản 4 NĐ 273: Thanh tra Bộ bắt buộc thẩm định
    this.db
      .prepare(`
        INSERT INTO inspection_cases (
          id, decision_no, title, agency_code, agency_name, decision_maker_title,
          team_leader_name, team_leader_user_id, subject_name, inspection_basis,
          conclusion_no, conclusion_announced_at, appraisal_required, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DANG_TIEN_HANH', ?)
      `)
      .run(
        id,
        input.decisionNo,
        input.title,
        input.agencyCode,
        input.agencyName,
        input.decisionMakerTitle,
        input.teamLeaderName,
        input.teamLeaderUserId ?? null,
        input.subjectName,
        input.inspectionBasis,
        input.conclusionNo ?? null,
        input.conclusionAnnouncedAt ?? null,
        appraisalRequired,
        nowIso()
      );
    return this.listInspectionCases().find((x) => x.id === id)!;
  }

  // -------------------------------------------------------------------------
  // Deadline Rules & Holiday Calendar
  // -------------------------------------------------------------------------
  public listDeadlineRules(): DeadlineRuleRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM deadline_rules ORDER BY effective_from DESC, rule_code ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      ruleCode: String(r.rule_code),
      title: String(r.title),
      caseType: String(r.case_type),
      stage: String(r.stage),
      responsibleSubject: String(r.responsible_subject),
      legalBasis: String(r.legal_basis),
      effectiveFrom: String(r.effective_from),
      effectiveTo: r.effective_to ? String(r.effective_to) : null,
      startEvent: String(r.start_event),
      durationValue: Number(r.duration_value),
      durationUnit: String(r.duration_unit) as DeadlineRuleRecord['durationUnit'],
      maxExtensionNote: String(r.max_extension_note || ''),
      isActive: Number(r.is_active) === 1,
    }));
  }

  public listHolidays(): HolidayCalendarRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM holiday_calendar ORDER BY holiday_date ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      holidayDate: String(r.holiday_date),
      label: String(r.label),
      year: Number(r.year),
    }));
  }

  public addHoliday(holidayDate: string, label: string): HolidayCalendarRecord {
    const year = Number(holidayDate.slice(0, 4)) || new Date().getFullYear();
    this.db
      .prepare('INSERT OR REPLACE INTO holiday_calendar (holiday_date, label, year) VALUES (?, ?, ?)')
      .run(holidayDate, label.trim(), year);
    return { holidayDate, label: label.trim(), year };
  }

  public getHolidayDateStrings(): string[] {
    return this.listHolidays().map((h) => h.holidayDate);
  }

  /**
   * Kiểm tra và gắn cờ chuyển tiếp 01/03/2027 cho mọi hồ sơ đang mở có mốc hạn đi qua ngày 01/03/2027.
   */
  public scanAndFlag2027TransitionCases(): number {
    const rows = this.db
      .prepare(
        `SELECT id, created_at, due_at, status FROM cases WHERE status NOT IN ('HOAN_THANH', 'CHUYEN_CO_QUAN_THAM_QUYEN')`
      )
      .all() as Array<{ id: string; created_at: string; due_at: string | null; status: string }>;
    let flagged = 0;
    const upd = this.db.prepare('UPDATE cases SET transition_2027_flag = ? WHERE id = ?');
    for (const r of rows) {
      const check = checkTransition2027Flag(r.created_at, r.due_at, false);
      upd.run(check.needsReview ? 1 : 0, r.id);
      if (check.needsReview) flagged += 1;
    }
    return flagged;
  }

  /**
   * Thống kê tách biệt: KHÔNG cộng trùng đơn gốc và các việc liên kết!
   */
  public computeSeparateGovernanceKpis(): {
    originalCasesReceived: number;
    originalCasesTransferred: number;
    handoverConfirmedCount: number;
    originalCasesAccepted: number;
    originalCasesResolved: number;
    pendingSignatureCount: number;
    overdueOriginalCount: number;
    linkedTasksTotal: number;
    linkedTasksImmediate: number;
    crimeSourcesTotal: number;
    crimeSourcesPendingTransfer: number;
    crimeSourcesHandedOver: number;
    crimeSourcesResolved: number;
    legacyReviewCount: number;
    transition2027Count: number;
  } {
    const count = (sql: string) => Number((this.db.prepare(sql).get() as { cnt: number }).cnt);
    const now = nowIso();
    const overdueRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM cases
         WHERE status NOT IN ('NHAP', 'DA_CO_KET_QUA', 'HOAN_THANH', 'CHUYEN_CO_QUAN_THAM_QUYEN')
           AND due_at IS NOT NULL AND due_at < ?`
      )
      .get(now) as { cnt: number };

    return {
      originalCasesReceived: count(`SELECT COUNT(*) AS cnt FROM cases WHERE status != 'NHAP'`),
      originalCasesTransferred: count(`SELECT COUNT(*) AS cnt FROM cases WHERE status = 'CHUYEN_CO_QUAN_THAM_QUYEN' OR transferred_at IS NOT NULL`),
      handoverConfirmedCount: count(`SELECT COUNT(*) AS cnt FROM cases WHERE handover_confirmed_at IS NOT NULL`),
      originalCasesAccepted: count(`SELECT COUNT(*) AS cnt FROM cases WHERE accepted_at IS NOT NULL OR status IN ('DA_TIEP_NHAN', 'DANG_XU_LY', 'CHO_PHE_DUYET', 'DA_CO_KET_QUA', 'HOAN_THANH')`),
      originalCasesResolved: count(`SELECT COUNT(*) AS cnt FROM cases WHERE status IN ('DA_CO_KET_QUA', 'HOAN_THANH')`),
      pendingSignatureCount: count(`SELECT COUNT(*) AS cnt FROM submission_sheets WHERE status IN ('CHO_DUYET', 'DA_DONG_Y')`),
      overdueOriginalCount: Number(overdueRow.cnt),
      linkedTasksTotal: count(`SELECT COUNT(*) AS cnt FROM case_tasks`),
      linkedTasksImmediate: count(`SELECT COUNT(*) AS cnt FROM case_tasks WHERE is_immediate_alert = 1 AND status NOT IN ('CONFIRMED', 'COMPLETED')`),
      crimeSourcesTotal: count(`SELECT COUNT(*) AS cnt FROM crime_sources`),
      crimeSourcesPendingTransfer: count(`SELECT COUNT(*) AS cnt FROM crime_sources WHERE status IN ('MOI_GHI_NHAN', 'DA_LAP_BIEN_BAN', 'KIEM_TRA_SO_BO', 'CAN_CHUYEN_NGAY', 'TRANSFER_FAILED')`),
      crimeSourcesHandedOver: count(`SELECT COUNT(*) AS cnt FROM crime_sources WHERE status IN ('DA_BAN_GIAO_CQDT', 'DA_THONG_BAO_VKS', 'DANG_GIAI_QUYET_TO_TUNG')`),
      crimeSourcesResolved: count(`SELECT COUNT(*) AS cnt FROM crime_sources WHERE status = 'DA_GIAI_QUYET'`),
      legacyReviewCount: count(`SELECT COUNT(*) AS cnt FROM cases WHERE is_legacy_review = 1 OR needs_authority_review = 1`),
      transition2027Count: count(`SELECT COUNT(*) AS cnt FROM cases WHERE transition_2027_flag = 1`),
    };
  }

  public getSafeJsonPreview<T>(raw: unknown, fallback: T): T {
    return safeJsonParse(raw, fallback);
  }
}
