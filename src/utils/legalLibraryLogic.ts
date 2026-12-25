import { LegalDocumentRecord, LegalStatus, LegalTopicGroup } from '../types';

export interface LegalFilterCriteria {
  search: string;
  topicGroup: 'Tất cả' | LegalTopicGroup;
  legalStatus: 'Tất cả' | LegalStatus;
  issuer: string;
}

export function filterLegalDocuments(
  docs: LegalDocumentRecord[],
  criteria: LegalFilterCriteria
): LegalDocumentRecord[] {
  const q = criteria.search.trim().toLowerCase();
  return docs.filter((doc) => {
    if (criteria.topicGroup !== 'Tất cả' && doc.topicGroup !== criteria.topicGroup) {
      return false;
    }
    if (criteria.legalStatus !== 'Tất cả' && doc.legalStatus !== criteria.legalStatus) {
      return false;
    }
    if (criteria.issuer !== 'Tất cả' && doc.issuer !== criteria.issuer) {
      return false;
    }
    if (q) {
      const hay = `${doc.documentNumber} ${doc.title} ${doc.issuer} ${doc.summary} ${doc.appliedProvisions}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getLegalStatusBadgeStyle(status: LegalStatus): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'Còn hiệu lực':
      return {
        bg: 'bg-emerald-100 dark:bg-emerald-950/60',
        text: 'text-emerald-800 dark:text-emerald-300',
        border: 'border-emerald-300 dark:border-emerald-800',
      };
    case 'Hết hiệu lực một phần':
      return {
        bg: 'bg-amber-100 dark:bg-amber-950/60',
        text: 'text-amber-800 dark:text-amber-300',
        border: 'border-amber-300 dark:border-amber-800',
      };
    case 'Hết hiệu lực toàn bộ':
      return {
        bg: 'bg-red-100 dark:bg-red-950/60',
        text: 'text-red-800 dark:text-red-300',
        border: 'border-red-300 dark:border-red-800',
      };
    case 'Chưa có hiệu lực':
      return {
        bg: 'bg-sky-100 dark:bg-sky-950/60',
        text: 'text-sky-800 dark:text-sky-300',
        border: 'border-sky-300 dark:border-sky-800',
      };
    case 'Chưa kiểm chứng':
    default:
      return {
        bg: 'bg-stone-200 dark:bg-stone-800',
        text: 'text-stone-700 dark:text-stone-300',
        border: 'border-stone-300 dark:border-stone-700',
      };
  }
}

export function formatLegalCitation(doc: LegalDocumentRecord): string {
  return `${doc.title} (Số/ký hiệu: ${doc.documentNumber}, do ${doc.issuer} ban hành ngày ${doc.issuedDate}, hiệu lực từ ${doc.effectiveDate}, tình trạng: ${doc.legalStatus}; nguồn đối chiếu: ${doc.officialUrl}).`;
}
