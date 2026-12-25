import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { OperationalPetitionType, ScanStatus } from './types.ts';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const CASE_CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface SecurityKeys {
  sessionSecret: string;
  vaultKey: Buffer;
}

export function resolveSecurityKeys(): SecurityKeys {
  const appEnv = (process.env.APP_ENV || 'STAGING').toUpperCase();
  const sessionSecret =
    process.env.SESSION_SECRET ||
    (appEnv === 'PRODUCTION'
      ? ''
      : crypto
          .createHash('sha256')
          .update(`thanhtraso-staging-session:${process.cwd()}`)
          .digest('hex'));

  if (appEnv === 'PRODUCTION' && (!process.env.SESSION_SECRET || !process.env.VAULT_MASTER_KEY)) {
    throw new Error(
      'PRODUCTION environment requires explicit SESSION_SECRET and VAULT_MASTER_KEY environment variables.'
    );
  }

  const rawVaultSecret =
    process.env.VAULT_MASTER_KEY ||
    crypto.createHash('sha256').update(`thanhtraso-vault:${sessionSecret}`).digest('hex');

  const vaultKey = crypto.createHash('sha256').update(rawVaultSecret).digest();
  return { sessionSecret, vaultKey };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexDigest, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateNumericOtp(digits = 6): string {
  const max = 10 ** digits;
  const n = crypto.randomInt(0, max);
  return String(n).padStart(digits, '0');
}

export function generateBase32Secret(byteLen = 20): string {
  const bytes = crypto.randomBytes(byteLen);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function computeTotpCode(secretBase32: string, timestampMs: number = Date.now(), stepSec = 30): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSec);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secretBase32: string, candidateCode: string, timestampMs: number = Date.now()): boolean {
  const cleanCode = candidateCode.trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;
  for (const delta of [-1, 0, 1]) {
    const expected = computeTotpCode(secretBase32, timestampMs + delta * 30_000);
    if (crypto.timingSafeEqual(Buffer.from(cleanCode), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

export function encryptSmallSecret(plaintext: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptSmallSecret(payload: string, key: Buffer): string {
  const [ivHex, tagHex, encHex] = payload.split(':');
  if (!ivHex || !tagHex || !encHex) {
    throw new Error('Invalid encrypted secret payload');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  return plain.toString('utf8');
}

export function encryptBufferForVault(
  plainBuffer: Buffer,
  key: Buffer
): { encrypted: Buffer; ivHex: string; tagHex: string; sha256Hash: string } {
  const sha256Hash = crypto.createHash('sha256').update(plainBuffer).digest('hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted,
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    sha256Hash,
  };
}

export function decryptBufferFromVault(
  encryptedBuffer: Buffer,
  ivHex: string,
  tagHex: string,
  key: Buffer
): Buffer {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
}

export function resolveSafeVaultPath(vaultRootDir: string, relPath: string): string {
  const resolvedRoot = path.resolve(vaultRootDir);
  const resolvedTarget = path.resolve(resolvedRoot, relPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Vault path traversal blocked');
  }
  return resolvedTarget;
}

export function generateUnpredictableCaseCode(petitionType: OperationalPetitionType): string {
  const prefixMap: Record<OperationalPetitionType, string> = {
    'Phản ánh': 'PA',
    'Kiến nghị': 'KN',
    'Khiếu nại': 'KL',
    'Tố cáo': 'TC',
  };
  const prefix = prefixMap[petitionType] || 'HS';
  const year = new Date().getFullYear();
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += CASE_CODE_CHARS[crypto.randomInt(0, CASE_CODE_CHARS.length)];
  }
  return `${prefix}-${year}-${suffix}`;
}

export interface FileInspectionResult {
  allowedFormat: boolean;
  detectedMime: string;
  scanStatus: ScanStatus;
  reason: string;
}

const ALLOWED_EXT_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function inspectUploadedFileBuffer(
  originalFilename: string,
  declaredMime: string,
  buf: Buffer
): FileInspectionResult {
  const ext = path.extname(originalFilename).toLowerCase();
  const expectedMime = ALLOWED_EXT_MIME[ext];
  if (!expectedMime) {
    return {
      allowedFormat: false,
      detectedMime: declaredMime || 'application/octet-stream',
      scanStatus: 'QUARANTINED',
      reason: 'Định dạng tệp không thuộc danh mục cho phép (chỉ hỗ trợ PDF, JPG, PNG, DOCX).',
    };
  }

  // Magic-byte verification
  let magicValid = false;
  if (ext === '.pdf') {
    magicValid = buf.subarray(0, 5).toString('ascii') === '%PDF-';
  } else if (ext === '.jpg' || ext === '.jpeg') {
    magicValid = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  } else if (ext === '.png') {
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
  } else if (ext === '.docx') {
    magicValid =
      buf.length >= 4 &&
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      (buf[2] === 0x03 || buf[2] === 0x05) &&
      (buf[3] === 0x04 || buf[3] === 0x06);
  }

  if (!magicValid) {
    return {
      allowedFormat: false,
      detectedMime: expectedMime,
      scanStatus: 'QUARANTINED',
      reason: 'Chữ ký nhị phân (magic-byte) không khớp với phần mở rộng tệp khai báo.',
    };
  }

  // Heuristic malware / EICAR / active script check
  const sampleAscii = buf.subarray(0, Math.min(buf.length, 262_144)).toString('latin1');
  const suspiciousPatterns = [
    'EICAR-STANDARD-ANTIVIRUS-TEST-FILE',
    'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR',
    '<script',
    '/JavaScript',
    '/Launch',
  ];

  for (const pat of suspiciousPatterns) {
    if (sampleAscii.includes(pat)) {
      return {
        allowedFormat: true,
        detectedMime: expectedMime,
        scanStatus: 'QUARANTINED',
        reason: `Phát hiện dấu hiệu mã nhúng/chỉ thị nguy hiểm (${pat}), tệp đã bị cách ly.`,
      };
    }
  }

  return {
    allowedFormat: true,
    detectedMime: expectedMime,
    scanStatus: 'CLEAN',
    reason: 'Tệp hợp lệ và đã vượt qua kiểm tra an toàn.',
  };
}

export function sanitizeDownloadFilename(name: string): string {
  const base = path.basename(name).replace(/[\r\n"\\]/g, '_');
  return base || 'tep-dinh-kem';
}

export function ensureVaultDirectory(vaultDir: string): void {
  fs.mkdirSync(vaultDir, { recursive: true });
}
