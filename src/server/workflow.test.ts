import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionStatus,
  canUserAccessCaseBusinessData,
  computeDueDateIso,
  computeSlaBadge,
  maskEmail,
  maskPhone,
  roleHasPermission,
  sanitizeCaseForRole,
} from './workflow';
import type { CaseRecord, UserPublicRecord } from './types';

function makeUser(overrides: Partial<UserPublicRecord>): UserPublicRecord {
  return {
    id: 'user-1',
    username: 'user1',
    email: 'user1@example.com',
    phone: '0912345678',
    fullName: 'Người dùng thử nghiệm',
    roleCode: 'CONG_DAN',
    roleName: 'Công dân',
    departmentId: null,
    departmentName: null,
    status: 'ACTIVE',
    mfaEnabled: false,
    mustChangePassword: false,
    otpVerifiedAt: null,
    maskedCccd: null,
    contactAddress: null,
    wardProvince: null,
    badgeNumber: null,
    rankTitle: null,
    positionTitle: null,
    lastLoginAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeCase(overrides: Partial<CaseRecord> = {}): CaseRecord {
  return {
    id: 'case-1',
    caseCode: 'TTS-2026-AB12CD34',
    citizenUserId: 'citizen-a',
    categoryId: 'cat-pa-tt',
    petitionType: 'Phản ánh',
    domainName: 'Công tác tiếp công dân',
    title: 'Phản ánh chất lượng tiếp công dân',
    content: 'Nội dung chi tiết phản ánh phục vụ kiểm thử đơn vị.',
    requestText: 'Đề nghị rà soát quy trình',
    occurredAtText: '10/2026',
    locationText: 'Hà Nội',
    relatedParty: 'Đội Tiếp dân',
    senderNameSnapshot: 'Nguyễn Văn A',
    senderPhoneSnapshot: '0912345678',
    senderEmailSnapshot: 'nguyenvana@example.com',
    senderAddressSnapshot: 'Hà Nội',
    isAnonymousProtected: false,
    status: 'DA_GUI',
    priority: 'BINH_THUONG',
    currentDepartmentId: 'dept-tiep-cong-dan',
    currentDepartmentName: 'Phòng Tiếp công dân',
    assignedStaffId: 'officer-a',
    assignedStaffName: 'Cán bộ A',
    aiSummaryHint: 'Gợi ý tóm tắt',
    duplicateHintCode: null,
    submittedAt: '2026-05-01T08:00:00.000Z',
    receivedAt: null,
    dueAt: '2026-05-11T08:00:00.000Z',
    completedAt: null,
    citizenViewedAt: null,
    createdAt: '2026-05-01T08:00:00.000Z',
    updatedAt: '2026-05-01T08:00:00.000Z',
    ...overrides,
  };
}

test('RBAC: Admin cannot access business case data; citizen only owns their cases', () => {
  const admin = makeUser({ id: 'admin-1', roleCode: 'QUAN_TRI_VIEN' });
  const citizenA = makeUser({ id: 'citizen-a', roleCode: 'CONG_DAN' });
  const citizenB = makeUser({ id: 'citizen-b', roleCode: 'CONG_DAN' });
  const officerA = makeUser({ id: 'officer-a', roleCode: 'CAN_BO_XU_LY' });
  const officerB = makeUser({ id: 'officer-b', roleCode: 'CAN_BO_XU_LY' });
  const coOfficer = makeUser({ id: 'officer-co', roleCode: 'CAN_BO_XU_LY' });
  const leader = makeUser({ id: 'leader-1', roleCode: 'LANH_DAO' });

  const sampleCase = makeCase();

  assert.equal(canUserAccessCaseBusinessData(admin, sampleCase), false);
  assert.equal(canUserAccessCaseBusinessData(citizenA, sampleCase), true);
  assert.equal(canUserAccessCaseBusinessData(citizenB, sampleCase), false);
  assert.equal(canUserAccessCaseBusinessData(officerA, sampleCase), true);
  assert.equal(canUserAccessCaseBusinessData(officerB, sampleCase), false);
  assert.equal(canUserAccessCaseBusinessData(coOfficer, sampleCase, ['officer-co']), true);
  assert.equal(canUserAccessCaseBusinessData(leader, sampleCase), true);

  assert.equal(roleHasPermission('QUAN_TRI_VIEN', 'admin:users'), true);
  assert.equal(roleHasPermission('QUAN_TRI_VIEN', 'case:publish_result'), false);
  assert.equal(roleHasPermission('LANH_DAO', 'case:publish_result'), true);
  assert.equal(roleHasPermission('CAN_BO_XU_LY', 'case:publish_result'), false);
});

test('Sanitization removes internal identifiers and sender contact leakage for citizens', () => {
  const sanitizedForCitizen = sanitizeCaseForRole(
    makeCase({ assignedStaffId: 'officer-1', senderPhoneSnapshot: '0912345678' }),
    'CONG_DAN'
  );
  assert.equal(sanitizedForCitizen.assignedStaffId, undefined);
  assert.equal(sanitizedForCitizen.aiSummaryHint, undefined);

  const fullForLeader = sanitizeCaseForRole(
    makeCase({ assignedStaffId: 'officer-1' }),
    'LANH_DAO'
  );
  assert.equal(fullForLeader.assignedStaffId, 'officer-1');
});

test('Lifecycle transitions enforce role authority', () => {
  assert.equal(canTransitionStatus('DA_GUI', 'DA_TIEP_NHAN', 'CAN_BO_TIEP_NHAN'), true);
  assert.equal(canTransitionStatus('DA_GUI', 'DA_CO_KET_QUA', 'CAN_BO_TIEP_NHAN'), false);
  assert.equal(canTransitionStatus('CHO_PHE_DUYET', 'DA_CO_KET_QUA', 'CAN_BO_XU_LY'), false);
  assert.equal(canTransitionStatus('CHO_PHE_DUYET', 'DA_CO_KET_QUA', 'LANH_DAO'), true);
  assert.equal(canTransitionStatus('DA_CO_KET_QUA', 'HOAN_THANH', 'CONG_DAN'), true);
});

test('SLA deadline, badge calculation, and contact masking behave accurately', () => {
  const due = computeDueDateIso('2026-05-01T00:00:00.000Z', 10);
  assert.equal(due.slice(0, 10), '2026-05-11');

  assert.equal(computeSlaBadge('2026-05-11T00:00:00.000Z', 'HOAN_THANH'), 'HOAN_THANH');
  assert.equal(computeSlaBadge('2020-01-01T00:00:00.000Z', 'DANG_XU_LY'), 'QUA_HAN');
  assert.equal(
    computeSlaBadge('2026-05-12T00:00:00.000Z', 'DANG_XU_LY', Date.parse('2026-05-10T00:00:00.000Z')),
    'SAP_DEN_HAN'
  );

  assert.match(maskEmail('nguyenvana@example.com'), /^ng\*\*\*@example\.com$/);
  assert.match(maskPhone('0912345678'), /^091\*\*\*\*678$/);
});
