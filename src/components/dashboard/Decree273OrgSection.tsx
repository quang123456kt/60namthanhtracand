import React, { useEffect, useState } from 'react';
import { Building2, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { apiClient, ApiError } from '../../utils/apiClient';
import type {
  InspectionAgencyRecord,
  InspectorProfileRecord,
  ProceduralDelegationRecord,
  UnitStaffingConfigRecord,
  UserPublicRecord,
} from '../../server/types';

interface Decree273OrgSectionProps {
  currentUser: UserPublicRecord;
  staffUsers: UserPublicRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const Decree273OrgSection: React.FC<Decree273OrgSectionProps> = ({
  currentUser,
  staffUsers,
  onNotify,
  onError,
}) => {
  const canEdit = currentUser.roleCode === 'QUAN_TRI_VIEN' || currentUser.roleCode === 'LANH_DAO';
  const [agencies, setAgencies] = useState<InspectionAgencyRecord[]>([]);
  const [configs, setConfigs] = useState<UnitStaffingConfigRecord[]>([]);
  const [inspectors, setInspectors] = useState<InspectorProfileRecord[]>([]);
  const [delegations, setDelegations] = useState<ProceduralDelegationRecord[]>([]);
  const [busy, setBusy] = useState(false);

  // Staffing config form
  const [unitCode, setUnitCode] = useState('CA-P-TAN-DINH');
  const [unitName, setUnitName] = useState('Công an phường Tân Định (Mô phỏng)');
  const [staffCount, setStaffCount] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);

  // Inspector profile form
  const [inspUserId, setInspUserId] = useState('');
  const [inspAgencyCode, setInspAgencyCode] = useState('TT_TINH_HCM');
  const [inspPosition, setInspPosition] = useState('Thanh tra viên');
  const [inspGrade, setInspGrade] = useState('THANH_TRA_VIEN');
  const [inspTeamRole, setInspTeamRole] = useState('THANH_VIEN_DOAN');
  const [inspDecision, setInspDecision] = useState('');

  // Procedural delegation form
  const [delUserId, setDelUserId] = useState('');
  const [delKind, setDelKind] = useState('UY_QUYEN_MOT_HOAT_DONG');
  const [delRoleType, setDelRoleType] = useState('PHO_TRUONG_CA_XA');
  const [delInvestigatorGrade, setDelInvestigatorGrade] = useState('TRUNG_CAP');
  const [delDocNo, setDelDocNo] = useState('');
  const [delAssigner, setDelAssigner] = useState('Thủ trưởng Cơ quan CSĐT Công an TP.HCM');
  const [delCrimeLevel, setDelCrimeLevel] = useState('IT_NGHIEM_TRONG');
  const [delChiefAbsent, setDelChiefAbsent] = useState(false);

  const loadAll = async () => {
    try {
      const [ov, ip, dl] = await Promise.all([
        apiClient.getGovernanceOverview(),
        apiClient.listInspectorProfiles(),
        apiClient.listDelegations(),
      ]);
      setAgencies(ov.agencies || []);
      setConfigs(ov.staffingConfigs || []);
      setInspectors(ip.items || []);
      setDelegations(dl.items || []);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tải cấu hình NĐ 273.');
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveStaffing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setBusy(true);
    try {
      const res = await apiClient.upsertStaffingConfig({
        unitCode: unitCode.trim(),
        unitName: unitName.trim(),
        staffCountSimulated: staffCount.trim() === '' ? null : Number(staffCount),
        isConfirmedByUnit: isConfirmed,
      });
      onNotify(`Đã cập nhật định biên mô phỏng ${res.config.unitName}: ${res.config.assignedMode}.`);
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể lưu cấu hình quân số.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddInspector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspUserId) return;
    setBusy(true);
    try {
      await apiClient.addInspectorProfile({
        userId: inspUserId,
        inspectionAgencyCode: inspAgencyCode,
        inspectorPosition: inspPosition,
        inspectorGrade: inspGrade,
        teamRole: inspTeamRole,
        inspectionDecisionNo: inspDecision.trim() || null,
      });
      setInspDecision('');
      onNotify('Đã lưu hồ sơ nhân sự thanh tra theo Điều 13–17 NĐ 273.');
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể thêm hồ sơ thanh tra.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delUserId || !delDocNo.trim()) {
      onError('Vui lòng chọn cán bộ và nhập số văn bản phân công/ủy quyền.');
      return;
    }
    setBusy(true);
    try {
      await apiClient.createDelegation({
        userId: delUserId,
        delegationKind: delKind,
        roleType: delRoleType,
        investigatorGrade: delInvestigatorGrade,
        documentNo: delDocNo.trim(),
        assignedByTitle: delAssigner.trim(),
        crimeSeverityScope: delCrimeLevel,
        chiefAbsentOrVacant: delChiefAbsent,
        vksNotifiedAt: delKind === 'UY_QUYEN_MOT_HOAT_DONG' ? new Date().toISOString() : null,
      });
      setDelDocNo('');
      onNotify('Đã lưu quyết định phân công / ủy quyền tố tụng.');
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tạo quyết định phân công tố tụng.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setBusy(true);
    try {
      await apiClient.revokeDelegation(id);
      onNotify('Đã thu hồi quyết định phân công / ủy quyền tố tụng.');
      await loadAll();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể thu hồi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 pt-4 border-t-2 border-stone-200 dark:border-stone-800">
      {/* Independent Inspection Agencies Registry */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div>
          <h2 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#800000] dark:text-amber-300">
            <Building2 className="h-5 w-5" /> Cơ quan thực hiện chức năng thanh tra (NĐ 273/2025/NĐ-CP)
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Danh mục độc lập với &ldquo;Đơn vị công tác&rdquo;. Ba nhóm <strong>song song</strong>, KHÔNG xếp bậc nối tiếp. KHÔNG có Thanh tra huyện, Thanh tra xã/phường hoặc Chánh Thanh tra phường.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {agencies.map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5 space-y-1"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#124734] dark:text-emerald-300">
                {a.groupCode} · {a.code}
              </p>
              <p className="font-bold text-stone-900 dark:text-white">{a.name}</p>
              <p className="text-stone-600 dark:text-stone-400">{a.scopeSummary}</p>
              <p className="text-[11px] text-stone-500">{a.legalBasis}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Unit Staffing Threshold Config (<200 vs >=200) */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4 text-xs">
        <div>
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Users className="h-4 w-4 text-[#124734]" /> Cấu hình cán bộ thanh tra chuyên trách / kiêm nhiệm (Điều 6 khoản 2 NĐ 273)
          </h3>
          <p className="text-stone-500 mt-0.5">
            Từ 200 CBCS trở lên: chuyên trách. Dưới 200: kiêm nhiệm. Không suy đoán quân số thật của phường Tân Định.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {configs.map((c) => (
            <div key={c.id} className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
              <p className="font-bold">{c.unitName} ({c.unitCode})</p>
              <p className="text-stone-500">
                Quân số mô phỏng: <strong>{c.staffCountSimulated ?? 'Chưa xác nhận'}</strong> · Chế độ: <strong>{c.assignedMode}</strong>
              </p>
            </div>
          ))}
        </div>
        {canEdit && (
          <form onSubmit={handleSaveStaffing} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2">
            <input
              type="text"
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
              placeholder="Mã đơn vị"
              className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
            />
            <input
              type="text"
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              placeholder="Tên đơn vị"
              className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
            />
            <input
              type="number"
              min={0}
              value={staffCount}
              onChange={(e) => setStaffCount(e.target.value)}
              placeholder="Quân số mô phỏng (VD: 199 / 200)"
              className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
            />
            <button type="submit" disabled={busy} className="rounded-lg bg-[#124734] px-3 py-2 font-semibold text-white">
              Lưu định biên
            </button>
            <label className="flex items-center gap-2 sm:col-span-4 text-[11px] text-stone-600">
              <input type="checkbox" checked={isConfirmed} onChange={(e) => setIsConfirmed(e.target.checked)} />
              Đánh dấu đã được đơn vị xác nhận (bỏ trống số nếu chưa xác nhận)
            </label>
          </form>
        )}
      </div>

      {/* Inspector Profiles & Procedural Delegations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#800000]" /> Hồ sơ nhân sự thanh tra ({inspectors.length})
          </h3>
          {canEdit && (
            <form onSubmit={handleAddInspector} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={inspUserId}
                onChange={(e) => setInspUserId(e.target.value)}
                className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5"
              >
                <option value="">-- Chọn cán bộ --</option>
                {staffUsers.map((u) => (
                  <option key={u.id} value={u.id}>{u.fullName}</option>
                ))}
              </select>
              <select
                value={inspAgencyCode}
                onChange={(e) => setInspAgencyCode(e.target.value)}
                className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5"
              >
                {agencies.map((a) => (
                  <option key={a.code} value={a.code}>{a.shortName}</option>
                ))}
              </select>
              <select value={inspPosition} onChange={(e) => setInspPosition(e.target.value)} className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5">
                <option value="Chánh Thanh tra">Chánh Thanh tra</option>
                <option value="Phó Chánh Thanh tra">Phó Chánh Thanh tra</option>
                <option value="Thanh tra viên">Thanh tra viên</option>
                <option value="Sĩ quan nghiệp vụ">Sĩ quan nghiệp vụ</option>
                <option value="Chuyên môn kỹ thuật">Chuyên môn kỹ thuật</option>
              </select>
              <select value={inspGrade} onChange={(e) => setInspGrade(e.target.value)} className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5">
                <option value="THANH_TRA_VIEN">Ngạch Thanh tra viên</option>
                <option value="THANH_TRA_VIEN_CHINH">Thanh tra viên chính</option>
                <option value="THANH_TRA_VIEN_CAO_CAP">Thanh tra viên cao cấp</option>
                <option value="KHONG_CO_NGACH">Không giữ ngạch</option>
              </select>
              <select value={inspTeamRole} onChange={(e) => setInspTeamRole(e.target.value)} className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5">
                <option value="TRUONG_DOAN">Trưởng đoàn thanh tra</option>
                <option value="THANH_VIEN_DOAN">Thành viên đoàn</option>
              </select>
              <input
                type="text"
                value={inspDecision}
                onChange={(e) => setInspDecision(e.target.value)}
                placeholder="Số QĐ giao nhiệm vụ"
                className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5"
              />
              <button type="submit" disabled={busy} className="sm:col-span-2 rounded-lg bg-[#124734] py-1.5 font-semibold text-white">
                + Lưu hồ sơ nhân sự thanh tra
              </button>
            </form>
          )}
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {inspectors.map((ip) => (
              <div key={ip.id} className="rounded-lg border border-stone-200 dark:border-stone-800 p-2">
                <p className="font-bold">{ip.inspectorPosition} · {ip.inspectorGrade || 'Chưa ngạch'}</p>
                <p className="text-[11px] text-stone-500">{ip.inspectionAgencyCode} · {ip.teamRole || '-'} · QĐ: {ip.inspectionDecisionNo || '-'}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#124734]" /> Phân công / Ủy quyền tố tụng (Điều 37 k1a BLTTHS) ({delegations.length})
          </h3>
          {canEdit && (
            <form onSubmit={handleAddDelegation} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={delUserId}
                onChange={(e) => setDelUserId(e.target.value)}
                className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5"
              >
                <option value="">-- Chọn cán bộ --</option>
                {staffUsers.map((u) => (
                  <option key={u.id} value={u.id}>{u.fullName}</option>
                ))}
              </select>
              <select value={delKind} onChange={(e) => setDelKind(e.target.value)} className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5">
                <option value="UY_QUYEN_MOT_HOAT_DONG">Ủy quyền 1 hoạt động (k2)</option>
                <option value="PHAN_CONG_THU_LY_GIAI_QUYET">Phân công thụ lý, giải quyết (k4)</option>
              </select>
              <select value={delRoleType} onChange={(e) => setDelRoleType(e.target.value)} className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5">
                <option value="TRUONG_CA_XA">Trưởng CA xã</option>
                <option value="PHO_TRUONG_CA_XA">Phó Trưởng CA xã</option>
              </select>
              <select value={delInvestigatorGrade} onChange={(e) => setDelInvestigatorGrade(e.target.value)} className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5">
                <option value="TRUNG_CAP">ĐTV trung cấp</option>
                <option value="CAO_CAP">ĐTV cao cấp</option>
                <option value="SO_CAP">ĐTV sơ cấp</option>
                <option value="KHONG">Không phải ĐTV</option>
              </select>
              <input
                type="text"
                value={delDocNo}
                onChange={(e) => setDelDocNo(e.target.value)}
                placeholder="Số văn bản ủy quyền/phân công"
                className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5"
              />
              <select value={delCrimeLevel} onChange={(e) => setDelCrimeLevel(e.target.value)} className="rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5">
                <option value="IT_NGHIEM_TRONG">Ít nghiêm trọng</option>
                <option value="NGHIEM_TRONG">Nghiêm trọng</option>
                <option value="RAT_NGHIEM_TRONG">Rất nghiêm trọng (Khóa)</option>
              </select>
              <input
                type="text"
                value={delAssigner}
                onChange={(e) => setDelAssigner(e.target.value)}
                placeholder="Người giao thẩm quyền"
                className="sm:col-span-2 rounded-lg border border-stone-300 bg-stone-50 dark:bg-stone-950 px-2 py-1.5"
              />
              <label className="flex items-center gap-2 sm:col-span-2 text-[11px]">
                <input type="checkbox" checked={delChiefAbsent} onChange={(e) => setDelChiefAbsent(e.target.checked)} />
                Trưởng đủ ngạch vắng mặt / đơn vị chưa có Trưởng đủ ngạch
              </label>
              <button type="submit" disabled={busy} className="sm:col-span-2 rounded-lg bg-[#800000] py-1.5 font-semibold text-white">
                + Ghi quyết định phân công tố tụng
              </button>
            </form>
          )}
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {delegations.map((d) => (
              <div key={d.id} className="rounded-lg border border-stone-200 dark:border-stone-800 p-2 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{d.delegationDocNo} · {d.scopeType}</p>
                  <p className="text-[11px] text-stone-500">{d.positionAtWard} · {d.investigatorGrade} · {d.isActive ? 'Đang hiệu lực' : 'Đã thu hồi'}</p>
                </div>
                {canEdit && d.isActive && (
                  <button type="button" disabled={busy} onClick={() => void handleRevoke(d.id)} className="rounded border border-red-300 px-2 py-1 text-[10px] font-semibold text-red-700">
                    Thu hồi
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
