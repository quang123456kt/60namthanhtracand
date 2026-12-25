import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  HelpCircle,
  Lock,
  Paperclip,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEMO_SCENARIOS } from '../data/demoScenarios';
import {
  CASE_DOMAIN_OPTIONS,
  CASE_STATUS_OPTIONS,
  DEPARTMENT_LIST,
  OFFICER_LIST,
} from '../data/mockCases';
import {
  CaseDomain,
  CaseStatus,
  DemoScenarioId,
  PetitionType,
  SampleDocumentAttachment,
} from '../types';
import {
  AI_PIPELINE_STAGES,
  buildSimulationSafetySummary,
  createCaseFromDemoScenario,
} from '../utils/simulationPipeline';

export const InitiativeDemoWorkbench: React.FC = () => {
  const {
    cases,
    addCase,
    updateCase,
    rateCase,
    roleView,
    setRoleView,
    reduceMotion,
  } = useApp();

  const [selectedScenarioId, setSelectedScenarioId] = useState<DemoScenarioId>('demo-1');
  const [completedStageCount, setCompletedStageCount] = useState<number>(8);
  const [isPlayingPipeline, setIsPlayingPipeline] = useState<boolean>(false);
  const [activeStageIndex, setActiveStageIndex] = useState<number>(0);

  // Tương tác cho Tình huống 4 (công dân chưa rõ loại đơn)
  const [uncertainChoiceType, setUncertainChoiceType] = useState<PetitionType | null>(null);

  // Document preview modal
  const [previewDoc, setPreviewDoc] = useState<SampleDocumentAttachment | null>(null);

  // Officer editable form state for the active scenario's synchronized case
  const scenario = useMemo(
    () => DEMO_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? DEMO_SCENARIOS[0],
    [selectedScenarioId]
  );

  // Synchronized live case from AppContext (auto-initialized on demand when interacting)
  const syncedCase = useMemo(
    () => cases.find((c) => c.caseCode === scenario.defaultCaseCode) ?? null,
    [cases, scenario.defaultCaseCode]
  );

  const toSafePetitionType = (
    val: PetitionType | 'Cần phân tách / xem xét thêm'
  ): PetitionType => (val === 'Cần phân tách / xem xét thêm' ? 'Khiếu nại' : val);

  const [editType, setEditType] = useState<PetitionType>(
    toSafePetitionType(scenario.aiSimulation.suggestedType)
  );
  const [editDomain, setEditDomain] = useState<CaseDomain>(scenario.aiSimulation.suggestedDomain);
  const [editDept, setEditDept] = useState<string>(scenario.aiSimulation.proposedDepartment);
  const [editOfficer, setEditOfficer] = useState<string>(OFFICER_LIST[0]);
  const [editStatus, setEditStatus] = useState<CaseStatus>(
    scenario.isIncompleteOrAnonymous ? 'Cần bổ sung thông tin' : 'Đang xem xét'
  );
  const [editNote, setEditNote] = useState<string>('');
  const [officerSaveNotice, setOfficerSaveNotice] = useState<string>('');

  // Citizen lookup & rating inside workbench
  const [lookupInput, setLookupInput] = useState<string>(scenario.defaultCaseCode);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');
  const [ratingNotice, setRatingNotice] = useState<string>('');

  // Ensure the active scenario's fictional case exists in session state
  const ensureScenarioCaseInSession = (overrideType?: PetitionType) => {
    const exists = cases.find((c) => c.caseCode === scenario.defaultCaseCode);
    if (!exists) {
      const created = createCaseFromDemoScenario(
        scenario,
        cases,
        overrideType || uncertainChoiceType || undefined
      );
      addCase(created);
      return created;
    }
    return exists;
  };

  // Reset notices and lookup bar only when switching to another scenario
  useEffect(() => {
    setEditNote('');
    setOfficerSaveNotice('');
    setLookupInput(scenario.defaultCaseCode);
    setRatingNotice('');
  }, [scenario.id, scenario.defaultCaseCode]);

  // Keep officer form controls aligned with the active synchronized case
  useEffect(() => {
    setEditType(syncedCase?.petitionType ?? toSafePetitionType(scenario.aiSimulation.suggestedType));
    setEditDomain(syncedCase?.domain ?? scenario.aiSimulation.suggestedDomain);
    setEditDept(syncedCase?.assignedDepartment ?? scenario.aiSimulation.proposedDepartment);
    setEditOfficer(syncedCase?.assignedOfficer ?? OFFICER_LIST[0]);
    setEditStatus(
      syncedCase && syncedCase.status !== 'Chờ kiểm tra'
        ? syncedCase.status
        : scenario.isIncompleteOrAnonymous
        ? 'Cần bổ sung thông tin'
        : 'Đã chuyển bộ phận phụ trách'
    );
  }, [scenario, syncedCase]);

  // Progressive 8-stage visual animation runner
  useEffect(() => {
    if (!isPlayingPipeline) return;
    if (reduceMotion) {
      setCompletedStageCount(AI_PIPELINE_STAGES.length);
      setActiveStageIndex(AI_PIPELINE_STAGES.length - 1);
      setIsPlayingPipeline(false);
      return;
    }

    if (completedStageCount >= AI_PIPELINE_STAGES.length) {
      setIsPlayingPipeline(false);
      return;
    }

    const timer = window.setTimeout(() => {
      const nextCount = completedStageCount + 1;
      setCompletedStageCount(nextCount);
      setActiveStageIndex(nextCount - 1);
    }, 480);

    return () => window.clearTimeout(timer);
  }, [isPlayingPipeline, completedStageCount, reduceMotion]);

  // Escape key closes document preview modal
  useEffect(() => {
    if (!previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewDoc]);

  const handleSelectScenario = (id: DemoScenarioId) => {
    setSelectedScenarioId(id);
    setUncertainChoiceType(null);
    setIsPlayingPipeline(false);
    setCompletedStageCount(AI_PIPELINE_STAGES.length);
    setActiveStageIndex(0);
    setOfficerSaveNotice('');
  };

  const handleRunPipelineAnimation = () => {
    ensureScenarioCaseInSession();
    if (reduceMotion) {
      setCompletedStageCount(AI_PIPELINE_STAGES.length);
      setActiveStageIndex(AI_PIPELINE_STAGES.length - 1);
      setIsPlayingPipeline(false);
      return;
    }
    setCompletedStageCount(1);
    setActiveStageIndex(0);
    setIsPlayingPipeline(true);
  };

  const handleSwitchRole = (targetRole: 'citizen' | 'officer') => {
    ensureScenarioCaseInSession();
    setRoleView(targetRole);
  };

  const isOfficerConfirmed = Boolean(
    syncedCase &&
      syncedCase.status !== 'Đã tạo hồ sơ mẫu' &&
      syncedCase.status !== 'Chờ kiểm tra'
  );

  const safetySummary = useMemo(
    () => buildSimulationSafetySummary(scenario, isOfficerConfirmed),
    [scenario, isOfficerConfirmed]
  );

  const trackedCase = useMemo(() => {
    const code = lookupInput.trim().toLowerCase();
    return (
      cases.find((c) => c.caseCode.toLowerCase() === code) ||
      syncedCase ||
      null
    );
  }, [cases, lookupInput, syncedCase]);

  const handleOfficerUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    ensureScenarioCaseInSession();
    updateCase(
      scenario.defaultCaseCode,
      {
        petitionType: editType,
        domain: editDomain,
        assignedDepartment: editDept,
        assignedOfficer: editOfficer,
        status: editStatus,
        note:
          editNote.trim() ||
          `Cán bộ xác nhận phân loại "${editType}" và cập nhật trạng thái "${editStatus}".`,
      },
      'Cán bộ Thanh tra xác nhận (Mô phỏng)'
    );
    setCompletedStageCount(AI_PIPELINE_STAGES.length);
    setActiveStageIndex(AI_PIPELINE_STAGES.length - 1);
    setIsPlayingPipeline(false);
    setOfficerSaveNotice(
      `Đã cập nhật hồ sơ ${scenario.defaultCaseCode} sang trạng thái "${editStatus}". Chuyển về Góc nhìn Công dân để xem tiến độ đồng bộ tức thì.`
    );
  };

  const handleCitizenSubmitToSession = () => {
    const created = ensureScenarioCaseInSession(uncertainChoiceType || undefined);
    setLookupInput(created.caseCode);
    setRatingNotice(
      `Đã đưa hồ sơ hư cấu ${created.caseCode} vào phiên tra cứu. Bạn có thể chuyển sang Góc nhìn Cán bộ để xử lý.`
    );
  };

  const handleCitizenRate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedCase) return;
    rateCase(trackedCase.caseCode, ratingValue, ratingComment);
    setRatingComment('');
    setRatingNotice(
      `Đã ghi nhận đánh giá ${ratingValue}/5 sao (mô phỏng) cho mã ${trackedCase.caseCode}.`
    );
  };

  return (
    <section
      id="demo-workbench"
      aria-label="Hệ thống trình diễn sáng kiến Thanh tra số với 10 tình huống nghiệp vụ hư cấu"
      className="scroll-mt-24 py-12 px-4 sm:px-6 bg-[#FAF7EF] dark:bg-stone-950 border-b border-stone-200 dark:border-stone-800"
    >
      <div className="mx-auto max-w-[1260px] space-y-6">
        {/* Workbench Header + Safety Banner + Instant Perspective Switcher */}
        <div className="rounded-2xl border border-[#124734]/30 dark:border-emerald-800/50 bg-white dark:bg-stone-900 p-5 sm:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#124734] dark:text-emerald-400">
                Hệ thống trình diễn sáng kiến trực tiếp · Dữ liệu hư cấu 100%
              </p>
              <h2 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
                Mô phỏng quy trình AI hỗ trợ &amp; điều phối hai góc nhìn
              </h2>
            </div>

            {/* Instant Citizen <-> Officer Role Switcher */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div
                className="flex flex-wrap sm:inline-flex w-full sm:w-auto gap-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-950 p-1"
                role="tablist"
                aria-label="Chuyển đổi góc nhìn trải nghiệm"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleView === 'citizen'}
                  onClick={() => handleSwitchRole('citizen')}
                  className={`inline-flex flex-1 sm:flex-initial justify-center min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    roleView === 'citizen'
                      ? 'bg-[#124734] text-white'
                      : 'text-stone-700 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800'
                  }`}
                >
                  <UserCheck className="h-4 w-4 shrink-0" />
                  Góc nhìn Công dân
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleView === 'officer'}
                  onClick={() => handleSwitchRole('officer')}
                  className={`inline-flex flex-1 sm:flex-initial justify-center min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    roleView === 'officer'
                      ? 'bg-[#800000] text-white'
                      : 'text-stone-700 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Góc nhìn Cán bộ
                </button>
              </div>
            </div>
          </div>

          {/* Mandatory Non-Real-Data & Non-Auto-Decision Notice */}
          <div className="flex items-start gap-3 rounded-xl border border-amber-400/50 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 text-xs sm:text-sm text-stone-800 dark:text-amber-100">
            <ShieldAlert className="h-5 w-5 shrink-0 text-[#B91C1C] dark:text-amber-400 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Nguyên tắc pháp lý &amp; nhãn mô phỏng (Cập nhật 17/12/2026):</strong> Toàn bộ{' '}
              <strong>10 tình huống nghiệp vụ</strong> dưới đây sử dụng dữ liệu hư cấu 100%. Hệ thống phân biệt rạch ròi{' '}
              <strong>Tiếp nhận đơn ≠ Thụ lý giải quyết</strong>,{' '}
              <strong>Tố cáo ≠ Tố giác, tin báo về tội phạm</strong>,{' '}
              <strong>không tự động từ chối đơn thiếu thông tin</strong> và luôn gắn nhãn{' '}
              <strong>&ldquo;KẾT QUẢ AI MÔ PHỎNG – THAM KHẢO&rdquo;</strong> chờ cán bộ xác nhận.
            </p>
          </div>

          {/* 10 Scenario Selector Tabs grouped into 2 procedural tiers */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Chọn 1 trong 10 tình huống nghiệp vụ hoàn chỉnh (Dữ liệu hư cấu)
              </span>
              <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                Mã hồ sơ đồng bộ phiên:{' '}
                <strong className="text-[#800000] dark:text-amber-300">{scenario.defaultCaseCode}</strong>
                {' · '}
                Trạng thái:{' '}
                <strong>
                  {syncedCase
                    ? syncedCase.status
                    : scenario.isIncompleteOrAnonymous
                    ? 'Cần bổ sung thông tin (Chờ cán bộ)'
                    : 'Chờ khởi tạo/kiểm tra'}
                </strong>
              </span>
            </div>

            {(['Cơ bản theo loại đơn', 'Tình huống nghiệp vụ đặc thù'] as const).map((groupName) => {
              const items = DEMO_SCENARIOS.filter((s) => s.scenarioGroup === groupName);
              return (
                <div key={groupName} className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#124734] dark:text-emerald-400">
                    {groupName} ({items.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {items.map((sc) => {
                      const active = sc.id === scenario.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => handleSelectScenario(sc.id)}
                          aria-pressed={active}
                          className={`text-left rounded-xl border p-3 transition-colors flex flex-col justify-between ${
                            active
                              ? 'border-[#124734] bg-[#124734] text-white shadow-sm'
                              : 'border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 text-stone-800 dark:text-stone-200 hover:border-[#124734]/60'
                          }`}
                        >
                          <div>
                            <p
                              className={`text-[11px] font-mono font-semibold ${
                                active ? 'text-[#F6DE86]' : 'text-[#800000] dark:text-amber-300'
                              }`}
                            >
                              {sc.shortLabel}
                            </p>
                            <p className="mt-1 text-xs font-bold leading-snug line-clamp-2">
                              {sc.scenarioTitle.replace(/^Tình huống \d+:\s*/, '')}
                            </p>
                          </div>
                          {(sc.isCriminalSignCase || sc.isIncompleteOrAnonymous || sc.isUncertainType) && (
                            <span
                              className={`mt-2 inline-block self-start rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                active
                                  ? 'bg-black/25 text-[#F6DE86]'
                                  : sc.isCriminalSignCase
                                  ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {sc.isCriminalSignCase
                                ? 'Phân định Tố giác TP'
                                : sc.isIncompleteOrAnonymous
                                ? 'Không tự từ chối'
                                : 'Phân tách nội dung'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 8-Stage Visual AI Simulation Pipeline */}
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                <Bot className="h-4 w-4" />
                KẾT QUẢ AI MÔ PHỎNG · TRÌNH TỰ XỬ LÝ 8 BƯỚC TRỰC QUAN
              </p>
              <h3 className="mt-1 font-editorial text-xl font-bold text-stone-900 dark:text-white">
                {scenario.scenarioTitle}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRunPipelineAnimation}
                disabled={isPlayingPipeline}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d3527] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {isPlayingPipeline ? 'Đang chạy mô phỏng...' : 'Chạy mô phỏng 8 bước'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlayingPipeline(false);
                  setCompletedStageCount(AI_PIPELINE_STAGES.length);
                  setActiveStageIndex(7);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Hiện đủ 8 bước
              </button>
            </div>
          </div>

          {/* 8 Interactive Visual Stage Nodes */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {AI_PIPELINE_STAGES.map((st, idx) => {
              const isCompleted = idx < completedStageCount;
              const isCurrentlyRunning = isPlayingPipeline && idx === completedStageCount - 1;
              const isFocused = idx === activeStageIndex;
              const isFinalGate = st.key === 'await-officer';

              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setActiveStageIndex(idx)}
                  aria-current={isFocused ? 'step' : undefined}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    isFocused
                      ? isFinalGate && isOfficerConfirmed
                        ? 'border-[#124734] bg-[#124734] text-white'
                        : 'border-sky-700 bg-sky-50 dark:bg-sky-950/50 text-stone-900 dark:text-white'
                      : isCompleted
                      ? 'border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 text-stone-800 dark:text-stone-200 hover:border-sky-500'
                      : 'border-dashed border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/40 text-stone-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                    <span>0{st.stepNumber}</span>
                    {isFinalGate ? (
                      isOfficerConfirmed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      )
                    ) : isCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#124734] dark:text-emerald-400" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 opacity-50" />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs font-bold leading-snug">{st.title}</p>
                  <p
                    className={`mt-1 text-[10px] leading-tight ${
                      isFocused && isFinalGate && isOfficerConfirmed
                        ? 'text-emerald-100'
                        : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {isCurrentlyRunning
                      ? 'Đang phân tích mẫu...'
                      : isFinalGate
                      ? isOfficerConfirmed
                        ? 'Đã cán bộ xác nhận'
                        : 'Chờ cán bộ xác nhận'
                      : isCompleted
                      ? 'Mô phỏng xong'
                      : 'Chờ lượt'}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Live Stage Output Strip + Simulation Metrics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Active Stage Inspector */}
            <div className="lg:col-span-7 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/50 dark:bg-sky-950/20 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono font-bold text-sky-800 dark:text-sky-300">
                  Bước 0{AI_PIPELINE_STAGES[activeStageIndex].stepNumber}/08 ·{' '}
                  {AI_PIPELINE_STAGES[activeStageIndex].title}
                </span>
                <span className="font-semibold text-stone-600 dark:text-stone-400">
                  KẾT QUẢ AI MÔ PHỎNG (KHÔNG QUYẾT ĐỊNH THẨM QUYỀN)
                </span>
              </div>

              <p className="text-xs text-stone-500 dark:text-stone-400">
                {AI_PIPELINE_STAGES[activeStageIndex].actionVerb}
              </p>

              {/* Dynamic content per selected stage */}
              {activeStageIndex === 0 && (
                <div className="space-y-2 text-sm text-stone-800 dark:text-stone-200">
                  <p>
                    <strong>Tiêu đề mẫu:</strong> {scenario.title}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {scenario.content}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Tài liệu đính kèm mẫu: {scenario.sampleDocuments.map((d) => d.name).join(', ')}
                  </p>
                </div>
              )}

              {activeStageIndex === 1 && (
                <div className="space-y-1.5 text-sm text-stone-800 dark:text-stone-200">
                  <p className="font-semibold">Tóm tắt AI mô phỏng:</p>
                  <p className="leading-relaxed">{scenario.aiSimulation.summary}</p>
                </div>
              )}

              {activeStageIndex === 2 && (
                <div className="space-y-2 text-sm text-stone-800 dark:text-stone-200">
                  <p>
                    <strong>Đánh giá sơ bộ:</strong> {scenario.aiSimulation.completenessStatus}
                  </p>
                  <ul className="list-disc pl-5 text-xs sm:text-sm space-y-1 text-stone-700 dark:text-stone-300">
                    {scenario.aiSimulation.missingOrClarifyItems.map((it, i) => (
                      <li key={i}>{it}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeStageIndex === 3 && (
                <div className="space-y-2.5 text-sm text-stone-800 dark:text-stone-200">
                  <p>
                    <strong>Gợi ý phân loại tham khảo:</strong>{' '}
                    <span className="font-bold text-[#124734] dark:text-emerald-300">
                      {scenario.aiSimulation.suggestedType}
                    </span>{' '}
                    · Lĩnh vực: <strong>{scenario.aiSimulation.suggestedDomain}</strong>
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {scenario.aiSimulation.legalReferenceNote}
                  </p>
                  <div className="rounded-lg border border-amber-300 bg-amber-50/80 dark:bg-amber-950/40 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <strong>Phân định nghiệp vụ:</strong> {scenario.aiSimulation.workflowDistinctionNote}
                  </div>
                </div>
              )}

              {activeStageIndex === 4 && (
                <div className="space-y-2 text-sm text-stone-800 dark:text-stone-200">
                  <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Phát hiện hồ sơ mẫu tương đồng: {scenario.aiSimulation.similarCaseCode}
                  </p>
                  <p className="text-xs sm:text-sm">{scenario.aiSimulation.similarCaseTitle}</p>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    Lý do gợi ý đối chiếu: {scenario.aiSimulation.similarReason}
                  </p>
                </div>
              )}

              {activeStageIndex === 5 && (
                <div className="space-y-2 text-sm text-stone-800 dark:text-stone-200">
                  <p>
                    <strong>Bộ phận đề xuất tham khảo:</strong>{' '}
                    {scenario.aiSimulation.proposedDepartment}
                  </p>
                  <ul className="list-disc pl-5 text-xs space-y-1 text-stone-700 dark:text-stone-300">
                    {scenario.aiSimulation.proposedSteps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeStageIndex === 6 && (
                <div
                  className={`rounded-lg border p-3.5 text-xs sm:text-sm ${
                    scenario.aiSimulation.deadlineAlertLevel === 'urgent'
                      ? 'border-red-300 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                      : scenario.aiSimulation.deadlineAlertLevel === 'warning'
                      ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                      : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-[#124734] dark:text-emerald-200'
                  }`}
                >
                  <p className="font-bold flex items-center gap-1.5">
                    <Clock className="h-4 w-4 shrink-0" />
                    {scenario.aiSimulation.deadlineAlertLabel}
                  </p>
                  <p className="mt-1 text-xs opacity-90">
                    Mốc giả lập: {scenario.aiSimulation.deadlineDateMock} · Cảnh báo chỉ nhằm nhắc cán bộ theo dõi tiến độ.
                  </p>
                </div>
              )}

              {activeStageIndex === 7 && (
                <div className="space-y-2 text-sm text-stone-800 dark:text-stone-200">
                  <p className="font-bold flex items-center gap-1.5 text-[#800000] dark:text-amber-300">
                    {isOfficerConfirmed ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[#124734] dark:text-emerald-400" />
                        Cán bộ đã kiểm tra &amp; xác nhận trạng thái: {syncedCase?.status}
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4" />
                        Đang dừng chờ cán bộ có thẩm quyền kiểm tra và xác nhận
                      </>
                    )}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    Hệ thống giữ nguyên quyền quyết định thuộc về con người: không tự động thụ lý, không tự kết luận đúng/sai và không thay thế thẩm quyền giải quyết.
                  </p>
                </div>
              )}
            </div>

            {/* Right: Similar Case + Deadline + Illustrative 3-Step Workflow Summary */}
            <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-5 space-y-3.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Tổng hợp tham mưu AI mô phỏng
              </p>

              <dl className="space-y-2 divide-y divide-stone-200 dark:divide-stone-800">
                <div className="flex justify-between gap-3 pt-1 first:pt-0">
                  <dt className="text-stone-500">Gợi ý phân loại</dt>
                  <dd className="font-bold text-[#124734] dark:text-emerald-300 text-right">
                    {scenario.aiSimulation.suggestedType} (Mô phỏng)
                  </dd>
                </div>
                <div className="flex justify-between gap-3 pt-2">
                  <dt className="text-stone-500">Hồ sơ tương đồng</dt>
                  <dd className="font-mono font-semibold text-[#800000] dark:text-amber-300 text-right">
                    {scenario.aiSimulation.similarCaseCode}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 pt-2">
                  <dt className="text-stone-500">Cảnh báo thời hạn</dt>
                  <dd className="font-semibold text-amber-700 dark:text-amber-300 text-right">
                    {scenario.aiSimulation.deadlineDateMock}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 pt-2">
                  <dt className="text-stone-500">Trạng thái xác nhận</dt>
                  <dd className="font-semibold text-right">
                    {safetySummary.requiresOfficerConfirmation
                      ? 'Chờ cán bộ xác nhận'
                      : `Đã xác nhận (${syncedCase?.status})`}
                  </dd>
                </div>
              </dl>

              <div className="pt-2 border-t border-stone-200 dark:border-stone-800">
                <p className="font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                  Quy trình xử lý minh họa:
                </p>
                <ol className="space-y-1.5 text-stone-600 dark:text-stone-400">
                  {scenario.illustrativeWorkflow.map((w) => (
                    <li key={w.step} className="leading-snug">
                      <span className="font-semibold text-stone-900 dark:text-stone-100">
                        {w.step}. [{w.actor}] {w.title}:
                      </span>{' '}
                      {w.detail}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>

        {/* Instant Perspective Views: Citizen vs Officer */}
        {roleView === 'citizen' ? (
          <div
            role="tabpanel"
            aria-label="Góc nhìn Công dân trong phiên trình diễn"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            {/* Left: Citizen Sample Dossier, Fictional Profile & Sample Documents */}
            <div className="lg:col-span-6 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#124734] dark:text-emerald-400">
                    Góc nhìn Công dân · Hồ sơ gửi mẫu
                  </p>
                  <h3 className="font-editorial text-lg sm:text-xl font-bold text-stone-900 dark:text-white">
                    Nội dung &amp; tài liệu minh họa của công dân
                  </h3>
                </div>
                <span className="text-xs font-mono text-stone-500">Hư cấu 100%</span>
              </div>

              {/* Citizen profile (masked automatically on Tố cáo) */}
              <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-stone-900 dark:text-white">
                  Người gửi mẫu: {scenario.citizenProfile.fullName}
                </p>
                <p className="text-stone-600 dark:text-stone-400">
                  Định danh: {scenario.citizenProfile.maskedId} · SĐT: {scenario.citizenProfile.maskedPhone}
                </p>
                <p className="text-stone-500 dark:text-stone-400">
                  Địa chỉ giả định: {scenario.citizenProfile.address}
                </p>
              </div>

              {/* Scenario 4 Interactive Disambiguation Helper */}
              {scenario.isUncertainType && scenario.aiSimulation.uncertaintyGuidance && (
                <div className="rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 p-4 space-y-3">
                  <p className="text-xs font-bold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                    <HelpCircle className="h-4 w-4 shrink-0" />
                    Trợ lý hỗ trợ công dân chưa xác định được loại đơn (Mô phỏng)
                  </p>
                  <p className="text-xs text-stone-700 dark:text-stone-300 font-medium">
                    {scenario.aiSimulation.uncertaintyGuidance.question}
                  </p>
                  <div className="space-y-2">
                    {scenario.aiSimulation.uncertaintyGuidance.options.map((opt) => {
                      const picked = uncertainChoiceType === opt.targetType;
                      return (
                        <button
                          key={opt.targetType}
                          type="button"
                          onClick={() => setUncertainChoiceType(opt.targetType)}
                          className={`w-full text-left rounded-lg border p-2.5 text-xs transition-colors ${
                            picked
                              ? 'border-[#124734] bg-[#124734] text-white'
                              : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:border-sky-500'
                          }`}
                        >
                          <p className="font-semibold">{opt.label}</p>
                          <p className={`mt-0.5 text-[11px] ${picked ? 'text-emerald-100' : 'text-stone-500'}`}>
                            Gợi ý tham khảo: {opt.targetType} ({opt.basis})
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2 text-sm">
                <p className="font-bold text-stone-900 dark:text-white">{scenario.title}</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Lựa chọn ban đầu: <strong>{uncertainChoiceType || scenario.citizenChoiceLabel}</strong> · Thời gian giả định: {scenario.occurredAt}
                </p>
                <p className="text-stone-700 dark:text-stone-300 leading-relaxed">{scenario.content}</p>
                <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 pt-1">
                  <strong>Đề nghị mẫu:</strong> {scenario.request}
                </p>
              </div>

              {/* Sample Fictional Documents */}
              <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <p className="text-xs font-semibold text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 text-[#124734]" />
                  Tài liệu mẫu đính kèm (bấm để xem trước bản giả lập)
                </p>
                <div className="flex flex-wrap gap-2">
                  {scenario.sampleDocuments.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-[#FAF7EF] dark:bg-stone-950 px-3 py-1.5 text-xs font-medium text-stone-800 dark:text-stone-200 hover:border-[#124734] transition-colors"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#124734]" />
                      {doc.name} ({doc.kind})
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCitizenSubmitToSession}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d3527] transition-colors sm:whitespace-nowrap text-center"
                >
                  <Sparkles className="h-4 w-4 text-[#F6DE86] shrink-0" />
                  Đưa hồ sơ mẫu vào phiên theo dõi
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRole('officer')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#800000] px-4 py-2 text-xs font-semibold text-[#800000] dark:text-amber-300 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors sm:whitespace-nowrap text-center"
                >
                  Chuyển sang Góc nhìn Cán bộ
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>
            </div>

            {/* Right: Live Citizen Tracking Panel Synchronized with Officer View */}
            <div className="lg:col-span-6 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                    Tra cứu kết quả công dân · Đồng bộ tức thì trong phiên
                  </p>
                  <h3 className="font-editorial text-lg sm:text-xl font-bold text-stone-900 dark:text-white">
                    Theo dõi tiến độ hồ sơ tương ứng
                  </h3>
                </div>
                <Link
                  to={trackedCase ? `/tra-cuu?code=${trackedCase.caseCode}` : '/tra-cuu'}
                  className="text-xs font-semibold text-[#124734] dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  Mở trang Tra cứu đầy đủ →
                </Link>
              </div>

              {/* Instant Case Code Lookup Bar */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                  <input
                    type="text"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    aria-label="Tra cứu mã hồ sơ mẫu trong phiên"
                    placeholder="Nhập mã hồ sơ (VD: DEMO-TT-2027-000101)..."
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-9 pr-3 py-2 text-xs sm:text-sm font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => ensureScenarioCaseInSession()}
                  className="rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                >
                  Đồng bộ mã
                </button>
              </div>

              {!trackedCase ? (
                <div className="rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-[#FAF7EF] dark:bg-stone-950 p-5 text-xs sm:text-sm text-stone-600 dark:text-stone-400 space-y-2">
                  <p>
                    Hồ sơ mẫu <strong>{scenario.defaultCaseCode}</strong> chưa được kích hoạt trong phiên tra cứu.
                  </p>
                  <button
                    type="button"
                    onClick={handleCitizenSubmitToSession}
                    className="rounded-lg bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0d3527]"
                  >
                    Kích hoạt &amp; theo dõi hồ sơ {scenario.defaultCaseCode}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-4 space-y-2 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                        {trackedCase.caseCode}
                      </span>
                      <span className="rounded-md bg-[#124734] px-2.5 py-0.5 text-xs font-semibold text-white">
                        {trackedCase.status}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      Loại đơn chính thức: <strong>{trackedCase.petitionType}</strong> · Bộ phận: <strong>{trackedCase.assignedDepartment}</strong>
                    </p>
                    <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed pt-1 border-t border-stone-200 dark:border-stone-800">
                      <strong>Phản hồi minh họa:</strong> {trackedCase.sampleOutcomeSummary}
                    </p>
                  </div>

                  {/* Live Timeline Events */}
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {trackedCase.timeline.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg border border-stone-200 dark:border-stone-800 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-stone-900 dark:text-white">{ev.status}</span>
                          <span className="font-mono text-[11px] text-stone-500">{ev.timestamp}</span>
                        </div>
                        <p className="text-[#124734] dark:text-emerald-400 font-medium">{ev.department}</p>
                        <p className="text-stone-600 dark:text-stone-300">{ev.summary}</p>
                      </div>
                    ))}
                  </div>

                  {/* Quick 1-5 Star Rating */}
                  <form
                    onSubmit={handleCitizenRate}
                    className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                        Đánh giá trải nghiệm (Mô phỏng):
                      </span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setRatingValue(s)}
                            aria-label={`Chấm ${s} sao`}
                            className="p-1"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                s <= ratingValue ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-stone-300'
                              }`}
                            />
                          </button>
                        ))}
                        <button
                          type="submit"
                          className="ml-2 rounded-lg bg-[#800000] px-3 py-1 text-xs font-semibold text-white hover:bg-[#660000]"
                        >
                          Gửi đánh giá
                        </button>
                      </div>
                    </div>
                    {ratingNotice && (
                      <p className="text-xs font-medium text-[#124734] dark:text-emerald-400">
                        {ratingNotice}
                      </p>
                    )}
                  </form>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* GÓC NHÌN CÁN BỘ */
          <div
            role="tabpanel"
            aria-label="Góc nhìn Cán bộ trong phiên trình diễn"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            {/* Left: Officer Inspection of AI Simulation + Deadline + Similarity */}
            <div className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
              <div className="border-b border-stone-200 dark:border-stone-800 pb-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                  Góc nhìn Cán bộ · Thẩm định kết quả AI mô phỏng
                </p>
                <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-white">
                  Hồ sơ tiếp nhận mẫu {scenario.defaultCaseCode}
                </h3>
              </div>

              <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-4 space-y-2 text-xs">
                <p className="font-bold text-stone-900 dark:text-white">{scenario.title}</p>
                <p className="text-stone-600 dark:text-stone-300 leading-relaxed">{scenario.content}</p>
                <p className="text-stone-500 pt-1">
                  <strong>Người gửi:</strong> {scenario.citizenProfile.fullName}
                </p>
              </div>

              <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-1.5 text-xs">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Tóm tắt AI mô phỏng (Chỉ để tham khảo):
                </p>
                <p className="text-stone-700 dark:text-stone-300">
                  Gợi ý: <strong>{scenario.aiSimulation.suggestedType}</strong> ·{' '}
                  {scenario.aiSimulation.suggestedDomain}
                </p>
                <p className="text-stone-700 dark:text-stone-300">
                  Hồ sơ tương đồng: <strong>{scenario.aiSimulation.similarCaseCode}</strong>
                </p>
                <p className="font-semibold text-[#B91C1C] dark:text-red-300">
                  {scenario.aiSimulation.deadlineAlertLabel}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {scenario.sampleDocuments.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#124734]" />
                    Kiểm tra: {doc.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Right: Officer Confirmation, Assignment & Live Status Update */}
            <div className="lg:col-span-7 rounded-2xl border border-[#800000]/30 dark:border-amber-700/40 bg-white dark:bg-stone-900 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#124734] dark:text-emerald-400">
                    Thẩm quyền con người · Cán bộ xác nhận &amp; Cập nhật tiến độ
                  </p>
                  <h3 className="font-editorial text-lg sm:text-xl font-bold text-stone-900 dark:text-white">
                    Điều phối &amp; phản hồi kết quả đồng bộ công dân
                  </h3>
                </div>
                <Link
                  to="/can-bo"
                  className="text-xs font-semibold text-[#800000] dark:text-amber-300 hover:underline whitespace-nowrap"
                >
                  Mở Dashboard Cán bộ đầy đủ →
                </Link>
              </div>

              <form onSubmit={handleOfficerUpdateSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                  <div>
                    <label htmlFor="wb-type" className="block text-xs font-semibold mb-1">
                      Xác nhận / Điều chỉnh loại đơn
                    </label>
                    <select
                      id="wb-type"
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as PetitionType)}
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
                    >
                      <option value="Khiếu nại">Khiếu nại</option>
                      <option value="Tố cáo">Tố cáo</option>
                      <option value="Kiến nghị">Kiến nghị</option>
                      <option value="Phản ánh">Phản ánh</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="wb-domain" className="block text-xs font-semibold mb-1">
                      Nhóm lĩnh vực
                    </label>
                    <select
                      id="wb-domain"
                      value={editDomain}
                      onChange={(e) => setEditDomain(e.target.value as CaseDomain)}
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
                    >
                      {CASE_DOMAIN_OPTIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="wb-dept" className="block text-xs font-semibold mb-1">
                      Bộ phận phụ trách
                    </label>
                    <select
                      id="wb-dept"
                      value={editDept}
                      onChange={(e) => setEditDept(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
                    >
                      {DEPARTMENT_LIST.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="wb-officer" className="block text-xs font-semibold mb-1">
                      Cán bộ xử lý giả định
                    </label>
                    <select
                      id="wb-officer"
                      value={editOfficer}
                      onChange={(e) => setEditOfficer(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
                    >
                      {OFFICER_LIST.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="wb-status" className="block text-xs font-semibold mb-1">
                      Cập nhật trạng thái tiến độ
                    </label>
                    <select
                      id="wb-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as CaseStatus)}
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
                    >
                      {CASE_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="wb-note" className="block text-xs font-semibold mb-1">
                      Ghi chú xử lý &amp; nội dung phản hồi cho công dân
                    </label>
                    <input
                      id="wb-note"
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="VD: Đã tiếp nhận đối chiếu dữ liệu camera giả lập và chuyển tổ chuyên ngành giải quyết..."
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#124734] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0d3527] transition-colors whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Xác nhận &amp; Cập nhật tiến độ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchRole('citizen')}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    Xem ngay trên Góc nhìn Công dân
                  </button>
                </div>

                {officerSaveNotice && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs font-medium text-[#124734] dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
                    <span>{officerSaveNotice}</span>
                    <button
                      type="button"
                      onClick={() => handleSwitchRole('citizen')}
                      className="font-bold underline shrink-0"
                    >
                      Chuyển sang Công dân →
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Fictional Sample Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Tài liệu mẫu minh họa: ${previewDoc.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
        >
          <div className="w-full max-w-xl rounded-2xl border border-[#D4AF37]/50 bg-white dark:bg-stone-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <p className="text-xs font-mono font-bold text-[#800000] dark:text-amber-300">
                  TÀI LIỆU MẪU HƯ CẤU · {previewDoc.kind} · {previewDoc.sizeLabel}
                </p>
                <h3 className="mt-1 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                  {previewDoc.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Đóng tài liệu mẫu"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-4 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              {previewDoc.fictionalPreviewText}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d3527]"
              >
                Đóng bản xem trước
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
