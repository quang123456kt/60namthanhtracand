export type TemplateCodeTT176 = 'MAU_01' | 'MAU_02' | 'MAU_03' | 'MAU_04' | 'MAU_05';

export interface TemplateDraftInput {
  templateCode: TemplateCodeTT176;
  caseCode: string;
  unitName: string;
  subjectSummary: string;
  senderDisplay: string;
  receivedDateVn: string;
  targetAgency: string;
  resolvingAuthority: string;
  legalBasis: string;
  deadlineSummary: string;
  proposedActionText: string;
  splitParts?: string[];
  workflowBranch?: string;
}

export interface GeneratedDraftTemplate {
  templateCode: TemplateCodeTT176;
  title: string;
  banner: string;
  legalReferenceNote: string;
  bodyText: string;
  isLegalDocument: false;
}

export const TT176_TEMPLATE_CATALOG: Record<
  TemplateCodeTT176,
  { name: string; description: string }
> = {
  MAU_01: {
    name: 'Mẫu 01 – Phiếu đề xuất xử lý đơn (dự thảo thử nghiệm)',
    description: 'Dự thảo đề xuất thụ lý, chuyển, hướng dẫn, bổ sung hoặc lưu đơn trong CAND.',
  },
  MAU_02: {
    name: 'Mẫu 02 – Phiếu chuyển đơn (dự thảo thử nghiệm)',
    description: 'Dự thảo phiếu chuyển đơn trong CAND đến đúng Thủ trưởng có thẩm quyền.',
  },
  MAU_03: {
    name: 'Mẫu 03 – Thông báo về việc chuyển đơn (dự thảo thử nghiệm)',
    description: 'Dự thảo thông báo bằng văn bản gửi người gửi đơn / Thanh tra cùng cấp khi chuyển đơn.',
  },
  MAU_04: {
    name: 'Mẫu 04 – Phiếu hướng dẫn đơn một nội dung (dự thảo thử nghiệm)',
    description: 'Dự thảo hướng dẫn người gửi liên hệ đúng cơ quan có thẩm quyền đối với đơn một nội dung.',
  },
  MAU_05: {
    name: 'Mẫu 05 – Phiếu hướng dẫn đơn nhiều nội dung (dự thảo thử nghiệm)',
    description: 'Dự thảo hướng dẫn tách đơn đối với đơn nhiều nội dung theo Điều 20 Thông tư 176/2026/TT-BCA.',
  },
};

const BLOCKED_CRIME_BRANCHES = new Set([
  'CRIME_SOURCE',
  'PROSECUTION_RECOMMENDATION',
  'INSPECTION_CRIME_REFERRAL',
]);

