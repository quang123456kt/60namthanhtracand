import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createOperationalServer } from '../../server.ts';
import { hashPassword } from './security.ts';
import {
  inspectSiteImageBuffer,
  isSafeImageUrl,
  isValidAssetId,
  isValidMediaFilename,
  resolveSafeMediaPath,
} from './mediaValidation.ts';

// Minimal valid 1x1 PNG buffer
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

// Minimal valid JPEG SOI + APP0 header
const VALID_JPEG = Buffer.from('ffd8ffe000104a46494600010101004800480000ffd9', 'hex');

// Minimal valid WebP RIFF/WEBP header
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x10, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);

describe('mediaValidation pure unit checks', () => {
  it('accepts valid PNG, JPEG, and WebP buffers', () => {
    assert.equal(inspectSiteImageBuffer('photo.png', 'image/png', VALID_PNG).valid, true);
    assert.equal(inspectSiteImageBuffer('photo.jpg', 'image/jpeg', VALID_JPEG).valid, true);
    assert.equal(inspectSiteImageBuffer('photo.webp', 'image/webp', VALID_WEBP).valid, true);
  });

  it('rejects SVG, HTML, and spoofed JPEG payloads', () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    assert.equal(inspectSiteImageBuffer('evil.svg', 'image/svg+xml', svg).valid, false);
    assert.equal(inspectSiteImageBuffer('evil.html', 'text/html', svg).valid, false);
    assert.equal(
      inspectSiteImageBuffer('spoof.jpg', 'image/jpeg', Buffer.from('<html><script>alert(1)</script></html>')).valid,
      false
    );
  });

  it('validates assetId, URLs, and blocks path traversal', () => {
    assert.equal(isValidAssetId('img-archival-qd295'), true);
    assert.equal(isValidAssetId('../etc/passwd'), false);
    assert.equal(isSafeImageUrl('https://bocongan.gov.vn/photo.jpg'), true);
    assert.equal(isSafeImageUrl('/api/media/files/00000000-0000-0000-0000-000000000000.png'), true);
    assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
    assert.equal(isSafeImageUrl('//evil.example/a.png'), false);
    assert.equal(isSafeImageUrl('/api/media/files/../../secret.db'), false);
    assert.equal(isValidMediaFilename('11111111-1111-1111-1111-111111111111.png'), true);
    assert.equal(isValidMediaFilename('../secret.png'), false);
    assert.throws(() => resolveSafeMediaPath('/tmp/media', '../secret.png'));
  });
});

