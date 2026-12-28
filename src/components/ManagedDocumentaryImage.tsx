import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  PencilLine,
  RotateCcw,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiClient, ApiError } from '../utils/apiClient';
import { ImageVerificationStatus } from '../types';
import { ArchivalSampleFrame, CandDigitalPetitionSchematic } from './VietnamHeritageMotifs';

const ALLOWED_IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif';

interface ManagedDocumentaryImageProps {
  assetId: string;
  className?: string;
  imageHeightClass?: string;
  imageFit?: 'cover' | 'contain';
  imageBgClass?: string;
  showCaption?: boolean;
  compact?: boolean;
  captionTextClassName?: string;
}

export const ManagedDocumentaryImage: React.FC<ManagedDocumentaryImageProps> = ({
  assetId,
  className = '',
  imageHeightClass = 'h-56',
  imageFit = 'cover',
  imageBgClass = '',
  showCaption = true,
  compact = false,
  captionTextClassName = '',
}) => {
  const {
    getResolvedImage,
    authorEditMode,
    imageOverrides,
    isServerOverridden,
    refreshMediaOverrides,
    updateImageOverride,
    resetImageOverride,
  } = useApp();
  const { user, systemStatus } = useAuth();
  const canPersistServer = Boolean(
    user && (user.roleCode === 'QUAN_TRI_VIEN' || user.roleCode === 'LANH_DAO')
  );

  const maxImageMb = canPersistServer && systemStatus?.contestPreview ? 3 : 10;
  const record = getResolvedImage(assetId);
  const [editingOpen, setEditingOpen] = useState(false);
  const [draftSrc, setDraftSrc] = useState('');
  const [draftCaption, setDraftCaption] = useState('');
  const [draftProvider, setDraftProvider] = useState('');
  const [draftTimePeriod, setDraftTimePeriod] = useState('');
  const [draftSourceUrl, setDraftSourceUrl] = useState('');
  const [draftAuthor, setDraftAuthor] = useState('');
  const [draftStatus, setDraftStatus] = useState<ImageVerificationStatus>(
    'Đã kiểm chứng nguồn công khai'
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [editorNotice, setEditorNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!record) return null;

  const isLocalOverridden = Boolean(imageOverrides[assetId]);
  const isPublishedOverridden = isServerOverridden(assetId);
  const isOverridden = isLocalOverridden || isPublishedOverridden;

  const openEditor = () => {
    setDraftSrc(record.src);
    setDraftCaption(record.caption);
    setDraftProvider(record.provider);
    setDraftTimePeriod(record.timePeriod);
    setDraftSourceUrl(record.sourceArticleUrl);
    setDraftAuthor(record.author);
    setDraftStatus(record.verificationStatus);
    setEditorError('');
    setEditorNotice('');
    setEditingOpen(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditorError('');
    setEditorNotice('');

    if (file.size > maxImageMb * 1024 * 1024) {
      setEditorError('Vui lòng chọn ảnh tối đa ' + maxImageMb + ' MB.');
      e.target.value = '';
      return;
    }

    if (canPersistServer) {
      setUploading(true);
      try {
        const uploaded = await apiClient.uploadMediaImage(file);
        setDraftSrc(uploaded.url);
        setDraftStatus('Đã kiểm chứng nguồn công khai');
        setEditorNotice(`Đã tải "${file.name}" lên máy chủ. Nhấn "Lưu & Xuất bản" để áp dụng cho toàn trang.`);
      } catch (err) {
        setEditorError(err instanceof ApiError ? err.message : 'Không thể tải tệp ảnh lên máy chủ.');
      } finally {
        setUploading(false);
        e.target.value = '';
      }
      return;
    }

    // Unauthenticated / non-admin preview only
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftSrc(reader.result);
        setDraftStatus('Đã kiểm chứng nguồn công khai');
        setEditorNotice('Đang ở chế độ xem trước cục bộ trên trình duyệt này.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError('');

    if (canPersistServer) {
      setSaving(true);
      try {
        await apiClient.saveMediaOverride(assetId, {
          src: draftSrc.trim(),
          caption: draftCaption.trim() || record.caption,
          provider: draftProvider.trim() || record.provider,
          timePeriod: draftTimePeriod.trim() || record.timePeriod,
          sourceArticleUrl: draftSourceUrl.trim(),
          author: draftAuthor.trim() || record.author,
          verificationStatus: draftStatus,
        });
        resetImageOverride(assetId);
        await refreshMediaOverrides();
        setEditingOpen(false);
      } catch (err) {
        setEditorError(err instanceof ApiError ? err.message : 'Không thể lưu ảnh lên máy chủ.');
      } finally {
        setSaving(false);
      }
      return;
    }

    updateImageOverride(assetId, {
      src: draftSrc.trim(),
      caption: draftCaption.trim() || record.caption,
      provider: draftProvider.trim() || record.provider,
      timePeriod: draftTimePeriod.trim() || record.timePeriod,
      sourceArticleUrl: draftSourceUrl.trim(),
      author: draftAuthor.trim() || record.author,
      verificationStatus: draftStatus,
    });
    setEditingOpen(false);
  };

  const handleReset = async () => {
    resetImageOverride(assetId);
    if (canPersistServer && isPublishedOverridden) {
      try {
        await apiClient.resetMediaOverride(assetId);
        await refreshMediaOverrides();
      } catch (err) {
        setEditorError(err instanceof ApiError ? err.message : 'Không thể khôi phục mặc định trên máy chủ.');
      }
    }
  };

  const hasValidImage = Boolean(record.src && record.src.trim().length > 0);

  return (
    <figure className={`relative space-y-2.5 ${className}`}>
      <div className="relative overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950">
        {hasValidImage ? (
          <img
            src={record.src}
            alt={record.altText}
            referrerPolicy="no-referrer"
            className={`${imageHeightClass} w-full ${
              imageFit === 'contain' ? 'object-contain' : 'object-cover'
            } ${imageBgClass}`}
          />
        ) : record.fallbackGraphic === 'cand-digital-hub' ? (
          <CandDigitalPetitionSchematic />
        ) : record.fallbackGraphic === 'author-portrait' ? (
          <div className="flex h-44 w-full flex-col items-center justify-center bg-stone-100/90 dark:bg-stone-900 p-4 text-center">
            <User className="h-12 w-12 text-stone-400" />
            <span className="mt-2 text-xs font-semibold text-stone-700 dark:text-stone-300">
              Ảnh chân dung tác giả
            </span>
            <span className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
              [CHỜ TÁC GIẢ TẢI ẢNH CHÂN DUNG]
            </span>
          </div>
        ) : (
          <ArchivalSampleFrame
            label={`${record.orderLabel}: ${record.title}`}
            caption={`${record.caption}${
              record.recommendedSource ? ` · Nguồn gợi ý: ${record.recommendedSource}` : ''
            }`}
            className={`rounded-none border-0 ${imageHeightClass}`}
          />
        )}

        {/* Verification status corner pill when needed */}
        <div className="flex items-center justify-between gap-2 border-t border-stone-200/80 dark:border-stone-800 bg-white/95 dark:bg-stone-900/95 px-3 py-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 font-medium text-stone-700 dark:text-stone-300">
            {record.verificationStatus === 'Chờ tác giả bổ sung ảnh chính thức' ? (
              <Camera className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#124734] dark:text-emerald-400 shrink-0" />
            )}
            <span>{record.verificationStatus}</span>
          </span>
          {isOverridden && (
            <span className="font-mono text-[10px] font-semibold text-[#800000] dark:text-amber-300">
              {isLocalOverridden ? 'Bản nháp trình duyệt' : 'Đã lưu trên máy chủ'}
            </span>
          )}
        </div>

        {/* Inline Author Replacement Trigger */}
        {authorEditMode && (
          <div className="border-t border-amber-300/70 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#800000] dark:text-amber-200 flex items-center gap-1.5">
              <ImageIcon className="h-3.5 w-3.5" />
              Ô ảnh: {record.orderLabel} ({record.id})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex items-center gap-1 rounded-md bg-[#800000] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#660000] transition-colors"
              >
                <PencilLine className="h-3 w-3" />
                Thay ảnh / Chú thích
              </button>
              {isOverridden && (
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  title="Khôi phục mặc định"
                  className="inline-flex items-center gap-1 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1 text-[11px] text-stone-700 dark:text-stone-300 hover:bg-stone-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Khôi phục
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {showCaption && (
        <figcaption
          className={`${
            compact ? 'text-[11px]' : 'text-xs'
          } text-stone-600 dark:text-stone-400 leading-relaxed space-y-1`}
        >
          <p className={captionTextClassName || undefined}>
            <strong className={captionTextClassName || 'text-stone-800 dark:text-stone-200'}>
              {record.orderLabel}.
            </strong>{' '}
            {record.caption}{' '}
            <span className={`font-medium ${captionTextClassName || 'text-stone-700 dark:text-stone-300'}`}>
              Nguồn: {record.provider}, {record.timePeriod}.
            </span>
          </p>
          {record.sourceArticleUrl && (
            <p className="flex flex-wrap items-center gap-2 text-[11px]">
              <a
                href={record.sourceArticleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#800000] dark:text-amber-300 hover:underline"
              >
                Đối chiếu nguồn gốc
                <ExternalLink className="h-3 w-3" />
              </a>
              <span className="text-stone-400">·</span>
              <span>Bản quyền/Kiểm định: {record.licenseStatus}</span>
            </p>
          )}
        </figcaption>
      )}

      {/* Modal Editor when Author clicks "Thay ảnh / Chú thích" */}
      {editingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Biên tập ảnh ${record.orderLabel}`}
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B91C1C] dark:text-amber-400">
                  Chế độ biên tập tác giả · {record.orderLabel}
                </p>
                <h3 className="mt-1 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                  {record.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingOpen(false)}
                aria-label="Đóng trình biên tập ảnh"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!canPersistServer && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                Bạn chưa đăng nhập quyền Quản trị viên hoặc Lãnh đạo nên ảnh lưu tại đây chỉ hiển thị{' '}
                <strong>cục bộ trên trình duyệt này</strong>.{' '}
                <Link
                  to="/can-bo/dang-nhap"
                  className="font-semibold text-[#800000] dark:text-amber-300 underline"
                  onClick={() => setEditingOpen(false)}
                >
                  Đăng nhập cán bộ
                </Link>{' '}
                để lưu vĩnh viễn lên máy chủ cho mọi người xem.
              </div>
            )}

            {editorError && (
              <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-3.5 py-2 text-xs text-red-800 dark:text-red-200">
                {editorError}
              </div>
            )}

            {editorNotice && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                {editorNotice}
              </div>
            )}

            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-3.5 text-xs space-y-2">
              <p className="font-semibold text-stone-800 dark:text-stone-200">
                1. Tải ảnh từ thiết bị (JPG, PNG, WebP, GIF · tối đa {maxImageMb} MB) hoặc dán URL ảnh chính thức
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_IMAGE_ACCEPT}
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527] disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Đang tải ảnh lên...' : 'Tải ảnh từ thiết bị'}
                </button>
                {draftSrc && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSrc('');
                      setDraftStatus('Chờ tác giả bổ sung ảnh chính thức');
                    }}
                    className="rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1.5 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100"
                  >
                    Xóa ảnh (về khung chờ)
                  </button>
                )}
              </div>
              <input
                type="text"
                value={draftSrc}
                onChange={(e) => setDraftSrc(e.target.value)}
                placeholder="Hoặc nhập URL ảnh hợp lệ..."
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Nội dung chú thích ({record.orderLabel}. [Nội dung]...)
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
                onClick={() => setEditingOpen(false)}
                className="rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="rounded-lg bg-[#800000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660000] disabled:opacity-60"
              >
                {saving
                  ? 'Đang lưu...'
                  : canPersistServer
                  ? 'Lưu & Xuất bản lên máy chủ'
                  : 'Lưu xem trước (trình duyệt)'}
              </button>
            </div>
          </form>
        </div>
      )}
    </figure>
  );
};
