import {
  detectAccusedTeamCode,
  isLegacyDeprecatedUnitName,
  mentionsWardCommander,
  type WorkTeamCode,
} from './organization.ts';
import {
  checkTransition2027Flag,
  computeDeadlineFromRule,
  DEFAULT_DEADLINE_RULES,
  DEFAULT_HOLIDAYS_VN,
  getRuleByCode,
} from './deadlineEngine.ts';
import type {
  AuthorityWorkflowBranch,
  CaseRecord,
  IntakeChoiceCode,
  ProceduralDelegationRecord,
  ProposedActionCode,
  RoleCode,
} from './types.ts';

export interface AuthorityRoutingInput {
  intakeChoice?: IntakeChoiceCode | string | null;
  petitionType?: string | null;
  subtype?: string | null;
  title?: string;
  content?: string;
  requestText?: string;
  relatedParty?: string;
  senderType?: 'CA_NHAN' | 'CO_QUAN_NHA_NUOC' | 'TO_CHUC' | 'BAO_CHI' | 'AN_DANH' | string;
  isAnonymous?: boolean;
  hasConcreteEvidence?: boolean;
  isOutsideCand?: boolean;
  isWrongCandUnit?: boolean;
  isReferringSpecialAgency?: boolean; // QH, ĐBQH, ĐB HĐND, Ban TCD
  complaintInstance?: 1 | 2 | 3 | null;
  hasFirstInstanceDecision?: boolean;
  firstInstanceIssuer?: string | null;
  isPolicyRecommendation?: boolean;
  isDisciplinaryComplaint?: boolean;
  isCriminalProcedureComplaint?: boolean;
  isDuringInspection?: boolean;
  inspectionAgencyName?: string | null;
  inspectionSubKind?: 'DECISION_OR_CONDUCT' | 'CONCLUSION_CONTENT' | 'TEAM_METHOD' | 'PROHIBITED_ACT' | 'CRIME_SIGN' | null;
  legacyUnitName?: string | null;
  receivedAtIso?: string;
  holidayDates?: readonly string[];
  hasMultipleContents?: boolean;
  hasCrimeIndicia?: boolean;
  isUrgent?: boolean;
}

export interface AuthorityRouteDecision {
  workflowBranch: AuthorityWorkflowBranch;
  caseKindLabel: string;
  receivingAgency: string;
  resolvingAuthority: string;
  signingAuthority: string;
  legalBasis: string;
  proposedAction: ProposedActionCode;
  deadlineSummary: string;
  deadlineRuleCode: string;
  dueAtIso: string | null;
  isImmediateAlert: boolean;
  requiresImmediateTransfer: boolean;
  createDualCqdtVksTasks: boolean;
  createSplitPetitionTasks: boolean;
  noticeRecipients: string[];
  conflictExcludeTeamCode: WorkTeamCode | null;
  excludeWardChiefAndDeputy: boolean;
  needsAuthorityReview: boolean;
  isLegacyReviewRequired: boolean;
  transition2027Notice: string | null;
  warnings: string[];
  missingFields: string[];
}

function norm(s: string | null | undefined): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function hasCrimeKeywordHint(text: string): boolean {
  const hay = norm(text);
  const terms = [
    'trom cap',
    'cuop giat',
    'lua dao',
    'nhan tien',
    'nhan hoi lo',
    'hoi lo',
    'co y gay thuong tich',
    'giet nguoi',
    'tham o',
    'de nghi khoi to',
    'dau hieu toi pham',
    'to giac toi pham',
    'tin bao toi pham',
    'ma tuy',
    'buon lau',
  ];
  return terms.some((t) => hay.includes(t));
}

function hasMultiContentHint(title: string, content: string): boolean {
  const hay = norm(`${title} ${content}`);
  const hasAttitudeOrService =
    hay.includes('thai do') ||
    hay.includes('tac phong') ||
    hay.includes('thu tuc') ||
    hay.includes('huong dan') ||
    hay.includes('phan anh');
  const hasCrime = hasCrimeKeywordHint(hay);
  return hasAttitudeOrService && hasCrime;
}

/**
 * Xác định thẩm quyền, nơi nhận, người giải quyết, người ký, căn cứ, hạn luật định và cảnh báo xung đột lợi ích.
 * Tuyệt đối KHÔNG tự bác đơn, KHÔNG tự kết luận hành vi/tội danh, KHÔNG mặc định phường là cấp thanh tra.
 */