describe('media upload & persistent overrides API', () => {
  let tmpDir = '';
  let baseUrl = '';
  let serverInstance: Awaited<ReturnType<typeof createOperationalServer>>;
  let adminToken = '';
  let officerToken = '';
  let citizenToken = '';
  let uploadedUrl = '';
  let uploadedFilename = '';

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-media-test-'));
    serverInstance = await createOperationalServer({
      dbPath: path.join(tmpDir, 'test.db'),
      vaultDir: path.join(tmpDir, 'vault'),
      mediaDir: path.join(tmpDir, 'media'),
      serveFrontend: false,
    });

    await new Promise<void>((resolve) => {
      serverInstance.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = serverInstance.httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const pwHash = hashPassword('TestPass@2026!');
    const admin = serverInstance.repo.createUser({
      username: 'admin_media',
      fullName: 'Quản trị viên Ảnh',
      passwordHash: pwHash,
      roleCode: 'QUAN_TRI_VIEN',
      departmentId: 'dept-tt-bca',
      email: 'admin_media@example.local',
      phone: '0900000001',
    });
    const officer = serverInstance.repo.createUser({
      username: 'officer_media',
      fullName: 'Cán bộ thường',
      passwordHash: pwHash,
      roleCode: 'CAN_BO_XU_LY',
      departmentId: 'dept-tiep-cong-dan',
      email: 'officer_media@example.local',
      phone: '0900000002',
    });
    const citizen = serverInstance.repo.createUser({
      username: 'citizen_media',
      fullName: 'Công dân',
      passwordHash: pwHash,
      roleCode: 'CONG_DAN',
      email: 'citizen_media@example.local',
      phone: '0900000003',
    });

    adminToken = 'tok-admin-media-test-0001';
    officerToken = 'tok-officer-media-test-0002';
    citizenToken = 'tok-citizen-media-test-0003';
    serverInstance.repo.createSession(admin.id, adminToken, 1);
    serverInstance.repo.createSession(officer.id, officerToken, 1);
    serverInstance.repo.createSession(citizen.id, citizenToken, 1);
  });

  after(async () => {
    await serverInstance.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('blocks anonymous, citizen, and regular officer from uploading or updating overrides', async () => {
    const fd = new FormData();
    fd.append('image', new Blob([VALID_PNG], { type: 'image/png' }), 'test.png');

    const anonRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'ThanhTraSo-Client' },
      body: fd,
    });
    assert.equal(anonRes.status, 401);

    const citizenRes = await fetch(`${baseUrl}/api/media/overrides/img-archival-qd295`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ThanhTraSo-Client',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({ src: 'https://example.com/a.jpg' }),
    });
    assert.equal(citizenRes.status, 403);

    const officerRes = await fetch(`${baseUrl}/api/media/overrides/img-archival-qd295`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ThanhTraSo-Client',
        Authorization: `Bearer ${officerToken}`,
      },
      body: JSON.stringify({ src: 'https://example.com/a.jpg' }),
    });
    assert.equal(officerRes.status, 403);
  });

  it('rejects SVG upload even for admin', async () => {
    const fd = new FormData();
    fd.append(
      'image',
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], { type: 'image/svg+xml' }),
      'bad.svg'
    );
    const res = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: {
        'X-Requested-With': 'ThanhTraSo-Client',
        Authorization: `Bearer ${adminToken}`,
      },
      body: fd,
    });
    assert.equal(res.status, 400);
  });

  it('allows admin to upload PNG, serves it with nosniff, persists override, and exposes publicly', async () => {
    const fd = new FormData();
    fd.append('image', new Blob([VALID_PNG], { type: 'image/png' }), 'qd295.png');

    const uploadRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: {
        'X-Requested-With': 'ThanhTraSo-Client',
        Authorization: `Bearer ${adminToken}`,
      },
      body: fd,
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as { url: string; filename: string; mimeType: string };
    assert.ok(uploaded.url.startsWith('/api/media/files/'));
    assert.equal(uploaded.mimeType, 'image/png');
    uploadedUrl = uploaded.url;
    uploadedFilename = uploaded.filename;

    // Serve image publicly with nosniff
    const fileRes = await fetch(`${baseUrl}${uploadedUrl}`);
    assert.equal(fileRes.status, 200);
    assert.equal(fileRes.headers.get('content-type'), 'image/png');
    assert.equal(fileRes.headers.get('x-content-type-options'), 'nosniff');

    // Path traversal blocked
    const travRes = await fetch(`${baseUrl}/api/media/files/..%2Ftest.db`);
    assert.equal(travRes.status, 400);

    // Save override
    const saveRes = await fetch(`${baseUrl}/api/media/overrides/img-archival-qd295`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ThanhTraSo-Client',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        src: uploadedUrl,
        caption: 'Bản scan chính thức Quyết định số 295/QĐ-BCA',
        provider: 'Bảo tàng CAND',
        verificationStatus: 'Đã kiểm chứng nguồn công khai',
      }),
    });
    assert.equal(saveRes.status, 200);

    // Reject javascript: URL
    const badUrlRes = await fetch(`${baseUrl}/api/media/overrides/img-archival-qd295`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ThanhTraSo-Client',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ src: 'javascript:alert(1)' }),
    });
    assert.equal(badUrlRes.status, 400);

    // Public list includes the saved override
    const listRes = await fetch(`${baseUrl}/api/media/overrides`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { map: Record<string, { src: string; caption: string }> };
    assert.equal(listJson.map['img-archival-qd295']?.src, uploadedUrl);
    assert.equal(
      listJson.map['img-archival-qd295']?.caption,
      'Bản scan chính thức Quyết định số 295/QĐ-BCA'
    );
  });

  it('resets override and cleans up orphaned uploaded file', async () => {
    const delRes = await fetch(`${baseUrl}/api/media/overrides/img-archival-qd295`, {
      method: 'DELETE',
      headers: {
        'X-Requested-With': 'ThanhTraSo-Client',
        Authorization: `Bearer ${adminToken}`,
      },
    });
    assert.equal(delRes.status, 200);

    const listRes = await fetch(`${baseUrl}/api/media/overrides`);
    const listJson = (await listRes.json()) as { map: Record<string, unknown> };
    assert.equal(listJson.map['img-archival-qd295'], undefined);

    const diskPath = path.join(tmpDir, 'media', uploadedFilename);
    assert.equal(fs.existsSync(diskPath), false);
  });
});
