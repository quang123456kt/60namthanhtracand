import type { SqliteRepository } from './db/sqliteRepository.ts';
import { hashPassword } from './security.ts';

export const OWNER_USERNAME = 'doquang';

/**
 * Only the operator can supply this password, never a request or Vite setting.
 * The repository rechecks the account and admin constraints inside BEGIN IMMEDIATE.
 * No existing account is modified, including a locked or disabled admin.
 */
export function initializeOwner(
  repo: SqliteRepository,
  env: NodeJS.ProcessEnv = process.env
) {
  if (repo.hasAnyAdmin()) return 'admin-exists';
  const password = env.INITIAL_ADMIN_PASSWORD;
  if (!password) return 'not-configured';
  const username = OWNER_USERNAME;
  const departmentId = 'dept-hv-csnd';
  if (repo.findUserByIdentifier(username)) return 'name-conflict';
  if (!repo.getDepartmentById(departmentId)) throw new Error('Chưa có đơn vị Học viện Cảnh sát nhân dân.');
  if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Mật khẩu khởi tạo cần ít nhất 8 ký tự, có chữ hoa, chữ thường và số.');
  }
  const result = repo.bootstrapInitialAdminOnce({
    username,
    fullName: 'Đỗ Đình Quang',
    departmentId,
    badgeNumber: 'QTV-HVCSND-0001',
    rankTitle: 'Học viên',
    positionTitle: 'Quản trị viên hệ thống',
    passwordHash: hashPassword(password),
  });
  if (result.created === false) {
    return result.reason === 'ADMIN_ALREADY_EXISTS' ? 'admin-exists' : 'name-conflict';
  }
  repo.addAuditLog({
    actorUserId: result.user.id,
    actorRole: result.user.roleCode,
    action: 'BOOTSTRAP_ADMIN',
    targetType: 'users',
    targetId: result.user.id,
    ipAddress: '127.0.0.1',
    userAgent: 'server-startup',
    metadata: { username, departmentId, source: 'server-startup' },
  });
  return 'created';
}
