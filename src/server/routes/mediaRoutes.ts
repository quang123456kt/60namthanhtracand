import type { PreviewFiles } from '../previewStorage.ts';
import { isContestDemo } from '../contestMode.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import multer from 'multer';
import type { SqliteRepository } from '../db/sqliteRepository.ts';
import {
  getClientIp,
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from '../httpContext.ts';
import {
  ALLOWED_VERIFICATION_STATUSES,
  extractUploadedFilenameFromUrl,
  inspectSiteImageBuffer,
  isSafeImageUrl,
  isSafeReferenceUrl,
  isValidAssetId,
  isValidMediaFilename,
  MAX_MEDIA_IMAGE_BYTES,
  MIME_BY_EXT,
  resolveSafeMediaPath,
} from '../mediaValidation.ts';
import type { SiteMediaOverrideRecord } from '../types.ts';

function sanitizeOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function tryDeleteOrphanedFile(repo: SqliteRepository, mediaDir: string, filename: string | null, files?: PreviewFiles): void {
  if (!filename || !isValidMediaFilename(filename)) return;
  try {
    if (repo.countMediaFilenameRefs(filename) > 0) return;
    files?.forget('media/'+filename);
    const filePath = resolveSafeMediaPath(mediaDir, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Non-fatal cleanup error
  }
}

export function createMediaRouter(repo: SqliteRepository, mediaDir: string, files?: PreviewFiles): Router {
  const router = Router();
  fs.mkdirSync(mediaDir, { recursive: true });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_MEDIA_IMAGE_BYTES,
      files: 1,
    },
  });

  // Public read: all visitors see persisted official/supplemented archival images
  router.get('/media/overrides', (_req, res: Response) => {
    const items = repo.listSiteMediaOverrides();
    const map: Record<string, SiteMediaOverrideRecord> = {};
    for (const item of items) {
      map[item.assetId] = item;
    }
    res.json({ items, map });
  });

  // Public read: safely serve validated raster images from data/media_uploads
  router.get('/media/files/:filename', async (req, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!isValidMediaFilename(filename)) {
      res.status(400).json({ error: 'Tên tệp ảnh không hợp lệ.' });
      return;
    }
    let targetPath: string;
    try {
      targetPath = resolveSafeMediaPath(mediaDir, filename);
    } catch {
      res.status(400).json({ error: 'Đường dẫn tệp không hợp lệ.' });
      return;
    }
    let bytes: Buffer | undefined;
    try {
      bytes = await files?.read('media/'+filename);
    } catch {
      res.status(503).json({error:'Chưa thể đọc ảnh. Vui lòng thử lại.'});
      return;
    }
    if (!bytes && !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Không tìm thấy tệp ảnh.' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (bytes) res.send(bytes);
    else res.sendFile(targetPath);
  });

  // Auth-protected upload: only Admin and Leader can upload site media files
  router.post(
    '/media/upload',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res: Response) => {
      upload.single('image')(req, res, (err: unknown) => {
        if (err) {
          const message =
            err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
              ? 'Kích thước ảnh vượt quá giới hạn 10 MB.'
              : 'Không thể đọc tệp ảnh tải lên. Vui lòng thử lại.';
          res.status(400).json({ error: message });
          return;
        }
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'Vui lòng chọn một tệp ảnh (JPG, PNG, WebP hoặc GIF).' });
          return;
        }

        if (isContestDemo() && file.size > 3 * 1024 * 1024) {
          res.status(413).json({error:'Bản trình diễn cho phép tối đa 3 MB mỗi ảnh.'});
          return;
        }
        const inspection = inspectSiteImageBuffer(file.originalname, file.mimetype, file.buffer);
        if (!inspection.valid) {
          res.status(400).json({ error: inspection.reason });
          return;
        }

        const filename = `${crypto.randomUUID()}${inspection.canonicalExt}`;
        const targetPath = resolveSafeMediaPath(mediaDir, filename);
        fs.writeFileSync(targetPath, file.buffer, { mode: 0o600 });

        const url = `/api/media/files/${filename}`;
        repo.addAuditLog({
          actorUserId: req.currentUser!.id,
          actorRole: req.currentUser!.roleCode,
          action: 'MEDIA_FILE_UPLOADED',
          targetType: 'SITE_MEDIA',
          targetId: filename,
          ipAddress: getClientIp(req),
          userAgent: String(req.headers['user-agent'] || ''),
          metadata: {
            originalFilename: path.basename(file.originalname),
            mimeType: inspection.detectedMime,
            byteSize: file.size,
          },
        });

        res.status(201).json({
          url,
          filename,
          mimeType: inspection.detectedMime,
          byteSize: file.size,
        });
      });
    }
  );

  // Auth-protected upsert override metadata & image link
  router.put(
    '/media/overrides/:assetId',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res: Response) => {
      const assetId = String(req.params.assetId || '').trim();
      if (!isValidAssetId(assetId)) {
        res.status(400).json({ error: 'Mã vị trí ảnh (assetId) không hợp lệ.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const rawSrc = typeof body.src === 'string' ? body.src.trim() : '';
      if (!isSafeImageUrl(rawSrc) || rawSrc.length > 2000) {
        res.status(400).json({
          error: 'Đường dẫn ảnh không hợp lệ (chỉ chấp nhận tệp đã tải lên hoặc URL http/https).',
        });
        return;
      }

      const rawSourceUrl = typeof body.sourceArticleUrl === 'string' ? body.sourceArticleUrl.trim() : '';
      if (!isSafeReferenceUrl(rawSourceUrl) || rawSourceUrl.length > 1000) {
        res.status(400).json({
          error: 'Đường dẫn bài viết/nguồn tham chiếu phải bắt đầu bằng http:// hoặc https://.',
        });
        return;
      }

      const rawStatus =
        typeof body.verificationStatus === 'string' ? body.verificationStatus.trim() : '';
      if (
        rawStatus &&
        !(ALLOWED_VERIFICATION_STATUSES as readonly string[]).includes(rawStatus)
      ) {
        res.status(400).json({ error: 'Trạng thái kiểm chứng không hợp lệ.' });
        return;
      }

      let storageFilename: string | null = null;
      let mimeType: string | null = null;
      let byteSize: number | null = null;

      const uploadedName = extractUploadedFilenameFromUrl(rawSrc);
      if (uploadedName) {
        let targetPath: string;
        try {
          targetPath = resolveSafeMediaPath(mediaDir, uploadedName);
        } catch {
          res.status(400).json({ error: 'Tên tệp ảnh tải lên không hợp lệ.' });
          return;
        }
        const storedSize = files?.size('media/'+uploadedName);
        if (storedSize === undefined && !fs.existsSync(targetPath)) {
          res.status(400).json({ error: 'Tệp ảnh đã tải lên không còn tồn tại trên máy chủ.' });
          return;
        }

        storageFilename = uploadedName;
        mimeType = MIME_BY_EXT[path.extname(uploadedName).toLowerCase()] || 'image/jpeg';
        byteSize = storedSize ?? fs.statSync(targetPath).size;
      }

      const previous = repo.getSiteMediaOverride(assetId);
      const saved = repo.upsertSiteMediaOverride({
        assetId,
        src: rawSrc,
        storageFilename,
        mimeType,
        byteSize,
        caption: sanitizeOptionalText(body.caption, 1000),
        provider: sanitizeOptionalText(body.provider, 300),
        timePeriod: sanitizeOptionalText(body.timePeriod, 120),
        sourceArticleUrl: rawSourceUrl || null,
        author: sanitizeOptionalText(body.author, 200),
        verificationStatus: rawStatus || null,
        updatedBy: req.currentUser!.id,
      });

      if (previous?.storageFilename && previous.storageFilename !== storageFilename) {
        tryDeleteOrphanedFile(repo, mediaDir, previous.storageFilename, files);
      }

      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'MEDIA_OVERRIDE_UPDATED',
        targetType: 'SITE_MEDIA',
        targetId: assetId,
        ipAddress: getClientIp(req),
        userAgent: String(req.headers['user-agent'] || ''),
        metadata: {
          hasImage: Boolean(saved.src),
          storageFilename: saved.storageFilename,
          verificationStatus: saved.verificationStatus,
        },
      });

      res.json({ item: saved });
    }
  );

  // Auth-protected reset: remove override and delete orphaned uploaded file
  router.delete(
    '/media/overrides/:assetId',
    requireAuth(repo),
    requireRole(['QUAN_TRI_VIEN', 'LANH_DAO']),
    (req: AuthenticatedRequest, res: Response) => {
      const assetId = String(req.params.assetId || '').trim();
      if (!isValidAssetId(assetId)) {
        res.status(400).json({ error: 'Mã vị trí ảnh (assetId) không hợp lệ.' });
        return;
      }
      const removed = repo.deleteSiteMediaOverride(assetId);
      if (!removed) {
        res.json({ ok: true, deleted: false });
        return;
      }
      if (removed.storageFilename) {
        tryDeleteOrphanedFile(repo, mediaDir, removed.storageFilename, files);
      }
      repo.addAuditLog({
        actorUserId: req.currentUser!.id,
        actorRole: req.currentUser!.roleCode,
        action: 'MEDIA_OVERRIDE_RESET',
        targetType: 'SITE_MEDIA',
        targetId: assetId,
        ipAddress: getClientIp(req),
        userAgent: String(req.headers['user-agent'] || ''),
        metadata: { removedFile: removed.storageFilename },
      });
      res.json({ ok: true, deleted: true });
    }
  );

  return router;
}
