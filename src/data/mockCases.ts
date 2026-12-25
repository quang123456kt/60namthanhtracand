import { CaseDomain, CaseStatus, MockCase, PetitionType } from '../types';

export const CASE_DOMAIN_OPTIONS: CaseDomain[] = [
  'Trật tự, an toàn giao thông',
  'Cư trú và căn cước',
  'Phòng cháy, chữa cháy',
  'Quản lý hành chính về trật tự xã hội',
  'Điều lệnh và kỷ luật công vụ',
  'Thủ tục tiếp công dân',
];

export const CASE_STATUS_OPTIONS: CaseStatus[] = [
  'Đã tạo hồ sơ mẫu',
  'Chờ kiểm tra',
  'Đã phân loại',
  'Đã chuyển bộ phận phụ trách',
  'Đang xem xét',
  'Cần bổ sung thông tin',
  'Đã có kết quả',
  'Hoàn thành',
];

export const DEPARTMENT_LIST: string[] = [
  'Tổ Tiếp nhận & Phân loại đơn (Mô phỏng)',
  'Tổ Tham mưu – Xử lý Khiếu nại (Mô phỏng)',
  'Tổ Xác minh – Bảo vệ người tố cáo (Mô phỏng)',
  'Bộ phận Theo dõi Trật tự an toàn giao thông (Mô phỏng)',
  'Bộ phận Theo dõi Cư trú & Căn cước (Mô phỏng)',
  'Bộ phận Điều lệnh & Kỷ luật công vụ (Mô phỏng)',
  'Bộ phận Chuyển tiếp Cơ quan điều tra (Mô phỏng)',
];

export const OFFICER_LIST: string[] = [
  'Cán bộ tiếp nhận A (Mẫu)',
  'Cán bộ kiểm tra B (Mẫu)',
  'Cán bộ tham mưu C (Mẫu)',
  'Cán bộ xác minh D (Mẫu)',
];

