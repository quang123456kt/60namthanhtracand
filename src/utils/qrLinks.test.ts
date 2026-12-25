import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCES_DATA } from '../data/references';
import {
  buildBrandedQrPosterSvg,
  buildPrimaryContestQrTargets,
  buildReferenceQrTargets,
  normalizePublishedBaseUrl,
  wrapPosterText,
} from './qrLinks';

test('normalizePublishedBaseUrl validates and cleans published website URLs cleanly', () => {
  const withTrailingSlash = normalizePublishedBaseUrl(
    'https://thanhtra60nam.example.vn/',
    'http://localhost:3000'
  );
  assert.equal(withTrailingSlash.valid, true);
  assert.equal(withTrailingSlash.normalized, 'https://thanhtra60nam.example.vn');

  const withoutScheme = normalizePublishedBaseUrl(
    'thanhtra-cand.vn/du-thi/',
    'http://localhost:3000'
  );
  assert.equal(withoutScheme.valid, true);
  assert.equal(withoutScheme.normalized, 'https://thanhtra-cand.vn/du-thi');

  const invalidSpace = normalizePublishedBaseUrl(
    'https://invalid url.vn',
    'http://localhost:3000'
  );
  assert.equal(invalidSpace.valid, false);
  assert.ok(invalidSpace.error);
});

test('buildPrimaryContestQrTargets & buildReferenceQrTargets cover all 9 required contest destinations', () => {
  const base = 'https://baiduthi.example.vn';
  const primary = buildPrimaryContestQrTargets(base);
  const refs = buildReferenceQrTargets(base, REFERENCES_DATA);

  assert.equal(primary.length, 8);
  assert.equal(refs.length, REFERENCES_DATA.length);

  // Verify exact order numbers covering 1..9 (with 5 dedicated to individual references)
  const orderNums = new Set([...primary.map((i) => i.orderNumber), ...refs.map((r) => r.orderNumber)]);
  assert.deepEqual([...orderNums].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);

  // Verify key deep links resolve accurately
  assert.equal(primary.find((i) => i.categoryKey === 'home')?.fullUrl, 'https://baiduthi.example.vn/');
  assert.equal(
    primary.find((i) => i.categoryKey === 'history')?.fullUrl,
    'https://baiduthi.example.vn/dau-an-60-nam'
  );
  assert.equal(
    primary.find((i) => i.categoryKey === 'library-media')?.fullUrl,
    'https://baiduthi.example.vn/thu-vien-so?tab=media'
  );
  assert.equal(
    primary.find((i) => i.categoryKey === 'references-list')?.fullUrl,
    'https://baiduthi.example.vn/tai-lieu'
  );
  assert.equal(
    primary.find((i) => i.categoryKey === 'full-essay')?.fullUrl,
    'https://baiduthi.example.vn/thu-vien-so?read=full'
  );
  assert.equal(
    primary.find((i) => i.categoryKey === 'innovation')?.fullUrl,
    'https://baiduthi.example.vn/sang-kien'
  );
  assert.equal(
    primary.find((i) => i.categoryKey === 'petition-sim')?.fullUrl,
    'https://baiduthi.example.vn/tiep-nhan'
  );
  assert.equal(
    primary.find((i) => i.categoryKey === 'judge-mode')?.fullUrl,
    'https://baiduthi.example.vn/?judge=1'
  );

  // Reference deep links
  assert.equal(refs[0].fullUrl, 'https://baiduthi.example.vn/tai-lieu?ref=ref-01');
  assert.equal(refs[2].fullUrl, 'https://baiduthi.example.vn/tai-lieu?ref=ref-03');
});

test('buildBrandedQrPosterSvg produces maroon-and-gold print poster SVG containing real QR paths and caption', () => {
  const sampleQrMarkup =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><path d="M0 0h29v29H0z" fill="#ffffff"/><path d="M1 1h7v7H1z" fill="#111827"/></svg>';
  const poster = buildBrandedQrPosterSvg({
    title: 'Toàn văn bài dự thi',
    subtitle: 'Sách điện tử lật trang 60 năm Thanh tra CAND',
    targetUrl: 'https://baiduthi.example.vn/thu-vien-so?read=full',
    qrSvgMarkup: sampleQrMarkup,
  });

  assert.ok(poster.includes('#800000'));
  assert.ok(poster.includes('#D4AF37'));
  assert.ok(poster.includes('Quét mã để trải nghiệm'));
  assert.ok(poster.includes('viewBox="0 0 29 29"'));
  assert.ok(poster.includes('M1 1h7v7H1z'));
  assert.ok(poster.includes('Toàn văn bài dự thi'));
});

test('wrapPosterText wraps long Vietnamese titles cleanly without losing words', () => {
  const lines = wrapPosterText(
    'Quyết định số 295/QĐ-BCA ngày 28/5/1967 về việc thành lập Ban Thanh tra Bộ Công an',
    34,
    3
  );
  assert.ok(lines.length >= 2 && lines.length <= 3);
  assert.ok(lines.every((l) => l.length <= 34));
});
