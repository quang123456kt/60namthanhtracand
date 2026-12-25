export type PetitionType = 'Khiếu nại' | 'Tố cáo' | 'Kiến nghị' | 'Phản ánh';

export type CaseStatus =
  | 'Đã tạo hồ sơ mẫu'
  | 'Chờ kiểm tra'
  | 'Đã phân loại'
  | 'Đã chuyển bộ phận phụ trách'
  | 'Đang xem xét'
  | 'Cần bổ sung thông tin'
  | 'Đã có kết quả'
  | 'Hoàn thành';

export type CaseDomain =
  | 'Trật tự, an toàn giao thông'
  | 'Cư trú và căn cước'
  | 'Phòng cháy, chữa cháy'
  | 'Quản lý hành chính về trật tự xã hội'
  | 'Điều lệnh và kỷ luật công vụ'
  | 'Thủ tục tiếp công dân';

export type ImageVerificationStatus =
  | 'Đồ họa minh họa dự thi'
  | 'Đã kiểm chứng nguồn công khai'
  | 'Chờ tác giả bổ sung ảnh chính thức';

export type ImageLicenseStatus =
  | 'Tư liệu đồ họa nội bộ dự thi'
  | 'Nguồn công khai hợp lệ (Chờ xác nhận tác giả)'
  | 'Cần tác giả kiểm tra bản quyền trước khi nộp';

export interface ImageAssetRecord {
  id: string;
  orderLabel: string;
  name: string;
  src: string;
  title: string;
  caption: string;
  timePeriod: string;
  location: string;
  author: string;
  provider: string;
  sourceArticleUrl: string;
  sectionUsed: string;
  verificationStatus: ImageVerificationStatus;
  licenseStatus: ImageLicenseStatus;
  altText: string;
  fallbackGraphic?: 'lotus-vitrine' | 'dongson-hall' | 'cand-digital-hub' | 'cand-archival-slot' | 'author-portrait';
  recommendedSource?: string;
}

export type LegalStatus =
  | 'Còn hiệu lực'
  | 'Hết hiệu lực một phần'
  | 'Hết hiệu lực toàn bộ'
  | 'Chưa có hiệu lực'
  | 'Chưa kiểm chứng';

export type LegalTopicGroup =
  | '1. Hiến pháp và tổ chức bộ máy'
  | '2. Luật và Nghị định về Thanh tra'
  | '3. Tiếp công dân'
  | '4. Khiếu nại'
  | '5. Tố cáo và bảo vệ người tố cáo'
  | '6. Tiếp nhận, phân loại, xử lý đơn'
  | '7. Tố giác, tin báo về tội phạm và phân định thẩm quyền'
  | '8. Bảo vệ dữ liệu cá nhân'
  | '9. Giao dịch điện tử, an ninh mạng, bảo vệ bí mật nhà nước'
  | '10. Văn kiện lịch sử và chỉ đạo của Đảng, Bộ Công an';

export interface LegalDocumentRecord {
  id: string;
  topicGroup: LegalTopicGroup;
  documentNumber: string;
  title: string;
  issuer: string;
  issuedDate: string;
  effectiveDate: string;
  expiredDate: string;
  legalStatus: LegalStatus;
  amendedBy: string;
  replacedBy: string;
  appliedProvisions: string;
  officialUrl: string;
  pdfFileName: string;
  lastVerifiedDate: string;
  summary: string;
  amendmentHistory: string[];
  relatedDocIds: string[];
  previewExcerpt: string[];
  notes?: string;
}

export interface CaseTimelineEvent {
  id: string;
  status: CaseStatus;
  timestamp: string;
  department: string;
  summary: string;
  note: string;
}

export interface CaseAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

export interface MockCitizenProfile {
  id: string;
  fullName: string;
  birthYear: number;
  maskedId: string;
  address: string;
  maskedPhone: string;
  sampleEmail: string;
  groupLabel: string;
}

export interface FictionalScenario {
  id: string;
  suggestedType: PetitionType;
  domain: CaseDomain;
  title: string;
  occurredAt: string;
  location: string;
  relatedParty: string;
  content: string;
  request: string;
  sampleAttachments: {
    name: string;
    kind: 'PDF' | 'Hình ảnh' | 'Âm thanh' | 'Video';
    sizeLabel: string;
  }[];
}