export function evaluateAuthorityRoute(input: AuthorityRoutingInput): AuthorityRouteDecision {
  const receivedAt = input.receivedAtIso || new Date().toISOString();
  const holidays = input.holidayDates || DEFAULT_HOLIDAYS_VN.map((h) => h.holidayDate);
  const combinedText = `${input.title || ''} ${input.content || ''} ${input.requestText || ''} ${input.relatedParty || ''}`;
  const combinedNorm = norm(combinedText);

  const warnings: string[] = [];
  const missingFields: string[] = [];
  const isLegacyReviewRequired =
    isLegacyDeprecatedUnitName(input.legacyUnitName) ||
    isLegacyDeprecatedUnitName(input.relatedParty);

  if (isLegacyReviewRequired) {
    warnings.push(
      'Phát hiện tên đơn vị cũ không còn phù hợp theo Nghị định 273/2025/NĐ-CP (VD: "Thanh tra phường/huyện"). Giữ nguyên lịch sử, đưa vào danh sách rà soát và không tự gán người ký mới.'
    );
  }

  const deadlineFrom = (code: string) => {
    const rule = getRuleByCode(code, DEFAULT_DEADLINE_RULES);
    if (!rule) {
      return {
        dueAtIso: null,
        isImmediateAlert: false,
        displayLabel: 'Cần xác định thời hạn theo quy định',
        legalBasis: '',
        ruleCode: code,
        transitionWarning: null,
      };
    }
    return computeDeadlineFromRule(rule, receivedAt, holidays);
  };

  // -------------------------------------------------------------------------
  // 0. Dữ liệu cũ "Thanh tra phường" chưa rõ thẩm quyền -> Danh sách rà soát
  // -------------------------------------------------------------------------
  if (isLegacyDeprecatedUnitName(input.legacyUnitName)) {
    return {
      workflowBranch: 'NEEDS_AUTHORITY_REVIEW',
      caseKindLabel: 'Hồ sơ đơn vị cũ — Cần rà soát thẩm quyền theo NĐ 273/2025/NĐ-CP',
      receivingAgency: 'Danh sách rà soát chuyển tiếp (không tự gán Thanh tra phường)',
      resolvingAuthority: 'Cần xác định thẩm quyền',
      signingAuthority: 'Không tự gán người ký mới cho đến khi đơn vị xác nhận',
      legalBasis: 'Điều 6–11, Điều 43 Nghị định 273/2025/NĐ-CP (hiệu lực 20/10/2025)',
      proposedAction: 'CAN_XAC_DINH_THAM_QUYEN',
      deadlineSummary: 'Giữ nguyên đồng hồ lịch sử cũ (không tự đặt lại hạn)',
      deadlineRuleCode: 'LEGACY_REVIEW',
      dueAtIso: null,
      isImmediateAlert: false,
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: [],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: true,
      isLegacyReviewRequired: true,
      transition2027Notice: checkTransition2027Flag(receivedAt, null, false).message,
      warnings,
      missingFields: ['Xác định lại đơn vị công tác & cơ quan thực hiện chức năng thanh tra hợp lệ'],
    };
  }

  // -------------------------------------------------------------------------
  // 1. Phát hiện dấu hiệu tội phạm TRONG CUỘC THANH TRA (khoản 2 Điều 29 Luật Thanh tra)
  // -------------------------------------------------------------------------
  if (
    input.inspectionSubKind === 'CRIME_SIGN' ||
    (input.isDuringInspection && (input.hasCrimeIndicia || hasCrimeKeywordHint(combinedText)))
  ) {
    const dl = deadlineFrom('NGUON_TIN_CHUYEN_NGAY');
    return {
      workflowBranch: 'INSPECTION_CRIME_REFERRAL',
      caseKindLabel: 'Phát hiện dấu hiệu tội phạm trong cuộc thanh tra',
      receivingAgency: 'CQĐT có thẩm quyền & Viện kiểm sát nhân dân cùng cấp (02 nhiệm vụ riêng)',
      resolvingAuthority: 'CQĐT có thẩm quyền (giải quyết theo tố tụng)',
      signingAuthority: 'Người ra quyết định thanh tra (ký văn bản kiến nghị khởi tố và thông báo VKS)',
      legalBasis: 'Khoản 2 Điều 29 Luật Thanh tra 84/2025/QH15; Khoản 3 Điều 144 BLTTHS (VBHN 172/2026)',
      proposedAction: 'CHUYEN_NGAY_CQDT',
      deadlineSummary: dl.displayLabel,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: null,
      isImmediateAlert: true,
      requiresImmediateTransfer: true,
      createDualCqdtVksTasks: true,
      createSplitPetitionTasks: false,
      noticeRecipients: ['CQĐT có thẩm quyền (kèm hồ sơ & văn bản kiến nghị khởi tố)', 'VKS nhân dân cùng cấp (thông báo riêng)'],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: checkTransition2027Flag(receivedAt, null, false).message,
      warnings: [
        ...warnings,
        'Không chuyển vòng qua Công an phường và không chờ ban hành kết luận thanh tra.',
      ],
      missingFields,
    };
  }

  // -------------------------------------------------------------------------
  // 2. Văn bản kiến nghị khởi tố của cơ quan nhà nước (khoản 3 Điều 144 BLTTHS)
  // -------------------------------------------------------------------------
  if (
    input.intakeChoice === 'PROSECUTION_RECOMMENDATION' ||
    (input.senderType === 'CO_QUAN_NHA_NUOC' && combinedNorm.includes('kien nghi khoi to'))
  ) {
    const dl = deadlineFrom('NGUON_TIN_CHUYEN_NGAY');
    return {
      workflowBranch: 'PROSECUTION_RECOMMENDATION',
      caseKindLabel: 'Văn bản kiến nghị khởi tố (cơ quan nhà nước có thẩm quyền)',
      receivingAgency: 'CQĐT / Viện kiểm sát có thẩm quyền (phường chỉ ghi sổ văn bản đến & chuyển ngay)',
      resolvingAuthority: 'CQĐT có thẩm quyền (không cấp cho phường tư cách độc lập thụ lý)',
      signingAuthority: 'Cơ quan gửi văn bản / Thủ trưởng CQĐT tiếp nhận',
      legalBasis: 'Khoản 3 Điều 144, khoản 3 Điều 146 BLTTHS (VBHN 172/2026)',
      proposedAction: 'CHUYEN_NGAY_CQDT',
      deadlineSummary: dl.displayLabel,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: null,
      isImmediateAlert: true,
      requiresImmediateTransfer: true,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['CQĐT có thẩm quyền', 'VKS có thẩm quyền'],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: checkTransition2027Flag(receivedAt, null, false).message,
      warnings: [
        ...warnings,
        'Nếu văn bản gửi nhầm đến Công an cấp xã: ghi sổ văn bản đến, bảo toàn nguyên trạng, chuyển ngay CQĐT/VKS và lưu xác nhận giao nhận.',
      ],
      missingFields,
    };
  }

  // -------------------------------------------------------------------------
  // 3. Nhánh B: Việc liên quan đến cuộc thanh tra hoặc kết luận thanh tra (Điều 42 NĐ 273 & Điều 72-76 NĐ 216)
  // -------------------------------------------------------------------------
  if (input.intakeChoice === 'B' || input.inspectionSubKind) {
    const sub = input.inspectionSubKind;
    const agencyLabel = input.inspectionAgencyName?.trim() || 'Cơ quan thực hiện chức năng thanh tra có thẩm quyền';

    if (sub === 'TEAM_METHOD' || (!sub && (combinedNorm.includes('lich lam viec') || combinedNorm.includes('phuong phap') || combinedNorm.includes('thoi gian lam viec')))) {
      const dl = deadlineFrom('TT_DOAN_PP_5LV');
      return {
        workflowBranch: 'INSPECTION_TEAM_METHOD',
        caseKindLabel: 'Phản ánh về thời gian, nội dung, phương pháp làm việc của Đoàn thanh tra',
        receivingAgency: `Trưởng đoàn thanh tra (${agencyLabel})`,
        resolvingAuthority: 'Trưởng đoàn thanh tra (báo cáo người ra QĐ nếu vượt thẩm quyền)',
        signingAuthority: 'Trưởng đoàn thanh tra',
        legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72–76 Nghị định 216/2025/NĐ-CP',
        proposedAction: 'CHUYEN',
        deadlineSummary: dl.displayLabel,
        deadlineRuleCode: dl.ruleCode,
        dueAtIso: dl.dueAtIso,
        isImmediateAlert: false,
        requiresImmediateTransfer: false,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: ['Người gửi phản ánh', 'Người ra quyết định thanh tra (nếu vượt thẩm quyền)'],
        conflictExcludeTeamCode: null,
        excludeWardChiefAndDeputy: false,
        needsAuthorityReview: false,
        isLegacyReviewRequired,
        transition2027Notice: dl.transitionWarning,
        warnings,
        missingFields,
      };
    }

    if (sub === 'PROHIBITED_ACT' || (!sub && (combinedNorm.includes('hanh vi bi cam') || combinedNorm.includes('vi pham cua thanh vien') || combinedNorm.includes('truong doan vi pham')))) {
      const dl = deadlineFrom('TT_VI_PHAM_15N');
      return {
        workflowBranch: 'INSPECTION_PROHIBITED_ACT',
        caseKindLabel: 'Phản ánh hành vi bị cấm, vi phạm của Trưởng đoàn/thành viên Đoàn thanh tra',
        receivingAgency: `Người ra quyết định thanh tra (${agencyLabel})`,
        resolvingAuthority: 'Người ra quyết định thanh tra (nếu bản chất là tố cáo → chuyển luật tố cáo)',
        signingAuthority: 'Người ra quyết định thanh tra',
        legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72–76 Nghị định 216/2025/NĐ-CP',
        proposedAction: 'THU_LY',
        deadlineSummary: dl.displayLabel,
        deadlineRuleCode: dl.ruleCode,
        dueAtIso: dl.dueAtIso,
        isImmediateAlert: false,
        requiresImmediateTransfer: false,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: ['Người gửi', 'Cơ quan kiểm tra/giám sát Đoàn thanh tra'],
        conflictExcludeTeamCode: null,
        excludeWardChiefAndDeputy: false,
        needsAuthorityReview: false,
        isLegacyReviewRequired,
        transition2027Notice: dl.transitionWarning,
        warnings: [
          ...warnings,
          'Nếu nội dung có bản chất là tố cáo hành vi vi phạm pháp luật, chuyển sang quy trình giải quyết tố cáo.',
        ],
        missingFields,
      };
    }

    if (sub === 'CONCLUSION_CONTENT' || (!sub && combinedNorm.includes('ket luan thanh tra'))) {
      const dl = deadlineFrom('TT_KL_GQ_30N');
      return {
        workflowBranch: 'INSPECTION_CONCLUSION_REC',
        caseKindLabel: 'Kiến nghị về nội dung trong kết luận thanh tra',
        receivingAgency: `Thủ trưởng cơ quan thanh tra đã ban hành kết luận (${agencyLabel})`,
        resolvingAuthority: 'Thủ trưởng cơ quan thanh tra đã ban hành kết luận',
        signingAuthority: 'Thủ trưởng cơ quan thanh tra đã ban hành kết luận',
        legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72–76 Nghị định 216/2025/NĐ-CP',
        proposedAction: 'THU_LY',
        deadlineSummary: `Giải quyết: ${dl.displayLabel} (tách riêng hạn gửi kiến nghị 30 ngày kể từ ngày công bố kết luận)`,
        deadlineRuleCode: dl.ruleCode,
        dueAtIso: dl.dueAtIso,
        isImmediateAlert: false,
        requiresImmediateTransfer: false,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: ['Người kiến nghị'],
        conflictExcludeTeamCode: null,
        excludeWardChiefAndDeputy: false,
        needsAuthorityReview: false,
        isLegacyReviewRequired,
        transition2027Notice: dl.transitionWarning,
        warnings,
        missingFields,
      };
    }

    // Default for B: Khiếu nại quyết định, hành vi trong hoạt động thanh tra (Điều 72 NĐ 216)
    const dl = deadlineFrom('KN_THU_LY_7LV');
    return {
      workflowBranch: 'INSPECTION_COMPLAINT_ART72',
      caseKindLabel: 'Khiếu nại quyết định, hành vi trong hoạt động thanh tra',
      receivingAgency: `Thủ trưởng cơ quan thanh tra (${agencyLabel})`,
      resolvingAuthority: 'Thủ trưởng cơ quan thanh tra (Điều 72 Nghị định 216/2025/NĐ-CP)',
      signingAuthority: 'Thủ trưởng cơ quan thanh tra',
      legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72 Nghị định 216/2025/NĐ-CP',
      proposedAction: 'THU_LY',
      deadlineSummary: `Thụ lý: ${dl.displayLabel}`,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: dl.dueAtIso,
      isImmediateAlert: false,
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['Người khiếu nại'],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: dl.transitionWarning,
      warnings: [...warnings, 'Không tự động mở cuộc thanh tra từ đơn; nếu đề xuất thanh tra phải lập hồ sơ riêng theo Điều 4, 20, 22, 24 NĐ 273.'],
      missingFields,
    };
  }

  // -------------------------------------------------------------------------
  // 4. Đơn nhiều nội dung (Điều 20 TT 176) — vừa phản ánh hành chính vừa có tố giác kèm chứng cứ
  // -------------------------------------------------------------------------
  if (input.hasMultipleContents || hasMultiContentHint(input.title || '', input.content || '')) {
    const dlMulti = deadlineFrom('NHIEU_NOI_DUNG_5LV');
    const crimeDetected = input.hasCrimeIndicia || hasCrimeKeywordHint(combinedText);
    return {
      workflowBranch: 'CAND_MULTI_CONTENT',
      caseKindLabel: crimeDetected
        ? 'Đơn nhiều nội dung (có phần dấu hiệu tội phạm kèm chứng cứ)'
        : 'Đơn nhiều nội dung',
      receivingAgency: crimeDetected
        ? 'Trích sao chuyển ngay CQĐT (phần tội phạm) + Hướng dẫn tách đơn (phần còn lại)'
        : 'Đơn vị tiếp nhận (giữ nguyên bản gốc, tạo việc liên kết)',
      resolvingAuthority: crimeDetected
        ? 'Thủ trưởng đơn vị trích sao chuyển ngay CQĐT; từng phần còn lại giao đúng nơi có thẩm quyền'
        : 'Từng đầu mối theo từng nội dung tách riêng',
      signingAuthority: 'Thủ trưởng đơn vị ký phiếu trích sao/chuyển và phiếu hướng dẫn tách đơn (Mẫu 05)',
      legalBasis: 'Điều 20 Thông tư 176/2026/TT-BCA; Khoản 3 Điều 146 BLTTHS (nếu có dấu hiệu tội phạm)',
      proposedAction: crimeDetected ? 'CHUYEN_NGAY_CQDT' : 'TACH_DON_DIEU_20',
      deadlineSummary: crimeDetected
        ? `Phần tội phạm: NGAY (tức thời) | Hướng dẫn tách đơn: ${dlMulti.displayLabel}`
        : `Hướng dẫn tách đơn: ${dlMulti.displayLabel}`,
      deadlineRuleCode: crimeDetected ? 'NGUON_TIN_CHUYEN_NGAY' : dlMulti.ruleCode,
      dueAtIso: dlMulti.dueAtIso,
      isImmediateAlert: crimeDetected,
      requiresImmediateTransfer: crimeDetected,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: true,
      noticeRecipients: ['Người gửi đơn (Phiếu hướng dẫn Mẫu 05)', ...(crimeDetected ? ['CQĐT có thẩm quyền (bản trích sao + chứng cứ)'] : [])],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: checkTransition2027Flag(receivedAt, dlMulti.dueAtIso, false).message,
      warnings: [
        ...warnings,
        ...(crimeDetected
          ? ['PHẢI trích sao phần có dấu hiệu tội phạm và chuyển ngay CQĐT có thẩm quyền; KHÔNG chờ công dân viết lại đơn hay giải quyết xong phần thái độ/hành chính.']
          : []),
      ],
      missingFields,
    };
  }

  // -------------------------------------------------------------------------
  // 5. Nhánh C: Tố giác, báo tin về tội phạm (kể cả cá nhân tự ghi "Kiến nghị khởi tố")
  // -------------------------------------------------------------------------
  if (
    input.intakeChoice === 'C' ||
    input.hasCrimeIndicia ||
    (input.senderType !== 'CO_QUAN_NHA_NUOC' && hasCrimeKeywordHint(combinedText))
  ) {
    const dl = deadlineFrom('NGUON_TIN_CHUYEN_NGAY');
    const individualWroteKienNghi =
      input.senderType !== 'CO_QUAN_NHA_NUOC' && combinedNorm.includes('kien nghi khoi to');
    return {
      workflowBranch: 'CRIME_SOURCE',
      caseKindLabel: individualWroteKienNghi
        ? 'Tố giác / tin báo về tội phạm (cá nhân ghi tiêu đề "Kiến nghị khởi tố" — phân loại theo nội dung)'
        : 'Tố giác, báo tin về tội phạm',
      receivingAgency: 'Sổ nguồn tin về tội phạm (tách riêng) → Chuyển ngay CQĐT có thẩm quyền',
      resolvingAuthority: 'Cơ quan CSĐT / CQĐT có thẩm quyền (phường chỉ tiếp nhận, lập biên bản, xác minh sơ bộ và chuyển ngay)',
      signingAuthority: 'Trực ban / Thủ trưởng đơn vị chuyển giao (chỉ mở quyền tố tụng khi đủ 4 điều kiện khoản 1a Điều 37 & Điều 6 TTLT 04/2025)',
      legalBasis: 'Điều 36, 37, 144–149 BLTTHS (VBHN 172/2026); Điều 6 TTLT 04/2025/TTLT-BCA-VKSNDTC-TANDTC',
      proposedAction: 'CHUYEN_NGAY_CQDT',
      deadlineSummary: dl.displayLabel,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: null,
      isImmediateAlert: true,
      requiresImmediateTransfer: true,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['CQĐT có thẩm quyền', 'Lãnh đạo trực (cảnh báo song song)'],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: checkTransition2027Flag(receivedAt, null, false).message,
      warnings: [
        ...warnings,
        ...(individualWroteKienNghi
          ? ['Cá nhân viết "đề nghị/kiến nghị khởi tố" vẫn được phân loại theo nội dung là tố giác hoặc tin báo về tội phạm; không yêu cầu đổi tiêu đề.']
          : []),
        'Không áp điều kiện đăng nhập, chữ ký, CCCD hay đủ chứng cứ để chặn ghi nhận nguồn tin tội phạm. Không chờ chuỗi duyệt tuần tự mới báo/chuyển.',
      ],
      missingFields,
    };
  }

  // -------------------------------------------------------------------------
  // 6. Nhánh A: Đơn trong CAND (TT 176, TT 172, NĐ 22/2019 sửa bởi NĐ 224/2025)
  // -------------------------------------------------------------------------
  const pType = norm(input.petitionType || input.subtype || '');

  // 6a. Ngoài thẩm quyền CAND
  if (input.isOutsideCand) {
    const dl = deadlineFrom('TC_CHUYEN_5LV');
    return {
      workflowBranch: 'OUTSIDE_CAND',
      caseKindLabel: 'Đơn ngoài thẩm quyền giải quyết của CAND',
      receivingAgency: 'Bộ phận tiếp nhận (lập phiếu hướng dẫn và trả lại tài liệu)',
      resolvingAuthority: 'Cơ quan ngoài CAND (theo hướng dẫn)',
      signingAuthority: 'Thủ trưởng đơn vị tiếp nhận (ký Phiếu hướng dẫn Mẫu 04)',
      legalBasis: 'Điều 10–11 Thông tư 176/2026/TT-BCA',
      proposedAction: 'HUONG_DAN',
      deadlineSummary: dl.displayLabel,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: dl.dueAtIso,
      isImmediateAlert: false,
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['Người gửi đơn (kèm trả tài liệu)', ...(input.isReferringSpecialAgency ? ['Cơ quan chuyển đơn (phúc đáp)'] : [])],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: dl.transitionWarning,
      warnings,
      missingFields,
    };
  }

  // 6b. Kiến nghị về quy định hành chính thuộc chức năng QLNN của Bộ (loại khỏi luồng chung TT 176)
  if (input.isPolicyRecommendation) {
    return {
      workflowBranch: 'CAND_POLICY_SEPARATE',
      caseKindLabel: 'Kiến nghị về quy định hành chính thuộc chức năng QLNN của Bộ Công an',
      receivingAgency: 'Cơ chế góp ý/kiến nghị quy định hành chính riêng (ngoài luồng chung TT 176)',
      resolvingAuthority: 'Cơ quan chuyên môn soạn thảo/quản lý quy định hành chính',
      signingAuthority: 'Thủ trưởng cơ quan được giao xử lý theo cơ chế riêng',
      legalBasis: 'Phân tách phạm vi Thông tư 176/2026/TT-BCA',
      proposedAction: 'CHUYEN',
      deadlineSummary: 'Theo cơ chế xử lý kiến nghị quy định hành chính riêng',
      deadlineRuleCode: 'POLICY_SEPARATE',
      dueAtIso: null,
      isImmediateAlert: false,
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['Đầu mối xử lý kiến nghị quy định hành chính'],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: true,
      isLegacyReviewRequired,
      transition2027Notice: null,
      warnings,
      missingFields,
    };
  }

  // 6c. Khiếu nại/tố cáo tố tụng hình sự, tạm giữ/tạm giam, đặc xá
  if (input.isCriminalProcedureComplaint) {
    return {
      workflowBranch: 'CAND_CRIMINAL_PROC_COMPLAINT',
      caseKindLabel: 'Khiếu nại, tố cáo về tố tụng hình sự / thi hành án / tạm giữ, tạm giam / đặc xá',
      receivingAgency: 'Nhánh chuyên ngành tố tụng / tạm giữ, tạm giam / đặc xá',
      resolvingAuthority: 'Thủ trưởng cơ quan có thẩm quyền chuyên ngành (kiểm tra tư cách người thực hiện tại thời điểm phát sinh hành vi)',
      signingAuthority: 'Thủ trưởng cơ quan chuyên ngành',
      legalBasis: 'Pháp luật chuyên ngành tố tụng hình sự, thi hành án hình sự, đặc xá',
      proposedAction: 'CHUYEN',
      deadlineSummary: 'Cần xác định theo thủ tục chuyên ngành',
      deadlineRuleCode: 'CRIMINAL_PROC_SPECIAL',
      dueAtIso: null,
      isImmediateAlert: false,
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['Người gửi', 'Cơ quan chuyên ngành'],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: true,
      isLegacyReviewRequired,
      transition2027Notice: checkTransition2027Flag(receivedAt, null, false).message,
      warnings,
      missingFields,
    };
  }

  // 6d. Khiếu nại kỷ luật (bảng Điều 6 TT 172 riêng)
  if (input.isDisciplinaryComplaint || combinedNorm.includes('khieu nai ky luat')) {
    const dl = deadlineFrom('KN_THU_LY_7LV');
    return {
      workflowBranch: 'CAND_DISCIPLINARY_COMPLAINT',
      caseKindLabel: 'Khiếu nại quyết định kỷ luật trong CAND',
      receivingAgency: 'Nhánh khiếu nại kỷ luật (Điều 6 Thông tư 172/2026/TT-BCA)',
      resolvingAuthority: 'Thủ trưởng có thẩm quyền theo bảng Điều 6 TT 172 (căn cứ đối tượng và người ban hành)',
      signingAuthority: 'Thủ trưởng có thẩm quyền theo Điều 6 TT 172',
      legalBasis: 'Điều 6, khoản 1 Điều 7 Thông tư 172/2026/TT-BCA',
      proposedAction: input.isWrongCandUnit ? 'CHUYEN' : 'THU_LY',
      deadlineSummary: `Thụ lý: ${dl.displayLabel}`,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: dl.dueAtIso,
      isImmediateAlert: false,
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['Người khiếu nại', ...(input.isWrongCandUnit ? ['Nơi chuyển', 'Thanh tra Công an cùng cấp (nếu có)'] : [])],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: dl.transitionWarning,
      warnings,
      missingFields,
    };
  }

  // 6e. Khiếu nại quyết định, hành vi hành chính (Điều 5 TT 172)
  if (pType.includes('khieu nai') || combinedNorm.includes('khieu nai')) {
    const dl = deadlineFrom('KN_THU_LY_7LV');
    const instance = input.complaintInstance ?? (input.hasFirstInstanceDecision ? 2 : 1);

    if (instance >= 3) {
      return {
        workflowBranch: 'CAND_ADMIN_COMPLAINT',
        caseKindLabel: 'Khiếu nại hành chính (không tồn tại cấp giải quyết thứ ba)',
        receivingAgency: 'Cần kiểm tra lại quyết định lần hai (không sinh cấp thứ ba)',
        resolvingAuthority: 'Không có cấp giải quyết khiếu nại lần ba theo luật định',
        signingAuthority: 'Hướng dẫn công dân quyền khởi kiện hành chính nếu có căn cứ',
        legalBasis: 'Điều 5 Thông tư 172/2026/TT-BCA; Luật Khiếu nại',
        proposedAction: 'HUONG_DAN',
        deadlineSummary: 'Không phát sinh hạn khiếu nại lần 3',
        deadlineRuleCode: 'NO_THIRD_INSTANCE',
        dueAtIso: null,
        isImmediateAlert: false,
        requiresImmediateTransfer: false,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: ['Người khiếu nại'],
        conflictExcludeTeamCode: null,
        excludeWardChiefAndDeputy: false,
        needsAuthorityReview: true,
        isLegacyReviewRequired,
        transition2027Notice: null,
        warnings: [...warnings, 'Hệ thống KHÔNG sinh cấp giải quyết khiếu nại hành chính thứ ba.'],
        missingFields,
      };
    }

    if (instance === 2) {
      if (!input.hasFirstInstanceDecision) {
        missingFields.push('Số/ngày quyết định giải quyết khiếu nại lần đầu hoặc căn cứ hết thời hạn giải quyết lần đầu');
      }
      return {
        workflowBranch: 'CAND_ADMIN_COMPLAINT',
        caseKindLabel: 'Khiếu nại hành chính lần hai (sau lần đầu của Trưởng Công an phường)',
        receivingAgency: 'Công an Thành phố Hồ Chí Minh (Thanh tra CA TP.HCM tham mưu)',
        resolvingAuthority: 'Giám đốc Công an Thành phố Hồ Chí Minh',
        signingAuthority: 'Giám đốc Công an Thành phố Hồ Chí Minh',
        legalBasis: 'Khoản 3 Điều 5, khoản 1 Điều 7 Thông tư 172/2026/TT-BCA',
        proposedAction: input.hasFirstInstanceDecision ? 'THU_LY' : 'CAN_XAC_DINH_THAM_QUYEN',
        deadlineSummary: `Thụ lý lần hai: ${dl.displayLabel}`,
        deadlineRuleCode: dl.ruleCode,
        dueAtIso: dl.dueAtIso,
        isImmediateAlert: false,
        requiresImmediateTransfer: false,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: ['Người khiếu nại', 'Giám đốc Công an TP.HCM'],
        conflictExcludeTeamCode: null,
        excludeWardChiefAndDeputy: false,
        needsAuthorityReview: !input.hasFirstInstanceDecision,
        isLegacyReviewRequired,
        transition2027Notice: dl.transitionWarning,
        warnings,
        missingFields,
      };
    }

    // Lần đầu: Trưởng CA phường giải quyết lần đầu đối với QĐ/hành vi của chính mình và CBCS trực tiếp quản lý!
    return {
      workflowBranch: 'CAND_ADMIN_COMPLAINT',
      caseKindLabel: 'Khiếu nại hành chính lần đầu',
      receivingAgency: input.isWrongCandUnit ? 'Chuyển đúng Thủ trưởng có thẩm quyền' : 'Công an phường Tân Định',
      resolvingAuthority: input.isWrongCandUnit
        ? 'Thủ trưởng đơn vị có thẩm quyền trong CAND'
        : 'Trưởng Công an phường Tân Định (kể cả khiếu nại QĐ hành chính của chính Trưởng CA phường)',
      signingAuthority: input.isWrongCandUnit ? 'Thủ trưởng có thẩm quyền' : 'Trưởng Công an phường Tân Định',
      legalBasis: 'Khoản 1 Điều 5, khoản 1 Điều 7 Thông tư 172/2026/TT-BCA',
      proposedAction: input.isWrongCandUnit ? 'CHUYEN' : 'THU_LY',
      deadlineSummary: `Thụ lý: ${dl.displayLabel}`,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: dl.dueAtIso,
      isImmediateAlert: false,
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: [
        'Người khiếu nại',
        ...(input.isWrongCandUnit ? ['Nơi chuyển đơn', 'Thanh tra Công an cùng cấp (nếu có)'] : []),
      ],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false, // QUAN TRỌNG: Không tước thẩm quyền giải quyết khiếu nại lần đầu của Trưởng CA phường!
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: dl.transitionWarning,
      warnings,
      missingFields,
    };
  }

  // 6f. Tố cáo (Điều 5 NĐ 22/2019 sửa bởi NĐ 224/2025; Điều 12, 15 TT 176)
  if (pType.includes('to cao') || combinedNorm.includes('to cao')) {
    // Tố cáo nặc danh rõ người vi phạm + tài liệu cụ thể -> Điều 15 TT 176
    if (input.isAnonymous && input.hasConcreteEvidence) {
      return {
        workflowBranch: 'CAND_ANONYMOUS_ARTICLE_15',
        caseKindLabel: 'Thông tin tố cáo không rõ họ tên nhưng rõ người vi phạm, có tài liệu cụ thể',
        receivingAgency: 'Đầu mối tiếp nhận để trình Thủ trưởng xem xét kiểm tra theo Điều 15',
        resolvingAuthority: 'Thủ trưởng cơ quan có thẩm quyền xem xét quyết định kiểm tra, thanh tra',
        signingAuthority: 'Thủ trưởng cơ quan có thẩm quyền',
        legalBasis: 'Điều 15 Thông tư 176/2026/TT-BCA',
        proposedAction: 'XEM_XET_KIEM_TRA_DIEU_15',
        deadlineSummary: 'Không tự thụ lý như tố cáo đủ điều kiện; trình xem xét kiểm tra',
        deadlineRuleCode: 'DIEU_15_XEM_XET',
        dueAtIso: null,
        isImmediateAlert: false,
        requiresImmediateTransfer: false,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: ['Thủ trưởng có thẩm quyền'],
        conflictExcludeTeamCode: detectAccusedTeamCode(input.relatedParty || '', input.title || ''),
        excludeWardChiefAndDeputy: false,
        needsAuthorityReview: false,
        isLegacyReviewRequired,
        transition2027Notice: null,
        warnings: [...warnings, 'Không tự thụ lý như tố cáo đủ điều kiện; bảo vệ thông tin nguồn cung cấp.'],
        missingFields,
      };
    }

    const commander = mentionsWardCommander(input.relatedParty || '', input.title || '');
    const accusedTeam = detectAccusedTeamCode(input.relatedParty || '', input.title || '');

    // Tố cáo Giám đốc / Phó Giám đốc CA tỉnh, Cục trưởng / Phó Cục trưởng -> Bộ trưởng
    if (
      combinedNorm.includes('giam doc cong an') ||
      combinedNorm.includes('pho giam doc cong an') ||
      combinedNorm.includes('cuc truong') ||
      combinedNorm.includes('pho cuc truong')
    ) {
      const dl = deadlineFrom('TC_CHUYEN_5LV');
      return {
        workflowBranch: 'CAND_DENUNCIATION_DUTY',
        caseKindLabel: 'Tố cáo công vụ lãnh đạo cấp tỉnh/thành phố hoặc cấp Cục',
        receivingAgency: 'Thanh tra Bộ Công an (đầu mối tham mưu trình Bộ trưởng)',
        resolvingAuthority: 'Bộ trưởng Bộ Công an',
        signingAuthority: 'Bộ trưởng Bộ Công an',
        legalBasis: 'Điều 5 Nghị định 22/2019/NĐ-CP (sửa đổi bởi Nghị định 224/2025/NĐ-CP); Điều 12 TT 176/2026/TT-BCA',
        proposedAction: 'CHUYEN',
        deadlineSummary: `Chuyển đơn: ${dl.displayLabel}`,
        deadlineRuleCode: dl.ruleCode,
        dueAtIso: dl.dueAtIso,
        isImmediateAlert: false,
        requiresImmediateTransfer: true,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: ['Người tố cáo', 'Thanh tra Bộ Công an'],
        conflictExcludeTeamCode: null,
        excludeWardChiefAndDeputy: true,
        needsAuthorityReview: false,
        isLegacyReviewRequired,
        transition2027Notice: dl.transitionWarning,
        warnings,
        missingFields,
      };
    }

    // Tố cáo Trưởng / Phó Trưởng CA phường hoặc đơn vị phường -> Giám đốc CA TP.HCM (KHÔNG cần người bị tố cáo duyệt!)
    if (commander.isChief || commander.isDeputy || commander.isWardUnit) {
      const dl = deadlineFrom('TC_CHUYEN_5LV');
      return {
        workflowBranch: 'CAND_DENUNCIATION_DUTY',
        caseKindLabel: 'Tố cáo công vụ Trưởng/Phó Trưởng Công an phường hoặc đơn vị phường',
        receivingAgency: 'Thanh tra Công an TP.HCM (đầu mối trình Giám đốc Công an TP.HCM)',
        resolvingAuthority: 'Giám đốc Công an Thành phố Hồ Chí Minh',
        signingAuthority: 'Giám đốc Công an Thành phố Hồ Chí Minh',
        legalBasis: 'Điều 5 Nghị định 22/2019/NĐ-CP (sửa đổi bởi Nghị định 224/2025/NĐ-CP); điểm b khoản 1 Điều 12 TT 176/2026/TT-BCA',
        proposedAction: 'CHUYEN',
        deadlineSummary: `Chuyển đơn: ${dl.displayLabel}`,
        deadlineRuleCode: dl.ruleCode,
        dueAtIso: dl.dueAtIso,
        isImmediateAlert: false,
        requiresImmediateTransfer: true,
        createDualCqdtVksTasks: false,
        createSplitPetitionTasks: false,
        noticeRecipients: [
          'Người tố cáo (thông báo bằng văn bản)',
          'Thanh tra Công an TP.HCM (cùng cấp với đơn vị có thẩm quyền giải quyết)',
        ],
        conflictExcludeTeamCode: null,
        excludeWardChiefAndDeputy: true,
        needsAuthorityReview: false,
        isLegacyReviewRequired,
        transition2027Notice: dl.transitionWarning,
        warnings: [
          ...warnings,
          'Tuyệt đối KHÔNG cần Trưởng/Phó Trưởng Công an phường bị tố cáo duyệt chuyển; khóa quyền xem/nhận thông báo của người bị tố cáo.',
        ],
        missingFields,
      };
    }

    // Tố cáo cán bộ / tổ thuộc phường -> Trưởng CA phường, loại trừ cán bộ/tổ bị tố cáo
    const dl = input.isWrongCandUnit ? deadlineFrom('TC_CHUYEN_5LV') : deadlineFrom('KN_THU_LY_7LV');
    return {
      workflowBranch: 'CAND_DENUNCIATION_DUTY',
      caseKindLabel: accusedTeam
        ? `Tố cáo công vụ đối với tổ công tác (${accusedTeam})`
        : 'Tố cáo công vụ đối với cán bộ thuộc quyền trực tiếp',
      receivingAgency: 'Công an phường Tân Định (bỏ qua khay của tổ/người bị tố cáo)',
      resolvingAuthority: 'Trưởng Công an phường Tân Định',
      signingAuthority: 'Trưởng Công an phường Tân Định',
      legalBasis: 'Điều 5 Nghị định 22/2019/NĐ-CP (sửa đổi bởi Nghị định 224/2025/NĐ-CP)',
      proposedAction: input.isWrongCandUnit ? 'CHUYEN' : 'THU_LY',
      deadlineSummary: input.isWrongCandUnit
        ? `Chuyển đơn: ${dl.displayLabel}`
        : `Xem xét thụ lý: ${dl.displayLabel}`,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: dl.dueAtIso,
      isImmediateAlert: false,
      requiresImmediateTransfer: Boolean(input.isWrongCandUnit),
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: [
        'Người tố cáo',
        ...(input.isWrongCandUnit ? ['Thanh tra Công an cùng cấp với đơn vị có thẩm quyền'] : []),
      ],
      conflictExcludeTeamCode: accusedTeam,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: false,
      isLegacyReviewRequired,
      transition2027Notice: dl.transitionWarning,
      warnings: [
        ...warnings,
        'Loại trừ hoàn toàn cán bộ/tổ bị tố cáo khỏi phân công, quyền xem hồ sơ, tệp đính kèm, tìm kiếm, thông báo và báo cáo.',
      ],
      missingFields,
    };
  }

  // 6g. "Tôi chưa rõ loại việc"
  if (input.intakeChoice === 'UNKNOWN') {
    const dl = deadlineFrom('PA_KN_30LV');
    return {
      workflowBranch: 'NEEDS_AUTHORITY_REVIEW',
      caseKindLabel: 'Chưa rõ loại việc — Cần cán bộ tiếp nhận phân loại & xác định thẩm quyền',
      receivingAgency: 'Khay Chờ xác định thẩm quyền',
      resolvingAuthority: 'Cần xác định thẩm quyền',
      signingAuthority: 'Chưa gán người ký',
      legalBasis: 'Điều 6–25 Thông tư 176/2026/TT-BCA',
      proposedAction: 'CAN_XAC_DINH_THAM_QUYEN',
      deadlineSummary: `Theo dõi tạm tính: ${dl.displayLabel} (sẽ điều chỉnh đúng quy tắc sau khi phân loại)`,
      deadlineRuleCode: dl.ruleCode,
      dueAtIso: dl.dueAtIso,
      isImmediateAlert: Boolean(input.isUrgent),
      requiresImmediateTransfer: false,
      createDualCqdtVksTasks: false,
      createSplitPetitionTasks: false,
      noticeRecipients: ['Cán bộ tiếp nhận'],
      conflictExcludeTeamCode: null,
      excludeWardChiefAndDeputy: false,
      needsAuthorityReview: true,
      isLegacyReviewRequired,
      transition2027Notice: dl.transitionWarning,
      warnings,
      missingFields: ['Cán bộ tiếp nhận xác định bản chất nội dung, cơ quan giải quyết và người có thẩm quyền'],
    };
  }

  // 6h. Mặc định: Phản ánh, kiến nghị thông thường trong CAND
  const dlPa = deadlineFrom('PA_KN_30LV');
  const dlReply = input.isReferringSpecialAgency
    ? deadlineFrom('PHUC_DAP_QH_7LV')
    : null;
  return {
    workflowBranch: 'CAND_PETITION',
    caseKindLabel: pType.includes('kien nghi')
      ? 'Kiến nghị cải tiến, quy trình phục vụ trong CAND'
      : 'Phản ánh về thái độ, hướng dẫn thủ tục, phục vụ nhân dân',
    receivingAgency: 'Công an phường Tân Định (chuyển đúng tổ/bộ phận phụ trách)',
    resolvingAuthority: 'Trưởng Công an phường Tân Định',
    signingAuthority: 'Trưởng Công an phường Tân Định (hoặc Phó Trưởng được ủy quyền hợp lệ)',
    legalBasis: 'Khoản 2 Điều 21 Thông tư 176/2026/TT-BCA',
    proposedAction: 'THU_LY',
    deadlineSummary: dlReply
      ? `Giải quyết: ${dlPa.displayLabel} | Phúc đáp nơi chuyển đặc biệt: ${dlReply.displayLabel}`
      : `Giải quyết: ${dlPa.displayLabel}`,
    deadlineRuleCode: dlPa.ruleCode,
    dueAtIso: dlPa.dueAtIso,
    isImmediateAlert: Boolean(input.isUrgent),
    requiresImmediateTransfer: false,
    createDualCqdtVksTasks: false,
    createSplitPetitionTasks: false,
    noticeRecipients: [
      'Người gửi phản ánh/kiến nghị',
      ...(input.isReferringSpecialAgency ? ['Cơ quan Quốc hội / ĐBQH / ĐB HĐND / Ban TCD (07 ngày làm việc sau kết quả)'] : []),
    ],
    conflictExcludeTeamCode: null,
    excludeWardChiefAndDeputy: false,
    needsAuthorityReview: false,
    isLegacyReviewRequired,
    transition2027Notice: dlPa.transitionWarning,
    warnings,
    missingFields,
  };
}

