export interface InnovationWorkflowStep {
  step: number;
  title: string;
  detail: string;
}

export interface InnovationComparisonRow {
  aspect: string;
  traditional: string;
  digital: string;
}

export interface InnovationSection {
  id: string;
  title: string;
  content: string;
}

export interface InnovationData {
  shortTitle: string;
  fullTitle: string;
  workflowSteps: InnovationWorkflowStep[];
  comparisonTable: InnovationComparisonRow[];
  sections: InnovationSection[];
}

export const INNOVATION_DATA: InnovationData = {
  shortTitle: 'THANH TRA SỐ – LẮNG NGHE NHÂN DÂN',
  fullTitle:
    'Mô hình hỗ trợ tiếp nhận, phân loại sơ bộ, cảnh báo thời hạn và tra cứu tiến độ giải quyết khiếu nại, tố cáo, kiến nghị, phản ánh minh bạch, bảo vệ dữ liệu cá nhân',
  workflowSteps: [
    {
      step: 1,
      title: 'Công dân gửi hồ sơ trực tuyến',
      detail: 'Công dân nhập thông tin theo quy trình 5 bước, lựa chọn loại đơn hoặc để hệ thống hỗ trợ phân tích gợi ý.',
    },
    {
      step: 2,
      title: 'Che mờ dữ liệu nhạy cảm',
      detail: 'Áp dụng nguyên tắc tối thiểu hóa dữ liệu, che mờ số CCCD, điện thoại và bảo mật danh tính người tố cáo.',
    },
    {
      step: 3,
      title: 'Cấp mã hồ sơ theo dõi',
      detail: 'Sinh mã hồ sơ duy nhất để công dân chủ động tra cứu trạng thái ở mọi thời điểm.',
    },
    {
      step: 4,
      title: 'Kiểm tra đầy đủ trường thông tin',
      detail: 'Rà soát các trường thông tin còn thiếu để nhắc bổ sung nhẹ nhàng; tuyệt đối không tự động từ chối đơn.',
    },
    {
      step: 5,
      title: 'Gợi ý phân loại sơ bộ',
      detail: 'Đề xuất phân nhóm Khiếu nại / Tố cáo / Kiến nghị / Phản ánh hoặc cảnh báo dấu hiệu tội phạm cần tách chuyển.',
    },
    {
      step: 6,
      title: 'Phát hiện hồ sơ trùng lặp/tương tự',
      detail: 'Đối chiếu từ khóa tiêu đề và lĩnh vực để gợi ý cán bộ kiểm tra tránh giải quyết chồng chéo.',
    },
    {
      step: 7,
      title: 'Đề xuất bộ phận phụ trách',
      detail: 'Gợi ý chuyển đầu mối phù hợp theo lĩnh vực công tác; chờ cán bộ xác nhận thẩm quyền.',
    },
    {
      step: 8,
      title: 'Cảnh báo thời hạn xử lý',
      detail: 'Theo dõi mốc thời hạn và đánh dấu trực quan hồ sơ sắp đến hạn hoặc quá hạn trên Dashboard.',
    },
    {
      step: 9,
      title: 'Cán bộ xác nhận & xử lý',
      detail: 'Cán bộ thanh tra giữ toàn quyền rà soát, phê duyệt phân loại, điều phối và cập nhật kết quả giải quyết.',
    },
    {
      step: 10,
      title: 'Trả kết quả & lấy đánh giá',
      detail: 'Thông báo kết quả đúng tài khoản người gửi, ghi nhận mức độ hài lòng để cải thiện chất lượng phục vụ.',
    },
  ],
  comparisonTable: [
    {
      aspect: 'Kênh tiếp nhận & hướng dẫn',
      traditional: 'Chủ yếu nộp trực tiếp hoặc qua bưu chính; người dân dễ nhầm giữa khiếu nại, tố cáo và phản ánh.',
      digital: 'Hỗ trợ hướng dẫn biểu mẫu trực tuyến 5 bước, giải thích rõ khác biệt từng loại đơn ngay khi soạn.',
    },
    {
      aspect: 'Phân loại đơn có nhiều nội dung',
      traditional: 'Phụ thuộc hoàn toàn vào rà soát thủ công khi lượng đơn tập trung cao.',
      digital: 'Hệ thống gợi ý tách nội dung và dẫn chiếu lưu ý pháp lý; cán bộ là người kiểm tra và chốt phân loại.',
    },
    {
      aspect: 'Xử lý hồ sơ thiếu thông tin',
      traditional: 'Dễ phát sinh đi lại nhiều lần để bổ sung thông tin cơ bản.',
      digital: 'Tự động liệt kê trường cần bổ sung và giữ trạng thái "Cần bổ sung thông tin", không tự ý loại bỏ đơn.',
    },
    {
      aspect: 'Bảo vệ người tố cáo & dữ liệu',
      traditional: 'Phải kiểm soát thủ công việc che thông tin khi luân chuyển giữa các bộ phận.',
      digital: 'Thiết kế sẵn lớp che mờ CCCD, số điện thoại và ẩn danh tính người tố cáo trên giao diện theo dõi.',
    },
    {
      aspect: 'Theo dõi tiến độ & thời hạn',
      traditional: 'Công dân khó tự nắm trạng thái nếu không liên hệ trực tiếp cán bộ.',
      digital: 'Tra cứu bằng mã hồ sơ với dòng thời gian minh bạch và cảnh báo thời hạn trực quan cho cán bộ.',
    },
  ],
  sections: [
    {
      id: 'sec-01',
      title: '1. Tính cấp thiết của sáng kiến',
      content: 'Đáp ứng yêu cầu chuyển đổi số theo Nghị quyết 57-NQ/TW và chuẩn hóa quy trình tiếp nhận, xử lý đơn theo Luật Thanh tra 2025, Thông tư 172/2026/TT-BCA và 176/2026/TT-BCA.',
    },
    {
      id: 'sec-02',
      title: '2. Mục tiêu nghiên cứu',
      content: 'Xây dựng giao diện thân thiện giúp công dân thực hiện đúng quyền khiếu nại, tố cáo, kiến nghị, phản ánh; đồng thời hỗ trợ cán bộ giảm tải thao tác lặp lại và kiểm soát tốt tiến độ.',
    },
    {
      id: 'sec-03',
      title: '3. Đối tượng phục vụ',
      content: 'Phục vụ đồng thời công dân có nhu cầu gửi/theo dõi kiến nghị, cán bộ tiếp công dân – giải quyết đơn thư, và Ban Giám khảo trải nghiệm mô hình dự thi.',
    },
    {
      id: 'sec-04',
      title: '4. Nguyên tắc pháp lý cốt lõi',
      content: 'Phân biệt rõ "Tiếp nhận đơn ≠ Thụ lý giải quyết". Không tự động quyết định thẩm quyền, không tự động từ chối hồ sơ thiếu thông tin và tách chuyển ngay khi có dấu hiệu tội phạm.',
    },
    {
      id: 'sec-05',
      title: '5. Cơ chế con người làm trung tâm',
      content: 'Mọi gợi ý phân loại hay phát hiện tương tự đều chỉ dừng ở mức tham khảo. Chỉ cán bộ có thẩm quyền mới được phép xác nhận và cập nhật trạng thái nghiệp vụ.',
    },
    {
      id: 'sec-06',
      title: '6. Bảo vệ dữ liệu cá nhân & người tố cáo',
      content: 'Áp dụng che mờ dữ liệu định danh, phân quyền truy cập và nguyên tắc không đưa hồ sơ nghiệp vụ thật lên môi trường mô phỏng.',
    },
    {
      id: 'sec-07',
      title: '7. Giá trị minh bạch với nhân dân',
      content: 'Công dân nhận mã theo dõi tức thì, nắm rõ từng bước xử lý qua dòng thời gian trực quan và phản hồi mức độ hài lòng sau khi hoàn tất.',
    },
    {
      id: 'sec-08',
      title: '8. Khả năng nhân rộng mô hình',
      content: 'Kiến trúc mô-đun cho phép áp dụng thử nghiệm từng phần tại bộ phận tiếp công dân các cấp sau khi được cơ quan có thẩm quyền thẩm định an toàn thông tin.',
    },
    {
      id: 'sec-09',
      title: '9. Điều kiện bảo đảm triển khai thực tế',
      content: 'Cần tích hợp định danh điện tử chính thức, hạ tầng máy chủ đạt chuẩn an ninh mạng của ngành Công an, quy chế vận hành và đào tạo cán bộ.',
    },
    {
      id: 'sec-10',
      title: '10. Phạm vi minh họa của bản dự thi',
      content: 'Các kịch bản gợi ý phân loại và 24 hồ sơ mẫu trong sáng kiến sử dụng dữ liệu giả lập hoàn toàn nhằm kiểm chứng quy trình, không đưa ra cam kết tỷ lệ phần trăm chưa thực nghiệm.',
    },
    {
      id: 'sec-11',
      title: '11. Gắn kết với Bảo tàng 60 năm truyền thống',
      content: 'Đặt sáng kiến chuyển đổi số ngay cạnh 6 phòng trưng bày lịch sử để khẳng định sự tiếp nối bền vững từ truyền thống 1967 đến tầm nhìn hiện đại 2027+.',
    },
  ],
};
