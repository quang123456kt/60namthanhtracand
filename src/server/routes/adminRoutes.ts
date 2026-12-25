import { Router } from 'express';
import multer from 'multer';
import type { SqliteRepository } from '../db/sqliteRepository.ts';
import {
  getAppEnvMode,
  getClientIp,
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from '../httpContext.ts';
import { hashPassword } from '../security.ts';
import type { AccountStatus, RoleCode } from '../types.ts';
import {
  isCommandPosition,
  isValidWorkTeamCode,
} from '../organization.ts';

export function createAdminRouter(repo: SqliteRepository, _vaultKey: Buffer): Router {
  const router = Router();
  const restoreUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  });

  // Live SQL-Computed Analytics & Export (for Staff / Leader)
  router.get(
    '/analytics/overview',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const deptFilter =
        user.roleCode === 'CAN_BO_TIEP_NHAN' && user.departmentId
          ? String(req.query.departmentId || user.departmentId)
          : req.query.departmentId
          ? String(req.query.departmentId)
          : undefined;

      const analytics = repo.computeLiveOverviewAnalytics({
        departmentId: deptFilter,
        petitionType: req.query.petitionType ? String(req.query.petitionType) : undefined,
        fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
        toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      });

      res.json(analytics);
    }
  );

  // Live SQL-Computed Team Statistics for the 05 Commune Work Teams
  router.get(
    '/analytics/teams',
    requireAuth(repo),
    requireRole(['LANH_DAO', 'CAN_BO_TIEP_NHAN']),
    (req, res) => {
      const stats = repo.computeTeamStatsAnalytics({
        period: req.query.period ? String(req.query.period) : 'all',
        fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
        toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      });
      res.json(stats);
    }
  );

  // Logged Report Export (Excel CSV UTF-8 BOM / Word DOC / JSON)
  router.get(
    '/analytics/export',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const format = String(req.query.format || 'csv').toLowerCase();
      const analytics = repo.computeLiveOverviewAnalytics({
        departmentId: req.query.departmentId ? String(req.query.departmentId) : undefined,
        petitionType: req.query.petitionType ? String(req.query.petitionType) : undefined,
        fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
        toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      });

      repo.addAuditLog({
        actorUserId: user.id,
        actorRole: user.roleCode,
        action: 'REPORT_EXPORTED',
        targetType: 'analytics',
        targetId: format,
        ipAddress: getClientIp(req),
        metadata: { totalRows: analytics.filteredCases.length, format },
      });

      if (format === 'xls' || format === 'excel') {
        const rowsHtml = analytics.filteredCases
          .map(
            (c, idx) => `<tr>
              <td>${idx + 1}</td>
              <td>${c.caseCode}</td>
              <td>${c.petitionType}</td>
              <td>${c.title.replace(/</g, '&lt;')}</td>
              <td>${(c.currentDepartmentName || '').replace(/</g, '&lt;')}</td>
              <td>${(c.assignedStaffName || 'Chưa phân công').replace(/</g, '&lt;')}</td>
              <td>${c.status}</td>
              <td>${c.dueAt ? c.dueAt.slice(0, 10) : ''}</td>
            </tr>`
          )
          .join('');
        const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body>
          <table border="1">
            <tr><th colspan="8">BÁO CÁO THỐNG KÊ HỒ SƠ HỆ THỐNG THANH TRA SỐ (${getAppEnvMode()})</th></tr>
            <tr><th>STT</th><th>Mã hồ sơ</th><th>Loại đơn</th><th>Trích yếu</th><th>Đơn vị</th><th>Cán bộ xử lý</th><th>Trạng thái</th><th>Hạn xử lý</th></tr>
            ${rowsHtml}
          </table></body></html>`;
        res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="Bao_cao_Thanh_tra_so.xls"');
        res.send('\ufeff' + html);
        return;
      }

      if (format === 'doc' || format === 'word') {
        const itemsHtml = analytics.filteredCases
          .map(
            (c, idx) =>
              `<p><strong>${idx + 1}. ${c.caseCode} (${c.petitionType} - ${c.status})</strong><br/>Tiêu đề: ${c.title.replace(
                /</g,
                '&lt;'
              )}<br/>Đơn vị: ${(c.currentDepartmentName || 'Chưa phân đơn vị').replace(/</g, '&lt;')}</p>`
          )
          .join('');
        const html = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif">
          <h2>BÁO CÁO TỔNG HỢP THANH TRA SỐ (${getAppEnvMode()})</h2>
          <p>Tổng tiếp nhận: ${analytics.kpis.totalReceived} | Đang xử lý: ${analytics.kpis.inProgress} | Hoàn thành: ${analytics.kpis.completed} | Hài lòng: ${analytics.kpis.satisfactionRate}%</p>
          ${itemsHtml}
        </body></html>`;
        res.setHeader('Content-Type', 'application/msword; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="Bao_cao_Thanh_tra_so.doc"');
        res.send('\ufeff' + html);
        return;
      }

      // Default CSV UTF-8 BOM
      const header = ['STT', 'Ma ho so', 'Loai don', 'Tieu de', 'Don vi', 'Trang thai', 'Han xu ly'];
      const lines = [
        header.join(','),
        ...analytics.filteredCases.map((c, idx) =>
          [
            idx + 1,
            c.caseCode,
            c.petitionType,
            `"${c.title.replace(/"/g, '""')}"`,
            `"${(c.currentDepartmentName || '').replace(/"/g, '""')}"`,
            c.status,
            c.dueAt ? c.dueAt.slice(0, 10) : '',
          ].join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Bao_cao_Thanh_tra_so.csv"');
      res.send('\ufeff' + lines.join('\r\n'));
    }
  );

  // List Assignable Staff for Leader Assignment Modal (supports filtering by workTeamCode / departmentId)
  router.get(
    '/staff/assignable',
    requireAuth(repo),
    requireRole(['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO']),
    (req, res) => {
      const workTeamCode = req.query.workTeamCode ? String(req.query.workTeamCode) : undefined;
      const departmentId = req.query.departmentId ? String(req.query.departmentId) : undefined;
      res.json({
        staff: repo.listAssignableStaff({ workTeamCode, departmentId }),
        departments: repo.listDepartments(),
      });
    }
  );

  // ---------------- ORG STRUCTURE & STAFF OVERVIEW (ADMIN & LEADER) ----------------
  router.get(
    '/admin/org/overview',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req, res) => {
      const provinceName = req.query.provinceName ? String(req.query.provinceName) : undefined;
      const communeUnitName = req.query.communeUnitName ? String(req.query.communeUnitName) : undefined;
      res.json(repo.getOrgOverview({ provinceName, communeUnitName }));
    }
  );

  router.get(
    '/admin/users/:id/history',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req, res) => {
      const target = repo.findUserById(req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản cán bộ.' });
        return;
      }
      res.json({
        user: repo.toPublicUser(target),
        ...repo.listStaffHistory(target.id),
      });
    }
  );

  // ---------------- ADMIN & LEADER STAFF LIST ----------------
  router.get(
    '/admin/users',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req, res) => {
      const role = req.query.role ? (String(req.query.role) as RoleCode) : undefined;
      res.json({
        users: repo.listUsers(role),
        departments: repo.listDepartments(),
      });
    }
  );

  router.post(
    '/admin/users',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const username = String(req.body?.username || '').trim();
      const fullName = String(req.body?.fullName || '').trim();
      const email = req.body?.email ? String(req.body.email).trim() : null;
      const password = String(req.body?.password || '');
      const roleCode = String(req.body?.roleCode || '') as RoleCode;
      const departmentId = req.body?.departmentId ? String(req.body.departmentId) : 'dept-tiep-cong-dan';
      const badgeNumber = String(req.body?.badgeNumber || `CB-${Date.now().toString().slice(-4)}`);
      const rankTitle = String(req.body?.rankTitle || 'Đại úy').trim();
      const positionTitle = String(req.body?.positionTitle || 'Cán bộ').trim();
      const provinceName = req.body?.provinceName ? String(req.body.provinceName).trim() : null;
      const communeUnitName = req.body?.communeUnitName ? String(req.body.communeUnitName).trim() : null;
      const workTeamCodeRaw = req.body?.workTeamCode ? String(req.body.workTeamCode).trim() : '';
      const workPhone = req.body?.workPhone ? String(req.body.workPhone).trim() : null;
      const workEmail = req.body?.workEmail ? String(req.body.workEmail).trim() : null;

      const validRoles: RoleCode[] = ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO', 'QUAN_TRI_VIEN'];
      if (!validRoles.includes(roleCode)) {
        res.status(400).json({ error: 'Vai trò cấp phát phải thuộc nhóm Cán bộ / Lãnh đạo / Quản trị viên.' });
        return;
      }
      if (workTeamCodeRaw && !isValidWorkTeamCode(workTeamCodeRaw)) {
        res.status(400).json({ error: 'Tổ công tác không hợp lệ.' });
        return;
      }
      if (workTeamCodeRaw === 'BAN_CHI_HUY' && !isCommandPosition(positionTitle)) {
        res.status(400).json({
          error: 'Chỉ Trưởng Công an cấp xã hoặc Phó Trưởng Công an cấp xã được xếp vào Ban Chỉ huy Công an cấp xã.',
        });
        return;
      }
      if (username.length < 4 || !fullName || password.length < 8) {
        res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập (>=4 ký tự), họ tên và mật khẩu (>=8 ký tự).' });
        return;
      }
      if (repo.findUserByIdentifier(username)) {
        res.status(409).json({ error: 'Tên đăng nhập đã tồn tại.' });
        return;
      }
      const emailToSave = email || workEmail || null;
      if (emailToSave && repo.findUserByIdentifier(emailToSave)) {
        res.status(409).json({ error: 'Email đã được sử dụng cho tài khoản khác.' });
        return;
      }

      const created = repo.createUser({
        username,
        email: emailToSave,
        phone: workPhone,
        fullName,
        passwordHash: hashPassword(password),
        roleCode,
        departmentId,
        mfaEnabled: false,
        mfaSecretEnc: null,
        mustChangePassword: Boolean(req.body?.mustChangePassword),
        staffProfile: {
          badgeNumber,
          rankTitle,
          positionTitle,
          departmentId,
          provinceName,
          communeUnitName,
          workTeamCode: workTeamCodeRaw || null,
          workPhone,
          workEmail,
        },
      });

      repo.addAuditLog({
        actorUserId: actor.id,
        actorRole: actor.roleCode,
        action: 'ADMIN_CREATE_STAFF',
        targetType: 'users',
        targetId: created.id,
        ipAddress: getClientIp(req),
        metadata: {
          roleCode,
          departmentId,
          provinceName,
          communeUnitName,
          workTeamCode: workTeamCodeRaw || null,
          positionTitle,
        },
      });

      res.status(201).json({
        user: created,
      });
    }
  );

  // Admin helper in STAGING: create the 3 operational test roles using an admin-supplied password (NO hardcoded defaults)
  router.post(
    '/admin/provision-staging-team',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      if (getAppEnvMode() !== 'STAGING') {
        res.status(403).json({ error: 'Chỉ khả dụng ở môi trường thử nghiệm STAGING.' });
        return;
      }
      const sharedPassword = String(req.body?.teamPassword || '');
      if (sharedPassword.length < 8 || !/[A-Z]/.test(sharedPassword) || !/\d/.test(sharedPassword)) {
        res.status(400).json({ error: 'Vui lòng nhập mật khẩu tự đặt cho tổ thử nghiệm (>=8 ký tự, có chữ hoa & số).' });
        return;
      }

      const templates: Array<{
        username: string;
        fullName: string;
        roleCode: RoleCode;
        departmentId: string;
        badgeNumber: string;
        positionTitle: string;
      }> = [
        {
          username: 'cb_tiepnhan',
          fullName: 'Cán bộ Tiếp nhận Đơn thư 01',
          roleCode: 'CAN_BO_TIEP_NHAN',
          departmentId: 'dept-tiep-cong-dan',
          badgeNumber: 'TN-2027-01',
          positionTitle: 'Cán bộ Tiếp công dân',
        },
        {
          username: 'cb_xuly',
          fullName: 'Thanh tra viên Xử lý 01',
          roleCode: 'CAN_BO_XU_LY',
          departmentId: 'dept-hanh-chinh',
          badgeNumber: 'XL-2027-01',
          positionTitle: 'Cán bộ Thanh tra xử lý',
        },
        {
          username: 'lanhdao_tt',
          fullName: 'Phó Chánh Thanh tra Phụ trách',
          roleCode: 'LANH_DAO',
          departmentId: 'dept-tt-bca',
          badgeNumber: 'LD-2027-01',
          positionTitle: 'Lãnh đạo phụ trách duyệt kết quả',
        },
      ];

      const provisioned = templates
        .filter((t) => !repo.findUserByIdentifier(t.username))
        .map((t) => {
          const u = repo.createUser({
            username: t.username,
            fullName: t.fullName,
            passwordHash: hashPassword(sharedPassword),
            roleCode: t.roleCode,
            departmentId: t.departmentId,
            mfaEnabled: false,
            mfaSecretEnc: null,
            staffProfile: {
              badgeNumber: t.badgeNumber,
              rankTitle: 'Cán bộ Thanh tra CAND',
              positionTitle: t.positionTitle,
              departmentId: t.departmentId,
            },
          });
          return {
            user: u,
          };
        });

      res.status(201).json({ provisioned });
    }
  );

  router.patch(
    '/admin/users/:id',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const existing = repo.findUserById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
        return;
      }

      const workTeamCodeInput =
        req.body?.workTeamCode !== undefined
          ? req.body.workTeamCode
            ? String(req.body.workTeamCode).trim()
            : null
          : undefined;

      if (workTeamCodeInput && !isValidWorkTeamCode(workTeamCodeInput)) {
        res.status(400).json({ error: 'Tổ công tác không hợp lệ.' });
        return;
      }

      const nextPosition =
        req.body?.positionTitle !== undefined ? String(req.body.positionTitle).trim() : existing.positionTitle;
      const effectiveTeam = workTeamCodeInput !== undefined ? workTeamCodeInput : existing.workTeamCode;
      if (effectiveTeam === 'BAN_CHI_HUY' && !isCommandPosition(nextPosition)) {
        res.status(400).json({
          error: 'Chỉ Trưởng Công an cấp xã hoặc Phó Trưởng Công an cấp xã được xếp vào Ban Chỉ huy Công an cấp xã.',
        });
        return;
      }

      const transferReason = req.body?.transferReason ? String(req.body.transferReason).trim() : undefined;
      const updated = repo.updateUserAdmin(req.params.id, {
        roleCode: req.body?.roleCode as RoleCode | undefined,
        departmentId: req.body?.departmentId,
        status: req.body?.status as AccountStatus | undefined,
        fullName: req.body?.fullName !== undefined ? String(req.body.fullName).trim() : undefined,
        email: req.body?.email !== undefined ? (req.body.email ? String(req.body.email).trim() : null) : undefined,
        phone: req.body?.phone !== undefined ? (req.body.phone ? String(req.body.phone).trim() : null) : undefined,
        unlockAccount: req.body?.unlockAccount === true,
        rankTitle: req.body?.rankTitle !== undefined ? String(req.body.rankTitle).trim() : undefined,
        positionTitle: req.body?.positionTitle !== undefined ? String(req.body.positionTitle).trim() : undefined,
        badgeNumber: req.body?.badgeNumber !== undefined ? String(req.body.badgeNumber).trim() : undefined,
        provinceName:
          req.body?.provinceName !== undefined
            ? req.body.provinceName
              ? String(req.body.provinceName).trim()
              : null
            : undefined,
        communeUnitName:
          req.body?.communeUnitName !== undefined
            ? req.body.communeUnitName
              ? String(req.body.communeUnitName).trim()
              : null
            : undefined,
        workTeamCode: workTeamCodeInput,
        workPhone:
          req.body?.workPhone !== undefined
            ? req.body.workPhone
              ? String(req.body.workPhone).trim()
              : null
            : undefined,
        workEmail:
          req.body?.workEmail !== undefined
            ? req.body.workEmail
              ? String(req.body.workEmail).trim()
              : null
            : undefined,
        transferReason,
        actorUserId: actor.id,
      });
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
        return;
      }

      const orgTransferred =
        existing.workTeamCode !== updated.workTeamCode || existing.departmentId !== updated.departmentId;

      repo.addAuditLog({
        actorUserId: actor.id,
        actorRole: actor.roleCode,
        action: orgTransferred ? 'ADMIN_TRANSFER_STAFF' : 'ADMIN_UPDATE_USER',
        targetType: 'users',
        targetId: updated.id,
        ipAddress: getClientIp(req),
        metadata: {
          status: updated.status,
          roleCode: updated.roleCode,
          fromTeamCode: existing.workTeamCode,
          toTeamCode: updated.workTeamCode,
          fromDepartmentId: existing.departmentId,
          toDepartmentId: updated.departmentId,
          ...(transferReason ? { transferReason } : {}),
        },
      });
      res.json({ user: updated });
    }
  );

  router.post(
    '/admin/users/:id/reset-credentials',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const target = repo.findUserById(req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản cần đặt lại.' });
        return;
      }

      const newPassword = req.body?.newPassword !== undefined ? String(req.body.newPassword) : '';
      const mustChangePassword = Boolean(req.body?.mustChangePassword);

      if (!newPassword) {
        res.status(400).json({ error: 'Vui lòng nhập mật khẩu mới cho tài khoản.' });
        return;
      }

      const strong =
        newPassword.length >= 8 &&
        /[a-z]/.test(newPassword) &&
        /[A-Z]/.test(newPassword) &&
        /\d/.test(newPassword);
      if (!strong) {
        res.status(400).json({
          error: 'Mật khẩu mới tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.',
        });
        return;
      }

      const updated = repo.resetUserCredentials(target.id, {
        passwordHash: hashPassword(newPassword),
        mfaEnabled: false,
        mfaSecretEnc: null,
        mustChangePassword,
      });

      if (!updated) {
        res.status(404).json({ error: 'Không thể cập nhật tài khoản.' });
        return;
      }

      repo.addAuditLog({
        actorUserId: actor.id,
        actorRole: actor.roleCode,
        action: 'ADMIN_RESET_USER_CREDENTIALS',
        targetType: 'users',
        targetId: updated.id,
        ipAddress: getClientIp(req),
        metadata: {
          passwordReset: true,
          targetRole: updated.roleCode,
        },
      });

      res.json({
        user: updated,
      });
    }
  );

  router.get('/admin/departments', requireAuth(repo), requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']), (_req, res) => {
    res.json({ departments: repo.listDepartments() });
  });

  router.post(
    '/admin/departments',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      const code = String(req.body?.code || '').trim().toUpperCase();
      const name = String(req.body?.name || '').trim();
      const level = String(req.body?.level || 'Đơn vị trực thuộc').trim();
      const parentId = req.body?.parentId ? String(req.body.parentId).trim() : null;

      if (!code || !/^[A-Z0-9_-]{2,20}$/.test(code)) {
        res.status(400).json({ error: 'Mã đơn vị từ 2–20 ký tự (chữ in hoa, số, -, _).' });
        return;
      }
      if (name.length < 3) {
        res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đơn vị (>= 3 ký tự).' });
        return;
      }
      if (repo.getDepartmentByCode(code)) {
        res.status(409).json({ error: `Mã đơn vị "${code}" đã tồn tại.` });
        return;
      }
      if (parentId && !repo.getDepartmentById(parentId)) {
        res.status(400).json({ error: 'Đơn vị cấp trên không tồn tại.' });
        return;
      }

      const department = repo.createDepartment({
        code,
        name,
        level,
        parentId,
        isActive: true,
      });

      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'ADMIN_CREATE_DEPARTMENT',
        targetType: 'departments',
        targetId: department.id,
        ipAddress: getClientIp(req),
        metadata: { code: department.code, name: department.name, level: department.level },
      });

      res.status(201).json({ department });
    }
  );

  router.patch(
    '/admin/departments/:id',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      const existing = repo.getDepartmentById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy đơn vị.' });
        return;
      }
      if (req.body?.name !== undefined && String(req.body.name).trim().length < 3) {
        res.status(400).json({ error: 'Tên đơn vị tối thiểu 3 ký tự.' });
        return;
      }
      if (req.body?.parentId && !repo.getDepartmentById(String(req.body.parentId))) {
        res.status(400).json({ error: 'Đơn vị cấp trên không tồn tại.' });
        return;
      }
      const updated = repo.updateDepartment(req.params.id, {
        name: req.body?.name !== undefined ? String(req.body.name) : undefined,
        level: req.body?.level !== undefined ? String(req.body.level) : undefined,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : undefined,
        parentId: req.body?.parentId !== undefined ? (req.body.parentId ? String(req.body.parentId) : null) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Không thể cập nhật đơn vị.' });
        return;
      }
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'ADMIN_UPDATE_DEPARTMENT',
        targetType: 'departments',
        targetId: updated.id,
        ipAddress: getClientIp(req),
        metadata: { code: updated.code, name: updated.name, isActive: updated.isActive },
      });
      res.json({ department: updated });
    }
  );

  router.get('/admin/categories', requireAuth(repo), requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']), (_req, res) => {
    res.json({ categories: repo.listCategories(true) });
  });

  router.patch(
    '/admin/categories/:id',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      const updated = repo.updateCategory(req.params.id, {
        defaultSlaDays: req.body?.defaultSlaDays !== undefined ? Number(req.body.defaultSlaDays) : undefined,
        onlineEnabled: req.body?.onlineEnabled !== undefined ? Boolean(req.body.onlineEnabled) : undefined,
        legalBasis: req.body?.legalBasis !== undefined ? String(req.body.legalBasis) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy danh mục thủ tục.' });
        return;
      }
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'ADMIN_UPDATE_CATEGORY',
        targetType: 'case_categories',
        targetId: updated.id,
        ipAddress: getClientIp(req),
        metadata: { onlineEnabled: updated.onlineEnabled, defaultSlaDays: updated.defaultSlaDays },
      });
      res.json({ category: updated });
    }
  );

  router.get('/admin/settings', requireAuth(repo), requireRole(['QUAN_TRI_VIEN']), (_req, res) => {
    res.json({
      appEnv: getAppEnvMode(),
      appEnvLocked: true,
      settings: repo.listSettings(),
    });
  });

  router.patch(
    '/admin/settings/:key',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    (req: AuthenticatedRequest, res) => {
      const key = req.params.key;
      if (key === 'APP_ENV') {
        res.status(403).json({ error: 'Chế độ môi trường STAGING/PRODUCTION chỉ cấu hình tại biến môi trường máy chủ.' });
        return;
      }
      const value = String(req.body?.value ?? '');
      repo.updateSetting(key, value, req.currentUser!.id);
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'ADMIN_UPDATE_SETTING',
        targetType: 'system_settings',
        targetId: key,
        ipAddress: getClientIp(req),
        metadata: { value },
      });
      res.json({ settings: repo.listSettings() });
    }
  );

  router.get('/admin/audit-logs', requireAuth(repo), requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']), (req, res) => {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 80)));
    const action = req.query.action ? String(req.query.action) : undefined;
    res.json({ logs: repo.listAuditLogs(limit, action) });
  });

  // Atomic Database Backup & Verified Restore
  router.post(
    '/admin/backup',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const result = await repo.createBackupBuffer();
        repo.addAuditLog({
          actorUserId: req.currentUser!.id,
          actorRole: req.currentUser!.roleCode,
          action: 'DB_BACKUP_CREATED',
          targetType: 'database',
          targetId: result.filename,
          ipAddress: getClientIp(req),
          metadata: { sha256: result.sha256, bytes: result.buffer.length },
        });
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Backup-Sha256', result.sha256);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        res.send(result.buffer);
      } catch (err) {
        res.status(500).json({ error: (err as Error).message });
      }
    }
  );

  router.post(
    '/admin/restore',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN']),
    restoreUpload.single('backup'),
    (req: AuthenticatedRequest, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Vui lòng chọn tệp sao lưu (.sqlite).' });
        return;
      }
      try {
        const summary = repo.restoreFromBackupBuffer(req.file.buffer);
        repo.addAuditLog({
          actorUserId: req.currentUser!.id,
          actorRole: req.currentUser!.roleCode,
          action: 'DB_RESTORED',
          targetType: 'database',
          targetId: req.file.originalname,
          ipAddress: getClientIp(req),
          metadata: summary,
        });
        res.json({ ok: true, summary });
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
      }
    }
  );

  return router;
}
