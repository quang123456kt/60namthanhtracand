import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck,
  FileText,
  HelpCircle,
  Lock,
  MessageSquarePlus,
  Paperclip,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import { CitizenAuthPanel } from '../components/CitizenAuthPanel';
import { apiClient, ApiError, exportOperationalReceiptPdf } from '../utils/apiClient';
import type { CaseAttachmentRecord, CaseCategoryRecord, CaseRecord } from '../server/types';

const WIZARD_RECOVERY_KEY = 'tts_petition_wizard_v1';

interface WizardRecoveryState {
  ownerId?: string;
  step: number;
  formActive: boolean;
  categoryId: string;
  draftId?: string;
  senderName: string;
  senderPhone: string;
  senderEmail: string;
  senderAddress: string;
  isAnonymousProtected: boolean;
  title: string;
  occurredAtText: string;
  locationText: string;
  relatedParty: string;
  content: string;
  requestText: string;
  legalAttested: boolean;
}

function readRecoveryState(): Partial<WizardRecoveryState> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(WIZARD_RECOVERY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<WizardRecoveryState>;
  } catch {
    return null;
  }
}

function writeRecoveryState(state: WizardRecoveryState | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!state) {
      window.sessionStorage.removeItem(WIZARD_RECOVERY_KEY);
    } else {
      window.sessionStorage.setItem(WIZARD_RECOVERY_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export const SubmitPetitionPage: React.FC = () => {
  const { user, authStatus, authError, loadingAuth, systemStatus, setUserDirect, refreshAuth, refreshNotifications } =
    useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialRecoveryRef = useRef<Partial<WizardRecoveryState> | null>(readRecoveryState());
  const initialRecovery = initialRecoveryRef.current;

  const [step, setStep] = useState<number>(() =>
    typeof initialRecovery?.step === 'number' && initialRecovery.step >= 1 && initialRecovery.step <= 5
      ? initialRecovery.step
      : 1
  );
  const [formActive, setFormActive] = useState<boolean>(() => Boolean(initialRecovery?.formActive));
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  const categories = useMemo(() => systemStatus?.categories || [], [systemStatus]);
  const enabledCategories = useMemo(() => categories.filter((c) => c.onlineEnabled), [categories]);
  const gatedCategories = useMemo(() => categories.filter((c) => !c.onlineEnabled), [categories]);

  const [categoryId, setCategoryId] = useState<string>(() => initialRecovery?.categoryId || '');
  const [draftId, setDraftId] = useState<string | undefined>(() => initialRecovery?.draftId);
  const [myDrafts, setMyDrafts] = useState<CaseRecord[]>([]);
  const lastLoadedUserIdRef = useRef<string | null>(null);

  // Step 1 STAGING OTP state
  const [otpPreview, setOtpPreview] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpMessage, setOtpMessage] = useState<string>('');

  // Step 2 Sender Info
  const [senderName, setSenderName] = useState<string>(() => initialRecovery?.senderName || '');
  const [senderPhone, setSenderPhone] = useState<string>(() => initialRecovery?.senderPhone || '');
  const [senderEmail, setSenderEmail] = useState<string>(() => initialRecovery?.senderEmail || '');
  const [senderAddress, setSenderAddress] = useState<string>(() => initialRecovery?.senderAddress || '');
  const [isAnonymousProtected, setIsAnonymousProtected] = useState<boolean>(() =>
    Boolean(initialRecovery?.isAnonymousProtected)
  );

  // Step 3 Petition Content
  const [title, setTitle] = useState<string>(() => initialRecovery?.title || '');
  const [occurredAtText, setOccurredAtText] = useState<string>(() => initialRecovery?.occurredAtText || '');
  const [locationText, setLocationText] = useState<string>(() => initialRecovery?.locationText || '');
  const [relatedParty, setRelatedParty] = useState<string>(() => initialRecovery?.relatedParty || '');
  const [content, setContent] = useState<string>(() => initialRecovery?.content || '');
  const [requestText, setRequestText] = useState<string>(() => initialRecovery?.requestText || '');

  // Step 4 Encrypted Vault Attachments
  const [attachments, setAttachments] = useState<CaseAttachmentRecord[]>([]);
  const [uploadingFile, setUploadingFile] = useState<boolean>(false);

  // Step 5 Confirmation & Idempotency
  const [legalAttested, setLegalAttested] = useState<boolean>(() => Boolean(initialRecovery?.legalAttested));
  const [submittedCase, setSubmittedCase] = useState<CaseRecord | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [infoMsg, setInfoMsg] = useState<string>('');

  // Decree 273 entry choice & anonymous crime-source intake (NO login / CCCD / signature required)
  const [intakeChoice, setIntakeChoice] = useState<'A_DON_CAND' | 'B_THANH_TRA' | 'C_NGUON_TIN_TP' | 'UNKNOWN'>('A_DON_CAND');
  const [crimeFormOpen, setCrimeFormOpen] = useState<boolean>(false);
  const [csKind, setCsKind] = useState<'TO_GIAC' | 'TIN_BAO' | 'KIEN_NGHI_KHOI_TO'>('TO_GIAC');
  const [csSummary, setCsSummary] = useState<string>('');
  const [csLocation, setCsLocation] = useState<string>('');
  const [csArea, setCsArea] = useState<'TRONG_DIA_BAN' | 'NGOAI_DIA_BAN' | 'CHUA_RO_DIA_BAN'>('TRONG_DIA_BAN');
  const [csUrgent, setCsUrgent] = useState<boolean>(false);
  const [csContact, setCsContact] = useState<string>('');
  const [csSendingAgency, setCsSendingAgency] = useState<string>('');
  const [csDocNo, setCsDocNo] = useState<string>('');
  const [csReceipt, setCsReceipt] = useState<{ registerCode: string; urgentGuidance: string; disclaimer: string } | null>(null);
  const [isUrgentFlag, setIsUrgentFlag] = useState<boolean>(false);

  const handleSubmitCrimeSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csSummary.trim()) {
      setErrorMsg('Vui lòng mô tả sơ bộ nội dung vụ việc cần tố giác hoặc báo tin.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await apiClient.submitCrimeSourcePublic({
        sourceKind: csKind,
        intakeChannel: 'WEB',
        summary: csSummary.trim(),
        locationText: csLocation.trim(),
        areaStatus: csArea,
        isUrgent: csUrgent,
        safeContact: csContact.trim() || undefined,
        sendingAgencyName: csSendingAgency.trim() || undefined,
        incomingDocNo: csDocNo.trim() || undefined,
      });
      setCsReceipt({
        registerCode: res.crimeSource.registerCode,
        urgentGuidance: res.urgentGuidance,
        disclaimer: res.disclaimer,
      });
      setCsSummary('');
      setCsLocation('');
      setCsContact('');
      setCsSendingAgency('');
      setCsDocNo('');
    } catch (err) {
      setErrorMsg(formatApiErrorMessage(err, 'Không thể ghi nhận tin báo.'));
    } finally {
      setBusy(false);
    }
  };

  const isCitizenAuthenticated = authStatus === 'authenticated' && user?.roleCode === 'CONG_DAN';

  useEffect(() => {
    if (!categoryId && enabledCategories.length > 0) {
      setCategoryId(enabledCategories[0].id);
    }
  }, [categoryId, enabledCategories]);

  useEffect(() => {
    const startType = searchParams.get('type');
    const draftParam = searchParams.get('draft');
    const provinceParam = searchParams.get('province');
    if (startType && enabledCategories.length > 0) {
      const match = enabledCategories.find((c) => c.petitionType === startType);
      if (match) {
        setCategoryId(match.id);
        setFormActive(true);
      }
    }
    if (provinceParam && provinceParam.trim()) {
      const cleanedProvince = provinceParam.trim();
      setLocationText((prev) => (prev.trim() ? prev : cleanedProvince));
      setFormActive(true);
    }
    if (draftParam) {
      setFormActive(true);
    }
  }, [searchParams, enabledCategories]);

  // Keep in-progress wizard inputs safely in sessionStorage so F5 reload or mid-session 401 re-auth never loses data
  useEffect(() => {
    if (submittedCase) {
      writeRecoveryState(null);
      return;
    }
    if (!formActive && !title && !content && !draftId) {
      return;
    }
    writeRecoveryState({
      ownerId: user?.id,
      step,
      formActive,
      categoryId,
      draftId,
      senderName,
      senderPhone,
      senderEmail,
      senderAddress,
      isAnonymousProtected,
      title,
      occurredAtText,
      locationText,
      relatedParty,
      content,
      requestText,
      legalAttested,
    });
  }, [
    submittedCase,
    formActive,
    user?.id,
    step,
    categoryId,
    draftId,
    senderName,
    senderPhone,
    senderEmail,
    senderAddress,
    isAnonymousProtected,
    title,
    occurredAtText,
    locationText,
    relatedParty,
    content,
    requestText,
    legalAttested,
  ]);

  const refreshMyDrafts = async (targetDraftParam?: string | null) => {
    if (!isCitizenAuthenticated || !user) return;
    try {
      const res = await apiClient.listCases({ status: 'NHAP' });
      setMyDrafts(res.items);
      const effectiveDraftId = targetDraftParam || draftId;
      if (effectiveDraftId) {
        const found = res.items.find((d) => d.id === effectiveDraftId || d.caseCode === effectiveDraftId);
        if (found) {
          if (targetDraftParam || (found.id === draftId && attachments.length === 0)) {
            await loadDraftIntoForm(found, { preserveStep: !targetDraftParam });
          }
        } else if (draftId) {
          setDraftId(undefined);
        }
      }
    } catch {
      // ignore transient errors; explicit actions surface errors
    }
  };

  useEffect(() => {
    if (isCitizenAuthenticated && user) {
      const switchedUser = lastLoadedUserIdRef.current !== null && lastLoadedUserIdRef.current !== user.id;
      const recoveryMismatch =
        initialRecoveryRef.current?.ownerId && initialRecoveryRef.current.ownerId !== user.id;

      if (switchedUser || recoveryMismatch) {
        setSenderName(user.fullName || '');
        setSenderPhone(user.phone || '');
        setSenderEmail(user.email || '');
        setSenderAddress(user.contactAddress || '');
        setDraftId(undefined);
        setAttachments([]);
        if (recoveryMismatch) {
          initialRecoveryRef.current = null;
        }
      } else {
        setSenderName((prev) => prev || user.fullName || '');
        setSenderPhone((prev) => prev || user.phone || '');
        setSenderEmail((prev) => prev || user.email || '');
        setSenderAddress((prev) => prev || user.contactAddress || '');
      }
      lastLoadedUserIdRef.current = user.id;
      void refreshMyDrafts(searchParams.get('draft'));
    } else if (authStatus === 'unauthenticated') {
      setMyDrafts([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authStatus, user?.id]);

  const selectedCategory: CaseCategoryRecord | undefined = useMemo(
    () => categories.find((c) => c.id === categoryId) || enabledCategories[0],
    [categories, categoryId, enabledCategories]
  );

  const loadDraftIntoForm = async (d: CaseRecord, options: { preserveStep?: boolean } = {}) => {
    setDraftId(d.id);
    setCategoryId(d.categoryId);
    setTitle(d.title === 'Bản nháp chưa đặt tiêu đề' ? '' : d.title);
    setContent(d.content === 'Đang soạn thảo nội dung...' ? '' : d.content);
    setRequestText(d.requestText === 'Đang soạn yêu cầu...' ? '' : d.requestText);
    setOccurredAtText(d.occurredAtText);
    setLocationText(d.locationText === 'Chưa cập nhật địa điểm' ? '' : d.locationText);
    setRelatedParty(d.relatedParty);
    setIsAnonymousProtected(d.isAnonymousProtected);
    idempotencyKeyRef.current = crypto.randomUUID();
    setFormActive(true);
    if (!options.preserveStep) {
      setStep(3);
    }
    try {
      const detail = await apiClient.getCaseDetail(d.id);
      setAttachments(detail.attachments);
    } catch {
      setAttachments([]);
    }
  };

  const startWizard = (petitionType?: 'Phản ánh' | 'Kiến nghị') => {
    setSubmittedCase(null);
    setErrorMsg('');
    setInfoMsg('');
    if (petitionType) {
      const found = enabledCategories.find((c) => c.petitionType === petitionType);
      if (found) setCategoryId(found.id);
    }
    setFormActive(true);
    setStep(1);
  };

  const formatApiErrorMessage = (err: unknown, fallback: string): string => {
    if (err instanceof ApiError) {
      if (err.errorKind === 'unauthorized') {
        return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại ngay bên trên để tiếp tục — dữ liệu bạn đã nhập vẫn được giữ nguyên.';
      }
      return err.message;
    }
    return fallback;
  };

  const handleRequestOtp = async () => {
    setErrorMsg('');
    setOtpMessage('');
    try {
      const res = await apiClient.requestCitizenOtp();
      if (res.stagingOtpPreview) {
        setOtpPreview(res.stagingOtpPreview);
      }
      setOtpMessage('Đã cấp mã OTP thử nghiệm có hiệu lực 10 phút.');
    } catch (err) {
      setErrorMsg(formatApiErrorMessage(err, 'Không thể tạo OTP.'));
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg('');
    setOtpMessage('');
    try {
      const res = await apiClient.verifyCitizenOtp(otpCode);
      setUserDirect(res.user);
      setOtpMessage('Tài khoản đã được xác thực OTP thành công.');
    } catch (err) {
      setErrorMsg(formatApiErrorMessage(err, 'Mã OTP chưa đúng.'));
    }
  };

  const saveDraftOnServer = async (advanceStep?: number): Promise<CaseRecord | null> => {
    if (!selectedCategory) return null;
    if (loadingAuth) {
      setInfoMsg('Đang xác thực tài khoản, vui lòng chờ...');
      return null;
    }
    if (!user || user.roleCode !== 'CONG_DAN') {
      setErrorMsg('Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập tài khoản Công dân để lưu bản nháp.');
      return null;
    }
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const res = await apiClient.submitOrSaveCase({
        draftId,
        categoryId: selectedCategory.id,
        title,
        content,
        requestText,
        occurredAtText,
        locationText,
        relatedParty,
        senderName,
        senderPhone,
        senderEmail,
        senderAddress,
        isAnonymousProtected,
        submitImmediately: false,
      });
      setDraftId(res.caseRecord.id);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('draft', res.caseRecord.id);
      setSearchParams(nextParams, { replace: true });
      setInfoMsg(`Đã lưu bản nháp (${res.caseRecord.caseCode}) vào cơ sở dữ liệu máy chủ.`);
      await apiClient
        .listCases({ status: 'NHAP' })
        .then((list) => setMyDrafts(list.items))
        .catch(() => undefined);
      if (typeof advanceStep === 'number') {
        setStep(advanceStep);
      }
      return res.caseRecord;
    } catch (err) {
      setErrorMsg(formatApiErrorMessage(err, 'Không thể lưu bản nháp.'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleNextStep = async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (loadingAuth) {
      setInfoMsg('Đang xác thực tài khoản, vui lòng chờ...');
      return;
    }
    if (step === 1) {
      if (!user || user.roleCode !== 'CONG_DAN') {
        setErrorMsg('Vui lòng đăng nhập hoặc đăng ký tài khoản Công dân trước khi tiếp tục.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!user || user.roleCode !== 'CONG_DAN') {
        setErrorMsg('Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.');
        return;
      }
      if (!senderName.trim() || (!senderPhone.trim() && !senderEmail.trim())) {
        setErrorMsg('Vui lòng nhập Họ tên và ít nhất Số điện thoại hoặc Email để nhận kết quả.');
        return;
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      if (title.trim().length < 5 || !locationText.trim() || content.trim().length < 15 || !requestText.trim()) {
        setErrorMsg(
          'Vui lòng điền đầy đủ Tiêu đề (>=5 ký tự), Địa điểm, Nội dung chi tiết (>=15 ký tự) và Yêu cầu xử lý.'
        );
        return;
      }
      await saveDraftOnServer(4);
      return;
    }
    if (step === 4) {
      setStep(5);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setInfoMsg('');
    let targetCaseId = draftId;
    if (!targetCaseId) {
      const savedDraft = await saveDraftOnServer();
      if (!savedDraft) return;
      targetCaseId = savedDraft.id;
    }
    setUploadingFile(true);
    try {
      const res = await apiClient.uploadAttachment(targetCaseId, file);
      setAttachments((prev) => [...prev, res.attachment]);
      setInfoMsg(`Đã mã hóa và lưu tệp "${res.attachment.originalFilename}" an toàn trên máy chủ.`);
    } catch (err) {
      if (err instanceof ApiError) {
        const att = err.payload.attachment as CaseAttachmentRecord | undefined;
        if (att) setAttachments((prev) => [...prev, att]);
        setErrorMsg(formatApiErrorMessage(err, err.message));
      } else {
        setErrorMsg('Lỗi tải tệp lên kho lưu trữ.');
      }
    } finally {
      setUploadingFile(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (loadingAuth) {
      setInfoMsg('Đang xác thực tài khoản, vui lòng chờ...');
      return;
    }
    if (!user || user.roleCode !== 'CONG_DAN') {
      setErrorMsg('Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại trước khi gửi hồ sơ.');
      return;
    }
    if (!selectedCategory || !legalAttested) {
      setErrorMsg('Vui lòng xác nhận cam kết thông tin trung thực trước khi gửi.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await apiClient.submitOrSaveCase(
        {
          draftId,
          categoryId: selectedCategory.id,
          title,
          content,
          requestText,
          occurredAtText,
          locationText,
          relatedParty,
          senderName,
          senderPhone,
          senderEmail,
          senderAddress,
          isAnonymousProtected,
          submitImmediately: true,
          intakeChoice,
          intakeChannel: 'WEB',
          isUrgent: isUrgentFlag,
        },
        idempotencyKeyRef.current
      );
      writeRecoveryState(null);
      setSubmittedCase(res.caseRecord);
      setMyDrafts((prev) => prev.filter((d) => d.id !== res.caseRecord.id));
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('draft');
      setSearchParams(nextParams, { replace: true });
      await refreshNotifications();
    } catch (err) {
      setErrorMsg(formatApiErrorMessage(err, 'Không thể gửi hồ sơ.'));
    } finally {
      setBusy(false);
    }
  };

  const appEnv = systemStatus?.appEnv || 'STAGING';

  return (
    <div className="py-8 sm:py-12 px-4 sm:px-6">
      <div className="mx-auto max-w-[1200px] space-y-8">
        {/* Prominent STAGING / Trial Warning Banner */}
        <div
          role="status"
          className="rounded-xl border-2 border-[#800000] bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm font-bold text-[#800000] dark:text-amber-300 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            THỬ NGHIỆM – Không gửi thông tin vụ việc thật · Đơn vị mô phỏng: Công an phường Tân Định, TP.HCM
          </span>
          <span className="text-[11px] font-medium text-stone-700 dark:text-stone-300">
            Nguy hiểm tức thời? Gọi ngay <strong>113</strong> hoặc đến trụ sở Công an gần nhất — không chờ phản hồi web.
          </span>
        </div>

        {/* Header & Environment Banner */}
        <div className="rounded-2xl border border-emerald-800/25 bg-gradient-to-br from-[#124734] via-[#15523c] to-[#0d3527] text-white p-6 sm:p-8 shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#F6DE86]">
                THANH TRA SỐ – LẮNG NGHE NHÂN DÂN · {appEnv === 'STAGING' ? 'MÔI TRƯỜNG THỬ NGHIỆM (STAGING)' : 'CHÍNH THỨC'}
              </p>
              <h1 className="font-editorial text-2xl sm:text-4xl font-bold">
                Tiếp nhận thông tin, phản ánh, kiến nghị trực tuyến
              </h1>
              <p className="text-sm text-emerald-100 leading-relaxed">
                &ldquo;Tiếp nhận trực tuyến – Xử lý kịp thời – Phản hồi minh bạch&rdquo;. Không bắt buộc người dân chọn đúng điều luật, cơ quan giải quyết hay tên tổ mới được gửi thông tin.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-black/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F6DE86] hover:bg-black/35"
              >
                <BookOpen className="h-4 w-4" />
                Hướng dẫn Khiếu nại / Tố cáo
              </button>
              <Link
                to="/cong-dan"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs sm:text-sm font-bold text-stone-950 hover:bg-amber-300"
              >
                Hồ sơ của tôi
              </Link>
            </div>
          </div>
        </div>

        {/* 3 Clear Entry Choices + "Tôi chưa rõ loại việc" (NĐ 273) */}
        <section aria-label="Phân loại một cửa vào theo Nghị định 273/2025/NĐ-CP" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setIntakeChoice('A_DON_CAND');
                setCrimeFormOpen(false);
                startWizard('Phản ánh');
              }}
              className="text-left rounded-2xl border-2 border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 hover:border-[#124734] transition-all"
            >
              <p className="text-[11px] font-bold text-[#124734] dark:text-emerald-400">Lựa chọn A</p>
              <h2 className="mt-1 font-editorial text-base font-bold">Phản ánh, kiến nghị, khiếu nại, tố cáo trong CAND</h2>
              <p className="mt-1 text-xs text-stone-500">Thái độ phục vụ, thủ tục, quyết định hành chính, công vụ.</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setIntakeChoice('B_THANH_TRA');
                setCrimeFormOpen(false);
                startWizard('Kiến nghị');
              }}
              className="text-left rounded-2xl border-2 border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 hover:border-[#124734] transition-all"
            >
              <p className="text-[11px] font-bold text-[#124734] dark:text-emerald-400">Lựa chọn B</p>
              <h2 className="mt-1 font-editorial text-base font-bold">Ý kiến về cuộc thanh tra hoặc kết luận thanh tra</h2>
              <p className="mt-1 text-xs text-stone-500">Lịch làm việc Đoàn, hành vi thành viên, kiến nghị kết luận (Điều 72–76 NĐ 216).</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setIntakeChoice('C_NGUON_TIN_TP');
                setCrimeFormOpen(true);
                setCsReceipt(null);
              }}
              className="text-left rounded-2xl border-2 border-red-300 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 p-4 hover:border-[#800000] transition-all"
            >
              <p className="text-[11px] font-bold text-[#800000] dark:text-amber-300">Lựa chọn C · Không cần đăng nhập</p>
              <h2 className="mt-1 font-editorial text-base font-bold text-[#800000] dark:text-amber-300">Tố giác, báo tin về tội phạm</h2>
              <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">Ghi nhận nhanh, không đòi CCCD, chữ ký hay đủ chứng cứ.</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setIntakeChoice('UNKNOWN');
                setCrimeFormOpen(false);
                startWizard('Phản ánh');
              }}
              className="text-left rounded-2xl border-2 border-dashed border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 p-4 hover:border-[#D4AF37] transition-all"
            >
              <p className="text-[11px] font-bold text-stone-500">Hỗ trợ phân loại</p>
              <h2 className="mt-1 font-editorial text-base font-bold">Tôi chưa rõ loại việc</h2>
              <p className="mt-1 text-xs text-stone-500">Cán bộ trực sẽ kiểm tra nội dung và chuyển đúng thẩm quyền.</p>
            </button>
          </div>

          {crimeFormOpen && (
            <div className="rounded-2xl border-2 border-[#800000] bg-white dark:bg-stone-900 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                <div>
                  <h2 className="font-editorial text-lg font-bold text-[#800000] dark:text-amber-300">
                    Ghi nhận nhanh tố giác, báo tin về tội phạm (Sổ riêng)
                  </h2>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    Không yêu cầu đăng nhập, không yêu cầu CCCD, chữ ký hay đầy đủ chứng cứ. Trường hợp nguy hiểm tức thời, gọi <strong>113</strong> ngay.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCrimeFormOpen(false)}
                  className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
                  aria-label="Đóng biểu mẫu tố giác"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {csReceipt ? (
                <div className="rounded-xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 p-4 space-y-2 text-xs sm:text-sm">
                  <p className="font-bold text-[#124734] dark:text-emerald-300">
                    Đã ghi nhận tin vào sổ riêng thành công — Mã theo dõi: <span className="font-mono text-[#800000] dark:text-amber-300">{csReceipt.registerCode}</span>
                  </p>
                  <p className="text-stone-700 dark:text-stone-300">{csReceipt.urgentGuidance}</p>
                  <p className="text-[11px] font-semibold text-stone-500">{csReceipt.disclaimer}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitCrimeSource} className="space-y-3 text-xs sm:text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={csKind}
                      onChange={(e) => setCsKind(e.target.value as 'TO_GIAC' | 'TIN_BAO' | 'KIEN_NGHI_KHOI_TO')}
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    >
                      <option value="TO_GIAC">Tố giác về tội phạm (cá nhân)</option>
                      <option value="TIN_BAO">Tin báo về tội phạm</option>
                      <option value="KIEN_NGHI_KHOI_TO">Văn bản kiến nghị khởi tố (CQNN)</option>
                    </select>
                    <select
                      value={csArea}
                      onChange={(e) => setCsArea(e.target.value as 'TRONG_DIA_BAN' | 'NGOAI_DIA_BAN' | 'CHUA_RO_DIA_BAN')}
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    >
                      <option value="TRONG_DIA_BAN">Thuộc địa bàn</option>
                      <option value="NGOAI_DIA_BAN">Sai địa bàn (vẫn ghi nhận)</option>
                      <option value="CHUA_RO_DIA_BAN">Chưa rõ nơi xảy ra</option>
                    </select>
                    <input
                      type="text"
                      value={csLocation}
                      onChange={(e) => setCsLocation(e.target.value)}
                      placeholder="Địa điểm xảy ra (nếu biết)"
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    />
                  </div>
                  {csKind === 'KIEN_NGHI_KHOI_TO' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={csSendingAgency}
                        onChange={(e) => setCsSendingAgency(e.target.value)}
                        placeholder="Tên cơ quan nhà nước gửi văn bản"
                        className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                      />
                      <input
                        type="text"
                        value={csDocNo}
                        onChange={(e) => setCsDocNo(e.target.value)}
                        placeholder="Số hiệu văn bản đến"
                        className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                      />
                    </div>
                  )}
                  <textarea
                    rows={3}
                    required
                    value={csSummary}
                    onChange={(e) => setCsSummary(e.target.value)}
                    placeholder="Trình bày sơ bộ vụ việc, thời gian, dấu hiệu nghi vấn..."
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-3"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="text"
                      value={csContact}
                      onChange={(e) => setCsContact(e.target.value)}
                      placeholder="Kênh liên hệ an toàn (không bắt buộc)"
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 w-full sm:w-72"
                    />
                    <label className="flex items-center gap-2 font-semibold text-red-700 dark:text-red-300">
                      <input type="checkbox" checked={csUrgent} onChange={(e) => setCsUrgent(e.target.checked)} />
                      Có dấu hiệu khẩn cấp
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-[#800000] px-5 py-2.5 font-bold text-white hover:bg-[#660000] disabled:opacity-50"
                    >
                      {busy ? 'Đang ghi nhận...' : 'Gửi tin nhanh (Thử nghiệm)'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>

        {/* 6 Citizen-Friendly Service Cards */}
        <section aria-label="6 chức năng tiếp nhận trực tuyến dành cho công dân và cán bộ">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => startWizard('Phản ánh')}
              className="text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-[#124734] hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950 text-[#124734] dark:text-emerald-300">
                  <MessageSquarePlus className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-[#124734] dark:text-emerald-400">
                  Quy trình 5 bước
                </span>
              </div>
              <h2 className="mt-3 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                1. Gửi phản ánh
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Phản ánh sự việc, bất cập trong giải quyết thủ tục, điều lệnh, trật tự an toàn xã hội.
              </p>
            </button>

            <button
              type="button"
              onClick={() => startWizard('Kiến nghị')}
              className="text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-[#124734] hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950 text-[#800000] dark:text-amber-300">
                  <Send className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-[#800000] dark:text-amber-300">
                  Quy trình 5 bước
                </span>
              </div>
              <h2 className="mt-3 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                2. Gửi kiến nghị
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Đề xuất giải pháp cải cách hành chính, quy trình tiếp công dân và chuyển đổi số.
              </p>
            </button>

            <Link
              to="/tra-cuu"
              className="text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-[#124734] hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  <Search className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                  Cần đăng nhập
                </span>
              </div>
              <h2 className="mt-3 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                3. Tra cứu hồ sơ
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Xem tiến độ 9 bước theo thời gian thực, bổ sung tài liệu và trao đổi với cán bộ.
              </p>
            </Link>

            <Link
              to="/cong-dan?tab=results"
              className="text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-[#124734] hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                  <FileCheck className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Đánh giá 1–5 sao
                </span>
              </div>
              <h2 className="mt-3 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                4. Nhận kết quả
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Tải văn bản phản hồi đã được Lãnh đạo phê duyệt và đánh giá mức độ hài lòng.
              </p>
            </Link>

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-[#800000] hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 dark:bg-red-950 text-[#800000] dark:text-red-300">
                  <HelpCircle className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-[#800000] dark:text-red-300">
                  Quy định pháp luật
                </span>
              </div>
              <h2 className="mt-3 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                5. Hướng dẫn thực hiện
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Hướng dẫn thủ tục Khiếu nại, Tố cáo và liên hệ cơ quan Thanh tra CAND có thẩm quyền.
              </p>
            </button>

            <Link
              to={user && user.roleCode !== 'CONG_DAN' ? '/can-bo' : '/can-bo/dang-nhap'}
              className="text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-[#800000] hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 dark:bg-stone-800 text-[#800000] dark:text-amber-300">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-stone-500">Cổng nội bộ</span>
              </div>
              <h2 className="mt-3 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                6. Cán bộ đăng nhập
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Cổng nghiệp vụ dành cho Cán bộ tiếp nhận, Cán bộ xử lý, Lãnh đạo và Quản trị viên.
              </p>
            </Link>
          </div>
        </section>

        {/* Saved Drafts Quick Resume Bar (when wizard collapsed or user returns after reload) */}
        {isCitizenAuthenticated && myDrafts.length > 0 && !formActive && !submittedCase && (
          <section className="rounded-2xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm">
              <p className="font-bold text-[#124734] dark:text-emerald-300">
                Bạn có {myDrafts.length} bản nháp phản ánh/kiến nghị đã lưu trên máy chủ
              </p>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Chọn bản nháp gần nhất để mở lại đúng nội dung và tệp đính kèm.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={draftId || ''}
                onChange={(e) => {
                  const d = myDrafts.find((item) => item.id === e.target.value);
                  if (d) void loadDraftIntoForm(d);
                }}
                className="rounded-xl border border-emerald-300 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
              >
                <option value="">-- Mở lại bản nháp đã lưu --</option>
                {myDrafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.caseCode} · {d.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void loadDraftIntoForm(myDrafts[0])}
                className="rounded-xl bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0d3527]"
              >
                Mở bản nháp gần nhất
              </button>
            </div>
          </section>
        )}

        {/* Active 5-Step Operational Petition Wizard */}
        {(formActive || submittedCase) && (
          <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
              <div>
                <h2 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                  Quy trình gửi phản ánh, kiến nghị trực tuyến (5 bước)
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {appEnv === 'STAGING' ? 'Máy chủ sẽ lưu nội dung và tệp đính kèm. Chỉ dùng dữ liệu mẫu, không điền thông tin cá nhân hay gửi giấy tờ thật.' : 'Dữ liệu và tệp đính kèm được lưu trên máy chủ với phân quyền chủ sở hữu.'}
                </p>
              </div>
              {myDrafts.length > 0 && !submittedCase && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-stone-600 dark:text-stone-400">
                    Bản nháp đã lưu ({myDrafts.length}):
                  </span>
                  <select
                    value={draftId || ''}
                    onChange={(e) => {
                      const d = myDrafts.find((item) => item.id === e.target.value);
                      if (d) void loadDraftIntoForm(d);
                    }}
                    className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5"
                  >
                    <option value="">-- Tiếp tục bản nháp --</option>
                    {myDrafts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.caseCode} · {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Stepper Header */}
            <div className="grid grid-cols-5 gap-2">
              {[
                '1. Xác thực tài khoản',
                '2. Thông tin liên hệ',
                '3. Nội dung & Nháp',
                '4. Tài liệu mã hóa',
                '5. Xác nhận gửi',
              ].map((label, idx) => {
                const num = idx + 1;
                const active = step === num && !submittedCase;
                const done = step > num || Boolean(submittedCase);
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={Boolean(submittedCase) || num > step}
                    onClick={() => !submittedCase && num <= step && setStep(num)}
                    className={`rounded-xl px-2 py-2.5 text-center text-[11px] sm:text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#124734] text-white'
                        : done
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-[#124734] dark:text-emerald-300'
                        : 'bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-500'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {loadingAuth && !submittedCase && (
              <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-4 py-3 text-xs sm:text-sm font-medium text-stone-600 dark:text-stone-300">
                Đang xác thực tài khoản, vui lòng chờ...
              </div>
            )}

            {authStatus === 'network_error' && !submittedCase && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-2"
              >
                <span>{authError || 'Không thể kết nối máy chủ để xác thực tài khoản.'}</span>
                <button
                  type="button"
                  onClick={() => void refreshAuth()}
                  className="rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Thử kết nối lại
                </button>
              </div>
            )}

            {/* Mid-wizard session expiry recovery without losing typed fields */}
            {step >= 2 && !submittedCase && !loadingAuth && (authStatus === 'expired' || !user) && (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200 flex items-start gap-2"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {authError ||
                      'Phiên đăng nhập đã hết hạn hoặc bị gián đoạn. Vui lòng đăng nhập lại ngay bên dưới — nội dung bạn đã nhập vẫn được giữ nguyên.'}
                  </span>
                </div>
                <CitizenAuthPanel
                  title="Phiên đăng nhập đã hết hạn — Đăng nhập lại để tiếp tục"
                  subtitle="Sau khi đăng nhập lại, bạn có thể bấm Lưu nháp hoặc Tiếp theo ngay mà không bị mất dữ liệu đã soạn."
                  onSuccess={() => {
                    setErrorMsg('');
                    setInfoMsg('Đã khôi phục phiên đăng nhập Công dân thành công.');
                  }}
                />
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300 flex items-start gap-2"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-[#124734] dark:text-emerald-300">
                {infoMsg}
              </div>
            )}

            {/* STEP 1 */}
            {step === 1 && !submittedCase && (
              <div className="space-y-4">
                {loadingAuth ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-6 text-center text-sm text-stone-500">
                    Đang xác thực tài khoản, vui lòng chờ...
                  </div>
                ) : !user ? (
                  <CitizenAuthPanel onSuccess={() => setStep(2)} />
                ) : user.roleCode !== 'CONG_DAN' ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm">
                    <p className="font-bold text-amber-900 dark:text-amber-200">
                      Bạn đang đăng nhập bằng tài khoản nghiệp vụ ({user.roleName}).
                    </p>
                    <p className="mt-1 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                      Chức năng gửi phản ánh, kiến nghị chỉ áp dụng cho tài khoản Công dân nhằm tách bạch quyền hạn. Vui lòng chuyển sang Dashboard Cán bộ hoặc đăng xuất để đăng nhập tài khoản Công dân.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#124734] dark:text-emerald-400">
                          Đã xác thực tài khoản thành công.
                        </p>
                        <p className="text-base font-bold text-stone-900 dark:text-white">
                          {user.fullName} (@{user.username})
                        </p>
                      </div>
                      <span className="rounded-lg bg-white dark:bg-stone-900 border border-emerald-300 px-3 py-1 text-xs font-semibold">
                        {user.otpVerifiedAt ? 'Đã xác thực OTP' : 'Chưa xác thực OTP (Tùy chọn ở STAGING)'}
                      </span>
                    </div>

                    {systemStatus?.stagingOtpEnabled && !user.otpVerifiedAt && (
                      <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3 text-xs sm:text-sm">
                        <p className="font-semibold text-stone-800 dark:text-stone-200">
                          Xác thực OTP thử nghiệm (Không bắt buộc ở STAGING)
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleRequestOtp}
                            className="rounded-lg border border-[#124734] px-3 py-2 text-xs font-semibold text-[#124734] dark:text-emerald-300 hover:bg-emerald-50"
                          >
                            Cấp mã OTP thử nghiệm
                          </button>
                          {otpPreview && (
                            <span className="font-mono text-xs bg-amber-50 dark:bg-amber-950/60 border border-amber-300 px-2.5 py-1 rounded">
                              Mã OTP (STAGING): <strong>{otpPreview}</strong>
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="Nhập mã OTP 6 chữ số"
                            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyOtp}
                            className="rounded-lg bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white"
                          >
                            Xác nhận OTP
                          </button>
                        </div>
                        {otpMessage && <p className="text-xs text-emerald-700 font-medium">{otpMessage}</p>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && !submittedCase && (
              <div className="space-y-4">
                <h3 className="font-editorial text-lg font-bold">
                  Bước 2. Thông tin liên hệ tối thiểu (Không yêu cầu tải ảnh CCCD)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <label htmlFor="s2-name" className="block text-xs font-semibold mb-1">
                      Họ và tên người gửi (*)
                    </label>
                    <input
                      id="s2-name"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label htmlFor="s2-phone" className="block text-xs font-semibold mb-1">
                      Số điện thoại liên hệ (*)
                    </label>
                    <input
                      id="s2-phone"
                      type="tel"
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label htmlFor="s2-email" className="block text-xs font-semibold mb-1">
                      Email nhận thông báo
                    </label>
                    <input
                      id="s2-email"
                      type="email"
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label htmlFor="s2-addr" className="block text-xs font-semibold mb-1">
                      Địa chỉ liên hệ
                    </label>
                    <input
                      id="s2-addr"
                      type="text"
                      value={senderAddress}
                      onChange={(e) => setSenderAddress(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 text-xs sm:text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymousProtected}
                    onChange={(e) => setIsAnonymousProtected(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#124734]"
                  />
                  <span>
                    <strong>Đề nghị ẩn danh tính hiển thị đối với các bộ phận không liên quan:</strong> Thông tin họ tên, số điện thoại và email của công dân sẽ được che (mask) khi phân tích nghiệp vụ theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15.
                  </span>
                </label>
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && !submittedCase && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-editorial text-lg font-bold">
                    Bước 3. Phân loại & Nội dung phản ánh, kiến nghị
                  </h3>
                  <button
                    type="button"
                    onClick={() => void saveDraftOnServer()}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Lưu nháp trên máy chủ
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-2">
                    Chọn nhóm lĩnh vực / thủ tục đang mở tiếp nhận trực tuyến (*)
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {enabledCategories.map((cat) => {
                      const active = cat.id === selectedCategory?.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryId(cat.id)}
                          className={`text-left rounded-xl border-2 p-4 transition-colors ${
                            active
                              ? 'border-[#124734] bg-emerald-50/70 dark:bg-emerald-950/40'
                              : 'border-stone-200 dark:border-stone-800'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-[#124734] dark:text-emerald-300">
                            <span>{cat.petitionType}</span>
                            <span>Hạn chuẩn: {cat.defaultSlaDays} ngày</span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-stone-900 dark:text-white">{cat.name}</p>
                          <p className="mt-1 text-[11px] text-stone-500">{cat.legalBasis}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {gatedCategories.length > 0 && (
                  <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-950 dark:text-amber-200">
                    <strong>Lưu ý về Khiếu nại &amp; Tố cáo:</strong> Hai nhóm thủ tục này hiện để chế độ hướng dẫn quy trình theo Luật Khiếu nại &amp; Luật Tố cáo (chưa kích hoạt nộp trực tuyến cho đến khi đơn vị có thẩm quyền phê duyệt mở cổng).{' '}
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="underline font-semibold"
                    >
                      Xem hướng dẫn chi tiết →
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="sm:col-span-2">
                    <label htmlFor="s3-title" className="block text-xs font-semibold mb-1">
                      Tiêu đề tóm tắt sự việc (*)
                    </label>
                    <input
                      id="s3-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="VD: Phản ánh bất cập bố trí lịch tiếp công dân tại..."
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label htmlFor="s3-date" className="block text-xs font-semibold mb-1">
                      Thời gian xảy ra sự việc
                    </label>
                    <input
                      id="s3-date"
                      type="text"
                      value={occurredAtText}
                      onChange={(e) => setOccurredAtText(e.target.value)}
                      placeholder="VD: Ngày 15/12/2026"
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label htmlFor="s3-loc" className="block text-xs font-semibold mb-1">
                      Địa điểm xảy ra (*)
                    </label>
                    <input
                      id="s3-loc"
                      type="text"
                      value={locationText}
                      onChange={(e) => setLocationText(e.target.value)}
                      placeholder="Phường/Xã, Tỉnh/Thành phố hoặc đơn vị"
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="s3-party" className="block text-xs font-semibold mb-1">
                      Đơn vị / Bộ phận / Cá nhân liên quan (nếu có)
                    </label>
                    <input
                      id="s3-party"
                      type="text"
                      value={relatedParty}
                      onChange={(e) => setRelatedParty(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="s3-content" className="block text-xs font-semibold mb-1">
                      Nội dung sự việc chi tiết (*)
                    </label>
                    <textarea
                      id="s3-content"
                      rows={4}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Trình bày trung thực, khách quan diễn biến sự việc..."
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="s3-req" className="block text-xs font-semibold mb-1">
                      Yêu cầu, đề nghị cụ thể (*)
                    </label>
                    <textarea
                      id="s3-req"
                      rows={2}
                      value={requestText}
                      onChange={(e) => setRequestText(e.target.value)}
                      placeholder="Đề nghị cơ quan Thanh tra kiểm tra, xem xét và trả lời..."
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5"
                    />
                  </div>
                  <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-300">
                    <input
                      type="checkbox"
                      checked={isUrgentFlag}
                      onChange={(e) => setIsUrgentFlag(e.target.checked)}
                    />
                    Có dấu hiệu khẩn cấp cần trực ban tiếp nhận xử lý ngay
                  </label>
                </div>
              </div>
            )}

            {/* STEP 4: Real AES-256-GCM File Vault */}
            {step === 4 && !submittedCase && (
              <div className="space-y-5">
                <h3 className="font-editorial text-lg font-bold">
                  Bước 4. Đính kèm tài liệu chứng cứ (Kho lưu trữ mã hóa riêng tư)
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                  Hỗ trợ định dạng{' '}
                  <strong>{systemStatus?.settings.allowedExtensions.join(', ').toUpperCase() || 'PDF, JPG, PNG, DOCX'}</strong>,
                  tối đa <strong>{systemStatus?.settings.maxFileSizeMb || 10} MB/tệp</strong>. Hệ thống kiểm tra chữ ký nhị phân (magic-byte), quét mã độc và mã hóa AES-256-GCM tại máy chủ.
                </p>

                <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-8 cursor-pointer hover:border-[#124734] transition-colors">
                  <Upload className="h-8 w-8 text-[#124734] dark:text-emerald-400" />
                  <span className="mt-2 text-sm font-semibold">
                    {uploadingFile ? 'Đang kiểm tra an toàn & mã hóa tệp...' : 'Bấm để chọn tệp tài liệu tải lên (Tùy chọn)'}
                  </span>
                  <span className="mt-1 text-xs text-stone-500">PDF, JPG, PNG, DOCX · Không cho phép tệp thực thi</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.docx"
                    disabled={uploadingFile || loadingAuth || !user || user.roleCode !== 'CONG_DAN'}
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {attachments.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Tệp đã lưu trong hồ sơ ({attachments.length})
                    </p>
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-4 py-3 text-xs sm:text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <Paperclip className="h-4 w-4 text-[#124734]" />
                          <span className="font-semibold">{att.originalFilename}</span>
                          <span className="font-mono text-xs text-stone-500">
                            ({Math.max(1, Math.round(att.byteSize / 1024))} KB)
                          </span>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            att.scanStatus === 'CLEAN'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {att.scanStatus === 'CLEAN' ? 'SẠCH · ĐÃ MÃ HÓA AES-256' : 'ĐÃ CÁCH LY (QUARANTINED)'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 5: Review & Idempotent Submit */}
            {step === 5 && !submittedCase && (
              <div className="space-y-5">
                <h3 className="font-editorial text-lg font-bold">
                  Bước 5. Kiểm tra lại thông tin và gửi hồ sơ
                </h3>

                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-5 space-y-2.5 text-sm">
                  <p>
                    <strong>Thủ tục / Lĩnh vực:</strong> {selectedCategory?.petitionType} – {selectedCategory?.name}
                  </p>
                  <p>
                    <strong>Người gửi:</strong> {senderName} ({isAnonymousProtected ? 'Bật chế độ che thông tin' : senderPhone || senderEmail})
                  </p>
                  <p>
                    <strong>Tiêu đề:</strong> {title}
                  </p>
                  <p>
                    <strong>Địa điểm:</strong> {locationText}
                  </p>
                  <p>
                    <strong>Nội dung:</strong> {content}
                  </p>
                  <p>
                    <strong>Đề nghị:</strong> {requestText}
                  </p>
                  <p>
                    <strong>Tệp đính kèm hợp lệ:</strong>{' '}
                    {attachments.filter((a) => a.scanStatus === 'CLEAN').length} tệp
                  </p>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-stone-200 dark:border-stone-800 p-4 text-xs sm:text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={legalAttested}
                    onChange={(e) => setLegalAttested(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#124734]"
                  />
                  <span>
                    Tôi cam đoan các nội dung phản ánh, kiến nghị và tài liệu cung cấp là trung thực, khách quan và chịu trách nhiệm trước pháp luật về tính chính xác của thông tin đã gửi.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="inline-flex items-center gap-2 rounded-xl border border-stone-300 dark:border-stone-700 px-5 py-2.5 text-sm font-semibold"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Quay lại Bước 4
                  </button>
                  <button
                    type="button"
                    disabled={busy || !legalAttested}
                    onClick={handleFinalSubmit}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#124734] px-6 py-3 text-sm font-bold text-white hover:bg-[#0d3527] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {busy ? 'Đang ghi nhận vào máy chủ...' : appEnv === 'STAGING' ? 'Gửi hồ sơ mô phỏng' : 'Gửi hồ sơ chính thức'}
                  </button>
                </div>
              </div>
            )}

            {/* SUBMITTED SUCCESS & PROTECTED RECEIPT */}
            {submittedCase && (
              <div className="space-y-6">
                <div className="rounded-xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-5">
                  <h3 className="text-lg font-bold text-[#124734] dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5" />
                    Hồ sơ đã được gửi và lưu trữ thành công trên hệ thống!
                  </h3>
                  <p className="mt-1 text-sm text-stone-700 dark:text-stone-300">
                    Cán bộ tiếp nhận sẽ kiểm tra điều kiện xử lý và phản hồi tiến độ trực tiếp tới tài khoản của bạn.
                  </p>
                </div>

                <div className="rounded-2xl border-2 border-[#D4AF37] bg-white dark:bg-stone-950 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
                  <div className="md:col-span-3 space-y-2 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                      Phiếu xác nhận gửi phản ánh, kiến nghị ({appEnv})
                    </p>
                    <p className="font-mono text-2xl font-bold text-[#800000] dark:text-amber-300">
                      {submittedCase.caseCode}
                    </p>
                    <p>
                      <strong>Loại thủ tục:</strong> {submittedCase.petitionType} · {submittedCase.domainName}
                    </p>
                    <p>
                      <strong>Trích yếu:</strong> {submittedCase.title}
                    </p>
                    <p>
                      <strong>Hạn xử lý tham chiếu:</strong>{' '}
                      {submittedCase.dueAt ? submittedCase.dueAt.slice(0, 10) : 'Theo quy định'}
                    </p>
                    <p className="text-xs text-stone-500 flex items-center gap-1.5 pt-1">
                      <Lock className="h-3.5 w-3.5 text-[#124734]" />
                      Mã QR chỉ chứa liên kết tra cứu; bắt buộc đăng nhập đúng tài khoản chủ hồ sơ mới xem được nội dung.
                    </p>
                  </div>

                  <div className="text-center">
                    <div className="inline-block rounded-xl border border-stone-200 bg-white p-2.5">
                      <QRCodeSVG
                        value={`${window.location.origin}/tra-cuu?code=${submittedCase.caseCode}`}
                        size={130}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-stone-500">Quét mã tra cứu (Cần đăng nhập)</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => exportOperationalReceiptPdf(submittedCase, appEnv)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#800000] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#660000]"
                  >
                    <Download className="h-4 w-4" />
                    Tải Phiếu xác nhận (PDF)
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/tra-cuu?code=${submittedCase.caseCode}`)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#124734] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0d3527]"
                  >
                    Tra cứu tiến độ hồ sơ vừa gửi
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      writeRecoveryState(null);
                      setSubmittedCase(null);
                      setDraftId(undefined);
                      setTitle('');
                      setOccurredAtText('');
                      setLocationText('');
                      setRelatedParty('');
                      setContent('');
                      setRequestText('');
                      setAttachments([]);
                      setLegalAttested(false);
                      idempotencyKeyRef.current = crypto.randomUUID();
                      setStep(2);
                    }}
                    className="rounded-xl border border-stone-300 dark:border-stone-700 px-4 py-2.5 text-sm font-medium"
                  >
                    Gửi phản ánh, kiến nghị khác
                  </button>
                </div>
              </div>
            )}

            {/* Stepper Footer Navigation */}
            {!submittedCase && step < 5 && (
              <div className="pt-5 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between">
                <button
                  type="button"
                  disabled={step === 1 || busy}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-300 dark:border-stone-700 px-5 py-2.5 text-sm font-semibold disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Quay lại
                </button>
                <button
                  type="button"
                  disabled={busy || (step === 1 && (!user || user.roleCode !== 'CONG_DAN'))}
                  onClick={() => void handleNextStep()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#124734] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0d3527] disabled:opacity-50"
                >
                  {busy ? 'Đang lưu...' : `Tiếp theo (Bước ${step + 1})`}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </section>
        )}

        {/* Legal Guide Modal for Khieu nai / To cao / Authority Contact */}
        {guideOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Hướng dẫn thực hiện Khiếu nại, Tố cáo và Liên hệ cơ quan có thẩm quyền"
          >
            <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 p-6 sm:p-8 shadow-2xl space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
                <div>
                  <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-white">
                    Hướng dẫn thực hiện &amp; Phân biệt thủ tục theo pháp luật
                  </h2>
                  <p className="mt-1 text-xs text-stone-500">
                    Cập nhật theo Luật Tiếp công dân 42/2013/QH13, Luật Khiếu nại 02/2011/QH13, Luật Tố cáo 25/2018/QH14 (sửa đổi bởi Luật 136/2025/QH15) và Thông tư 176/2026/TT-BCA.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Đóng hướng dẫn"
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4 text-sm">
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-1.5">
                  <h3 className="font-bold text-[#124734] dark:text-emerald-300 flex items-center gap-1.5">
                    <FileText className="h-4 w-4" />
                    1. Phản ánh, Kiến nghị (Đang mở tiếp nhận trực tuyến)
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                    Công dân có thể gửi trực tiếp trên cổng này để phản ánh bất cập thực tiễn hoặc kiến nghị hoàn thiện cơ chế, quy trình phục vụ Nhân dân của lực lượng Công an nhân dân.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-300 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-1.5">
                  <h3 className="font-bold text-[#800000] dark:text-amber-300">
                    2. Khiếu nại (Theo Luật Khiếu nại &amp; TT 172/2026/TT-BCA)
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                    Áp dụng khi công dân đề nghị xem xét lại quyết định hành chính, hành vi hành chính có căn cứ cho rằng trái pháp luật, xâm phạm trực tiếp quyền, lợi ích hợp pháp của mình. Việc nộp đơn khiếu nại trực tuyến chỉ kích hoạt khi đơn vị có thẩm quyền phê duyệt hạ tầng định danh điện tử và chữ ký số chính thức; hiện nay công dân nộp trực tiếp tại Trụ sở Tiếp công dân hoặc gửi qua dịch vụ bưu chính kèm chữ ký/điểm chỉ theo quy định.
                  </p>
                </div>

                <div className="rounded-xl border border-red-300 bg-red-50/60 dark:bg-red-950/30 p-4 space-y-1.5">
                  <h3 className="font-bold text-red-800 dark:text-red-300 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4" />
                    3. Tố cáo &amp; Bảo vệ người tố cáo (Theo Luật Tố cáo &amp; NĐ 224/2025/NĐ-CP)
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                    Áp dụng khi báo cho cơ quan có thẩm quyền biết về hành vi vi phạm pháp luật của cán bộ, cơ quan gây thiệt hại đến lợi ích Nhà nước, quyền và lợi ích hợp pháp của tổ chức, cá nhân. Lưu ý tách biệt <strong>Tố cáo</strong> với <strong>Tố giác, tin báo về tội phạm</strong> (chuyển Cơ quan điều tra theo BLTTHS).
                  </p>
                </div>

                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 space-y-1.5">
                  <h3 className="font-bold text-stone-900 dark:text-white">
                    4. Liên hệ Địa điểm Tiếp công dân cơ quan Thanh tra CAND có thẩm quyền
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                    Công dân có thể liên hệ Địa điểm Tiếp công dân Công an cấp xã, Công an cấp tỉnh/thành phố hoặc Địa điểm Tiếp công dân Bộ Công an theo đúng cấp thẩm quyền giải quyết vụ việc.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
