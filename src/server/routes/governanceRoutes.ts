import { Router } from 'express';
import type { SqliteRepository } from '../db/sqliteRepository.ts';
import type { RealtimeHub } from '../realtime.ts';
import { getClientIp, requireAuth, requireRole, type AuthenticatedRequest } from '../httpContext.ts';
import {
  evaluateAuthorityRoute,
  evaluateProceduralDelegation,
  isExcludedByConflictOfInterest,
} from '../authorityEngine.ts';
import {
  checkTransition2027Flag,
  computeDeadlineFromRule,
  getRuleByCode,
  preserveStatutoryClock,
  toVnDateString,
} from '../deadlineEngine.ts';
import {
  COMMUNE_WORK_TEAMS,
  detectAssignmentConflict,
  getWorkTeamName,
  INSPECTION_AGENCY_REGISTRY,
  INSPECTOR_GRADE_OPTIONS,
  INSPECTOR_POSITION_OPTIONS,
  INSPECTION_TEAM_ROLE_OPTIONS,
  isTeamLeaderPosition,
  isValidWorkTeamCode,
} from '../organization.ts';
import {
  generateTT176DraftTemplate,
  TT176_TEMPLATE_CATALOG,
  type TemplateCodeTT176,
} from '../templateGenerator.ts';
import { canUserAccessCaseBusinessData } from '../workflow.ts';
import type {
  CaseRecord,
  CrimeSourceRecord,
  IntakeChannel,
  TrayFilterId,
  UserPublicRecord,
} from '../types.ts';

function isDeniedForTechAdmin(user: UserPublicRecord): boolean {
  return user.roleCode === 'QUAN_TRI_VIEN';
}

function enrichCaseWithGov(repo: SqliteRepository, c: CaseRecord) {
  const gov = repo.nd273.getCaseGovernance(c.id);
  const tasks = repo.nd273.listCaseTasks(c.id);
  const transition = checkTransition2027Flag(
    c.createdAt,
    c.dueAt,
    c.status === 'HOAN_THANH' || c.status === 'CHUYEN_CO_QUAN_THAM_QUYEN'
  );
  return {
    ...c,
    governance: gov,
    tasks,
    transition2027NeedsReview: transition.needsReview || Boolean(gov?.transition2027Flag),
    transition2027Message: transition.message,
  };
}

function matchesTray(
  tray: TrayFilterId,
  c: ReturnType<typeof enrichCaseWithGov>,
  user: UserPublicRecord,
  pendingSheetCaseIds: Set<string>,
  returnedSheetCaseIds: Set<string>
): boolean {
  const gov = c.governance;
  const nowMs = Date.now();
  const isClosed = c.status === 'HOAN_THANH' || c.status === 'CHUYEN_CO_QUAN_THAM_QUYEN';
  const dueMs = c.dueAt ? Date.parse(c.dueAt) : null;
  const diffDays = dueMs && Number.isFinite(dueMs) ? (dueMs - nowMs) / 86_400_000 : null;

  switch (tray) {
    case 'moi_nhan':
      return c.status === 'DA_GUI';
    case 'can_chuyen_ngay':
      return Boolean(
        gov?.isImmediateAlert ||
          gov?.isUrgent ||
          gov?.proposedAction === 'CHUYEN_NGAY_CQDT' ||
          c.tasks.some((t) => t.isImmediateAlert && t.status !== 'CONFIRMED' && t.status !== 'COMPLETED')
      );
    case 'cho_xac_dinh_tham_quyen':
      return Boolean(gov?.needsAuthorityReview || gov?.proposedAction === 'CAN_XAC_DINH_THAM_QUYEN');
    case 'cho_phan_cong':
      return (c.status === 'DA_TIEP_NHAN' || c.status === 'DA_GUI') && !c.assignedStaffId && !gov?.isLegacyReview;
    case 'viec_cua_toi':
      return c.assignedStaffId === user.id || c.tasks.some((t) => t.assignedUserId === user.id);
    case 'cho_toi_duyet':
      return (
        user.roleCode === 'LANH_DAO' &&
        (c.status === 'CHO_PHE_DUYET' || pendingSheetCaseIds.has(c.id))
      );
    case 'da_tra_lai':
      return c.status === 'YEU_CAU_CHINH_SUA' || returnedSheetCaseIds.has(c.id);
    case 'cho_xac_nhan_giao_nhan':
      return Boolean(
        (gov?.transferStatus === 'HANDED_OVER' && !gov?.handoverConfirmedAt) ||
          gov?.transferStatus === 'FAILED_DELIVERY' ||
          c.tasks.some((t) => t.status === 'HANDED_OVER' || t.status === 'FAILED_DELIVERY')
      );
    case 'sap_den_han':
      return !isClosed && diffDays !== null && diffDays >= 0 && diffDays <= 3;
    case 'qua_han':
      return !isClosed && diffDays !== null && diffDays < 0;
    case 'da_hoan_tat':
      return isClosed;
    case 'ra_soat_cu':
      return Boolean(gov?.isLegacyReview);
    default:
      return true;
  }
}

