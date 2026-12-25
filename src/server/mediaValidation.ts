import path from 'node:path';

export const ALLOWED_VERIFICATION_STATUSES = [
  'Đã kiểm chứng nguồn công khai',
  'Đồ họa minh họa dự thi',
  'Chờ tác giả bổ sung ảnh chính thức',
] as const;

export const MAX_MEDIA_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const ASSET_ID_RE = /^[a-zA-Z0-9_-]{2,80}$/;
const MEDIA_FILENAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i;

const EXT_TO_INFO: Record<string, { mime: string; canonicalExt: string }> = {
  '.jpg': { mime: 'image/jpeg', canonicalExt: '.jpg' },
  '.jpeg': { mime: 'image/jpeg', canonicalExt: '.jpg' },
  '.png': { mime: 'image/png', canonicalExt: '.png' },
  '.webp': { mime: 'image/webp', canonicalExt: '.webp' },
  '.gif': { mime: 'image/gif', canonicalExt: '.gif' },
};

export const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export interface ImageInspectionResult {
  valid: boolean;
  detectedMime: string;
  canonicalExt: string;
  reason: string;
}

export function isValidAssetId(assetId: string): boolean {
  return ASSET_ID_RE.test(assetId.trim());
}

export function isValidMediaFilename(filename: string): boolean {
  return MEDIA_FILENAME_RE.test(filename);
}

export function extractUploadedFilenameFromUrl(src: string): string | null {
  const prefix = '/api/media/files/';
  if (!src.startsWith(prefix)) return null;
  const candidate = src.slice(prefix.length).split('?')[0];
  return isValidMediaFilename(candidate) ? candidate : null;
}

export function isSafeImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/[\r\n\t\0]/.test(trimmed)) return false;
  if (trimmed.startsWith('/')) {
    // Reject protocol-relative URLs like //evil.example
    if (trimmed.startsWith('//')) return false;
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeReferenceUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/[\r\n\t\0]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function inspectSiteImageBuffer(
  originalFilename: string,
  _declaredMime: string,
  buf: Buffer
): ImageInspectionResult {
  if (!buf || buf.length === 0) {
    return {
      valid: false,
      detectedMime: '',
      canonicalExt: '',
      reason: 'Tệp ảnh rỗng hoặc không hợp lệ.',
    };
  }

  if (buf.length > MAX_MEDIA_IMAGE_BYTES) {
    return {
      valid: false,
      detectedMime: '',
      canonicalExt: '',
      reason: 'Kích thước ảnh vượt quá giới hạn cho phép (tối đa 10 MB).',
    };
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  if (ext === '.svg' || ext === '.svgz' || ext === '.html' || ext === '.htm') {
    return {
      valid: false,
      detectedMime: '',
      canonicalExt: '',
      reason: 'Vì lý do an toàn bảo mật, hệ thống không cho phép tải lên tệp SVG hoặc HTML. Chỉ hỗ trợ JPG, PNG, WebP, GIF.',
    };
  }

  const info = EXT_TO_INFO[ext];
  if (!info) {
    return {
      valid: false,
      detectedMime: '',
      canonicalExt: '',
      reason: 'Định dạng ảnh chưa được hỗ trợ. Vui lòng chọn ảnh JPG, PNG, WebP hoặc GIF.',
    };
  }

  let magicValid = false;
  if (info.canonicalExt === '.jpg') {
    magicValid = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  } else if (info.canonicalExt === '.png') {
    magicValid =
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a;
  } else if (info.canonicalExt === '.webp') {
    magicValid =
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
  } else if (info.canonicalExt === '.gif') {
    const header = buf.subarray(0, 6).toString('ascii');
    magicValid = header === 'GIF87a' || header === 'GIF89a';
  }

  if (!magicValid) {
    return {
      valid: false,
      detectedMime: info.mime,
      canonicalExt: info.canonicalExt,
      reason: 'Nội dung tệp không khớp với định dạng ảnh đã khai báo (kiểm tra chữ ký tệp thất bại).',
    };
  }

  // Reject obvious embedded active scripts in image headers/samples
  const sample = buf.subarray(0, Math.min(buf.length, 65_536)).toString('latin1').toLowerCase();
  const forbidden = ['<script', '<?php', '<svg', 'javascript:'];
  for (const token of forbidden) {
    if (sample.includes(token)) {
      return {
        valid: false,
        detectedMime: info.mime,
        canonicalExt: info.canonicalExt,
        reason: 'Phát hiện nội dung mã lệnh nhúng không an toàn bên trong tệp ảnh.',
      };
    }
  }

  return {
    valid: true,
    detectedMime: info.mime,
    canonicalExt: info.canonicalExt,
    reason: 'Ảnh hợp lệ và an toàn.',
  };
}

export function resolveSafeMediaPath(mediaRootDir: string, filename: string): string {
  if (!isValidMediaFilename(filename)) {
    throw new Error('Tên tệp ảnh không hợp lệ.');
  }
  const safeName = path.basename(filename);
  const resolvedRoot = path.resolve(mediaRootDir);
  const resolvedTarget = path.resolve(resolvedRoot, safeName);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Truy cập đường dẫn tệp không hợp lệ.');
  }
  return resolvedTarget;
}
