import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Lock,
  MessageSquare,
  Paperclip,
  Search,
  Send,
  Star,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CitizenAuthPanel } from '../components/CitizenAuthPanel';
import { apiClient, ApiError, type CaseDetailPayload } from '../utils/apiClient';
import { STATUS_LABELS } from '../server/workflow';
import type { CaseLifecycleStatus, CaseRecord } from '../server/types';

const NINE_STAGE_STEPS: Array<{ status: CaseLifecycleStatus; label: string }> = [
  { status: 'NHAP', label: '1. Nháp' },
  { status: 'DA_GUI', label: '2. Đã gửi' },
  { status: 'CHO_BO_SUNG', label: '3. Chờ bổ sung' },
  { status: 'DA_TIEP_NHAN', label: '4. Đã tiếp nhận' },
  { status: 'DANG_XU_LY', label: '5. Đang xử lý' },
  { status: 'CHO_PHE_DUYET', label: '6. Chờ duyệt' },
  { status: 'YEU_CAU_CHINH_SUA', label: '7. Chỉnh sửa' },
  { status: 'DA_CO_KET_QUA', label: '8. Có kết quả' },
  { status: 'HOAN_THANH', label: '9. Hoàn thành' },
];

export const TrackCasePage: React.FC = () => {
  const { user, authStatus, authError, loadingAuth, refreshAuth, lastWsEventAt } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = searchParams.get('code') || '';

  const [myCases, setMyCases] = useState<CaseRecord[]>([]);
  const [queryCode, setQueryCode] = useState(initialCode);
  const [activeCode, setActiveCode] = useState(initialCode);
  const [detail, setDetail] = useState<CaseDetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [replyText, setReplyText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [uploadingSupp, setUploadingSupp] = useState(false);

  const [rating, setRating] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingFeedback, setRatingFeedback] = useState('');

  const loadListAndSelect = async (targetCode?: string) => {
    if (!user || user.roleCode === 'QUAN_TRI_VIEN') return;
    try {
      const listRes = await apiClient.listCases();
      setMyCases(listRes.items);
      const codeToLoad = targetCode || activeCode || listRes.items[0]?.caseCode || '';
      if (codeToLoad) {
        setQueryCode(codeToLoad);
        setActiveCode(codeToLoad);
        await fetchDetail(codeToLoad);
      }
    } catch (err) {
      setMyCases([]);
      if (err instanceof ApiError && err.errorKind !== 'unauthorized') {
        setErrorMsg(err.message);
      }
    }
  };

  const fetchDetail = async (code: string) => {
    if (!code.trim()) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    setErrorMsg('');
    try {
      const d = await apiClient.getCaseDetail(code.trim());
      setDetail(d);
      if (
        user?.roleCode === 'CONG_DAN' &&
        (d.caseRecord.status === 'DA_CO_KET_QUA' || d.caseRecord.status === 'HOAN_THANH') &&
        !d.caseRecord.citizenViewedAt
      ) {
        await apiClient.markCaseViewed(d.caseRecord.id).catch(() => undefined);
      }
    } catch (err) {
      setDetail(null);
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tìm thấy hoặc bạn không có quyền xem hồ sơ này.'
      );
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    const c = searchParams.get('code');
    if (c) {
      setQueryCode(c);
      setActiveCode(c);
    }
  }, [searchParams]);

  useEffect(() => {
    if (user) {
      void loadListAndSelect(searchParams.get('code') || undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, lastWsEventAt]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = queryCode.trim();
    setActiveCode(cleaned);
    if (cleaned) setSearchParams({ code: cleaned });
    void fetchDetail(cleaned);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !replyText.trim()) return;
    setSendingMsg(true);
    setErrorMsg('');
    try {
      await apiClient.postMessage(
        detail.caseRecord.id,
        replyText.trim(),
        detail.caseRecord.status === 'CHO_BO_SUNG' ? 'SUPPLEMENT_REPLY' : 'MESSAGE'
      );
      setReplyText('');
      await fetchDetail(detail.caseRecord.caseCode);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể gửi trao đổi.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleUploadSupplementFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !detail) return;
    setUploadingSupp(true);
    setErrorMsg('');
    try {
      await apiClient.uploadAttachment(detail.caseRecord.id, file);
      await fetchDetail(detail.caseRecord.caseCode);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải tệp bổ sung.');
    } finally {
      setUploadingSupp(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setErrorMsg('');
    setRatingFeedback('');
    try {
      await apiClient.rateCase(detail.caseRecord.id, rating, ratingComment);
      setRatingFeedback('Cảm ơn bạn! Đánh giá hài lòng đã được ghi nhận vào cơ sở dữ liệu.');
      setRatingComment('');
      await fetchDetail(detail.caseRecord.caseCode);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể gửi đánh giá.');
    }
  };

  if (loadingAuth) {
    return (
      <div className="py-16 text-center text-sm text-stone-500">Đang xác thực tài khoản, vui lòng chờ...</div>
    );
  }

  if (authStatus === 'network_error') {
    return (
      <div className="py-12 px-4 sm:px-6">
        <div className="mx-auto max-w-[680px] rounded-2xl border border-red-300 bg-red-50 dark:bg-red-950/30 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">
            {authError || 'Không thể kết nối máy chủ. Vui lòng thử lại.'}
          </p>
          <button
            type="button"
            onClick={() => void refreshAuth()}
            className="rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white"
          >
            Thử kết nối lại
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="py-10 px-4 sm:px-6">
        <div className="mx-auto max-w-[900px] space-y-6">
          {authStatus === 'expired' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              {authError || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'}
            </div>
          )}
          <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-5 flex items-start gap-3">
            <Lock className="h-5 w-5 text-[#800000] dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-bold text-[#800000] dark:text-amber-300">
                BẮT BUỘC ĐĂNG NHẬP ĐỂ TRA CỨU HỒ SƠ
              </p>
              <p className="mt-1 text-stone-700 dark:text-stone-300">
                Để bảo vệ dữ liệu cá nhân theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, hệ thống chỉ hiển thị nội dung và kết quả giải quyết cho đúng chủ tài khoản đã gửi hồ sơ hoặc cán bộ được phân công.
              </p>
            </div>
          </div>
          <CitizenAuthPanel
            title="Đăng nhập Công dân để tra cứu tiến độ"
            subtitle={initialCode ? `Sau khi đăng nhập, hệ thống sẽ kiểm tra quyền sở hữu mã hồ sơ ${initialCode}.` : undefined}
            onSuccess={() => void loadListAndSelect(initialCode || undefined)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="py-8 sm:py-10 px-4 sm:px-6">
      <div className="mx-auto max-w-[1220px] space-y-6">
        <div
          role="status"
          className="rounded-xl border-2 border-[#800000] bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#800000] dark:text-amber-300 flex flex-wrap items-center justify-between gap-2"
        >
          <span>THỬ NGHIỆM – Không gửi thông tin vụ việc thật</span>
          <span className="text-[11px] font-medium text-stone-700 dark:text-stone-300">
            Nguy hiểm tức thời? Gọi ngay 113 hoặc liên hệ Công an gần nhất.
          </span>
        </div>
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#124734] dark:text-emerald-400">
              Tra cứu hồ sơ bảo mật · Chủ tài khoản: {user.fullName}
            </p>
            <h1 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
              Theo dõi tiến độ &amp; nhận kết quả giải quyết
            </h1>
          </div>
          <div className="flex gap-2">
            <Link
              to="/cong-dan"
              className="rounded-xl border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              Về Cổng Công dân
            </Link>
            <Link
              to="/tiep-nhan"
              className="rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d3527]"
            >
              + Gửi hồ sơ mới
            </Link>
          </div>
        </div>

        {/* Lookup Bar & Owned Cases Dropdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <form onSubmit={handleLookup} className="lg:col-span-7 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
              <input
                type="text"
                value={queryCode}
                onChange={(e) => setQueryCode(e.target.value)}
                placeholder="Nhập mã hồ sơ của bạn (VD: PA-2027-...)"
                aria-label="Mã hồ sơ cần tra cứu"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 pl-9 pr-3 py-2.5 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#124734] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0d3527]"
            >
              Tra cứu
            </button>
          </form>

          <div className="lg:col-span-5">
            <label htmlFor="owned-cases-select" className="block text-xs font-semibold text-stone-500 mb-1">
              Hồ sơ thuộc quyền truy cập của bạn ({myCases.length})
            </label>
            <select
              id="owned-cases-select"
              value={detail?.caseRecord.caseCode || activeCode}
              onChange={(e) => {
                const c = e.target.value;
                setQueryCode(c);
                setActiveCode(c);
                if (c) {
                  setSearchParams({ code: c });
                  void fetchDetail(c);
                }
              }}
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2.5 text-xs sm:text-sm font-mono"
            >
              <option value="">-- Chọn hồ sơ --</option>
              {myCases.map((c) => (
                <option key={c.id} value={c.caseCode}>
                  {c.caseCode} · {c.petitionType} ({STATUS_LABELS[c.status]})
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 p-4 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300 flex items-center gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingDetail ? (
          <div className="py-12 text-center text-sm text-stone-500">Đang tải chi tiết hồ sơ...</div>
        ) : !detail ? (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-10 text-center text-sm text-stone-500">
            Chọn một hồ sơ hoặc nhập mã hồ sơ hợp lệ của bạn để xem tiến độ xử lý.
          </div>
        ) : (
          <div className="space-y-6">
            {/* 9-Stage Progress Stepper */}
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 overflow-x-auto">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Chu trình 9 bước xử lý nghiệp vụ
                </span>
                <span className="rounded-lg bg-[#124734] px-3 py-1 text-xs font-bold text-white">
                  {STATUS_LABELS[detail.caseRecord.status]}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
                {NINE_STAGE_STEPS.map((st, idx) => {
                  const currentIdx = NINE_STAGE_STEPS.findIndex((x) => x.status === detail.caseRecord.status);
                  const reached = currentIdx >= idx;
                  const isCurrent = st.status === detail.caseRecord.status;
                  return (
                    <div
                      key={st.status}
                      className={`rounded-xl px-2 py-2 text-center text-[11px] font-semibold border ${
                        isCurrent
                          ? 'bg-[#800000] text-white border-[#800000]'
                          : reached
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#124734] dark:text-emerald-300 border-emerald-300'
                          : 'bg-stone-50 dark:bg-stone-950 text-stone-400 border-stone-200 dark:border-stone-800'
                      }`}
                    >
                      {st.label}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Summary, Published Result, Attachments & Rating */}
              <div className="lg:col-span-5 space-y-6">
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-lg font-bold text-[#800000] dark:text-amber-300">
                      {detail.caseRecord.caseCode}
                    </span>
                    <span className="text-xs font-semibold text-stone-500">
                      {detail.caseRecord.petitionType}
                    </span>
                  </div>
                  <h2 className="font-editorial text-lg font-bold text-stone-900 dark:text-white">
                    {detail.caseRecord.title}
                  </h2>
                  <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                    {detail.caseRecord.content}
                  </p>
                  <dl className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-stone-500">Đơn vị thụ lý / xử lý</dt>
                      <dd className="font-semibold text-right">
                        {detail.caseRecord.currentDepartmentName || 'Thanh tra CAND'}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-stone-500">Hạn giải quyết dự kiến</dt>
                      <dd className="font-mono">
                        {detail.caseRecord.dueAt ? detail.caseRecord.dueAt.slice(0, 10) : 'Chờ tiếp nhận'}
                      </dd>
                    </div>
                  </dl>

                  {/* Attachments Vault List */}
                  <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Tài liệu đính kèm ({detail.attachments.length})
                    </p>
                    {detail.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Paperclip className="h-3.5 w-3.5 shrink-0 text-[#124734]" />
                          <span className="truncate font-medium">{att.originalFilename}</span>
                        </div>
                        {att.scanStatus === 'CLEAN' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void apiClient
                                .downloadFile(
                                  `/api/cases/${detail.caseRecord.id}/attachments/${att.id}/download`,
                                  att.originalFilename
                                )
                                .catch((err) =>
                                  setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải tệp đính kèm.')
                                )
                            }
                            className="inline-flex items-center gap-1 text-[#124734] dark:text-emerald-400 font-semibold hover:underline shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Tải
                          </button>
                        ) : (
                          <span className="text-red-600 font-bold">Cách ly</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Published Official Result */}
                {detail.responses.length > 0 && (
                  <div className="rounded-2xl border-2 border-[#124734] bg-emerald-50/50 dark:bg-emerald-950/30 p-6 space-y-3">
                    <h3 className="font-editorial text-lg font-bold text-[#124734] dark:text-emerald-300 flex items-center gap-2">
                      <FileText className="h-5 w-5" />
                      Kết quả trả lời chính thức cho Công dân
                    </h3>
                    {detail.responses.map((resp) => (
                      <div key={resp.id} className="space-y-2 text-sm">
                        <p className="font-bold text-stone-900 dark:text-white">{resp.responseTitle}</p>
                        {resp.legalBasisText && (
                          <p className="text-xs text-stone-600 dark:text-stone-400">
                            <strong>Căn cứ:</strong> {resp.legalBasisText}
                          </p>
                        )}
                        <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 text-sm whitespace-pre-line">
                          {resp.responseBody}
                        </div>
                        <p className="text-[11px] text-stone-500">
                          Hình thức xác nhận:{' '}
                          {resp.signatureMode === 'DIGITAL_SIGNATURE'
                            ? 'Chữ ký số cơ quan'
                            : 'Phê duyệt điện tử bởi Lãnh đạo phụ trách (Web Approval)'}
                          {resp.publishedAt ? ` · Phát hành: ${resp.publishedAt.slice(0, 16).replace('T', ' ')}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* 1-5 Star Rating (when result published) */}
                {(detail.caseRecord.status === 'DA_CO_KET_QUA' || detail.caseRecord.status === 'HOAN_THANH') && (
                  <form
                    onSubmit={handleSubmitRating}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-3"
                  >
                    <h3 className="text-sm font-bold">Đánh giá mức độ hài lòng (1–5 sao)</h3>
                    {detail.rating ? (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Bạn đã đánh giá <strong>{detail.rating.rating}/5 sao</strong>
                        {detail.rating.comment ? ` · "${detail.rating.comment}"` : ''}
                      </p>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setRating(star)}
                              aria-label={`Chọn ${star} sao`}
                              className="p-1"
                            >
                              <Star
                                className={`h-6 w-6 ${
                                  star <= rating ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-stone-300'
                                }`}
                              />
                            </button>
                          ))}
                          <span className="ml-2 font-mono text-sm font-bold">{rating}/5</span>
                        </div>
                        <textarea
                          rows={2}
                          value={ratingComment}
                          onChange={(e) => setRatingComment(e.target.value)}
                          placeholder="Góp ý về thái độ phục vụ, thời gian giải quyết..."
                          className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-[#124734] px-4 py-2 text-xs sm:text-sm font-semibold text-white"
                        >
                          Gửi đánh giá hài lòng
                        </button>
                      </>
                    )}
                    {ratingFeedback && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{ratingFeedback}</p>
                    )}
                  </form>
                )}
              </div>

              {/* Right Column: Public Timeline + 2-way Citizen Messaging & Supplement Upload */}
              <div className="lg:col-span-7 space-y-6">
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-5">
                  <h3 className="font-editorial text-lg font-bold">Lịch sử xử lý hồ sơ</h3>
                  <div className="space-y-4">
                    {detail.history.map((ev, idx) => (
                      <div key={ev.id} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#124734] text-white">
                            {ev.toStatus === 'DA_CO_KET_QUA' || ev.toStatus === 'HOAN_THANH' ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <Clock className="h-4 w-4" />
                            )}
                          </div>
                          {idx < detail.history.length - 1 && (
                            <div className="w-0.5 flex-1 bg-stone-200 dark:bg-stone-800 my-1" />
                          )}
                        </div>
                        <div className="pb-3 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold">
                              {STATUS_LABELS[ev.toStatus as CaseLifecycleStatus] || ev.toStatus}
                            </span>
                            <span className="font-mono text-[11px] text-stone-400">
                              {ev.createdAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#124734] dark:text-emerald-400">
                            {ev.departmentName}
                          </p>
                          <p className="mt-1 text-sm text-stone-700 dark:text-stone-300">{ev.publicSummary}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2-Way Citizen <-> Officer Messaging & Supplement Upload */}
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-editorial text-lg font-bold flex items-center gap-2">
                      <MessageSquare className="h-5 w-5 text-[#124734]" />
                      Trao đổi &amp; Bổ sung tài liệu ({detail.messages.length})
                    </h3>

                    {user.roleCode === 'CONG_DAN' && (
                      <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#124734] px-3 py-1.5 text-xs font-semibold text-[#124734] dark:text-emerald-300 cursor-pointer hover:bg-emerald-50">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingSupp ? 'Đang tải...' : 'Tải thêm tài liệu bổ sung'}
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.docx"
                          disabled={uploadingSupp}
                          onChange={handleUploadSupplementFile}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>

                  {detail.caseRecord.status === 'CHO_BO_SUNG' && (
                    <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-800 dark:text-red-200">
                      <strong>Hồ sơ đang ở trạng thái Chờ bổ sung:</strong> Vui lòng gửi nội dung giải trình hoặc tải thêm tài liệu bên dưới để cán bộ tiếp tục xử lý.
                    </div>
                  )}

                  <div className="space-y-2.5 max-h-72 overflow-y-auto">
                    {detail.messages.length === 0 ? (
                      <p className="text-xs text-stone-500">Chưa có trao đổi nào.</p>
                    ) : (
                      detail.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl p-3 text-xs sm:text-sm ${
                            m.senderRole === 'CONG_DAN'
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 ml-4'
                              : 'bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 mr-4'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] text-stone-500 mb-1">
                            <span className="font-bold text-stone-800 dark:text-stone-200">
                              {m.senderDisplayLabel}
                            </span>
                            <span className="font-mono">{m.createdAt.slice(0, 16).replace('T', ' ')}</span>
                          </div>
                          <p className="text-stone-800 dark:text-stone-200">{m.body}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendMessage} className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={
                        detail.caseRecord.status === 'CHO_BO_SUNG'
                          ? 'Nhập nội dung bổ sung theo yêu cầu của cán bộ...'
                          : 'Gửi trao đổi tới cán bộ phụ trách...'
                      }
                      className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !replyText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#124734] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      Gửi
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