// ---------------------------------------------------------------------------
// Cổng kiểm tra quyền giải quyết nguồn tin theo tố tụng (BLTTHS khoản 1a Điều 37 & Điều 6 TTLT 04/2025)
// ---------------------------------------------------------------------------

export interface ProceduralGateCheckInput {
  delegation: ProceduralDelegationRecord | null;
  crimeSeverity: 'IT_NGHIEM_TRONG' | 'NGHIEM_TRONG' | 'RAT_NGHIEM_TRONG' | 'DAC_BIET_NGHIEM_TRONG' | 'CHUA_RO';
  isMultiCommune?: boolean;
  requestedAction: 'SINGLE_ACTIVITY' | 'FULL_RESOLUTION' | 'SPECIAL_INVESTIGATIVE_MEASURE';
  usingWardSeal?: boolean;
  nowIso?: string;
}

export interface ProceduralGateCheckResult {
  allowed: boolean;
  checks: {
    hasValidGradeAndPosition: boolean;
    hasValidCrimeSeverityAndArea: boolean;
    hasActiveScopeDocument: boolean;
    hasValidSigningFormatAndLimits: boolean;
  };
  blockedReasons: string[];
  vksNoticeRequired: boolean;
  fallbackGuidance: string;
}

export function evaluateProceduralDelegation(
  input: ProceduralGateCheckInput
): ProceduralGateCheckResult {
  const blockedReasons: string[] = [];
  const d = input.delegation;
  const nowMs = Date.parse(input.nowIso || new Date().toISOString());

  if (!d) {
    return {
      allowed: false,
      checks: {
        hasValidGradeAndPosition: false,
        hasValidCrimeSeverityAndArea: false,
        hasActiveScopeDocument: false,
        hasValidSigningFormatAndLimits: false,
      },
      blockedReasons: [
        'Chưa có văn bản ủy quyền/phân công tố tụng hợp lệ từ Thủ trưởng Cơ quan CSĐT Công an cấp tỉnh. Chức vụ Trưởng/Phó CA phường hoặc cán bộ Tổ PCTP không tự có quyền ra quyết định tố tụng.',
      ],
      vksNoticeRequired: false,
      fallbackGuidance: 'Vẫn cho phép tiếp nhận, lập biên bản, báo ngay và chuyển ngay CQĐT có thẩm quyền.',
    };
  }

  // (a) Ngạch & Chức vụ: Điều tra viên trung cấp/cao cấp là Trưởng CA xã, hoặc Phó Trưởng CHỈ khi có căn cứ Trưởng vắng mặt / chưa có Trưởng đủ ngạch
  const validGrade =
    d.investigatorGrade === 'DIEU_TRA_VIEN_TRUNG_CAP' ||
    d.investigatorGrade === 'DIEU_TRA_VIEN_CAO_CAP';
  const validPosition =
    d.positionAtWard === 'TRUONG_CA_XA' ||
    (d.positionAtWard === 'PHO_TRUONG_CA_XA' && Boolean(d.chiefUnavailableBasis && d.chiefUnavailableBasis.trim().length >= 5));

  const hasValidGradeAndPosition = validGrade && validPosition;
  if (!validGrade) {
    blockedReasons.push('Không đủ ngạch Điều tra viên trung cấp hoặc cao cấp theo khoản 1a Điều 37 BLTTHS.');
  }
  if (d.positionAtWard === 'PHO_TRUONG_CA_XA' && (!d.chiefUnavailableBasis || d.chiefUnavailableBasis.trim().length < 5)) {
    blockedReasons.push('Phó Trưởng CA cấp xã đủ ngạch chỉ được xét khi có căn cứ lưu hồ sơ chứng minh Trưởng đủ ngạch vắng mặt hoặc đơn vị chưa có Trưởng đủ ngạch.');
  }
  if (d.positionAtWard === 'KHAC') {
    blockedReasons.push('Cán bộ không phải Trưởng/Phó Trưởng CA cấp xã không đủ tư cách theo khoản 1a Điều 37 BLTTHS.');
  }

  // (b) Tính chất vụ việc & địa bàn
  const allowedSeverities = (d.allowedCrimeSeverity || '').split(',').map((s) => s.trim());
  const isAllowedSeverity =
    (input.crimeSeverity === 'IT_NGHIEM_TRONG' || input.crimeSeverity === 'NGHIEM_TRONG') &&
    allowedSeverities.includes(input.crimeSeverity);
  const multiCommuneOk = !input.isMultiCommune || Boolean(d.multiCommuneAssignmentNo && d.multiCommuneAssignmentNo.trim());
  const hasValidCrimeSeverityAndArea = isAllowedSeverity && multiCommuneOk;
  if (input.crimeSeverity === 'CHUA_RO') {
    blockedReasons.push('Chưa rõ tính chất tội phạm — phải báo CQĐT, không tự xếp loại bằng từ khóa.');
  } else if (!isAllowedSeverity) {
    blockedReasons.push(`Tính chất vụ việc (${input.crimeSeverity}) vượt phạm vi cho phép (chỉ ít nghiêm trọng hoặc nghiêm trọng thuộc văn bản phân công).`);
  }
  if (!multiCommuneOk) {
    blockedReasons.push('Vụ việc liên quan nhiều xã phải có văn bản phân công hợp lệ theo khoản 6 Điều 6 TTLT 04/2025.');
  }

  // (c) Văn bản, người giao, phạm vi, thời điểm còn hiệu lực
  const effFromMs = Date.parse(d.effectiveFrom);
  const effToMs = d.effectiveTo ? Date.parse(d.effectiveTo) : null;
  const dateActive =
    d.isActive &&
    Number.isFinite(effFromMs) &&
    nowMs >= effFromMs &&
    (effToMs === null || (Number.isFinite(effToMs) && nowMs <= effToMs));

  const scopeMatches =
    input.requestedAction === 'SINGLE_ACTIVITY'
      ? true
      : input.requestedAction === 'FULL_RESOLUTION'
      ? d.scopeType === 'PHAN_CONG_THU_LY_GIAI_QUYET'
      : false;

  const issuerOk =
    norm(d.issuedByTitle).includes('thu truong co quan csdt') ||
    norm(d.issuedByTitle).includes('pho thu truong');

  const hasActiveScopeDocument = Boolean(d.delegationDocNo) && dateActive && scopeMatches && issuerOk;
  if (!dateActive) {
    blockedReasons.push('Văn bản ủy quyền/phân công tố tụng đã hết hiệu lực hoặc bị thu hồi.');
  }
  if (input.requestedAction === 'FULL_RESOLUTION' && d.scopeType === 'UY_QUYEN_TUNG_HOAT_DONG') {
    blockedReasons.push('Ủy quyền thực hiện từng hoạt động (khoản 2) KHÔNG mở quyền thụ lý, giải quyết toàn bộ nguồn tin (khoản 4).');
  }
  if (!issuerOk) {
    blockedReasons.push('Văn bản phân công/ủy quyền phải do Thủ trưởng hoặc Phó Thủ trưởng được ủy quyền của Cơ quan CSĐT Công an cấp tỉnh ban hành.');
  }

  // (d) Thể thức ký & cấm biện pháp điều tra tố tụng đặc biệt
  const hasValidSigningFormatAndLimits =
    input.requestedAction !== 'SPECIAL_INVESTIGATIVE_MEASURE' && !input.usingWardSeal;
  if (input.requestedAction === 'SPECIAL_INVESTIGATIVE_MEASURE') {
    blockedReasons.push('Không mở quyền quyết định áp dụng, thay đổi, hủy bỏ biện pháp điều tra tố tụng đặc biệt tại Công an cấp xã.');
  }
  if (input.usingWardSeal) {
    blockedReasons.push('Thể thức ký phải gắn với Cơ quan CSĐT Công an cấp tỉnh theo khoản 7; không dùng con dấu phường thay thế.');
  }

  return {
    allowed:
      hasValidGradeAndPosition &&
      hasValidCrimeSeverityAndArea &&
      hasActiveScopeDocument &&
      hasValidSigningFormatAndLimits,
    checks: {
      hasValidGradeAndPosition,
      hasValidCrimeSeverityAndArea,
      hasActiveScopeDocument,
      hasValidSigningFormatAndLimits,
    },
    blockedReasons,
    vksNoticeRequired: d.scopeType === 'UY_QUYEN_TUNG_HOAT_DONG' && !d.vksNotifiedAt,
    fallbackGuidance:
      blockedReasons.length > 0
        ? 'Thao tác tố tụng vượt quyền đã bị khóa trên máy chủ. Vẫn tiếp nhận, lập biên bản, báo ngay và chuyển ngay CQĐT có thẩm quyền.'
        : 'Đủ đồng thời 4 điều kiện theo khoản 1a Điều 37 BLTTHS và Điều 6 TTLT 04/2025.',
  };
}

