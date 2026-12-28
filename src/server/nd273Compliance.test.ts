import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createOperationalServer } from '../../server.ts';
import {
  evaluateAuthorityRoute,
  evaluateProceduralDelegation,
} from './authorityEngine.ts';
import {
  checkTransition2027Flag,
  computeDeadlineFromRule,
  DEFAULT_HOLIDAYS_VN,
  getRuleByCode,
  preserveStatutoryClock,
} from './deadlineEngine.ts';
import {
  evaluateUnitInspectionStaffing,
  INSPECTION_AGENCY_REGISTRY,
  isForbiddenNewInspectionAgencyName,
  isLegacyDeprecatedUnitName,
} from './organization.ts';
import { generateTT176DraftTemplate } from './templateGenerator.ts';

function makeTempDb(): { dir: string; dbPath: string; vaultDir: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-nd273-test-'));
  return {
    dir,
    dbPath: path.join(dir, 'test.sqlite'),
    vaultDir: path.join(dir, 'vault'),
  };
}

async function apiJson(
  baseUrl: string,
  endpoint: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<{ status: number; data: Record<string, any> }> {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'ThanhTraSo-Client',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let data: Record<string, any> = {};
  try {
    data = (await res.json()) as Record<string, any>;
  } catch {
    data = {};
  }
  return { status: res.status, data };
}

test('NĐ 273/2025/NĐ-CP & 14 tình huống kiểm thử đầy đủ', async (t) => {
  const tmp = makeTempDb();
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  delete process.env.INITIAL_ADMIN_PASSWORD;
  process.env.ADMIN_BOOTSTRAP_PASSCODE = crypto.randomUUID();
  const ctx = await createOperationalServer({
    dbPath: tmp.dbPath,
    vaultDir: tmp.vaultDir,
    serveFrontend: false,
  });
  const server = ctx.httpServer;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(async () => {
    await ctx.close();
    process.env.NODE_ENV = prevNodeEnv;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  });

  // Bootstrap real accounts on isolated DB (never modifies live DB)
  const adminBoot = await apiJson(baseUrl, '/api/auth/bootstrap-admin', {
    method: 'POST',
    body: {
      bootstrapPasscode: process.env.ADMIN_BOOTSTRAP_PASSCODE,
      username: 'admin_test',
      fullName: 'Quản trị kỹ thuật kiểm thử',
      password: 'TestPassword123!',
    },
  });
  assert.equal(adminBoot.status, 201, `bootstrap-admin failed: ${JSON.stringify(adminBoot.data)}`);
  const adminToken = adminBoot.data.sessionToken as string;

  // Create citizen A & citizen B
  const citAReg = await apiJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: {
      username: 'congdan_a',
      fullName: 'Công dân Nguyễn A',
      phone: '0901000001',
      email: 'cda@example.test',
      password: 'CitizenPass123!',
    },
  });
  assert.equal(citAReg.status, 201, `register citizen A failed: ${JSON.stringify(citAReg.data)}`);
  const citAToken = citAReg.data.sessionToken as string;

  const citBReg = await apiJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: {
      username: 'congdan_b',
      fullName: 'Công dân Trần B',
      phone: '0901000002',
      email: 'cdb@example.test',
      password: 'CitizenPass123!',
    },
  });
  assert.equal(citBReg.status, 201, `register citizen B failed: ${JSON.stringify(citBReg.data)}`);
  const citBToken = citBReg.data.sessionToken as string;

  // Create officers with distinct positions & teams
  const createStaff = async (body: Record<string, unknown>) => {
    const r = await apiJson(baseUrl, '/api/admin/users', {
      method: 'POST',
      token: adminToken,
      body: { password: 'OfficerPass123!', ...body },
    });
    assert.equal(r.status, 201, `Failed creating staff ${String(body.username)}: ${JSON.stringify(r.data)}`);
    return r.data.user as { id: string; username: string };
  };

  const loginUser = async (username: string, password: string) => {
    const r = await apiJson(baseUrl, '/api/auth/staff-login', {
      method: 'POST',
      body: { username, password },
    });
    assert.equal(r.status, 200, `Login failed for ${username}: ${JSON.stringify(r.data)}`);
    return r.data.sessionToken as string;
  };

  const receiver = await createStaff({
    username: 'cb_tiepnhan',
    fullName: 'Cán bộ Tiếp nhận',
    roleCode: 'CAN_BO_TIEP_NHAN',
    departmentId: 'dept-ca-cap-xa',
    positionTitle: 'Cán bộ',
    workTeamCode: 'TO_THAM_MUU',
  });
  const officerA = await createStaff({
    username: 'cb_nguyenvana',
    fullName: 'Nguyễn Văn A',
    roleCode: 'CAN_BO_XU_LY',
    departmentId: 'dept-ca-cap-xa',
    positionTitle: 'Cán bộ',
    workTeamCode: 'TO_CANH_SAT_KHU_VUC',
  });
  const teamLeadCskv = await createStaff({
    username: 'totruong_cskv',
    fullName: 'Tổ trưởng CSKV',
    roleCode: 'CAN_BO_XU_LY',
    departmentId: 'dept-ca-cap-xa',
    positionTitle: 'Tổ trưởng',
    workTeamCode: 'TO_CANH_SAT_KHU_VUC',
  });
  const officerClean = await createStaff({
    username: 'cb_thammuu',
    fullName: 'Trần Tham Mưu',
    roleCode: 'CAN_BO_XU_LY',
    departmentId: 'dept-ca-cap-xa',
    positionTitle: 'Cán bộ',
    workTeamCode: 'TO_THAM_MUU',
  });
  const wardChief = await createStaff({
    username: 'truong_cap',
    fullName: 'Trưởng Công an phường Tân Định',
    roleCode: 'LANH_DAO',
    departmentId: 'dept-ca-cap-xa',
    positionTitle: 'Trưởng Công an cấp xã',
    workTeamCode: 'BAN_CHI_HUY',
  });
  const wardDeputy = await createStaff({
    username: 'pho_cap',
    fullName: 'Phó Trưởng Công an phường Tân Định',
    roleCode: 'LANH_DAO',
    departmentId: 'dept-ca-cap-xa',
    positionTitle: 'Phó Trưởng Công an cấp xã',
    workTeamCode: 'BAN_CHI_HUY',
  });

  const receiverToken = await loginUser('cb_tiepnhan', 'OfficerPass123!');
  const officerAToken = await loginUser('cb_nguyenvana', 'OfficerPass123!');
  const teamLeadToken = await loginUser('totruong_cskv', 'OfficerPass123!');
  const officerCleanToken = await loginUser('cb_thammuu', 'OfficerPass123!');
  const chiefToken = await loginUser('truong_cap', 'OfficerPass123!');
  const deputyToken = await loginUser('pho_cap', 'OfficerPass123!');

  // Ensure registry structure matches Decree 273 (3 parallel groups, 4 agencies, NO ward/district inspectorate)
  await t.test('Cơ cấu NĐ 273: 3 nhóm song song, chỉ 2 Thanh tra Cục (C10, C07), cấm Thanh tra phường/huyện', () => {
    assert.equal(INSPECTION_AGENCY_REGISTRY.length, 4);
    assert.equal(isForbiddenNewInspectionAgencyName('Thanh tra phường Tân Định'), true);
    assert.equal(isForbiddenNewInspectionAgencyName('Thanh tra huyện Bình Chánh'), true);
    assert.equal(isLegacyDeprecatedUnitName('Thanh tra phường'), true);
  });

  // Scenario 01
  await t.test('Tình huống 01: Phản ánh hướng dẫn thủ tục ở phường → giao đúng người, trình trả lời, chỉ người gửi xem', async () => {
    const sub = await apiJson(baseUrl, '/api/cases', {
      method: 'POST',
      token: citAToken,
      body: {
        categoryId: 'cat-pa-hanhchinh',
        title: 'Phản ánh về hướng dẫn thủ tục cư trú tại phường',
        content: 'Đề nghị rà soát lại hướng dẫn nộp hồ sơ tạm trú tại bộ phận một cửa.',
        requestText: 'Hướng dẫn thống nhất và trả lời bằng văn bản.',
        occurredAtText: '20/12/2026',
        locationText: 'Công an phường Tân Định, TP.HCM',
        relatedParty: 'Bộ phận tiếp công dân',
        senderName: 'Công dân Nguyễn A',
        senderPhone: '0901000001',
        senderEmail: 'cda@example.test',
        senderAddress: 'TP.HCM',
        isAnonymousProtected: false,
        submitImmediately: true,
        intakeChoice: 'A',
      },
    });
    assert.equal(sub.status, 201);
    const caseId = sub.data.caseRecord.id as string;

    const rcv = await apiJson(baseUrl, `/api/cases/${caseId}/receive`, {
      method: 'POST',
      token: receiverToken,
      body: { action: 'RECEIVE', note: 'Đủ điều kiện tiếp nhận phản ánh' },
    });
    assert.equal(rcv.status, 200);

    const asg = await apiJson(baseUrl, `/api/cases/${caseId}/assign`, {
      method: 'POST',
      token: chiefToken,
      body: {
        departmentId: 'dept-ca-cap-xa',
        leadTeamCode: 'TO_THAM_MUU',
        primaryStaffId: officerClean.id,
        directiveNote: 'Kiểm tra và dự thảo phản hồi công dân',
      },
    });
    assert.equal(asg.status, 200);

    const resp = await apiJson(baseUrl, `/api/cases/${caseId}/responses`, {
      method: 'POST',
      token: officerCleanToken,
      body: {
        responseTitle: 'Phản hồi hướng dẫn thủ tục cư trú',
        responseBody: 'Đơn vị đã rà soát và niêm yết lại quy trình hướng dẫn công dân.',
        legalBasisText: 'Thông tư 176/2026/TT-BCA',
        submitForApproval: true,
      },
    });
    assert.equal(resp.status, 201);
    const approvalId = resp.data.approval.id as string;

    const rev = await apiJson(baseUrl, `/api/cases/${caseId}/approvals/${approvalId}/review`, {
      method: 'POST',
      token: chiefToken,
      body: {
        decision: 'APPROVED',
        decisionNote: 'Đồng ý phát hành phản hồi',
        publishToCitizen: true,
        signatureMode: 'WEB_APPROVAL',
      },
    });
    assert.equal(rev.status, 200);

    // Owner citizen A can read published response
    const ownerView = await apiJson(baseUrl, `/api/cases/${caseId}`, { token: citAToken });
    assert.equal(ownerView.status, 200);
    assert.equal(ownerView.data.responses.length, 1);

    // Citizen B CANNOT read citizen A's case
    const otherView = await apiJson(baseUrl, `/api/cases/${caseId}`, { token: citBToken });
    assert.equal(otherView.status, 403);
  });

  // Scenario 02
  await t.test('Tình huống 02: Khiếu nại hành chính lần 1 → Trưởng CA phường; lần 2 đủ ĐK → Giám đốc CA TP.HCM', () => {
    const first = evaluateAuthorityRoute({
      intakeChoice: 'A',
      petitionType: 'Khiếu nại',
      title: 'Khiếu nại lần đầu quyết định xử phạt của Trưởng Công an phường Tân Định',
      content: 'Đề nghị xem xét lại quyết định hành chính lần đầu.',
      relatedParty: 'Trưởng Công an phường Tân Định',
      complaintInstance: 1,
    });
    assert.match(first.resolvingAuthority, /Trưởng Công an/i);
    assert.equal(first.deadlineRuleCode, 'KN_THU_LY_7LV');

    const second = evaluateAuthorityRoute({
      intakeChoice: 'A',
      petitionType: 'Khiếu nại',
      title: 'Khiếu nại lần hai quyết định giải quyết khiếu nại lần đầu',
      content: 'Không đồng ý với quyết định giải quyết lần đầu của Trưởng CA phường Tân Định.',
      relatedParty: 'Trưởng Công an phường Tân Định',
      complaintInstance: 2,
      hasFirstInstanceDecision: true,
      firstInstanceIssuer: 'Trưởng Công an phường Tân Định',
    });
    assert.match(second.resolvingAuthority, /Giám đốc Công an (cấp tỉnh|Thành phố|TP)/i);
    assert.match(second.legalBasis, /172\/2026/i);
  });

  // Scenario 03
  await t.test('Tình huống 03: Tố cáo công vụ cán bộ/tổ thuộc phường → loại người và cả tổ bị tố cáo khỏi luồng', async () => {
    const sub = await apiJson(baseUrl, '/api/cases', {
      method: 'POST',
      token: citAToken,
      body: {
        categoryId: 'cat-pa-hanhchinh',
        title: 'Tố cáo công vụ Tổ Cảnh sát khu vực và cán bộ Nguyễn Văn A',
        content: 'Tố cáo cán bộ Nguyễn Văn A thuộc Tổ Cảnh sát khu vực có hành vi vi phạm quy trình công vụ.',
        requestText: 'Xác minh xử lý theo quy định tố cáo.',
        occurredAtText: '21/12/2026',
        locationText: 'Phường Tân Định',
        relatedParty: 'Nguyễn Văn A - Tổ Cảnh sát khu vực',
        senderName: 'Công dân Nguyễn A',
        senderPhone: '0901000001',
        senderEmail: 'cda@example.test',
        senderAddress: 'TP.HCM',
        isAnonymousProtected: true,
        submitImmediately: true,
      },
    });
    assert.equal(sub.status, 201);
    const caseId = sub.data.caseRecord.id as string;

    // Accused officer A AND another member of accused team (teamLeadCskv) MUST be blocked (403)
    const accusedView = await apiJson(baseUrl, `/api/cases/${caseId}`, { token: officerAToken });
    assert.equal(accusedView.status, 403);
    const accusedTeamView = await apiJson(baseUrl, `/api/cases/${caseId}`, { token: teamLeadToken });
    assert.equal(accusedTeamView.status, 403);

    // Clean officer from TO_THAM_MUU or Trưởng CA phường can evaluate route
    const chiefView = await apiJson(baseUrl, `/api/cases/${caseId}`, { token: chiefToken });
    assert.equal(chiefView.status, 200);
  });

  // Scenario 04
  await t.test('Tình huống 04: Tố cáo Trưởng / Phó Trưởng CA phường → trình Giám đốc CA TP.HCM, loại người bị tố cáo', () => {
    const decision = evaluateAuthorityRoute({
      intakeChoice: 'A',
      petitionType: 'Tố cáo',
      title: 'Tố cáo Phó Trưởng Công an phường Tân Định vi phạm công vụ',
      content: 'Phản ánh dấu hiệu lạm quyền trong giải quyết hồ sơ hành chính.',
      relatedParty: 'Phó Trưởng Công an phường Tân Định',
    });
    assert.match(decision.resolvingAuthority, /Giám đốc Công an (cấp tỉnh|Thành phố|TP)/i);
    assert.equal(decision.excludeWardChiefAndDeputy, true);
    assert.match(decision.legalBasis, /224\/2025|22\/2019/i);
  });

  // Scenario 05
  await t.test('Tình huống 05: Cùng 1 cuộc thanh tra → 3 tư cách xử lý và 3 mốc hạn khác nhau', () => {
    const schedule = evaluateAuthorityRoute({
      intakeChoice: 'B',
      inspectionSubKind: 'TEAM_METHOD',
      title: 'Phản ánh lịch làm việc Đoàn thanh tra',
      content: 'Đoàn đổi lịch làm việc chưa báo trước.',
      receivedAtIso: '2026-12-23T02:00:00.000Z',
    });
    const conduct = evaluateAuthorityRoute({
      intakeChoice: 'B',
      inspectionSubKind: 'PROHIBITED_ACT',
      title: 'Phản ánh hành vi vi phạm của thành viên Đoàn thanh tra',
      content: 'Thành viên đoàn có lời nói không chuẩn mực khi làm việc.',
      receivedAtIso: '2026-12-23T02:00:00.000Z',
    });
    const conclusion = evaluateAuthorityRoute({
      intakeChoice: 'B',
      inspectionSubKind: 'CONCLUSION_CONTENT',
      title: 'Kiến nghị nội dung kết luận thanh tra',
      content: 'Đề nghị xem xét lại mục 2 của kết luận thanh tra.',
      receivedAtIso: '2026-12-23T02:00:00.000Z',
    });
    assert.match(schedule.resolvingAuthority, /Trưởng đoàn/i);
    assert.equal(schedule.deadlineRuleCode, 'TT_DOAN_PP_5LV');
    assert.match(conduct.resolvingAuthority, /người ra quyết định thanh tra/i);
    assert.equal(conduct.deadlineRuleCode, 'TT_VI_PHAM_15N');
    assert.match(conclusion.resolvingAuthority, /Thủ trưởng cơ quan thanh tra/i);
    assert.equal(conclusion.deadlineRuleCode, 'TT_KL_GQ_30N');
    assert.notEqual(schedule.dueAtIso, conduct.dueAtIso);
    assert.notEqual(conduct.dueAtIso, conclusion.dueAtIso);
  });

  // Scenario 06
  await t.test('Tình huống 06: Tin trộm cắp KHÔNG tài khoản, KHÔNG chứng cứ, SAI địa bàn → vẫn ghi sổ riêng & hỗ trợ chuyển ngay', async () => {
    const anon = await apiJson(baseUrl, '/api/crime-sources', {
      method: 'POST',
      body: {
        sourceKind: 'TIN_BAO',
        intakeChannel: 'WEB',
        summary: 'Phát hiện đối tượng nghi trộm cắp xe máy ngoài địa bàn phường.',
        areaStatus: 'NGOAI_DIA_BAN',
        isUrgent: true,
      },
    });
    assert.equal(anon.status, 201);
    assert(String(anon.data.crimeSource.registerCode).startsWith('NTTP-'));

    const id = anon.data.crimeSource.id as string;
    const proto = await apiJson(baseUrl, `/api/crime-sources/${id}/protocol`, {
      method: 'POST',
      token: receiverToken,
      body: { incomingRegisterNo: 'BB-01-TEST' },
    });
    assert.equal(proto.status, 200);

    const tr = await apiJson(baseUrl, `/api/crime-sources/${id}/transfer`, {
      method: 'POST',
      token: receiverToken,
      body: { targetCqdtName: 'Cơ quan CSĐT Công an TP.HCM', confirmReceipt: true },
    });
    assert.equal(tr.status, 200);
    assert.equal(tr.data.transferred, true);
    assert.equal(tr.data.crimeSource.status, 'DA_BAN_GIAO_CQDT');
  });

  // Scenario 07
  await t.test('Tình huống 07: Công dân viết "Kiến nghị khởi tố" vs CQNN gửi nhầm văn bản kiến nghị khởi tố', () => {
    const citizenDoc = evaluateAuthorityRoute({
      intakeChoice: 'C',
      senderType: 'CA_NHAN',
      title: 'Kiến nghị khởi tố vụ việc lừa đảo',
      content: 'Tôi đề nghị khởi tố người đã chiếm đoạt tài sản.',
    });
    assert.equal(citizenDoc.workflowBranch, 'CRIME_SOURCE');
    assert.equal(citizenDoc.requiresImmediateTransfer, true);

    const stateDoc = evaluateAuthorityRoute({
      intakeChoice: 'PROSECUTION_RECOMMENDATION',
      senderType: 'CO_QUAN_NHA_NUOC',
      title: 'Văn bản kiến nghị khởi tố kèm hồ sơ',
      content: 'Cơ quan nhà nước gửi văn bản kiến nghị khởi tố theo khoản 3 Điều 144 BLTTHS.',
    });
    assert.equal(stateDoc.workflowBranch, 'PROSECUTION_RECOMMENDATION');
    assert.equal(stateDoc.requiresImmediateTransfer, true);
    assert.match(stateDoc.legalBasis, /144/);
  });

  // Scenario 08
  await t.test('Tình huống 08: Đơn vừa phản ánh thái độ vừa tố giác nhận tiền → tách việc & trích sao chuyển ngay CQĐT', () => {
    const res = evaluateAuthorityRoute({
      intakeChoice: 'A',
      title: 'Phản ánh thái độ và tố giác nhận tiền',
      content: 'Cán bộ có thái độ không đúng mực và nhận tiền của người dân, tôi gửi kèm ghi âm chứng cứ.',
      hasConcreteEvidence: true,
      hasMultipleContents: true,
      hasCrimeIndicia: true,
    });
    assert.equal(res.requiresImmediateTransfer, true);
    assert.equal(res.createSplitPetitionTasks, true);
    assert.equal(res.isImmediateAlert, true);

    // Block TT 176 templates for pure crime source branch
    assert.throws(() =>
      generateTT176DraftTemplate({
        templateCode: 'MAU_01',
        caseCode: 'NT-01',
        unitName: 'CA phường Tân Định',
        subjectSummary: 'Nguồn tin tội phạm',
        senderDisplay: 'Ẩn danh',
        receivedDateVn: '2026-12-23',
        targetAgency: 'CQĐT',
        resolvingAuthority: 'CQĐT',
        legalBasis: 'BLTTHS',
        deadlineSummary: 'Ngay',
        proposedActionText: 'Chuyển ngay',
        workflowBranch: 'CRIME_SOURCE',
      })
    );
  });

  // Scenario 09
  await t.test('Tình huống 09: Phát hiện dấu hiệu tội phạm trong cuộc thanh tra → tạo 02 nhiệm vụ riêng (CQĐT + VKS)', async () => {
    const insp = await apiJson(baseUrl, '/api/inspections', {
      method: 'POST',
      token: chiefToken,
      body: {
        decisionNo: 'QĐ-TT-2026-09',
        agencyCode: 'TT_TINH_HCM',
        leadName: 'Trưởng đoàn mô phỏng',
        subjectName: 'Đơn vị X (mô phỏng)',
      },
    });
    assert.equal(insp.status, 201);
    const inspId = insp.data.inspection.id as string;

    const ref = await apiJson(baseUrl, `/api/inspections/${inspId}/report-crime`, {
      method: 'POST',
      token: chiefToken,
      body: {
        summary: 'Phát hiện dấu hiệu tham ô tài sản trong cuộc thanh tra.',
        targetCqdtName: 'Cơ quan CSĐT Công an TP.HCM',
        targetVksName: 'VKSND TP.HCM',
      },
    });
    assert.equal(ref.status, 201);
    assert.equal(ref.data.tasks.length, 2);
    const kinds = new Set((ref.data.tasks as Array<{ taskKind: string }>).map((x) => x.taskKind));
    assert(kinds.has('EXTRACT_CRIME_TO_CQDT'));
    assert(kinds.has('NOTIFY_VKS_ART29'));
  });

  // Scenario 10
  await t.test('Tình huống 10: Kiểm soát ủy quyền tố tụng (Điều 37 k1a BLTTHS & Điều 6 TTLT 04/2025)', () => {
    const nowIso = '2026-12-23T03:00:00.000Z';
    const baseDelegation = {
      id: 'd1',
      userId: wardDeputy.id,
      investigatorGrade: 'DIEU_TRA_VIEN_TRUNG_CAP' as const,
      positionAtWard: 'PHO_TRUONG_CA_XA' as const,
      chiefUnavailableBasis: null,
      scopeType: 'UY_QUYEN_TUNG_HOAT_DONG' as const,
      allowedCrimeSeverity: 'IT_NGHIEM_TRONG,NGHIEM_TRONG',
      areaScope: 'Phường Tân Định',
      multiCommuneAssignmentNo: null,
      delegationDocNo: 'UQ-01',
      issuedByTitle: 'Thủ trưởng Cơ quan CSĐT Công an TP.HCM',
      issuedByName: 'Thủ trưởng mô phỏng',
      vksNotifiedAt: '2026-12-23T01:00:00.000Z',
      vksNoticeDocNo: 'TB-VKS-01',
      effectiveFrom: '2026-12-01T00:00:00.000Z',
      effectiveTo: '2027-01-31T23:59:59.000Z',
      signingFormatNote: 'Gắn với Cơ quan CSĐT Công an cấp tỉnh',
      isActive: true,
      createdBy: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    // Deputy with chief NOT absent & only single-activity delegation => MUST BE BLOCKED from full resolution
    const blocked = evaluateProceduralDelegation({
      delegation: baseDelegation,
      requestedAction: 'FULL_RESOLUTION',
      crimeSeverity: 'IT_NGHIEM_TRONG',
      nowIso,
    });
    assert.equal(blocked.allowed, false);

    // Valid full assignment with chief absent basis & matching severity => ALLOWED
    const allowed = evaluateProceduralDelegation({
      delegation: {
        ...baseDelegation,
        chiefUnavailableBasis: 'Trưởng CA phường vắng mặt có quyết định bàn giao',
        scopeType: 'PHAN_CONG_THU_LY_GIAI_QUYET',
      },
      requestedAction: 'FULL_RESOLUTION',
      crimeSeverity: 'NGHIEM_TRONG',
      nowIso,
    });
    assert.equal(allowed.allowed, true);
  });

  // Scenario 11
  await t.test('Tình huống 11: Tổ trưởng & Quản trị kỹ thuật bị từ chối ký/đọc nội dung hồ sơ (HTTP 403)', async () => {
    // Admin CANNOT access cases or crime sources
    const adminCases = await apiJson(baseUrl, '/api/cases', { token: adminToken });
    assert.equal(adminCases.status, 403);
    const adminCs = await apiJson(baseUrl, '/api/crime-sources', { token: adminToken });
    assert.equal(adminCs.status, 403);
    const adminTrays = await apiJson(baseUrl, '/api/governance/trays', { token: adminToken });
    assert.equal(adminTrays.status, 403);

    // Create a case & sheet, then verify Tổ trưởng CANNOT sign
    const sub = await apiJson(baseUrl, '/api/cases', {
      method: 'POST',
      token: citAToken,
      body: {
        categoryId: 'cat-pa-hanhchinh',
        title: 'Hồ sơ kiểm tra phân quyền ký',
        content: 'Nội dung kiểm tra chặn Tổ trưởng ký thay lãnh đạo có thẩm quyền.',
        requestText: 'Kiểm tra quyền ký.',
        occurredAtText: '22/12/2026',
        locationText: 'Phường Tân Định',
        relatedParty: 'Nội bộ',
        senderName: 'Công dân Nguyễn A',
        senderPhone: '0901000001',
        senderEmail: 'cda@example.test',
        senderAddress: 'TP.HCM',
        isAnonymousProtected: false,
        submitImmediately: true,
      },
    });
    const caseId = sub.data.caseRecord.id as string;
    const sheetRes = await apiJson(baseUrl, `/api/governance/cases/${caseId}/sheets`, {
      method: 'POST',
      token: receiverToken,
      body: {
        summary: 'Trình ký thử nghiệm',
        legalBasis: 'Thông tư 176/2026/TT-BCA',
        proposedAction: 'THU_LY',
        targetApproverTitle: 'Trưởng CA phường',
      },
    });
    assert.equal(sheetRes.status, 201);
    const sheetId = sheetRes.data.sheet.id as string;

    const illegalSign = await apiJson(baseUrl, `/api/governance/sheets/${sheetId}/act`, {
      method: 'POST',
      token: teamLeadToken,
      body: { action: 'KY_THU_NGHIEM', note: 'Thử ký vượt quyền', expectedVersion: 1 },
    });
    assert.equal(illegalSign.status, 403);
  });

  // Scenario 12
  await t.test('Tình huống 12: Hỏng kết nối (503), khóa duyệt trùng (409), qua ngày nghỉ, không reset hạn & cảnh báo 01/03/2027', async () => {
    // Failed transfer returns 503 and marks TRANSFER_FAILED
    const cs = await apiJson(baseUrl, '/api/crime-sources', {
      method: 'POST',
      body: { sourceKind: 'TIN_BAO', summary: 'Tin báo kiểm thử lỗi mạng' },
    });
    const failTr = await apiJson(baseUrl, `/api/crime-sources/${cs.data.crimeSource.id}/transfer`, {
      method: 'POST',
      token: receiverToken,
      body: { targetCqdtName: 'CQĐT', simulateFailure: true },
    });
    assert.equal(failTr.status, 503);
    assert.equal(failTr.data.transferred, false);

    // Double approval optimistic concurrency -> 409
    const sub = await apiJson(baseUrl, '/api/cases', {
      method: 'POST',
      token: citAToken,
      body: {
        categoryId: 'cat-pa-hanhchinh',
        title: 'Hồ sơ kiểm tra khóa lạc quan 409',
        content: 'Kiểm tra hai lãnh đạo cùng duyệt một phiên bản phiếu trình.',
        requestText: 'Kiểm tra khóa phiên bản.',
        occurredAtText: '22/12/2026',
        locationText: 'TP.HCM',
        relatedParty: 'Nội bộ',
        senderName: 'Công dân Nguyễn A',
        senderPhone: '0901000001',
        senderEmail: 'cda@example.test',
        senderAddress: 'TP.HCM',
        isAnonymousProtected: false,
        submitImmediately: true,
      },
    });
    const sh = await apiJson(baseUrl, `/api/governance/cases/${sub.data.caseRecord.id}/sheets`, {
      method: 'POST',
      token: receiverToken,
      body: { summary: 'Phiếu kiểm thử concurrency', legalBasis: 'TT 176' },
    });
    const sid = sh.data.sheet.id as string;
    const firstAct = await apiJson(baseUrl, `/api/governance/sheets/${sid}/act`, {
      method: 'POST',
      token: chiefToken,
      body: { action: 'DONG_Y', note: 'Đồng ý lần 1', expectedVersion: 1 },
    });
    assert.equal(firstAct.status, 200);
    const secondAct = await apiJson(baseUrl, `/api/governance/sheets/${sid}/act`, {
      method: 'POST',
      token: deputyToken,
      body: { action: 'DONG_Y', note: 'Bấm trùng', expectedVersion: 1 },
    });
    assert.equal(secondAct.status, 409);

    // Holiday calendar + preserve clock + 01/03/2027 flag
    const knRule = getRuleByCode('KN_THU_LY_7LV');
    assert(knRule);
    const resHoliday = computeDeadlineFromRule(
      knRule,
      '2026-12-30T02:00:00.000Z',
      DEFAULT_HOLIDAYS_VN.map((h) => h.holidayDate)
    );
    assert(resHoliday.dueAtIso && resHoliday.dueAtIso >= '2027-01-11');

    const kept = preserveStatutoryClock('2027-01-05T10:00:00.000Z', '2027-02-20T10:00:00.000Z');
    assert.equal(kept, '2027-01-05T10:00:00.000Z');

    const flag = checkTransition2027Flag('2027-02-20T00:00:00.000Z', '2027-03-10T00:00:00.000Z', false);
    assert.equal(flag.needsReview, true);
  });

  // Scenario 13
  await t.test('Tình huống 13: Dữ liệu cũ "Thanh tra phường" đưa vào khay rà soát & kiểm tra ngưỡng 199 vs 200', async () => {
    const leg = await apiJson(baseUrl, '/api/governance/legacy-cases', {
      method: 'POST',
      token: chiefToken,
      body: { legacyUnitName: 'Thanh tra phường' },
    });
    assert.equal(leg.status, 201);

    const trays = await apiJson(baseUrl, '/api/governance/trays?tray=ra_soat_cu', {
      token: chiefToken,
    });
    assert.equal(trays.status, 200);
    assert(trays.data.items.length >= 1);

    assert.equal(evaluateUnitInspectionStaffing(199, true).mode, 'KIEM_NHIEM');
    assert.equal(evaluateUnitInspectionStaffing(200, true).mode, 'CHUYEN_TRACH');
    assert.equal(evaluateUnitInspectionStaffing(null, false).mode, 'CHUA_XAC_NHAN');
  });

  // Scenario 14
  await t.test('Tình huống 14: Lưu nháp bước 3, chống gửi trùng Idempotency-Key & giữ nguyên hồ sơ', async () => {
    const draft = await apiJson(baseUrl, '/api/cases', {
      method: 'POST',
      token: citAToken,
      body: {
        categoryId: 'cat-pa-hanhchinh',
        title: 'Bản nháp bước 3 kiểm thử',
        content: 'Nội dung nháp đang soạn ở bước 3 cần bảo toàn sau tải lại.',
        requestText: 'Chờ bổ sung thêm tệp.',
        occurredAtText: '22/12/2026',
        locationText: 'TP.HCM',
        relatedParty: 'Nội bộ',
        senderName: 'Công dân Nguyễn A',
        senderPhone: '0901000001',
        senderEmail: 'cda@example.test',
        senderAddress: 'TP.HCM',
        isAnonymousProtected: false,
        submitImmediately: false,
      },
    });
    assert.equal(draft.status, 200);
    assert.equal(draft.data.caseRecord.status, 'NHAP');

    const key = 'idem-test-14-unique-key';
    const send1 = await apiJson(baseUrl, '/api/cases', {
      method: 'POST',
      token: citAToken,
      headers: { 'Idempotency-Key': key },
      body: {
        draftId: draft.data.caseRecord.id,
        categoryId: 'cat-pa-hanhchinh',
        title: 'Bản nháp bước 3 kiểm thử',
        content: 'Nội dung nháp đang soạn ở bước 3 cần bảo toàn sau tải lại.',
        requestText: 'Chờ bổ sung thêm tệp.',
        occurredAtText: '22/12/2026',
        locationText: 'TP.HCM',
        relatedParty: 'Nội bộ',
        senderName: 'Công dân Nguyễn A',
        senderPhone: '0901000001',
        senderEmail: 'cda@example.test',
        senderAddress: 'TP.HCM',
        isAnonymousProtected: false,
        submitImmediately: true,
      },
    });
    const send2 = await apiJson(baseUrl, '/api/cases', {
      method: 'POST',
      token: citAToken,
      headers: { 'Idempotency-Key': key },
      body: {
        draftId: draft.data.caseRecord.id,
        categoryId: 'cat-pa-hanhchinh',
        title: 'Bản nháp bước 3 kiểm thử',
        content: 'Nội dung nháp đang soạn ở bước 3 cần bảo toàn sau tải lại.',
        requestText: 'Chờ bổ sung thêm tệp.',
        occurredAtText: '22/12/2026',
        locationText: 'TP.HCM',
        relatedParty: 'Nội bộ',
        senderName: 'Công dân Nguyễn A',
        senderPhone: '0901000001',
        senderEmail: 'cda@example.test',
        senderAddress: 'TP.HCM',
        isAnonymousProtected: false,
        submitImmediately: true,
      },
    });
    assert.equal(send1.data.caseRecord.caseCode, send2.data.caseRecord.caseCode);
  });

});
