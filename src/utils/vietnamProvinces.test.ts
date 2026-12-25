import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIETNAM_PROVINCES_34,
  normalizeVietnameseSearch,
  filterProvinces,
  findProvinceByName,
  clampMapZoom,
  buildPetitionRouteForProvince,
} from './vietnamProvinces';

test('VIETNAM_PROVINCES_34 contains exactly 34 ordered localities with exact user list', () => {
  assert.equal(VIETNAM_PROVINCES_34.length, 34);
  assert.equal(VIETNAM_PROVINCES_34[0].code, '01');
  assert.equal(VIETNAM_PROVINCES_34[0].name, 'Tuyên Quang');
  assert.equal(VIETNAM_PROVINCES_34[11].name, 'Hà Nội');
  assert.equal(VIETNAM_PROVINCES_34[19].name, 'Huế');
  assert.equal(VIETNAM_PROVINCES_34[28].name, 'Thành phố Hồ Chí Minh');
  assert.equal(VIETNAM_PROVINCES_34[33].code, '34');
  assert.equal(VIETNAM_PROVINCES_34[33].name, 'Cà Mau');
  const uniqueNames = new Set(VIETNAM_PROVINCES_34.map((p) => p.name));
  assert.equal(uniqueNames.size, 34);
});

test('normalizeVietnameseSearch strips accents and converts đ/Đ cleanly', () => {
  assert.equal(normalizeVietnameseSearch('Đắk Lắk'), 'dak lak');
  assert.equal(normalizeVietnameseSearch('Đồng Tháp'), 'dong thap');
  assert.equal(normalizeVietnameseSearch('Thành phố Hồ Chí Minh'), 'thanh pho ho chi minh');
});

test('filterProvinces supports accented, unaccented, and code queries', () => {
  assert.equal(filterProvinces('').length, 34);
  assert.deepEqual(
    filterProvinces('da nang').map((p) => p.name),
    ['Đà Nẵng']
  );
  assert.deepEqual(
    filterProvinces('Đắk Lắk').map((p) => p.name),
    ['Đắk Lắk']
  );
  assert.deepEqual(
    filterProvinces('ho chi minh').map((p) => p.name),
    ['Thành phố Hồ Chí Minh']
  );
  assert.deepEqual(
    filterProvinces('dong').map((p) => p.name),
    ['Lâm Đồng', 'Đồng Nai', 'Đồng Tháp']
  );
  assert.deepEqual(
    filterProvinces('20').map((p) => p.name),
    ['Huế']
  );
  assert.deepEqual(filterProvinces('khong ton tai'), []);
});

test('findProvinceByName, clampMapZoom, and buildPetitionRouteForProvince behave accurately', () => {
  assert.equal(findProvinceByName('ha noi')?.code, '12');
  assert.equal(findProvinceByName('unknown'), null);
  assert.equal(clampMapZoom(0.5), 1);
  assert.equal(clampMapZoom(1.5), 1.5);
  assert.equal(clampMapZoom(5), 3);
  assert.equal(
    buildPetitionRouteForProvince('Thành phố Hồ Chí Minh'),
    '/tiep-nhan?province=Th%C3%A0nh%20ph%E1%BB%91%20H%E1%BB%93%20Ch%C3%AD%20Minh'
  );
  assert.equal(buildPetitionRouteForProvince(''), '/tiep-nhan');
});
