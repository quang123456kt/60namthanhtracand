import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GitBranch,
  LayoutGrid,
  Printer,
  QrCode,
  Scale,
  Search,
  Table as TableIcon,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { REFERENCES_DATA } from '../data/references';
import {
  LEGAL_LIBRARY_DATA,
  LEGAL_STATUS_OPTIONS,
  LEGAL_TOPIC_GROUPS,
} from '../data/legalLibrary';
import {
  LegalDocumentRecord,
  LegalStatus,
  LegalTopicGroup,
  ReferenceGroup,
  ReferenceItem,
} from '../types';
import {
  exportReferencesToPdf,
  exportReferencesToWord,
  formatReferenceCitation,
} from '../utils/exporters';
import {
  filterLegalDocuments,
  formatLegalCitation,
  getLegalStatusBadgeStyle,
} from '../utils/legalLibraryLogic';
import { PdfPreviewModal } from '../components/PdfPreviewModal';

const GROUPS: ('Tất cả' | ReferenceGroup)[] = [
  'Tất cả',
  'Văn kiện của Đảng',
  'Văn bản quy phạm pháp luật',
  'Văn bản công khai của Bộ Công an',
  'Sách và tài liệu lịch sử',
  'Giáo trình, tài liệu nghiên cứu',
  'Báo chí, tạp chí',
  'Cổng thông tin điện tử',
  'Hình ảnh, video, tư liệu khác',
];

