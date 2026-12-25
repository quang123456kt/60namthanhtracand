import { jsPDF } from 'jspdf';
import { MockCase, ReferenceItem } from '../types';

/**
 * Tạo PDF hỗ trợ đầy đủ dấu tiếng Việt bằng cách kết xuất từng trang lên Canvas HTML5
 * sử dụng font hệ thống/Be Vietnam Pro đã tải trên trình duyệt, sau đó nhúng vào jsPDF.
 */
function renderLinesToCanvasPdf(
  title: string,
  subtitle: string,
  sections: { heading?: string; lines: string[] }[],
  filename: string
): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidthPx = 1240;
  const pageHeightPx = 1754;
  const marginX = 90;
  const maxTextWidth = pageWidthPx - marginX * 2;

  const createPageCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = pageWidthPx;
    canvas.height = pageHeightPx;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);
    return { canvas, ctx };
  };

  const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
    const words = text.split(/\s+/);
    const out: string[] = [];
    let current = '';
    for (const word of words) {
      const testLine = current ? `${current} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && current) {
        out.push(current);
        current = word;
      } else {
        current = testLine;
      }
    }
    if (current) out.push(current);
    return out.length > 0 ? out : [''];
  };

  let { canvas, ctx } = createPageCanvas();
  let y = 100;
  let pageNum = 1;

  const drawHeader = () => {
    ctx.fillStyle = '#800000';
    ctx.font = 'bold 20px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('SẢN PHẨM DỰ THI – MÔ HÌNH MINH HỌA (28/5/1967 – 28/5/2027)', marginX, y);
    y += 38;

    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 28px "Noto Serif", Georgia, serif';
    for (const line of wrapText(ctx, title, maxTextWidth)) {
      ctx.fillText(line, marginX, y);
      y += 38;
    }

    ctx.fillStyle = '#57534E';
    ctx.font = 'italic 20px "Be Vietnam Pro", Arial, sans-serif';
    for (const line of wrapText(ctx, subtitle, maxTextWidth)) {
      ctx.fillText(line, marginX, y);
      y += 30;
    }

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginX, y + 6);
    ctx.lineTo(pageWidthPx - marginX, y + 6);
    ctx.stroke();
    y += 40;
  };

  const finalizePage = () => {
    ctx.fillStyle = '#78716C';
    ctx.font = '18px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(`Trang ${pageNum} · Tài liệu minh họa phục vụ Cuộc thi 60 năm Thanh tra CAND`, marginX, pageHeightPx - 55);
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    if (pageNum > 1) doc.addPage();
    doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
  };

  const ensureSpace = (neededY: number) => {
    if (y + neededY > pageHeightPx - 100) {
      finalizePage();
      pageNum += 1;
      const next = createPageCanvas();
      canvas = next.canvas;
      ctx = next.ctx;
      y = 95;
    }
  };

  drawHeader();

  for (const sec of sections) {
    if (sec.heading) {
      ensureSpace(60);
      ctx.fillStyle = '#124734';
      ctx.font = 'bold 23px "Be Vietnam Pro", Arial, sans-serif';
      for (const line of wrapText(ctx, sec.heading, maxTextWidth)) {
        ctx.fillText(line, marginX, y);
        y += 32;
      }
      y += 4;
    }

    ctx.fillStyle = '#1C1917';
    ctx.font = '20px "Be Vietnam Pro", Arial, sans-serif';
    for (const rawLine of sec.lines) {
      const wrapped = wrapText(ctx, rawLine, maxTextWidth);
      ensureSpace(wrapped.length * 30 + 12);
      for (const wLine of wrapped) {
        ctx.fillText(wLine, marginX, y);
        y += 29;
      }
      y += 6;
    }
    y += 14;
  }

  finalizePage();
  doc.save(filename);
  return doc.output('datauristring');
}

export function exportReferencesToPdf(refs: ReferenceItem[]) {
  const sections = refs.map((r) => ({
    heading: `${r.indexNumber}. ${r.citationTag} ${r.title}`,
    lines: [
      `Mã tài liệu: ${r.code} | Nhóm: ${r.group} | Kiểm chứng: ${r.verificationStatus}${
        r.legalStatus ? ` | Hiệu lực: ${r.legalStatus}` : ''
      }`,
      `Tác giả / Cơ quan ban hành: ${r.authorOrIssuer} | Số/Ký hiệu: ${r.documentNumber}`,
      `Ngày ban hành: ${r.issuedDate} | Nơi xuất bản: ${r.publisher}`,
      `Tóm tắt: ${r.summary}`,
      `Mục bài thi sử dụng: ${r.usedInChapters.join(', ')} | Vai trò: ${r.usageRole}`,
    ],
  }));

  renderLinesToCanvasPdf(
    'DANH MỤC TÀI LIỆU THAM KHẢO & CƠ SỞ PHÁP LÝ (ĐẾN 17/12/2026)',
    'Cuộc thi tìm hiểu 60 năm Ngày truyền thống lực lượng Thanh tra Công an nhân dân (28/5/1967 – 28/5/2027)',
    sections,
    'Danh_muc_tai_lieu_tham_khao_Thanh_tra_CAND.pdf'
  );
}

export function exportReferencesToWord(refs: ReferenceItem[]) {
  const rowsHtml = refs
    .map(
      (r) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${r.indexNumber}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;"><strong>${r.code}</strong><br/>${r.citationTag}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;"><strong>${r.title}</strong><br/><em>${r.group}</em></td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${r.authorOrIssuer}<br/>Số hiệu: ${r.documentNumber}<br/>Ngày: ${r.issuedDate}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${r.summary}<br/><em>Sử dụng tại: ${r.usedInChapters.join(', ')}</em></td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${r.usageRole}<br/>(${r.verificationStatus}${
        r.legalStatus ? ` · ${r.legalStatus}` : ''
      })</td>
      </tr>`
    )
    .join('');

  const html = `
  <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
  <head><meta charset="utf-8"><title>Danh mục tài liệu tham khảo</title></head>
  <body style="font-family: Arial, sans-serif; line-height: 1.5;">
    <p style="color:#800000;font-weight:bold;">SẢN PHẨM DỰ THI – MÔ HÌNH MINH HỌA (CẬP NHẬT PHÁP LÝ ĐẾN 17/12/2026)</p>
    <h1 style="font-size:18pt;">DANH MỤC TÀI LIỆU THAM KHẢO</h1>
    <p>Cuộc thi tìm hiểu 60 năm Ngày truyền thống lực lượng Thanh tra Công an nhân dân (28/5/1967 – 28/5/2027)</p>
    <table style="border-collapse:collapse;width:100%;font-size:10.5pt;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #cbd5e1;padding:6px;">STT</th>
          <th style="border:1px solid #cbd5e1;padding:6px;">Mã</th>
          <th style="border:1px solid #cbd5e1;padding:6px;">Tên tài liệu & Nhóm</th>
          <th style="border:1px solid #cbd5e1;padding:6px;">Cơ quan / Số hiệu / Ngày</th>
          <th style="border:1px solid #cbd5e1;padding:6px;">Tóm tắt & Vị trí trích dẫn</th>
          <th style="border:1px solid #cbd5e1;padding:6px;">Phân loại & Hiệu lực</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </body></html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Danh_muc_tai_lieu_tham_khao_Thanh_tra_CAND.doc';
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCasesToExcel(cases: MockCase[]) {
  const rows = cases
    .map(
      (c, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${c.caseCode}</td>
        <td>${c.createdAt}</td>
        <td>${c.petitionType}</td>
        <td>${c.title}</td>
        <td>${c.domain}</td>
        <td>${c.assignedDepartment}</td>
        <td>${c.assignedOfficer}</td>
        <td>${c.deadlineDate}</td>
        <td>${c.status}</td>
      </tr>`
    )
    .join('');

  const html = `
  <html xmlns:x="urn:schemas-microsoft-com:office:excel">
  <head><meta charset="utf-8"></head>
  <body>
    <table border="1">
      <tr><th colspan="10">BÁO CÁO TỔNG HỢP HỒ SƠ MÔ PHỎNG (DỮ LIỆU GIẢ LẬP – KHÔNG PHẢI HỒ SƠ THẬT)</th></tr>
      <tr>
        <th>STT</th><th>Mã hồ sơ</th><th>Ngày tiếp nhận</th><th>Loại đơn</th><th>Trích yếu</th>
        <th>Lĩnh vực</th><th>Bộ phận phụ trách</th><th>Cán bộ giả định</th><th>Thời hạn</th><th>Trạng thái</th>
      </tr>
      ${rows}
    </table>
  </body></html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Bao_cao_ho_so_mo_phong_Thanh_tra_so.xls';
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCasesToPdf(cases: MockCase[]) {
  const sections = cases.map((c, idx) => ({
    heading: `${idx + 1}. ${c.caseCode} – ${c.petitionType} (${c.status})`,
    lines: [
      `Trích yếu: ${c.title}`,
      `Ngày tiếp nhận mẫu: ${c.createdAt} | Lĩnh vực: ${c.domain}`,
      `Bộ phận phụ trách: ${c.assignedDepartment} | Cán bộ: ${c.assignedOfficer}`,
      `Thời hạn / Tham chiếu pháp lý (Thông tư 176/2026/TT-BCA): ${c.deadlineDate}`,
    ],
  }));

  renderLinesToCanvasPdf(
    'BÁO CÁO THỐNG KÊ HỒ SƠ MÔ PHỎNG (DỮ LIỆU GIẢ LẬP)',
    'Mô hình minh họa sáng kiến "Thanh tra số – Kết nối với Nhân dân" · Không chứa dữ liệu công dân thật',
    sections,
    'Bao_cao_ho_so_mo_phong_Thanh_tra_so.pdf'
  );
}

export function exportSingleDocumentPdf(title: string, source: string, pages: string[], filename: string) {
  const sections = pages.map((content, idx) => ({
    heading: `Trang tư liệu ${idx + 1}`,
    lines: content.split('\n').filter((l) => l.trim().length > 0),
  }));
  renderLinesToCanvasPdf(title, `Nguồn tham khảo: ${source}`, sections, filename);
}

export function formatReferenceCitation(ref: ReferenceItem): string {
  const statusPart = ref.legalStatus ? ` [Tình trạng hiệu lực: ${ref.legalStatus}]` : '';
  return `${ref.citationTag} ${ref.authorOrIssuer} (${ref.issuedDate}), "${ref.title}", Ký hiệu: ${ref.documentNumber}, ${ref.publisher}.${statusPart} Truy cập ngày ${ref.accessedDate} tại ${ref.officialUrl}.`;
}