export interface MockCase {
  caseCode: string;
  createdAt: string;
  petitionType: PetitionType;
  title: string;
  content: string;
  request: string;
  domain: CaseDomain;
  citizenProfile: MockCitizenProfile;
  occurredAt: string;
  location: string;
  relatedParty: string;
  attachments: {
    name: string;
    kind: 'PDF' | 'Hình ảnh' | 'Âm thanh' | 'Video';
    sizeLabel: string;
  }[];
  assignedDepartment: string;
  assignedOfficer: string;
  deadlineDate: string;
  isNearDeadline: boolean;
  isOverdue: boolean;
  status: CaseStatus;
  aiSuggestedType: PetitionType;
  aiSuggestedDomain: CaseDomain;
  aiConfidenceNote: string;
  duplicateWarning: string | null;
  sampleOutcomeSummary: string;
  satisfactionRating?: number;
  satisfactionComment?: string;
  timeline: CaseTimelineEvent[];
  auditLog: CaseAuditEntry[];
}

export interface HistoricalPeriod {
  id: string;
  orderNumber: string;
  periodLabel: string;
  title: string;
  subtitle: string;
  milestoneHighlight: string;
  context: string;
  organization: string;
  keyTasks: string[];
  notableResults: string[];
  mediaCaption: string;
  mediaStatus: 'verified-illustration' | 'pending-author-media';
  imageAssetId?: string;
  historicalSignificance: string;
  lessonsLearned: string;
  referenceIds: string[];
  isFutureOrientation?: boolean;
}

export type ReferenceGroup =
  | 'Văn kiện của Đảng'
  | 'Văn bản quy phạm pháp luật'
  | 'Văn bản công khai của Bộ Công an'
  | 'Sách và tài liệu lịch sử'
  | 'Giáo trình, tài liệu nghiên cứu'
  | 'Báo chí, tạp chí'
  | 'Cổng thông tin điện tử'
  | 'Hình ảnh, video, tư liệu khác';

export interface ReferenceItem {
  id: string;
  indexNumber: number;
  code: string;
  citationTag: string;
  title: string;
  group: ReferenceGroup;
  authorOrIssuer: string;
  documentNumber: string;
  issuedDate: string;
  publisher: string;
  summary: string;
  citedPages: string;
  usedInChapters: string[];
  officialUrl: string;
  accessedDate: string;
  publicPdfAvailable: boolean;
  publicPdfPages?: string[];
  verificationStatus: 'Đã kiểm chứng nguồn công khai' | 'Chờ tác giả bổ sung bản scan';
  usageRole: 'Tài liệu tác giả đã sử dụng' | 'Tài liệu gợi ý đọc thêm';
  legalStatus?: LegalStatus;
}

export type LibraryCategory =
  | 'Thư viện ảnh lịch sử'
  | 'Thư viện video'
  | 'Phim tư liệu'
  | 'Văn bản, tài liệu'
  | 'Infographic'
  | 'Bài viết chuyên đề'
  | 'Bài dự thi điện tử';

export interface GalleryItem {
  id: string;
  title: string;
  category: LibraryCategory;
  year: number;
  topic: string;
  summary: string;
  source: string;
  caption: string;
  imageUrl?: string;
  imageAssetId?: string;
  videoUrl?: string;
  isSampleFrame: boolean;
  publicAllowed: boolean;
  hasPdfPreview?: boolean;
  pdfContentPages?: string[];
  durationLabel?: string;
}

export type AchievementCategory =
  | 'Các thế hệ lãnh đạo'
  | 'Thành tích nổi bật'
  | 'Phần thưởng cao quý'
  | 'Tập thể, cá nhân tiêu biểu'
  | 'Câu chuyện nghề Thanh tra'
  | 'Tấm gương tận tụy'
  | 'Bài học kinh nghiệm';

export interface AchievementCardItem {
  id: string;
  category: AchievementCategory;
  title: string;
  period: string;
  shortDescription: string;
  fullNarrative: string;
  sourceCitation: string;
  referenceId?: string;
  imageAssetId?: string;
  verificationNote: string;
  isPendingAuthorData?: boolean;
}

export interface FaqItem {
  id: string;
  topic:
    | 'Lịch sử 60 năm'
    | 'Tài liệu tham khảo'
    | 'Phân biệt khiếu nại & tố cáo'
    | 'Hướng dẫn thực hiện'
    | 'Tra cứu hồ sơ mẫu'
    | 'Giới thiệu sáng kiến'
    | 'Câu hỏi thường gặp';
  question: string;
  answer: string;
  legalBasisName: string;
  documentNumber: string;
  appliedArticles: string;
  legalStatusLabel: LegalStatus;
  officialUrl: string;
  lastVerifiedDate: string;
  relatedRoute?: string;
  relatedRouteLabel?: string;
  sourceNote?: string;
  keywords?: string[];
}