export const ReferencesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightedRefId = searchParams.get('ref');
  const highlightedDocId = searchParams.get('doc');
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState<'phap-ly' | 'references'>(() => {
    if (highlightedRefId) return 'references';
    if (tabParam === 'tai-lieu') return 'references';
    return 'phap-ly';
  });

  // --- Legal Library State ---
  const [legalSearch, setLegalSearch] = useState('');
  const [legalTopic, setLegalTopic] = useState<'Tất cả' | LegalTopicGroup>('Tất cả');
  const [legalStatus, setLegalStatus] = useState<'Tất cả' | LegalStatus>('Tất cả');
  const [legalIssuer, setLegalIssuer] = useState<string>('Tất cả');
  const [legalViewMode, setLegalViewMode] = useState<'card' | 'table'>('card');
  const [detailDoc, setDetailDoc] = useState<LegalDocumentRecord | null>(null);
  const [pdfDoc, setPdfDoc] = useState<LegalDocumentRecord | null>(null);
  const [qrDoc, setQrDoc] = useState<LegalDocumentRecord | null>(null);
  const [copiedDocId, setCopiedDocId] = useState<string | null>(null);

  // --- References State ---
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState<'Tất cả' | ReferenceGroup>('Tất cả');
  const [roleFilter, setRoleFilter] = useState<
    'Tất cả' | 'Tài liệu tác giả đã sử dụng' | 'Tài liệu gợi ý đọc thêm'
  >('Tất cả');
  const [sortOrder, setSortOrder] = useState<'index' | 'newest' | 'oldest'>('index');
  const [viewMode, setViewMode] = useState<'table' | 'card'>('card');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [detailRef, setDetailRef] = useState<ReferenceItem | null>(null);
  const [pdfRef, setPdfRef] = useState<ReferenceItem | null>(null);
  const [qrRef, setQrRef] = useState<ReferenceItem | null>(null);

  useEffect(() => {
    if (highlightedRefId) {
      setActiveTab('references');
      const found = REFERENCES_DATA.find((r) => r.id === highlightedRefId);
      if (found) setDetailRef(found);
    } else if (highlightedDocId) {
      setActiveTab('phap-ly');
      const foundDoc = LEGAL_LIBRARY_DATA.find((d) => d.id === highlightedDocId);
      if (foundDoc) setDetailDoc(foundDoc);
    } else if (tabParam === 'phap-ly') {
      setActiveTab('phap-ly');
    } else if (tabParam === 'tai-lieu') {
      setActiveTab('references');
    }
  }, [highlightedRefId, highlightedDocId, tabParam]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailDoc(null);
        setQrDoc(null);
        setDetailRef(null);
        setQrRef(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const issuerOptions = useMemo(() => {
    const uniq = Array.from(new Set(LEGAL_LIBRARY_DATA.map((d) => d.issuer)));
    return ['Tất cả', ...uniq];
  }, []);

  const legalStatusCounts = useMemo(() => {
    const counts: Record<LegalStatus, number> = {
      'Còn hiệu lực': 0,
      'Hết hiệu lực một phần': 0,
      'Hết hiệu lực toàn bộ': 0,
      'Chưa có hiệu lực': 0,
      'Chưa kiểm chứng': 0,
    };
    for (const d of LEGAL_LIBRARY_DATA) {
      counts[d.legalStatus] += 1;
    }
    return counts;
  }, []);

  const filteredLegalDocs = useMemo(
    () =>
      filterLegalDocuments(LEGAL_LIBRARY_DATA, {
        search: legalSearch,
        topicGroup: legalTopic,
        legalStatus,
        issuer: legalIssuer,
      }),
    [legalSearch, legalTopic, legalStatus, legalIssuer]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = REFERENCES_DATA.filter((r) => {
      if (group !== 'Tất cả' && r.group !== group) return false;
      if (roleFilter !== 'Tất cả' && r.usageRole !== roleFilter) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.code.toLowerCase().includes(q) &&
        !r.documentNumber.toLowerCase().includes(q) &&
        !r.authorOrIssuer.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortOrder === 'index') return list;

    const parseYear = (d: string) => {
      const m = d.match(/(\d{4})/);
      return m ? parseInt(m[1], 10) : 0;
    };

    return [...list].sort((a, b) =>
      sortOrder === 'newest'
        ? parseYear(b.issuedDate) - parseYear(a.issuedDate)
        : parseYear(a.issuedDate) - parseYear(b.issuedDate)
    );
  }, [search, group, roleFilter, sortOrder]);

  const handleCopyCitation = async (item: ReferenceItem) => {
    const text = formatReferenceCitation(item);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored in headless clipboard environments
    }
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyLegalCitation = async (doc: LegalDocumentRecord) => {
    const text = formatLegalCitation(doc);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored
    }
    setCopiedDocId(doc.id);
    window.setTimeout(() => setCopiedDocId(null), 2000);
  };

  const switchMainTab = (next: 'phap-ly' | 'references') => {
    setActiveTab(next);
    setSearchParams(next === 'phap-ly' ? { tab: 'phap-ly' } : { tab: 'tai-lieu' });
  };

  return (
    <div className="py-10 sm:py-14 px-4 sm:px-6">
      <div className="mx-auto max-w-[1320px]">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
              Quản lý nguồn trích dẫn &amp; Cập nhật hiệu lực văn bản đến 17/12/2026
            </p>
            <h1 className="mt-2 font-editorial text-3xl sm:text-4xl font-bold text-stone-900 dark:text-white">
              {activeTab === 'phap-ly'
                ? 'Cơ sở pháp lý và văn bản nghiệp vụ'
                : 'Danh mục tài liệu tham khảo'}
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              {activeTab === 'phap-ly' ? (
                <>
                  Hệ thống hóa <strong>{LEGAL_LIBRARY_DATA.length} văn bản</strong> theo{' '}
                  <strong>10 nhóm chuyên đề</strong> và <strong>5 trạng thái hiệu lực</strong>. Tách biệt rạch ròi quy định hiện hành (Luật Thanh tra 84/2025/QH15, Nghị định 273/2025/NĐ-CP, Luật 136/2025/QH15, Thông tư 131, 172, 176/2026/TT-BCA) với văn bản đã hết hiệu lực.
                </>
              ) : (
                <>
                  Phân biệt rõ <strong>tài liệu tác giả đã sử dụng</strong> và{' '}
                  <strong>tài liệu gợi ý đọc thêm</strong>. Bấm ký hiệu [01], [02]... từ các trang nội dung để liên kết hai chiều trực tiếp tới nguồn.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 no-print">
            <button
              type="button"
              onClick={() => exportReferencesToWord(filtered)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3.5 py-2 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <Download className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              Xuất Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => exportReferencesToPdf(filtered)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#800000] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#660000]"
            >
              <Download className="h-4 w-4" />
              Xuất PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3.5 py-2 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <Printer className="h-4 w-4" />
              In danh mục
            </button>
          </div>
        </div>

        {/* Top Module Switcher */}
        <div
          className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 dark:border-stone-800 pb-5 no-print"
          role="tablist"
          aria-label="Chuyển đổi mục tài liệu"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'phap-ly'}
            onClick={() => switchMainTab('phap-ly')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'phap-ly'
                ? 'bg-[#800000] text-white shadow-sm'
                : 'border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <Scale className="h-4 w-4 shrink-0" />
            CƠ SỞ PHÁP LÝ VÀ VĂN BẢN NGHIỆP VỤ ({LEGAL_LIBRARY_DATA.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'references'}
            onClick={() => switchMainTab('references')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'references'
                ? 'bg-[#124734] text-white shadow-sm'
                : 'border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            Danh mục tài liệu tham khảo [01]–[{String(REFERENCES_DATA.length).padStart(2, '0')}]
          </button>
        </div>

        {/* ============================================================ */}
        {/* TAB 1: CƠ SỞ PHÁP LÝ VÀ VĂN BẢN NGHIỆP VỤ                  */}
        {/* ============================================================ */}
        {activeTab === 'phap-ly' ? (
          <div className="mt-6 space-y-6">
            {/* Honesty & Date Verification Banner */}
            <div className="rounded-xl border border-amber-400/50 bg-amber-50/80 dark:bg-amber-950/30 p-4 text-xs sm:text-sm text-stone-800 dark:text-amber-100 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#B91C1C] dark:text-amber-400 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-[#800000] dark:text-amber-300">
                  Nguyên tắc đối chiếu hiệu lực (Mốc kiểm chứng: 17/12/2026)
                </p>
                <p className="leading-relaxed">
                  Các văn bản chưa đọc toàn văn chi tiết từng điều khoản (hoặc văn bản có khả năng sửa đổi cần tra cứu bản hợp nhất mới nhất như Bộ luật Tố tụng hình sự 101/2015/QH13 sửa đổi, Luật Bảo vệ bí mật nhà nước 29/2018/QH14) được ghi nhận trung thực là{' '}
                  <strong>&ldquo;Chờ đối chiếu điều khoản gốc&rdquo;</strong> hoặc gắn nhãn{' '}
                  <strong>&ldquo;Chưa kiểm chứng&rdquo;</strong> — tuyệt đối không bịa đặt số điều, khoản hay thời hạn xử lý.
                </p>
              </div>
            </div>

            {/* 5 Status Summary Pills */}
            <div className="flex flex-wrap gap-2 no-print" aria-label="Lọc nhanh theo 5 trạng thái hiệu lực">
              <button
                type="button"
                onClick={() => setLegalStatus('Tất cả')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  legalStatus === 'Tất cả'
                    ? 'border-[#800000] bg-[#800000] text-white'
                    : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300'
                }`}
              >
                Tất cả ({LEGAL_LIBRARY_DATA.length})
              </button>
              {LEGAL_STATUS_OPTIONS.map((st) => {
                const style = getLegalStatusBadgeStyle(st);
                const active = legalStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setLegalStatus(active ? 'Tất cả' : st)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                      style.bg
                    } ${style.text} ${style.border} ${
                      active ? 'ring-2 ring-[#800000]/50 dark:ring-amber-400/60' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    {st} ({legalStatusCounts[st]})
                  </button>
                );
              })}
            </div>

            {/* Filter Toolbar */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 no-print">
              <div className="md:col-span-4 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  value={legalSearch}
                  onChange={(e) => setLegalSearch(e.target.value)}
                  placeholder="Tìm số hiệu (176/2026, 84/2025, 136/2025), tên văn bản..."
                  aria-label="Tìm kiếm văn bản pháp luật"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 pl-9 pr-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={legalTopic}
                  onChange={(e) => setLegalTopic(e.target.value as 'Tất cả' | LegalTopicGroup)}
                  aria-label="Lọc theo 10 nhóm chuyên đề pháp lý"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                >
                  <option value="Tất cả">Chuyên đề: Tất cả 10 nhóm</option>
                  {LEGAL_TOPIC_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={legalIssuer}
                  onChange={(e) => setLegalIssuer(e.target.value)}
                  aria-label="Lọc theo cơ quan ban hành"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                >
                  {issuerOptions.map((iss) => (
                    <option key={iss} value={iss}>
                      {iss === 'Tất cả' ? 'Cơ quan ban hành: Tất cả' : iss}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 flex items-center justify-end gap-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 p-1">
                <button
                  type="button"
                  onClick={() => setLegalViewMode('card')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium ${
                    legalViewMode === 'card'
                      ? 'bg-[#800000] text-white'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Thẻ
                </button>
                <button
                  type="button"
                  onClick={() => setLegalViewMode('table')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium ${
                    legalViewMode === 'table'
                      ? 'bg-[#800000] text-white'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  Bảng
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
              <span>
                Đang hiển thị <strong>{filteredLegalDocs.length}</strong> / {LEGAL_LIBRARY_DATA.length} văn bản
              </span>
              {(legalSearch || legalTopic !== 'Tất cả' || legalStatus !== 'Tất cả' || legalIssuer !== 'Tất cả') && (
                <button
                  type="button"
                  onClick={() => {
                    setLegalSearch('');
                    setLegalTopic('Tất cả');
                    setLegalStatus('Tất cả');
                    setLegalIssuer('Tất cả');
                  }}
                  className="text-[#800000] dark:text-amber-300 font-semibold hover:underline"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>

            {/* Result Cards or Table */}
            {filteredLegalDocs.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-sm text-stone-500">
                Không tìm thấy văn bản pháp luật khớp với bộ lọc hiện tại.
              </div>
            ) : legalViewMode === 'table' ? (
              <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 uppercase text-stone-500">
                    <tr>
                      <th className="px-3 py-3">Số / Ký hiệu</th>
                      <th className="px-3 py-3">Tên văn bản &amp; Nhóm</th>
                      <th className="px-3 py-3">Ban hành / Hiệu lực</th>
                      <th className="px-3 py-3">Tình trạng hiệu lực</th>
                      <th className="px-3 py-3">Sửa đổi / Thay thế</th>
                      <th className="px-3 py-3 no-print">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {filteredLegalDocs.map((doc) => {
                      const stStyle = getLegalStatusBadgeStyle(doc.legalStatus);
                      return (
                        <tr key={doc.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                          <td className="px-3 py-3 font-mono font-bold text-[#800000] dark:text-amber-300 whitespace-nowrap">
                            {doc.documentNumber}
                          </td>
                          <td className="px-3 py-3 max-w-md">
                            <p className="font-semibold text-stone-900 dark:text-white">{doc.title}</p>
                            <p className="text-[11px] text-stone-500 mt-0.5">{doc.topicGroup}</p>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <p>{doc.issuer}</p>
                            <p className="font-mono text-[11px] text-stone-500">
                              BH: {doc.issuedDate} · HL: {doc.effectiveDate}
                            </p>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${stStyle.bg} ${stStyle.text} ${stStyle.border}`}
                            >
                              {doc.legalStatus}
                            </span>
                          </td>
                          <td className="px-3 py-3 max-w-xs text-[11px] text-stone-600 dark:text-stone-400">
                            {doc.replacedBy !== 'Không'
                              ? `Thay thế: ${doc.replacedBy}`
                              : `Sửa đổi: ${doc.amendedBy}`}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap no-print">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailDoc(doc)}
                                className="rounded bg-[#800000] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#660000]"
                              >
                                Chi tiết
                              </button>
                              <button
                                type="button"
                                onClick={() => setPdfDoc(doc)}
                                className="rounded border border-stone-300 dark:border-stone-700 px-2 py-1 text-[11px] font-medium hover:bg-stone-100"
                              >
                                PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {filteredLegalDocs.map((doc) => {
                  const stStyle = getLegalStatusBadgeStyle(doc.legalStatus);
                  return (
                    <article
                      key={doc.id}
                      className={`rounded-2xl border bg-white dark:bg-stone-900 p-5 flex flex-col justify-between ${
                        highlightedDocId === doc.id
                          ? 'border-[#800000] ring-2 ring-[#800000]/25'
                          : 'border-stone-200 dark:border-stone-800'
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#800000] dark:text-amber-300">
                            {doc.documentNumber}
                          </span>
                          <span
                            className={`inline-block rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${stStyle.bg} ${stStyle.text} ${stStyle.border}`}
                          >
                            {doc.legalStatus}
                          </span>
                        </div>

                        <p className="mt-1.5 text-[11px] font-medium text-[#124734] dark:text-emerald-400">
                          {doc.topicGroup}
                        </p>

                        <h2 className="mt-1 text-base font-bold text-stone-900 dark:text-white leading-snug">
                          {doc.title}
                        </h2>

                        <p className="mt-2 text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                          {doc.summary}
                        </p>

                        <dl className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3 text-xs">
                          <div>
                            <dt className="text-stone-500">Cơ quan ban hành</dt>
                            <dd className="font-semibold text-stone-900 dark:text-stone-100">{doc.issuer}</dd>
                          </div>
                          <div>
                            <dt className="text-stone-500">Ban hành / Hiệu lực</dt>
                            <dd className="font-mono text-stone-900 dark:text-stone-100">
                              {doc.issuedDate} · HL: {doc.effectiveDate}
                            </dd>
                          </div>
                          <div className="sm:col-span-2">
                            <dt className="text-stone-500">Sửa đổi / Thay thế</dt>
                            <dd className="text-stone-800 dark:text-stone-200">
                              {doc.replacedBy !== 'Không'
                                ? `Thay thế/Bãi bỏ: ${doc.replacedBy}`
                                : `Sửa đổi bởi: ${doc.amendedBy}`}
                            </dd>
                          </div>
                          <div className="sm:col-span-2">
                            <dt className="text-stone-500">Điều khoản áp dụng &amp; Ngày kiểm chứng</dt>
                            <dd className="text-stone-800 dark:text-stone-200">
                              {doc.appliedProvisions} <span className="text-stone-500">(Kiểm chứng: {doc.lastVerifiedDate})</span>
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="mt-4 pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 no-print">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailDoc(doc)}
                            className="rounded-lg bg-[#800000] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#660000]"
                          >
                            Xem chi tiết &amp; liên thông
                          </button>
                          <button
                            type="button"
                            onClick={() => setPdfDoc(doc)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527]"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Xem / Tải PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyLegalCitation(doc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1.5 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            {copiedDocId === doc.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedDocId === doc.id ? 'Đã chép' : 'Trích dẫn'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setQrDoc(doc)}
                          aria-label={`Mã QR của ${doc.documentNumber}`}
                          className="rounded-lg border border-stone-300 dark:border-stone-700 p-1.5 text-stone-600 dark:text-stone-300 hover:bg-stone-100"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ============================================================ */
          /* TAB 2: DANH MỤC TÀI LIỆU THAM KHẢO [01]–[18]                 */
          /* ============================================================ */
          <div>
            {/* Filter & Control Toolbar */}
            <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-3 no-print">
              <div className="md:col-span-4 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên tài liệu, mã tài liệu, số hiệu..."
                  aria-label="Tìm kiếm tài liệu tham khảo"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 pl-9 pr-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
                  aria-label="Lọc theo vai trò tài liệu"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                >
                  <option value="Tất cả">Vai trò: Tất cả</option>
                  <option value="Tài liệu tác giả đã sử dụng">Tài liệu tác giả đã sử dụng</option>
                  <option value="Tài liệu gợi ý đọc thêm">Tài liệu gợi ý đọc thêm</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as typeof sortOrder)}
                  aria-label="Sắp xếp tài liệu"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                >
                  <option value="index">Sắp xếp: Theo thứ tự trích dẫn</option>
                  <option value="newest">Sắp xếp: Thời gian mới nhất</option>
                  <option value="oldest">Sắp xếp: Thời gian lâu nhất</option>
                </select>
              </div>

              <div className="md:col-span-2 flex items-center justify-end gap-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('card')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium ${
                    viewMode === 'card'
                      ? 'bg-[#800000] text-white'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Thẻ
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium ${
                    viewMode === 'table'
                      ? 'bg-[#800000] text-white'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  Bảng
                </button>
              </div>
            </div>

            {/* 8 Category Filter Tabs */}
            <div className="mt-4 flex flex-wrap gap-1.5 no-print">
              {GROUPS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroup(g)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    group === g
                      ? 'bg-[#800000] text-white'
                      : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            {/* Content: Table or Card */}
            {viewMode === 'table' ? (
              <div className="mt-6 overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 text-xs uppercase text-stone-500 dark:text-stone-400">
                    <tr>
                      <th className="px-3 py-3">STT</th>
                      <th className="px-3 py-3">Mã / Ký hiệu</th>
                      <th className="px-3 py-3">Tên tài liệu &amp; Cơ quan ban hành</th>
                      <th className="px-3 py-3">Nhóm</th>
                      <th className="px-3 py-3">Ngày / Năm</th>
                      <th className="px-3 py-3">Vai trò &amp; Hiệu lực</th>
                      <th className="px-3 py-3 no-print">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {filtered.map((r) => (
                      <tr key={r.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/50">
                        <td className="px-3 py-3 font-mono tabular-nums">{r.indexNumber}</td>
                        <td className="px-3 py-3 font-mono whitespace-nowrap">
                          <div className="font-semibold text-[#800000] dark:text-amber-300">
                            {r.citationTag}
                          </div>
                          <div className="text-[11px] text-stone-500">{r.code}</div>
                        </td>
                        <td className="px-3 py-3 max-w-md">
                          <div className="font-semibold text-stone-900 dark:text-white">{r.title}</div>
                          <div className="text-xs text-stone-500 mt-0.5">
                            {r.authorOrIssuer} · Số hiệu: {r.documentNumber}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs">{r.group}</td>
                        <td className="px-3 py-3 font-mono text-xs whitespace-nowrap">{r.issuedDate}</td>
                        <td className="px-3 py-3 text-xs">
                          <div className="font-medium">{r.usageRole}</div>
                          <div className="text-stone-500">{r.verificationStatus}</div>
                          {r.legalStatus && (
                            <span
                              className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                getLegalStatusBadgeStyle(r.legalStatus).bg
                              } ${getLegalStatusBadgeStyle(r.legalStatus).text} ${
                                getLegalStatusBadgeStyle(r.legalStatus).border
                              }`}
                            >
                              {r.legalStatus}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap no-print">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailRef(r)}
                              className="rounded border border-stone-300 dark:border-stone-700 px-2 py-1 text-xs font-medium hover:bg-stone-100"
                            >
                              Chi tiết
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyCitation(r)}
                              className="rounded border border-stone-300 dark:border-stone-700 px-2 py-1 text-xs font-medium hover:bg-stone-100"
                            >
                              {copiedId === r.id ? 'Đã chép' : 'Trích dẫn'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
                {filtered.map((r) => (
                  <article
                    key={r.id}
                    className={`rounded-2xl border bg-white dark:bg-stone-900 p-5 flex flex-col justify-between ${
                      highlightedRefId === r.id
                        ? 'border-[#B91C1C] ring-2 ring-[#B91C1C]/20'
                        : 'border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                            #{r.indexNumber} {r.citationTag}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{r.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{r.group}</span>
                        </div>
                        {r.legalStatus && (
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                              getLegalStatusBadgeStyle(r.legalStatus).bg
                            } ${getLegalStatusBadgeStyle(r.legalStatus).text} ${
                              getLegalStatusBadgeStyle(r.legalStatus).border
                            }`}
                          >
                            {r.legalStatus}
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 text-base font-bold text-stone-900 dark:text-white leading-snug">
                        {r.title}
                      </h2>

                      <p className="mt-1.5 text-xs text-stone-600 dark:text-stone-400">
                        {r.authorOrIssuer} · Ký hiệu: <span className="font-mono">{r.documentNumber}</span> ·{' '}
                        {r.issuedDate}
                      </p>

                      <p className="mt-2.5 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                        {r.summary}
                      </p>

                      <div className="mt-3 text-xs text-stone-500 dark:text-stone-400 space-y-1">
                        <p>
                          <strong>Sử dụng tại:</strong> {r.usedInChapters.join(', ')}
                        </p>
                        <p>
                          <strong>Phân loại:</strong> {r.usageRole} · {r.verificationStatus}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 no-print">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailRef(r)}
                          className="rounded-lg bg-[#800000] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#660000]"
                        >
                          Xem chi tiết
                        </button>
                        {r.publicPdfAvailable && r.publicPdfPages && (
                          <button
                            type="button"
                            onClick={() => setPdfRef(r)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527]"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Xem PDF
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyCitation(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          {copiedId === r.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedId === r.id ? 'Đã sao chép' : 'Sao chép trích dẫn'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setQrRef(r)}
                        aria-label={`Mã QR của ${r.code}`}
                        className="rounded-lg border border-stone-300 dark:border-stone-700 p-1.5 text-stone-600 dark:text-stone-300 hover:bg-stone-100"
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Legal Document Detail Modal */}
        {detailDoc && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={detailDoc.title}
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailDoc(null);
            }}
          >
            <div className="w-full max-w-3xl rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#800000] dark:text-amber-300">
                      {detailDoc.documentNumber}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        getLegalStatusBadgeStyle(detailDoc.legalStatus).bg
                      } ${getLegalStatusBadgeStyle(detailDoc.legalStatus).text} ${
                        getLegalStatusBadgeStyle(detailDoc.legalStatus).border
                      }`}
                    >
                      {detailDoc.legalStatus}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-editorial text-xl font-bold text-stone-900 dark:text-white">
                    {detailDoc.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#124734] dark:text-emerald-400 font-medium">
                    {detailDoc.topicGroup}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailDoc(null)}
                  aria-label="Đóng chi tiết văn bản"
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <dl className="divide-y divide-stone-200 dark:divide-stone-800 text-xs sm:text-sm">
                {[
                  ['Tên văn bản', detailDoc.title],
                  ['Số, ký hiệu', detailDoc.documentNumber],
                  ['Cơ quan ban hành', detailDoc.issuer],
                  ['Ngày ban hành', detailDoc.issuedDate],
                  ['Ngày có hiệu lực', detailDoc.effectiveDate],
                  ['Ngày hết hiệu lực / Tình trạng', `${detailDoc.expiredDate} (${detailDoc.legalStatus})`],
                  ['Văn bản sửa đổi, bổ sung', detailDoc.amendedBy],
                  ['Văn bản thay thế hoặc bị thay thế', detailDoc.replacedBy],
                  ['Điều, khoản áp dụng', detailDoc.appliedProvisions],
                  ['Tên tệp PDF tải về', detailDoc.pdfFileName],
                  ['Ngày kiểm chứng gần nhất', detailDoc.lastVerifiedDate],
                ].map(([label, val]) => (
                  <div key={label} className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <dt className="font-semibold text-stone-600 dark:text-stone-400">{label}</dt>
                    <dd className="sm:col-span-2 text-stone-900 dark:text-stone-100">{val}</dd>
                  </div>
                ))}
              </dl>

              <div className="rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-4 text-xs sm:text-sm text-stone-700 dark:text-stone-300 space-y-2">
                <p>
                  <strong>Nội dung tóm tắt:</strong> {detailDoc.summary}
                </p>
                {detailDoc.notes && (
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    <strong>Ghi chú kiểm chứng:</strong> {detailDoc.notes}
                  </p>
                )}
              </div>

              {/* Amendment History */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5 mb-2">
                  <GitBranch className="h-3.5 w-3.5 text-[#800000]" />
                  Lịch sử sửa đổi, bổ sung / hiệu lực
                </h3>
                <ul className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300 list-disc pl-5">
                  {detailDoc.amendmentHistory.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>

              {/* Cross-linked Related Legal Documents */}
              {detailDoc.relatedDocIds.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                    Văn bản liên quan (Bấm để đối chiếu trực tiếp)
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {detailDoc.relatedDocIds.map((rid) => {
                      const rel = LEGAL_LIBRARY_DATA.find((d) => d.id === rid);
                      if (!rel) return null;
                      return (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setDetailDoc(rel)}
                          className="rounded-lg border border-stone-300 dark:border-stone-700 bg-[#FAF7EF] dark:bg-stone-950 px-3 py-1.5 text-xs font-medium hover:border-[#800000] transition-colors text-left"
                        >
                          <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                            {rel.documentNumber}
                          </span>{' '}
                          · {rel.legalStatus}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
                <a
                  href={detailDoc.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#124734] dark:text-emerald-400 hover:underline"
                >
                  Mở nguồn chính thức ({detailDoc.officialUrl})
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPdfDoc(detailDoc)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0d3527]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Xem &amp; Tải PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyLegalCitation(detailDoc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold hover:bg-stone-100"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedDocId === detailDoc.id ? 'Đã sao chép' : 'Sao chép trích dẫn'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Legal Doc QR Modal */}
        {qrDoc && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Mã QR văn bản pháp luật"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-stone-900 p-6 text-center shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold">Mã QR đối chiếu văn bản</h3>
                <button
                  type="button"
                  onClick={() => setQrDoc(null)}
                  aria-label="Đóng mã QR"
                  className="p-1 text-stone-500"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="inline-block rounded-xl border border-stone-200 bg-white p-3">
                <QRCodeSVG value={qrDoc.officialUrl} size={160} />
              </div>
              <p className="mt-3 text-xs font-bold text-[#800000] dark:text-amber-300">
                {qrDoc.documentNumber} · {qrDoc.legalStatus}
              </p>
              <p className="mt-1 text-xs font-semibold">{qrDoc.title}</p>
              <p className="mt-1 text-xs text-stone-500">{qrDoc.officialUrl}</p>
            </div>
          </div>
        )}

        {pdfDoc && (
          <PdfPreviewModal
            open={true}
            onClose={() => setPdfDoc(null)}
            title={`${pdfDoc.documentNumber} – ${pdfDoc.title}`}
            source={`${pdfDoc.issuer} (${pdfDoc.issuedDate}) · Tình trạng: ${pdfDoc.legalStatus}`}
            pages={pdfDoc.previewExcerpt}
            qrUrl={pdfDoc.officialUrl}
            downloadName={pdfDoc.pdfFileName}
          />
        )}

        {/* Reference Detail Modal */}
        {detailRef && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={detailRef.title}
          >
            <div className="w-full max-w-2xl rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
                <div>
                  <p className="text-xs font-mono font-semibold text-[#800000] dark:text-amber-300">
                    {detailRef.citationTag} · {detailRef.code} · {detailRef.group}
                  </p>
                  <h2 className="mt-1 font-editorial text-xl font-bold text-stone-900 dark:text-white">
                    {detailRef.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailRef(null)}
                  aria-label="Đóng chi tiết tài liệu"
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <dl className="mt-4 divide-y divide-stone-200 dark:divide-stone-800 text-sm">
                {[
                  ['Tác giả / Cơ quan ban hành', detailRef.authorOrIssuer],
                  ['Số, ký hiệu văn bản', detailRef.documentNumber],
                  ['Ngày ban hành / Năm xuất bản', detailRef.issuedDate],
                  ['Nhà xuất bản / Nơi lưu trữ', detailRef.publisher],
                  ['Trang / Điều khoản trích dẫn', detailRef.citedPages],
                  ['Phần bài thi sử dụng', detailRef.usedInChapters.join(', ')],
                  ['Vai trò sử dụng', detailRef.usageRole],
                  ['Trạng thái kiểm chứng', detailRef.verificationStatus],
                  ['Tình trạng hiệu lực', detailRef.legalStatus || 'Tài liệu lịch sử / Tham khảo'],
                  ['Ngày truy cập / Đối chiếu', detailRef.accessedDate],
                ].map(([label, val]) => (
                  <div key={label} className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <dt className="font-semibold text-stone-600 dark:text-stone-400">{label}</dt>
                    <dd className="sm:col-span-2 text-stone-900 dark:text-stone-100">{val}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-4 rounded-xl bg-stone-50 dark:bg-stone-950 p-4 text-sm text-stone-700 dark:text-stone-300">
                <strong>Nội dung tóm tắt:</strong> {detailRef.summary}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <a
                  href={detailRef.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#124734] dark:text-emerald-400 hover:underline"
                >
                  Đường dẫn nguồn chính thức ({detailRef.officialUrl})
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <Link
                  to="/dau-an-60-nam"
                  onClick={() => setDetailRef(null)}
                  className="text-xs font-semibold text-[#800000] dark:text-amber-300 hover:underline"
                >
                  Quay lại Dấu ấn 60 năm →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* QR Modal */}
        {qrRef && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Mã QR tài liệu tham khảo"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-stone-900 p-6 text-center shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold">Mã QR liên kết tài liệu</h3>
                <button
                  type="button"
                  onClick={() => setQrRef(null)}
                  aria-label="Đóng mã QR"
                  className="p-1 text-stone-500"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="inline-block rounded-xl border border-stone-200 bg-white p-3">
                <QRCodeSVG value={qrRef.officialUrl} size={160} />
              </div>
              <p className="mt-3 text-xs font-semibold">{qrRef.title}</p>
              <p className="mt-1 text-xs text-stone-500">{qrRef.officialUrl}</p>
            </div>
          </div>
        )}

        {pdfRef && pdfRef.publicPdfPages && (
          <PdfPreviewModal
            open={true}
            onClose={() => setPdfRef(null)}
            title={pdfRef.title}
            source={`${pdfRef.authorOrIssuer} (${pdfRef.issuedDate})`}
            pages={pdfRef.publicPdfPages}
            qrUrl={pdfRef.officialUrl}
            downloadName={`${pdfRef.code}.pdf`}
          />
        )}
      </div>
    </div>
  );
};
