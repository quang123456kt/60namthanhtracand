import type { PreviewFiles } from '../previewStorage.ts';
import { isContestDemo } from '../contestMode.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import type { SqliteRepository } from '../db/sqliteRepository.ts';
import type { RealtimeHub } from '../realtime.ts';
import { getClientIp, requireAuth, requireRole, type AuthenticatedRequest } from '../httpContext.ts';
import {
  decryptBufferFromVault,
  encryptBufferForVault,
  inspectUploadedFileBuffer,
  resolveSafeVaultPath,
  sanitizeDownloadFilename,
} from '../security.ts';
import {
  canTransitionStatus,
  canUserAccessCaseBusinessData,
  computeDueDateIso,
  maskEmail,
  maskPhone,
  sanitizeCaseForRole,
  STATUS_LABELS,
} from '../workflow.ts';
import type { CaseLifecycleStatus, UserPublicRecord } from '../types.ts';
import {
  detectAssignmentConflict,
  getWorkTeamName,
  isValidWorkTeamCode,
} from '../organization.ts';
import { evaluateAuthorityRoute, isExcludedByConflictOfInterest } from '../authorityEngine.ts';
import { preserveStatutoryClock } from '../deadlineEngine.ts';

function ensureCaseAccess(
  repo: SqliteRepository,
  user: UserPublicRecord,
  caseIdOrCode: string
) {
  const byId = repo.getCaseById(caseIdOrCode);
  const caseRecord = byId ?? repo.getCaseByCode(caseIdOrCode);
  if (!caseRecord) return { errorStatus: 404 as const, error: 'Không tìm thấy hồ sơ.', caseRecord: null };
  const coHandlers = repo.listCoHandlerIdsForCase(caseRecord.id);
  const gov = repo.nd273.getCaseGovernance(caseRecord.id);
  if (
    !canUserAccessCaseBusinessData(
      user,
      {
        ...caseRecord,
        workflowBranch: gov?.workflowBranch,
        conflictExcludeTeamCode: gov?.conflictExcludeTeamCode,
        excludeWardChiefAndDeputy: gov?.excludeWardChiefDeputy,
      },
      coHandlers
    )
  ) {
    return {
      errorStatus: 403 as const,
      error: 'Bạn không có quyền truy cập nội dung hồ sơ này.',
      caseRecord: null,
    };
  }
  return { errorStatus: null, error: null, caseRecord };
}

