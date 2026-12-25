import 'dotenv/config';
import path from 'node:path';
import { SqliteRepository } from '../db/sqliteRepository.ts';
import { hashPassword } from '../security.ts';

function isPasswordStrong(pw: string): boolean {
  return pw.length >= 8 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw);
}

function main() {
  const [identifier, newPassword] = process.argv.slice(2);

  if (!identifier || !newPassword) {
    console.error('Cách dùng:\n  npm run reset-staff -- <ten_dang_nhap_hoac_email> "<MatKhauMoi>"');
    process.exit(1);
  }

  if (!isPasswordStrong(newPassword)) {
    console.error('Lỗi: Mật khẩu mới tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.');
    process.exit(1);
  }

  const dbPath =
    process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data', 'thanhtraso_staging.db');
  const repo = new SqliteRepository(dbPath);

  try {
    const target = repo.findUserByIdentifier(identifier);
    if (!target) {
      console.error(`Không tìm thấy tài khoản "${identifier}" trong cơ sở dữ liệu.`);
      process.exit(1);
    }

    const updated = repo.resetUserCredentials(target.id, {
      passwordHash: hashPassword(newPassword),
      mfaEnabled: false,
      mfaSecretEnc: null,
      mustChangePassword: false,
    });

    if (!updated) {
      console.error('Không thể cập nhật thông tin đăng nhập.');
      process.exit(1);
    }

    repo.addAuditLog({
      actorUserId: updated.id,
      actorRole: updated.roleCode,
      action: 'CLI_RESET_STAFF_CREDENTIALS',
      targetType: 'users',
      targetId: updated.id,
      ipAddress: '127.0.0.1',
      userAgent: 'cli-reset-staff',
      metadata: {
        passwordReset: true,
      },
    });

    console.log(
      `Đã đặt lại mật khẩu và mở khóa tài khoản: ${updated.username} (${updated.roleCode})`
    );
  } finally {
    repo.close();
  }
}

main();
