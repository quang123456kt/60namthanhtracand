/**
 * Official visual asset configuration.
 *
 * Strictly forbids referencing non-existent files or substituting AI-generated/placeholder emblems.
 * Once the 3 original attached images are placed under `public/images/` (and converted/cropped
 * for transparent emblems & map-only crop), update the `src` fields below to the verified paths.
 */

export interface OfficialAssetSlot {
  /** Verified runtime URL under `/images/...`, or `null` when the source file has not been uploaded yet. */
  src: string | null;
  /** Vietnamese accessible alt text. */
  alt: string;
  /** Original uploaded filename requested by the user. */
  expectedSourceFilename: string;
  /** Recommended upload location inside the repository. */
  uploadTargetPath: string;
  /** Final optimized output path referenced after processing. */
  optimizedOutputPath: string;
}

export const OFFICIAL_ASSETS = {
  congAnHieu: {
    src: null,
    alt: 'Công an hiệu của lực lượng Công an nhân dân Việt Nam',
    expectedSourceFilename: 'cong-an-hieu.jpg',
    uploadTargetPath: 'public/images/branding/cong-an-hieu.jpg',
    optimizedOutputPath: 'public/images/branding/cong-an-hieu.webp',
  } satisfies OfficialAssetSlot,

  thanhTraBca: {
    src: '/images/branding/thanh-tra-bo-cong-an.webp',
    alt: 'Biểu tượng Thanh tra Bộ Công an',
    expectedSourceFilename: 'inspectorate-of-msp.jpeg',
    uploadTargetPath: 'public/images/branding/inspectorate-of-msp.jpeg',
    optimizedOutputPath: 'public/images/branding/thanh-tra-bo-cong-an.webp',
  } satisfies OfficialAssetSlot,

  vietnamMap34: {
    src: '/images/maps/ban-do-viet-nam-34-tinh.webp',
    alt: 'Bản đồ 34 tỉnh, thành phố Việt Nam (bao gồm quần đảo Hoàng Sa và Trường Sa) – Nguồn: VnExpress',
    expectedSourceFilename:
      'Ban-do-34-tinh-thanh-sau-sap-nhap-25-1749815432-741-width1683height5119.jpg',
    uploadTargetPath: 'public/images/maps/ban-do-goc.jpg',
    optimizedOutputPath: 'public/images/maps/ban-do-viet-nam-34-tinh.webp',
  } satisfies OfficialAssetSlot,
} as const;

export const VIETNAM_MAP_SOURCE_ATTRIBUTION = 'Nguồn ảnh bản đồ: VnExpress';