export function createCaseRouter(
  repo: SqliteRepository,
  realtime: RealtimeHub,
  vaultDir: string,
  vaultKey: Buffer,
  files?: PreviewFiles
): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 25 * 1024 * 1024, // Hard ceiling; category/system_settings cap checked below
      files: 1,
    },
  });

  // Notifications API
  router.get('/notifications', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const data = repo.listNotificationsForUser(req.currentUser!.id);
    res.json(data);
  });

  router.post('/notifications/:id/read', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const id = req.params.id === 'all' ? 'ALL' : req.params.id;
    repo.markNotificationRead(req.currentUser!.id, id);
    res.json(repo.listNotificationsForUser(req.currentUser!.id));
  });

  // List cases scoped strictly by role
  router.get('/cases', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    if (user.roleCode === 'QUAN_TRI_VIEN') {
      res.status(403).json({
        error: 'Quản trị viên kỹ thuật không có quyền xem danh sách và nội dung chi tiết hồ sơ của công dân.',
      });
      return;
    }

    const cases = repo.listCasesForUser(user, {
      status: req.query.status ? String(req.query.status) : undefined,
      petitionType: req.query.petitionType ? String(req.query.petitionType) : undefined,
      departmentId: req.query.departmentId ? String(req.query.departmentId) : undefined,
      assignedOnly: req.query.assignedOnly === 'true',
      search: req.query.search ? String(req.query.search) : undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      slaFilter: req.query.slaFilter ? String(req.query.slaFilter) : undefined,
    });

    const govMap = repo.nd273.getCaseGovernanceMap();
    const visibleCases = cases.filter((c) => {
      if (user.roleCode === 'CONG_DAN') return true;
      const gov = govMap.get(c.id);
      const excl = isExcludedByConflictOfInterest(user, {
        petitionType: c.petitionType,
        relatedParty: c.relatedParty,
        title: c.title,
        workflowBranch: gov?.workflowBranch,
        conflictExcludeTeamCode: gov?.conflictExcludeTeamCode,
        excludeWardChiefAndDeputy: gov?.excludeWardChiefDeputy,
      });
      return !excl.excluded;
    });

    res.json({
      items: visibleCases.map((c) => sanitizeCaseForRole(c, user.roleCode)),
    });
  });

  // Create Draft or Submit Petition (CONG_DAN only, with Idempotency-Key support)
  router.post('/cases', requireAuth(repo), requireRole(['CONG_DAN']), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const idemKey = req.headers['idempotency-key'] ? String(req.headers['idempotency-key']).trim() : '';
    const submitImmediately = req.body?.submitImmediately !== false;

    if (idemKey && submitImmediately) {
      const cached = repo.getIdempotentResponse(user.id, idemKey, 'POST:/api/cases');
      if (cached) {
        res.status(200).json(cached);
        return;
      }
    }

    const categoryId = String(req.body?.categoryId || '');
    const category = repo.getCategoryById(categoryId);
    if (!category) {
      res.status(400).json({ error: 'Vui lòng chọn nhóm nội dung phản ánh / kiến nghị hợp lệ.' });
      return;
    }

    if (!category.onlineEnabled) {
      res.status(403).json({
        error: `Nhóm thủ tục "${category.petitionType}" hiện chỉ hiển thị hướng dẫn quy trình pháp lý và chưa kích hoạt nộp trực tuyến trên cổng cho đến khi có phê duyệt chính thức của đơn vị có thẩm quyền.`,
      });
      return;
    }

    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    const requestText = String(req.body?.requestText || '').trim();
    const locationText = String(req.body?.locationText || '').trim();
    const occurredAtText = String(req.body?.occurredAtText || '').trim();
    const relatedParty = String(req.body?.relatedParty || '').trim();
    const isAnonymousProtected = Boolean(req.body?.isAnonymousProtected);

    if (submitImmediately) {
      if (title.length < 5 || content.length < 15 || !requestText || !locationText) {
        res.status(400).json({
          error: 'Vui lòng điền đầy đủ Tiêu đề (>=5 ký tự), Địa điểm, Nội dung chi tiết (>=15 ký tự) và Yêu cầu xử lý.',
        });
        return;
      }
    }

    const senderNameSnapshot = String(req.body?.senderName || user.fullName).trim();
    const senderPhoneSnapshot = String(req.body?.senderPhone || user.phone || '').trim();
    const senderEmailSnapshot = String(req.body?.senderEmail || user.email || '').trim();
    const senderAddressSnapshot = String(req.body?.senderAddress || user.contactAddress || '').trim();

    const duplicateHintCode = repo.countCasesByKeywordOverlap(req.body?.draftId || null, category.name, title);
    const aiSummaryHint = `Gợi ý bước đầu (chờ cán bộ rà soát): Nhóm "${category.petitionType} – ${category.name}", SLA tham chiếu ${category.defaultSlaDays} ngày.`;

    const requestedDraftId = req.body?.draftId ? String(req.body.draftId).trim() : undefined;
    if (requestedDraftId) {
      const existingDraft = repo.getCaseById(requestedDraftId);
      if (existingDraft && existingDraft.citizenUserId !== user.id) {
        res.status(403).json({
          error: 'Bạn không có quyền chỉnh sửa bản nháp hoặc hồ sơ của tài khoản khác.',
        });
        return;
      }
      if (existingDraft && existingDraft.status !== 'NHAP') {
        res.status(400).json({
          error: 'Hồ sơ này đã được gửi chính thức trước đó và không thể ghi đè dưới dạng bản nháp.',
        });
        return;
      }
    }

    const created = repo.createOrSubmitCase({
      draftId: requestedDraftId,
      citizenUserId: user.id,
      category,
      title: title || 'Bản nháp chưa đặt tiêu đề',
      content: content || 'Đang soạn thảo nội dung...',
      requestText: requestText || 'Đang soạn yêu cầu...',
      occurredAtText,
      locationText: locationText || 'Chưa cập nhật địa điểm',
      relatedParty,
      senderNameSnapshot,
      senderPhoneSnapshot,
      senderEmailSnapshot,
      senderAddressSnapshot,
      isAnonymousProtected,
      submitImmediately,
      aiSummaryHint,
      duplicateHintCode,
    });

    // Evaluate & save NĐ 273 / TT 176 / TT 172 / NĐ 22 governance metadata (without resetting clocks)
    const intakeChoice = req.body?.intakeChoice ? String(req.body.intakeChoice) : 'A';
    const intakeChannel = req.body?.intakeChannel ? String(req.body.intakeChannel) : 'WEB';
    const routeDecision = evaluateAuthorityRoute({
      intakeChoice,
      petitionType: category.petitionType,
      title: created.title,
      content: created.content,
      requestText: created.requestText,
      relatedParty: created.relatedParty,
      isAnonymous: created.isAnonymousProtected,
      isUrgent: Boolean(req.body?.isUrgent),
      receivedAtIso: req.body?.actualReceivedAt ? String(req.body.actualReceivedAt) : created.submittedAt || created.createdAt,
      holidayDates: repo.nd273.getHolidayDateStrings(),
    });
    repo.nd273.updateCaseGovernance(created.id, {
      intakeChoice,
      intakeChannel: intakeChannel as 'WEB' | 'TRUC_TIEP' | 'BUU_CHINH' | 'DIEN_THOAI' | 'CO_QUAN_CHUYEN' | 'KHAC',
      actualReceivedAt: req.body?.actualReceivedAt ? String(req.body.actualReceivedAt) : created.submittedAt || created.createdAt,
      workflowBranch: routeDecision.workflowBranch,
      proposedAction: routeDecision.proposedAction,
      resolvingAuthority: routeDecision.resolvingAuthority,
      signingAuthority: routeDecision.signingAuthority,
      legalBasis: routeDecision.legalBasis,
      deadlineRuleCode: routeDecision.deadlineRuleCode,
      isImmediateAlert: routeDecision.isImmediateAlert,
      needsAuthorityReview: routeDecision.needsAuthorityReview,
      isUrgent: Boolean(req.body?.isUrgent),
      conflictExcludeTeamCode: routeDecision.conflictExcludeTeamCode,
      excludeWardChiefDeputy: routeDecision.excludeWardChiefAndDeputy,
    });

    repo.addAuditLog({
      actorUserId: user.id,
      actorRole: user.roleCode,
      action: submitImmediately ? 'CASE_SUBMITTED' : 'CASE_DRAFT_SAVED',
      targetType: 'cases',
      targetId: created.id,
      ipAddress: getClientIp(req),
      metadata: { caseCode: created.caseCode, status: created.status, workflowBranch: routeDecision.workflowBranch },
    });

    if (submitImmediately) {
      realtime.notifyUser(repo, {
        userId: user.id,
        caseId: created.id,
        caseCode: created.caseCode,
        title: `Đã tiếp nhận gửi hồ sơ ${created.caseCode}`,
        messagePreview: `Hồ sơ "${created.title}" đã được ghi nhận trên hệ thống.`,
      });

      realtime.notifyStaffRoles(repo, ['CAN_BO_TIEP_NHAN', 'LANH_DAO'], created.currentDepartmentId, {
        caseId: created.id,
        caseCode: created.caseCode,
        title: `Hồ sơ mới: ${created.caseCode}`,
        messagePreview: `Có ${created.petitionType.toLowerCase()} mới gửi trực tuyến cần tiếp nhận, kiểm tra.`,
      });
    }

    const payload = { caseRecord: sanitizeCaseForRole(created, user.roleCode) };
    if (idemKey && submitImmediately) {
      repo.saveIdempotentResponse(user.id, idemKey, 'POST:/api/cases', payload);
    }

    res.status(submitImmediately ? 201 : 200).json(payload);
  });

  // Protected Case Detail (strict IDOR & role-based privacy filtering)
  router.get('/cases/:idOrCode', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const check = ensureCaseAccess(repo, user, req.params.idOrCode);
    if (check.errorStatus || !check.caseRecord) {
      res.status(check.errorStatus!).json({ error: check.error });
      return;
    }

    const c = check.caseRecord;
    const isStaff = user.roleCode !== 'CONG_DAN';

    // Citizen can view masked contact summary; officer sees sender contact as snapshot
    const casePayload = isStaff
      ? {
          ...c,
          senderEmailSnapshot: c.isAnonymousProtected ? maskEmail(c.senderEmailSnapshot) : c.senderEmailSnapshot,
          senderPhoneSnapshot: c.isAnonymousProtected ? maskPhone(c.senderPhoneSnapshot) : c.senderPhoneSnapshot,
          senderNameSnapshot: c.isAnonymousProtected ? 'Công dân (Ẩn danh bảo vệ)' : c.senderNameSnapshot,
        }
      : sanitizeCaseForRole(c, user.roleCode);

    res.json({
      caseRecord: casePayload,
      history: repo.listHistoryForCase(c.id, isStaff),
      attachments: repo.listAttachmentsForCase(c.id, user.roleCode),
      messages: repo.listMessagesForCase(c.id),
      responses: repo.listResponsesForCase(c.id, isStaff),
      rating: repo.getRatingForCase(c.id),
      ...(isStaff
        ? {
            assignments: repo.listAssignmentsForCase(c.id),
            internalNotes: repo.listInternalNotesForCase(c.id),
            approvals: repo.listApprovalsForCase(c.id),
          }
        : {}),
    });
  });

  // Encrypted Attachment Upload with Magic-Byte + Malware Scan
  router.post(
    '/cases/:id/attachments',
    requireAuth(repo),
    upload.single('file'),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }

      const c = check.caseRecord;
      if (!req.file) {
        res.status(400).json({ error: 'Vui lòng chọn tệp đính kèm.' });
        return;
      }

      const settings = repo.getSettingsMap();
      const limitMb = Math.min(isContestDemo() ? 3 : 25, Number(settings.max_file_size_mb || 10));
      const maxBytes = limitMb * 1024 * 1024;
      const maxFiles = Number(settings.max_files_per_case || 5);
      const existingAttachments = repo.listAttachmentsForCase(c.id, user.roleCode);

      if (req.file.size > maxBytes) {
        res.status(413).json({
          error: `Dung lượng tệp vượt quá giới hạn cho phép (${limitMb} MB).`,
        });
        return;
      }

      if (existingAttachments.length >= maxFiles * 2) {
        res.status(400).json({ error: 'Số lượng tệp đính kèm đã đạt giới hạn hồ sơ.' });
        return;
      }

      const ownerScope =
        user.roleCode === 'CONG_DAN'
          ? c.status === 'NHAP' || c.status === 'DA_GUI'
            ? 'CITIZEN_SUBMISSION'
            : 'CITIZEN_SUPPLEMENT'
          : 'OFFICER_RESPONSE';

      const inspection = inspectUploadedFileBuffer(req.file.originalname, req.file.mimetype, req.file.buffer);
      const relPath = path.posix.join(c.id, `${Date.now()}-${crypto.randomUUID()}.enc`);

      if (!inspection.allowedFormat || inspection.scanStatus === 'QUARANTINED') {
        const quarantined = repo.createAttachment({
          caseId: c.id,
          uploadedBy: user.id,
          ownerScope,
          originalFilename: sanitizeDownloadFilename(req.file.originalname),
          mimeType: inspection.detectedMime,
          byteSize: req.file.size,
          sha256Hash: crypto.createHash('sha256').update(req.file.buffer).digest('hex'),
          storageRelPath: `quarantined/${relPath}`,
          encryptionIv: 'quarantined',
          encryptionTag: 'quarantined',
          scanStatus: 'QUARANTINED',
          isPublicToCitizen: false,
        });

        repo.addAuditLog({
          actorUserId: user.id,
          actorRole: user.roleCode,
          action: 'ATTACHMENT_QUARANTINED',
          targetType: 'case_attachments',
          targetId: quarantined.id,
          ipAddress: getClientIp(req),
          metadata: { filename: quarantined.originalFilename, reason: inspection.reason },
        });

        res.status(422).json({
          error: inspection.reason,
          attachment: quarantined,
        });
        return;
      }

      const { encrypted, ivHex, tagHex, sha256Hash } = encryptBufferForVault(req.file.buffer, vaultKey);
      const absTarget = resolveSafeVaultPath(vaultDir, relPath);
      fs.mkdirSync(path.dirname(absTarget), { recursive: true });
      fs.writeFileSync(absTarget, encrypted);

      const saved = repo.createAttachment({
        caseId: c.id,
        uploadedBy: user.id,
        ownerScope,
        originalFilename: sanitizeDownloadFilename(req.file.originalname),
        mimeType: inspection.detectedMime,
        byteSize: req.file.size,
        sha256Hash,
        storageRelPath: relPath,
        encryptionIv: ivHex,
        encryptionTag: tagHex,
        scanStatus: 'CLEAN',
        isPublicToCitizen: ownerScope !== 'OFFICER_RESPONSE',
      });

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: 'ATTACHMENT_UPLOADED',
        targetType: 'case_attachments',
        targetId: saved.id,
        ipAddress: getClientIp(req),
        metadata: { caseId: c.id, filename: saved.originalFilename },
      });

      res.status(201).json({ attachment: saved });
    }
  );

  // Encrypted Attachment Download with Permission & Quarantine Gate
  router.get(
    '/cases/:id/attachments/:attachmentId/download',
    requireAuth(repo),
    async (req: AuthenticatedRequest, res) => {
      try {
        const user = req.currentUser!;
        const check = ensureCaseAccess(repo, user, req.params.id);
        if (check.errorStatus || !check.caseRecord) {
          res.status(check.errorStatus!).json({ error: check.error });
          return;
        }

        const att = repo.getAttachmentById(req.params.attachmentId);
        if (!att || att.caseId !== check.caseRecord.id) {
          res.status(404).json({ error: 'Không tìm thấy tệp đính kèm.' });
          return;
        }

        if (att.scanStatus !== 'CLEAN') {
          res.status(403).json({
            error: 'Tệp đang ở trạng thái cách ly (QUARANTINED) và bị chặn tải xuống để đảm bảo an toàn.',
          });
          return;
        }

        if (user.roleCode === 'CONG_DAN' && att.ownerScope === 'OFFICER_RESPONSE' && !att.isPublicToCitizen) {
          res.status(403).json({
            error: 'Tài liệu dự thảo nội bộ chưa được Lãnh đạo phê duyệt phát hành cho công dân.',
          });
          return;
        }

        const absPath = resolveSafeVaultPath(vaultDir, att.storageRelPath);
        const stored = await files?.read('vault/'+att.storageRelPath);
        if (!stored && !fs.existsSync(absPath)) {
          res.status(404).json({ error: 'Tệp lưu trữ vật lý không tồn tại.' });
          return;
        }

        const cipherBuf = stored ?? fs.readFileSync(absPath);
        const plainBuf = decryptBufferFromVault(cipherBuf, att.encryptionIv, att.encryptionTag, vaultKey);

        repo.addAuditLog({
          actorUserId: user.id,
          actorRole: user.roleCode,
          action: 'ATTACHMENT_DOWNLOADED',
          targetType: 'case_attachments',
          targetId: att.id,
          ipAddress: getClientIp(req),
          metadata: { caseId: check.caseRecord.id, filename: att.originalFilename },
        });

        res.setHeader('Content-Type', att.mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename*=UTF-8''${encodeURIComponent(att.originalFilename)}`
        );
        res.send(plainBuf);
      } catch {
        res.status(503).json({ error: 'Chưa thể đọc tài liệu. Vui lòng thử lại.' });
      }
    }
  );

  // 2-Way Citizen <-> Officer Messaging & Supplement Replies
  router.post('/cases/:id/messages', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const check = ensureCaseAccess(repo, user, req.params.id);
    if (check.errorStatus || !check.caseRecord) {
      res.status(check.errorStatus!).json({ error: check.error });
      return;
    }

    const c = check.caseRecord;
    const body = String(req.body?.body || '').trim();
    if (!body) {
      res.status(400).json({ error: 'Nội dung trao đổi không được để trống.' });
      return;
    }

    const messageType =
      user.roleCode === 'CONG_DAN'
        ? c.status === 'CHO_BO_SUNG'
          ? 'SUPPLEMENT_REPLY'
          : 'MESSAGE'
        : req.body?.messageType === 'SUPPLEMENT_REQUEST'
        ? 'SUPPLEMENT_REQUEST'
        : 'MESSAGE';

    const displayLabel =
      user.roleCode === 'CONG_DAN'
        ? c.isAnonymousProtected
          ? 'Công dân gửi đơn (Ẩn danh)'
          : c.senderNameSnapshot
        : `${user.departmentName || 'Thanh tra CAND'} (${user.roleName})`;

    const msg = repo.addMessage({
      caseId: c.id,
      senderUserId: user.id,
      senderRole: user.roleCode,
      senderDisplayLabel: displayLabel,
      messageType,
      body,
    });

    if (user.roleCode === 'CONG_DAN' && c.status === 'CHO_BO_SUNG') {
      repo.transitionCase({
        caseId: c.id,
        toStatus: c.assignedStaffId ? 'DANG_XU_LY' : 'DA_TIEP_NHAN',
        actorUserId: user.id,
        actorRole: user.roleCode,
        departmentName: 'Công dân phản hồi',
        publicSummary: 'Công dân đã gửi bổ sung thông tin/tài liệu theo yêu cầu.',
        internalDetail: body,
      });

      if (c.assignedStaffId) {
        realtime.notifyUser(repo, {
          userId: c.assignedStaffId,
          caseId: c.id,
          caseCode: c.caseCode,
          title: `Công dân đã bổ sung hồ sơ ${c.caseCode}`,
          messagePreview: 'Hồ sơ đã chuyển lại trạng thái xử lý sau khi nhận bổ sung.',
        });
      } else {
        realtime.notifyStaffRoles(repo, ['CAN_BO_TIEP_NHAN', 'LANH_DAO'], c.currentDepartmentId, {
          caseId: c.id,
          caseCode: c.caseCode,
          title: `Bổ sung thông tin ${c.caseCode}`,
          messagePreview: 'Công dân đã gửi thông tin bổ sung.',
        });
      }
    } else if (user.roleCode === 'CONG_DAN') {
      if (c.assignedStaffId) {
        realtime.notifyUser(repo, {
          userId: c.assignedStaffId,
          caseId: c.id,
          caseCode: c.caseCode,
          title: `Tin nhắn mới từ công dân (${c.caseCode})`,
          messagePreview: 'Công dân vừa gửi trao đổi trong hồ sơ.',
        });
      }
    } else {
      realtime.notifyUser(repo, {
        userId: c.citizenUserId,
        caseId: c.id,
        caseCode: c.caseCode,
        title: `Phản hồi trao đổi từ cán bộ (${c.caseCode})`,
        messagePreview:
          messageType === 'SUPPLEMENT_REQUEST'
            ? `Cán bộ đề nghị bổ sung thông tin cho hồ sơ ${c.caseCode}.`
            : `Có tin nhắn nghiệp vụ mới trong hồ sơ ${c.caseCode}.`,
      });
    }

    res.status(201).json({ message: msg });
  });

  // Internal Notes (STRICTLY Staff & Leader only)
  router.post(
    '/cases/:id/internal-notes',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const noteText = String(req.body?.noteText || '').trim();
      if (!noteText) {
        res.status(400).json({ error: 'Nội dung ghi chú nội bộ không được để trống.' });
        return;
      }
      const note = repo.addInternalNote(check.caseRecord.id, user.id, noteText);
      res.status(201).json({ note });
    }
  );

  // Reception Officer: Receive / Classify / Request Supplement / Transfer Authority
  router.post(
    '/cases/:id/receive',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const c = check.caseRecord;
      const action = String(req.body?.action || 'RECEIVE'); // RECEIVE | REQUEST_SUPPLEMENT | TRANSFER
      const note = String(req.body?.note || '').trim();
      const targetCategory = req.body?.categoryId ? repo.getCategoryById(String(req.body.categoryId)) : null;

      let toStatus: CaseLifecycleStatus = 'DA_TIEP_NHAN';
      let publicSummary = `Cán bộ tiếp nhận đã kiểm tra điều kiện và tiếp nhận hồ sơ (${c.caseCode}).`;

      if (action === 'REQUEST_SUPPLEMENT') {
        if (!note) {
          res.status(400).json({ error: 'Vui lòng nêu rõ nội dung cần công dân bổ sung.' });
          return;
        }
        toStatus = 'CHO_BO_SUNG';
        publicSummary = `Đề nghị công dân bổ sung thông tin/tài liệu: ${note}`;
      } else if (action === 'TRANSFER') {
        toStatus = 'CHUYEN_CO_QUAN_THAM_QUYEN';
        publicSummary = `Hồ sơ được chuyển tới cơ quan có thẩm quyền xử lý theo quy định${note ? `: ${note}` : '.'}`;
      }

      if (!canTransitionStatus(c.status, toStatus, user.roleCode)) {
        res.status(409).json({
          error: `Không thể chuyển trạng thái từ "${STATUS_LABELS[c.status]}" sang "${STATUS_LABELS[toStatus]}".`,
        });
        return;
      }

      const now = new Date().toISOString();
      const slaDays = targetCategory?.defaultSlaDays ?? repo.getCategoryById(c.categoryId)?.defaultSlaDays ?? 10;
      const updated = repo.transitionCase({
        caseId: c.id,
        toStatus,
        actorUserId: user.id,
        actorRole: user.roleCode,
        departmentName: user.departmentName || 'Phòng Tiếp công dân',
        publicSummary,
        internalDetail: note || `Xử lý bước tiếp nhận: ${action}`,
        updates: {
          ...(targetCategory
            ? {
                categoryId: targetCategory.id,
                petitionType: targetCategory.petitionType,
                domainName: targetCategory.name,
                currentDepartmentId: targetCategory.defaultDepartmentId ?? c.currentDepartmentId,
              }
            : {}),
          receivedAt: c.receivedAt ?? now,
          dueAt: preserveStatutoryClock(c.dueAt, computeDueDateIso(now, slaDays)) || computeDueDateIso(now, slaDays),
          completedAt: toStatus === 'CHUYEN_CO_QUAN_THAM_QUYEN' ? now : c.completedAt,
        },
      });

      if (action === 'REQUEST_SUPPLEMENT') {
        repo.addMessage({
          caseId: c.id,
          senderUserId: user.id,
          senderRole: user.roleCode,
          senderDisplayLabel: `${user.departmentName || 'Bộ phận Tiếp nhận'}`,
          messageType: 'SUPPLEMENT_REQUEST',
          body: note,
        });
      }

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: `CASE_${action}`,
        targetType: 'cases',
        targetId: c.id,
        ipAddress: getClientIp(req),
        metadata: { toStatus },
      });

      realtime.notifyUser(repo, {
        userId: c.citizenUserId,
        caseId: c.id,
        caseCode: c.caseCode,
        title: `Cập nhật hồ sơ ${c.caseCode}: ${STATUS_LABELS[toStatus]}`,
        messagePreview: publicSummary,
      });

      if (toStatus === 'DA_TIEP_NHAN') {
        realtime.notifyStaffRoles(repo, ['LANH_DAO'], updated.currentDepartmentId, {
          caseId: c.id,
          caseCode: c.caseCode,
          title: `Hồ sơ chờ phân công: ${c.caseCode}`,
          messagePreview: `Cán bộ tiếp nhận đã trình hồ sơ ${c.caseCode} chờ Lãnh đạo phân công xử lý.`,
        });
      }

      res.json({ caseRecord: updated });
    }
  );

  // Leader: Assign / Reassign Handler + Work Team + Co-Team + Directive + Deadline + Conflict Check
  router.post(
    '/cases/:id/assign',
    requireAuth(repo),
    requireRole(['LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const c = check.caseRecord;

      const departmentId = String(req.body?.departmentId || c.currentDepartmentId || 'dept-hanh-chinh');
      const leadTeamCodeRaw = req.body?.leadTeamCode ? String(req.body.leadTeamCode).trim() : '';
      const coDepartmentId = req.body?.coDepartmentId ? String(req.body.coDepartmentId).trim() : null;
      const coTeamCodeRaw = req.body?.coTeamCode ? String(req.body.coTeamCode).trim() : '';
      const primaryStaffId = String(req.body?.primaryStaffId || '');
      const coHandlerStaffId = req.body?.coHandlerStaffId ? String(req.body.coHandlerStaffId).trim() : null;
      const directiveNote = String(req.body?.directiveNote || '').trim();
      const customDueAt = req.body?.dueAt ? String(req.body.dueAt) : null;

      if (leadTeamCodeRaw && !isValidWorkTeamCode(leadTeamCodeRaw)) {
        res.status(400).json({ error: 'Tổ công tác chủ trì không hợp lệ.' });
        return;
      }
      if (coTeamCodeRaw && !isValidWorkTeamCode(coTeamCodeRaw)) {
        res.status(400).json({ error: 'Tổ công tác phối hợp không hợp lệ.' });
        return;
      }

      const dept = repo.listDepartments().find((d) => d.id === departmentId);
      const primaryStaff = repo.findUserById(primaryStaffId);
      if (!dept || !primaryStaff || primaryStaff.roleCode === 'CONG_DAN' || primaryStaff.roleCode === 'QUAN_TRI_VIEN') {
        res.status(400).json({ error: 'Vui lòng chọn đơn vị và cán bộ xử lý chính hợp lệ.' });
        return;
      }
      if (primaryStaff.status !== 'ACTIVE') {
        res.status(400).json({ error: 'Không thể phân công hồ sơ cho tài khoản cán bộ đang tạm khóa.' });
        return;
      }

      const leadTeamCode = leadTeamCodeRaw || primaryStaff.workTeamCode || null;
      if (leadTeamCodeRaw && primaryStaff.workTeamCode && primaryStaff.workTeamCode !== leadTeamCodeRaw) {
        res.status(400).json({
          error: `Cán bộ ${primaryStaff.fullName} hiện không thuộc ${getWorkTeamName(leadTeamCodeRaw) || leadTeamCodeRaw}. Vui lòng chọn cán bộ đúng tổ công tác chủ trì.`,
        });
        return;
      }

      let coHandlerStaff = null;
      if (coHandlerStaffId) {
        if (coHandlerStaffId === primaryStaff.id) {
          res.status(400).json({ error: 'Cán bộ phối hợp phải khác cán bộ xử lý chính.' });
          return;
        }
        coHandlerStaff = repo.findUserById(coHandlerStaffId);
        if (!coHandlerStaff || coHandlerStaff.roleCode === 'CONG_DAN' || coHandlerStaff.roleCode === 'QUAN_TRI_VIEN') {
          res.status(400).json({ error: 'Cán bộ phối hợp không hợp lệ.' });
          return;
        }
        if (coHandlerStaff.status !== 'ACTIVE') {
          res.status(400).json({ error: 'Không thể phân công cán bộ phối hợp đang tạm khóa.' });
          return;
        }
        if (coTeamCodeRaw && coHandlerStaff.workTeamCode && coHandlerStaff.workTeamCode !== coTeamCodeRaw) {
          res.status(400).json({
            error: `Cán bộ phối hợp ${coHandlerStaff.fullName} hiện không thuộc ${getWorkTeamName(coTeamCodeRaw) || coTeamCodeRaw}.`,
          });
          return;
        }
      }

      // Conflict-of-interest safeguard: block assigning to the officer or team directly named in relatedParty
      const conflict = detectAssignmentConflict({
        relatedParty: c.relatedParty,
        title: c.title,
        primaryStaff: { fullName: primaryStaff.fullName, username: primaryStaff.username },
        coHandlerStaff: coHandlerStaff ? { fullName: coHandlerStaff.fullName, username: coHandlerStaff.username } : null,
        leadTeamCode,
      });
      if (conflict.hasConflict) {
        res.status(409).json({ error: conflict.reason });
        return;
      }

      const coTeamCode = coTeamCodeRaw || coHandlerStaff?.workTeamCode || null;
      const leadTeamName = leadTeamCode ? getWorkTeamName(leadTeamCode) : null;
      const coTeamName = coTeamCode ? getWorkTeamName(coTeamCode) : null;

      const category = repo.getCategoryById(c.categoryId);
      // Nguyên tắc bất biến: đổi người xử lý không được đẩy lùi / đặt lại hạn luật định gốc!
      const computedDefault = computeDueDateIso(new Date().toISOString(), category?.defaultSlaDays ?? 10);
      const dueAt = preserveStatutoryClock(c.dueAt, customDueAt || computedDefault) || computedDefault;

      const result = repo.assignCase({
        caseId: c.id,
        departmentId: dept.id,
        departmentName: dept.name,
        leadTeamCode,
        leadTeamName,
        coDepartmentId,
        coTeamCode,
        coTeamName,
        primaryStaffId: primaryStaff.id,
        coHandlerStaffId,
        assignedBy: user.id,
        assignedByRole: user.roleCode,
        directiveNote,
        dueAt,
      });

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: 'CASE_ASSIGNED',
        targetType: 'cases',
        targetId: c.id,
        ipAddress: getClientIp(req),
        metadata: {
          primaryStaffId: primaryStaff.id,
          coHandlerStaffId,
          departmentId: dept.id,
          leadTeamCode,
          coTeamCode,
          dueAt,
        },
      });

      const teamMsgSuffix = leadTeamName ? ` — ${leadTeamName}` : '';
      realtime.notifyUser(repo, {
        userId: primaryStaff.id,
        caseId: c.id,
        caseCode: c.caseCode,
        title: `Phân công xử lý chính: ${c.caseCode}`,
        messagePreview: `Lãnh đạo đã giao hồ sơ ${c.caseCode} (${dept.name}${teamMsgSuffix}).`,
      });
      if (coHandlerStaffId) {
        realtime.notifyUser(repo, {
          userId: coHandlerStaffId,
          caseId: c.id,
          caseCode: c.caseCode,
          title: `Phối hợp xử lý: ${c.caseCode}`,
          messagePreview: `Bạn được phân công phối hợp xử lý hồ sơ ${c.caseCode}${coTeamName ? ` (${coTeamName})` : ''}.`,
        });
      }
      realtime.notifyUser(repo, {
        userId: c.citizenUserId,
        caseId: c.id,
        caseCode: c.caseCode,
        title: `Hồ sơ ${c.caseCode} đang được xử lý`,
        messagePreview: `Hồ sơ đã được giao về ${dept.name} giải quyết theo quy trình.`,
      });

      res.json(result);
    }
  );

  // Leader: Send SLA Reminder
  router.post(
    '/cases/:id/remind',
    requireAuth(repo),
    requireRole(['LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const c = check.caseRecord;
      if (!c.assignedStaffId) {
        res.status(400).json({ error: 'Hồ sơ chưa có cán bộ xử lý được phân công.' });
        return;
      }
      const reminderText = String(req.body?.note || 'Đề nghị khẩn trương báo cáo tiến độ và hoàn thiện dự thảo trả lời đúng thời hạn.').trim();
      repo.addInternalNote(c.id, user.id, `[NHẮC HẠN LÃNH ĐẠO] ${reminderText}`);
      realtime.notifyUser(repo, {
        userId: c.assignedStaffId,
        caseId: c.id,
        caseCode: c.caseCode,
        title: `Nhắc hạn xử lý hồ sơ ${c.caseCode}`,
        messagePreview: reminderText,
      });
      res.json({ ok: true });
    }
  );

  // Officer: Update Verification Progress or Request Citizen Supplement
  router.post(
    '/cases/:id/progress',
    requireAuth(repo),
    requireRole(['CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const c = check.caseRecord;
      const toStatus = (req.body?.toStatus ? String(req.body.toStatus) : 'DANG_XU_LY') as CaseLifecycleStatus;
      const publicSummary = String(req.body?.publicSummary || '').trim();
      const internalDetail = String(req.body?.internalDetail || '').trim();

      if (!publicSummary) {
        res.status(400).json({ error: 'Vui lòng nhập nội dung tóm tắt tiến độ công khai.' });
        return;
      }
      if (!canTransitionStatus(c.status, toStatus, user.roleCode)) {
        res.status(409).json({
          error: `Không thể chuyển trạng thái từ "${STATUS_LABELS[c.status]}" sang "${STATUS_LABELS[toStatus]}".`,
        });
        return;
      }

      const updated = repo.transitionCase({
        caseId: c.id,
        toStatus,
        actorUserId: user.id,
        actorRole: user.roleCode,
        departmentName: user.departmentName || c.currentDepartmentName || 'Thanh tra CAND',
        publicSummary,
        internalDetail,
      });

      if (toStatus === 'CHO_BO_SUNG') {
        repo.addMessage({
          caseId: c.id,
          senderUserId: user.id,
          senderRole: user.roleCode,
          senderDisplayLabel: `${user.departmentName || 'Thanh tra CAND'}`,
          messageType: 'SUPPLEMENT_REQUEST',
          body: publicSummary,
        });
      }

      realtime.notifyUser(repo, {
        userId: c.citizenUserId,
        caseId: c.id,
        caseCode: c.caseCode,
        title: `Cập nhật tiến độ ${c.caseCode}`,
        messagePreview: publicSummary,
      });

      res.json({ caseRecord: updated });
    }
  );

  // Officer: Draft Response & Submit to Leader for Approval
  router.post(
    '/cases/:id/responses',
    requireAuth(repo),
    requireRole(['CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const c = check.caseRecord;
      const responseTitle = String(req.body?.responseTitle || '').trim();
      const responseBody = String(req.body?.responseBody || '').trim();
      const legalBasisText = String(req.body?.legalBasisText || '').trim();
      const attachmentId = req.body?.attachmentId ? String(req.body.attachmentId) : null;
      const submitForApproval = Boolean(req.body?.submitForApproval);

      if (!responseTitle || responseBody.length < 15) {
        res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung văn bản trả lời (tối thiểu 15 ký tự).' });
        return;
      }

      const draft = repo.saveDraftResponse({
        caseId: c.id,
        draftedBy: user.id,
        legalBasisText,
        responseTitle,
        responseBody,
        attachmentId,
      });

      let approval = null;
      if (submitForApproval) {
        approval = repo.submitResponseForApproval({
          caseId: c.id,
          responseId: draft.id,
          submittedBy: user.id,
          submittedByRole: user.roleCode,
          departmentName: user.departmentName || c.currentDepartmentName || 'Thanh tra CAND',
        });

        realtime.notifyStaffRoles(repo, ['LANH_DAO'], c.currentDepartmentId, {
          caseId: c.id,
          caseCode: c.caseCode,
          title: `Chờ phê duyệt kết quả: ${c.caseCode}`,
          messagePreview: `Cán bộ đã trình dự thảo văn bản trả lời cho hồ sơ ${c.caseCode}.`,
        });
      }

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: submitForApproval ? 'RESPONSE_SUBMITTED_FOR_APPROVAL' : 'RESPONSE_DRAFTED',
        targetType: 'case_responses',
        targetId: draft.id,
        ipAddress: getClientIp(req),
        metadata: { caseId: c.id, versionNo: draft.versionNo },
      });

      res.status(201).json({ response: draft, approval, caseRecord: repo.getCaseById(c.id) });
    }
  );

  // Leader: Review Draft & Approve / Request Revision / Publish to Citizen ("TRẢ KẾT QUẢ CHO CÔNG DÂN")
  router.post(
    '/cases/:id/approvals/:approvalId/review',
    requireAuth(repo),
    requireRole(['LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const c = check.caseRecord;
      const decision = String(req.body?.decision || '');
      const decisionNote = String(req.body?.decisionNote || '').trim();
      const publishToCitizen = Boolean(req.body?.publishToCitizen);
      const signatureMode =
        req.body?.signatureMode === 'DIGITAL_SIGNATURE' ? 'DIGITAL_SIGNATURE' : 'WEB_APPROVAL';

      if (decision !== 'APPROVED' && decision !== 'REVISION_REQUESTED' && decision !== 'REJECTED') {
        res.status(400).json({ error: 'Quyết định phê duyệt không hợp lệ.' });
        return;
      }

      const result = repo.reviewApprovalAndOptionallyPublish({
        approvalId: req.params.approvalId,
        reviewerId: user.id,
        reviewerRole: user.roleCode,
        departmentName: user.departmentName || 'Lãnh đạo phụ trách',
        decision,
        decisionNote: decisionNote || (decision === 'APPROVED' ? 'Phê duyệt nội dung văn bản trả lời.' : 'Đề nghị rà soát, bổ sung căn cứ pháp lý.'),
        publishToCitizen,
        signatureMode,
      });

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: publishToCitizen && decision === 'APPROVED' ? 'CASE_RESULT_PUBLISHED' : `APPROVAL_${decision}`,
        targetType: 'approvals',
        targetId: req.params.approvalId,
        ipAddress: getClientIp(req),
        metadata: { caseId: c.id, signatureMode, publishToCitizen },
      });

      if (decision === 'APPROVED' && publishToCitizen) {
        realtime.notifyUser(repo, {
          userId: c.citizenUserId,
          caseId: c.id,
          caseCode: c.caseCode,
          title: `Đã có kết quả giải quyết hồ sơ ${c.caseCode}`,
          messagePreview: 'Văn bản trả lời chính thức đã được Lãnh đạo phê duyệt và phát hành trên cổng.',
        });
        realtime.broadcastCaseUpdated(c.id, c.caseCode, result.caseRecord.status, [c.citizenUserId, ...(c.assignedStaffId ? [c.assignedStaffId] : [])]);
      } else if (c.assignedStaffId) {
        realtime.notifyUser(repo, {
          userId: c.assignedStaffId,
          caseId: c.id,
          caseCode: c.caseCode,
          title:
            decision === 'APPROVED'
              ? `Lãnh đạo đã duyệt dự thảo ${c.caseCode}`
              : `Yêu cầu chỉnh sửa dự thảo ${c.caseCode}`,
          messagePreview: decisionNote || 'Vui lòng kiểm tra phản hồi của Lãnh đạo trong hồ sơ.',
        });
      }

      res.json(result);
    }
  );

  // Citizen: Mark Result Viewed (tracking citizen_viewed_at)
  router.post(
    '/cases/:id/mark-viewed',
    requireAuth(repo),
    requireRole(['CONG_DAN']),
    (req: AuthenticatedRequest, res) => {
      const updated = repo.markCitizenViewedResult(req.params.id, req.currentUser!.id);
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ thuộc quyền sở hữu của bạn.' });
        return;
      }
      res.json({ caseRecord: sanitizeCaseForRole(updated, 'CONG_DAN') });
    }
  );

  // Citizen: Submit 1-5 Star Satisfaction Rating
  router.post(
    '/cases/:id/rate',
    requireAuth(repo),
    requireRole(['CONG_DAN']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const check = ensureCaseAccess(repo, user, req.params.id);
      if (check.errorStatus || !check.caseRecord) {
        res.status(check.errorStatus!).json({ error: check.error });
        return;
      }
      const c = check.caseRecord;
      if (c.status !== 'DA_CO_KET_QUA' && c.status !== 'HOAN_THANH') {
        res.status(409).json({ error: 'Chỉ có thể đánh giá hài lòng sau khi hồ sơ đã có kết quả giải quyết.' });
        return;
      }

      const rating = Number(req.body?.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Điểm đánh giá phải từ 1 đến 5 sao.' });
        return;
      }

      const comment = String(req.body?.comment || '').trim();
      const saved = repo.saveSatisfactionRating(c.id, user.id, rating, comment);

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: 'CASE_RATED',
        targetType: 'satisfaction_ratings',
        targetId: saved.id,
        ipAddress: getClientIp(req),
        metadata: { caseId: c.id, rating },
      });

      res.json({
        rating: saved,
        caseRecord: sanitizeCaseForRole(repo.getCaseById(c.id)!, 'CONG_DAN'),
      });
    }
  );

  return router;
}