const BASE_SEEDS: {
  petitionType: PetitionType;
  domain: CaseDomain;
  status: CaseStatus;
  title: string;
  content: string;
  request: string;
  location: string;
  relatedParty: string;
  deptIdx: number;
  officerIdx: number;
  nearDeadline?: boolean;
  overdue?: boolean;
  rating?: number;
}[] = [
  {
    petitionType: 'Khiếu nại',
    domain: 'Trật tự, an toàn giao thông',
    status: 'Đang xem xét',
    title: 'Đề nghị xem xét lại quyết định xử phạt lỗi chuyển làn giao thông (Hồ sơ mẫu)',
    content: 'Công dân mẫu đề nghị kiểm tra lại hình ảnh camera phạt nguội đối với quyết định xử phạt lỗi chuyển làn giao thông không có tín hiệu.',
    request: 'Xem xét lại quyết định xử phạt mẫu và trích xuất dữ liệu xác minh.',
    location: 'Nút giao giả định số 01',
    relatedParty: 'Tổ tuần tra mẫu số 01',
    deptIdx: 3,
    officerIdx: 0,
    nearDeadline: true,
  },
  {
    petitionType: 'Khiếu nại',
    domain: 'Cư trú và căn cước',
    status: 'Đã chuyển bộ phận phụ trách',
    title: 'Đề nghị xem xét lại thông báo từ chối điều chỉnh thông tin cư trú (Mẫu)',
    content: 'Người dân mẫu gửi khiếu nại hành chính liên quan đến thông báo chưa chấp nhận hồ sơ điều chỉnh nơi ở hiện tại.',
    request: 'Kiểm tra căn cứ và hướng dẫn bổ sung giấy tờ hợp lệ.',
    location: 'Bộ phận một cửa giả định A',
    relatedParty: 'Bộ phận tiếp nhận cư trú mẫu',
    deptIdx: 4,
    officerIdx: 1,
  },
  {
    petitionType: 'Tố cáo',
    domain: 'Điều lệnh và kỷ luật công vụ',
    status: 'Chờ kiểm tra',
    title: 'Tố cáo hành vi vi phạm quy trình công vụ khi giải quyết thủ tục (Mẫu)',
    content: 'Hồ sơ giả lập phản ánh hành vi kéo dài thời gian xử lý hồ sơ không nêu rõ lý do theo quy định.',
    request: 'Xác minh khách quan và bảo vệ bí mật thông tin người tố cáo.',
    location: 'Địa điểm mẫu khu B',
    relatedParty: 'Cá nhân giả định X',
    deptIdx: 2,
    officerIdx: 3,
    nearDeadline: true,
  },
  {
    petitionType: 'Tố cáo',
    domain: 'Quản lý hành chính về trật tự xã hội',
    status: 'Đang xem xét',
    title: 'Tố cáo dấu hiệu nhũng nhiễu trong cấp giấy xác nhận mẫu',
    content: 'Nội dung mẫu nêu việc yêu cầu giấy tờ ngoài quy định niêm yết công khai.',
    request: 'Kiểm tra thực tế và chấn chỉnh kỷ luật.',
    location: 'Phường giả định số 04',
    relatedParty: 'Cá nhân giả định Y',
    deptIdx: 2,
    officerIdx: 3,
    overdue: true,
  },
  {
    petitionType: 'Phản ánh',
    domain: 'Trật tự, an toàn giao thông',
    status: 'Đã có kết quả',
    title: 'Phản ánh đèn tín hiệu giao thông bị khuất tầm nhìn tại ngã tư mẫu',
    content: 'Tán cây xanh che khuất đèn tín hiệu giao thông gây khó khăn cho người tham gia giao thông giờ cao điểm.',
    request: 'Phối hợp kiểm tra, cắt tỉa và bảo đảm an toàn giao thông.',
    location: 'Ngã tư mẫu số 07',
    relatedParty: 'Đơn vị quản lý hạ tầng mẫu',
    deptIdx: 3,
    officerIdx: 0,
    rating: 5,
  },
  {
    petitionType: 'Kiến nghị',
    domain: 'Thủ tục tiếp công dân',
    status: 'Hoàn thành',
    title: 'Kiến nghị bố trí mã QR hướng dẫn biểu mẫu tại phòng tiếp công dân',
    content: 'Đề xuất dán mã QR dẫn tới hướng dẫn cách viết đơn để người dân dễ tra cứu trước khi làm việc.',
    request: 'Nghiên cứu áp dụng tại bộ phận tiếp công dân mẫu.',
    location: 'Phòng tiếp công dân giả định',
    relatedParty: 'Bộ phận cải cách hành chính mẫu',
    deptIdx: 0,
    officerIdx: 2,
    rating: 5,
  },
  {
    petitionType: 'Phản ánh',
    domain: 'Phòng cháy, chữa cháy',
    status: 'Đã phân loại',
    title: 'Phản ánh lối thoát hiểm khu nhà trọ giả định bị chắn đồ đạc',
    content: 'Khu vực cầu thang bộ chung có nhiều vật dụng dễ cháy gây mất an toàn phòng cháy.',
    request: 'Tuyên truyền, kiểm tra và nhắc nhở khắc phục.',
    location: 'Khu dân cư mẫu số 02',
    relatedParty: 'Cơ sở lưu trú giả định',
    deptIdx: 0,
    officerIdx: 1,
  },
  {
    petitionType: 'Khiếu nại',
    domain: 'Trật tự, an toàn giao thông',
    status: 'Hoàn thành',
    title: 'Khiếu nại biên bản tạm giữ phương tiện giao thông (Hồ sơ mẫu)',
    content: 'Đề nghị đối chiếu lại thời gian lập biên bản và quy trình bàn giao biên bản cho người vi phạm.',
    request: 'Thông báo rõ căn cứ pháp lý và trả lời bằng văn bản.',
    location: 'Tuyến đường giả định C',
    relatedParty: 'Tổ kiểm tra mẫu số 03',
    deptIdx: 1,
    officerIdx: 2,
    rating: 4,
  },
  {
    petitionType: 'Kiến nghị',
    domain: 'Cư trú và căn cước',
    status: 'Đang xem xét',
    title: 'Kiến nghị tăng thời lượng hướng dẫn dịch vụ công trực tuyến cuối tuần',
    content: 'Người lao động đi làm giờ hành chính gặp khó khăn khi tự thao tác trên cổng dịch vụ công.',
    request: 'Xem xét bố trí tình nguyện viên hỗ trợ vào sáng thứ Bảy.',
    location: 'UBND giả định phường D',
    relatedParty: 'Tổ hỗ trợ chuyển đổi số mẫu',
    deptIdx: 4,
    officerIdx: 0,
  },
  {
    petitionType: 'Phản ánh',
    domain: 'Điều lệnh và kỷ luật công vụ',
    status: 'Cần bổ sung thông tin',
    title: 'Phản ánh thái độ giao tiếp chưa đúng chuẩn mực tại bàn hướng dẫn (Mẫu)',
    content: 'Nội dung mẫu chưa ghi rõ thời điểm diễn ra sự việc và bàn tiếp nhận cụ thể.',
    request: 'Đề nghị công dân bổ sung thời gian, địa điểm để kiểm tra chính xác.',
    location: 'Chưa ghi rõ',
    relatedParty: 'Chưa xác định rõ',
    deptIdx: 5,
    officerIdx: 1,
  },
  {
    petitionType: 'Khiếu nại',
    domain: 'Quản lý hành chính về trật tự xã hội',
    status: 'Đã tạo hồ sơ mẫu',
    title: 'Đề nghị xem xét lại kết quả giải quyết thủ tục xác nhận giấy tờ (Mẫu)',
    content: 'Hồ sơ vừa được tạo từ biểu mẫu trình diễn 5 bước và đang chờ kiểm tra ban đầu.',
    request: 'Kiểm tra trình tự tiếp nhận và phản hồi cho công dân.',
    location: 'Khu vực hành chính mẫu E',
    relatedParty: 'Bộ phận xử lý hồ sơ mẫu',
    deptIdx: 1,
    officerIdx: 0,
  },
  {
    petitionType: 'Tố cáo',
    domain: 'Quản lý hành chính về trật tự xã hội',
    status: 'Đã chuyển bộ phận phụ trách',
    title: 'Tố cáo hành vi lợi dụng chức vụ gây phiền hà khi kiểm tra cơ sở kinh doanh (Mẫu)',
    content: 'Hồ sơ mô phỏng quy trình ẩn danh tính người tố cáo và chuyển tổ xác minh chuyên trách.',
    request: 'Xác minh độc lập theo đúng trình tự Luật Tố cáo.',
    location: 'Tuyến phố giả định F',
    relatedParty: 'Cá nhân giả định Z',
    deptIdx: 2,
    officerIdx: 3,
  },
];

