import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';

process.env.APP_ENV = 'STAGING';
process.env.SESSION_SECRET = 'test-org-secret-0123456789abcdef0123456789abcdef';
process.env.FILE_ENCRYPTION_KEY = 'aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899';
delete process.env.INITIAL_ADMIN_PASSWORD;
process.env.ADMIN_BOOTSTRAP_PASSCODE = crypto.randomUUID();

import { createOperationalServer } from '../../server';
import {
  COMMUNE_POLICE_DEPT_ID,
  COMMUNE_WORK_TEAMS,
  computeDateRangeForPeriod,
  detectAssignmentConflict,
  formatStaffUnitHierarchy,
  isCommandPosition,
  isTeamLeaderPosition,
} from './organization.ts';
import type { CaseRecord, UserPublicRecord } from './types.ts';

async function apiJson<T = Record<string, unknown>>(
  baseUrl: string,
  urlPath: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { 'X-Requested-With': 'ThanhTraSo-Client' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    body,
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { rawText: text };
  }
  return { status: res.status, data: data as T };
}

test('Pure organization helpers: 05 teams, hierarchy, positions, conflict check, date ranges', () => {
  assert.equal(COMMUNE_WORK_TEAMS.length, 5);
  assert.deepEqual(
    COMMUNE_WORK_TEAMS.map((t) => t.name),
    [
      'Tổ Tham mưu, tổng hợp',
      'Tổ An ninh',
      'Tổ Phòng, chống tội phạm',
      'Tổ Trật tự',
      'Tổ Cảnh sát khu vực',
    ]
  );

  assert.equal(isCommandPosition('Trưởng Công an cấp xã'), true);
  assert.equal(isCommandPosition('Phó Trưởng Công an cấp xã'), true);
  assert.equal(isCommandPosition('Tổ trưởng'), false);
  assert.equal(isTeamLeaderPosition('Tổ trưởng'), true);
  assert.equal(isTeamLeaderPosition('Phó Tổ trưởng'), true);
  assert.equal(isTeamLeaderPosition('Cán bộ'), false);

  const hierarchy = formatStaffUnitHierarchy({
    provinceName: 'Thành phố Hồ Chí Minh',
    communeUnitName: 'Công an phường Tân Định',
    workTeamCode: 'TO_PHONG_CHONG_TOI_PHAM',
  });
  assert.equal(
    hierarchy,
    'Công an Thành phố Hồ Chí Minh → Công an phường Tân Định → Tổ Phòng, chống tội phạm'
  );

  // Conflict of interest: officer named directly
  const c1 = detectAssignmentConflict({
    relatedParty: 'Cán bộ Nguyễn Văn A thuộc đơn vị',
    primaryStaff: { fullName: 'Nguyễn Văn A', username: 'cb_nva' },
    leadTeamCode: 'TO_TRAT_TU',
  });
  assert.equal(c1.hasConflict, true);
  assert.equal(c1.matchedKind, 'PRIMARY_OFFICER');

  // Conflict of interest: team named directly
  const c2 = detectAssignmentConflict({
    relatedParty: 'Tổ Trật tự phường Tân Định',
    primaryStaff: { fullName: 'Trần Minh Khôi', username: 'cb_khoi' },
    leadTeamCode: 'TO_TRAT_TU',
  });
  assert.equal(c2.hasConflict, true);
  assert.equal(c2.matchedKind, 'LEAD_TEAM');

  // No conflict
  const c3 = detectAssignmentConflict({
    relatedParty: 'Tổ Trật tự phường Tân Định',
    primaryStaff: { fullName: 'Trần Minh Khôi', username: 'cb_khoi' },
    leadTeamCode: 'TO_THAM_MUU',
  });
  assert.equal(c3.hasConflict, false);

  // Period range check
  const fixedNow = new Date('2026-12-22T12:00:00Z');
  assert.deepEqual(computeDateRangeForPeriod('day', undefined, undefined, fixedNow), {
    fromDate: '2026-12-22',
    toDate: '2026-12-22',
  });
  assert.deepEqual(computeDateRangeForPeriod('month', undefined, undefined, fixedNow), {
    fromDate: '2026-12-01',
    toDate: '2026-12-22',
  });
  assert.deepEqual(computeDateRangeForPeriod('quarter', undefined, undefined, fixedNow), {
    fromDate: '2026-10-01',
    toDate: '2026-12-22',
  });
  assert.deepEqual(computeDateRangeForPeriod('year', undefined, undefined, fixedNow), {
    fromDate: '2026-01-01',
    toDate: '2026-12-22',
  });
});