export function createGovernanceRouter(repo: SqliteRepository, realtime: RealtimeHub): Router {
  const router = Router();

  // -------------------------------------------------------------------------
  // Public / Reference Metadata (Agencies, Templates, Authority Preview)
  // -------------------------------------------------------------------------
  router.get('/governance/agencies', (_req, res) => {
    res.json({
      agencies: repo.nd273.listInspectionAgencies(),
      parallelGroups: [
        { code: 'THANH_TRA_BO', label: 'Thanh tra Bộ Công an (Điều 7)' },
        { code: 'THANH_TRA_TINH', label: 'Thanh tra Công an tỉnh, TP trực thuộc TW (Điều 8)' },
        { code: 'THANH_TRA_CUC', label: 'Thanh tra Cục — chỉ 02 cơ quan C10 & C07 (Điều 6, 9, 10)' },
      ],
      communeTeamsConfiguredNote:
        'Ban Chỉ huy và 05 tổ công tác tại Công an phường Tân Định là cấu hình nội bộ do dự án cung cấp, KHÔNG phải cơ cấu bắt buộc của Nghị định 273/2025/NĐ-CP và KHÔNG phải cơ quan thanh tra hay CQĐT.',
      communeTeams: COMMUNE_WORK_TEAMS,
      inspectorPositions: INSPECTOR_POSITION_OPTIONS,
      inspectorGrades: INSPECTOR_GRADE_OPTIONS,
      inspectionTeamRoles: INSPECTION_TEAM_ROLE_OPTIONS,
      templates: TT176_TEMPLATE_CATALOG,
      stagingBanner: 'THỬ NGHIỆM – Không gửi thông tin vụ việc thật',
    });
  });

  router.post('/governance/agencies', requireAuth(repo), requireRole(['QUAN_TRI_VIEN']), (req: AuthenticatedRequest, res) => {
    try {
      const created = repo.nd273.createInspectionAgency({
        code: String(req.body?.code || '').trim(),
        groupCode: req.body?.groupCode,
        name: String(req.body?.name || '').trim(),
        shortName: String(req.body?.shortName || req.body?.name || '').trim(),
        advisesTitle: String(req.body?.advisesTitle || '').trim(),
        legalBasis: String(req.body?.legalBasis || 'Nghị định 273/2025/NĐ-CP').trim(),
        scopeSummary: req.body?.scopeSummary ? String(req.body.scopeSummary) : '',
        provinceName: req.body?.provinceName ? String(req.body.provinceName) : null,
      });
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'INSPECTION_AGENCY_CREATED',
        targetType: 'inspection_agencies',
        targetId: created.id,
        ipAddress: getClientIp(req),
        metadata: { code: created.code, name: created.name },
      });
      res.status(201).json({ agency: created });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.get('/governance/overview', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const agencies = repo.nd273.listInspectionAgencies();
    const staffingConfigs = repo.nd273.listUnitStaffingConfigs();
    const deadlineRules = repo.nd273.listDeadlineRules();
    const holidays = repo.nd273.listHolidays();

    // Technical admin sees structural metadata only — zero case/crime payload!
    const kpis = user.roleCode === 'QUAN_TRI_VIEN' ? null : repo.nd273.computeSeparateGovernanceKpis();
    res.json({
      agencies,
      staffingConfigs,
      deadlineRules,
      holidays,
      kpis,
      stagingBanner: 'THỬ NGHIỆM – Không gửi thông tin vụ việc thật',
      referenceRegistryCount: INSPECTION_AGENCY_REGISTRY.length,
    });
  });

  router.post('/governance/authority/evaluate', (req, res) => {
    const holidays = repo.nd273.getHolidayDateStrings();
    const decision = evaluateAuthorityRoute({
      ...(req.body || {}),
      holidayDates: holidays,
    });
    res.json({ decision });
  });

  // -------------------------------------------------------------------------
  // Unit Staffing Config (>=200 chuyên trách vs <200 kiêm nhiệm)
  // -------------------------------------------------------------------------
  router.get(
    '/governance/staffing-configs',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO', 'CAN_BO_TIEP_NHAN']),
    (_req, res) => {
      res.json({ items: repo.nd273.listUnitStaffingConfigs() });
    }
  );

  router.put(
    '/governance/staffing-configs',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const unitCode = String(req.body?.unitCode || 'CA-P-TAN-DINH').trim();
      const unitName = String(req.body?.unitName || 'Công an phường Tân Định (Mô phỏng)').trim();
      const rawCount = req.body?.staffCountSimulated;
      const staffCountSimulated =
        rawCount === null || rawCount === undefined || rawCount === '' ? null : Number(rawCount);
      if (staffCountSimulated !== null && (!Number.isFinite(staffCountSimulated) || staffCountSimulated < 0)) {
        res.status(400).json({ error: 'Quân số giả lập phải là số nguyên không âm.' });
        return;
      }
      const saved = repo.nd273.upsertUnitStaffingConfig({
        unitCode,
        unitName,
        provinceName: req.body?.provinceName ? String(req.body.provinceName) : 'Thành phố Hồ Chí Minh',
        staffCountSimulated,
        isConfirmedByUnit: Boolean(req.body?.isConfirmedByUnit),
        assignedOfficerCount:
          req.body?.assignedOfficerCount !== undefined && req.body?.assignedOfficerCount !== ''
            ? Number(req.body.assignedOfficerCount)
            : null,
        decisionNote: req.body?.decisionNote ? String(req.body.decisionNote) : undefined,
        updatedBy: req.currentUser!.id,
      });

      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'UNIT_STAFFING_CONFIG_UPDATED',
        targetType: 'unit_staffing_configs',
        targetId: saved.id,
        ipAddress: getClientIp(req),
        metadata: {
          unitCode: saved.unitCode,
          staffCountSimulated: saved.staffCountSimulated,
          assignedMode: saved.assignedMode,
        },
      });

      res.json({ config: saved });
    }
  );

  // -------------------------------------------------------------------------
  // Inspector Profiles (Điều 13–17 NĐ 273)
  // -------------------------------------------------------------------------
  router.get(
    '/governance/inspector-profiles',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req, res) => {
      const userId = req.query.userId ? String(req.query.userId) : undefined;
      res.json({ items: repo.nd273.listInspectorProfiles(userId) });
    }
  );

  router.post(
    '/governance/inspector-profiles',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const userId = String(req.body?.userId || '').trim();
      const targetUser = repo.findUserById(userId);
      if (!targetUser) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản cán bộ.' });
        return;
      }
      const created = repo.nd273.addInspectorProfile({
        userId,
        inspectionAgencyCode: req.body?.inspectionAgencyCode ? String(req.body.inspectionAgencyCode) : null,
        inspectorPosition: String(req.body?.inspectorPosition || 'Sĩ quan/Hạ sĩ quan nghiệp vụ'),
        inspectorGrade: req.body?.inspectorGrade ? String(req.body.inspectorGrade) : null,
        teamRole: req.body?.teamRole ? String(req.body.teamRole) : null,
        inspectionDecisionNo: req.body?.inspectionDecisionNo ? String(req.body.inspectionDecisionNo) : null,
        effectiveFrom: req.body?.effectiveFrom ? String(req.body.effectiveFrom) : undefined,
        effectiveTo: req.body?.effectiveTo ? String(req.body.effectiveTo) : null,
      });
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'INSPECTOR_PROFILE_ADDED',
        targetType: 'inspector_profiles',
        targetId: created.id,
        ipAddress: getClientIp(req),
        metadata: { userId, position: created.inspectorPosition, grade: created.inspectorGrade, teamRole: created.teamRole },
      });
      res.status(201).json({ profile: created });
    }
  );

  // -------------------------------------------------------------------------
  // Procedural Delegations (BLTTHS khoản 1a Điều 37 & Điều 6 TTLT 04/2025)
  // -------------------------------------------------------------------------
  router.get(
    '/governance/delegations',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO', 'CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY']),
    (req, res) => {
      const userId = req.query.userId ? String(req.query.userId) : undefined;
      res.json({ items: repo.nd273.listProceduralDelegations(userId) });
    }
  );

  router.post(
    '/governance/delegations',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const userId = String(req.body?.userId || '').trim();
      const targetUser = repo.findUserById(userId);
      if (!targetUser) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản cán bộ được giao.' });
        return;
      }
      const created = repo.nd273.createProceduralDelegation({
        userId,
        investigatorGrade: req.body?.investigatorGrade || 'KHONG',
        positionAtWard: req.body?.positionAtWard || 'KHAC',
        chiefUnavailableBasis: req.body?.chiefUnavailableBasis ? String(req.body.chiefUnavailableBasis) : null,
        scopeType: req.body?.scopeType || 'UY_QUYEN_TUNG_HOAT_DONG',
        allowedCrimeSeverity: req.body?.allowedCrimeSeverity || 'IT_NGHIEM_TRONG,NGHIEM_TRONG',
        areaScope: String(req.body?.areaScope || 'Phường Tân Định').trim(),
        multiCommuneAssignmentNo: req.body?.multiCommuneAssignmentNo ? String(req.body.multiCommuneAssignmentNo) : null,
        delegationDocNo: String(req.body?.delegationDocNo || '').trim(),
        issuedByTitle: String(req.body?.issuedByTitle || 'Thủ trưởng Cơ quan CSĐT Công an TP.HCM').trim(),
        issuedByName: String(req.body?.issuedByName || '').trim(),
        vksNotifiedAt: req.body?.vksNotifiedAt ? String(req.body.vksNotifiedAt) : null,
        vksNoticeDocNo: req.body?.vksNoticeDocNo ? String(req.body.vksNoticeDocNo) : null,
        effectiveFrom: String(req.body?.effectiveFrom || new Date().toISOString()),
        effectiveTo: req.body?.effectiveTo ? String(req.body.effectiveTo) : null,
        createdBy: req.currentUser!.id,
      });
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'PROCEDURAL_DELEGATION_CREATED',
        targetType: 'procedural_delegations',
        targetId: created.id,
        ipAddress: getClientIp(req),
        metadata: { userId, scopeType: created.scopeType, delegationDocNo: created.delegationDocNo },
      });
      res.status(201).json({ delegation: created });
    }
  );

  router.post(
    '/governance/delegations/:id/revoke',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const revoked = repo.nd273.revokeProceduralDelegation(req.params.id);
      if (!revoked) {
        res.status(404).json({ error: 'Không tìm thấy văn bản phân công/ủy quyền.' });
        return;
      }
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'PROCEDURAL_DELEGATION_REVOKED',
        targetType: 'procedural_delegations',
        targetId: revoked.id,
        ipAddress: getClientIp(req),
      });
      res.json({ delegation: revoked });
    }
  );

  router.post(
    '/governance/delegations/check',
    requireAuth(repo),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const delegationId = req.body?.delegationId ? String(req.body.delegationId) : null;
      const delegation = delegationId
        ? repo.nd273.getDelegationById(delegationId)
        : repo.nd273.listProceduralDelegations(user.id).find((d) => d.isActive) || null;
      const check = evaluateProceduralDelegation({
        delegation,
        crimeSeverity: req.body?.crimeSeverity || 'CHUA_RO',
        isMultiCommune: Boolean(req.body?.isMultiCommune),
        requestedAction: req.body?.requestedAction || 'FULL_RESOLUTION',
        usingWardSeal: Boolean(req.body?.usingWardSeal),
        nowIso: req.body?.nowIso ? String(req.body.nowIso) : undefined,
      });
      if (!check.allowed) {
        repo.addAuditLog({
          actorUserId: user.id,
          actorRole: user.roleCode,
          action: 'PROCEDURAL_GATE_DENIED',
          targetType: 'procedural_delegations',
          targetId: delegation?.id || 'NONE',
          ipAddress: getClientIp(req),
          metadata: { reasons: check.blockedReasons, requestedAction: req.body?.requestedAction },
        });
      }
      res.json({ result: check, delegation });
    }
  );

  // -------------------------------------------------------------------------
  // Deadline Rules & Holiday Calendar
  // -------------------------------------------------------------------------
  router.get('/governance/deadline-rules', requireAuth(repo), (_req, res) => {
    res.json({ items: repo.nd273.listDeadlineRules() });
  });

  router.get('/governance/holidays', requireAuth(repo), (_req, res) => {
    res.json({ items: repo.nd273.listHolidays() });
  });

  router.post('/governance/holidays', requireAuth(repo), requireRole(['QUAN_TRI_VIEN']), (req, res) => {
    const holidayDate = String(req.body?.holidayDate || '').trim();
    const label = String(req.body?.label || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(holidayDate) || !label) {
      res.status(400).json({ error: 'Vui lòng nhập ngày nghỉ định dạng YYYY-MM-DD và tên ngày lễ.' });
      return;
    }
    res.status(201).json({ holiday: repo.nd273.addHoliday(holidayDate, label) });
  });

  // -------------------------------------------------------------------------
  // Separate Crime Sources Register (/api/crime-sources)
  // NOTE: Public citizen POST allowed WITHOUT login/CCCD/signature/full evidence!
  // -------------------------------------------------------------------------
  router.post('/crime-sources', (req: AuthenticatedRequest, res) => {
    const summary = String(req.body?.summary || '').trim();
    if (summary.length < 5) {
      res.status(400).json({ error: 'Vui lòng mô tả tóm tắt sự việc (tối thiểu 5 ký tự) để ghi nhận nguồn tin.' });
      return;
    }

    const senderType = req.body?.senderType || (req.body?.senderName ? 'CA_NHAN' : 'AN_DANH');
    const sourceKind: CrimeSourceRecord['sourceKind'] =
      req.body?.sourceKind === 'KIEN_NGHI_KHOI_TO' && senderType === 'CO_QUAN_NHA_NUOC'
        ? 'KIEN_NGHI_KHOI_TO'
        : req.body?.sourceKind === 'PHAT_HIEN_QUA_THANH_TRA'
        ? 'PHAT_HIEN_QUA_THANH_TRA'
        : req.body?.sourceKind === 'TIN_BAO'
        ? 'TIN_BAO'
        : 'TO_GIAC';

    const created = repo.nd273.createCrimeSource({
      sourceKind,
      intakeChannel: (req.body?.intakeChannel || 'WEB') as IntakeChannel,
      senderType,
      senderName: req.body?.senderName ? String(req.body.senderName).trim() : null,
      senderContact: req.body?.senderContact ? String(req.body.senderContact).trim() : null,
      senderOriginalLabel: req.body?.senderOriginalLabel ? String(req.body.senderOriginalLabel).trim() : null,
      originatingAgency: req.body?.originatingAgency ? String(req.body.originatingAgency).trim() : null,
      originatingDocNo: req.body?.originatingDocNo ? String(req.body.originatingDocNo).trim() : null,
      originatingDocDate: req.body?.originatingDocDate ? String(req.body.originatingDocDate).trim() : null,
      signerTitle: req.body?.signerTitle ? String(req.body.signerTitle).trim() : null,
      incidentTimeText: String(req.body?.incidentTimeText || '').trim(),
      incidentLocation: String(req.body?.incidentLocation || 'Chưa rõ địa điểm').trim(),
      areaStatus: req.body?.areaStatus || 'CHUA_RO_DIA_BAN',
      isDuplicateWithNewFacts: Boolean(req.body?.isDuplicateWithNewFacts),
      isUrgent: Boolean(req.body?.isUrgent),
      needsProtection: Boolean(req.body?.needsProtection),
      summary,
      evidenceChecklist: Array.isArray(req.body?.evidenceChecklist) ? req.body.evidenceChecklist : [],
      linkedCaseId: req.body?.linkedCaseId ? String(req.body.linkedCaseId) : null,
      linkedInspectionId: req.body?.linkedInspectionId ? String(req.body.linkedInspectionId) : null,
      incomingRegisterNo: req.body?.incomingRegisterNo ? String(req.body.incomingRegisterNo).trim() : null,
      actualReceivedAt: req.body?.actualReceivedAt ? String(req.body.actualReceivedAt) : null,
      createdByUserId: req.currentUser?.id ?? null,
    });

    // Notify duty leaders & reception officers in parallel (no sensitive personal info in notification!)
    realtime.notifyStaffRoles(repo, ['CAN_BO_TIEP_NHAN', 'LANH_DAO'], null, {
      caseId: created.linkedCaseId ?? null,
      caseCode: created.registerCode,
      title: created.isUrgent
        ? `[KHẨN - NGAY] Nguồn tin mới: ${created.registerCode}`
        : `Nguồn tin tội phạm mới: ${created.registerCode}`,
      messagePreview: `Cần lập biên bản ghi sổ và hỗ trợ chuyển ngay CQĐT có thẩm quyền (Sổ riêng).`,
    });

    repo.addAuditLog({
      actorUserId: req.currentUser?.id ?? null,
      actorRole: req.currentUser?.roleCode || 'CONG_DAN_AN_DANH',
      action: 'CRIME_SOURCE_RECORDED',
      targetType: 'crime_sources',
      targetId: created.id,
      ipAddress: getClientIp(req),
      metadata: {
        registerCode: created.registerCode,
        sourceKind: created.sourceKind,
        areaStatus: created.areaStatus,
        isUrgent: created.isUrgent,
        individualLabeledProsecutionRec: Boolean(
          senderType !== 'CO_QUAN_NHA_NUOC' &&
            String(req.body?.senderOriginalLabel || '').toLowerCase().includes('kiến nghị khởi tố')
        ),
      },
    });

    res.status(201).json({
      crimeSource: {
        id: created.id,
        registerCode: created.registerCode,
        sourceKind: created.sourceKind,
        status: created.status,
        submittedAt: created.submittedAt,
        actualReceivedAt: created.actualReceivedAt,
        isUrgent: created.isUrgent,
        areaStatus: created.areaStatus,
      },
      urgentGuidance:
        'Nếu đang có nguy hiểm tức thời đến tính mạng, sức khỏe hoặc tài sản, vui lòng liên hệ trực tiếp cơ quan Công an gần nhất (hoặc gọi 113) ngay lập tức — KHÔNG chờ phản hồi trên web.',
      disclaimer:
        'THỬ NGHIỆM – Không gửi thông tin vụ việc thật. Mã ghi nhận chỉ xác nhận đã lưu dữ liệu thử nghiệm.',
    });
  });

  router.get(
    '/crime-sources',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (_req, res) => {
      res.json({ items: repo.nd273.listCrimeSources() });
    }
  );

  router.post(
    '/crime-sources/:id/protocol',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const existing = repo.nd273.getCrimeSourceById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy nguồn tin trong sổ riêng.' });
        return;
      }
      const incomingNo = String(req.body?.incomingRegisterNo || `SD-${Date.now().toString().slice(-6)}`).trim();
      const updated = repo.nd273.updateCrimeSource(existing.id, {
        status: 'DA_LAP_BIEN_BAN',
        incomingRegisterNo: incomingNo,
        registeredAt: new Date().toISOString(),
      });
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'CRIME_SOURCE_PROTOCOL_LOGGED',
        targetType: 'crime_sources',
        targetId: existing.id,
        ipAddress: getClientIp(req),
        metadata: { incomingRegisterNo: incomingNo },
      });
      res.json({ crimeSource: updated });
    }
  );

  router.post(
    '/crime-sources/:id/transfer',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const existing = repo.nd273.getCrimeSourceById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy nguồn tin trong sổ riêng.' });
        return;
      }
      const targetCqdtName = String(req.body?.targetCqdtName || 'Cơ quan CSĐT Công an TP.HCM').trim();
      const targetVksName = req.body?.targetVksName ? String(req.body.targetVksName).trim() : null;
      const simulateFailure = Boolean(req.body?.simulateFailure);

      if (simulateFailure) {
        const failed = repo.nd273.updateCrimeSource(existing.id, {
          status: 'TRANSFER_FAILED',
          targetCqdtName,
          handoverByUserId: req.currentUser!.id,
          handoverChannel: String(req.body?.handoverChannel || 'LIEN_THONG_THU_NGHIEM'),
        });
        repo.addAuditLog({
          actorUserId: req.currentUser!.id,
          actorRole: req.currentUser!.roleCode,
          action: 'CRIME_SOURCE_TRANSFER_FAILED',
          targetType: 'crime_sources',
          targetId: existing.id,
          ipAddress: getClientIp(req),
          metadata: { targetCqdtName, reason: 'Mất kết nối kênh liên thông (mô phỏng)' },
        });
        res.status(503).json({
          transferred: false,
          error:
            'Mất kết nối khi chuyển gấp nguồn tin! Hệ thống KHÔNG đánh dấu đã chuyển. Cảnh báo trực ban sử dụng ngay kênh nghiệp vụ dự phòng (trực tiếp/bưu chính hỏa tốc/điện thoại chỉ huy) và đối soát giao nhận.',
          crimeSource: failed,
        });
        return;
      }

      const now = new Date().toISOString();
      const vksRule = getRuleByCode('NGUON_TIN_BAO_VKS_3N');
      const cqdtRule = getRuleByCode('NGUON_TIN_CQDT_20N');
      const vksDue = vksRule ? computeDeadlineFromRule(vksRule, now).dueAtIso : null;
      const cqdtDue = cqdtRule ? computeDeadlineFromRule(cqdtRule, now).dueAtIso : null;

      const updated = repo.nd273.updateCrimeSource(existing.id, {
        status: 'DA_BAN_GIAO_CQDT',
        targetCqdtName,
        targetVksName,
        handoverByUserId: req.currentUser!.id,
        handoverReceiverName: String(req.body?.handoverReceiverName || 'Đầu mối trực CQĐT (Thử nghiệm)').trim(),
        handoverChannel: String(req.body?.handoverChannel || 'CHUYEN_TRUC_TIEP_KEM_BIEN_BAN').trim(),
        handoverProtocolNo: String(req.body?.handoverProtocolNo || `BBGN-${Date.now().toString().slice(-6)}`).trim(),
        handoverConfirmedAt: req.body?.confirmReceipt ? now : null,
        vksDeadlineAt: vksDue,
        cqdtDueAt: cqdtDue,
      });

      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'CRIME_SOURCE_HANDED_OVER_CQDT',
        targetType: 'crime_sources',
        targetId: existing.id,
        ipAddress: getClientIp(req),
        metadata: { targetCqdtName, handoverProtocolNo: updated?.handoverProtocolNo },
      });

      res.json({ transferred: true, crimeSource: updated });
    }
  );

  router.post(
    '/crime-sources/:id/procedural-decision',
    requireAuth(repo),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      if (isDeniedForTechAdmin(user) || user.roleCode === 'CONG_DAN') {
        repo.addAuditLog({
          actorUserId: user.id,
          actorRole: user.roleCode,
          action: 'PROCEDURAL_DECISION_DENIED',
          targetType: 'crime_sources',
          targetId: req.params.id,
          ipAddress: getClientIp(req),
          metadata: { reason: 'Vai trò không được phép thực hiện thao tác tố tụng.' },
        });
        res.status(403).json({ error: 'Vai trò của bạn không có quyền thực hiện quyết định tố tụng.' });
        return;
      }

      const existing = repo.nd273.getCrimeSourceById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy nguồn tin.' });
        return;
      }

      const delegationId = req.body?.delegationId ? String(req.body.delegationId) : null;
      const delegation = delegationId
        ? repo.nd273.getDelegationById(delegationId)
        : repo.nd273.listProceduralDelegations(user.id).find((d) => d.isActive) || null;

      const gate = evaluateProceduralDelegation({
        delegation,
        crimeSeverity: req.body?.crimeSeverity || 'CHUA_RO',
        isMultiCommune: Boolean(req.body?.isMultiCommune),
        requestedAction: req.body?.requestedAction || 'FULL_RESOLUTION',
        usingWardSeal: Boolean(req.body?.usingWardSeal),
      });

      if (!gate.allowed) {
        repo.addAuditLog({
          actorUserId: user.id,
          actorRole: user.roleCode,
          action: 'PROCEDURAL_DECISION_BLOCKED_BY_GATE',
          targetType: 'crime_sources',
          targetId: existing.id,
          ipAddress: getClientIp(req),
          metadata: { blockedReasons: gate.blockedReasons, delegationId: delegation?.id || null },
        });
        res.status(403).json({
          error: gate.blockedReasons[0] || 'Không đủ điều kiện thẩm quyền tố tụng.',
          gate,
        });
        return;
      }

      const updated = repo.nd273.updateCrimeSource(existing.id, {
        status: req.body?.requestedAction === 'SINGLE_ACTIVITY' ? 'DANG_GIAI_QUYET_TO_TUNG' : 'DA_GIAI_QUYET',
        proceduralDecisionType: String(req.body?.decisionType || 'THONG_BAO_KET_QUA_GIAI_QUYET'),
        proceduralDecisionDocNo: String(req.body?.decisionDocNo || 'THU-NGHIEM-CHUA-CAP-SO'),
      });

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: 'PROCEDURAL_DECISION_RECORDED',
        targetType: 'crime_sources',
        targetId: existing.id,
        ipAddress: getClientIp(req),
        metadata: { delegationDocNo: delegation?.delegationDocNo, decisionType: updated?.proceduralDecisionType },
      });

      res.json({ crimeSource: updated, gate });
    }
  );

  // -------------------------------------------------------------------------
  // Separate Inspection Cases (NĐ 273) & Art 29(2) Dual CQĐT/VKS Referral
  // -------------------------------------------------------------------------
  router.get(
    '/inspections',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (_req, res) => {
      res.json({ items: repo.nd273.listInspectionCases() });
    }
  );

  router.post(
    '/inspections',
    requireAuth(repo),
    requireRole(['LANH_DAO', 'CAN_BO_TIEP_NHAN']),
    (req, res) => {
      const created = repo.nd273.createInspectionCase({
        decisionNo: String(req.body?.decisionNo || `QĐTT-${Date.now().toString().slice(-5)}`),
        title: String(req.body?.title || 'Cuộc thanh tra thử nghiệm'),
        agencyCode: String(req.body?.agencyCode || 'TT_TINH_HCM'),
        agencyName: String(req.body?.agencyName || 'Thanh tra Công an TP.HCM'),
        decisionMakerTitle: String(req.body?.decisionMakerTitle || 'Chánh Thanh tra Công an TP.HCM'),
        teamLeaderName: String(req.body?.teamLeaderName || 'Trưởng đoàn (Mô phỏng)'),
        teamLeaderUserId: req.body?.teamLeaderUserId ? String(req.body.teamLeaderUserId) : null,
        subjectName: String(req.body?.subjectName || 'Đối tượng thanh tra (Mô phỏng)'),
        inspectionBasis: String(req.body?.inspectionBasis || 'Điều 20, 22, 24 Nghị định 273/2025/NĐ-CP'),
        conclusionNo: req.body?.conclusionNo ? String(req.body.conclusionNo) : null,
        conclusionAnnouncedAt: req.body?.conclusionAnnouncedAt ? String(req.body.conclusionAnnouncedAt) : null,
      });
      res.status(201).json({ inspection: created });
    }
  );

  router.post(
    '/inspections/:id/report-crime',
    requireAuth(repo),
    requireRole(['LANH_DAO', 'CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY']),
    (req: AuthenticatedRequest, res) => {
      const inspection = repo.nd273.listInspectionCases().find((i) => i.id === req.params.id);
      if (!inspection) {
        res.status(404).json({ error: 'Không tìm thấy cuộc thanh tra.' });
        return;
      }

      const crimeSource = repo.nd273.createCrimeSource({
        sourceKind: 'PHAT_HIEN_QUA_THANH_TRA',
        intakeChannel: 'CO_QUAN_CHUYEN',
        senderType: 'CO_QUAN_NHA_NUOC',
        originatingAgency: inspection.agencyName,
        originatingDocNo: inspection.decisionNo,
        signerTitle: inspection.decisionMakerTitle,
        incidentLocation: inspection.subjectName,
        isUrgent: true,
        summary: String(req.body?.summary || `Phát hiện dấu hiệu tội phạm trong cuộc thanh tra ${inspection.decisionNo}`).trim(),
        linkedInspectionId: inspection.id,
        createdByUserId: req.currentUser!.id,
      });

      const targetCqdtName = String(req.body?.targetCqdtName || 'Cơ quan CSĐT Công an TP.HCM').trim();
      const targetVksName = String(req.body?.targetVksName || 'Viện kiểm sát nhân dân TP.HCM').trim();
      const nowIso = new Date().toISOString();

      // Always create two independent tracked referral tasks (CQĐT + VKS) per khoản 2 Điều 29 Luật Thanh tra
      let tasks: Array<object> = [];
      if (req.body?.parentCaseId) {
        const t1 = repo.nd273.createCaseTask({
          parentCaseId: String(req.body.parentCaseId),
          taskKind: 'EXTRACT_CRIME_TO_CQDT',
          title: `Chuyển hồ sơ & văn bản kiến nghị khởi tố đến CQĐT (${inspection.decisionNo})`,
          description: 'Thực hiện ngay theo khoản 2 Điều 29 Luật Thanh tra — không chuyển vòng qua phường, không chờ kết luận thanh tra.',
          targetAgency: targetCqdtName,
          targetRoleTitle: 'Thủ trưởng CQĐT có thẩm quyền',
          isImmediateAlert: true,
        });
        const t2 = repo.nd273.createCaseTask({
          parentCaseId: String(req.body.parentCaseId),
          taskKind: 'NOTIFY_VKS_ART29',
          title: `Thông báo bằng văn bản cho VKS nhân dân cùng cấp (${inspection.decisionNo})`,
          description: 'Nhiệm vụ theo dõi và xác nhận giao nhận riêng biệt với việc chuyển hồ sơ cho CQĐT.',
          targetAgency: targetVksName,
          targetRoleTitle: 'Viện trưởng VKS cùng cấp',
          isImmediateAlert: true,
        });
        tasks = [t1, t2];
      } else {
        tasks = [
          {
            id: `art29-cqdt-${crimeSource.id}`,
            parentCaseId: null,
            linkedInspectionId: inspection.id,
            taskKind: 'EXTRACT_CRIME_TO_CQDT',
            title: `Chuyển hồ sơ & văn bản kiến nghị khởi tố đến CQĐT (${inspection.decisionNo})`,
            description: 'Thực hiện ngay theo khoản 2 Điều 29 Luật Thanh tra — không chuyển vòng qua phường, không chờ kết luận thanh tra.',
            targetAgency: targetCqdtName,
            targetRoleTitle: 'Thủ trưởng CQĐT có thẩm quyền',
            status: 'PENDING',
            isImmediateAlert: true,
            handoverReceiptNo: null,
            handoverConfirmedAt: null,
            createdAt: nowIso,
          },
          {
            id: `art29-vks-${crimeSource.id}`,
            parentCaseId: null,
            linkedInspectionId: inspection.id,
            taskKind: 'NOTIFY_VKS_ART29',
            title: `Thông báo bằng văn bản cho VKS nhân dân cùng cấp (${inspection.decisionNo})`,
            description: 'Nhiệm vụ theo dõi và xác nhận giao nhận riêng biệt với việc chuyển hồ sơ cho CQĐT.',
            targetAgency: targetVksName,
            targetRoleTitle: 'Viện trưởng VKS cùng cấp',
            status: 'PENDING',
            isImmediateAlert: true,
            handoverReceiptNo: null,
            handoverConfirmedAt: null,
            createdAt: nowIso,
          },
        ];
      }

      repo.nd273.updateCrimeSource(crimeSource.id, {
        targetCqdtName,
        targetVksName,
        evidenceChecklistJson: JSON.stringify(tasks),
      });

      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'INSPECTION_CRIME_SIGN_DUAL_REFERRAL',
        targetType: 'crime_sources',
        targetId: crimeSource.id,
        ipAddress: getClientIp(req),
        metadata: { inspectionId: inspection.id, decisionNo: inspection.decisionNo, dualTasksCount: tasks.length },
      });

      res.status(201).json({
        crimeSource: repo.nd273.getCrimeSourceById(crimeSource.id),
        tasks,
        legalBasis: 'Khoản 2 Điều 29 Luật Thanh tra 84/2025/QH15',
      });
    }
  );

  // -------------------------------------------------------------------------
  // Filter Trays (11 trays + Legacy Review) — Strict Conflict Exclusion
  // -------------------------------------------------------------------------
  router.get(
    '/governance/trays',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const requestedTray = req.query.tray ? (String(req.query.tray) as TrayFilterId) : null;

      const allRaw = repo.listCasesForUser(user, {});
      const allSheets = repo.nd273.listSubmissionSheets();
      const pendingSheetCaseIds = new Set(
        allSheets.filter((s) => s.status === 'CHO_DUYET').map((s) => s.caseId)
      );
      const returnedSheetCaseIds = new Set(
        allSheets.filter((s) => s.status === 'DA_TRA_LAI').map((s) => s.caseId)
      );

      // Strictly enforce conflict-of-interest exclusion for denunciations (accused officer or accused whole team!)
      const accessible = allRaw
        .map((c) => enrichCaseWithGov(repo, c))
        .filter((c) => {
          const excl = isExcludedByConflictOfInterest(user, {
            petitionType: c.petitionType,
            relatedParty: c.relatedParty,
            title: c.title,
            workflowBranch: c.governance?.workflowBranch,
            conflictExcludeTeamCode: c.governance?.conflictExcludeTeamCode,
            excludeWardChiefAndDeputy: c.governance?.excludeWardChiefDeputy,
          });
          return !excl.excluded;
        });

      const trayIds: TrayFilterId[] = [
        'moi_nhan',
        'can_chuyen_ngay',
        'cho_xac_dinh_tham_quyen',
        'cho_phan_cong',
        'viec_cua_toi',
        'cho_toi_duyet',
        'da_tra_lai',
        'cho_xac_nhan_giao_nhan',
        'sap_den_han',
        'qua_han',
        'da_hoan_tat',
        'ra_soat_cu',
      ];
      const counts = Object.fromEntries(
        trayIds.map((id) => [id, accessible.filter((c) => matchesTray(id, c, user, pendingSheetCaseIds, returnedSheetCaseIds)).length])
      ) as Record<TrayFilterId, number>;

      const items = requestedTray
        ? accessible.filter((c) => matchesTray(requestedTray, c, user, pendingSheetCaseIds, returnedSheetCaseIds))
        : accessible;

      res.json({
        counts,
        items,
        kpis: repo.nd273.computeSeparateGovernanceKpis(),
      });
    }
  );

  // Evaluate & persist 5-fact authority routing + auto-spawn split/dual tasks
  router.post(
    '/governance/cases/:caseId/route-evaluate',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const c = repo.getCaseById(req.params.caseId);
      if (!c) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
        return;
      }
      const gov = repo.nd273.getCaseGovernance(c.id);
      if (!canUserAccessCaseBusinessData(user, { ...c, workflowBranch: gov?.workflowBranch, conflictExcludeTeamCode: gov?.conflictExcludeTeamCode, excludeWardChiefAndDeputy: gov?.excludeWardChiefDeputy }, repo.listCoHandlerIdsForCase(c.id))) {
        res.status(403).json({ error: 'Bạn không có quyền truy cập hồ sơ này.' });
        return;
      }

      const decision = evaluateAuthorityRoute({
        intakeChoice: req.body?.intakeChoice || gov?.intakeChoice || 'A',
        petitionType: c.petitionType,
        title: c.title,
        content: c.content,
        requestText: c.requestText,
        relatedParty: c.relatedParty,
        senderType: req.body?.senderType || gov?.senderType || 'CA_NHAN',
        isAnonymous: Boolean(req.body?.isAnonymous || c.isAnonymousProtected),
        hasConcreteEvidence: Boolean(req.body?.hasConcreteEvidence),
        isOutsideCand: Boolean(req.body?.isOutsideCand),
        isWrongCandUnit: Boolean(req.body?.isWrongCandUnit),
        isReferringSpecialAgency: Boolean(req.body?.isReferringSpecialAgency || gov?.isReferringSpecialAgency),
        complaintInstance: req.body?.complaintInstance ?? gov?.complaintInstance ?? 1,
        hasFirstInstanceDecision: Boolean(req.body?.hasFirstInstanceDecision ?? gov?.hasFirstInstanceDecision),
        isPolicyRecommendation: Boolean(req.body?.isPolicyRecommendation),
        isDisciplinaryComplaint: Boolean(req.body?.isDisciplinaryComplaint),
        isCriminalProcedureComplaint: Boolean(req.body?.isCriminalProcedureComplaint),
        isDuringInspection: Boolean(req.body?.isDuringInspection),
        inspectionAgencyName: req.body?.inspectionAgencyName,
        inspectionSubKind: req.body?.inspectionSubKind || gov?.inspectionSubKind,
        legacyUnitName: req.body?.legacyUnitName || gov?.legacyUnitName,
        receivedAtIso: gov?.actualReceivedAt || c.receivedAt || c.createdAt,
        holidayDates: repo.nd273.getHolidayDateStrings(),
        hasMultipleContents: Boolean(req.body?.hasMultipleContents),
        hasCrimeIndicia: Boolean(req.body?.hasCrimeIndicia),
        isUrgent: Boolean(req.body?.isUrgent || gov?.isUrgent),
      });

      // Preserve original statutory clock if already set!
      const preservedDue = preserveStatutoryClock(c.dueAt, decision.dueAtIso);
      const transFlag = checkTransition2027Flag(c.createdAt, preservedDue, c.status === 'HOAN_THANH');

      repo.nd273.updateCaseGovernance(c.id, {
        workflowBranch: decision.workflowBranch,
        proposedAction: decision.proposedAction,
        resolvingAuthority: decision.resolvingAuthority,
        signingAuthority: decision.signingAuthority,
        legalBasis: decision.legalBasis,
        deadlineRuleCode: decision.deadlineRuleCode,
        isImmediateAlert: decision.isImmediateAlert,
        needsAuthorityReview: decision.needsAuthorityReview,
        isLegacyReview: decision.isLegacyReviewRequired,
        conflictExcludeTeamCode: decision.conflictExcludeTeamCode,
        excludeWardChiefDeputy: decision.excludeWardChiefAndDeputy,
        complaintInstance: req.body?.complaintInstance ?? gov?.complaintInstance ?? null,
        hasFirstInstanceDecision: Boolean(req.body?.hasFirstInstanceDecision ?? gov?.hasFirstInstanceDecision),
        transition2027Flag: transFlag.needsReview,
      });

      const createdTasks = [];
      const existingTasks = repo.nd273.listCaseTasks(c.id);
      if (decision.createSplitPetitionTasks && !existingTasks.some((t) => t.taskKind === 'SPLIT_PETITION_PART')) {
        createdTasks.push(
          repo.nd273.createCaseTask({
            parentCaseId: c.id,
            taskKind: 'SPLIT_PETITION_PART',
            title: 'Phần phản ánh thái độ / hành chính (giữ nguyên bản gốc, hướng dẫn tách Mẫu 05)',
            description: 'Tách việc liên kết theo Điều 20 Thông tư 176/2026/TT-BCA.',
            targetAgency: 'Công an phường Tân Định',
            targetRoleTitle: 'Trưởng Công an phường Tân Định',
            dueAt: decision.dueAtIso,
          })
        );
        if (decision.requiresImmediateTransfer && !existingTasks.some((t) => t.taskKind === 'EXTRACT_CRIME_TO_CQDT')) {
          createdTasks.push(
            repo.nd273.createCaseTask({
              parentCaseId: c.id,
              taskKind: 'EXTRACT_CRIME_TO_CQDT',
              title: 'TRÍCH SAO & CHUYỂN NGAY phần có dấu hiệu tội phạm kèm chứng cứ đến CQĐT',
              description: 'Không chờ công dân viết lại đơn hay giải quyết xong phần thái độ/hành chính.',
              targetAgency: 'Cơ quan CSĐT có thẩm quyền',
              targetRoleTitle: 'Thủ trưởng CQĐT',
              isImmediateAlert: true,
            })
          );
        }
      }
      if (decision.createDualCqdtVksTasks && !existingTasks.some((t) => t.taskKind === 'NOTIFY_VKS_ART29')) {
        if (!existingTasks.some((t) => t.taskKind === 'EXTRACT_CRIME_TO_CQDT')) {
          createdTasks.push(
            repo.nd273.createCaseTask({
              parentCaseId: c.id,
              taskKind: 'EXTRACT_CRIME_TO_CQDT',
              title: 'Chuyển ngay hồ sơ & kiến nghị khởi tố đến CQĐT (Điều 29 khoản 2 Luật Thanh tra)',
              targetAgency: 'Cơ quan CSĐT có thẩm quyền',
              isImmediateAlert: true,
            })
          );
        }
        createdTasks.push(
          repo.nd273.createCaseTask({
            parentCaseId: c.id,
            taskKind: 'NOTIFY_VKS_ART29',
            title: 'Thông báo riêng bằng văn bản cho VKS nhân dân cùng cấp (Điều 29 khoản 2 Luật Thanh tra)',
            targetAgency: 'Viện kiểm sát nhân dân cùng cấp',
            isImmediateAlert: true,
          })
        );
      }

      res.json({
        decision,
        createdTasks,
        caseRecord: enrichCaseWithGov(repo, repo.getCaseById(c.id)!),
      });
    }
  );

  router.post(
    '/governance/cases/:caseId/transfer-immediate',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const c = repo.getCaseById(req.params.caseId);
      if (!c) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
        return;
      }
      const targetAgency = String(req.body?.targetAgency || 'Cơ quan có thẩm quyền').trim();
      const simulateFailure = Boolean(req.body?.simulateFailure);

      if (simulateFailure) {
        repo.nd273.updateCaseGovernance(c.id, {
          transferStatus: 'FAILED_DELIVERY',
          deliveryError: 'Lỗi kết nối khi chuyển gấp — vui lòng xử lý qua kênh dự phòng và đối soát giao nhận.',
        });
        repo.addAuditLog({
          actorUserId: req.currentUser!.id,
          actorRole: req.currentUser!.roleCode,
          action: 'CASE_IMMEDIATE_TRANSFER_FAILED',
          targetType: 'cases',
          targetId: c.id,
          ipAddress: getClientIp(req),
          metadata: { targetAgency },
        });
        res.status(503).json({
          transferred: false,
          error: 'Chuyển gấp thất bại do mất kết nối. Hệ thống KHÔNG đánh dấu đã chuyển — cần chuyển qua kênh nghiệp vụ dự phòng.',
        });
        return;
      }

      const now = new Date().toISOString();
      const receiptNo = String(req.body?.handoverReceiptNo || `GN-${Date.now().toString().slice(-6)}`).trim();
      repo.nd273.updateCaseGovernance(c.id, {
        transferredAt: now,
        transferStatus: req.body?.confirmReceipt ? 'CONFIRMED' : 'HANDED_OVER',
        handoverReceiptNo: receiptNo,
        handoverConfirmedAt: req.body?.confirmReceipt ? now : null,
        deliveryError: null,
      });

      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'CASE_IMMEDIATE_TRANSFER_SENT',
        targetType: 'cases',
        targetId: c.id,
        ipAddress: getClientIp(req),
        metadata: { targetAgency, receiptNo, confirmed: Boolean(req.body?.confirmReceipt) },
      });

      res.json({
        transferred: true,
        receiptNo,
        caseRecord: enrichCaseWithGov(repo, repo.getCaseById(c.id)!),
      });
    }
  );

  // -------------------------------------------------------------------------
  // Submission Sheets ("Phiếu trình") — Versioned & Optimistic Concurrency
  // -------------------------------------------------------------------------
  router.get(
    '/governance/cases/:caseId/sheets',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const c = repo.getCaseById(req.params.caseId);
      if (!c) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
        return;
      }
      const gov = repo.nd273.getCaseGovernance(c.id);
      if (!canUserAccessCaseBusinessData(req.currentUser!, { ...c, workflowBranch: gov?.workflowBranch, conflictExcludeTeamCode: gov?.conflictExcludeTeamCode, excludeWardChiefAndDeputy: gov?.excludeWardChiefDeputy }, repo.listCoHandlerIdsForCase(c.id))) {
        res.status(403).json({ error: 'Bạn không có quyền xem phiếu trình của hồ sơ này.' });
        return;
      }
      res.json({ items: repo.nd273.listSubmissionSheets(c.id) });
    }
  );

  router.post(
    '/governance/cases/:caseId/sheets',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const c = repo.getCaseById(req.params.caseId);
      if (!c) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
        return;
      }
      const gov = repo.nd273.getCaseGovernance(c.id);
      if (!canUserAccessCaseBusinessData(user, { ...c, workflowBranch: gov?.workflowBranch, conflictExcludeTeamCode: gov?.conflictExcludeTeamCode, excludeWardChiefAndDeputy: gov?.excludeWardChiefDeputy }, repo.listCoHandlerIdsForCase(c.id))) {
        res.status(403).json({ error: 'Bạn không có quyền lập phiếu trình cho hồ sơ này.' });
        return;
      }

      const sheet = repo.nd273.createSubmissionSheet({
        caseId: c.id,
        submissionType: req.body?.submissionType || 'DE_XUAT_THU_LY',
        caseKindLabel: String(req.body?.caseKindLabel || c.petitionType),
        summary: String(req.body?.summary || c.title).trim(),
        senderRequest: String(req.body?.senderRequest || c.requestText).trim(),
        classificationNote: String(req.body?.classificationNote || '').trim(),
        legalBasis: String(req.body?.legalBasis || gov?.legalBasis || 'Thông tư 176/2026/TT-BCA').trim(),
        proposedAction: String(req.body?.proposedAction || gov?.proposedAction || 'THU_LY').trim(),
        proposedDepartment: String(req.body?.proposedDepartment || c.currentDepartmentName || 'Công an phường Tân Định').trim(),
        proposedLeadUserId: req.body?.proposedLeadUserId ? String(req.body.proposedLeadUserId) : null,
        targetApproverId: req.body?.targetApproverId ? String(req.body.targetApproverId) : null,
        targetApproverTitle: String(req.body?.targetApproverTitle || gov?.signingAuthority || 'Trưởng Công an phường Tân Định').trim(),
        deadlineSummary: String(req.body?.deadlineSummary || (c.dueAt ? `Hạn: ${toVnDateString(c.dueAt)}` : 'Theo quy định')),
        deadlineAt: c.dueAt,
        confidentialityLevel: req.body?.confidentialityLevel || 'THUONG',
        draftBody: String(req.body?.draftBody || '').trim(),
        templateCode: req.body?.templateCode ? String(req.body.templateCode) : null,
        submittedBy: user.id,
      });

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: 'SUBMISSION_SHEET_CREATED',
        targetType: 'submission_sheets',
        targetId: sheet.id,
        ipAddress: getClientIp(req),
        metadata: { caseId: c.id, versionNo: sheet.versionNo, submissionType: sheet.submissionType },
      });

      res.status(201).json({ sheet });
    }
  );

  router.post(
    '/governance/sheets/:sheetId/act',
    requireAuth(repo),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const action = String(req.body?.action || '') as 'DONG_Y' | 'CHO_Y_KIEN' | 'TRA_CHINH_SUA' | 'KY_THU_NGHIEM' | 'PHAT_HANH';
      const note = String(req.body?.note || '').trim();
      const expectedVersion = Number(req.body?.expectedVersion || 0);

      if (!['DONG_Y', 'CHO_Y_KIEN', 'TRA_CHINH_SUA', 'KY_THU_NGHIEM', 'PHAT_HANH'].includes(action)) {
        res.status(400).json({ error: 'Hành động trên phiếu trình không hợp lệ.' });
        return;
      }

      const existing = repo.nd273.getSubmissionSheetById(req.params.sheetId);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy phiếu trình.' });
        return;
      }

      // Only LANH_DAO can approve / sign / publish — block QUAN_TRI_VIEN, CONG_DAN, Tổ trưởng (CAN_BO_XU_LY), CAN_BO_TIEP_NHAN!
      const isTeamLeaderOnly = user.roleCode === 'CAN_BO_XU_LY' && isTeamLeaderPosition(user.positionTitle);
      if (user.roleCode !== 'LANH_DAO') {
        repo.addAuditLog({
          actorUserId: user.id,
          actorRole: user.roleCode,
          action: 'SHEET_ACTION_UNAUTHORIZED_DENIED',
          targetType: 'submission_sheets',
          targetId: existing.id,
          ipAddress: getClientIp(req),
          metadata: { action, isTeamLeaderOnly, reason: 'Không có thẩm quyền duyệt/ký thay lãnh đạo.' },
        });
        res.status(403).json({
          error: isTeamLeaderOnly
            ? 'Tổ trưởng không được phép ký thay hoặc duyệt quyết định thuộc thẩm quyền lãnh đạo.'
            : 'Chỉ lãnh đạo có thẩm quyền mới được phép duyệt, ký hoặc phát hành phiếu trình.',
        });
        return;
      }

      // Check conflict of interest on parent case
      const c = repo.getCaseById(existing.caseId);
      if (c) {
        const gov = repo.nd273.getCaseGovernance(c.id);
        const excl = isExcludedByConflictOfInterest(user, {
          petitionType: c.petitionType,
          relatedParty: c.relatedParty,
          title: c.title,
          workflowBranch: gov?.workflowBranch,
          conflictExcludeTeamCode: gov?.conflictExcludeTeamCode,
          excludeWardChiefAndDeputy: gov?.excludeWardChiefDeputy,
        });
        if (excl.excluded) {
          repo.addAuditLog({
            actorUserId: user.id,
            actorRole: user.roleCode,
            action: 'SHEET_ACTION_CONFLICT_DENIED',
            targetType: 'submission_sheets',
            targetId: existing.id,
            ipAddress: getClientIp(req),
            metadata: { action, reason: excl.reason },
          });
          res.status(403).json({ error: excl.reason });
          return;
        }
      }

      if (action === 'TRA_CHINH_SUA' && note.length < 3) {
        res.status(400).json({ error: 'Trả chỉnh sửa bắt buộc nêu rõ lý do.' });
        return;
      }

      const outcome = repo.nd273.actOnSubmissionSheet({
        sheetId: existing.id,
        expectedVersion: expectedVersion || existing.versionNo,
        actorId: user.id,
        action,
        note: note || `Thao tác ${action} (THỬ NGHIỆM – không có giá trị pháp lý)`,
      });

      if (outcome.conflict) {
        res.status(409).json({ error: outcome.error, sheet: outcome.sheet });
        return;
      }

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: `SHEET_${action}`,
        targetType: 'submission_sheets',
        targetId: existing.id,
        ipAddress: getClientIp(req),
        metadata: { versionNo: outcome.sheet?.versionNo, note },
      });

      res.json({ sheet: outcome.sheet });
    }
  );

  // Batch assignment strictly for same-type administrative tasks (NEVER batch-approve decisions!)
  router.post(
    '/governance/cases/batch-assign',
    requireAuth(repo),
    requireRole(['LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const caseIds = Array.isArray(req.body?.caseIds) ? req.body.caseIds.map(String) : [];
      const primaryStaffId = String(req.body?.primaryStaffId || '').trim();
      const leadTeamCode = req.body?.leadTeamCode ? String(req.body.leadTeamCode).trim() : null;
      const departmentId = String(req.body?.departmentId || 'dept-ca-cap-xa').trim();

      if (caseIds.length === 0 || !primaryStaffId) {
        res.status(400).json({ error: 'Vui lòng chọn ít nhất 01 hồ sơ và cán bộ xử lý chính.' });
        return;
      }
      if (leadTeamCode && !isValidWorkTeamCode(leadTeamCode)) {
        res.status(400).json({ error: 'Tổ công tác chủ trì không hợp lệ.' });
        return;
      }
      const primaryStaff = repo.findUserById(primaryStaffId);
      if (!primaryStaff || primaryStaff.status !== 'ACTIVE' || primaryStaff.roleCode === 'CONG_DAN' || primaryStaff.roleCode === 'QUAN_TRI_VIEN') {
        res.status(400).json({ error: 'Cán bộ được giao không hợp lệ hoặc đang bị khóa.' });
        return;
      }

      const records = caseIds.map((id: string) => repo.getCaseById(id)).filter((x: CaseRecord | null | undefined): x is CaseRecord => Boolean(x));
      const distinctTypes = new Set(records.map((r: CaseRecord) => r.petitionType));
      if (distinctTypes.size > 1) {
        res.status(400).json({
          error: 'Chỉ được giao hàng loạt nhiệm vụ hành chính cùng loại. Vui lòng tách riêng từng loại đơn.',
        });
        return;
      }

      const succeeded: string[] = [];
      const rejected: Array<{ caseId: string; caseCode: string; reason: string }> = [];

      for (const c of records) {
        const conflict = detectAssignmentConflict({
          relatedParty: c.relatedParty,
          title: c.title,
          primaryStaff: { fullName: primaryStaff.fullName, username: primaryStaff.username },
          leadTeamCode,
        });
        if (conflict.hasConflict) {
          rejected.push({ caseId: c.id, caseCode: c.caseCode, reason: conflict.reason || 'Xung đột lợi ích' });
          continue;
        }
        repo.assignCase({
          caseId: c.id,
          departmentId,
          departmentName: repo.listDepartments().find((d) => d.id === departmentId)?.name || 'Công an phường Tân Định',
          leadTeamCode,
          leadTeamName: leadTeamCode ? getWorkTeamName(leadTeamCode) : null,
          primaryStaffId,
          assignedBy: user.id,
          assignedByRole: user.roleCode,
          directiveNote: String(req.body?.directiveNote || 'Giao việc hành chính hàng loạt cùng loại (đã kiểm tra riêng từng hồ sơ).'),
          // NEVER reset existing statutory deadline clock!
          dueAt: c.dueAt,
        });
        succeeded.push(c.caseCode);
      }

      res.json({ succeeded, rejected });
    }
  );

  // TT 176/2026/TT-BCA Mẫu 01–05 draft template generator (THỬ NGHIỆM)
  router.post(
    '/governance/cases/:caseId/template',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const c = repo.getCaseById(req.params.caseId);
      if (!c) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
        return;
      }
      const gov = repo.nd273.getCaseGovernance(c.id);
      const templateCode = String(req.body?.templateCode || 'MAU_01') as TemplateCodeTT176;
      if (!Object.keys(TT176_TEMPLATE_CATALOG).includes(templateCode)) {
        res.status(400).json({ error: 'Mã biểu mẫu dự thảo không hợp lệ (chọn MAU_01 đến MAU_05).' });
        return;
      }
      try {
        const draft = generateTT176DraftTemplate({
          templateCode,
          caseCode: c.caseCode,
          unitName: 'Công an phường Tân Định, Công an TP.HCM',
          subjectSummary: c.title,
          senderDisplay: c.isAnonymousProtected ? 'Công dân (Ẩn danh bảo vệ)' : c.senderNameSnapshot,
          receivedDateVn: toVnDateString(gov?.actualReceivedAt || c.receivedAt || c.createdAt),
          targetAgency: gov?.resolvingAuthority || c.currentDepartmentName || 'Công an phường Tân Định',
          resolvingAuthority: gov?.signingAuthority || 'Trưởng Công an phường Tân Định',
          legalBasis: gov?.legalBasis || 'Thông tư 176/2026/TT-BCA',
          deadlineSummary: c.dueAt ? `Hạn: ${toVnDateString(c.dueAt)}` : 'Theo quy định hiện hành',
          proposedActionText: gov?.proposedAction || 'Xem xét giải quyết',
          workflowBranch: gov?.workflowBranch || undefined,
        });
        res.json({ draft });
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
      }
    }
  );

  // Legacy historical import / review helper (Simulation & Migration)
  router.post(
    '/governance/legacy-cases',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const citizen = repo.listUsers('CONG_DAN')[0];
      const cat = repo.listCategories(true)[0];
      if (!citizen || !cat) {
        res.status(400).json({ error: 'Cần ít nhất 01 tài khoản công dân và danh mục để tạo bản ghi lịch sử mô phỏng.' });
        return;
      }
      const inserted = repo.nd273.insertLegacyHistoricalCase({
        citizenUserId: citizen.id,
        categoryId: cat.id,
        title: String(req.body?.title || 'Hồ sơ cũ từ "Thanh tra phường" cần rà soát'),
        content: String(req.body?.content || 'Dữ liệu lịch sử giữ nguyên dấu vết trước Nghị định 273/2025/NĐ-CP.'),
        legacyUnitName: String(req.body?.legacyUnitName || 'Thanh tra phường'),
        originalDueAtIso: req.body?.originalDueAtIso ? String(req.body.originalDueAtIso) : null,
      });
      res.status(201).json({ caseRecord: inserted });
    }
  );

  router.post(
    '/governance/scan-transition-2027',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (_req, res) => {
      const flaggedCount = repo.nd273.scanAndFlag2027TransitionCases();
      res.json({ flaggedCount, transitionDate: '2027-03-01' });
    }
  );

  return router;
}
