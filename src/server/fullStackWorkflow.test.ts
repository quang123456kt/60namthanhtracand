import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';

// Deterministic STAGING test environment (never hardcoded into app runtime defaults)
process.env.APP_ENV = 'STAGING';
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef0123456789abcdef';
process.env.FILE_ENCRYPTION_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
delete process.env.INITIAL_ADMIN_PASSWORD;
process.env.ADMIN_BOOTSTRAP_PASSCODE = crypto.randomUUID();

import { createOperationalServer } from '../../server';

async function apiJson<T = Record<string, unknown>>(
  baseUrl: string,
  urlPath: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<{ status: number; data: T; headers: Headers }> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'ThanhTraSo-Client',
    ...(options.headers || {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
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
  return { status: res.status, data: data as T, headers: res.headers };
}

test('Full-stack operational workflow: TEST 01 through TEST 16', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thanhtraso-e2e-'));
  const dbPath = path.join(tmpDir, 'operational.db');
  const vaultDir = path.join(tmpDir, 'vault');

  let server = await createOperationalServer({ dbPath, vaultDir, serveFrontend: false });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const getBaseUrl = () => {
    const addr = server.httpServer.address() as AddressInfo;
    return `http://127.0.0.1:${addr.port}`;
  };

  t.after(async () => {
    await server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const adminPass = 'AdminPass2027!';
  const teamPass = 'StaffTeam2027!';
  const citizenPass = 'Citizen2027!';

  let adminToken = '';
  let receptionToken = '';
  let officerAToken = '';
  let officerBToken = '';
  let leaderToken = '';
  let citizenAToken = '';
  let citizenBToken = '';

  let caseIdA = '';
  let caseCodeA = '';
  let cleanAttachmentId = '';
  let approvalIdV1 = '';
  let approvalIdV2 = '';
  let officerRespAttachmentId = '';
  let officerAId = '';
  let officerBId = '';

  // TEST 01: First-run bootstrap admin + lock after first init + password-only staff login
  await t.test('TEST 01: First-run admin bootstrap, post-bootstrap lock & password-only login', async () => {
    const status0 = await apiJson<{ initialized: boolean }>(getBaseUrl(), '/api/auth/bootstrap-status');
    assert.equal(status0.status, 200);
    assert.equal(status0.data.initialized, false);

    const bootRes = await apiJson<{
      user: { roleCode: string; username: string; mfaEnabled: boolean };
      sessionToken: string;
    }>(getBaseUrl(), '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        bootstrapPasscode: process.env.ADMIN_BOOTSTRAP_PASSCODE,
        username: 'quantri_cand',
        fullName: 'Quản trị viên Khởi tạo',
        email: 'admin@cand.local',
        password: adminPass,
      },
    });
    assert.equal(bootRes.status, 201);
    assert.equal(bootRes.data.user.roleCode, 'QUAN_TRI_VIEN');
    assert.equal(bootRes.data.user.mfaEnabled, false);
    adminToken = bootRes.data.sessionToken;
    assert.ok(adminToken.length > 20);
    assert.equal('mfaSetup' in (bootRes.data as Record<string, unknown>), false);

    // 2nd bootstrap must lock with 409
    const secondBoot = await apiJson(getBaseUrl(), '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        username: 'attacker_admin',
        fullName: 'Bad Admin',
        password: adminPass,
      },
    });
    assert.equal(secondBoot.status, 409);

    // Wrong password still rejected with 401
    const wrongPw = await apiJson(getBaseUrl(), '/api/auth/staff-login', {
      method: 'POST',
      body: { username: 'quantri_cand', password: 'WrongPassword123!' },
    });
    assert.equal(wrongPw.status, 401);

    // Password-only staff login succeeds without TOTP code
    const validLogin = await apiJson<{ sessionToken: string }>(getBaseUrl(), '/api/auth/staff-login', {
      method: 'POST',
      body: {
        username: 'quantri_cand',
        password: adminPass,
      },
    });
    assert.equal(validLogin.status, 200);
    adminToken = validLogin.data.sessionToken;
  });

  // Provision operational team (STAGING admin helper + second officer B for IDOR test)
  await t.test('Provision operational team accounts via Admin', async () => {
    const prov = await apiJson<{
      provisioned: Array<{ user: { id: string; username: string; roleCode: string } }>;
    }>(getBaseUrl(), '/api/admin/provision-staging-team', {
      method: 'POST',
      token: adminToken,
      body: { teamPassword: teamPass },
    });
    assert.equal(prov.status, 201);
    assert.equal(prov.data.provisioned.length, 3);

    // Create 2nd officer (cb_xuly_2) to test officer assignment isolation
    const officerBRes = await apiJson<{
      user: { id: string; mfaEnabled: boolean };
    }>(getBaseUrl(), '/api/admin/users', {
      method: 'POST',
      token: adminToken,
      body: {
        username: 'cb_xuly_2',
        fullName: 'Cán bộ Xử lý 02',
        password: teamPass,
        roleCode: 'CAN_BO_XU_LY',
        departmentId: 'dept-hanh-chinh',
        badgeNumber: 'XL-2027-02',
      },
    });
    assert.equal(officerBRes.status, 201);
    assert.equal(officerBRes.data.user.mfaEnabled, false);
    officerBId = officerBRes.data.user.id;

    // Login each operational role with password alone (no TOTP required)
    for (const [uname, setter] of [
      ['cb_tiepnhan', (tok: string) => { receptionToken = tok; }],
      ['cb_xuly', (tok: string, id: string) => { officerAToken = tok; officerAId = id; }],
      ['lanhdao_tt', (tok: string) => { leaderToken = tok; }],
      ['cb_xuly_2', (tok: string) => { officerBToken = tok; }],
    ] as Array<[string, (tok: string, id: string) => void]>) {
      const loginRes = await apiJson<{ sessionToken: string; user: { id: string } }>(
        getBaseUrl(),
        '/api/auth/staff-login',
        {
          method: 'POST',
          body: { username: uname, password: teamPass },
        }
      );
      assert.equal(loginRes.status, 200, `Expected 200 for ${uname}`);
      setter(loginRes.data.sessionToken, loginRes.data.user.id);
    }
    assert.ok(officerAId && officerBId);
  });

  // TEST 02: Citizen register (CONG_DAN only), OTP verify & login
  await t.test('TEST 02: Citizen registration blocks role escalation, verifies STAGING OTP', async () => {
    const escalated = await apiJson(getBaseUrl(), '/api/auth/register', {
      method: 'POST',
      body: {
        username: 'bad_citizen',
        fullName: 'Role Escalator',
        email: 'esc@example.com',
        password: citizenPass,
        roleCode: 'LANH_DAO',
      },
    });
    assert.equal(escalated.status, 403);

    const regA = await apiJson<{ user: { roleCode: string }; sessionToken: string }>(
      getBaseUrl(),
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          username: 'congdan_a',
          fullName: 'Nguyễn Minh An',
          email: 'minhan@example.com',
          phone: '0911223344',
          password: citizenPass,
          contactAddress: 'Phường Cửa Nam, Hoàn Kiếm, Hà Nội',
        },
      }
    );
    assert.equal(regA.status, 201);
    assert.equal(regA.data.user.roleCode, 'CONG_DAN');
    citizenAToken = regA.data.sessionToken;

    const regB = await apiJson<{ sessionToken: string }>(getBaseUrl(), '/api/auth/register', {
      method: 'POST',
      body: {
        username: 'congdan_b',
        fullName: 'Trần Thu Bình',
        email: 'thubinh@example.com',
        password: citizenPass,
      },
    });
    assert.equal(regB.status, 201);
    citizenBToken = regB.data.sessionToken;

    const otpReq = await apiJson<{ stagingOtpPreview: string }>(getBaseUrl(), '/api/auth/otp/request', {
      method: 'POST',
      token: citizenAToken,
    });
    assert.equal(otpReq.status, 200);
    assert.match(otpReq.data.stagingOtpPreview, /^\d{6}$/);

    const otpVer = await apiJson<{ verified: boolean }>(getBaseUrl(), '/api/auth/otp/verify', {
      method: 'POST',
      token: citizenAToken,
      body: { code: otpReq.data.stagingOtpPreview },
    });
    assert.equal(otpVer.status, 200);
    assert.equal(otpVer.data.verified, true);
  });

  // TEST 04 & TEST 05: Legal gating + Draft + Idempotent Submit
  await t.test('TEST 04 & TEST 05: Legal gating blocks disabled Khiếu nại/Tố cáo; Draft & Idempotency', async () => {
    const sysRes = await apiJson<{
      categories: Array<{ id: string; petitionType: string; onlineEnabled: boolean }>;
    }>(getBaseUrl(), '/api/system/status');
    const khieuNaiCat = sysRes.data.categories.find((c) => c.petitionType === 'Khiếu nại');
    const phanAnhCat = sysRes.data.categories.find((c) => c.onlineEnabled && c.petitionType === 'Phản ánh');
    assert.ok(khieuNaiCat);
    assert.equal(khieuNaiCat.onlineEnabled, false);
    assert.ok(phanAnhCat);

    // BlockedKhiếu nại returns 403 while disabled
    const blockedKn = await apiJson(getBaseUrl(), '/api/cases', {
      method: 'POST',
      token: citizenAToken,
      body: {
        categoryId: khieuNaiCat.id,
        title: 'Thử gửi khiếu nại khi chưa bật',
        content: 'Nội dung thử gửi khiếu nại khi chưa kích hoạt.',
        requestText: 'Đề nghị xem xét',
        locationText: 'Hà Nội',
        submitImmediately: true,
      },
    });
    assert.equal(blockedKn.status, 403);

    // Admin enables Khiếu nại then verifies it works (and keeps default clean)
    const adminEnable = await apiJson<{ category: { onlineEnabled: boolean } }>(
      getBaseUrl(),
      `/api/admin/categories/${khieuNaiCat.id}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { onlineEnabled: true },
      }
    );
    assert.equal(adminEnable.status, 200);
    assert.equal(adminEnable.data.category.onlineEnabled, true);

    // Restore Khiếu nại disabled after checking toggle
    await apiJson(getBaseUrl(), `/api/admin/categories/${khieuNaiCat.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { onlineEnabled: false },
    });

    // Save draft first (Bearer-only without cookie simulates third-party cookie-blocked iframe)
    const draftRes = await apiJson<{ caseRecord: { id: string; status: string } }>(getBaseUrl(), '/api/cases', {
      method: 'POST',
      token: citizenAToken,
      body: {
        categoryId: phanAnhCat.id,
        title: 'Phản ánh thái độ tiếp công dân chưa chuẩn mực',
        content: 'Nội dung tạm lưu bản nháp để kiểm tra chuyển tiếp.',
        requestText: 'Chấn chỉnh tác phong tiếp dân',
        locationText: 'Quận Hai Bà Trưng, Hà Nội',
        submitImmediately: false,
      },
    });
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.data.caseRecord.status, 'NHAP');

    // Verify /api/auth/me recognizes Bearer session without cookies (iframe safety)
    const meBearer = await apiJson<{ authenticated: boolean; user: { username: string } | null }>(
      getBaseUrl(),
      '/api/auth/me',
      { token: citizenAToken }
    );
    assert.equal(meBearer.status, 200);
    assert.equal(meBearer.data.authenticated, true);
    assert.equal(meBearer.data.user?.username, 'congdan_a');

    // Citizen B CANNOT hijack Citizen A's draftId -> 403
    const hijackDraft = await apiJson(getBaseUrl(), '/api/cases', {
      method: 'POST',
      token: citizenBToken,
      body: {
        draftId: draftRes.data.caseRecord.id,
        categoryId: phanAnhCat.id,
        title: 'Cố gắng chiếm quyền bản nháp',
        content: 'Nội dung cố gắng chiếm quyền bản nháp người khác.',
        requestText: 'Test IDOR',
        locationText: 'Hà Nội',
        submitImmediately: false,
      },
    });
    assert.equal(hijackDraft.status, 403);

    // Submit with Idempotency-Key twice -> must create only ONE submitted record
    const idemKey = 'submit-case-a-idempotency-123';
    const payload = {
      draftId: draftRes.data.caseRecord.id,
      categoryId: phanAnhCat.id,
      title: 'Phản ánh thái độ tiếp công dân tại bộ phận một cửa',
      content: 'Ngày 15/05/2026 tôi đến nộp hồ sơ nhưng chưa được hướng dẫn rõ quy trình và giấy hẹn.',
      requestText: 'Đề nghị kiểm tra, chấn chỉnh lề lối tiếp dân và phản hồi kết quả.',
      locationText: 'Bộ phận Tiếp dân quận Hai Bà Trưng, Hà Nội',
      occurredAtText: '15/05/2026',
      submitImmediately: true,
    };

    const submit1 = await apiJson<{ caseRecord: { id: string; caseCode: string; status: string } }>(
      getBaseUrl(),
      '/api/cases',
      {
        method: 'POST',
        token: citizenAToken,
        headers: { 'Idempotency-Key': idemKey },
        body: payload,
      }
    );
    assert.equal(submit1.status, 201);
    assert.equal(submit1.data.caseRecord.status, 'DA_GUI');
    caseIdA = submit1.data.caseRecord.id;
    caseCodeA = submit1.data.caseRecord.caseCode;
    assert.match(caseCodeA, /^(PA|KN|TC|KS)-\d{4}-[A-Z0-9]{6,}$/);

    const submit2 = await apiJson<{ caseRecord: { id: string; caseCode: string } }>(getBaseUrl(), '/api/cases', {
      method: 'POST',
      token: citizenAToken,
      headers: { 'Idempotency-Key': idemKey },
      body: payload,
    });
    assert.equal(submit2.status, 200);
    assert.equal(submit2.data.caseRecord.id, caseIdA);
    assert.equal(submit2.data.caseRecord.caseCode, caseCodeA);
  });

  // TEST 06: Encrypted Attachment Vault + AES-256-GCM verification + Malware/Magic-byte quarantine
  await t.test('TEST 06: Encrypted Vault upload, disk ciphertext verification & EICAR quarantine', async () => {
    const validPdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF', 'utf8');
    const formClean = new FormData();
    formClean.append('file', new Blob([validPdfBytes], { type: 'application/pdf' }), 'bang-chung.pdf');

    const upClean = await apiJson<{ attachment: { id: string; scanStatus: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/attachments`,
      { method: 'POST', token: citizenAToken, body: formClean }
    );
    assert.equal(upClean.status, 201);
    assert.equal(upClean.data.attachment.scanStatus, 'CLEAN');
    cleanAttachmentId = upClean.data.attachment.id;

    // Verify encrypted file on disk does NOT contain plaintext "%PDF-1.4"
    const storedFiles = fs.readdirSync(path.join(vaultDir, caseIdA));
    assert.equal(storedFiles.length, 1);
    const rawDiskBuf = fs.readFileSync(path.join(vaultDir, caseIdA, storedFiles[0]));
    assert.equal(rawDiskBuf.includes(Buffer.from('%PDF-1.4')), false);

    // Owner can download and decrypt matching original bytes
    const dlOwner = await fetch(`${getBaseUrl()}/api/cases/${caseIdA}/attachments/${cleanAttachmentId}/download`, {
      headers: { Authorization: `Bearer ${citizenAToken}` },
    });
    assert.equal(dlOwner.status, 200);
    const downloadedBuf = Buffer.from(await dlOwner.arrayBuffer());
    assert.equal(downloadedBuf.equals(validPdfBytes), true);

    // Spoofed/EICAR payload -> 422 QUARANTINED + 403 download blocked
    const badForm = new FormData();
    badForm.append(
      'file',
      new Blob([Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*', 'utf8')], {
        type: 'application/pdf',
      }),
      'spoofed.pdf'
    );
    const upBad = await apiJson<{ attachment: { id: string; scanStatus: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/attachments`,
      { method: 'POST', token: citizenAToken, body: badForm }
    );
    assert.equal(upBad.status, 422);
    assert.equal(upBad.data.attachment.scanStatus, 'QUARANTINED');

    const dlQuarantined = await fetch(
      `${getBaseUrl()}/api/cases/${caseIdA}/attachments/${upBad.data.attachment.id}/download`,
      { headers: { Authorization: `Bearer ${citizenAToken}` } }
    );
    assert.equal(dlQuarantined.status, 403);
  });

  // TEST 03: RBAC & IDOR protection checks
  await t.test('TEST 03: RBAC & IDOR enforcement across Citizen B, Admin, and Staff portal boundary', async () => {
    // Citizen B cannot view Citizen A's case or download attachment
    const bView = await apiJson(getBaseUrl(), `/api/cases/${caseIdA}`, { token: citizenBToken });
    assert.equal(bView.status, 403);

    const bDl = await fetch(`${getBaseUrl()}/api/cases/${caseIdA}/attachments/${cleanAttachmentId}/download`, {
      headers: { Authorization: `Bearer ${citizenBToken}` },
    });
    assert.equal(bDl.status, 403);

    // Admin CANNOT read business cases or download citizen files
    const adminList = await apiJson(getBaseUrl(), '/api/cases', { token: adminToken });
    assert.equal(adminList.status, 403);

    const adminDetail = await apiJson(getBaseUrl(), `/api/cases/${caseIdA}`, { token: adminToken });
    assert.equal(adminDetail.status, 403);

    // Staff cannot login via citizen route
    const staffOnCitizen = await apiJson(getBaseUrl(), '/api/auth/login', {
      method: 'POST',
      body: { username: 'cb_tiepnhan', password: teamPass },
    });
    assert.equal(staffOnCitizen.status, 403);
  });

  // TEST 07: Reception triage -> Request supplement -> Citizen 2-way reply & auto re-queue
  await t.test('TEST 07: Reception supplement request & citizen reply re-queues case', async () => {
    const reqSupp = await apiJson<{ caseRecord: { status: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/receive`,
      {
        method: 'POST',
        token: receptionToken,
        body: { action: 'REQUEST_SUPPLEMENT', note: 'Đề nghị cung cấp thêm giờ cụ thể sự việc.' },
      }
    );
    assert.equal(reqSupp.status, 200);
    assert.equal(reqSupp.data.caseRecord.status, 'CHO_BO_SUNG');

    // Citizen replies -> transitions back to DA_TIEP_NHAN (since not yet assigned)
    const reply = await apiJson(getBaseUrl(), `/api/cases/${caseIdA}/messages`, {
      method: 'POST',
      token: citizenAToken,
      body: { body: 'Sự việc diễn ra vào 09h15 sáng ngày 15/05/2026 tại quầy số 2.' },
    });
    assert.equal(reply.status, 201);

    const recConfirm = await apiJson<{ caseRecord: { status: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/receive`,
      {
        method: 'POST',
        token: receptionToken,
        body: { action: 'RECEIVE', note: 'Đã đủ thông tin, trình Lãnh đạo phân công.' },
      }
    );
    assert.equal(recConfirm.status, 200);
    assert.equal(recConfirm.data.caseRecord.status, 'DA_TIEP_NHAN');
  });

  // TEST 08: Leader assignment -> Unassigned Officer B blocked -> Assigned Officer A progress update
  await t.test('TEST 08: Leader assigns Officer A; Officer B remains blocked; Officer A logs progress', async () => {
    const assignRes = await apiJson<{ caseRecord: { status: string; assignedStaffId: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/assign`,
      {
        method: 'POST',
        token: leaderToken,
        body: {
          departmentId: 'dept-hanh-chinh',
          primaryStaffId: officerAId,
          directiveNote: 'Xác minh camera và sổ trực tiếp dân ngày 15/05/2026.',
        },
      }
    );
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.data.caseRecord.status, 'DANG_XU_LY');
    assert.equal(assignRes.data.caseRecord.assignedStaffId, officerAId);

    // Unassigned Officer B blocked 403
    const officerBView = await apiJson(getBaseUrl(), `/api/cases/${caseIdA}`, { token: officerBToken });
    assert.equal(officerBView.status, 403);

    // Leader reminder
    const remind = await apiJson(getBaseUrl(), `/api/cases/${caseIdA}/remind`, {
      method: 'POST',
      token: leaderToken,
      body: { note: 'Báo cáo trước 17h hôm nay.' },
    });
    assert.equal(remind.status, 200);

    // Officer A posts internal note (must stay hidden from Citizen) + public progress
    const internalRes = await apiJson(getBaseUrl(), `/api/cases/${caseIdA}/internal-notes`, {
      method: 'POST',
      token: officerAToken,
      body: { noteText: 'GHI CHÚ MẬT NỘI BỘ: Đã trích xuất dữ liệu camera quầy 2.' },
    });
    assert.equal(internalRes.status, 201);

    const progRes = await apiJson<{ caseRecord: { status: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/progress`,
      {
        method: 'POST',
        token: officerAToken,
        body: {
          toStatus: 'DANG_XU_LY',
          publicSummary: 'Đoàn kiểm tra đã làm việc với bộ phận trực tiếp dân để xác minh phản ánh.',
        },
      }
    );
    assert.equal(progRes.status, 200);
  });

  // TEST 09 & TEST 11: Draft response -> Leader REVISION_REQUESTED -> Officer v2 -> Leader APPROVED + WebSocket push
  await t.test('TEST 09 & TEST 11: Approval workflow (revision -> publish) + WebSocket push notification', async () => {
    // Officer uploads an internal draft PDF first (not public to citizen until published)
    const draftPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF', 'utf8');
    const draftForm = new FormData();
    draftForm.append('file', new Blob([draftPdf], { type: 'application/pdf' }), 'du-thao-ket-luan.pdf');
    const upDraft = await apiJson<{ attachment: { id: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/attachments`,
      { method: 'POST', token: officerAToken, body: draftForm }
    );
    assert.equal(upDraft.status, 201);
    officerRespAttachmentId = upDraft.data.attachment.id;

    // Submit v1 draft
    const respV1 = await apiJson<{
      approval: { id: string; status: string };
      caseRecord: { status: string };
    }>(getBaseUrl(), `/api/cases/${caseIdA}/responses`, {
      method: 'POST',
      token: officerAToken,
      body: {
        responseTitle: 'Thông báo kết quả kiểm tra (Dự thảo v1)',
        responseBody: 'Thanh tra Công an nhân dân đã làm việc với đơn vị liên quan về phản ánh của công dân.',
        legalBasisText: 'Luật Tiếp công dân 2013',
        attachmentId: officerRespAttachmentId,
        submitForApproval: true,
      },
    });
    assert.equal(respV1.status, 201);
    assert.equal(respV1.data.caseRecord.status, 'CHO_PHE_DUYET');
    approvalIdV1 = respV1.data.approval.id;

    // Citizen must NOT see unpublished officer response or draft attachment
    const citizenBeforePublish = await apiJson<{
      responses: Array<unknown>;
      internalNotes?: unknown;
      approvals?: unknown;
    }>(getBaseUrl(), `/api/cases/${caseIdA}`, { token: citizenAToken });
    assert.equal(citizenBeforePublish.data.responses.length, 0);
    assert.equal(citizenBeforePublish.data.internalNotes, undefined);
    assert.equal(citizenBeforePublish.data.approvals, undefined);

    const citizenDlUnpublished = await fetch(
      `${getBaseUrl()}/api/cases/${caseIdA}/attachments/${officerRespAttachmentId}/download`,
      { headers: { Authorization: `Bearer ${citizenAToken}` } }
    );
    assert.equal(citizenDlUnpublished.status, 403);

    // Leader requests revision
    const revReq = await apiJson<{ caseRecord: { status: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/approvals/${approvalIdV1}/review`,
      {
        method: 'POST',
        token: leaderToken,
        body: {
          decision: 'REVISION_REQUESTED',
          decisionNote: 'Bổ sung biện pháp khắc phục cụ thể tại bộ phận một cửa.',
        },
      }
    );
    assert.equal(revReq.status, 200);
    assert.equal(revReq.data.caseRecord.status, 'YEU_CAU_CHINH_SUA');

    // Connect Citizen A via real WebSocket BEFORE Leader publishes result
    const wsUrl = getBaseUrl().replace('http://', 'ws://') + `/ws?token=${encodeURIComponent(citizenAToken)}`;
    const wsMessages: Array<{ type: string; payload?: Record<string, unknown> }> = [];
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    ws.on('message', (raw) => {
      wsMessages.push(JSON.parse(raw.toString()));
    });

    // Officer submits v2
    const respV2 = await apiJson<{ approval: { id: string } }>(getBaseUrl(), `/api/cases/${caseIdA}/responses`, {
      method: 'POST',
      token: officerAToken,
      body: {
        responseTitle: 'Văn bản trả lời chính thức phản ánh công dân (Bản hoàn chỉnh)',
        responseBody:
          'Thanh tra Công an nhân dân đã kiểm tra, chấn chỉnh tác phong trực tiếp dân tại quầy số 2 và niêm yết đầy đủ quy trình tiếp nhận.',
        legalBasisText: 'Luật Tiếp công dân 2013; Nghị định 64/2014/NĐ-CP; Thông tư 98/2021/TT-BCA',
        attachmentId: officerRespAttachmentId,
        submitForApproval: true,
      },
    });
    assert.equal(respV2.status, 201);
    approvalIdV2 = respV2.data.approval.id;

    // Leader approves & publishes to citizen ("TRẢ KẾT QUẢ CHO CÔNG DÂN")
    const publishRes = await apiJson<{ caseRecord: { status: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/approvals/${approvalIdV2}/review`,
      {
        method: 'POST',
        token: leaderToken,
        body: {
          decision: 'APPROVED',
          decisionNote: 'Nhất trí ban hành văn bản trả lời chính thức.',
          publishToCitizen: true,
          signatureMode: 'WEB_APPROVAL',
        },
      }
    );
    assert.equal(publishRes.status, 200);
    assert.equal(publishRes.data.caseRecord.status, 'DA_CO_KET_QUA');

    // Wait briefly for WebSocket delivery
    await new Promise((r) => setTimeout(r, 150));
    ws.close();
    assert.ok(
      wsMessages.some(
        (m) =>
          m.type === 'notification:created' &&
          String((m as { notification?: { title?: string } }).notification?.title || '').includes(caseCodeA)
      ),
      'Expected WebSocket notification:created push for Citizen A'
    );
  });

  // TEST 10: Citizen views published result, downloads released attachment, submits rating, checks notification read
  await t.test('TEST 10: Citizen reads official response, internal notes remain hidden, submits 5-star rating', async () => {
    const viewRes = await apiJson<{
      responses: Array<{ responseTitle: string; isPublishedToCitizen: boolean }>;
      internalNotes?: unknown;
      history: Array<{ publicSummary: string; internalDetail?: string }>;
    }>(getBaseUrl(), `/api/cases/${caseIdA}`, { token: citizenAToken });
    assert.equal(viewRes.status, 200);
    assert.equal(viewRes.data.responses.length, 1);
    assert.equal(viewRes.data.responses[0].isPublishedToCitizen, true);
    assert.equal(viewRes.data.internalNotes, undefined);

    // Mark viewed
    const markRes = await apiJson<{ caseRecord: { citizenViewedAt: string | null } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/mark-viewed`,
      { method: 'POST', token: citizenAToken }
    );
    assert.equal(markRes.status, 200);
    assert.ok(markRes.data.caseRecord.citizenViewedAt);

    // Citizen can now download the published response PDF
    const dlPublished = await fetch(
      `${getBaseUrl()}/api/cases/${caseIdA}/attachments/${officerRespAttachmentId}/download`,
      { headers: { Authorization: `Bearer ${citizenAToken}` } }
    );
    assert.equal(dlPublished.status, 200);

    // Citizen rates 5 stars -> HOAN_THANH
    const rateRes = await apiJson<{ rating: { rating: number }; caseRecord: { status: string } }>(
      getBaseUrl(),
      `/api/cases/${caseIdA}/rate`,
      {
        method: 'POST',
        token: citizenAToken,
        body: { rating: 5, comment: 'Rõ ràng, kịp thời, thái độ phục vụ chuẩn mực.' },
      }
    );
    assert.equal(rateRes.status, 200);
    assert.equal(rateRes.data.caseRecord.status, 'HOAN_THANH');
    assert.equal(rateRes.data.rating.rating, 5);

    // Notifications mark-read works
    const notifs = await apiJson<{ unreadCount: number }>(getBaseUrl(), '/api/notifications', {
      token: citizenAToken,
    });
    assert.ok(notifs.data.unreadCount > 0);
    const readAll = await apiJson<{ unreadCount: number }>(getBaseUrl(), '/api/notifications/all/read', {
      method: 'POST',
      token: citizenAToken,
    });
    assert.equal(readAll.data.unreadCount, 0);
  });

  // TEST 12 & TEST 16: Live SQL KPIs, Excel/Word/CSV Export + Audit log + APP_ENV Lock
  await t.test('TEST 12 & TEST 16: Live SQL analytics, Excel/Word/CSV export & APP_ENV UI lock', async () => {
    const overview = await apiJson<{ kpis: { totalReceived: number; completed: number; satisfactionRate: number } }>(
      getBaseUrl(),
      '/api/analytics/overview',
      { token: leaderToken }
    );
    assert.equal(overview.status, 200);
    assert.ok(overview.data.kpis.totalReceived >= 1);
    assert.ok(overview.data.kpis.completed >= 1);
    assert.equal(overview.data.kpis.satisfactionRate, 100);

    const xlsRes = await fetch(`${getBaseUrl()}/api/analytics/export?format=xls`, {
      headers: { Authorization: `Bearer ${leaderToken}`, 'X-Requested-With': 'ThanhTraSo-Client' },
    });
    assert.equal(xlsRes.status, 200);
    const xlsText = await xlsRes.text();
    assert.ok(xlsText.includes(caseCodeA));

    const logs = await apiJson<{ logs: Array<{ action: string }> }>(getBaseUrl(), '/api/admin/audit-logs', {
      token: adminToken,
    });
    assert.ok(logs.data.logs.some((l) => l.action === 'REPORT_EXPORTED'));

    // Leader must also be able to fetch audit logs
    const leaderLogs = await apiJson<{ logs: Array<{ action: string }> }>(getBaseUrl(), '/api/admin/audit-logs', {
      token: leaderToken,
    });
    assert.equal(leaderLogs.status, 200);
    assert.ok(leaderLogs.data.logs.some((l) => l.action === 'REPORT_EXPORTED'));

    // TEST 16: Cannot alter APP_ENV from Admin UI endpoint
    const lockEnv = await apiJson(getBaseUrl(), '/api/admin/settings/APP_ENV', {
      method: 'PATCH',
      token: adminToken,
      body: { value: 'PRODUCTION' },
    });
    assert.equal(lockEnv.status, 403);
  });

  // TEST 13: Failed login lockout + Admin unlock
  await t.test('TEST 13: 5 failed logins lock account; Admin unlocks it', async () => {
    for (let i = 0; i < 5; i++) {
      const fail = await apiJson(getBaseUrl(), '/api/auth/login', {
        method: 'POST',
        body: { username: 'congdan_b', password: 'WrongPassword9!' },
      });
      assert.equal(fail.status, 401);
    }

    const lockedTry = await apiJson(getBaseUrl(), '/api/auth/login', {
      method: 'POST',
      body: { username: 'congdan_b', password: citizenPass },
    });
    assert.equal(lockedTry.status, 423);

    // Admin sees isTemporarilyLocked = true and unlocks it cleanly
    const usersRes = await apiJson<{ users: Array<{ id: string; username: string; isTemporarilyLocked?: boolean }> }>(
      getBaseUrl(),
      '/api/admin/users',
      { token: adminToken }
    );
    const cb = usersRes.data.users.find((u) => u.username === 'congdan_b')!;
    assert.equal(cb.isTemporarilyLocked, true);

    const unlockAdmin = await apiJson<{ user: { status: string; isTemporarilyLocked?: boolean } }>(
      getBaseUrl(),
      `/api/admin/users/${cb.id}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'ACTIVE', unlockAccount: true },
      }
    );
    assert.equal(unlockAdmin.status, 200);
    assert.equal(unlockAdmin.data.user.isTemporarilyLocked, false);

    // Citizen B can now log in immediately after Admin unlock
    const unlockedLogin = await apiJson<{ user: { username: string } }>(getBaseUrl(), '/api/auth/login', {
      method: 'POST',
      body: { username: 'congdan_b', password: citizenPass },
    });
    assert.equal(unlockedLogin.status, 200);
    assert.equal(unlockedLogin.data.user.username, 'congdan_b');

    // Admin can still manually lock account
    const lockAdmin = await apiJson(getBaseUrl(), `/api/admin/users/${cb.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'LOCKED' },
    });
    assert.equal(lockAdmin.status, 200);
  });

  // TEST 14 & TEST 15: Server restart persistence + Backup & Restore
  await t.test('TEST 14 & TEST 15: Server restart persistence + SQLite Backup & Restore', async () => {
    // Take binary backup before restart
    const backupRes = await fetch(`${getBaseUrl()}/api/admin/backup`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Requested-With': 'ThanhTraSo-Client' },
    });
    assert.equal(backupRes.status, 200);
    const backupBuf = Buffer.from(await backupRes.arrayBuffer());
    assert.ok(backupBuf.subarray(0, 16).toString('utf8').startsWith('SQLite format 3'));

    // Restart server against same dbPath & vaultDir
    await server.close();
    server = await createOperationalServer({ dbPath, vaultDir, serveFrontend: false });
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', () => resolve()));

    // Existing citizen session & completed case must persist across server restart!
    const afterRestart = await apiJson<{ caseRecord: { caseCode: string; status: string } }>(
      getBaseUrl(),
      `/api/cases/${caseCodeA}`,
      { token: citizenAToken }
    );
    assert.equal(afterRestart.status, 200);
    assert.equal(afterRestart.data.caseRecord.status, 'HOAN_THANH');

    // Verify invalid restore payload rejected with 400
    const badForm = new FormData();
    badForm.append('backup', new Blob([Buffer.from('NOT_A_SQLITE_FILE')], { type: 'application/octet-stream' }), 'bad.sqlite');
    const badRestore = await apiJson(getBaseUrl(), '/api/admin/restore', {
      method: 'POST',
      token: adminToken,
      body: badForm,
    });
    assert.equal(badRestore.status, 400);

    // Valid restore succeeds & passes PRAGMA integrity_check
    const goodForm = new FormData();
    goodForm.append('backup', new Blob([backupBuf], { type: 'application/octet-stream' }), 'valid.sqlite');
    const goodRestore = await apiJson<{
      ok: boolean;
      summary: { tableCount: number; restoredCasesCount: number; restoredUsersCount: number };
    }>(
      getBaseUrl(),
      '/api/admin/restore',
      {
        method: 'POST',
        token: adminToken,
        body: goodForm,
      }
    );
    assert.equal(goodRestore.status, 200);
    assert.equal(goodRestore.data.ok, true);
    assert.ok(goodRestore.data.summary.tableCount >= 18);
    assert.ok(goodRestore.data.summary.restoredCasesCount >= 1);
  });

  // TEST 16: Admin resets staff password cleanly without TOTP MFA
  await t.test('TEST 16: Admin resets staff password cleanly without TOTP', async () => {
    const usersRes = await apiJson<{ users: Array<{ id: string; username: string }> }>(
      getBaseUrl(),
      '/api/admin/users',
      { token: adminToken }
    );
    const receptionUser = usersRes.data.users.find((u) => u.username === 'cb_tiepnhan');
    assert.ok(receptionUser);

    // Non-admin cannot reset credentials
    const forbiddenRes = await apiJson(
      getBaseUrl(),
      `/api/admin/users/${receptionUser.id}/reset-credentials`,
      {
        method: 'POST',
        token: officerAToken,
        body: { newPassword: 'NewStaffPass2027!' },
      }
    );
    assert.equal(forbiddenRes.status, 403);

    // Weak password rejected
    const weakRes = await apiJson(
      getBaseUrl(),
      `/api/admin/users/${receptionUser.id}/reset-credentials`,
      {
        method: 'POST',
        token: adminToken,
        body: { newPassword: 'weak' },
      }
    );
    assert.equal(weakRes.status, 400);

    // Missing password rejected
    const emptyRes = await apiJson(
      getBaseUrl(),
      `/api/admin/users/${receptionUser.id}/reset-credentials`,
      {
        method: 'POST',
        token: adminToken,
        body: {},
      }
    );
    assert.equal(emptyRes.status, 400);

    // Admin resets password cleanly
    const newStaffPass = 'RecoveredStaff2027!';
    const resetRes = await apiJson<{
      user: { username: string; status: string; mfaEnabled: boolean };
    }>(getBaseUrl(), `/api/admin/users/${receptionUser.id}/reset-credentials`, {
      method: 'POST',
      token: adminToken,
      body: { newPassword: newStaffPass },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.data.user.mfaEnabled, false);
    assert.equal('mfaSetup' in (resetRes.data as Record<string, unknown>), false);

    // Old session token for cb_tiepnhan must be revoked immediately
    const oldSessionCheck = await apiJson<{ authenticated: boolean }>(getBaseUrl(), '/api/auth/me', {
      token: receptionToken,
    });
    assert.equal(oldSessionCheck.data.authenticated, false);

    // Old password must fail
    const oldPassLogin = await apiJson(getBaseUrl(), '/api/auth/staff-login', {
      method: 'POST',
      body: {
        identifier: 'cb_tiepnhan',
        password: teamPass,
      },
    });
    assert.equal(oldPassLogin.status, 401);

    // New password alone succeeds
    const newLogin = await apiJson<{ user: { username: string }; sessionToken: string }>(
      getBaseUrl(),
      '/api/auth/staff-login',
      {
        method: 'POST',
        body: {
          identifier: 'cb_tiepnhan',
          password: newStaffPass,
        },
      }
    );
    assert.equal(newLogin.status, 200);
    assert.equal(newLogin.data.user.username, 'cb_tiepnhan');
    receptionToken = newLogin.data.sessionToken;
  });

  // TEST 17: Operator-authenticated admin recovery via ADMIN_BOOTSTRAP_PASSCODE
  await t.test('TEST 17: Operator admin recovery enforces ADMIN_BOOTSTRAP_PASSCODE without TOTP', async () => {
    // Disabled when ADMIN_BOOTSTRAP_PASSCODE is unset
    delete process.env.ADMIN_BOOTSTRAP_PASSCODE;
    const disabledRes = await apiJson(getBaseUrl(), '/api/auth/operator-recover-admin', {
      method: 'POST',
      body: {
        identifier: 'quantri_cand',
        bootstrapPasscode: 'any',
        newPassword: 'NewAdminPass2027!',
      },
    });
    assert.equal(disabledRes.status, 403);

    // Enabled when ADMIN_BOOTSTRAP_PASSCODE is set
    process.env.ADMIN_BOOTSTRAP_PASSCODE = 'OperatorSecret-2027!';
    try {
      const wrongPasscode = await apiJson(getBaseUrl(), '/api/auth/operator-recover-admin', {
        method: 'POST',
        body: {
          identifier: 'quantri_cand',
          bootstrapPasscode: 'WrongPasscode',
          newPassword: 'NewAdminPass2027!',
        },
      });
      assert.equal(wrongPasscode.status, 403);

      // Cannot recover non-admin staff account via admin recovery route
      const nonAdmin = await apiJson(getBaseUrl(), '/api/auth/operator-recover-admin', {
        method: 'POST',
        body: {
          identifier: 'cb_tiepnhan',
          bootstrapPasscode: 'OperatorSecret-2027!',
          newPassword: 'NewAdminPass2027!',
        },
      });
      assert.equal(nonAdmin.status, 404);

      const newAdminPass = 'RecoveredAdmin2027!';
      const okRecover = await apiJson<{
        user: { username: string; roleCode: string; mfaEnabled: boolean };
      }>(getBaseUrl(), '/api/auth/operator-recover-admin', {
        method: 'POST',
        body: {
          identifier: 'quantri_cand',
          bootstrapPasscode: 'OperatorSecret-2027!',
          newPassword: newAdminPass,
        },
      });
      assert.equal(okRecover.status, 200);
      assert.equal(okRecover.data.user.roleCode, 'QUAN_TRI_VIEN');
      assert.equal(okRecover.data.user.mfaEnabled, false);
      assert.equal('mfaSetup' in (okRecover.data as Record<string, unknown>), false);

      const loginRecoveredAdmin = await apiJson<{ user: { username: string }; sessionToken: string }>(
        getBaseUrl(),
        '/api/auth/staff-login',
        {
          method: 'POST',
          body: {
            identifier: 'quantri_cand',
            password: newAdminPass,
          },
        }
      );
      assert.equal(loginRecoveredAdmin.status, 200);
      assert.equal(loginRecoveredAdmin.data.user.username, 'quantri_cand');
    } finally {
      delete process.env.ADMIN_BOOTSTRAP_PASSCODE;
    }
  });
});
