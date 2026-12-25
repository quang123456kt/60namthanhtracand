import 'dotenv/config';
import path from 'node:path';
import readline from 'node:readline';
import { SqliteRepository } from '../db/sqliteRepository.ts';
import { hashPassword } from '../security.ts';

function isPasswordStrong(pw: string): boolean {
  return pw.length >= 8 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw);
}

function parseFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const stdin = process.stdin;
    const onData = (char: Buffer) => {
      const ch = char.toString('utf8');
      if (ch === '\n' || ch === '\r' || ch === '\u0004') {
        stdin.removeListener('data', onData);
      } else if (ch === '\u0003') {
        stdin.removeListener('data', onData);
        rl.close();
        reject(new Error('Đã hủy thao tác khởi tạo.'));
      } else {
        // Erase echoed char cleanly and keep prompt text intact
        process.stdout.write('\x1B[2K\x1B[200D' + question + '*'.repeat(rl.line.length));
      }
    };

    if (stdin.isTTY) {
      stdin.on('data', onData);
    }

    rl.question(question, (answer) => {
      if (stdin.isTTY) {
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
      }
      rl.close();
      resolve(answer);
    });
  });
}

async function resolveOwnerPassword(): Promise<string> {
  const envPassword = process.env.INITIAL_ADMIN_PASSWORD || process.env.INIT_ADMIN_PASSWORD;
  if (envPassword !== undefined && envPassword !== '') {
    return envPassword;
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      'Không thể mở dấu nhắc ẩn mật khẩu ở chế độ không tương tác. Vui lòng chạy trong terminal tương tác hoặc cấu hình biến môi trường INITIAL_ADMIN_PASSWORD trên máy chủ (không truyền mật khẩu qua tham số dòng lệnh).'
    );
  }

  const first = await promptHidden('Nhập mật khẩu riêng cho Quản trị viên (>=8 ký tự, chữ hoa, thường, số): ');
  const second = await promptHidden('Nhập lại mật khẩu để xác nhận: ');
  if (first !== second) {
    throw new Error('Hai lần nhập mật khẩu không khớp.');
  }
  return first;
}

async function main() {
  const args = process.argv.slice(2);

  // Refuse passing plaintext password via CLI arguments to avoid shell history / ps leakage
  if (args.some((a) => a === '--password' || a === '-p' || a.startsWith('--password='))) {
    console.error(
      'Từ chối tham số --password để tránh lộ mật khẩu trong lịch sử dòng lệnh. Hãy cấu hình biến môi trường INITIAL_ADMIN_PASSWORD trên máy chủ hoặc để chương trình hỏi ẩn mật khẩu.'
    );
    process.exit(1);
  }

  const username = (parseFlag(args, '--username') || process.env.INIT_ADMIN_USERNAME || 'doquang')
    .trim()
    .toLowerCase();
  const fullName = (parseFlag(args, '--full-name') || process.env.INIT_ADMIN_FULL_NAME || 'Đỗ Đình Quang').trim();
  const email = (parseFlag(args, '--email') || process.env.INIT_ADMIN_EMAIL || '').trim() || null;
  const departmentId = (parseFlag(args, '--department-id') || 'dept-hv-csnd').trim();
  const rankTitle = (parseFlag(args, '--rank') || 'Học viên').trim();
  const positionTitle = (parseFlag(args, '--position') || 'Quản trị viên hệ thống').trim();

  if (username.length < 4 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
    console.error('Lỗi: Tên đăng nhập tối thiểu 4 ký tự (chữ, số, ., _, -).');
    process.exit(1);
  }
  if (fullName.length < 3) {
    console.error('Lỗi: Họ và tên Quản trị viên tối thiểu 3 ký tự.');
    process.exit(1);
  }

  const dbPath =
    process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data', 'thanhtraso_staging.db');
  const repo = new SqliteRepository(dbPath);

  try {
    // Check BEFORE asking for password so operators immediately know if already initialized
    if (repo.hasAnyAdmin()) {
      console.error(
        'Đã tồn tại tài khoản Quản trị viên (QUAN_TRI_VIEN) trong cơ sở dữ liệu. Lệnh khởi tạo một lần bị khóa và không ghi đè hay nâng quyền tài khoản nào.'
      );
      process.exit(1);
    }

    const existingUser = repo.findUserByIdentifier(username);
    if (existingUser) {
      console.error(
        `Tên đăng nhập "${username}" đã tồn tại trong cơ sở dữ liệu (${existingUser.roleCode}). Không tự động ghi đè hoặc nâng quyền.`
      );
      process.exit(1);
    }

    const dept = repo.getDepartmentById(departmentId);
    if (!dept) {
      console.error(`Không tìm thấy đơn vị "${departmentId}" trong danh mục departments.`);
      process.exit(1);
    }

    const password = await resolveOwnerPassword();
    if (!isPasswordStrong(password)) {
      console.error('Lỗi: Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.');
      process.exit(1);
    }

    // Atomic one-time insert guarded by BEGIN IMMEDIATE + scrypt password hashing
    const result = repo.bootstrapInitialAdminOnce({
      username,
      fullName,
      email,
      passwordHash: hashPassword(password),
      departmentId: dept.id,
      badgeNumber: username === 'doquang' ? 'QTV-HVCSND-0001' : 'QTV-0001',
      rankTitle,
      positionTitle,
    });

    if (!result.created) {
      const reasonMessages: Record<typeof result.reason, string> = {
        ADMIN_ALREADY_EXISTS: 'Đã tồn tại tài khoản Quản trị viên. Không ghi đè.',
        USERNAME_ALREADY_EXISTS: `Tên đăng nhập "${username}" đã tồn tại. Không ghi đè hoặc nâng quyền.`,
        EMAIL_ALREADY_EXISTS: 'Email này đã tồn tại trên hệ thống. Không ghi đè.',
      };
      console.error(reasonMessages[result.reason]);
      process.exit(1);
    }

    // Audit log strictly excludes password and passwordHash
    repo.addAuditLog({
      actorUserId: result.user.id,
      actorRole: result.user.roleCode,
      action: 'CLI_BOOTSTRAP_ADMIN',
      targetType: 'users',
      targetId: result.user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'cli-bootstrap-admin',
      metadata: {
        username: result.user.username,
        roleCode: result.user.roleCode,
        departmentId: dept.id,
        departmentName: dept.name,
        status: result.user.status,
      },
    });

    console.log('Khởi tạo Quản trị viên đầu tiên thành công:');
    console.log(`- Tên đăng nhập: ${result.user.username}`);
    console.log(`- Vai trò: ${result.user.roleCode}`);
    console.log(`- Đơn vị: ${result.user.departmentName || dept.name}`);
    console.log(`- Trạng thái: ${result.user.status === 'ACTIVE' ? 'Hoạt động' : result.user.status}`);
    console.log('- Cơ chế băm mật khẩu: scrypt (đã lưu an toàn, không hiển thị hoặc ghi nhật ký mật khẩu).');
    console.log('- Lệnh khởi tạo một lần đã tự động khóa.');
  } finally {
    repo.close();
  }
}

main().catch((err) => {
  console.error('Lỗi khởi tạo Quản trị viên:', err instanceof Error ? err.message : 'Không xác định');
  process.exit(1);
});