export type NarrationStatus = 'idle' | 'playing' | 'paused' | 'unsupported';

export interface MuseumArtifact {
  id: string;
  accessionCode: string;
  title: string;
  era: string;
  artifactType:
    | 'Văn bản lịch sử'
    | 'Huấn thị tư tưởng'
    | 'Hiện vật số hóa'
    | 'Văn bản pháp luật'
    | 'Mô hình chuyển đổi số';
  verificationStatus:
    | 'Đã kiểm chứng nguồn công khai'
    | 'Mô hình minh họa dự thi'
    | 'Chờ tác giả bổ sung bản gốc';
  summary: string;
  detailedDescription: string;
  dimensionsOrFormat: string;
  referenceId?: string;
  referenceTag?: string;
}

export interface MuseumArchivalPhoto {
  id: string;
  title: string;
  caption: string;
  imageUrl?: string;
  imageAssetId?: string;
  isSampleFrame: boolean;
  sourceLabel: string;
}

export interface MuseumGalleryRoom {
  id: 'phong-1' | 'phong-2' | 'phong-3' | 'phong-4' | 'phong-5' | 'phong-6';
  roomNumber: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  periodSpan: string;
  themeColor: 'crimson' | 'stone' | 'gold' | 'emerald';
  heroImageUrl: string;
  heroImageAssetId?: string;
  heroImageAlt: string;
  heroImageCaption: string;
  introduction: string;
  curatorialFocus: string;
  verifiedNarrationScript: string;
  narrationSourceSummary: string;
  artifacts: MuseumArtifact[];
  archivalPhotos: MuseumArchivalPhoto[];
  referenceIds: string[];
  timelinePeriodIds: string[];
  achievementIds?: string[];
  mapPosition: {
    x: number;
    y: number;
    wingName: string;
  };
}

export type DemoScenarioId =
  | 'demo-1'
  | 'demo-2'
  | 'demo-3'
  | 'demo-4'
  | 'demo-5'
  | 'demo-6'
  | 'demo-7'
  | 'demo-8'
  | 'demo-9'
  | 'demo-10';

export type AiPipelineStageKey =
  | 'read-content'
  | 'summarize-case'
  | 'check-fields'
  | 'suggest-classification'
  | 'detect-similar'
  | 'propose-routing'
  | 'deadline-warning'
  | 'await-officer';

export interface AiPipelineStageMeta {
  key: AiPipelineStageKey;
  stepNumber: number;
  title: string;
  actionVerb: string;
}

export interface SampleDocumentAttachment {
  id: string;
  name: string;
  kind: 'PDF' | 'Hình ảnh' | 'Âm thanh' | 'Video';
  sizeLabel: string;
  fictionalPreviewText: string;
}

export interface InitiativeDemoScenario {
  id: DemoScenarioId;
  shortLabel: string;
  scenarioGroup: 'Cơ bản theo loại đơn' | 'Tình huống nghiệp vụ đặc thù';
  scenarioTitle: string;
  citizenGoal: string;
  isUncertainType?: boolean;
  isIncompleteOrAnonymous?: boolean;
  isCriminalSignCase?: boolean;
  defaultCaseCode: string;
  citizenChoiceLabel: string;
  citizenProfile: MockCitizenProfile;
  title: string;
  occurredAt: string;
  location: string;
  relatedParty: string;
  content: string;
  request: string;
  sampleDocuments: SampleDocumentAttachment[];
  aiSimulation: {
    summary: string;
    completenessStatus: string;
    missingOrClarifyItems: string[];
    suggestedType: PetitionType | 'Cần phân tách / xem xét thêm';
    suggestedDomain: CaseDomain;
    legalReferenceNote: string;
    workflowDistinctionNote: string;
    similarCaseCode: string;
    similarCaseTitle: string;
    similarReason: string;
    proposedDepartment: string;
    proposedSteps: string[];
    deadlineAlertLevel: 'warning' | 'urgent' | 'normal';
    deadlineAlertLabel: string;
    deadlineDateMock: string;
    uncertaintyGuidance?: {
      question: string;
      options: {
        label: string;
        targetType: PetitionType;
        basis: string;
      }[];
    };
  };
  illustrativeWorkflow: {
    step: number;
    actor: 'Công dân' | 'AI mô phỏng' | 'Cán bộ';
    title: string;
    detail: string;
  }[];
}
