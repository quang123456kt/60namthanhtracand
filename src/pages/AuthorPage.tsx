import React from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Image as ImageIcon, ImagePlus, ShieldCheck } from 'lucide-react';
import { AUTHOR_INFO } from '../data/author';
import { IMAGE_ASSETS } from '../data/imageData';
import { useApp } from '../context/AppContext';
import { ManagedDocumentaryImage } from '../components/ManagedDocumentaryImage';

export const AuthorPage: React.FC = () => {
  const { authorEditMode, toggleAuthorEditMode, getResolvedImage, isServerOverridden } = useApp();
  const missingCount = IMAGE_ASSETS.filter((item) => {
    const resolved = getResolvedImage(item.id) ?? item;
    return !resolved.src?.trim() || resolved.verificationStatus === 'Chờ tác giả bổ sung ảnh chính thức';
  }).length;

  return (
    <div className="py-10 sm:py-16 px-4 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-10 shadow-sm">
          <div className="flex flex-col sm:flex-row gap-8 items-center sm:items-start">
            {/* Managed Author Portrait */}
            <div className="w-44 shrink-0">
              <ManagedDocumentaryImage
                assetId="img-author-portrait"
                imageHeightClass="h-56"
                imageFit="contain"
                imageBgClass="bg-[#E6F1F8]"
                compact
              />
            </div>

            <div className="flex-1 space-y-4 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
                  Thông tin tác giả bài dự thi
                </p>
                <button
                  type="button"
                  onClick={toggleAuthorEditMode}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    authorEditMode
                      ? 'border-[#800000] bg-[#800000] text-white'
                      : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  {authorEditMode ? 'Đang bật Chế độ biên tập ảnh' : 'Bật Chế độ biên tập ảnh'}
                </button>
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white leading-snug">
                {AUTHOR_INFO.contestEntryTitle}
              </h1>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm">
                <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-xs text-stone-500">Họ và tên</dt>
                  <dd className="font-bold text-stone-900 dark:text-white">{AUTHOR_INFO.fullName}</dd>
                </div>
                <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-xs text-stone-500">Cấp bậc</dt>
                  <dd className="font-bold text-stone-900 dark:text-white">{AUTHOR_INFO.rank}</dd>
                </div>
                <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-xs text-stone-500">Đơn vị công tác</dt>
                  <dd className="font-bold text-stone-900 dark:text-white">{AUTHOR_INFO.unit}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Author Image Inventory Manager */}
        <article className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-white">
                Quản lý danh mục hình ảnh &amp; Khung tư liệu chờ bổ sung ({IMAGE_ASSETS.length} vị trí ·{' '}
                <span className={missingCount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-[#124734] dark:text-emerald-400'}>
                  {missingCount > 0 ? `còn thiếu ${missingCount}` : 'đã đủ ảnh'}
                </span>
                )
              </h2>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                Kiểm soát nguồn ảnh, chú thích và tải ảnh bổ sung đồng bộ trên toàn bộ website trước khi nộp bài dự thi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/can-bo?view=missing_media"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0d3527]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Bổ sung ảnh còn thiếu ({missingCount})
              </Link>
              <button
                type="button"
                onClick={toggleAuthorEditMode}
                className="rounded-lg bg-[#800000] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#660000]"
              >
                {authorEditMode ? 'Tắt chế độ sửa ảnh' : 'Mở chế độ thay ảnh trực tiếp'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                  <th className="py-2 pr-3 font-semibold">Mã ảnh</th>
                  <th className="py-2 pr-3 font-semibold">Vị trí sử dụng</th>
                  <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                  <th className="py-2 font-semibold">Nguồn gợi ý / Cung cấp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
                {IMAGE_ASSETS.map((item) => {
                  const resolved = getResolvedImage(item.id) ?? item;
                  return (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[#800000] dark:text-amber-300 whitespace-nowrap">
                        {resolved.orderLabel}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-stone-800 dark:text-stone-200">
                          {resolved.name}
                        </p>
                        <p className="text-[11px] text-stone-500">{resolved.sectionUsed}</p>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                            !resolved.src?.trim() ||
                            resolved.verificationStatus === 'Chờ tác giả bổ sung ảnh chính thức'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {resolved.verificationStatus}
                        </span>
                        {isServerOverridden(item.id) && (
                          <span className="ml-1.5 text-[10px] font-semibold text-[#124734] dark:text-emerald-400">
                            (Đã lưu máy chủ)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-stone-600 dark:text-stone-400">
                        {resolved.recommendedSource || resolved.provider}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <article className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6">
            <h2 className="font-editorial text-lg font-bold text-[#800000] dark:text-amber-300 flex items-center gap-2">
              <Award className="h-5 w-5" />
              Lý do tham gia cuộc thi
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              {AUTHOR_INFO.motivation}
            </p>
          </article>

          <article className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6">
            <h2 className="font-editorial text-lg font-bold text-[#124734] dark:text-emerald-400 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" />
              Tâm huyết của tác giả
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              {AUTHOR_INFO.dedication}
            </p>
          </article>
        </div>

        <article className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8">
          <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-white">
            Lời cam kết về nguồn tài liệu &amp; An toàn thông tin
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm text-stone-700 dark:text-stone-300">
            {AUTHOR_INFO.sourceCommitment.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#124734] dark:text-emerald-400 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 pt-6 border-t border-stone-200 dark:border-stone-800">
            <h3 className="text-sm font-bold text-[#800000] dark:text-amber-300">Lời cảm ơn</h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              {AUTHOR_INFO.gratitude}
            </p>
          </div>
        </article>
      </div>
    </div>
  );
};
