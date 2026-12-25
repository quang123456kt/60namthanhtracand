import type http from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import type { SqliteRepository } from './db/sqliteRepository.ts';
import type { NotificationRecord, RoleCode, UserPublicRecord } from './types.ts';

export const SESSION_COOKIE_NAME = 'tts_session';

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export class RealtimeHub {
  private readonly wss: WebSocketServer;
  private readonly httpServer: http.Server;
  private readonly upgradeHandler: (req: http.IncomingMessage, socket: Duplex, head: Buffer) => void;
  private readonly socketsByUser = new Map<string, Set<{ ws: WebSocket; user: UserPublicRecord }>>();

  constructor(httpServer: http.Server, repo: SqliteRepository) {
    this.httpServer = httpServer;
    this.wss = new WebSocketServer({ noServer: true });

    this.upgradeHandler = (req, socket, head) => {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/ws') return;
      this.wss.handleUpgrade(req, socket, head, (ws) => {
        this.wss.emit('connection', ws, req);
      });
    };
    this.httpServer.on('upgrade', this.upgradeHandler);

    this.wss.on('connection', (ws, req) => {
      const cookies = parseCookieHeader(req.headers.cookie);
      const url = new URL(req.url || '/ws', 'http://localhost');
      const token =
        cookies[SESSION_COOKIE_NAME] ||
        url.searchParams.get('token') ||
        '';

      const user = token ? repo.findUserBySessionToken(token) : null;
      if (!user) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      let userSockets = this.socketsByUser.get(user.id);
      if (!userSockets) {
        userSockets = new Set();
        this.socketsByUser.set(user.id, userSockets);
      }
      const entry = { ws, user };
      userSockets.add(entry);

      const snapshot = repo.listNotificationsForUser(user.id);
      this.sendToSocket(ws, {
        type: 'connected',
        userId: user.id,
        unreadCount: snapshot.unreadCount,
      });

      ws.on('close', () => {
        userSockets?.delete(entry);
        if (userSockets && userSockets.size === 0) {
          this.socketsByUser.delete(user.id);
        }
      });
    });
  }

  private sendToSocket(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  public notifyUser(
    repo: SqliteRepository,
    input: {
      userId: string;
      caseId?: string | null;
      caseCode?: string | null;
      title: string;
      messagePreview: string;
    }
  ): NotificationRecord {
    const safeCaseId = input.caseId && input.caseId.trim() ? input.caseId.trim() : null;
    const webNotif = repo.createNotification({
      ...input,
      caseId: safeCaseId,
      channel: 'WEB',
    });

    // Record non-PII Email/SMS hook queue logs (never stores citizen PII or petition content)
    repo.createNotification({
      userId: input.userId,
      caseId: safeCaseId,
      caseCode: input.caseCode ?? null,
      channel: 'EMAIL_HOOK',
      title: input.title,
      messagePreview: input.caseCode
        ? `Cập nhật trạng thái hồ sơ mã ${input.caseCode}. Vui lòng đăng nhập cổng Thanh tra số để xem chi tiết.`
        : 'Có thông báo mới trên hệ thống Thanh tra số.',
    });

    const userSockets = this.socketsByUser.get(input.userId);
    if (userSockets) {
      const { unreadCount } = repo.listNotificationsForUser(input.userId);
      for (const entry of userSockets) {
        this.sendToSocket(entry.ws, {
          type: 'notification:created',
          notification: webNotif,
          unreadCount,
        });
      }
    }

    return webNotif;
  }

  public notifyStaffRoles(
    repo: SqliteRepository,
    roles: RoleCode[],
    departmentId: string | null,
    input: {
      caseId?: string | null;
      caseCode: string;
      title: string;
      messagePreview: string;
    }
  ): void {
    const staff = repo.listAssignableStaff();
    for (const s of staff) {
      if (!roles.includes(s.roleCode)) continue;
      if (
        departmentId &&
        s.roleCode === 'CAN_BO_TIEP_NHAN' &&
        s.departmentId &&
        s.departmentId !== 'dept-tiep-cong-dan' &&
        s.departmentId !== 'dept-tt-bca' &&
        s.departmentId !== departmentId
      ) {
        continue;
      }
      this.notifyUser(repo, {
        userId: s.id,
        caseId: input.caseId ?? null,
        caseCode: input.caseCode,
        title: input.title,
        messagePreview: input.messagePreview,
      });
    }
  }

  public broadcastCaseUpdated(caseId: string, caseCode: string, status: string, participantUserIds: string[]): void {
    for (const uid of participantUserIds) {
      const sockets = this.socketsByUser.get(uid);
      if (!sockets) continue;
      for (const entry of sockets) {
        this.sendToSocket(entry.ws, {
          type: 'case:updated',
          caseId,
          caseCode,
          status,
        });
      }
    }
  }

  public close(): void {
    try {
      this.httpServer.off('upgrade', this.upgradeHandler);
      this.wss.close();
    } catch {
      // ignore close errors
    }
  }
}
