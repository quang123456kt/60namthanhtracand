-- =============================================================================
-- HỆ THỐNG THANH TRA SỐ – LẮNG NGHE NHÂN DÂN
-- PostgreSQL Schema Migration 001 (Unit On-Premise / Approved Infrastructure)
-- 20 Core Domain Tables + Security/Session Support Tables
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. roles
CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY CHECK (code IN ('CONG_DAN', 'CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO', 'QUAN_TRI_VIEN')),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. permissions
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

-- 3. departments
CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  level TEXT NOT NULL,
  parent_id UUID NULL REFERENCES departments(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  phone TEXT,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role_code TEXT NOT NULL REFERENCES roles(code),
  department_id UUID NULL REFERENCES departments(id),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED', 'PENDING_VERIFY')),
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret_enc TEXT NULL,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. citizen_profiles
CREATE TABLE IF NOT EXISTS citizen_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  masked_cccd TEXT NULL,
  contact_address TEXT NULL,
  ward_province TEXT NULL,
  otp_verified_at TIMESTAMPTZ NULL,
  preferred_channel TEXT NOT NULL DEFAULT 'PORTAL' CHECK (preferred_channel IN ('PORTAL', 'EMAIL', 'SMS')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. staff_profiles
CREATE TABLE IF NOT EXISTS staff_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  badge_number TEXT NOT NULL UNIQUE,
  rank_title TEXT NOT NULL,
  position_title TEXT NOT NULL,
  department_id UUID NOT NULL REFERENCES departments(id),
  can_sign_digital BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. case_categories
CREATE TABLE IF NOT EXISTS case_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  petition_type TEXT NOT NULL CHECK (petition_type IN ('Phản ánh', 'Kiến nghị', 'Khiếu nại', 'Tố cáo')),
  name TEXT NOT NULL,
  legal_basis TEXT NOT NULL,
  default_sla_days INTEGER NOT NULL CHECK (default_sla_days >= 1 AND default_sla_days <= 180),
  online_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requires_formal_approval BOOLEAN NOT NULL DEFAULT FALSE,
  default_department_id UUID NULL REFERENCES departments(id),
  description TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. legal_documents
CREATE TABLE IF NOT EXISTS legal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  issuer TEXT NOT NULL,
  issued_date DATE NULL,
  effective_date DATE NULL,
  legal_status TEXT NOT NULL CHECK (legal_status IN ('Còn hiệu lực', 'Hết hiệu lực một phần', 'Hết hiệu lực toàn bộ', 'Chưa có hiệu lực', 'Chưa kiểm chứng')),
  applied_scope TEXT NOT NULL,
  official_url TEXT NULL,
  last_verified_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. cases
CREATE TABLE IF NOT EXISTS cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_code TEXT NOT NULL UNIQUE,
  citizen_user_id UUID NOT NULL REFERENCES users(id),
  category_id UUID NOT NULL REFERENCES case_categories(id),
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
  is_anonymous_protected BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN ('NHAP', 'DA_GUI', 'CHO_BO_SUNG', 'DA_TIEP_NHAN', 'DANG_XU_LY', 'CHO_PHE_DUYET', 'YEU_CAU_CHINH_SUA', 'DA_CO_KET_QUA', 'HOAN_THANH', 'CHUYEN_CO_QUAN_THAM_QUYEN')),
  priority TEXT NOT NULL DEFAULT 'BINH_THUONG' CHECK (priority IN ('BINH_THUONG', 'UU_TIEN', 'KHAN')),
  current_department_id UUID NULL REFERENCES departments(id),
  assigned_staff_id UUID NULL REFERENCES users(id),
  submitted_at TIMESTAMPTZ NULL,
  received_at TIMESTAMPTZ NULL,
  due_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  citizen_viewed_at TIMESTAMPTZ NULL,
  ai_summary_hint TEXT NULL,
  duplicate_hint_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. case_attachments
CREATE TABLE IF NOT EXISTS case_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES users(id),
  owner_scope TEXT NOT NULL CHECK (owner_scope IN ('CITIZEN_SUBMISSION', 'CITIZEN_SUPPLEMENT', 'OFFICER_RESPONSE')),
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size BIGINT NOT NULL,
  sha256_hash TEXT NOT NULL,
  storage_rel_path TEXT NOT NULL UNIQUE,
  encryption_iv TEXT NOT NULL,
  encryption_tag TEXT NOT NULL,
  scan_status TEXT NOT NULL DEFAULT 'CLEAN' CHECK (scan_status IN ('PENDING', 'CLEAN', 'QUARANTINED')),
  is_public_to_citizen BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. case_assignments
CREATE TABLE IF NOT EXISTS case_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES departments(id),
  primary_staff_id UUID NOT NULL REFERENCES users(id),
  co_handler_staff_id UUID NULL REFERENCES users(id),
  assigned_by UUID NOT NULL REFERENCES users(id),
  directive_note TEXT NOT NULL DEFAULT '',
  due_at TIMESTAMPTZ NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. case_history (immutable timeline log)
CREATE TABLE IF NOT EXISTS case_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  from_status TEXT NULL,
  to_status TEXT NOT NULL,
  actor_user_id UUID NOT NULL REFERENCES users(id),
  actor_role TEXT NOT NULL,
  department_name TEXT NOT NULL DEFAULT '',
  public_summary TEXT NOT NULL,
  internal_detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. case_messages (2-way citizen <-> officer messages)
CREATE TABLE IF NOT EXISTS case_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  sender_user_id UUID NOT NULL REFERENCES users(id),
  sender_role TEXT NOT NULL,
  sender_display_label TEXT NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'MESSAGE' CHECK (message_type IN ('MESSAGE', 'SUPPLEMENT_REQUEST', 'SUPPLEMENT_REPLY')),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. internal_notes (STRICTLY NEVER visible to citizens)
CREATE TABLE IF NOT EXISTS internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES users(id),
  note_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. case_responses
CREATE TABLE IF NOT EXISTS case_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL DEFAULT 1,
  drafted_by UUID NOT NULL REFERENCES users(id),
  legal_basis_text TEXT NOT NULL DEFAULT '',
  response_title TEXT NOT NULL,
  response_body TEXT NOT NULL,
  attachment_id UUID NULL REFERENCES case_attachments(id),
  signature_mode TEXT NOT NULL DEFAULT 'WEB_APPROVAL' CHECK (signature_mode IN ('WEB_APPROVAL', 'DIGITAL_SIGNATURE')),
  is_published_to_citizen BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. approvals
CREATE TABLE IF NOT EXISTS approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  response_id UUID NOT NULL REFERENCES case_responses(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES users(id),
  reviewer_id UUID NULL REFERENCES users(id),
  decision TEXT NOT NULL DEFAULT 'PENDING' CHECK (decision IN ('PENDING', 'APPROVED', 'REVISION_REQUESTED', 'REJECTED')),
  decision_note TEXT NOT NULL DEFAULT '',
  signature_mode TEXT NOT NULL DEFAULT 'WEB_APPROVAL' CHECK (signature_mode IN ('WEB_APPROVAL', 'DIGITAL_SIGNATURE')),
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  case_id UUID NULL REFERENCES cases(id) ON DELETE CASCADE,
  case_code TEXT NULL,
  channel TEXT NOT NULL DEFAULT 'WEB' CHECK (channel IN ('WEB', 'EMAIL_HOOK', 'SMS_HOOK')),
  title TEXT NOT NULL,
  message_preview TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. satisfaction_ratings
CREATE TABLE IF NOT EXISTS satisfaction_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL UNIQUE REFERENCES cases(id) ON DELETE CASCADE,
  citizen_user_id UUID NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID NULL REFERENCES users(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. system_settings
CREATE TABLE IF NOT EXISTS system_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  value_type TEXT NOT NULL DEFAULT 'string',
  description TEXT NOT NULL DEFAULT '',
  updated_by UUID NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Support tables: sessions, otp_challenges, idempotency_keys
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  purpose TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  idem_key TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_cases_citizen ON cases(citizen_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cases_status_due ON cases(status, due_at);
CREATE INDEX IF NOT EXISTS idx_cases_dept_staff ON cases(current_department_id, assigned_staff_id);
CREATE INDEX IF NOT EXISTS idx_case_history_case ON case_history(case_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_case_messages_case ON case_messages(case_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC, action);