export function generateTT176DraftTemplate(
  input: TemplateDraftInput
): GeneratedDraftTemplate {
  if (input.workflowBranch && BLOCKED_CRIME_BRANCHES.has(input.workflowBranch)) {
    throw new Error(
      'Không sử dụng biểu mẫu dự thảo Điều 5 Thông tư 176 để thay thế biên bản hoặc quyết định tố tụng về nguồn tin tội phạm.'
    );
  }

  const meta = TT176_TEMPLATE_CATALOG[input.templateCode];
  const banner =
    'THỬ NGHIỆM – Không gửi thông tin vụ việc thật · Bản dự thảo không có giá trị pháp lý, không gắn chữ ký/con dấu/số văn bản chính thức.';
  const legalReferenceNote =
    'Tham chiếu Điều 5 Thông tư 176/2026/TT-BCA. Chỉ gắn nhãn đúng mẫu quy định sau khi đơn vị đối chiếu bản gốc ban hành.';

  const headerLines = [
    '================================================================',
    `[BẢN THỬ NGHIỆM - ${banner}]`,
    '================================================================',
    `Đơn vị minh họa: ${input.unitName} (CHƯA CẤP SỐ VĂN BẢN CHÍNH THỨC)`,
    `Mã theo dõi thử nghiệm: ${input.caseCode}`,
    `Ngày tiếp nhận ghi sổ (giờ VN): ${input.receivedDateVn}`,
    '',
    meta.name.toUpperCase(),
    '----------------------------------------------------------------',
  ];

  let contentLines: string[] = [];

  if (input.templateCode === 'MAU_01') {
    contentLines = [
      `1. Người gửi / đại diện: ${input.senderDisplay}`,
      `2. Tóm tắt nội dung đơn: ${input.subjectSummary}`,
      `3. Đề xuất xử lý: ${input.proposedActionText}`,
      `4. Cơ quan/đơn vị dự kiến tiếp nhận: ${input.targetAgency}`,
      `5. Người có thẩm quyền giải quyết: ${input.resolvingAuthority}`,
      `6. Căn cứ pháp lý dự kiến: ${input.legalBasis}`,
      `7. Hạn theo quy định: ${input.deadlineSummary}`,
    ];
  } else if (input.templateCode === 'MAU_02') {
    contentLines = [
      `Kính gửi: ${input.targetAgency}`,
      `Đơn vị chuyển: ${input.unitName} (bản nháp thử nghiệm)`,
      `Nội dung chuyển: ${input.subjectSummary}`,
      `Người gửi: ${input.senderDisplay}`,
      `Căn cứ chuyển đơn: ${input.legalBasis}`,
      `Đề nghị: Xem xét, giải quyết theo thẩm quyền (${input.resolvingAuthority}).`,
      `Hạn theo dõi: ${input.deadlineSummary}`,
    ];
  } else if (input.templateCode === 'MAU_03') {
    contentLines = [
      `Kính gửi: ${input.senderDisplay}`,
      `Nội dung thông báo: Đơn đề cập "${input.subjectSummary}" đã được rà soát và lập dự thảo chuyển đến ${input.targetAgency}.`,
      `Thẩm quyền giải quyết dự kiến: ${input.resolvingAuthority}`,
      `Căn cứ: ${input.legalBasis}`,
      'Lưu ý: Trong môi trường thử nghiệm, thông báo này chỉ mang tính mô phỏng.',
    ];
  } else if (input.templateCode === 'MAU_04') {
    contentLines = [
      `Kính gửi: ${input.senderDisplay}`,
      `Về đơn có nội dung: ${input.subjectSummary}`,
      `Hướng dẫn: Nội dung đơn thuộc thẩm quyền giải quyết của ${input.targetAgency} (${input.resolvingAuthority}).`,
      `Đề nghị người gửi liên hệ trực tiếp cơ quan có thẩm quyền nêu trên theo kênh chính thức đã được xác minh.`,
      `Căn cứ: ${input.legalBasis}`,
    ];
  } else {
    const parts = (input.splitParts && input.splitParts.length > 0
      ? input.splitParts
      : [
          'Phần 1: Nội dung phản ánh/kiến nghị hành chính (xử lý theo đơn hành chính).',
          'Phần 2: Nội dung khác hoặc dấu hiệu vi phạm (tách gửi đúng cơ quan có thẩm quyền).',
        ]
    ).map((p, idx) => `   ${idx + 1}. ${p}`);
    contentLines = [
      `Kính gửi: ${input.senderDisplay}`,
      `Về đơn nhiều nội dung: ${input.subjectSummary}`,
      'Theo Điều 20 Thông tư 176/2026/TT-BCA, bản gốc được giữ nguyên và đề nghị tách thành từng nội dung riêng:',
      ...parts,
      `Nơi tiếp nhận / giải quyết tham khảo: ${input.targetAgency}`,
      `Căn cứ: ${input.legalBasis}`,
      `Lưu ý: Nếu có phần tố giác tội phạm kèm chứng cứ, cơ quan Công an trích sao chuyển ngay CQĐT, không chờ viết lại đơn.`,
    ];
  }

  const footerLines = [
    '',
    '----------------------------------------------------------------',
    legalReferenceNote,
    '[KHÔNG GIẢ LẬP CHỮ KÝ / CON DẤU / SỐ VĂN BẢN]',
  ];

  return {
    templateCode: input.templateCode,
    title: meta.name,
    banner,
    legalReferenceNote,
    bodyText: [...headerLines, ...contentLines, ...footerLines].join('\n'),
    isLegalDocument: false,
  };
}
