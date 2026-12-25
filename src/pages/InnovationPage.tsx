import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Cpu, ShieldAlert, Sparkles } from 'lucide-react';
import { INNOVATION_DATA } from '../data/innovation';
import { InitiativeDemoWorkbench } from '../components/InitiativeDemoWorkbench';
import { ManagedDocumentaryImage } from '../components/ManagedDocumentaryImage';

export const InnovationPage: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);
  const currentStep = INNOVATION_DATA.workflowSteps[activeStep];

  return (
    <div>
      {/* Digital Transformation Banner (Deep Forest Green + Clean White + Steel Blue accents) */}
      <section className="bg-[#124734] text-white py-12 px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F6DE86]">
              Hệ thống trình diễn Sáng kiến Chuyển đổi số · Sản phẩm dự thi
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl lg:text-4xl font-bold leading-snug">
              {INNOVATION_DATA.shortTitle}
            </h1>
            <p className="text-sm sm:text-base text-emerald-100 leading-relaxed">
              {INNOVATION_DATA.fullTitle}
            </p>
            <div className="pt-3 flex flex-wrap gap-3">
              <a
                href="#demo-workbench"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 sm:px-6 py-3 sm:py-3.5 text-xs sm:text-sm font-bold text-[#1C1917] shadow-lg hover:bg-[#f1cd5a] transition-colors sm:whitespace-nowrap text-center"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>TRẢI NGHIỆM 10 TÌNH HUỐNG MÔ PHỎNG</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </a>
              <Link
                to="/tiep-nhan"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 sm:px-5 py-3 sm:py-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors sm:whitespace-nowrap"
              >
                Quy trình Tiếp nhận 5 bước
              </Link>
              <Link
                to="/can-bo"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 sm:px-5 py-3 sm:py-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors sm:whitespace-nowrap"
              >
                Dashboard Cán bộ
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <ManagedDocumentaryImage
              assetId="img-innovation-poster"
              imageHeightClass="h-60 sm:h-72"
              imageFit="contain"
              imageBgClass="bg-[#FBF4E1]"
              captionTextClassName="text-white"
            />
          </div>
        </div>
      </section>

      {/* Interactive 10-Scenario Showcase Workbench (Citizen <-> Officer Dual View + 8-Stage Visual AI Simulation) */}
      <InitiativeDemoWorkbench />

      {/* Interactive 10-step Workflow Diagram */}
      <section className="py-14 px-4 sm:px-6 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800">
        <div className="mx-auto max-w-[1200px]">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#124734] dark:text-emerald-400">
                Kiến trúc vận hành khép kín
              </p>
              <h2 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
                Sơ đồ quy trình tương tác 10 bước
              </h2>
            </div>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              Bấm vào từng bước để xem cơ chế hoạt động
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {INNOVATION_DATA.workflowSteps.map((node, idx) => {
              const selected = idx === activeStep;
              return (
                <button
                  key={node.step}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`text-left rounded-xl border p-3.5 transition-colors ${
                    selected
                      ? 'border-[#124734] bg-[#124734] text-white'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-200 hover:border-[#124734]/60'
                  }`}
                >
                  <div className="font-mono text-xs font-bold opacity-80">
                    Bước {String(node.step).padStart(2, '0')}
                  </div>
                  <div className="mt-1 text-xs sm:text-sm font-semibold leading-snug">
                    {node.title}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 rounded-xl border border-[#124734]/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 flex items-start gap-4">
            <Cpu className="h-6 w-6 shrink-0 text-[#124734] dark:text-emerald-400 mt-0.5" />
            <div>
              <p className="text-xs font-mono font-bold text-[#124734] dark:text-emerald-300">
                Chi tiết Bước {currentStep.step}/10 · {currentStep.title}
              </p>
              <p className="mt-1 text-sm sm:text-base text-stone-800 dark:text-stone-200">
                {currentStep.detail}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Comparison Table */}
      <section className="py-14 px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mb-6">
            So sánh phương thức truyền thống và ứng dụng công nghệ số
          </h2>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#124734] text-white text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Khía cạnh nghiệp vụ</th>
                  <th className="px-4 py-3.5">Phương thức xử lý truyền thống</th>
                  <th className="px-4 py-3.5">Mô hình ứng dụng công nghệ số (Đề xuất)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                {INNOVATION_DATA.comparisonTable.map((row) => (
                  <tr key={row.aspect}>
                    <td className="px-4 py-4 font-semibold text-stone-900 dark:text-white">
                      {row.aspect}
                    </td>
                    <td className="px-4 py-4 text-stone-600 dark:text-stone-400">{row.traditional}</td>
                    <td className="px-4 py-4 text-[#124734] dark:text-emerald-300 font-medium">
                      {row.digital}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
            Lưu ý khoa học: Bảng so sánh phân tích về mặt quy trình nghiệp vụ, không tự đưa ra tỷ lệ phần trăm tiết kiệm hay số liệu thực nghiệm chưa được kiểm chứng.
          </p>
        </div>
      </section>

      {/* 11 Detailed Innovation Content Sections */}
      <section className="py-12 px-4 sm:px-6 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800">
        <div className="mx-auto max-w-[1200px]">
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mb-8">
            Nội dung thuyết minh sáng kiến (11 phần)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {INNOVATION_DATA.sections.map((sec) => (
              <article
                key={sec.id}
                className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF]/50 dark:bg-stone-950 p-5 sm:p-6"
              >
                <h3 className="text-base sm:text-lg font-bold text-[#124734] dark:text-emerald-400 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {sec.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                  {sec.content}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-12 rounded-2xl bg-[#124734] p-8 text-center text-white">
            <h3 className="font-editorial text-2xl font-bold">
              Trực tiếp trải nghiệm quy trình mô phỏng 5 bước
            </h3>
            <p className="mt-2 mx-auto max-w-2xl text-sm text-emerald-100">
              Ban Giám khảo và người xem có thể thử tạo một hồ sơ giả lập, kiểm tra kết quả phân tích gợi ý của hệ thống, điều phối trên Dashboard cán bộ và tra cứu lại tiến độ đồng bộ.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/tiep-nhan"
                className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-7 py-3.5 text-sm font-bold text-[#1C1917] hover:bg-[#f1cd5a] transition-colors"
              >
                TRẢI NGHIỆM SÁNG KIẾN
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/tra-cuu"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                Tra cứu hồ sơ mẫu
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
