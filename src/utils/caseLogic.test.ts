import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDraftPetition,
  computeDashboardMetrics,
  generateNextCaseCode,
  getVietnamCountdown,
} from './caseLogic';
import { INITIAL_MOCK_CASES } from '../data/mockCases';

test('getVietnamCountdown switches to celebration banner at 28/5/2027 00:00 UTC+7', () => {
  const before = getVietnamCountdown(Date.UTC(2027, 4, 27, 16, 59, 59));
  assert.equal(before.isCelebrationActive, false);
  assert.equal(before.seconds, 1);

  const exact = getVietnamCountdown(Date.UTC(2027, 4, 27, 17, 0, 0));
  assert.equal(exact.isCelebrationActive, true);
  assert.equal(exact.days, 0);
});

test('generateNextCaseCode increments monotonically beyond initial 24 cases', () => {
  const next = generateNextCaseCode(INITIAL_MOCK_CASES);
  assert.equal(next, 'DEMO-TT-2027-000025');
});

test('analyzeDraftPetition detects missing fields and avoids auto-rejection by recommending Cần bổ sung thông tin', () => {
  const completeRes = analyzeDraftPetition(
    {
      selectedType: 'Khiếu nại',
      title: 'Đề nghị xem xét lại quyết định xử phạt lỗi chuyển làn giao thông',
      content: 'Nội dung mẫu đề nghị kiểm tra lại dữ liệu camera tại nút giao.',
      request: 'Xem xét lại quyết định xử phạt mẫu.',
      location: 'Nút giao giả định',
      relatedParty: 'Tổ xử lý mẫu',
      occurredAt: '10/12/2026',
    },
    INITIAL_MOCK_CASES
  );
  assert.equal(completeRes.missingFields.length, 0);
  assert.equal(completeRes.suggestedType, 'Khiếu nại');
  assert.equal(completeRes.suggestedDomain, 'Trật tự, an toàn giao thông');
  assert.equal(completeRes.recommendedInitialStatus, 'Đã tạo hồ sơ mẫu');
  assert.match(completeRes.legalNote, /172\/2026\/TT-BCA/);
  assert.match(completeRes.workflowDistinctionNote, /Tiếp nhận đơn ≠ Thụ lý giải quyết/);
  assert.ok(completeRes.duplicateMatchCode !== null);

  const incompleteRes = analyzeDraftPetition(
    {
      selectedType: 'Khiếu nại',
      title: 'Đơn thiếu thông tin địa điểm',
      content: 'Ngắn',
      request: '',
      location: 'Chưa ghi rõ',
      relatedParty: '',
      occurredAt: '',
    },
    INITIAL_MOCK_CASES
  );
  assert.ok(incompleteRes.missingFields.length >= 3);
  assert.equal(incompleteRes.recommendedInitialStatus, 'Cần bổ sung thông tin');
  assert.match(incompleteRes.workflowDistinctionNote, /KHÔNG tự động từ chối/);

  const criminalRes = analyzeDraftPetition(
    {
      selectedType: 'Tố cáo',
      title: 'Phát hiện đối tượng giả mạo cán bộ lừa đảo chiếm đoạt tài sản',
      content: 'Nội dung phản ánh dấu hiệu tội phạm lừa đảo chiếm đoạt tiền làm giấy tờ.',
      request: 'Chuyển cơ quan điều tra xác minh.',
      location: 'Địa bàn mẫu',
      relatedParty: 'Cá nhân nghi vấn lừa đảo',
      occurredAt: '12/12/2026',
    },
    INITIAL_MOCK_CASES
  );
  assert.equal(criminalRes.hasCriminalSign, true);
  assert.match(criminalRes.workflowDistinctionNote, /Cơ quan điều tra/);
});

test('computeDashboardMetrics aggregates counts consistently from the same dataset', () => {
  const metrics = computeDashboardMetrics(INITIAL_MOCK_CASES);
  assert.equal(metrics.total, INITIAL_MOCK_CASES.length);
  assert.equal(metrics.inProgress + metrics.completed, metrics.total);
  const sumByType = metrics.byTypeData.reduce((sum, d) => sum + d.value, 0);
  assert.equal(sumByType, metrics.total);
  const sumByStatus = metrics.byStatusData.reduce((sum, d) => sum + d.count, 0);
  assert.equal(sumByStatus, metrics.total);
});