test('Commune police org structure, team assignment, RBAC, conflict check, transfers, legacy migration & live team stats (10 scenarios)', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thanhtraso-org-'));
  const dbPath = path.join(tmpDir, 'org.db');
  const vaultDir = path.join(tmpDir, 'vault');

  const server = await createOperationalServer({ dbPath, vaultDir, serveFrontend: false });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const baseUrl = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}`;

  t.after(async () => {
    await server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const pass = 'SecurePass2027!';

  // Bootstrap admin
  const boot = await apiJson<{ sessionToken: string; user: UserPublicRecord }>(
    baseUrl,
    '/api/auth/bootstrap-admin',
    {
      method: 'POST',
      body: {
        bootstrapPasscode: process.env.ADMIN_BOOTSTRAP_PASSCODE,
        username: 'admin_org',
        fullName: 'Quản trị hệ thống',
        password: pass,
      },
    }
  );
  assert.equal(boot.status, 201);
  const adminToken = boot.data.sessionToken;

  // Scenario 01: Admin creates Trưởng CA xã in BAN_CHI_HUY, plus officers across teams
  const leaderRes = await apiJson<{ user: UserPublicRecord }>(baseUrl, '/api/admin/users', {
    method: 'POST',
    token: adminToken,
    body: {
      username: 'truong_ca_xa',
      fullName: 'Lê Hoàng Nam',
      password: pass,
      roleCode: 'LANH_DAO',
      departmentId: COMMUNE_POLICE_DEPT_ID,
      rankTitle: 'Trung tá',
      positionTitle: 'Trưởng Công an cấp xã',
      provinceName: 'Thành phố Hồ Chí Minh',
      communeUnitName: 'Công an phường Tân Định',
      workTeamCode: 'BAN_CHI_HUY',
      workPhone: '02838000001',
      workEmail: 'truongxa@tandinh.gov.vn',
    },
  });
  assert.equal(leaderRes.status, 201);
  assert.equal(leaderRes.data.user.workTeamCode, 'BAN_CHI_HUY');
  assert.equal(leaderRes.data.user.workTeamName, 'Ban Chỉ huy Công an cấp xã');

  // Reject placing non-command position into BAN_CHI_HUY
  const badCommandRes = await apiJson(baseUrl, '/api/admin/users', {
    method: 'POST',
    token: adminToken,
    body: {
      username: 'bad_bch_officer',
      fullName: 'Cán bộ Sai vị trí',
      password: pass,
      roleCode: 'CAN_BO_XU_LY',
      departmentId: COMMUNE_POLICE_DEPT_ID,
      positionTitle: 'Cán bộ',
      workTeamCode: 'BAN_CHI_HUY',
    },
  });
  assert.equal(badCommandRes.status, 400);

  // Create Tổ trưởng & regular officer in TO_PHONG_CHONG_TOI_PHAM
  const toTruongPctp = await apiJson<{ user: UserPublicRecord }>(baseUrl, '/api/admin/users', {
    method: 'POST',
    token: adminToken,
    body: {
      username: 'tt_pctp',
      fullName: 'Phạm Văn Bình',
      password: pass,
      roleCode: 'CAN_BO_XU_LY',
      departmentId: COMMUNE_POLICE_DEPT_ID,
      rankTitle: 'Thiếu tá',
      positionTitle: 'Tổ trưởng',
      provinceName: 'Thành phố Hồ Chí Minh',
      communeUnitName: 'Công an phường Tân Định',
      workTeamCode: 'TO_PHONG_CHONG_TOI_PHAM',
    },
  });
  assert.equal(toTruongPctp.status, 201);

  const cbPctp = await apiJson<{ user: UserPublicRecord }>(baseUrl, '/api/admin/users', {
    method: 'POST',
    token: adminToken,
    body: {
      username: 'cb_pctp',
      fullName: 'Nguyễn Văn A',
      password: pass,
      roleCode: 'CAN_BO_XU_LY',
      departmentId: COMMUNE_POLICE_DEPT_ID,
      rankTitle: 'Đại úy',
      positionTitle: 'Cán bộ',
      provinceName: 'Thành phố Hồ Chí Minh',
      communeUnitName: 'Công an phường Tân Định',
      workTeamCode: 'TO_PHONG_CHONG_TOI_PHAM',
    },
  });
  assert.equal(cbPctp.status, 201);

  // Create regular officer & Tổ trưởng in TO_AN_NINH
  const ttAnNinh = await apiJson<{ user: UserPublicRecord }>(baseUrl, '/api/admin/users', {
    method: 'POST',
    token: adminToken,
    body: {
      username: 'tt_anninh',
      fullName: 'Trần Thị Mai',
      password: pass,
      roleCode: 'CAN_BO_XU_LY',
      departmentId: COMMUNE_POLICE_DEPT_ID,
      rankTitle: 'Thiếu tá',
      positionTitle: 'Tổ trưởng',
      provinceName: 'Thành phố Hồ Chí Minh',
      communeUnitName: 'Công an phường Tân Định',
      workTeamCode: 'TO_AN_NINH',
    },
  });
  assert.equal(ttAnNinh.status, 201);

  const cbThamMuu = await apiJson<{ user: UserPublicRecord }>(baseUrl, '/api/admin/users', {
    method: 'POST',
    token: adminToken,
    body: {
      username: 'cb_thammuu',
      fullName: 'Vũ Quốc Cường',
      password: pass,
      roleCode: 'CAN_BO_XU_LY',
      departmentId: COMMUNE_POLICE_DEPT_ID,
      rankTitle: 'Thượng úy',
      positionTitle: 'Cán bộ',
      provinceName: 'Thành phố Hồ Chí Minh',
      communeUnitName: 'Công an phường Tân Định',
      workTeamCode: 'TO_THAM_MUU',
    },
  });
  assert.equal(cbThamMuu.status, 201);

  // Scenario 02: Non-admin legacy account remains UNASSIGNED (no auto-team assignment!)
  const legacyRes = await apiJson<{ user: UserPublicRecord }>(baseUrl, '/api/admin/users', {
    method: 'POST',
    token: adminToken,
    body: {
      username: 'legacy_staff',
      fullName: 'Cán bộ Cũ',
      password: pass,
      roleCode: 'CAN_BO_TIEP_NHAN',
      departmentId: 'dept-tiep-cong-dan',
    },
  });
  assert.equal(legacyRes.status, 201);
  assert.equal(legacyRes.data.user.workTeamCode, null);

  // Scenario 03: Only admin can change unit/team/role (leader gets 403 on PATCH /admin/users/:id)
  const leaderLogin = await apiJson<{ sessionToken: string }>(baseUrl, '/api/auth/staff-login', {
    method: 'POST',
    body: { identifier: 'truong_ca_xa', password: pass },
  });
  assert.equal(leaderLogin.status, 200);
  const leaderToken = leaderLogin.data.sessionToken;

  const leaderPatchAttempt = await apiJson(baseUrl, `/api/admin/users/${cbPctp.data.user.id}`, {
    method: 'PATCH',
    token: leaderToken,
    body: { workTeamCode: 'TO_TRAT_TU' },
  });
  assert.equal(leaderPatchAttempt.status, 403);

  // Scenario 04: Assignable staff filtered by workTeamCode
  const filteredStaff = await apiJson<{ staff: UserPublicRecord[] }>(
    baseUrl,
    '/api/staff/assignable?workTeamCode=TO_PHONG_CHONG_TOI_PHAM',
    { token: leaderToken }
  );
  assert.equal(filteredStaff.status, 200);
  assert.equal(filteredStaff.data.staff.length, 2);
  assert.ok(filteredStaff.data.staff.every((s) => s.workTeamCode === 'TO_PHONG_CHONG_TOI_PHAM'));

  // Citizen registers and submits two petitions
  const citizenReg = await apiJson<{ sessionToken: string }>(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: {
      username: 'congdan_org',
      fullName: 'Trần Công Dân',
      email: 'congdan_org@example.com',
      phone: '0909123456',
      password: pass,
    },
  });
  assert.equal(citizenReg.status, 201);
  const citizenToken = citizenReg.data.sessionToken;

  const case1Res = await apiJson<{ caseRecord: CaseRecord }>(baseUrl, '/api/cases', {
    method: 'POST',
    token: citizenToken,
    body: {
      categoryId: 'cat-pa-trat-tu',
      title: 'Phản ánh tình hình trật tự tại tuyến đường Hai Bà Trưng',
      content: 'Đề nghị kiểm tra tình trạng lấn chiếm lòng lề đường gây ùn tắc giờ cao điểm.',
      requestText: 'Kiểm tra và chấn chỉnh kịp thời.',
      locationText: 'Phường Tân Định, TP.HCM',
      relatedParty: 'Chưa xác định cá nhân',
      occurredAtText: 'Sáng 20/12/2026',
      isAnonymousProtected: false,
      submitImmediately: true,
    },
  });
  assert.equal(case1Res.status, 201);
  const case1Id = case1Res.data.caseRecord.id;

  const caseConflictRes = await apiJson<{ caseRecord: CaseRecord }>(baseUrl, '/api/cases', {
    method: 'POST',
    token: citizenToken,
    body: {
      categoryId: 'cat-pa-hanhchinh',
      title: 'Phản ánh thái độ làm việc của cán bộ Nguyễn Văn A',
      content: 'Khi đến liên hệ giải quyết thủ tục tôi chưa nhận được hướng dẫn đầy đủ.',
      requestText: 'Đề nghị xem xét khách quan theo điều lệnh CAND.',
      locationText: 'Phường Tân Định, TP.HCM',
      relatedParty: 'Cán bộ Nguyễn Văn A',
      occurredAtText: 'Chiều 21/12/2026',
      isAnonymousProtected: false,
      submitImmediately: true,
    },
  });
  assert.equal(caseConflictRes.status, 201);
  const caseConflictId = caseConflictRes.data.caseRecord.id;

  // Scenario 05: Conflict-of-interest check blocks assigning case to named officer
  const conflictAttempt = await apiJson<{ error: string }>(baseUrl, `/api/cases/${caseConflictId}/assign`, {
    method: 'POST',
    token: leaderToken,
    body: {
      departmentId: COMMUNE_POLICE_DEPT_ID,
      leadTeamCode: 'TO_PHONG_CHONG_TOI_PHAM',
      primaryStaffId: cbPctp.data.user.id,
      directiveNote: 'Kiểm tra xác minh',
    },
  });
  assert.equal(conflictAttempt.status, 409);
  assert.match(conflictAttempt.data.error, /Nguyễn Văn A/);

  // Reject mismatching officer vs team
  const mismatchAttempt = await apiJson(baseUrl, `/api/cases/${case1Id}/assign`, {
    method: 'POST',
    token: leaderToken,
    body: {
      departmentId: COMMUNE_POLICE_DEPT_ID,
      leadTeamCode: 'TO_AN_NINH',
      primaryStaffId: cbPctp.data.user.id,
      directiveNote: 'Sai tổ',
    },
  });
  assert.equal(mismatchAttempt.status, 400);

  // Scenario 06: Valid assignment with lead team + co-team + directive + dueAt
  const assignRes = await apiJson<{ caseRecord: CaseRecord }>(baseUrl, `/api/cases/${case1Id}/assign`, {
    method: 'POST',
    token: leaderToken,
    body: {
      departmentId: COMMUNE_POLICE_DEPT_ID,
      leadTeamCode: 'TO_PHONG_CHONG_TOI_PHAM',
      primaryStaffId: cbPctp.data.user.id,
      coTeamCode: 'TO_THAM_MUU',
      coHandlerStaffId: cbThamMuu.data.user.id,
      directiveNote: 'Xác minh thực tế và báo cáo trong tuần.',
      dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    },
  });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.data.caseRecord.assignedTeamCode, 'TO_PHONG_CHONG_TOI_PHAM');
  assert.equal(assignRes.data.caseRecord.coTeamCode, 'TO_THAM_MUU');

  // Scenario 07: Team Leader RBAC (own team sees case, other team gets 403!)
  const ttPctpToken = (
    await apiJson<{ sessionToken: string }>(baseUrl, '/api/auth/staff-login', {
      method: 'POST',
      body: { identifier: 'tt_pctp', password: pass },
    })
  ).data.sessionToken;
  const ttPctpList = await apiJson<{ items: CaseRecord[] }>(baseUrl, '/api/cases', { token: ttPctpToken });
  assert.equal(ttPctpList.status, 200);
  assert.ok(ttPctpList.data.items.some((c) => c.id === case1Id));
  const ttPctpDetail = await apiJson(baseUrl, `/api/cases/${case1Id}`, { token: ttPctpToken });
  assert.equal(ttPctpDetail.status, 200);

  const ttAnNinhToken = (
    await apiJson<{ sessionToken: string }>(baseUrl, '/api/auth/staff-login', {
      method: 'POST',
      body: { identifier: 'tt_anninh', password: pass },
    })
  ).data.sessionToken;
  const ttAnNinhList = await apiJson<{ items: CaseRecord[] }>(baseUrl, '/api/cases', { token: ttAnNinhToken });
  assert.equal(ttAnNinhList.status, 200);
  assert.ok(!ttAnNinhList.data.items.some((c) => c.id === case1Id));
  const ttAnNinhDetail = await apiJson(baseUrl, `/api/cases/${case1Id}`, { token: ttAnNinhToken });
  assert.equal(ttAnNinhDetail.status, 403);

  // Regular officer assigned as co-handler sees case1, does NOT see caseConflict
  const cbThamMuuToken = (
    await apiJson<{ sessionToken: string }>(baseUrl, '/api/auth/staff-login', {
      method: 'POST',
      body: { identifier: 'cb_thammuu', password: pass },
    })
  ).data.sessionToken;
  const cbThamMuuDetail = await apiJson(baseUrl, `/api/cases/${case1Id}`, { token: cbThamMuuToken });
  assert.equal(cbThamMuuDetail.status, 200);
  const cbThamMuuBlocked = await apiJson(baseUrl, `/api/cases/${caseConflictId}`, { token: cbThamMuuToken });
  assert.equal(cbThamMuuBlocked.status, 403);

  // Scenario 08: Officer transfer preserves case history and records staff_transfer_history
  const transferRes = await apiJson<{ user: UserPublicRecord }>(
    baseUrl,
    `/api/admin/users/${cbPctp.data.user.id}`,
    {
      method: 'PATCH',
      token: adminToken,
      body: {
        workTeamCode: 'TO_TRAT_TU',
        positionTitle: 'Phó Tổ trưởng',
        transferReason: 'Điều chuyển công tác tháng 12/2026',
      },
    }
  );
  assert.equal(transferRes.status, 200);
  assert.equal(transferRes.data.user.workTeamCode, 'TO_TRAT_TU');

  const histRes = await apiJson<{
    transfers: Array<{ fromTeamCode: string; toTeamCode: string; reason: string }>;
    assignments: Array<{ caseCode: string; roleInCase: string; leadTeamName: string }>;
  }>(baseUrl, `/api/admin/users/${cbPctp.data.user.id}/history`, { token: adminToken });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.data.transfers.length, 1);
  assert.equal(histRes.data.transfers[0].fromTeamCode, 'TO_PHONG_CHONG_TOI_PHAM');
  assert.equal(histRes.data.transfers[0].toTeamCode, 'TO_TRAT_TU');
  assert.equal(histRes.data.assignments.length, 1);
  assert.equal(histRes.data.assignments[0].caseCode, case1Res.data.caseRecord.caseCode);
  // Ensure NO citizen petition title/content leaked to Admin history endpoint
  const histRaw = JSON.stringify(histRes.data);
  assert.ok(!histRaw.includes('lấn chiếm lòng lề đường'));

  // Scenario 09: Org overview counts + Admin still blocked from /api/cases
  const adminCasesBlocked = await apiJson(baseUrl, '/api/cases', { token: adminToken });
  assert.equal(adminCasesBlocked.status, 403);

  const overviewRes = await apiJson<{
    teams: Array<{ teamCode: string; totalStaff: number; totalCases: number; leaderName: string | null }>;
    legacyUnassignedCount: number;
  }>(baseUrl, '/api/admin/org/overview', { token: adminToken });
  assert.equal(overviewRes.status, 200);
  assert.equal(overviewRes.data.teams.length, 6); // Ban Chỉ huy + 05 teams
  const pctpCard = overviewRes.data.teams.find((x) => x.teamCode === 'TO_PHONG_CHONG_TOI_PHAM');
  assert.equal(pctpCard?.totalCases, 1);
  assert.equal(pctpCard?.leaderName, 'Phạm Văn Bình');
  const ttCard = overviewRes.data.teams.find((x) => x.teamCode === 'TO_TRAT_TU');
  assert.equal(ttCard?.totalStaff, 1); // Nguyễn Văn A transferred here
  assert.ok(overviewRes.data.legacyUnassignedCount >= 2); // admin + legacy_staff

  // Scenario 10: Real SQLite team statistics across 05 teams
  const statsRes = await apiJson<{
    teams: Array<{ teamCode: string; totalCases: number; inProgressCount: number; completedCount: number }>;
    totals: { totalCases: number; unassignedTeamCases: number };
  }>(baseUrl, '/api/analytics/teams?period=all', { token: leaderToken });
  assert.equal(statsRes.status, 200);
  assert.equal(statsRes.data.teams.length, 5);
  assert.equal(statsRes.data.totals.totalCases, 2);
  assert.equal(statsRes.data.totals.unassignedTeamCases, 1); // caseConflict still unassigned
  const pctpStats = statsRes.data.teams.find((x) => x.teamCode === 'TO_PHONG_CHONG_TOI_PHAM');
  assert.equal(pctpStats?.totalCases, 1);
  assert.equal(pctpStats?.inProgressCount, 1);

  // Confirm DB schema retains non-destructive columns & legacy row stays NULL
  const rawDb = new DatabaseSync(dbPath);
  const legacyRow = rawDb
    .prepare("SELECT work_team_code FROM staff_profiles sp JOIN users u ON u.id = sp.user_id WHERE u.username = 'legacy_staff'")
    .get() as { work_team_code: string | null };
  assert.equal(legacyRow.work_team_code, null);
  rawDb.close();
});
