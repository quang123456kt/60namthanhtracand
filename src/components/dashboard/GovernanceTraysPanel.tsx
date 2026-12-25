import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiClient, ApiError, getClientSessionToken, resolveApiUrl } from '../../utils/apiClient';
import { COMMUNE_WORK_TEAMS } from '../../server/organization';
import type {
  CaseRecord,
  CaseTaskRecord,
  SubmissionSheetRecord,
  TrayFilterId,
  UserPublicRecord,
} from '../../server/types';
import type { AuthorityRouteDecision } from '../../server/authorityEngine';
import type { GeneratedDraftTemplate } from '../../server/templateGenerator';

interface EnrichedTrayCase extends CaseRecord {
  governance: Record<string, unknown> | null;
  tasks: CaseTaskRecord[];
  transition2027NeedsReview: boolean;
  transition2027Message: string | null;
}

const TRAY_OPTIONS: Array<{ id: TrayFilterId; label: string; urgent?: boolean }> = [
  { id: 'moi_nhan', label: 'Mới nhận' },
  { id: 'can_chuyen_ngay', label: 'Cần chuyển ngay', urgent: true },
  { id: 'cho_xac_dinh_tham_quyen', label: 'Chờ xác định thẩm quyền' },
  { id: 'cho_phan_cong', label: 'Chờ phân công' },
  { id: 'viec_cua_toi', label: 'Việc của tôi' },
  { id: 'cho_toi_duyet', label: 'Chờ tôi duyệt' },
  { id: 'da_tra_lai', label: 'Đã trả lại' },
  { id: 'cho_xac_nhan_giao_nhan', label: 'Chờ xác nhận giao nhận' },
  { id: 'sap_den_han', label: 'Sắp đến hạn' },
  { id: 'qua_han', label: 'Quá hạn', urgent: true },
  { id: 'da_hoan_tat', label: 'Đã hoàn tất' },
  { id: 'ra_soat_cu', label: 'Rà soát đơn vị cũ' },
];

const TEMPLATE_OPTIONS = [
  { code: 'MAU_01', label: 'Mẫu 01 – Phiếu đề xuất xử lý đơn' },
  { code: 'MAU_02', label: 'Mẫu 02 – Phiếu chuyển đơn' },
  { code: 'MAU_03', label: 'Mẫu 03 – Thông báo về việc chuyển đơn' },
  { code: 'MAU_04', label: 'Mẫu 04 – Phiếu hướng dẫn đơn một nội dung' },
  { code: 'MAU_05', label: 'Mẫu 05 – Phiếu hướng dẫn đơn nhiều nội dung' },
];

