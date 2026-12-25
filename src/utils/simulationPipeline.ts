import {
  AiPipelineStageMeta,
  CaseStatus,
  InitiativeDemoScenario,
  MockCase,
  PetitionType,
} from '../types';

/**
 * 8 bước trực quan khi hệ thống AI mô phỏng thực hiện phân tích hồ sơ mẫu.
 * Lưu ý: Bước 8 luôn dừng ở trạng thái chờ cán bộ xác nhận — KHÔNG tự động quyết định.
 */
export const AI_PIPELINE_STAGES: AiPipelineStageMeta[] = [
  {
    key: 'read-content',
    stepNumber: 1,
    title: 'Đọc nội dung mẫu',
    actionVerb: 'Tiếp nhận văn bản giả định & danh mục tệp minh họa đính kèm (Tiếp nhận ≠ Thụ lý)',
  },
  {
    key: 'summarize-case',
    stepNumber: 2,
    title: 'Tóm tắt vụ việc',
    actionVerb: 'Trích xuất chủ thể, thời điểm, địa điểm và yêu cầu chính (Mô phỏng)',
  },
  {
    key: 'check-fields',
    stepNumber: 3,
    title: 'Kiểm tra thông tin',
    actionVerb: 'Kiểm tra thiếu sót để đề xuất hướng dẫn bổ sung — không tự động từ chối đơn',
  },
  {
    key: 'suggest-classification',
    stepNumber: 4,
    title: 'Gợi ý phân loại đơn',
    actionVerb:
      'Đối chiếu Luật 136/2025/QH15, Thông tư 176/2026/TT-BCA, phân định Tố cáo ≠ Tố giác tội phạm',
  },
  {
    key: 'detect-similar',
    stepNumber: 5,
    title: 'Phát hiện hồ sơ mẫu tương tự',
    actionVerb: 'So khớp với 24+ hồ sơ giả lập trong phiên để cảnh báo đơn trùng lặp',
  },
  {
    key: 'propose-routing',
    stepNumber: 6,
    title: 'Đề xuất hướng xử lý',
    actionVerb: 'Tham mưu đơn vị tiếp nhận hoặc tách/chuyển đúng thẩm quyền theo TT 176/2026/TT-BCA',
  },
  {
    key: 'deadline-warning',
    stepNumber: 7,
    title: 'Cảnh báo thời hạn minh họa',
    actionVerb: 'Nhắc cán bộ tự đối chiếu mốc thời hạn theo văn bản chuyên ngành đang có hiệu lực',
  },
  {
    key: 'await-officer',
    stepNumber: 8,
    title: 'Chờ cán bộ xác nhận',
    actionVerb: 'Dừng phân tích tham khảo · Chờ cán bộ có thẩm quyền kiểm tra và quyết định',
  },
];

export interface SimulationReportSummary {
  isSimulationOnly: true;
  autoDecidesJurisdiction: false;
  autoDecidesOutcome: false;
  autoRejectsIncomplete: false;
  requiresOfficerConfirmation: boolean;
  isIdentityProtected: boolean;
  isIncompleteOrAnonymous: boolean;
  isCriminalSignCase: boolean;
  totalStages: number;
  stages: AiPipelineStageMeta[];
}

/**
 * Tạo báo cáo tổng hợp trạng thái an toàn của mô hình trình diễn cho một tình huống.
 */
export function buildSimulationSafetySummary(
  scenario: InitiativeDemoScenario,
  confirmedByOfficer: boolean
): SimulationReportSummary {
  return {
    isSimulationOnly: true,
    autoDecidesJurisdiction: false,
    autoDecidesOutcome: false,
    autoRejectsIncomplete: false,
    requiresOfficerConfirmation: !confirmedByOfficer,
    isIdentityProtected:
      scenario.aiSimulation.suggestedType === 'Tố cáo' ||
      Boolean(scenario.isCriminalSignCase),
    isIncompleteOrAnonymous: Boolean(scenario.isIncompleteOrAnonymous),
    isCriminalSignCase: Boolean(scenario.isCriminalSignCase),
    totalStages: AI_PIPELINE_STAGES.length,
    stages: AI_PIPELINE_STAGES,
  };
}

/**
 * Tạo một bản ghi MockCase đồng bộ trong AppContext từ tình huống trình diễn.
 * Bảo đảm không làm trùng mã nếu hồ sơ đã được tạo trước đó trong phiên.
 * Không tự từ chối đơn thiếu/ẩn danh (giữ ở trạng thái "Cần bổ sung thông tin").
 */