export const INITIAL_MOCK_CASES: MockCase[] = Array.from({ length: 24 }, (_, idx) => {
  const num = idx + 1;
  const code = `DEMO-TT-2027-${String(num).padStart(6, '0')}`;
  const seed = BASE_SEEDS[idx % BASE_SEEDS.length];
  const day = String(1 + (idx % 18)).padStart(2, '0');
  const month = idx < 12 ? '11' : '12';
  const createdAt = `${day}/${month}/2026 08:${String(10 + (idx % 45)).padStart(2, '0')}`;
  const isToCao = seed.petitionType === 'Tố cáo';
  const suffix = idx >= 12 ? ' (Đợt 2)' : '';

  return {
    caseCode: code,
    createdAt,
    petitionType: seed.petitionType,
    title: `${seed.title}${suffix}`,
    content: seed.content,
    request: seed.request,
    domain: seed.domain,
    citizenProfile: {
      id: `cit-${num}`,
      fullName: isToCao ? 'Công dân (Ẩn danh bảo vệ)' : `Công dân mẫu số ${num}`,
      birthYear: 1982 + (idx % 20),
      maskedId: `0010****${String(1000 + num).slice(-4)}`,
      address: `Địa chỉ giả định số ${num}, khu vực mô phỏng`,
      maskedPhone: `09** *** ${String(100 + num).slice(-3)}`,
      sampleEmail: `congdan.mau${num}@example.invalid`,
      groupLabel: isToCao ? 'Bảo vệ người tố cáo' : 'Hồ sơ công dân mẫu',
    },
    occurredAt: `${day}/${month}/2026`,
    location: seed.location,
    relatedParty: seed.relatedParty,
    attachments: [
      {
        name: `tai-lieu-mau-${num}.pdf`,
        kind: 'PDF',
        sizeLabel: `${180 + num * 12} KB`,
      },
    ],
    assignedDepartment: DEPARTMENT_LIST[seed.deptIdx],
    assignedOfficer: OFFICER_LIST[seed.officerIdx],
    deadlineDate: `${String(Math.min(28, 10 + (idx % 18))).padStart(2, '0')}/01/2027`,
    isNearDeadline: Boolean(seed.nearDeadline && idx < 12),
    isOverdue: Boolean(seed.overdue && idx < 12),
    status: seed.status,
    aiSuggestedType: seed.petitionType,
    aiSuggestedDomain: seed.domain,
    aiConfidenceNote: 'Gợi ý mô phỏng dựa trên từ khóa mẫu (Cần cán bộ xác nhận).',
    duplicateWarning: idx % 7 === 0 && idx > 0 ? `Phát hiện điểm tương tự với DEMO-TT-2027-000001` : null,
    sampleOutcomeSummary:
      seed.status === 'Hoàn thành' || seed.status === 'Đã có kết quả'
        ? 'Đã hoàn tất kiểm tra hồ sơ mẫu và thông báo kết quả minh bạch tới tài khoản người gửi.'
        : 'Đang trong quy trình theo dõi mô phỏng trên hệ thống.',
    satisfactionRating: seed.rating,
    satisfactionComment: seed.rating ? 'Phản hồi rõ ràng, dễ theo dõi tiến độ.' : undefined,
    timeline: [
      {
        id: `tl-${num}-1`,
        status: 'Đã tạo hồ sơ mẫu',
        timestamp: createdAt,
        department: DEPARTMENT_LIST[0],
        summary: 'Hệ thống ghi nhận hồ sơ giả lập và cấp mã tra cứu.',
        note: 'Lưu ý: Tiếp nhận đơn ≠ Thụ lý giải quyết.',
      },
      ...(seed.status !== 'Đã tạo hồ sơ mẫu'
        ? [
            {
              id: `tl-${num}-2`,
              status: seed.status,
              timestamp: `${day}/${month}/2026 14:30`,
              department: DEPARTMENT_LIST[seed.deptIdx],
              summary: `Cập nhật trạng thái xử lý mẫu: ${seed.status}.`,
              note: 'Cán bộ mô phỏng đã rà soát thông tin ban đầu.',
            },
          ]
        : []),
    ],
    auditLog: [
      {
        id: `aud-${num}-1`,
        timestamp: createdAt,
        actor: 'Hệ thống mô phỏng',
        action: 'Khởi tạo hồ sơ mẫu',
        detail: `Sinh mã ${code} phục vụ trình diễn sáng kiến dự thi.`,
      },
    ],
  };
});