interface GovernanceTraysPanelProps {
  currentUser: UserPublicRecord;
  staffList: UserPublicRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const GovernanceTraysPanel: React.FC<GovernanceTraysPanelProps> = ({
  currentUser,
  staffList,
  onNotify,
  onError,
}) => {
  const [activeTray, setActiveTray] = useState<TrayFilterId>('moi_nhan');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [items, setItems] = useState<EnrichedTrayCase[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCase, setSelectedCase] = useState<EnrichedTrayCase | null>(null);
  const [caseSheets, setCaseSheets] = useState<SubmissionSheetRecord[]>([]);
  const [evalDecision, setEvalDecision] = useState<AuthorityRouteDecision | null>(null);

  // Batch assign
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [batchStaffId, setBatchStaffId] = useState('');
  const [batchTeamCode, setBatchTeamCode] = useState('TO_THAM_MUU');

  // Proposal / Submission sheet form
  const [sheetNote, setSheetNote] = useState('');
  const [sheetActionNote, setSheetActionNote] = useState('');
  const [proposalSubtype, setProposalSubtype] = useState('PHAN_ANH_PHUC_VU');
  const [proposalRole, setProposalRole] = useState('CHINH_SOAN');
  const [isUrgentToggle, setIsUrgentToggle] = useState(false);

  // Template preview modal
  const [draftModal, setDraftModal] = useState<GeneratedDraftTemplate | null>(null);
  const [busy, setBusy] = useState(false);

  // Immediate transfer dialog
  const [transferTarget, setTransferTarget] = useState('CQĐT Công an TP. Hồ Chí Minh');
  const [simulateFail, setSimulateFail] = useState(false);

  const loadTrays = async (tray: TrayFilterId = activeTray) => {
    setLoading(true);
    try {
      const res = await apiClient.getGovernanceTrays(tray);
      setCounts(res.counts || {});
      setKpis(res.kpis || {});
      setItems(res.items || []);
      if (selectedCase) {
        const refreshed = (res.items || []).find((i) => i.id === selectedCase.id);
        if (refreshed) setSelectedCase(refreshed);
      }
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tải danh sách khay hồ sơ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTrays(activeTray);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTray]);

  const openCase = async (c: EnrichedTrayCase) => {
    setSelectedCase(c);
    setEvalDecision(null);
    setSheetActionNote('');
    setSheetNote('');
    setIsUrgentToggle(Boolean(c.governance?.isUrgent));
    try {
      const sRes = await apiClient.listSubmissionSheets(c.id);
      setCaseSheets(sRes.items || []);
    } catch {
      setCaseSheets([]);
    }
  };

  const handleEvaluateRoute = async () => {
    if (!selectedCase) return;
    setBusy(true);
    try {
      const res = await apiClient.evaluateAndSaveCaseRoute(selectedCase.id, {
        caseTypeHint: proposalSubtype,
        isUrgent: isUrgentToggle,
        senderNote: sheetNote,
        createLinkedTasks: true,
      });
      setEvalDecision(res.decision);
      onNotify(`Đã đánh giá thẩm quyền: ${res.decision.resolvingAuthority} (${res.decision.legalBasis})`);
      await loadTrays(activeTray);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể đánh giá thẩm quyền.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSheet = async () => {
    if (!selectedCase) return;
    setBusy(true);
    try {
      const summary = sheetNote.trim() || `Đề xuất xử lý hồ sơ ${selectedCase.caseCode}`;
      const res = await apiClient.createSubmissionSheet(selectedCase.id, {
        summary,
        senderRequest: selectedCase.requestText || selectedCase.title,
        classificationAssessment: evalDecision?.workflowBranch || String(selectedCase.governance?.workflowBranch || 'CAN_XAC_DINH_THAM_QUYEN'),
        legalBasis: evalDecision?.legalBasis || String(selectedCase.governance?.legalBasisText || 'Nghị định 273/2025/NĐ-CP'),
        proposedAction: evalDecision?.proposedAction || String(selectedCase.governance?.proposedAction || 'CAN_XAC_DINH_THAM_QUYEN'),
        submissionRole: proposalRole,
        targetAuthorityTitle: evalDecision?.resolvingAuthority || String(selectedCase.governance?.authorityTitle || 'Ban Chỉ huy / Lãnh đạo có thẩm quyền'),
        securityLevel: selectedCase.isAnonymousProtected ? 'BAO_VE_NGUOI_CUNG_CAP' : 'NOI_BO',
        dueAt: evalDecision?.dueAtIso || selectedCase.dueAt || null,
      });
      setCaseSheets((prev) => [res.sheet, ...prev]);
      setSheetNote('');
      onNotify(`Đã lập Phiếu trình phiên bản v${res.sheet.versionNo} (${res.sheet.sheetCode}).`);
      await loadTrays(activeTray);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể lập Phiếu trình.');
    } finally {
      setBusy(false);
    }
  };

  const handleSheetAction = async (
    sheet: SubmissionSheetRecord,
    action: 'DONG_Y' | 'CHO_Y_KIEN' | 'TRA_CHINH_SUA' | 'KY_THU_NGHIEM' | 'PHAT_HANH'
  ) => {
    if (action === 'TRA_CHINH_SUA' && !sheetActionNote.trim()) {
      onError('Vui lòng nhập lý do khi trả lại chỉnh sửa.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.actOnSubmissionSheet(sheet.id, {
        action,
        note: sheetActionNote.trim() || `Thao tác ${action}`,
        expectedVersion: sheet.versionNo,
      });
      setCaseSheets((prev) => prev.map((s) => (s.id === sheet.id ? res.sheet : s)));
      setSheetActionNote('');
      onNotify(`Đã cập nhật Phiếu trình ${sheet.sheetCode} (${res.sheet.status}).`);
      await loadTrays(activeTray);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Thao tác trên Phiếu trình bị từ chối.');
    } finally {
      setBusy(false);
    }
  };

  const handleImmediateTransfer = async () => {
    if (!selectedCase) return;
    setBusy(true);
    try {
      const token = getClientSessionToken();
      const resp = await fetch(
        resolveApiUrl(`/api/governance/cases/${encodeURIComponent(selectedCase.id)}/transfer-immediate`),
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'ThanhTraSo-Client',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        body: JSON.stringify({
          targetCqdtName: transferTarget,
          handoverChannel: 'TRUC_TIEP_STAGING',
          confirmReceipt: !simulateFail,
          simulateFailure: simulateFail,
        }),
      });
      const data = (await resp.json()) as { error?: string; warning?: string; transferred?: boolean };
      if (!resp.ok) {
        onError(data.warning || data.error || 'Chuyển ngay thất bại — vui lòng liên hệ kênh nghiệp vụ dự phòng.');
      } else {
        onNotify(`Đã ghi nhận chuyển ngay hồ sơ ${selectedCase.caseCode} sang ${transferTarget}.`);
      }
      await loadTrays(activeTray);
    } catch {
      onError('Mất kết nối khi chuyển gấp. Không đánh dấu đã chuyển.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateTemplate = async (templateCode: string) => {
    if (!selectedCase) return;
    setBusy(true);
    try {
      const res = await apiClient.generateCaseTemplateDraft(selectedCase.id, templateCode);
      setDraftModal(res.draft);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể sinh biểu mẫu dự thảo TT 176.');
    } finally {
      setBusy(false);
    }
  };

  const handleBatchAssign = async () => {
    if (batchIds.length === 0 || !batchStaffId) {
      onError('Vui lòng chọn ít nhất 1 hồ sơ và cán bộ được giao.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.batchAssignAdminCases({
        caseIds: batchIds,
        primaryStaffId: batchStaffId,
        leadTeamCode: batchTeamCode,
        directiveNote: 'Giao hàng loạt nhiệm vụ hành chính cùng loại (NĐ 273)',
      });
      setBatchIds([]);
      const rejMsg = res.rejected.length > 0 ? ` · Từ chối ${res.rejected.length} hồ sơ không cùng loại/tố tụng.` : '';
      onNotify(`Đã giao thành công ${res.succeeded.length} hồ sơ.${rejMsg}`);
      await loadTrays(activeTray);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể giao hàng loạt.');
    } finally {
      setBusy(false);
    }
  };

  const handleScan2027 = async () => {
    setBusy(true);
    try {
      const res = await apiClient.scanTransition2027();
      onNotify(`Đã quét chuyển tiếp ${res.transitionDate}: gắn cờ ${res.flaggedCount} hồ sơ đang mở.`);
      await loadTrays(activeTray);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể quét chuyển tiếp.');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedLegacy = async () => {
    setBusy(true);
    try {
      const res = await apiClient.createLegacyReviewCase({
        legacyUnitName: 'Thanh tra phường',
        title: 'Hồ sơ lịch sử mẫu ghi "Thanh tra phường" cần rà soát NĐ 273',
      });
      onNotify(`Đã tạo hồ sơ lịch sử mẫu ${res.caseRecord.caseCode} trong khay Rà soát đơn vị cũ.`);
      setActiveTray('ra_soat_cu');
      await loadTrays('ra_soat_cu');
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tạo hồ sơ rà soát cũ.');
    } finally {
      setBusy(false);
    }
  };

  const gov = selectedCase?.governance || {};
  const fiveFacts = {
    type: evalDecision?.workflowBranch || String(gov.workflowBranch || 'CAN_XAC_DINH_THAM_QUYEN'),
    receivingUnit: evalDecision?.receivingAgency || String(gov.receivingUnit || 'Chưa xác định'),
    authority: evalDecision?.resolvingAuthority || String(gov.authorityTitle || 'Cần xác định thẩm quyền'),
    legalBasis: evalDecision?.legalBasis || String(gov.legalBasisText || 'Nghị định 273/2025/NĐ-CP'),
    deadlineLabel: evalDecision?.deadlineSummary || String(gov.deadlineRuleCode || (selectedCase?.dueAt ? selectedCase.dueAt.slice(0, 10) : 'Chưa gán hạn')),
    missing: evalDecision?.missingFields || [],
  };

  return (
    <div className="space-y-5">
      {/* Staging Banner */}
      <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/35 px-4 py-2.5 text-xs font-bold text-[#800000] dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          THỬ NGHIỆM – Không gửi thông tin vụ việc thật · Phân cấp &amp; thẩm quyền theo NĐ 273/2025/NĐ-CP
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleScan2027()}
            className="rounded-lg border border-amber-500 bg-white dark:bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
          >
            Quét mốc 01/03/2027
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSeedLegacy()}
            className="rounded-lg border border-stone-300 bg-white dark:bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300"
          >
            + Hồ sơ cũ &ldquo;Thanh tra phường&rdquo;
          </button>
          <button
            type="button"
            onClick={() => void loadTrays(activeTray)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#124734] px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <RefreshCw className="h-3 w-3" /> Làm mới
          </button>
        </div>
      </div>

      {/* Non-double-counted KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { label: 'Đơn gốc đã nhận', value: kpis.originalCasesReceived ?? 0 },
          { label: 'Đã chuyển / XN giao nhận', value: `${kpis.originalCasesTransferred ?? 0}/${kpis.handoverConfirmedCount ?? 0}` },
          { label: 'Đã thụ lý / Đã GQ', value: `${kpis.originalCasesAccepted ?? 0}/${kpis.originalCasesResolved ?? 0}` },
          { label: 'Chờ ký / Quá hạn', value: `${kpis.pendingSignatureCount ?? 0}/${kpis.overdueOriginalCount ?? 0}` },
          { label: 'Việc liên kết (tách riêng)', value: kpis.linkedTasksTotal ?? 0 },
          { label: 'Nguồn tin TP / Cũ / 2027', value: `${kpis.crimeSourcesTotal ?? 0}/${kpis.legacyReviewCount ?? 0}/${kpis.transition2027Count ?? 0}` },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3"
          >
            <p className="text-[11px] text-stone-500">{k.label}</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#124734] dark:text-emerald-300 tabular-nums">
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* 12 Filter Trays */}
      <div className="flex flex-wrap gap-1.5">
        {TRAY_OPTIONS.map((t) => {
          const cnt = counts[t.id] ?? 0;
          const active = activeTray === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTray(t.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
                active
                  ? t.urgent
                    ? 'bg-[#800000] text-white border-[#800000]'
                    : 'bg-[#124734] text-white border-[#124734]'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:border-[#124734]'
              }`}
            >
              {t.label} <span className="font-mono ml-1 opacity-85">({cnt})</span>
            </button>
          );
        })}
      </div>

      {/* Batch Admin Assign Bar (LANH_DAO) */}
      {currentUser.roleCode === 'LANH_DAO' && batchIds.length > 0 && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex flex-wrap items-center gap-2 text-xs">
          <Users className="h-4 w-4 text-[#124734]" />
          <span className="font-bold">Giao hàng loạt {batchIds.length} việc hành chính cùng loại:</span>
          <select
            value={batchTeamCode}
            onChange={(e) => setBatchTeamCode(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white dark:bg-stone-900 px-2.5 py-1.5"
          >
            {COMMUNE_WORK_TEAMS.map((t) => (
              <option key={t.code} value={t.code}>
                0{t.order}. {t.name}
              </option>
            ))}
          </select>
          <select
            value={batchStaffId}
            onChange={(e) => setBatchStaffId(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white dark:bg-stone-900 px-2.5 py-1.5"
          >
            <option value="">-- Chọn cán bộ --</option>
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.positionTitle || s.roleName})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBatchAssign()}
            className="rounded-lg bg-[#124734] px-3 py-1.5 font-semibold text-white"
          >
            Xác nhận giao hàng loạt
          </button>
          <button
            type="button"
            onClick={() => setBatchIds([])}
            className="text-stone-500 underline"
          >
            Bỏ chọn
          </button>
        </div>
      )}

      {/* Case List */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
        {loading ? (
          <p className="py-8 text-center text-xs text-stone-500">Đang tải khay hồ sơ...</p>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-xs text-stone-500">
            Không có hồ sơ nào trong khay &ldquo;{TRAY_OPTIONS.find((x) => x.id === activeTray)?.label}&rdquo;.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {items.map((c) => {
              const isSelected = selectedCase?.id === c.id;
              const isUrgent = Boolean(c.governance?.isUrgent || c.governance?.isImmediateAlert);
              return (
                <div
                  key={c.id}
                  className={`rounded-xl border p-3.5 text-xs space-y-2 transition-colors ${
                    isSelected
                      ? 'border-[#124734] bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-stone-200 dark:border-stone-800 hover:border-[#D4AF37]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {currentUser.roleCode === 'LANH_DAO' && (
                        <input
                          type="checkbox"
                          aria-label={`Chọn hồ sơ ${c.caseCode}`}
                          checked={batchIds.includes(c.id)}
                          onChange={(e) =>
                            setBatchIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                            )
                          }
                        />
                      )}
                      <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                        {c.caseCode}
                      </span>
                    </div>
                    <div className="flex gap-1">
                      {isUrgent && (
                        <span className="rounded bg-red-100 text-red-800 px-1.5 py-0.5 text-[10px] font-bold">
                          KHẨN
                        </span>
                      )}
                      {c.transition2027NeedsReview && (
                        <span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-bold">
                          2027
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="font-bold text-stone-900 dark:text-white line-clamp-2">{c.title}</p>
                  <p className="text-[11px] text-stone-500">
                    {c.petitionType} · Hạn: {c.dueAt ? c.dueAt.slice(0, 10) : 'Chưa gán'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void openCase(c)}
                    className="w-full rounded-lg bg-[#124734] py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527]"
                  >
                    Mở 3 cột xử lý
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3-Column Governance Workspace */}
      {selectedCase && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* LEFT: Immutable Original & Attachments */}
          <div className="xl:col-span-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-2">
              <div>
                <p className="font-mono font-bold text-[#800000] dark:text-amber-300">{selectedCase.caseCode}</p>
                <h3 className="font-editorial text-base font-bold text-stone-900 dark:text-white">
                  {selectedCase.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                className="rounded p-1 text-stone-400 hover:bg-stone-100"
                aria-label="Đóng hồ sơ"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {selectedCase.transition2027NeedsReview && (
              <div className="rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                <strong>Cảnh báo chuyển tiếp 01/03/2027:</strong>{' '}
                {selectedCase.transition2027Message || 'Cần rà soát lại theo BLTTHS 50/2026/QH16 và NQ 60/2026/QH16.'}
              </div>
            )}
            <div className="space-y-1.5">
              <p><strong>Người gửi:</strong> {selectedCase.isAnonymousProtected ? 'Ẩn danh bảo vệ' : selectedCase.senderNameSnapshot}</p>
              <p><strong>Địa điểm:</strong> {selectedCase.locationText || 'Chưa ghi'}</p>
              <p><strong>Đối tượng liên quan:</strong> {selectedCase.relatedParty || 'Không ghi'}</p>
              <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3 whitespace-pre-line">
                {selectedCase.content}
              </div>
              <p><strong>Yêu cầu:</strong> {selectedCase.requestText}</p>
            </div>

            {/* TT 176 Templates */}
            <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-2">
              <p className="font-bold text-[11px] uppercase text-stone-500 flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" /> Dự thảo biểu mẫu TT 176 (Bản thử nghiệm)
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {TEMPLATE_OPTIONS.map((tpl) => (
                  <button
                    key={tpl.code}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGenerateTemplate(tpl.code)}
                    className="text-left rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-[11px] font-medium hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* MIDDLE: Linked Tasks & Versioned Submission Sheets */}
          <div className="xl:col-span-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-4 text-xs">
            <div>
              <h3 className="font-bold text-sm flex items-center gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-2">
                <Clock className="h-4 w-4 text-[#124734]" /> Việc liên kết &amp; Theo dõi ({selectedCase.tasks.length})
              </h3>
              {selectedCase.tasks.length === 0 ? (
                <p className="mt-2 text-stone-500 italic">Chưa có việc liên kết tách riêng.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {selectedCase.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-2.5 space-y-1"
                    >
                      <div className="flex justify-between font-bold">
                        <span>{task.taskKind}</span>
                        <span className={task.isImmediateAlert ? 'text-red-600' : 'text-[#124734]'}>
                          {task.status}
                        </span>
                      </div>
                      <p>{task.title}</p>
                      <p className="text-[11px] text-stone-500">Đích: {task.targetAgency || '-'} · {task.targetRoleTitle}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-bold text-sm flex items-center gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-2">
                <ClipboardCheck className="h-4 w-4 text-[#800000]" /> Phiếu trình ({caseSheets.length})
              </h3>
              <textarea
                rows={2}
                value={sheetActionNote}
                onChange={(e) => setSheetActionNote(e.target.value)}
                placeholder="Ghi ý kiến xử lý / lý do trả chỉnh sửa (bắt buộc khi trả lại)..."
                className="mt-2 w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-2 text-xs"
              />
              <div className="mt-2 space-y-2.5 max-h-[340px] overflow-y-auto">
                {caseSheets.map((sheet) => (
                  <div
                    key={sheet.id}
                    className="rounded-xl border border-stone-200 dark:border-stone-800 p-3 space-y-2"
                  >
                    <div className="flex justify-between font-bold">
                      <span className="font-mono text-[#800000] dark:text-amber-300">
                        {sheet.sheetCode} · v{sheet.versionNo}
                      </span>
                      <span className="text-[11px]">{sheet.status}</span>
                    </div>
                    <p>{sheet.summary}</p>
                    <p className="text-[11px] text-stone-500">
                      Trình: {sheet.targetApproverTitle} · Căn cứ: {sheet.legalBasis}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSheetAction(sheet, 'CHO_Y_KIEN')}
                        className="rounded border border-stone-300 px-2 py-1 text-[10px] font-semibold"
                      >
                        Cho ý kiến
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSheetAction(sheet, 'TRA_CHINH_SUA')}
                        className="rounded border border-red-300 text-red-700 px-2 py-1 text-[10px] font-semibold"
                      >
                        Trả chỉnh sửa
                      </button>
                      {currentUser.roleCode === 'LANH_DAO' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSheetAction(sheet, 'DONG_Y')}
                            className="rounded bg-[#124734] text-white px-2 py-1 text-[10px] font-semibold"
                          >
                            Đồng ý đề xuất
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSheetAction(sheet, 'KY_THU_NGHIEM')}
                            className="rounded bg-[#800000] text-white px-2 py-1 text-[10px] font-semibold"
                          >
                            Ký thử nghiệm
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSheetAction(sheet, 'PHAT_HANH')}
                            className="rounded bg-amber-600 text-white px-2 py-1 text-[10px] font-semibold"
                          >
                            Phát hành
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: "Đề xuất xử lý" with 5 Mandatory Facts + Immediate Transfer */}
          <div className="xl:col-span-4 rounded-2xl border-2 border-[#124734]/35 bg-white dark:bg-stone-900 p-4 space-y-4 text-xs">
            <h3 className="font-bold text-sm flex items-center gap-1.5 text-[#124734] dark:text-emerald-300 border-b border-stone-200 dark:border-stone-800 pb-2">
              <ShieldCheck className="h-4 w-4" /> Đề xuất xử lý (5 thông tin bắt buộc)
            </h3>

            <dl className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 space-y-1.5">
              <div><dt className="text-stone-500">1. Loại việc</dt><dd className="font-bold">{fiveFacts.type}</dd></div>
              <div><dt className="text-stone-500">2. Nơi giải quyết / tiếp nhận</dt><dd className="font-bold">{fiveFacts.receivingUnit}</dd></div>
              <div><dt className="text-stone-500">3. Người có thẩm quyền</dt><dd className="font-bold text-[#800000] dark:text-amber-300">{fiveFacts.authority}</dd></div>
              <div><dt className="text-stone-500">4. Căn cứ pháp lý</dt><dd className="font-medium">{fiveFacts.legalBasis}</dd></div>
              <div><dt className="text-stone-500">5. Hạn xử lý</dt><dd className="font-mono font-bold">{fiveFacts.deadlineLabel}</dd></div>
            </dl>

            {fiveFacts.missing.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-amber-900">
                <p className="font-bold flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" /> Dữ kiện còn thiếu:
                </p>
                <ul className="list-disc pl-4 mt-1">
                  {fiveFacts.missing.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <label className="block font-semibold">Định tuyến lại / Xác định thẩm quyền</label>
              <select
                value={proposalSubtype}
                onChange={(e) => setProposalSubtype(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5"
              >
                <option value="PHAN_ANH_PHUC_VU">Phản ánh phục vụ / ứng xử (trong CAND)</option>
                <option value="KHIEU_NAI_HANH_CHINH_LAN_1">Khiếu nại hành chính lần đầu</option>
                <option value="KHIEU_NAI_HANH_CHINH_LAN_2">Khiếu nại hành chính lần hai</option>
                <option value="TO_CAO_CONG_VU_CB">Tố cáo công vụ cán bộ / tổ thuộc phường</option>
                <option value="TO_CAO_CONG_VU_LANH_DAO_PHUONG">Tố cáo Trưởng / Phó Trưởng CA phường</option>
                <option value="TO_CAO_AN_DANH_DIEU_15">Tố cáo ẩn danh có cơ sở (Điều 15 TT 176)</option>
                <option value="KIEN_NGHI_NOI_DUNG_KET_LUAN">Kiến nghị nội dung kết luận thanh tra (30 ngày)</option>
                <option value="PHAN_ANH_LICH_DOAN_TT">Phản ánh lịch/phương pháp Đoàn TT (5 ngày LV)</option>
                <option value="PHAN_ANH_VI_PHAM_THANH_VIEN_TT">Phản ánh vi phạm thành viên Đoàn TT (15 ngày)</option>
                <option value="DON_NHIEU_NOI_DUNG">Đơn nhiều nội dung (Điều 20 TT 176)</option>
                <option value="TO_GIAC_TOI_PHAM">Có dấu hiệu tội phạm → Chuyển ngay CQĐT</option>
              </select>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isUrgentToggle}
                  onChange={(e) => setIsUrgentToggle(e.target.checked)}
                />
                <span>Đánh dấu khẩn cấp / cần báo ngay</span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEvaluateRoute()}
                className="w-full rounded-lg border border-[#124734] py-1.5 font-semibold text-[#124734] dark:text-emerald-300"
              >
                Chạy bảng thẩm quyền &amp; tạo việc liên kết
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800">
              <label className="block font-semibold">Lập Phiếu trình / Trình lãnh đạo</label>
              <select
                value={proposalRole}
                onChange={(e) => setProposalRole(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5"
              >
                <option value="CHINH_SOAN">Trình ký ban hành</option>
                <option value="XIN_Y_KIEN">Xin ý kiến chỉ đạo</option>
                <option value="DE_XUAT_GIAO_VIEC">Đề xuất giao việc</option>
                <option value="CHUYEN_THAM_QUYEN">Đề xuất chuyển đúng thẩm quyền</option>
              </select>
              <textarea
                rows={2}
                value={sheetNote}
                onChange={(e) => setSheetNote(e.target.value)}
                placeholder="Tóm tắt đề xuất trình..."
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-2"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateSheet()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#124734] py-2 font-bold text-white"
              >
                <Send className="h-3.5 w-3.5" /> Trình lãnh đạo (Lập Phiếu trình)
              </button>
            </div>

            {/* Immediate Transfer */}
            <div className="space-y-2 pt-2 border-t border-red-200 dark:border-red-900">
              <label className="block font-bold text-[#800000] dark:text-amber-300">
                Báo ngay / Chuyển ngay (song song)
              </label>
              <input
                type="text"
                value={transferTarget}
                onChange={(e) => setTransferTarget(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5"
              />
              <label className="flex items-center gap-2 text-[11px] text-stone-600 dark:text-stone-400">
                <input
                  type="checkbox"
                  checked={simulateFail}
                  onChange={(e) => setSimulateFail(e.target.checked)}
                />
                Giả lập mất kết nối để kiểm thử cảnh báo (không báo thành công giả)
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleImmediateTransfer()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#800000] py-2 font-bold text-white"
              >
                <ShieldAlert className="h-3.5 w-3.5" /> Báo ngay / Chuyển ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stamped TT 176 Draft Preview Modal */}
      {draftModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xem trước dự thảo biểu mẫu TT 176"
        >
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border-2 border-[#800000] bg-white dark:bg-stone-900 p-6 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <p className="text-[11px] font-bold text-[#800000] dark:text-amber-300">
                  {draftModal.banner}
                </p>
                <h3 className="font-editorial text-lg font-bold">{draftModal.title}</h3>
                <p className="text-[11px] text-stone-500">{draftModal.legalReferenceNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setDraftModal(null)}
                className="rounded p-1 hover:bg-stone-100"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-4 text-xs whitespace-pre-wrap font-sans leading-relaxed">
              {draftModal.bodyText}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" /> In bản nháp thử nghiệm
              </button>
              <button
                type="button"
                onClick={() => setDraftModal(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
