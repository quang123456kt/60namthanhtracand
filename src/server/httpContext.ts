import type { NextFunction, Request, Response } from 'express';
import type { SqliteRepository } from './db/sqliteRepository.ts';
import type { AppEnvMode, RoleCode, UserPublicRecord } from './types.ts';
import { roleHasPermission } from './workflow.ts';
import { parseCookieHeader, SESSION_COOKIE_NAME } from './realtime.ts';

export interface AuthenticatedRequest extends Request {
  currentUser?: UserPublicRecord;
  sessionToken?: string;
}

export function getAppEnvMode(): AppEnvMode {
  const raw = (process.env.APP_ENV || 'STAGING').trim().toUpperCase();
  if (raw === 'PRODUCTION' && process.env.PRODUCTION_APPROVAL_CODE) {
    return 'PRODUCTION';
  }
  return 'STAGING';
}

function isHttpsRequest(req: Request): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  const fwdProto = req.headers['x-forwarded-proto'];
  if (typeof fwdProto === 'string' && fwdProto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  if (req.secure) return true;
  const originOrRef = String(req.headers.origin || req.headers.referer || '');
  if (originOrRef.startsWith('https://')) return true;
  const host = String(req.headers.host || '');
  if ((process.env.APP_URL || '').startsWith('https://') && host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    return true;
  }
  return false;
}

export function setSessionCookie(req: Request, res: Response, rawToken: string, maxAgeMs = 12 * 3600_000): void {
  const https = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    ...(https ? { partitioned: true } : {}),
    path: '/',
    maxAge: maxAgeMs,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    ...(https ? { partitioned: true } : {}),
    path: '/',
  });
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || '';
}

export function extractSessionToken(req: Request): string | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim() || null;
  }
  return null;
}

/**
 * Chống CSRF: mọi request thay đổi dữ liệu sử dụng cookie phải có header X-Requested-With: ThanhTraSo-Client
 * (trừ form multipart hoặc Authorization Bearer dùng cho automated client).
 */
export function csrfProtectionMiddleware(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const hasBearer = typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');
  const customHeader = req.headers['x-requested-with'];
  if (hasBearer || customHeader === 'ThanhTraSo-Client') {
    next();
    return;
  }
  res.status(403).json({
    error: 'Yêu cầu bị từ chối bởi cơ chế bảo vệ CSRF (thiếu X-Requested-With).',
  });
}

export function requireAuth(repo: SqliteRepository) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const token = extractSessionToken(req);
    if (!token) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để sử dụng chức năng này.' });
      return;
    }
    const user = repo.findUserBySessionToken(token);
    if (!user) {
      res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
      return;
    }
    req.currentUser = user;
    req.sessionToken = token;
    next();
  };
}

export function requireRole(allowedRoles: RoleCode[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'Chưa xác thực người dùng.' });
      return;
    }
    if (!allowedRoles.includes(req.currentUser.roleCode)) {
      res.status(403).json({ error: 'Tài khoản không có quyền truy cập chức năng này.' });
      return;
    }
    next();
  };
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'Chưa xác thực người dùng.' });
      return;
    }
    if (!roleHasPermission(req.currentUser.roleCode, permission)) {
      res.status(403).json({ error: `Thiếu quyền thực thi (${permission}).` });
      return;
    }
    next();
  };
}