export function createCaseFromDemoScenario(
  scenario: InitiativeDemoScenario,
  existingCases: MockCase[],
  citizenChosenType?: PetitionType
): MockCase {
  const alreadyExists = existingCases.find((c) => c.caseCode === scenario.defaultCaseCode);
  if (alreadyExists) {
    return alreadyExists;
  }

  const fallbackSuggestedType: PetitionType =
    scenario.aiSimulation.suggestedType === 'Cần phân tách / xem xét thêm'
      ? 'Khiếu nại'
      : scenario.aiSimulation.suggestedType;

  const effectiveType: PetitionType = citizenChosenType || fallbackSuggestedType;
  const isWhistleblower = effectiveType === 'Tố cáo' || Boolean(scenario.isCriminalSignCase);
  const nowLabel = '17/12/2026 · Khởi tạo từ Trình diễn Sáng kiến';
  const initialStatus: CaseStatus = scenario.isIncompleteOrAnonymous
    ? 'Cần bổ sung thông tin'
    : 'Chờ kiểm tra';

  return {
    caseCode: scenario.defaultCaseCode,
    createdAt: '17/12/2026',
    petitionType: effectiveType,
    title: scenario.title,
    content: scenario.content,
    request: scenario.request,
    domain: scenario.aiSimulation.suggestedDomain,
    citizenProfile: isWhistleblower
      ? {
          ...scenario.citizenProfile,
          fullName: scenario.citizenProfile.fullName.includes('Không ghi rõ')
            ? scenario.citizenProfile.fullName
            : 'Người tố cáo được ẩn danh bảo vệ (Hư cấu · Mã hóa)',
          address: scenario.citizenProfile.address.includes('Không ghi')
            ? scenario.citizenProfile.address
            : 'Thông tin địa chỉ được che tuyệt đối theo Luật Tố cáo & Luật 91/2025/QH15 (Mô phỏng)',
        }
      : scenario.citizenProfile,
    occurredAt: scenario.occurredAt,
    location: scenario.location,
    relatedParty: scenario.relatedParty,
    attachments: scenario.sampleDocuments.map((d) => ({
      name: d.name,
      kind: d.kind,
      sizeLabel: d.sizeLabel,
    })),
    assignedDepartment: scenario.aiSimulation.proposedDepartment,
    assignedOfficer: 'Cán bộ tiếp nhận mẫu số 01',
    deadlineDate: scenario.aiSimulation.deadlineDateMock,
    isNearDeadline: scenario.aiSimulation.deadlineAlertLevel !== 'normal',
    isOverdue: false,
    status: initialStatus,
    aiSuggestedType: fallbackSuggestedType,
    aiSuggestedDomain: scenario.aiSimulation.suggestedDomain,
    aiConfidenceNote: `${scenario.aiSimulation.legalReferenceNote} ${scenario.aiSimulation.workflowDistinctionNote} (KẾT QUẢ AI MÔ PHỎNG – Chờ cán bộ xác nhận)`,
    duplicateWarning: `Tương đồng/Tham chiếu mẫu với ${scenario.aiSimulation.similarCaseCode}: ${scenario.aiSimulation.similarReason}`,
    sampleOutcomeSummary: scenario.isIncompleteOrAnonymous
      ? 'Hồ sơ chưa tự từ chối — đang ở trạng thái "Cần bổ sung thông tin" để cán bộ hướng dẫn hoàn thiện hoặc xem xét chứng cứ kèm theo.'
      : scenario.isCriminalSignCase
      ? 'CẢNH BÁO DẤU HIỆU TỘI PHẠM: Hồ sơ chờ cán bộ Thanh tra kiểm tra và chuyển Cơ quan điều tra có thẩm quyền theo trình tự tố giác, tin báo về tội phạm.'
      : 'Hồ sơ hư cấu đang ở bước Chờ cán bộ xác nhận trên hệ thống trình diễn (Tiếp nhận ≠ Thụ lý). Hãy chuyển sang Góc nhìn Cán bộ để cập nhật tiến độ.',
    timeline: [
      {
        id: `tl-${scenario.id}-1`,
        status: 'Đã tạo hồ sơ mẫu',
        timestamp: nowLabel,
        department: 'Hệ thống trình diễn Thanh tra số (Mô phỏng)',
        summary: `Tiếp nhận khởi tạo hồ sơ mẫu ${scenario.defaultCaseCode} (${scenario.shortLabel}).`,
        note: 'Lưu ý: Tiếp nhận đơn chưa phải là thụ lý giải quyết; dữ liệu hoàn toàn hư cấu.',
      },
      {
        id: `tl-${scenario.id}-2`,
        status: initialStatus,
        timestamp: '17/12/2026 · Chờ cán bộ xác nhận',
        department: scenario.aiSimulation.proposedDepartment,
        summary: `AI mô phỏng gợi ý "${scenario.aiSimulation.suggestedType}" · ${scenario.aiSimulation.deadlineAlertLabel}.`,
        note: scenario.aiSimulation.workflowDistinctionNote,
      },
    ],
    auditLog: [
      {
        id: `log-${scenario.id}-init`,
        timestamp: nowLabel,
        actor: 'Hệ thống Trình diễn Sáng kiến',
        action: 'Khởi tạo tình huống mẫu',
        detail: `Tạo hồ sơ hư cấu ${scenario.defaultCaseCode} và hoàn tất 8 bước phân tích AI mô phỏng.`,
      },
    ],
  };
}
