import { ReferenceItem } from '../types';

export type QrCategoryKey =
  | 'home'
  | 'history'
  | 'library-media'
  | 'references-list'
  | 'reference-single'
  | 'full-essay'
  | 'innovation'
  | 'petition-sim'
  | 'judge-mode';

export interface ContestQrTarget {
  id: string;
  orderNumber: number;
  categoryKey: QrCategoryKey;
  title: string;
  subtitle: string;
  path: string;
  fullUrl: string;
  filenameSlug: string;
  description: string;
  referenceMeta?: {
    citationTag: string;
    code: string;
    group: string;
    issuedDate: string;
  };
}

export interface NormalizedBaseUrlResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

/**
 * Chuẩn hóa và kiểm tra địa chỉ website công bố sau khi xuất bản.
 * Hỗ trợ nhập đầy đủ https://... hoặc tên miền (tự bổ sung https:// nếu hợp lệ).
 */
export function normalizePublishedBaseUrl(
  rawInput: string,
  fallbackOrigin: string
): NormalizedBaseUrlResult {
  const trimmed = rawInput.trim();
  const safeFallback = fallbackOrigin.trim().replace(/\/+$/, '') || 'https://example.com';

  if (!trimmed) {
    return {
      valid: false,
      normalized: safeFallback,
      error: 'Vui lòng nhập địa chỉ website (ví dụ: https://tenmien-baiduthi.vn) hoặc chọn dùng địa chỉ hiện tại.',
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: safeFallback,
      error: 'Địa chỉ website không được chứa khoảng trắng.',
    };
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized: safeFallback,
        error: 'Chỉ hỗ trợ giao thức http:// hoặc https://.',
      };
    }

    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return {
        valid: false,
        normalized: safeFallback,
        error: 'Tên miền website chưa hợp lệ (cần có phần mở rộng như .vn, .com, .app...).',
      };
    }

    const basePath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return {
      valid: true,
      normalized: `${parsed.origin}${basePath}`,
    };
  } catch {
    return {
      valid: false,
      normalized: safeFallback,
      error: 'Địa chỉ website chưa đúng định dạng URL hợp lệ.',
    };
  }
}

/**
 * Xây dựng 8 mục mã QR chuyên mục chính (theo danh sách 9 hạng mục yêu cầu,
 * hạng mục 5 dành riêng cho từng tài liệu tham khảo công khai).
 */
