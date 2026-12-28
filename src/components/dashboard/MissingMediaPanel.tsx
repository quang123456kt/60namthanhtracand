import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  PencilLine,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
  User,
  X,
} from 'lucide-react';
import { IMAGE_ASSETS } from '../../data/imageData';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { apiClient, ApiError } from '../../utils/apiClient';
import type { ImageAssetRecord, ImageVerificationStatus } from '../../types';

type MediaFilter = 'missing' | 'golden' | 'all' | 'ready' | 'updated';

const ALLOWED_IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif';

export const MissingMediaPanel: React.FC = () => {
  const {
    getResolvedImage,
    isServerOverridden,
    refreshMediaOverrides,
    resetImageOverride,
    serverMediaOverrides,
  } = useApp();

  const { systemStatus } = useAuth();
  const maxImageMb = systemStatus?.contestPreview ? 3 : 10;
  const [filter, setFilter] = useState<MediaFilter>('missing');
  const [search, setSearch] = useState('');
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Detail editor modal
  const [editingAsset, setEditingAsset] = useState<ImageAssetRecord | null>(null);
  const [draftSrc, setDraftSrc] = useState('');
  const [draftCaption, setDraftCaption] = useState('');
  const [draftProvider, setDraftProvider] = useState('');
  const [draftTimePeriod, setDraftTimePeriod] = useState('');
  const [draftSourceUrl, setDraftSourceUrl] = useState('');
  const [draftAuthor, setDraftAuthor] = useState('');
  const [draftStatus, setDraftStatus] = useState<ImageVerificationStatus>(
    'Đã kiểm chứng nguồn công khai'
  );
  const [savingModal, setSavingModal] = useState(false);
  const [uploadingModal, setUploadingModal] = useState(false);

  const rowFileInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const modalFileInput = useRef<HTMLInputElement | null>(null);

  const resolvedList = useMemo(
    () => IMAGE_ASSETS.map((item) => getResolvedImage(item.id) ?? item),
    [getResolvedImage]
  );

  const stats = useMemo(() => {
    const total = resolvedList.length;
    const missing = resolvedList.filter(
      (item) => !item.src?.trim() || item.verificationStatus === 'Chờ tác giả bổ sung ảnh chính thức'
    ).length;
    const golden = resolvedList.filter((item) => item.id.startsWith('img-golden-')).length;
    const ready = resolvedList.filter((item) => Boolean(item.src?.trim())).length;
    const updated = resolvedList.filter((item) => isServerOverridden(item.id)).length;
    return { total, missing, golden, ready, updated };
  }, [resolvedList, isServerOverridden]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resolvedList.filter((item) => {
      const isMissing =
        !item.src?.trim() || item.verificationStatus === 'Chờ tác giả bổ sung ảnh chính thức';
      if (filter === 'missing' && !isMissing) return false;
      if (filter === 'golden' && !item.id.startsWith('img-golden-')) return false;
      if (filter === 'ready' && !item.src?.trim()) return false;
      if (filter === 'updated' && !isServerOverridden(item.id)) return false;

      if (q) {
        const hay = `${item.orderLabel} ${item.name} ${item.title} ${item.sectionUsed} ${item.location} ${item.timePeriod}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resolvedList, filter, search, isServerOverridden]);

  const clearAlerts = () => {
    setFeedback('');
    setErrorMsg('');
  };

  const handleQuickUpload = async (asset: ImageAssetRecord, file: File) => {
    clearAlerts();
    if (file.size > maxImageMb * 1024 * 1024) {
      setErrorMsg(`Ảnh "${file.name}" vượt quá giới hạn ${maxImageMb} MB.`);
      return;
    }
    setUploadingId(asset.id);
    try {
      const uploaded = await apiClient.uploadMediaImage(file);
      await apiClient.saveMediaOverride(asset.id, {
        src: uploaded.url,
        caption: asset.caption,
        provider:
          asset.provider === 'Hồ sơ lưu trữ truyền thống được phép công bố'
            ? 'Tư liệu tác giả / cán bộ bổ sung'
            : asset.provider,
        timePeriod: asset.timePeriod,
        sourceArticleUrl: asset.sourceArticleUrl,
        author: asset.author === 'Chờ tác giả cập nhật' ? 'Tác giả bổ sung' : asset.author,
        verificationStatus: 'Đã kiểm chứng nguồn công khai',
      });
      resetImageOverride(asset.id);
      await refreshMediaOverrides();
      setFeedback(`Đã tải lên và lưu vĩnh viễn ảnh cho mục ${asset.orderLabel} (${asset.name}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tải ảnh lên máy chủ. Vui lòng thử lại.'
      );
    } finally {
      setUploadingId(null);
      const inputEl = rowFileInputs.current[asset.id];
      if (inputEl) inputEl.value = '';
    }
  };

  const openEditor = (asset: ImageAssetRecord) => {
    clearAlerts();
    setEditingAsset(asset);
    setDraftSrc(asset.src || '');
    setDraftCaption(asset.caption || '');
    setDraftProvider(asset.provider || '');
    setDraftTimePeriod(asset.timePeriod || '');
    setDraftSourceUrl(asset.sourceArticleUrl || '');
    setDraftAuthor(asset.author || '');
    setDraftStatus(asset.verificationStatus);
  };

  const handleModalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    if (file.size > maxImageMb * 1024 * 1024) {
      setErrorMsg('Vui lòng chọn ảnh tối đa ' + maxImageMb + ' MB.');
      e.target.value = '';
      return;
    }
    setUploadingModal(true);
    try {
      const uploaded = await apiClient.uploadMediaImage(file);
      setDraftSrc(uploaded.url);
      setDraftStatus('Đã kiểm chứng nguồn công khai');
      setFeedback(`Đã tải tệp "${file.name}" lên máy chủ. Nhấn "Lưu & Xuất bản" để áp dụng.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải tệp ảnh lên máy chủ.');
    } finally {
      setUploadingModal(false);
      e.target.value = '';
    }
  };

  const handleModalSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    clearAlerts();
    setSavingModal(true);
    try {
      await apiClient.saveMediaOverride(editingAsset.id, {
        src: draftSrc.trim(),
        caption: draftCaption.trim(),
        provider: draftProvider.trim(),
        timePeriod: draftTimePeriod.trim(),
        sourceArticleUrl: draftSourceUrl.trim(),
        author: draftAuthor.trim(),
        verificationStatus: draftStatus,
      });
      resetImageOverride(editingAsset.id);
      await refreshMediaOverrides();
      setFeedback(`Đã cập nhật và xuất bản thông tin ảnh ${editingAsset.orderLabel}.`);
      setEditingAsset(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể lưu thay đổi ảnh.');
    } finally {
      setSavingModal(false);
    }
  };

  const handleReset = async (asset: ImageAssetRecord) => {
    clearAlerts();
    setUploadingId(asset.id);
    try {
      await apiClient.resetMediaOverride(asset.id);
      resetImageOverride(asset.id);
      await refreshMediaOverrides();
      setFeedback(`Đã khôi phục mặc định cho mục ${asset.orderLabel}.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể khôi phục mặc định.');
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
              Kho tư liệu hình ảnh toàn hệ thống
            </p>
            <h1 className="mt-1 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <ImagePlus className="h-6 w-6 text-[#800000] dark:text-amber-300" />
              Bổ sung &amp; Quản lý ảnh tư liệu còn thiếu
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
              Mọi ảnh tải lên tại đây được lưu trữ an toàn trên máy chủ và tự động hiển thị đồng bộ trên Trang sử vàng, Bảo tàng số, Dòng thời gian, Thư viện số và Trang Tác giả. Hỗ trợ JPG, PNG, WebP, GIF (tối đa {maxImageMb} MB/ảnh, không nhận SVG).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              clearAlerts();
              void refreshMediaOverrides();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5">
            <p className="text-xs text-stone-500">Tổng vị trí ảnh</p>
            <p className="mt-1 font-editorial text-2xl font-bold text-stone-900 dark:text-white">
              {stats.total}
            </p>
          </div>
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3.5">
            <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">
              Còn thiếu / Chờ bổ sung
            </p>
            <p className="mt-1 font-editorial text-2xl font-bold text-amber-900 dark:text-amber-200">
              {stats.missing}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/25 p-3.5">
            <p className="text-xs text-[#124734] dark:text-emerald-300 font-medium">Đã có ảnh hiển thị</p>
            <p className="mt-1 font-editorial text-2xl font-bold text-[#124734] dark:text-emerald-200">
              {stats.ready}
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5">
            <p className="text-xs text-stone-500">Đã lưu trên máy chủ</p>
            <p className="mt-1 font-editorial text-2xl font-bold text-[#800000] dark:text-amber-300">
              {stats.updated}
            </p>
          </div>
        </div>

        {/* Alerts */}
        {feedback && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback('')} aria-label="Đóng thông báo">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs sm:text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} aria-label="Đóng cảnh báo">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Filters & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'missing', label: `Còn thiếu (${stats.missing})` },
                { id: 'golden', label: `Trang sử vàng (${stats.golden})` },
                { id: 'all', label: `Tất cả (${stats.total})` },
                { id: 'ready', label: `Đã có ảnh (${stats.ready})` },
                { id: 'updated', label: `Đã cập nhật (${stats.updated})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'bg-[#800000] text-white'
                    : 'border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã ảnh (IMG-16), Trang sử vàng..."
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-9 pr-3 py-1.5 text-xs sm:text-sm"
            />
          </div>
        </div>

        {/* Media Slots Grid */}
        {filteredList.length === 0 ? (
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 py-12 px-4 text-center text-sm text-stone-500">
            {filter === 'missing'
              ? 'Toàn bộ các vị trí ảnh đã được bổ sung đầy đủ.'
              : 'Không tìm thấy vị trí ảnh nào khớp với bộ lọc hiện tại.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredList.map((item) => {
              const hasImg = Boolean(item.src?.trim());
              const isMissing =
                !hasImg || item.verificationStatus === 'Chờ tác giả bổ sung ảnh chính thức';
              const isOverridden = isServerOverridden(item.id);
              const serverMeta = serverMediaOverrides[item.id];
              const isBusy = uploadingId === item.id;

              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border overflow-hidden flex flex-col justify-between bg-white dark:bg-stone-950 ${
                    isMissing
                      ? 'border-amber-300/90 dark:border-amber-800/80'
                      : 'border-stone-200 dark:border-stone-800'
                  }`}
                >
                  <div>
                    <div className="relative h-44 bg-stone-100 dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 overflow-hidden">
                      {hasImg ? (
                        <img
                          src={item.src}
                          alt={item.altText}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full ${
                            item.id === 'img-golden-uncle-ho-1957'
                              ? 'object-contain bg-[#4A0505]'
                              : item.id === 'img-golden-hero-2025'
                              ? 'object-contain bg-[#F4F3F1]'
                              : 'object-cover'
                          }`}
                        />
                      ) : item.fallbackGraphic === 'author-portrait' ? (
                        <div className="h-full w-full flex flex-col items-center justify-center text-stone-400 p-4 text-center">
                          <User className="h-11 w-11" />
                          <span className="mt-2 text-xs font-semibold text-stone-600 dark:text-stone-300">
                            Chưa có ảnh chân dung tác giả
                          </span>
                        </div>
                      ) : (
                        <div className="h-full w-full flex flex-col items-center justify-center p-4 text-center bg-amber-50/40 dark:bg-amber-950/20">
                          <Camera className="h-9 w-9 text-amber-600 dark:text-amber-400" />
                          <span className="mt-2 text-xs font-semibold text-stone-700 dark:text-stone-200">
                            Khung chờ bổ sung ảnh chính thức
                          </span>
                          <span className="mt-0.5 text-[11px] text-stone-500 line-clamp-1">
                            {item.timePeriod}
                          </span>
                        </div>
                      )}

                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="rounded-md bg-stone-900/85 px-2 py-0.5 font-mono text-[11px] font-bold text-[#F6DE86]">
                          {item.orderLabel}
                        </span>
                        {isOverridden && (
                          <span className="rounded-md bg-[#124734] px-2 py-0.5 text-[10px] font-semibold text-white">
                            Đã lưu máy chủ
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-sm font-bold text-stone-900 dark:text-white leading-snug">
                          {item.name}
                        </h2>
                        {isMissing ? (
                          <span className="shrink-0 rounded bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                            Còn thiếu
                          </span>
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Đầy đủ
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-stone-600 dark:text-stone-400">
                        <strong className="text-stone-700 dark:text-stone-300">Hiển thị tại:</strong>{' '}
                        {item.sectionUsed}
                      </p>

                      {item.recommendedSource && (
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          <strong>Nguồn gợi ý:</strong> {item.recommendedSource}
                        </p>
                      )}

                      {serverMeta?.updatedAt && (
                        <p className="text-[11px] text-stone-400 font-mono">
                          Cập nhật: {serverMeta.updatedAt.slice(0, 16).replace('T', ' ')}
                          {serverMeta.updatedByName ? ` · ${serverMeta.updatedByName}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/60 px-4 py-3 flex flex-wrap items-center gap-2">
                    <input
                      ref={(el) => {
                        rowFileInputs.current[item.id] = el;
                      }}
                      type="file"
                      accept={ALLOWED_IMAGE_ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleQuickUpload(item, file);
                      }}
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => rowFileInputs.current[item.id]?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527] disabled:opacity-60"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {isBusy ? 'Đang tải...' : hasImg ? 'Thay ảnh' : 'Tải ảnh lên'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditor(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      <PencilLine className="h-3.5 w-3.5" />
                      URL / Chú thích
                    </button>

                    {isOverridden && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReset(item)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1.5 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                        title="Khôi phục trạng thái mặc định"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Khôi phục
                      </button>
                    )}

                    {item.sourceArticleUrl && (
                      <a
                        href={item.sourceArticleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#800000] dark:text-amber-300 hover:underline"
                      >
                        Nguồn
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit URL / Metadata Modal */}
      {editingAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Cập nhật ảnh ${editingAsset.orderLabel}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingAsset(null);
          }}
        >
          <form
            onSubmit={handleModalSave}
            className="w-full max-w-xl rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B91C1C] dark:text-amber-400">
                  {editingAsset.orderLabel} · {editingAsset.location}
                </p>
                <h2 className="mt-1 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                  {editingAsset.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                aria-label="Đóng cửa sổ chỉnh sửa"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {draftSrc.trim() && (
              <div className="h-44 overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-stone-950">
                <img
                  src={draftSrc}
                  alt="Xem trước ảnh"
                  referrerPolicy="no-referrer"
                  className={`h-full w-full ${
                    editingAsset.id === 'img-golden-uncle-ho-1957'
                      ? 'object-contain bg-[#4A0505]'
                      : editingAsset.id === 'img-golden-hero-2025'
                      ? 'object-contain bg-[#F4F3F1]'
                      : 'object-cover'
                  }`}
                />
              </div>
            )}

            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-3.5 text-xs space-y-2.5">
              <p className="font-semibold text-stone-800 dark:text-stone-200">
                Tải tệp ảnh từ máy (JPG, PNG, WebP, GIF · tối đa {maxImageMb} MB) hoặc dán URL hợp lệ
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={modalFileInput}
                  type="file"
                  accept={ALLOWED_IMAGE_ACCEPT}
                  onChange={handleModalFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingModal}
                  onClick={() => modalFileInput.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527] disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingModal ? 'Đang tải tệp...' : 'Chọn tệp ảnh'}
                </button>
                {draftSrc && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSrc('');
                      setDraftStatus('Chờ tác giả bổ sung ảnh chính thức');
                    }}
                    className="rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1.5 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    Xóa ảnh (về khung chờ)
                  </button>
                )}
              </div>
              <input
                type="text"
                value={draftSrc}
                onChange={(e) => setDraftSrc(e.target.value)}
                placeholder="https://... hoặc /api/media/files/..."
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Chú thích hiển thị
                </label>
                <textarea
                  rows={2}
                  value={draftCaption}
                  onChange={(e) => setDraftCaption(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Đơn vị cung cấp / Nguồn
                </label>
                <input
                  type="text"
                  value={draftProvider}
                  onChange={(e) => setDraftProvider(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Thời gian chụp / Bối cảnh
                </label>
                <input
                  type="text"
                  value={draftTimePeriod}
                  onChange={(e) => setDraftTimePeriod(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Tác giả ảnh
                </label>
                <input
                  type="text"
                  value={draftAuthor}
                  onChange={(e) => setDraftAuthor(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Trạng thái kiểm chứng
                </label>
                <select
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as ImageVerificationStatus)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
                >
                  <option value="Đã kiểm chứng nguồn công khai">Đã kiểm chứng nguồn công khai</option>
                  <option value="Đồ họa minh họa dự thi">Đồ họa minh họa dự thi</option>
                  <option value="Chờ tác giả bổ sung ảnh chính thức">
                    Chờ tác giả bổ sung ảnh chính thức
                  </option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Đường dẫn bài viết / nguồn chính thức
                </label>
                <input
                  type="url"
                  value={draftSourceUrl}
                  onChange={(e) => setDraftSourceUrl(e.target.value)}
                  placeholder="https://bocongan.gov.vn/..."
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-stone-200 dark:border-stone-800 pt-3">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingModal || uploadingModal}
                className="rounded-lg bg-[#800000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660000] disabled:opacity-60"
              >
                {savingModal ? 'Đang lưu...' : 'Lưu & Xuất bản lên máy chủ'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
