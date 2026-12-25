import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  FilePlus2,
  RefreshCw,
  Scale,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { apiClient, ApiError } from '../../utils/apiClient';
import type { CrimeSourceRecord, InspectionCaseRecord } from '../../server/types';

interface CrimeSourcesPanelProps {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const CrimeSourcesPanel: React.FC<CrimeSourcesPanelProps> = ({ onNotify, onError }) => {
  const [sources, setSources] = useState<CrimeSourceRecord[]>([]);
  const [inspections, setInspections] = useState<InspectionCaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Quick intake form
  const [sourceKind, setSourceKind] = useState<'TO_GIAC' | 'TIN_BAO' | 'KIEN_NGHI_KHOI_TO'>('TO_GIAC');
  const [channel, setChannel] = useState('TRUC_TIEP');
  const [summary, setSummary] = useState('');
  const [locationText, setLocationText] = useState('');
  const [areaStatus, setAreaStatus] = useState<'TRONG_DIA_BAN' | 'NGOAI_DIA_BAN' | 'CHUA_RO_DIA_BAN'>('TRONG_DIA_BAN');
  const [isUrgent, setIsUrgent] = useState(false);
  const [sendingAgency, setSendingAgency] = useState('');
  const [docNo, setDocNo] = useState('');

  // Transfer options
  const [targetCqdt, setTargetCqdt] = useState('Cơ quan CSĐT Công an TP. Hồ Chí Minh');
  const [simulateFailure, setSimulateFailure] = useState(false);