export function buildPrimaryContestQrTargets(baseUrl: string): ContestQrTarget[] {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  return [
    {
      id: 'qr-01-home',
      orderNumber: 1,
      categoryKey: 'home',
      title: 'Trang chủ website',
      subtitle: 'Không gian triển lãm 60 năm Thanh tra CAND',
      path: '/',
      fullUrl: `${cleanBase}/`,
      filenameSlug: 'qr-01-trang-chu',
      description: 'Dẫn tới cổng mở đầu triển lãm lịch sử, biểu tượng 60 năm và đồng hồ đếm ngược 28/5/2027.',
    },
    {
      id: 'qr-02-history',
      orderNumber: 2,
      categoryKey: 'history',
      title: 'Hành trình lịch sử 60 năm',
      subtitle: 'Bảo tàng truyền thống số 6 phòng trưng bày',
      path: '/dau-an-60-nam',
      fullUrl: `${cleanBase}/dau-an-60-nam`,
      filenameSlug: 'qr-02-hanh-trinh-60-nam',
      description: 'Tham quan 6 phòng trưng bày lịch sử (1967–2027) kèm hiện vật số và thuyết minh tiếng Việt.',
    },
    {
      id: 'qr-03-library-media',
      orderNumber: 3,
      categoryKey: 'library-media',
      title: 'Thư viện ảnh và video',
      subtitle: 'Kho lưu trữ đa phương tiện công khai',
      path: '/thu-vien-so?tab=media',
      fullUrl: `${cleanBase}/thu-vien-so?tab=media`,
      filenameSlug: 'qr-03-thu-vien-anh-video',
      description: 'Mở trực tiếp kho ảnh trưng bày, video minh họa, phim tư liệu và infographic công khai.',
    },
    {
      id: 'qr-04-references-list',
      orderNumber: 4,
      categoryKey: 'references-list',
      title: 'Danh mục tài liệu tham khảo',
      subtitle: 'Hệ thống 8 nhóm nguồn trích dẫn khoa học',
      path: '/tai-lieu',
      fullUrl: `${cleanBase}/tai-lieu`,
      filenameSlug: 'qr-04-danh-muc-tai-lieu',
      description: 'Tra cứu toàn bộ 15 tài liệu công khai phân chia theo vai trò sử dụng và hỗ trợ xuất Word/PDF.',
    },
    {
      id: 'qr-06-full-essay',
      orderNumber: 6,
      categoryKey: 'full-essay',
      title: 'Toàn văn bài dự thi',
      subtitle: 'Sách điện tử lật trang 60 năm Thanh tra CAND',
      path: '/thu-vien-so?read=full',
      fullUrl: `${cleanBase}/thu-vien-so?read=full`,
      filenameSlug: 'qr-06-toan-van-bai-du-thi',
      description: 'Mở ngay ấn bản sách điện tử lật trang trình bày toàn văn nội dung bài dự thi.',
    },
    {
      id: 'qr-07-innovation',
      orderNumber: 7,
      categoryKey: 'innovation',
      title: 'Sáng kiến chuyển đổi số',
      subtitle: 'Mô hình trình diễn 4 tình huống & AI mô phỏng 8 bước',
      path: '/sang-kien',
      fullUrl: `${cleanBase}/sang-kien`,
      filenameSlug: 'qr-07-sang-kien-chuyen-doi-so',
      description: 'Trải nghiệm 4 tình huống giả lập an toàn và chuyển đổi tức thì giữa Góc nhìn Công dân – Cán bộ.',
    },
    {
      id: 'qr-08-petition-sim',
      orderNumber: 8,
      categoryKey: 'petition-sim',
      title: 'Trải nghiệm mô phỏng tiếp nhận đơn thư',
      subtitle: 'Quy trình 5 bước tiếp nhận – phân loại mẫu',
      path: '/tiep-nhan',
      fullUrl: `${cleanBase}/tiep-nhan`,
      filenameSlug: 'qr-08-mo-phong-tiep-nhan-don',
      description: 'Thực hành gửi đơn thư giả lập, kiểm tra gợi ý phân loại và nhận mã hồ sơ mẫu DEMO-TT-2027.',
    },
    {
      id: 'qr-09-judge-mode',
      orderNumber: 9,
      categoryKey: 'judge-mode',
      title: 'Chế độ trình diễn dành cho Ban Giám khảo',
      subtitle: 'Lộ trình hướng dẫn 10 điểm dừng trực quan',
      path: '/?judge=1',
      fullUrl: `${cleanBase}/?judge=1`,
      filenameSlug: 'qr-09-trinh-dien-ban-giam-khao',
      description: 'Kích hoạt ngay thanh điều hướng trình diễn 10 bước phục vụ Ban Giám khảo chấm điểm nhanh.',
    },
  ];
}

/**
 * Xây dựng danh sách mã QR cho TỪNG tài liệu tham khảo công khai (Hạng mục 5).
 */
export function buildReferenceQrTargets(
  baseUrl: string,
  references: ReferenceItem[]
): ContestQrTarget[] {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  return references.map((ref) => ({
    id: `qr-ref-${ref.id}`,
    orderNumber: 5,
    categoryKey: 'reference-single',
    title: `${ref.citationTag} ${ref.title}`,
    subtitle: `${ref.group} · Ký hiệu ${ref.documentNumber}`,
    path: `/tai-lieu?ref=${ref.id}`,
    fullUrl: `${cleanBase}/tai-lieu?ref=${ref.id}`,
    filenameSlug: `qr-05-tai-lieu-${ref.code.toLowerCase()}`,
    description: `${ref.authorOrIssuer} (${ref.issuedDate}) · ${ref.verificationStatus}`,
    referenceMeta: {
      citationTag: ref.citationTag,
      code: ref.code,
      group: ref.group,
      issuedDate: ref.issuedDate,
    },
  }));
}

export interface BrandedQrPosterInput {
  title: string;
  subtitle: string;
  caption?: string;
  targetUrl: string;
  qrSvgMarkup: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Chia tiêu đề tiếng Việt thành các dòng gọn gàng để hiển thị trang trọng trên khung poster in ấn SVG.
 */
export function wrapPosterText(text: string, maxCharsPerLine = 32, maxLines = 3): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, maxCharsPerLine));
        current = word.slice(maxCharsPerLine);
      }
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const lastIdx = maxLines - 1;
    lines[lastIdx] = `${lines[lastIdx].slice(0, Math.max(0, maxCharsPerLine - 1))}…`;
  }

  return lines;
}

/**
 * Tạo chuỗi SVG hoàn chỉnh chất lượng cao (1200x1560) có khung màu đỏ đô (#800000),
 * viền vàng ánh kim (#D4AF37), tiêu đề, ma trận QR thật nền trắng và dòng "Quét mã để trải nghiệm".
 */
