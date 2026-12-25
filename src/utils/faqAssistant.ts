import { FaqItem, LegalDocumentRecord, LegalStatus } from '../types';

export const STRICT_INSUFFICIENT_BASIS_MESSAGE =
  'Chưa đủ cơ sở để đưa ra hướng dẫn chính xác. Vui lòng đối chiếu văn bản gốc hoặc liên hệ cơ quan có thẩm quyền.';

export interface StructuredAssistantAnswer {
  matched: boolean;
  answer: string;
  legalBasisName?: string;
  documentNumber?: string;
  appliedArticles?: string;
  legalStatusLabel?: LegalStatus;
  officialUrl?: string;
  lastVerifiedDate?: string;
  relatedRoute?: string;
  relatedRouteLabel?: string;
  fallbackMessage?: string;
}

const STOP_WORDS = new Set([
  'là',
  'gì',
  'như',
  'thế',
  'nào',
  'có',
  'không',
  'của',
  'và',
  'trong',
  'theo',
  'về',
  'cho',
  'tôi',
  'bạn',
  'này',
  'được',
  'khi',
  'làm',
  'sao',
  'bao',
  'nhiêu',
  'mấy',
  'các',
  'những',
  'một',
  'với',
  'đến',
  'tại',
  'năm',
  'cụ',
  'thể',
  'hay',
  'hoặc',
  'viên',
  'thanh',
  'tra',
  'công',
  'an',
  '2025',
  '2026',
  '2027',
]);

const OUT_OF_SCOPE_TRIGGERS = [
  'lương',
  'phụ cấp',
  'tiền thưởng',
  'bảo hiểm',
  'biên chế',
  'thuế',
  'thời tiết',
  'giá vàng',
  'chứng khoán',
  'bóng đá',
  'tỷ giá',
  'chỉ tiêu tuyển sinh',
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[?,.;:()[\]"'“”]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Tìm câu trả lời có cấu trúc 7 trường trong kho tri thức lập trình sẵn và thư viện pháp lý.
 * Không gọi AI bên ngoài; trả về thông báo từ chối chuẩn nếu không đủ cơ sở khớp chính xác.
 */
export function findStructuredLegalAnswer(
  queryText: string,
  faqs: FaqItem[],
  legalDocs: LegalDocumentRecord[]
): StructuredAssistantAnswer {
  const q = queryText.trim();
  if (!q) {
    return {
      matched: false,
      answer: STRICT_INSUFFICIENT_BASIS_MESSAGE,
      fallbackMessage: STRICT_INSUFFICIENT_BASIS_MESSAGE,
    };
  }

  const lower = q.toLowerCase();

  // Exact FAQ question match
  const exactFaq = faqs.find((f) => f.question.toLowerCase() === lower);
  if (exactFaq) {
    return {
      matched: true,
      answer: exactFaq.answer,
      legalBasisName: exactFaq.legalBasisName,
      documentNumber: exactFaq.documentNumber,
      appliedArticles: exactFaq.appliedArticles,
      legalStatusLabel: exactFaq.legalStatusLabel,
      officialUrl: exactFaq.officialUrl,
      lastVerifiedDate: exactFaq.lastVerifiedDate,
      relatedRoute: exactFaq.relatedRoute,
      relatedRouteLabel: exactFaq.relatedRouteLabel,
    };
  }

  // Reject clearly out-of-scope / unverified topics immediately
  if (OUT_OF_SCOPE_TRIGGERS.some((trigger) => lower.includes(trigger))) {
    return {
      matched: false,
      answer: STRICT_INSUFFICIENT_BASIS_MESSAGE,
      fallbackMessage: STRICT_INSUFFICIENT_BASIS_MESSAGE,
    };
  }

  // Exact or clear document number match against LEGAL_LIBRARY_DATA
  const matchedDoc = legalDocs.find((doc) => {
    const docNumLower = doc.documentNumber.toLowerCase();
    const numericPrefix = docNumLower.split(' ')[0];
    return (
      numericPrefix.length >= 5 &&
      (lower.includes(docNumLower) || lower.includes(numericPrefix))
    );
  });

  const queryTokens = tokenize(lower);
  if (queryTokens.length === 0 && !matchedDoc) {
    return {
      matched: false,
      answer: STRICT_INSUFFICIENT_BASIS_MESSAGE,
      fallbackMessage: STRICT_INSUFFICIENT_BASIS_MESSAGE,
    };
  }

  // Score FAQs strictly using explicit keywords, doc numbers, and question text
  let bestFaq: FaqItem | null = null;
  let bestScore = 0;

  for (const item of faqs) {
    const qLower = item.question.toLowerCase();
    const docLower = item.documentNumber.toLowerCase();
    const kwList = (item.keywords || []).map((k) => k.toLowerCase());
    const kwText = kwList.join(' ');

    let score = 0;
    for (const kw of kwList) {
      if (kw.length >= 4 && lower.includes(kw)) {
        score += 4;
      }
    }
    for (const tok of queryTokens) {
      if (docLower.includes(tok)) {
        score += 4;
      } else if (kwText.includes(tok)) {
        score += 2;
      } else if (qLower.includes(tok)) {
        score += 1.5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestFaq = item;
    }
  }

  // Prioritize direct legal document match when query specifically asks about a document number
  // and no FAQ beats it cleanly
  if (matchedDoc && bestScore < 6) {
    return {
      matched: true,
      answer: matchedDoc.summary,
      legalBasisName: matchedDoc.title,
      documentNumber: matchedDoc.documentNumber,
      appliedArticles: matchedDoc.appliedProvisions,
      legalStatusLabel: matchedDoc.legalStatus,
      officialUrl: matchedDoc.officialUrl,
      lastVerifiedDate: matchedDoc.lastVerifiedDate,
      relatedRoute: `/tai-lieu?doc=${matchedDoc.id}`,
      relatedRouteLabel: `Xem hồ sơ văn bản ${matchedDoc.documentNumber}`,
    };
  }

  // Require strong confidence (>= 4 points) so unrelated queries never stretch into fake answers
  if (bestFaq && bestScore >= 4) {
    return {
      matched: true,
      answer: bestFaq.answer,
      legalBasisName: bestFaq.legalBasisName,
      documentNumber: bestFaq.documentNumber,
      appliedArticles: bestFaq.appliedArticles,
      legalStatusLabel: bestFaq.legalStatusLabel,
      officialUrl: bestFaq.officialUrl,
      lastVerifiedDate: bestFaq.lastVerifiedDate,
      relatedRoute: bestFaq.relatedRoute,
      relatedRouteLabel: bestFaq.relatedRouteLabel,
    };
  }

  return {
    matched: false,
    answer: STRICT_INSUFFICIENT_BASIS_MESSAGE,
    fallbackMessage: STRICT_INSUFFICIENT_BASIS_MESSAGE,
  };
}