  // New inspection form
  const [inspDecisionNo, setInspDecisionNo] = useState('');
  const [inspAgency, setInspAgency] = useState('TT_TINH_HCM');
  const [inspLead, setInspLead] = useState('Trưởng đoàn mô phỏng');
  const [inspSubject, setInspSubject] = useState('');
  const [crimeSummary, setCrimeSummary] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRes, iRes] = await Promise.all([apiClient.listCrimeSources(), apiClient.listInspections()]);
      setSources(sRes.items || []);
      setInspections(iRes.items || []);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tải sổ nguồn tin và cuộc thanh tra.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) {
      onError('Vui lòng nhập tóm tắt nội dung tin báo / tố giác.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.submitCrimeSourcePublic({
        sourceKind,
        intakeChannel: channel,
        summary: summary.trim(),
        locationText: locationText.trim(),
        areaStatus,
        isUrgent,
        sendingAgencyName: sendingAgency.trim() || undefined,
        incomingDocNo: docNo.trim() || undefined,
      });
      setSummary('');
      setLocationText('');
      setSendingAgency('');
      setDocNo('');
      onNotify(`Đã ghi sổ riêng nguồn tin ${res.crimeSource.registerCode} (${res.crimeSource.status}).`);
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể ghi nhận tin mới.');
    } finally {
      setBusy(false);
    }
  };

  const handleProtocol = async (s: CrimeSourceRecord) => {
    setBusy(true);
    try {
      await apiClient.logCrimeSourceProtocol(s.id, `BB-${new Date().getFullYear()}-${s.registerCode.slice(-4)}`);
      onNotify(`Đã lập biên bản và ghi sổ đến cho ${s.registerCode}.`);
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể lập biên bản.');
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async (s: CrimeSourceRecord) => {
    setBusy(true);
    try {
      const res = await apiClient.transferCrimeSourceImmediate(s.id, {
        targetCqdtName: targetCqdt,
        handoverChannel: 'TRUC_TIEP_STAGING',
        confirmReceipt: !simulateFailure,
        simulateFailure,
      });
      if (res.transferred) {
        onNotify(`Đã chuyển ngay ${s.registerCode} sang ${targetCqdt} (Tách khỏi trạng thái Đã giải quyết).`);
      }
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Lỗi kết nối chuyển ngay — KHÔNG đánh dấu đã chuyển.');
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspSubject.trim()) return;
    setBusy(true);
    try {
      const res = await apiClient.createInspectionCase({
        decisionNo: inspDecisionNo.trim() || `QĐ-TT-${Date.now().toString().slice(-4)}`,
        agencyCode: inspAgency,
        leadName: inspLead.trim(),
        subjectName: inspSubject.trim(),
      });
      setInspDecisionNo('');
      setInspSubject('');
      onNotify(`Đã khởi tạo hồ sơ cuộc thanh tra ${res.inspection.decisionNo}.`);
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tạo cuộc thanh tra.');
    } finally {
      setBusy(false);
    }
  };

  const handleReportInspectionCrime = async (insp: InspectionCaseRecord) => {
    const text = crimeSummary.trim() || `Phát hiện dấu hiệu tội phạm trong cuộc thanh tra ${insp.decisionNo}`;
    setBusy(true);
    try {
      const res = await apiClient.reportInspectionCrime(insp.id, {
        summary: text,
        targetCqdtName: targetCqdt,
        targetVksName: 'VKSND TP. Hồ Chí Minh',
      });
      setCrimeSummary('');
      onNotify(`Đã tạo sổ nguồn tin ${res.crimeSource.registerCode} và 02 nhiệm vụ riêng biệt (CQĐT + VKS) theo khoản 2 Điều 29 Luật Thanh tra.`);
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể báo dấu hiệu tội phạm từ cuộc thanh tra.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/35 px-4 py-2.5 text-xs font-bold text-[#800000] dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" />
          SỔ RIÊNG NGUỒN TIN VỀ TỘI PHẠM &amp; KIẾN NGHỊ KHỞI TỐ (BLTTHS &amp; TTLT 04/2025)
        </span>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1 rounded-lg bg-[#124734] px-2.5 py-1 text-[11px] font-semibold text-white"
        >
          <RefreshCw className="h-3 w-3" /> Làm mới
        </button>
      </div>

      {/* Quick Crime Source Intake */}
      <form
        onSubmit={handleCreateSource}
        className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs"
      >
        <h2 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#800000] dark:text-amber-300">
          <FilePlus2 className="h-5 w-5" /> Ghi nhận tin mới (Không chặn vì thiếu tài khoản / CCCD / chứng cứ / sai địa bàn)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={sourceKind}
            onChange={(e) => setSourceKind(e.target.value as 'TO_GIAC' | 'TIN_BAO' | 'KIEN_NGHI_KHOI_TO')}
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
          >
            <option value="TO_GIAC">Tố giác về tội phạm (cá nhân)</option>
            <option value="TIN_BAO">Tin báo về tội phạm</option>
            <option value="KIEN_NGHI_KHOI_TO">Văn bản kiến nghị khởi tố (CQNN)</option>
          </select>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
          >
            <option value="TRUC_TIEP">Trực tiếp</option>
            <option value="DIEN_THOAI">Điện thoại</option>
            <option value="BUU_CHINH">Bưu chính</option>
            <option value="CO_QUAN_CHUYEN">Cơ quan chuyển đến</option>
            <option value="WEB">Cổng thông tin</option>
          </select>
          <select
            value={areaStatus}
            onChange={(e) => setAreaStatus(e.target.value as 'TRONG_DIA_BAN' | 'NGOAI_DIA_BAN' | 'CHUA_RO_DIA_BAN')}
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
          >
            <option value="TRONG_DIA_BAN">Thuộc địa bàn</option>
            <option value="NGOAI_DIA_BAN">Sai địa bàn (vẫn ghi nhận)</option>
            <option value="CHUA_RO_DIA_BAN">Chưa rõ nơi xảy ra</option>
          </select>
          <input
            type="text"
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
            placeholder="Địa điểm xảy ra (nếu biết)"
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
          />
          {sourceKind === 'KIEN_NGHI_KHOI_TO' && (
            <>
              <input
                type="text"
                value={sendingAgency}
                onChange={(e) => setSendingAgency(e.target.value)}
                placeholder="Cơ quan gửi văn bản"
                className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 sm:col-span-2"
              />
              <input
                type="text"
                value={docNo}
                onChange={(e) => setDocNo(e.target.value)}
                placeholder="Số văn bản đến"
                className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 sm:col-span-2"
              />
            </>
          )}
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Tóm tắt nội dung tin báo / tố giác..."
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-2.5 sm:col-span-2 lg:col-span-4"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 font-semibold text-red-700 dark:text-red-300">
            <input type="checkbox" checked={isUrgent} onChange={(e) => setIsUrgent(e.target.checked)} />
            Tin khẩn cấp / cần báo trực ban ngay
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#800000] px-4 py-2 font-bold text-white"
          >
            Ghi nhận tin mới vào sổ riêng
          </button>
        </div>
      </form>

      {/* Crime Source Table */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-sm">Danh sách Sổ riêng ({sources.length})</h2>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={targetCqdt}
              onChange={(e) => setTargetCqdt(e.target.value)}
              className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 w-60"
              aria-label="Cơ quan điều tra nhận chuyển"
            />
            <label className="flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
              />
              Giả lập lỗi kết nối
            </label>
          </div>
        </div>
        {loading ? (
          <p className="py-6 text-center text-stone-500">Đang tải...</p>
        ) : sources.length === 0 ? (
          <p className="py-6 text-center text-stone-500">Chưa có nguồn tin nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 text-stone-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Mã sổ</th>
                  <th className="px-3 py-2">Loại / Địa bàn</th>
                  <th className="px-3 py-2">Tóm tắt</th>
                  <th className="px-3 py-2">Trạng thái</th>
                  <th className="px-3 py-2">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                {sources.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2.5 font-mono font-bold text-[#800000] dark:text-amber-300 whitespace-nowrap">
                      {s.registerCode}
                      {s.isUrgent && <span className="block text-[10px] text-red-600">KHẨN CẤP</span>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="font-semibold">{s.sourceKind}</p>
                      <p className="text-[11px] text-stone-500">{s.areaStatus}</p>
                    </td>
                    <td className="px-3 py-2.5 max-w-sm">
                      <p>{s.summary}</p>
                      {s.status === 'TRANSFER_FAILED' && (
                        <p className="mt-1 text-[11px] font-bold text-red-600 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Giao nhận lỗi — dùng kênh dự phòng!
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{s.status}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleProtocol(s)}
                          className="rounded border border-stone-300 px-2 py-1 text-[11px] font-semibold"
                        >
                          Lập biên bản
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransfer(s)}
                          className="inline-flex items-center gap-1 rounded bg-[#800000] px-2 py-1 text-[11px] font-semibold text-white"
                        >
                          <Send className="h-3 w-3" /> Chuyển ngay CQĐT
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspection Cases & Art 29(2) Dual CQĐT/VKS */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4 text-xs">
        <h2 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#124734] dark:text-emerald-300">
          <Scale className="h-5 w-5" /> Cuộc thanh tra &amp; Báo dấu hiệu tội phạm (Khoản 2 Điều 29 Luật Thanh tra)
        </h2>
        <form onSubmit={handleCreateInspection} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={inspDecisionNo}
            onChange={(e) => setInspDecisionNo(e.target.value)}
            placeholder="Số quyết định TT"
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
          />
          <select
            value={inspAgency}
            onChange={(e) => setInspAgency(e.target.value)}
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
          >
            <option value="TT_BO">Thanh tra Bộ Công an</option>
            <option value="TT_TINH_HCM">Thanh tra Công an TP.HCM</option>
            <option value="TT_CUC_C10">Thanh tra Cục C10</option>
            <option value="TT_CUC_C07">Thanh tra Cục C07</option>
          </select>
          <input
            type="text"
            value={inspSubject}
            onChange={(e) => setInspSubject(e.target.value)}
            placeholder="Đối tượng thanh tra (*)"
            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#124734] px-3 py-2 font-semibold text-white"
          >
            + Tạo cuộc thanh tra
          </button>
        </form>
        <input
          type="text"
          value={crimeSummary}
          onChange={(e) => setCrimeSummary(e.target.value)}
          placeholder="Ghi nhận tóm tắt dấu hiệu tội phạm phát hiện trong cuộc thanh tra..."
          className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
        />
        {inspections.length === 0 ? (
          <p className="text-stone-500">Chưa có hồ sơ cuộc thanh tra nào.</p>
        ) : (
          <div className="space-y-2">
            {inspections.map((insp) => (
              <div
                key={insp.id}
                className="rounded-xl border border-stone-200 dark:border-stone-800 p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="font-bold">
                    <span className="font-mono text-[#800000] dark:text-amber-300">{insp.decisionNo}</span> · {insp.subjectName}
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Cơ quan: {insp.agencyCode} · Trưởng đoàn: {insp.teamLeaderName} · Trạng thái: {insp.status}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleReportInspectionCrime(insp)}
                  className="rounded-lg bg-[#800000] px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  Báo dấu hiệu tội phạm (CQĐT + VKS)
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
