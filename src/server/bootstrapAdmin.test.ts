import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { createOperationalServer } from '../../server.ts';
import { SqliteRepository } from './db/sqliteRepository.ts';
import { hashPassword, verifyPassword } from './security.ts';

const execFileAsync = promisify(execFile);

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function apiJson<T = Record<string, unknown>>(
  baseUrl: string,
  route: string,
  init: RequestInit = {}
): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${route}`, {
    ...init,
    headers: {
      'X-Requested-With': 'ThanhTraSo-Client',
      ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  const data = (text ? JSON.parse(text) : {}) as T;
  return { status: res.status, data };
}

test('Department HV-CSND is seeded idempotently and bootstrapInitialAdminOnce creates doquang without overwriting', () => {
  const dir = makeTempDir('tts-boot-repo-');
  const dbPath = path.join(dir, 'test.db');
  const repo = new SqliteRepository(dbPath);
  try {
    const hv = repo.getDepartmentById('dept-hv-csnd');
    assert.ok(hv, 'dept-hv-csnd should be seeded');
    assert.equal(hv.code, 'HV-CSND');
    assert.equal(hv.name, 'Học viện Cảnh sát nhân dân');

    const firstPw = 'DoQuang-Init-2027!';
    const res1 = repo.bootstrapInitialAdminOnce({
      username: 'doquang',
      fullName: 'Đỗ Đình Quang',
      passwordHash: hashPassword(firstPw),
      departmentId: 'dept-hv-csnd',
      badgeNumber: 'QTV-HVCSND-0001',
      rankTitle: 'Học viên',
      positionTitle: 'Quản trị viên hệ thống',
    });
    assert.equal(res1.created, true);
    if (!res1.created) return;
    assert.equal(res1.user.username, 'doquang');
    assert.equal(res1.user.roleCode, 'QUAN_TRI_VIEN');
    assert.equal(res1.user.departmentName, 'Học viện Cảnh sát nhân dân');
    assert.equal(res1.user.status, 'ACTIVE');

    const rawAuth = repo.findUserByIdentifier('doquang');
    assert.ok(rawAuth?.passwordHash.startsWith('scrypt$'));
    assert.equal(verifyPassword(firstPw, rawAuth!.passwordHash), true);

    // Second attempt must refuse and keep original password intact
    const res2 = repo.bootstrapInitialAdminOnce({
      username: 'other_admin',
      fullName: 'Người khác',
      passwordHash: hashPassword('OtherPass-9999!'),
      departmentId: 'dept-hv-csnd',
    });
    assert.equal(res2.created, false);
    if (!res2.created) {
      assert.equal(res2.reason, 'ADMIN_ALREADY_EXISTS');
    }
    assert.equal(verifyPassword(firstPw, repo.findUserByIdentifier('doquang')!.passwordHash), true);
  } finally {
    repo.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bootstrapInitialAdminOnce refuses to escalate existing doquang citizen account', () => {
  const dir = makeTempDir('tts-boot-esc-');
  const dbPath = path.join(dir, 'test.db');
  const repo = new SqliteRepository(dbPath);
  try {
    repo.createUser({
      username: 'doquang',
      email: 'citizen@example.local',
      fullName: 'Công dân trùng tên',
      passwordHash: hashPassword('Citizen-Pass-123!'),
      roleCode: 'CONG_DAN',
    });

    const attempt = repo.bootstrapInitialAdminOnce({
      username: 'DoQuang',
      fullName: 'Đỗ Đình Quang',
      passwordHash: hashPassword('Attempt-Escalate-99!'),
      departmentId: 'dept-hv-csnd',
    });
    assert.equal(attempt.created, false);
    if (!attempt.created) {
      assert.equal(attempt.reason, 'USERNAME_ALREADY_EXISTS');
    }
    const after = repo.findUserByIdentifier('doquang')!;
    assert.equal(after.roleCode, 'CONG_DAN');
    assert.equal(verifyPassword('Citizen-Pass-123!', after.passwordHash), true);
  } finally {
    repo.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI bootstrap-admin creates doquang securely, hides password, locks on repeat, and rejects --password', async () => {
  const dir = makeTempDir('tts-boot-cli-');
  const dbPath = path.join(dir, 'cli.db');
  const nodeBin = process.execPath;
  const scriptPath = path.resolve('src/server/scripts/bootstrapAdmin.ts');
  const secretPw = 'SecretOwner-2027!';

  try {
    // Reject plaintext --password CLI arg
    await assert.rejects(
      execFileAsync(nodeBin, ['--import', 'tsx', scriptPath, '--password', secretPw], {
        env: { ...process.env, SQLITE_DB_PATH: dbPath },
      })
    );

    // Succeed once with INITIAL_ADMIN_PASSWORD and never echo the password
    const run1 = await execFileAsync(nodeBin, ['--import', 'tsx', scriptPath], {
      env: { ...process.env, SQLITE_DB_PATH: dbPath, INITIAL_ADMIN_PASSWORD: secretPw },
    });
    assert.match(run1.stdout, /doquang/);
    assert.match(run1.stdout, /QUAN_TRI_VIEN/);
    assert.match(run1.stdout, /Học viện Cảnh sát nhân dân/);
    assert.equal(run1.stdout.includes(secretPw), false);
    assert.equal(run1.stderr.includes(secretPw), false);

    // Refuse second run without overwriting
    await assert.rejects(
      execFileAsync(nodeBin, ['--import', 'tsx', scriptPath], {
        env: { ...process.env, SQLITE_DB_PATH: dbPath, INITIAL_ADMIN_PASSWORD: 'AnotherPassword-99!' },
      })
    );

    // Confirm original password still verifies and audit log contains no password
    const repo = new SqliteRepository(dbPath);
    try {
      const user = repo.findUserByIdentifier('doquang')!;
      assert.equal(user.roleCode, 'QUAN_TRI_VIEN');
      assert.equal(verifyPassword(secretPw, user.passwordHash), true);
      const logs = repo.listAuditLogs(10);
      const bootLog = logs.find((l) => l.action === 'CLI_BOOTSTRAP_ADMIN');
      assert.ok(bootLog, 'CLI_BOOTSTRAP_ADMIN audit entry should exist');
      assert.equal(JSON.stringify(bootLog).includes(secretPw), false);
      assert.equal(JSON.stringify(bootLog).includes('scrypt$'), false);
    } finally {
      repo.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('QUAN_TRI_VIEN (doquang) manages departments/accounts/settings/logs but is blocked from citizen case contents', async () => {
  const dir = makeTempDir('tts-boot-http-');
  const prevOrigin = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://example-frontend.vercel.app';

  const srv = await createOperationalServer({
    dbPath: path.join(dir, 'http.db'),
    vaultDir: path.join(dir, 'vault'),
    mediaDir: path.join(dir, 'media'),
    serveFrontend: false,
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const addr = srv.httpServer.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // Seed doquang directly via atomic bootstrap helper
    const pw = 'AdminDoQuang-2027!';
    const boot = srv.repo.bootstrapInitialAdminOnce({
      username: 'doquang',
      fullName: 'Đỗ Đình Quang',
      passwordHash: hashPassword(pw),
      departmentId: 'dept-hv-csnd',
      badgeNumber: 'QTV-HVCSND-0001',
      rankTitle: 'Học viên',
      positionTitle: 'Quản trị viên hệ thống',
    });
    assert.equal(boot.created, true);

    // CORS allowlist accepts configured Vercel origin and rejects unlisted origin
    const corsOk = await fetch(`${baseUrl}/api/auth/bootstrap-status`, {
      headers: { Origin: 'https://example-frontend.vercel.app' },
    });
    assert.equal(corsOk.headers.get('access-control-allow-origin'), 'https://example-frontend.vercel.app');

    const corsBlock = await fetch(`${baseUrl}/api/auth/bootstrap-status`, {
      headers: { Origin: 'https://untrusted-site.example' },
    });
    assert.equal(corsBlock.headers.get('access-control-allow-origin'), null);

    // Login as doquang
    const loginRes = await apiJson<{ user: { username: string; roleCode: string; departmentName: string }; sessionToken: string }>(
      baseUrl,
      '/api/auth/staff-login',
      { method: 'POST', body: JSON.stringify({ identifier: 'doquang', password: pw }) }
    );
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.username, 'doquang');
    assert.equal(loginRes.data.user.roleCode, 'QUAN_TRI_VIEN');
    assert.equal(loginRes.data.user.departmentName, 'Học viện Cảnh sát nhân dân');

    const authHeader = { Authorization: `Bearer ${loginRes.data.sessionToken}` };

    // Admin CAN create & update a department
    const createDept = await apiJson<{ department: { id: string; code: string } }>(
      baseUrl,
      '/api/admin/departments',
      {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({
          code: 'KHOA-TT',
          name: 'Khoa Thanh tra & Pháp luật',
          level: 'Đơn vị đào tạo',
          parentId: 'dept-hv-csnd',
        }),
      }
    );
    assert.equal(createDept.status, 201);
    assert.equal(createDept.data.department.code, 'KHOA-TT');

    const patchDept = await apiJson<{ department: { isActive: boolean } }>(
      baseUrl,
      `/api/admin/departments/${createDept.data.department.id}`,
      {
        method: 'PATCH',
        headers: authHeader,
        body: JSON.stringify({ isActive: false }),
      }
    );
    assert.equal(patchDept.status, 200);
    assert.equal(patchDept.data.department.isActive, false);

    // Admin CAN read audit logs & settings
    const logsRes = await apiJson<{ logs: unknown[] }>(baseUrl, '/api/admin/audit-logs', { headers: authHeader });
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.data.logs.length > 0);

    const settingsRes = await apiJson(baseUrl, '/api/admin/settings', { headers: authHeader });
    assert.equal(settingsRes.status, 200);

    // Admin MUST be blocked (403) from reading citizen case contents
    const casesRes = await apiJson(baseUrl, '/api/cases', { headers: authHeader });
    assert.equal(casesRes.status, 403);
  } finally {
    if (prevOrigin === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prevOrigin;
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