/**
 * Kiểm tra loại trừ xung đột lợi ích chặt chẽ cho hồ sơ Tố cáo:
 * - Người bị tố cáo KHÔNG được xem, tìm kiếm, nhận thông báo hoặc xử lý tố cáo về mình.
 * - Cả tổ bị tố cáo -> bỏ qua khay tổ đó.
 * - KHÔNG áp máy móc cho Khiếu nại hành chính lần đầu (Trưởng CA phường vẫn giải quyết lần đầu QĐ của mình).
 */
export function isExcludedByConflictOfInterest(
  user: {
    id: string;
    fullName: string;
    username: string;
    roleCode: RoleCode;
    workTeamCode?: string | null;
    positionTitle?: string | null;
  },
  caseRow: Pick<CaseRecord, 'petitionType' | 'relatedParty' | 'title'> & {
    workflowBranch?: string | null;
    conflictExcludeTeamCode?: string | null;
    excludeWardChiefAndDeputy?: boolean;
  }
): { excluded: boolean; reason: string | null } {
  const isDenunciation =
    norm(caseRow.petitionType).includes('to cao') ||
    caseRow.workflowBranch === 'CAND_DENUNCIATION_DUTY' ||
    caseRow.workflowBranch === 'CAND_DENUNCIATION_ANTT' ||
    caseRow.workflowBranch === 'CAND_ANONYMOUS_ARTICLE_15';

  if (!isDenunciation) {
    return { excluded: false, reason: null };
  }

  const relatedNorm = norm(`${caseRow.relatedParty || ''} ${caseRow.title || ''}`);
  const fullNameNorm = norm(user.fullName);
  const usernameNorm = norm(user.username);

  if (
    (fullNameNorm.length >= 5 && relatedNorm.includes(fullNameNorm)) ||
    (usernameNorm.length >= 4 && relatedNorm.includes(usernameNorm))
  ) {
    return {
      excluded: true,
      reason: 'Bạn là đối tượng được nêu trong đơn tố cáo nên bị loại khỏi quyền truy cập, thông báo và xử lý hồ sơ này.',
    };
  }

  const accusedTeam =
    caseRow.conflictExcludeTeamCode || detectAccusedTeamCode(caseRow.relatedParty || '', caseRow.title || '');
  if (accusedTeam && user.workTeamCode === accusedTeam) {
    return {
      excluded: true,
      reason: 'Tổ công tác của bạn là đối tượng liên quan trực tiếp trong đơn tố cáo; hồ sơ bỏ qua khay tổ để đảm bảo khách quan.',
    };
  }

  const cmd = mentionsWardCommander(caseRow.relatedParty || '', caseRow.title || '');
  const posNorm = norm(user.positionTitle || '');
  if (
    (caseRow.excludeWardChiefAndDeputy || cmd.isChief || cmd.isDeputy || cmd.isWardUnit) &&
    (posNorm.includes('truong cong an cap xa') || posNorm.includes('pho truong cong an cap xa'))
  ) {
    if (cmd.isWardUnit || (cmd.isChief && !posNorm.includes('pho')) || (cmd.isDeputy && posNorm.includes('pho'))) {
      return {
        excluded: true,
        reason: 'Lãnh đạo đơn vị thuộc đối tượng bị tố cáo nên bị khóa quyền duyệt chuyển/truy cập; chuyển đầu mối cấp trên (Giám đốc CA TP.HCM).',
      };
    }
  }

  return { excluded: false, reason: null };
}