export function buildBrandedQrPosterSvg(input: BrandedQrPosterInput): string {
  const caption = input.caption?.trim() || 'Quét mã để trải nghiệm';
  const titleLines = wrapPosterText(input.title, 34, 3);
  const subtitleLines = wrapPosterText(input.subtitle, 46, 2);

  // Rút trích phần tử đồ họa bên trong <svg ...>...</svg> của qrcode.react
  const viewBoxMatch = input.qrSvgMarkup.match(/viewBox="([^"]+)"/i);
  const qrViewBox = viewBoxMatch ? viewBoxMatch[1] : '0 0 29 29';
  const innerMatch = input.qrSvgMarkup.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  const qrInner = innerMatch ? innerMatch[1] : '';

  const titleStartY = 178;
  const titleTspans = titleLines
    .map(
      (line, idx) =>
        `<tspan x="600" dy="${idx === 0 ? 0 : 54}">${escapeXml(line)}</tspan>`
    )
    .join('');

  const subtitleY = titleStartY + titleLines.length * 54 + 14;
  const subtitleTspans = subtitleLines
    .map(
      (line, idx) =>
        `<tspan x="600" dy="${idx === 0 ? 0 : 34}">${escapeXml(line)}</tspan>`
    )
    .join('');

  const safeDisplayUrl =
    input.targetUrl.length > 62 ? `${input.targetUrl.slice(0, 61)}…` : input.targetUrl;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1560" viewBox="0 0 1200 1560">
  <defs>
    <radialGradient id="crimsonDepth" cx="50%" cy="38%" r="68%">
      <stop offset="0%" stop-color="#9A1414" />
      <stop offset="55%" stop-color="#800000" />
      <stop offset="100%" stop-color="#520000" />
    </radialGradient>
    <linearGradient id="goldBorder" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F6DE86" />
      <stop offset="50%" stop-color="#D4AF37" />
      <stop offset="100%" stop-color="#F6DE86" />
    </linearGradient>
  </defs>

  <!-- Khung nền đỏ đô sang trọng -->
  <rect x="0" y="0" width="1200" height="1560" rx="36" fill="url(#crimsonDepth)" />

  <!-- Viền vàng ánh kim ngoài & viền trang trí góc trong -->
  <rect x="24" y="24" width="1152" height="1512" rx="28" fill="none" stroke="url(#goldBorder)" stroke-width="10" />
  <rect x="48" y="48" width="1104" height="1464" rx="20" fill="none" stroke="#F6DE86" stroke-opacity="0.45" stroke-width="2" />

  <!-- Nhãn nhận diện kỷ niệm -->
  <text x="600" y="108" text-anchor="middle" fill="#F6DE86" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="3">
    THANH TRA CÔNG AN NHÂN DÂN · 60 NĂM (1967 – 2027)
  </text>

  <!-- Tiêu đề hạng mục -->
  <text x="600" y="${titleStartY}" text-anchor="middle" fill="#FFFFFF" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="700">
    ${titleTspans}
  </text>

  <!-- Phụ đề mô tả -->
  <text x="600" y="${subtitleY}" text-anchor="middle" fill="#FDE68A" font-family="Arial, Helvetica, sans-serif" font-size="25" font-weight="400">
    ${subtitleTspans}
  </text>

  <!-- Hộp nền trắng bảo đảm vùng an toàn quét mã QR -->
  <rect x="210" y="430" width="780" height="780" rx="28" fill="#FFFFFF" stroke="#D4AF37" stroke-width="6" />

  <!-- Mã QR thực tế chất lượng vector -->
  <svg x="270" y="490" width="660" height="660" viewBox="${escapeXml(qrViewBox)}">
    ${qrInner}
  </svg>

  <!-- Đường kẻ vàng ngăn cách -->
  <line x1="250" y1="1272" x2="950" y2="1272" stroke="#D4AF37" stroke-opacity="0.6" stroke-width="2" />

  <!-- Dòng chú thích bắt buộc -->
  <text x="600" y="1338" text-anchor="middle" fill="#F6DE86" font-family="Georgia, 'Times New Roman', serif" font-size="42" font-weight="700">
    ${escapeXml(caption)}
  </text>

  <!-- Đường dẫn liên kết & nhãn sản phẩm dự thi -->
  <text x="600" y="1402" text-anchor="middle" fill="#FAF7EF" fill-opacity="0.9" font-family="monospace" font-size="21">
    ${escapeXml(safeDisplayUrl)}
  </text>
  <text x="600" y="1464" text-anchor="middle" fill="#F6DE86" fill-opacity="0.8" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="600" letter-spacing="2">
    SẢN PHẨM DỰ THI – MÔ HÌNH MINH HỌA
  </text>
</svg>`;
}
