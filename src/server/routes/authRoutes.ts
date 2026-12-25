import crypto from 'node:crypto';
import { Router } from 'express';
import type { SqliteRepository } from '../db/sqliteRepository.ts';
import type { RealtimeHub } from '../realtime.ts';
import { OWNER_USERNAME } from '../initialAdmin.ts';
import {
  clearSessionCookie,
  extractSessionToken,
  getAppEnvMode,
  getClientIp,
  requireAuth,
  setSessionCookie,
  type AuthenticatedRequest,
} from '../httpContext.ts';
import {
  generateNumericOtp,
  generateSessionToken,
  hashPassword,
  verifyPassword,
} from '../security.ts';

function isPasswordStrong(pw: string): boolean {
  return pw.length >= 8 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw);
}

export function createAuthRouter(
  repo: SqliteRepository,
  realtime: RealtimeHub,
  _vaultKey: Buffer
): Router {
  const router = Router();

  router.get('/system/status', (_req, res) => {
    const appEnv = getAppEnvMode();
    const settings = repo.getSettingsMap();
    res.json({
      appEnv,
      contestPreview: Boolean(process.env.TT_DEMO_KEY && process.env.VERCEL_ENV === 'preview'),
      hasAdmin: repo.hasAnyAdmin(),
      requiresBootstrapPasscode: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE),
      stagingOtpEnabled: appEnv === 'STAGING' && settings.staging_otp_enabled === 'true',
      settings: {
        maxFileSizeMb: process.env.TT_DEMO_KEY ? 3 : Number(settings.max_file_size_mb || 10),
        maxFilesPerCase: Number(settings.max_files_per_case || 5),
        allowedExtensions: (settings.allowed_extensions || 'pdf,jpg,png,docx').split(','),
        unitDisplayName: settings.unit_display_name || 'Thanh tra Công an nhân dân',
      },
      categories: repo.listCategories(true),
      departments: repo.listDepartments(),
    });
  });

  router.get('/auth/bootstrap-status', (_req, res) => {
    res.json({
      initialized: repo.hasAnyAdmin(),
      webSetupEnabled: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE) && !process.env.INITIAL_ADMIN_PASSWORD,
      appEnv: getAppEnvMode(),
      requiresBootstrapPasscode: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE),
    });
  });

  router.post('/auth/bootstrap-admin', (req, res) => {
    if (repo.hasAnyAdmin()) {
      res.status(409).json({
        error: 'Hệ thống đã có tài khoản Quản trị viên khởi tạo. Tính năng thiết lập ban đầu đã tự động khóa.',
      });
      return;
    }

    const expectedPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE;
    // A fresh public deployment must not allow a visitor to claim the first account.
    if (!expectedPasscode || process.env.INITIAL_ADMIN_PASSWORD) {
      res.status(403).json({ error: 'Thiết lập quản trị viên trên web đang tắt. Vui lòng liên hệ người vận hành máy chủ.' });
      return;
    }
    if (req.body?.bootstrapPasscode !== expectedPasscode) {
      res.status(403).json({ error: 'Mã kích hoạt khởi tạo hệ thống không chính xác.' });
      return;
    }

    const username = String(req.body?.username || '').trim();
    const fullName = String(req.body?.fullName || '').trim();
    const email = req.body?.email ? String(req.body.email).trim() : null;
    const password = String(req.body?.password || '');

    if (username.length < 4 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
      res.status(400).json({ error: 'Tên đăng nhập tối thiểu 4 ký tự (chữ, số, ., _, -).' });
      return;
    }
    if (fullName.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập họ và tên Quản trị viên.' });
      return;
    }
    if (!isPasswordStrong(password)) {
      res.status(400).json({ error: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.' });
      return;
    }

    const requestedDeptId = req.body?.departmentId ? String(req.body.departmentId).trim() : 'dept-tt-bca';
    const department = repo.getDepartmentById(requestedDeptId);
    const effectiveDeptId = department ? department.id : 'dept-tt-bca';

    const bootResult = repo.bootstrapInitialAdminOnce({
      username,
      email,
      fullName,
      passwordHash: hashPassword(password),
      departmentId: effectiveDeptId,
      badgeNumber: username.toLowerCase() === 'doquang' ? 'QTV-HVCSND-0001' : 'QTV-0001',
      rankTitle: 'Quản trị hệ thống',
      positionTitle: 'Quản trị viên hệ thống Thanh tra số',
    });

    if (!bootResult.created) {
      const msg =
        bootResult.reason === 'ADMIN_ALREADY_EXISTS'
          ? 'Hệ thống đã có tài khoản Quản trị viên khởi tạo. Tính năng thiết lập ban đầu đã tự động khóa.'
          : bootResult.reason === 'USERNAME_ALREADY_EXISTS'
          ? 'Tên đăng nhập này đã tồn tại trên hệ thống. Không tự động ghi đè hoặc nâng quyền.'
          : 'Email này đã tồn tại trên hệ thống.';
      res.status(409).json({ error: msg });
      return;
    }

    const user = bootResult.user;

    const rawToken = generateSessionToken();
    repo.createSession(user.id, rawToken);
    setSessionCookie(req, res, rawToken);

    repo.addAuditLog({
      actorUserId: user.id,
      actorRole: user.roleCode,
      action: 'BOOTSTRAP_ADMIN',
      targetType: 'users',
      targetId: user.id,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'] || '',
      metadata: { appEnv: getAppEnvMode() },
    });

    res.status(201).json({
      user,
      sessionToken: rawToken,
    });
  });

  router.post('/auth/operator-recover-admin', (req, res) => {
    const expectedPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE;
    if (!expectedPasscode) {
      res.status(403).json({
        error:
          'Máy chủ chưa cấu hình ADMIN_BOOTSTRAP_PASSCODE. Vui lòng dùng lệnh quản trị viên trên máy chủ (npm run reset-staff) hoặc liên hệ Quản trị viên khác.',
      });
      return;
    }

    const providedPasscode = String(req.body?.bootstrapPasscode || '');
    const expectedDigest = crypto.createHash('sha256').update(expectedPasscode).digest();
    const providedDigest = crypto.createHash('sha256').update(providedPasscode).digest();
    if (!crypto.timingSafeEqual(expectedDigest, providedDigest)) {
      res.status(403).json({ error: 'Mã kích hoạt quản trị máy chủ không chính xác.' });
      return;
    }

    const identifier = String(req.body?.identifier || req.body?.username || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!identifier) {
      res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập hoặc email Quản trị viên cần khôi phục.' });
      return;
    }
    if (!isPasswordStrong(newPassword)) {
      res.status(400).json({ error: 'Mật khẩu mới tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.' });
      return;
    }

    const target = repo.findUserByIdentifier(identifier);
    if (!target || target.roleCode !== 'QUAN_TRI_VIEN') {
      res.status(404).json({ error: 'Không tìm thấy tài khoản Quản trị viên khớp thông tin đã nhập.' });
      return;
    }

    const updated = repo.resetUserCredentials(target.id, {
      passwordHash: hashPassword(newPassword),
      mfaEnabled: false,
      mfaSecretEnc: null,
      mustChangePassword: false,
    });

    if (!updated) {
      res.status(500).json({ error: 'Không thể đặt lại thông tin Quản trị viên.' });
      return;
    }

    repo.addAuditLog({
      actorUserId: updated.id,
      actorRole: updated.roleCode,
      action: 'OPERATOR_RECOVER_ADMIN',
      targetType: 'users',
      targetId: updated.id,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'] || '',
      metadata: { appEnv: getAppEnvMode() },
    });

    res.json({
      user: updated,
    });
  });

  router.post('/auth/register', (req, res) => {
    if (req.body?.roleCode && req.body.roleCode !== 'CONG_DAN') {
      res.status(403).json({
        error: 'Cổng đăng ký công khai chỉ cấp tài khoản Công dân. Tài khoản cán bộ do Quản trị viên cấp phát.',
      });
      return;
    }

    const username = String(req.body?.username || '').trim();
    const fullName = String(req.body?.fullName || '').trim();
    const email = req.body?.email ? String(req.body.email).trim() : null;
    const phone = req.body?.phone ? String(req.body.phone).trim() : null;
    const password = String(req.body?.password || '');
    const contactAddress = req.body?.contactAddress ? String(req.body.contactAddress).trim() : null;
    const wardProvince = req.body?.wardProvince ? String(req.body.wardProvince).trim() : null;

    if (username.length < 4 || !/^[a-zA-Z0-9._@-]+$/.test(username)) {
      res.status(400).json({ error: 'Tên đăng nhập tối thiểu 4 ký tự hợp lệ.' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Vui lòng nhập họ và tên.' });
      return;
    }
    if (!email && !phone) {
      res.status(400).json({ error: 'Vui lòng cung cấp ít nhất email hoặc số điện thoại liên hệ.' });
      return;
    }
    if (!isPasswordStrong(password)) {
      res.status(400).json({ error: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.' });
      return;
    }

    // Reserve the operator's identifier even if registration opens before provisioning.
    if (username.toLowerCase() === OWNER_USERNAME || email?.toLowerCase() === OWNER_USERNAME ||
        repo.findUserByIdentifier(username) || (email && repo.findUserByIdentifier(email))) {
      res.status(409).json({ error: 'Tên đăng nhập hoặc email đã được sử dụng.' });
      return;
    }

    const user = repo.createUser({
      username,
      email,
      phone,
      fullName,
      passwordHash: hashPassword(password),
      roleCode: 'CONG_DAN',
      mfaEnabled: false,
      citizenProfile: {
        contactAddress,
        wardProvince,
      },
    });

    const rawToken = generateSessionToken();
    repo.createSession(user.id, rawToken);
    setSessionCookie(req, res, rawToken);

    repo.addAuditLog({
      actorUserId: user.id,
      actorRole: user.roleCode,
      action: 'CITIZEN_REGISTER',
      targetType: 'users',
      targetId: user.id,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'] || '',
    });

    res.status(201).json({ user, sessionToken: rawToken });
  });

  router.post('/auth/login', (req, res) => {
    const identifier = String(req.body?.identifier || req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập/email và mật khẩu.' });
      return;
    }

    const authUser = repo.findUserByIdentifier(identifier);
    if (!authUser) {
      res.status(401).json({ error: 'Thông tin đăng nhập không chính xác.' });
      return;
    }

    if (authUser.roleCode !== 'CONG_DAN') {
      res.status(403).json({
        error: 'Tài khoản cán bộ/lãnh đạo/quản trị vui lòng đăng nhập qua cổng riêng (/can-bo/dang-nhap).',
      });
      return;
    }

    if (authUser.status === 'LOCKED') {
      res.status(423).json({ error: 'Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên.' });
      return;
    }

    if (authUser.lockedUntil && Date.parse(authUser.lockedUntil) > Date.now()) {
      res.status(423).json({ error: 'Tài khoản tạm khóa 15 phút do đăng nhập sai nhiều lần.' });
      return;
    }

    if (!verifyPassword(password, authUser.passwordHash)) {
      const fail = repo.recordLoginFailure(authUser.id);
      repo.addAuditLog({
        actorUserId: authUser.id,
        actorRole: authUser.roleCode,
        action: 'LOGIN_FAILED',
        targetType: 'users',
        targetId: authUser.id,
        ipAddress: getClientIp(req),
        metadata: { attempts: fail.attempts },
      });
      res.status(401).json({
        error: fail.lockedUntil
          ? 'Đăng nhập sai 5 lần. Tài khoản đã tạm khóa 15 phút.'
          : 'Thông tin đăng nhập không chính xác.',
      });
      return;
    }

    repo.recordLoginSuccess(authUser.id);
    const fresh = repo.toPublicUser(repo.findUserById(authUser.id)!);
    const rawToken = generateSessionToken();
    repo.createSession(fresh.id, rawToken);
    setSessionCookie(req, res, rawToken);

    repo.addAuditLog({
      actorUserId: fresh.id,
      actorRole: fresh.roleCode,
      action: 'CITIZEN_LOGIN',
      targetType: 'users',
      targetId: fresh.id,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'] || '',
    });

    res.json({ user: fresh, sessionToken: rawToken });
  });

  router.post('/auth/staff-login', (req, res) => {
    const identifier = String(req.body?.identifier || req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      res.status(400).json({ error: 'Vui lòng nhập tài khoản cán bộ và mật khẩu.' });
      return;
    }

    const authUser = repo.findUserByIdentifier(identifier);
    if (!authUser || authUser.roleCode === 'CONG_DAN') {
      res.status(401).json({ error: 'Tài khoản cán bộ hoặc mật khẩu không chính xác.' });
      return;
    }

    if (authUser.status === 'LOCKED') {
      res.status(423).json({ error: 'Tài khoản cán bộ đang bị khóa bởi Quản trị viên.' });
      return;
    }

    if (authUser.lockedUntil && Date.parse(authUser.lockedUntil) > Date.now()) {
      res.status(423).json({ error: 'Tài khoản tạm khóa 15 phút do nhập sai nhiều lần.' });
      return;
    }

    if (!verifyPassword(password, authUser.passwordHash)) {
      const fail = repo.recordLoginFailure(authUser.id);
      repo.addAuditLog({
        actorUserId: authUser.id,
        actorRole: authUser.roleCode,
        action: 'STAFF_LOGIN_FAILED',
        targetType: 'users',
        targetId: authUser.id,
        ipAddress: getClientIp(req),
        metadata: { attempts: fail.attempts },
      });
      res.status(401).json({
        error: fail.lockedUntil
          ? 'Nhập sai mật khẩu quá 5 lần. Tài khoản tạm khóa 15 phút.'
          : 'Tài khoản cán bộ hoặc mật khẩu không chính xác.',
      });
      return;
    }

    repo.recordLoginSuccess(authUser.id);
    const fresh = repo.toPublicUser(repo.findUserById(authUser.id)!);
    const rawToken = generateSessionToken();
    repo.createSession(fresh.id, rawToken);
    setSessionCookie(req, res, rawToken);

    repo.addAuditLog({
      actorUserId: fresh.id,
      actorRole: fresh.roleCode,
      action: 'STAFF_LOGIN',
      targetType: 'users',
      targetId: fresh.id,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'] || '',
    });

    res.json({ user: fresh, sessionToken: rawToken });
  });

  router.post('/auth/otp/request', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const appEnv = getAppEnvMode();
    const rawOtp = generateNumericOtp(6);
    repo.createOtpChallenge(user.id, rawOtp, 'CITIZEN_VERIFY', 10);

    realtime.notifyUser(repo, {
      userId: user.id,
      title: 'Mã xác thực OTP (Môi trường thử nghiệm)',
      messagePreview:
        appEnv === 'STAGING'
          ? `Mã OTP thử nghiệm hiệu lực 10 phút: ${rawOtp}`
          : 'Mã OTP xác thực tài khoản đã được gửi qua kênh đã đăng ký.',
    });

    res.json({
      sent: true,
      expiresInMinutes: 10,
      ...(appEnv === 'STAGING' ? { stagingOtpPreview: rawOtp } : {}),
    });
  });

  router.post('/auth/otp/verify', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const code = String(req.body?.code || '').trim();
    const ok = repo.verifyOtpChallenge(user.id, code, 'CITIZEN_VERIFY');
    if (!ok) {
      res.status(400).json({ error: 'Mã OTP không đúng hoặc đã hết hạn.' });
      return;
    }
    const fresh = repo.toPublicUser(repo.findUserById(user.id)!);
    res.json({ verified: true, user: fresh });
  });

  router.post('/auth/logout', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    if (req.sessionToken) {
      repo.revokeSession(req.sessionToken);
    }
    clearSessionCookie(req, res);
    repo.addAuditLog({
      actorUserId: req.currentUser?.id ?? null,
      actorRole: req.currentUser?.roleCode ?? 'UNKNOWN',
      action: 'LOGOUT',
      targetType: 'users',
      targetId: req.currentUser?.id ?? '',
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  router.get('/auth/me', (req: AuthenticatedRequest, res) => {
    const token = extractSessionToken(req);
    const user = token ? repo.findUserBySessionToken(token) : null;
    if (!user) {
      res.json({
        authenticated: false,
        user: null,
        unreadNotificationsCount: 0,
      });
      return;
    }
    const notifs = repo.listNotificationsForUser(user.id);
    res.json({
      authenticated: true,
      user,
      unreadNotificationsCount: notifs.unreadCount,
    });
  });

  router.put('/auth/profile', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const updated = repo.updateCitizenProfile(user.id, {
      fullName: req.body?.fullName ? String(req.body.fullName).trim() : undefined,
      phone: req.body?.phone !== undefined ? String(req.body.phone).trim() : undefined,
      contactAddress: req.body?.contactAddress !== undefined ? String(req.body.contactAddress).trim() : undefined,
      wardProvince: req.body?.wardProvince !== undefined ? String(req.body.wardProvince).trim() : undefined,
      maskedCccd: req.body?.maskedCccd !== undefined ? String(req.body.maskedCccd).trim() : undefined,
    });
    res.json({ user: updated });
  });

  router.post('/auth/change-password', requireAuth(repo), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    const authUser = repo.findUserById(user.id);
    if (!authUser || !verifyPassword(currentPassword, authUser.passwordHash)) {
      res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
      return;
    }
    if (!isPasswordStrong(newPassword)) {
      res.status(400).json({ error: 'Mật khẩu mới tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.' });
      return;
    }

    repo.updatePassword(user.id, hashPassword(newPassword));
    if (user.roleCode === 'QUAN_TRI_VIEN' && process.env.TT_DEMO_KEY && process.env.VERCEL_ENV === 'preview') {
      repo.revokeAllSessionsForUser(user.id);
      clearSessionCookie(req, res);
    }
    repo.addAuditLog({
      actorUserId: user.id,
      actorRole: user.roleCode,
      action: 'PASSWORD_CHANGED',
      targetType: 'users',
      targetId: user.id,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  return router;
}
