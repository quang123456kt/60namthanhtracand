export interface ProvinceEntry {
  code: string;
  order: number;
  name: string;
  regionHint?: string;
}

/**
 * Danh sách 34 tỉnh, thành phố theo đúng thứ tự do tác giả cung cấp
 * kèm hình ảnh bản đồ nguồn VnExpress.
 * Lưu ý: Không tự tạo địa chỉ, số điện thoại, email hay thẩm quyền tiếp nhận
 * khi chưa có dữ liệu xác thực từ đơn vị có thẩm quyền.
 */
export const VIETNAM_PROVINCES_34: readonly ProvinceEntry[] = [
  { code: '01', order: 1, name: 'Tuyên Quang' },
  { code: '02', order: 2, name: 'Cao Bằng' },
  { code: '03', order: 3, name: 'Lai Châu' },
  { code: '04', order: 4, name: 'Lào Cai' },
  { code: '05', order: 5, name: 'Thái Nguyên' },
  { code: '06', order: 6, name: 'Điện Biên' },
  { code: '07', order: 7, name: 'Lạng Sơn' },
  { code: '08', order: 8, name: 'Sơn La' },
  { code: '09', order: 9, name: 'Phú Thọ' },
  { code: '10', order: 10, name: 'Bắc Ninh' },
  { code: '11', order: 11, name: 'Quảng Ninh' },
  { code: '12', order: 12, name: 'Hà Nội' },
  { code: '13', order: 13, name: 'Hải Phòng' },
  { code: '14', order: 14, name: 'Hưng Yên' },
  { code: '15', order: 15, name: 'Ninh Bình' },
  { code: '16', order: 16, name: 'Thanh Hóa' },
  { code: '17', order: 17, name: 'Nghệ An' },
  { code: '18', order: 18, name: 'Hà Tĩnh' },
  { code: '19', order: 19, name: 'Quảng Trị' },
  { code: '20', order: 20, name: 'Huế' },
  { code: '21', order: 21, name: 'Đà Nẵng' },
  { code: '22', order: 22, name: 'Quảng Ngãi' },
  { code: '23', order: 23, name: 'Gia Lai' },
  { code: '24', order: 24, name: 'Đắk Lắk' },
  { code: '25', order: 25, name: 'Khánh Hòa' },
  { code: '26', order: 26, name: 'Lâm Đồng' },
  { code: '27', order: 27, name: 'Đồng Nai' },
  { code: '28', order: 28, name: 'Tây Ninh' },
  { code: '29', order: 29, name: 'Thành phố Hồ Chí Minh' },
  { code: '30', order: 30, name: 'Đồng Tháp' },
  { code: '31', order: 31, name: 'An Giang' },
  { code: '32', order: 32, name: 'Vĩnh Long' },
  { code: '33', order: 33, name: 'Cần Thơ' },
  { code: '34', order: 34, name: 'Cà Mau' },
] as const;

export function normalizeVietnameseSearch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function filterProvinces(
  query: string,
  list: readonly ProvinceEntry[] = VIETNAM_PROVINCES_34
): ProvinceEntry[] {
  const normalizedQuery = normalizeVietnameseSearch(query);
  if (!normalizedQuery) return [...list];

  return list.filter((item) => {
    const normalizedName = normalizeVietnameseSearch(item.name);
    return (
      normalizedName.includes(normalizedQuery) ||
      item.code.includes(normalizedQuery) ||
      String(item.order) === normalizedQuery
    );
  });
}

export function findProvinceByName(
  name: string,
  list: readonly ProvinceEntry[] = VIETNAM_PROVINCES_34
): ProvinceEntry | null {
  const target = normalizeVietnameseSearch(name);
  if (!target) return null;
  return (
    list.find((item) => normalizeVietnameseSearch(item.name) === target) || null
  );
}

export function clampMapZoom(nextZoom: number, min = 1, max = 3): number {
  return Math.round(Math.min(max, Math.max(min, nextZoom)) * 100) / 100;
}

export function buildPetitionRouteForProvince(provinceName: string): string {
  const clean = provinceName.trim();
  if (!clean) return '/tiep-nhan';
  return `/tiep-nhan?province=${encodeURIComponent(clean)}`;
}
