import type { WorkTeamCode } from './organization.ts';

export type RoleCode =
  | 'CONG_DAN'
  | 'CAN_BO_TIEP_NHAN'
  | 'CAN_BO_XU_LY'
  | 'LANH_DAO'
  | 'QUAN_TRI_VIEN';

export type AccountStatus = 'ACTIVE' | 'LOCKED' | 'PENDING_VERIFY';

export type AppEnvMode = 'STAGING' | 'PRODUCTION';

export type OperationalPetitionType = 'Phản ánh' | 'Kiến nghị' | 'Khiếu nại' | 'Tố cáo';

export type CaseLifecycleStatus =
  | 'NHAP'
  | 'DA_GUI'
  | 'CHO_BO_SUNG'
  | 'DA_TIEP_NHAN'
  | 'DANG_XU_LY'
  | 'CHO_PHE_DUYET'
  | 'YEU_CAU_CHINH_SUA'
  | 'DA_CO_KET_QUA'
  | 'HOAN_THANH'
  | 'CHUYEN_CO_QUAN_THAM_QUYEN';

export type SlaBadge = 'NHAP' | 'BINH_THUONG' | 'SAP_DEN_HAN' | 'QUA_HAN' | 'HOAN_THANH';

export type ScanStatus = 'PENDING' | 'CLEAN' | 'QUARANTINED';

export type ApprovalDecision = 'PENDING' | 'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED';

export interface RoleRecord {
  code: RoleCode;
  name: string;
  description: string;
}

