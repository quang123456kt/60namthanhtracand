import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import inject, { type Response as InjectedResponse } from 'light-my-request';
import { isPublicExhibit } from './contestMode.ts';
import { createOperationalServer } from '../../server.ts';
import {
  ConcurrentEdit, PreviewFull, PreviewFiles, restorePreview, type PreviewStorage
} from './previewStorage.ts';

export { blobStorage, createBlobStorage, ConcurrentEdit } from './previewStorage.ts';

const supportedMethods = ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE'];
const headers = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' };
const failure = (status: number, error: string) => Response.json({ error }, {status, headers});

function getPath(input: URL) {
  const url = new URL(input.href);
  // Depending on the runtime the incoming URL can be the original URL or
  // the rewrite destination. Keep actual user filters and drop routing hints.
  if (url.pathname === '/api/gateway' || url.pathname === '/api') {
    const path = url.searchParams.get('__tts_path');
    if (!path || !/^[a-zA-Z0-9._/-]+$/.test(path) || path.split('/').includes('..')) return null;
    url.pathname = '/api/' + path;
  }
  url.searchParams.delete('__tts_path');
  return url.pathname.startsWith('/api/') ? url.pathname + url.search : null;
}

export async function runPreview(request: Request, storage: PreviewStorage) {
  const exhibit = isPublicExhibit();
  const rawKey = (exhibit ? process.env.TT_PUBLIC_DEMO_KEY : process.env.TT_DEMO_KEY) || '';
  if ((!exhibit && process.env.VERCEL_ENV !== 'preview') || (process.env.APP_ENV || 'STAGING') !== 'STAGING' ||
      !/^[a-f0-9]{64}$/i.test(rawKey) || !process.env.SESSION_SECRET || process.env.ADMIN_BOOTSTRAP_PASSCODE) {
    return failure(503, 'Bản trình diễn chưa được cấu hình.');
  }
  const target = getPath(new URL(request.url));
  if (!target || !supportedMethods.includes(request.method)) return failure(404,'Không có chức năng này.');
  if (/^\/api\/admin\/restore\/?$/i.test(target.split('?')[0])) {
    return failure(403, 'Không cho phép thay thế cơ sở dữ liệu của bản trình diễn.');
  }
  const body = request.body ? Buffer.from(await request.arrayBuffer()) : undefined;
  if (body && body.length > 3 * 1024 * 1024 + 32768) return failure(413,'Vui lòng chọn tệp nhỏ hơn 3 MB.');
  const key = Buffer.from(rawKey, 'hex');
  const forwarded: Record<string,string> = { 'x-forwarded-proto':'https' };
  for (const name of ['content-type','x-requested-with','authorization','idempotency-key','x-forwarded-for']) {
    const value = request.headers.get(name);
    if (value) forwarded[name] = value;
  }
  // Never pass Vercel access cookies through to the demo application.
  const session = request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('tts_session='));
  if (session) forwarded.cookie = session;

  for (let attempt = 0; attempt < 3; attempt++) {
    const dir = mkdtempSync(join(tmpdir(), 'tt-preview-'));
    try {
      const before = await storage.load();
      if (!before && (exhibit || !process.env.INITIAL_ADMIN_PASSWORD)) return failure(503,'Chưa khởi tạo bản trình diễn.');

      const files = new PreviewFiles(storage,key,before ? restorePreview(dir,before.bytes,key) : {});
      const server = await createOperationalServer({
        files,
        dbPath:join(dir,'contest.db'), mediaDir:join(dir,'media'),
        vaultDir:join(dir,'vault'), serveFrontend:false
      });
      let result: InjectedResponse;
      let modified = false;
      try {
        if (!server.repo.hasAnyAdmin()) return failure(503, 'Chưa có quản trị viên.');
        const baseline = server.repo.changeCount();
        // light-my-request adjusts the parent prototypes of each Express app.
        // Isolate them so other requests or apps in a warm worker are unaffected.
        for (const api of [server.app.request,server.app.response]) {
          const shared = Object.getPrototypeOf(api);
          const local = Object.create(Object.getPrototypeOf(shared),Object.getOwnPropertyDescriptors(shared));
          Object.setPrototypeOf(api,local);
        }
        result = await inject(server.app, {
          url:target, method:request.method as "GET" | "HEAD" | "POST" | "PATCH" | "PUT" | "DELETE", payload:body, headers:forwarded
        });
        // Avoid re-uploading an archive for an unmodified request (e.g. a denied action).
        modified = server.repo.changeCount() !== baseline || (result.statusCode < 400 && !['GET','HEAD'].includes(request.method));
      } finally {
        // Last SQLite connection checkpoints its WAL before the snapshot.
        await server.close();
      }
      // Nothing reaches the client (including cookies) until the update has
      // been committed. Retry only a rejected version, never an ambiguous write.
      if (!before || modified) {
        const sessionWrite = /^\/api\/auth\/(?:staff-login|login|logout|change-password)\/?$/i.test(target.split('?')[0]);
        await files.commit(dir,before?.etag,sessionWrite);
      }
      const reply = new Headers(headers);
      for (const name of ['content-type','content-disposition','set-cookie','x-backup-sha256','x-content-type-options']) {
        const values = result.headers[name];
        if (values) for (const item of [values].flat()) reply.append(name,String(item));
      }
      const empty = request.method === 'HEAD' || [204,205,304].includes(result.statusCode);
      return new Response(empty ? null : new Uint8Array(result.rawPayload), {headers:reply,status:result.statusCode});
    } catch (error) {
      if (error instanceof ConcurrentEdit) {
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, (attempt+1)*60 + Math.random()*60));
        continue;
      }
      if (error instanceof PreviewFull) return failure(413,error.message);
      console.error('[ThanhTraSo] preview', error instanceof Error ? error.name : 'UnknownError');
      return failure(503,'Chưa thể đọc hoặc lưu bản thử. Vui lòng kiểm tra lại trước khi gửi tiếp.');
    } finally {
      rmSync(dir,{recursive:true,force:true});
    }
  }
  return failure(409,'Có thay đổi đồng thời. Vui lòng tải lại rồi thử lại.');
}