export interface DepartmentRecord {
  id: string;
  code: string;
  name: string;
  level: string;
  parentId: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface UserPublicRecord {
  id: string;
  username: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  roleCode: RoleCode;
  roleName: string;
  departmentId: string | null;
  departmentName: string | null;
  status: AccountStatus;
  isTemporarilyLocked?: boolean;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
  otpVerifiedAt: string | null;
  maskedCccd: string | null;
  contactAddress: string | null;
  wardProvince: string | null;
  badgeNumber: string | null;
  rankTitle: string | null;
  positionTitle: string | null;
  provinceName?: string | null;
  communeUnitName?: string | null;
  workTeamCode?: WorkTeamCode | string | null;
  workTeamName?: string | null;
  workPhone?: string | null;
  workEmail?: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface UserAuthRecord extends UserPublicRecord {
  passwordHash: string;
  mfaSecretEnc: string | null;
  failedLoginAttempts: number;
  lockedUntil: string | null;
}

export interface CaseCategoryRecord {
  id: string;
  code: string;
  petitionType: OperationalPetitionType;
  name: string;
  legalBasis: string;
  defaultSlaDays: number;
  onlineEnabled: boolean;
  requiresFormalApproval: boolean;
  defaultDepartmentId: string | null;
  description: string;
}

export interface CaseRecord {
  id: string;
  caseCode: string;
  citizenUserId: string;
  categoryId: string;
  categoryName?: string;
  petitionType: OperationalPetitionType;
  domainName: string;
  title: string;
  content: string;
  requestText: string;
  occurredAtText: string;
  locationText: string;
  relatedParty: string;
  senderNameSnapshot: string;
  senderPhoneSnapshot: string;
  senderEmailSnapshot: string;
  senderAddressSnapshot: string;
  isAnonymousProtected: boolean;
  status: CaseLifecycleStatus;
  priority: 'BINH_THUONG' | 'UU_TIEN' | 'KHAN';
  currentDepartmentId: string | null;
  currentDepartmentName?: string | null;
  assignedTeamCode?: WorkTeamCode | string | null;
  assignedTeamName?: string | null;
  coTeamCode?: WorkTeamCode | string | null;
  coTeamName?: string | null;
  assignedStaffId: string | null;
  assignedStaffName?: string | null;
  submittedAt: string | null;
  receivedAt: string | null;
  dueAt: string | null;
  completedAt: string | null;
  citizenViewedAt: string | null;
  aiSummaryHint: string | null;
  duplicateHintCode: string | null;
  createdAt: string;
  updatedAt: string;
  slaBadge?: SlaBadge;
}

export interface CaseAttachmentRecord {
  id: string;
  caseId: string;
  uploadedBy: string;
  ownerScope: 'CITIZEN_SUBMISSION' | 'CITIZEN_SUPPLEMENT' | 'OFFICER_RESPONSE';
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  sha256Hash: string;
  storageRelPath: string;
  encryptionIv: string;
  encryptionTag: string;
  scanStatus: ScanStatus;
  isPublicToCitizen: boolean;
  createdAt: string;
}

export interface CaseAssignmentRecord {
  id: string;
  caseId: string;
  caseCode?: string;
  caseTitle?: string;
  caseStatus?: CaseLifecycleStatus;
  departmentId: string;
  departmentName?: string;
  leadTeamCode: WorkTeamCode | string | null;
  leadTeamName: string | null;
  coDepartmentId: string | null;
  coTeamCode: WorkTeamCode | string | null;
  coTeamName: string | null;
  primaryStaffId: string;
  primaryStaffName?: string;
  coHandlerStaffId: string | null;
  coHandlerStaffName?: string | null;
  assignedBy: string;
  assignedByName?: string;
  directiveNote: string;
  dueAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface StaffTransferRecord {
  id: string;
  userId: string;
  fromDepartmentId: string | null;
  fromDepartmentName?: string | null;
  toDepartmentId: string | null;
  toDepartmentName?: string | null;
  fromTeamCode: WorkTeamCode | string | null;
  fromTeamName: string | null;
  toTeamCode: WorkTeamCode | string | null;
  toTeamName: string | null;
  fromPosition: string | null;
  toPosition: string | null;
  reason: string;
  transferredBy: string | null;
  transferredByName?: string | null;
  createdAt: string;
}

export interface StaffAssignmentAuditItem {
  id: string;
  caseId: string;
  caseCode: string;
  caseStatus: CaseLifecycleStatus;
  roleInCase: 'PRIMARY' | 'CO_HANDLER';
  leadTeamName: string | null;
  coTeamName: string | null;
  assignedByName: string | null;
  dueAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface TeamOrgCard {
  teamCode: WorkTeamCode;
  order: number;
  teamName: string;
  shortName: string;
  isCommand: boolean;
  leaderName: string | null;
  leaderRank: string | null;
  deputyName: string | null;
  deputyRank: string | null;
  totalStaff: number;
  activeStaff: number;
  totalCases: number;
  inProgressCases: number;
  completedCases: number;
  overdueCases: number;
}

export interface TeamStatsRow {
  teamCode: WorkTeamCode;
  teamName: string;
  shortName: string;
  totalCases: number;
  receivedCount: number;
  inProgressCount: number;
  completedCount: number;
  overdueCount: number;
  onTimeRate: number;
  avgProcessingDays: number;
  avgRating: number;
  satisfactionRate: number;
  ratedCount: number;
}

export interface CaseHistoryRecord {
  id: string;
  caseId: string;
  fromStatus: string | null;
  toStatus: string;
  actorUserId: string;
  actorRole: string;
  actorDisplay?: string;
  departmentName: string;
  publicSummary: string;
  internalDetail: string;
  createdAt: string;
}

export interface CaseMessageRecord {
  id: string;
  caseId: string;
  senderUserId: string;
  senderRole: string;
  senderDisplayLabel: string;
  messageType: 'MESSAGE' | 'SUPPLEMENT_REQUEST' | 'SUPPLEMENT_REPLY';
  body: string;
  createdAt: string;
}

export interface InternalNoteRecord {
  id: string;
  caseId: string;
  authorUserId: string;
  authorName?: string;
  noteText: string;
  createdAt: string;
}

export interface CaseResponseRecord {
  id: string;
  caseId: string;
  versionNo: number;
  draftedBy: string;
  draftedByName?: string;
  legalBasisText: string;
  responseTitle: string;
  responseBody: string;
  attachmentId: string | null;
  attachmentFilename?: string | null;
  signatureMode: 'WEB_APPROVAL' | 'DIGITAL_SIGNATURE';
  isPublishedToCitizen: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalRecord {
  id: string;
  caseId: string;
  responseId: string;
  submittedBy: string;
  submittedByName?: string;
  reviewerId: string | null;
  reviewerName?: string | null;
  decision: ApprovalDecision;
  decisionNote: string;
  signatureMode: 'WEB_APPROVAL' | 'DIGITAL_SIGNATURE';
  reviewedAt: string | null;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  caseId: string | null;
  caseCode: string | null;
  channel: 'WEB' | 'EMAIL_HOOK' | 'SMS_HOOK';
  title: string;
  messagePreview: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface SatisfactionRatingRecord {
  id: string;
  caseId: string;
  citizenUserId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  actorUsername?: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  ipAddress: string;
  userAgent: string;
  metadataJson: string;
  createdAt: string;
}

export interface SystemSettingRecord {
  settingKey: string;
  settingValue: string;
  valueType: string;
  description: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface SiteMediaOverrideRecord {
  assetId: string;
  src: string;
  storageFilename: string | null;
  mimeType: string | null;
  byteSize: number | null;
  caption: string | null;
  provider: string | null;
  timePeriod: string | null;
  sourceArticleUrl: string | null;
  author: string | null;
  verificationStatus: string | null;
  updatedBy: string | null;
  updatedByName?: string | null;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Nghị định 273/2025/NĐ-CP & Phân cấp, Thẩm quyền, Thời hạn, Tố tụng
// ---------------------------------------------------------------------------

export type IntakeChoiceCode = 'A' | 'B' | 'C' | 'UNKNOWN' | 'PROSECUTION_RECOMMENDATION';

export type IntakeChannel =
  | 'WEB'
  | 'TRUC_TIEP'
  | 'BUU_CHINH'
  | 'DIEN_THOAI'
  | 'CO_QUAN_CHUYEN'
  | 'KHAC';

export type AuthorityWorkflowBranch =
  | 'CAND_PETITION'
  | 'CAND_POLICY_SEPARATE'
  | 'CAND_ADMIN_COMPLAINT'
  | 'CAND_DISCIPLINARY_COMPLAINT'
  | 'CAND_CRIMINAL_PROC_COMPLAINT'
  | 'CAND_DENUNCIATION_DUTY'
  | 'CAND_DENUNCIATION_ANTT'
  | 'CAND_ANONYMOUS_ARTICLE_15'
  | 'CAND_MULTI_CONTENT'
  | 'OUTSIDE_CAND'
  | 'INSPECTION_COMPLAINT_ART72'
  | 'INSPECTION_CONCLUSION_REC'
  | 'INSPECTION_TEAM_METHOD'
  | 'INSPECTION_PROHIBITED_ACT'
  | 'CRIME_SOURCE'
  | 'PROSECUTION_RECOMMENDATION'
  | 'INSPECTION_CRIME_REFERRAL'
  | 'NEEDS_AUTHORITY_REVIEW';

export type ProposedActionCode =
  | 'THU_LY'
  | 'HUONG_DAN'
  | 'CHUYEN'
  | 'CHUYEN_NGAY_CQDT'
  | 'DE_NGHI_BO_SUNG'
  | 'LUU'
  | 'XEM_XET_KIEM_TRA_DIEU_15'
  | 'TACH_DON_DIEU_20'
  | 'CAN_XAC_DINH_THAM_QUYEN';

export type TrayFilterId =
  | 'moi_nhan'
  | 'can_chuyen_ngay'
  | 'cho_xac_dinh_tham_quyen'
  | 'cho_phan_cong'
  | 'viec_cua_toi'
  | 'cho_toi_duyet'
  | 'da_tra_lai'
  | 'cho_xac_nhan_giao_nhan'
  | 'sap_den_han'
  | 'qua_han'
  | 'da_hoan_tat'
  | 'ra_soat_cu';

export interface InspectionAgencyRecord {
  id: string;
  code: string;
  groupCode: 'THANH_TRA_BO' | 'THANH_TRA_TINH' | 'THANH_TRA_CUC';
  name: string;
  shortName: string;
  advisesTitle: string;
  legalBasis: string;
  scopeSummary: string;
  isInternalOnly: boolean;
  hasDelegatedStateInspection: boolean;
  provinceName: string | null;
  isActive: boolean;
  isLegacyDeprecated: boolean;
  createdAt: string;
}

export interface InspectorProfileRecord {
  id: string;
  userId: string;
  userFullName?: string;
  inspectionAgencyCode: string | null;
  inspectorPosition: string;
  inspectorGrade: string | null;
  teamRole: string | null;
  inspectionDecisionNo: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface UnitStaffingConfigRecord {
  id: string;
  unitCode: string;
  unitName: string;
  provinceName: string | null;
  staffCountSimulated: number | null;
  isConfirmedByUnit: boolean;
  assignedMode: 'CHUYEN_TRACH' | 'KIEM_NHIEM' | 'CHUA_XAC_NHAN';
  assignedOfficerCount: number | null;
  decisionNote: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface ProceduralDelegationRecord {
  id: string;
  userId: string;
  userFullName?: string;
  investigatorGrade: 'DIEU_TRA_VIEN_TRUNG_CAP' | 'DIEU_TRA_VIEN_CAO_CAP' | 'DIEU_TRA_VIEN_SO_CAP' | 'KHONG';
  positionAtWard: 'TRUONG_CA_XA' | 'PHO_TRUONG_CA_XA' | 'KHAC';
  chiefUnavailableBasis: string | null;
  scopeType: 'UY_QUYEN_TUNG_HOAT_DONG' | 'PHAN_CONG_THU_LY_GIAI_QUYET';
  allowedCrimeSeverity: string; // e.g., 'IT_NGHIEM_TRONG,NGHIEM_TRONG'
  areaScope: string;
  multiCommuneAssignmentNo: string | null;
  delegationDocNo: string;
  issuedByTitle: string;
  issuedByName: string;
  vksNotifiedAt: string | null;
  vksNoticeDocNo: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  signingFormatNote: string;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
}

export interface CaseTaskRecord {
  id: string;
  parentCaseId: string;
  parentCaseCode?: string;
  taskKind:
    | 'SPLIT_PETITION_PART'
    | 'EXTRACT_CRIME_TO_CQDT'
    | 'NOTIFY_VKS_ART29'
    | 'REFERRING_AGENCY_REPLY'
    | 'TRANSFER_NOTICE_SENDER'
    | 'TRANSFER_NOTICE_INSPECTORATE'
    | 'INSPECTION_ACTION';
  title: string;
  description: string;
  targetAgency: string;
  targetRoleTitle: string;
  assignedUserId: string | null;
  assignedUserName?: string | null;
  status: 'PENDING' | 'IN_PROGRESS' | 'HANDED_OVER' | 'CONFIRMED' | 'COMPLETED' | 'FAILED_DELIVERY';
  dueAt: string | null;
  isImmediateAlert: boolean;
  handoverReceiptNo: string | null;
  handoverConfirmedAt: string | null;
  deliveryError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrimeSourceRecord {
  id: string;
  registerCode: string;
  sourceKind: 'TO_GIAC' | 'TIN_BAO' | 'KIEN_NGHI_KHOI_TO' | 'PHAT_HIEN_QUA_THANH_TRA';
  intakeChannel: IntakeChannel;
  senderType: 'CA_NHAN' | 'CO_QUAN_NHA_NUOC' | 'TO_CHUC' | 'BAO_CHI' | 'AN_DANH';
  senderName: string | null;
  senderContact: string | null;
  senderOriginalLabel: string | null;
  originatingAgency: string | null;
  originatingDocNo: string | null;
  originatingDocDate: string | null;
  signerTitle: string | null;
  incidentTimeText: string;
  incidentLocation: string;
  areaStatus: 'TRONG_DIA_BAN' | 'NGOAI_DIA_BAN' | 'CHUA_RO_DIA_BAN';
  isDuplicateWithNewFacts: boolean;
  isUrgent: boolean;
  needsProtection: boolean;
  summary: string;
  evidenceChecklistJson: string;
  linkedCaseId: string | null;
  linkedInspectionId: string | null;
  status:
    | 'MOI_GHI_NHAN'
    | 'DA_LAP_BIEN_BAN'
    | 'KIEM_TRA_SO_BO'
    | 'CAN_CHUYEN_NGAY'
    | 'TRANSFER_FAILED'
    | 'DA_BAN_GIAO_CQDT'
    | 'DA_THONG_BAO_VKS'
    | 'DANG_GIAI_QUYET_TO_TUNG'
    | 'DA_GIAI_QUYET';
  targetCqdtName: string | null;
  targetVksName: string | null;
  handoverByUserId: string | null;
  handoverReceiverName: string | null;
  handoverChannel: string | null;
  handoverProtocolNo: string | null;
  handoverConfirmedAt: string | null;
  vksNotifiedAt: string | null;
  vksDeadlineAt: string | null;
  cqdtDueAt: string | null;
  proceduralDecisionType: string | null;
  proceduralDecisionDocNo: string | null;
  submittedAt: string;
  actualReceivedAt: string;
  registeredAt: string | null;
  incomingRegisterNo: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionSheetRecord {
  id: string;
  sheetCode: string;
  caseId: string;
  versionNo: number;
  submissionType:
    | 'XIN_Y_KIEN'
    | 'DE_XUAT_GIAO_VIEC'
    | 'DE_XUAT_THU_LY'
    | 'CHUYEN_THAM_QUYEN'
    | 'TRINH_KY'
    | 'BAO_CAO_KET_QUA';
  caseKindLabel: string;
  summary: string;
  senderRequest: string;
  classificationNote: string;
  legalBasis: string;
  proposedAction: string;
  proposedDepartment: string;
  proposedLeadUserId: string | null;
  proposedLeadName?: string | null;
  targetApproverId: string | null;
  targetApproverTitle: string;
  targetApproverName?: string | null;
  deadlineSummary: string;
  deadlineAt: string | null;
  confidentialityLevel: 'THUONG' | 'HAN_CHE' | 'MAT_NOI_BO_THU_NGHIEM';
  draftBody: string;
  templateCode: string | null;
  status: 'CHO_DUYET' | 'DA_DONG_Y' | 'DA_CHO_Y_KIEN' | 'DA_TRA_LAI' | 'DA_KY_THU_NGHIEM' | 'DA_PHAT_HANH' | 'VO_HIEU';
  submittedBy: string;
  submittedByName?: string | null;
  reviewedBy: string | null;
  reviewedByName?: string | null;
  reviewNote: string;
  decisionAction: string | null;
  reviewedAt: string | null;
  signedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeadlineRuleRecord {
  id: string;
  ruleCode: string;
  title: string;
  caseType: string;
  stage: string;
  responsibleSubject: string;
  legalBasis: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  startEvent: string;
  durationValue: number;
  durationUnit: 'NGAY_LAM_VIEC' | 'NGAY_LICH' | 'THANG' | 'NGAY_TUC_THOI';
  maxExtensionNote: string;
  isActive: boolean;
}

export interface HolidayCalendarRecord {
  holidayDate: string; // YYYY-MM-DD
  label: string;
  year: number;
}

export interface InspectionCaseRecord {
  id: string;
  decisionNo: string;
  title: string;
  agencyCode: string;
  agencyName: string;
  decisionMakerTitle: string;
  teamLeaderName: string;
  teamLeaderUserId: string | null;
  subjectName: string;
  inspectionBasis: string;
  conclusionNo: string | null;
  conclusionAnnouncedAt: string | null;
  appraisalRequired: boolean;
  status: 'DE_XUAT' | 'DANG_TIEN_HANH' | 'CHO_THAM_DINH' | 'XIN_Y_KIEN_THU_TRUONG' | 'DA_BAN_HANH_KET_LUAN' | 'DA_CHUYEN_CQDT';
  createdAt: string;
}


