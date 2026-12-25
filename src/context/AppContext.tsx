import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_MOCK_CASES } from '../data/mockCases';
import { IMAGE_ASSET_MAP } from '../data/imageData';
import {
  CaseDomain,
  CaseStatus,
  ImageAssetRecord,
  ImageVerificationStatus,
  MockCase,
  PetitionType,
} from '../types';
import { apiClient } from '../utils/apiClient';
import type { SiteMediaOverrideRecord } from '../server/types';

export type FontScale = 'normal' | 'large' | 'xlarge';
export type RoleView = 'citizen' | 'officer';

const IMAGE_OVERRIDE_STORAGE_KEY = 'ttcand_author_image_overrides_v1';

interface AppContextValue {
  cases: MockCase[];
  addCase: (newCase: MockCase) => void;
  updateCase: (
    caseCode: string,
    updates: {
      status?: CaseStatus;
      petitionType?: PetitionType;
      domain?: CaseDomain;
      assignedDepartment?: string;
      assignedOfficer?: string;
      note?: string;
    },
    actorLabel?: string
  ) => void;
  rateCase: (caseCode: string, rating: number, comment: string) => void;
  resetDemoData: () => void;

  fontScale: FontScale;
  cycleFontScale: (dir: 'up' | 'down') => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  reduceMotion: boolean;
  toggleReduceMotion: () => void;

  roleView: RoleView;
  setRoleView: (role: RoleView) => void;

  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  tourActive: boolean;
  tourStep: number;
  startTour: () => void;
  stopTour: () => void;
  setTourStep: (step: number) => void;

  authorEditMode: boolean;
  toggleAuthorEditMode: () => void;
  setAuthorEditMode: (enabled: boolean) => void;
  imageOverrides: Record<string, Partial<ImageAssetRecord>>;
  serverMediaOverrides: Record<string, SiteMediaOverrideRecord>;
  mediaLoaded: boolean;
  refreshMediaOverrides: () => Promise<void>;
  getResolvedImage: (id: string) => ImageAssetRecord | undefined;
  isServerOverridden: (id: string) => boolean;
  updateImageOverride: (id: string, patch: Partial<ImageAssetRecord>) => void;
  resetImageOverride: (id: string) => void;
  resetAllImageOverrides: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Toàn bộ dữ liệu hồ sơ lưu trong bộ nhớ phiên làm việc (không kết nối CSDL thật)
  const [cases, setCases] = useState<MockCase[]>(() => structuredClone(INITIAL_MOCK_CASES));
  const [fontScale, setFontScale] = useState<FontScale>('normal');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [reduceMotion, setReduceMotion] = useState<boolean>(false);
  const [roleView, setRoleView] = useState<RoleView>('citizen');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStep, setTourStep] = useState<number>(0);
  const [authorEditMode, setAuthorEditMode] = useState<boolean>(false);
  const [imageOverrides, setImageOverrides] = useState<Record<string, Partial<ImageAssetRecord>>>(
    () => {
      try {
        const raw = window.localStorage.getItem(IMAGE_OVERRIDE_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as Record<string, Partial<ImageAssetRecord>>) : {};
      } catch {
        return {};
      }
    }
  );

  const [serverMediaOverrides, setServerMediaOverrides] = useState<
    Record<string, SiteMediaOverrideRecord>
  >({});
  const [mediaLoaded, setMediaLoaded] = useState<boolean>(false);

  const refreshMediaOverrides = useCallback(async () => {
    try {
      const res = await apiClient.listMediaOverrides();
      setServerMediaOverrides(res.map || {});
    } catch {
      // Non-fatal fallback: keep base assets + any existing state
    } finally {
      setMediaLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refreshMediaOverrides();
  }, [refreshMediaOverrides]);

  useEffect(() => {
    try {
      window.localStorage.setItem(IMAGE_OVERRIDE_STORAGE_KEY, JSON.stringify(imageOverrides));
    } catch {
      // ignore storage quota errors
    }
  }, [imageOverrides]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (reduceMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
  }, [reduceMotion]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize =
      fontScale === 'xlarge' ? '19px' : fontScale === 'large' ? '17.5px' : '16px';
  }, [fontScale]);

  const cycleFontScale = (dir: 'up' | 'down') => {
    setFontScale((prev) => {
      if (dir === 'up') return prev === 'normal' ? 'large' : 'xlarge';
      return prev === 'xlarge' ? 'large' : 'normal';
    });
  };

  const addCase = (newCase: MockCase) => {
    setCases((prev) => [newCase, ...prev]);
  };

  const updateCase = (
    caseCode: string,
    updates: {
      status?: CaseStatus;
      petitionType?: PetitionType;
      domain?: CaseDomain;
      assignedDepartment?: string;
      assignedOfficer?: string;
      note?: string;
    },
    actorLabel = 'Cán bộ xử lý (Mô phỏng)'
  ) => {
    const nowLabel = '17/12/2026 · Hiện tại (Phiên mô phỏng)';
    setCases((prev) =>
      prev.map((item) => {
        if (item.caseCode !== caseCode) return item;

        const nextStatus = updates.status ?? item.status;
        const nextDept = updates.assignedDepartment ?? item.assignedDepartment;
        const nextOfficer = updates.assignedOfficer ?? item.assignedOfficer;
        const nextType = updates.petitionType ?? item.petitionType;
        const nextDomain = updates.domain ?? item.domain;

        const changedParts: string[] = [];
        if (updates.status && updates.status !== item.status) {
          changedParts.push(`Chuyển trạng thái thành "${updates.status}"`);
        }
        if (updates.petitionType && updates.petitionType !== item.petitionType) {
          changedParts.push(`Điều chỉnh loại đơn thành "${updates.petitionType}"`);
        }
        if (updates.domain && updates.domain !== item.domain) {
          changedParts.push(`Điều chỉnh lĩnh vực thành "${updates.domain}"`);
        }
        if (updates.assignedDepartment && updates.assignedDepartment !== item.assignedDepartment) {
          changedParts.push(`Phân công tới ${updates.assignedDepartment}`);
        }
        if (updates.assignedOfficer && updates.assignedOfficer !== item.assignedOfficer) {
          changedParts.push(`Giao cán bộ: ${updates.assignedOfficer}`);
        }
        if (updates.note) {
          changedParts.push(`Ghi chú: ${updates.note}`);
        }

        const nextTimeline = [...item.timeline];
        if (updates.status && updates.status !== item.status) {
          nextTimeline.push({
            id: `tl-${Date.now()}`,
            status: updates.status,
            timestamp: nowLabel,
            department: nextDept,
            summary: updates.note?.trim()
              ? updates.note
              : `Cán bộ mô phỏng cập nhật trạng thái hồ sơ sang "${updates.status}".`,
            note: `Cập nhật bởi ${actorLabel}`,
          });
        }

        const nextOutcome =
          nextStatus === 'Đã có kết quả' || nextStatus === 'Hoàn thành'
            ? `Phiếu phản hồi mẫu cập nhật cho ${item.caseCode}: ${nextDept} (${nextOfficer}) đã hoàn tất kiểm tra hồ sơ mẫu và cập nhật kết quả giải quyết minh họa.`
            : item.sampleOutcomeSummary;

        return {
          ...item,
          status: nextStatus,
          petitionType: nextType,
          domain: nextDomain,
          assignedDepartment: nextDept,
          assignedOfficer: nextOfficer,
          sampleOutcomeSummary: nextOutcome,
          timeline: nextTimeline,
          auditLog: [
            {
              id: `log-${Date.now()}`,
              timestamp: nowLabel,
              actor: actorLabel,
              action: 'Cập nhật hồ sơ mô phỏng',
              detail: changedParts.join(' · ') || 'Xem xét hồ sơ',
            },
            ...item.auditLog,
          ],
        };
      })
    );
  };

  const rateCase = (caseCode: string, rating: number, comment: string) => {
    setCases((prev) =>
      prev.map((item) =>
        item.caseCode === caseCode
          ? {
              ...item,
              satisfactionRating: rating,
              satisfactionComment: comment || 'Đánh giá trải nghiệm mô phỏng.',
              auditLog: [
                {
                  id: `log-rate-${Date.now()}`,
                  timestamp: '17/12/2026 · Hiện tại (Phiên mô phỏng)',
                  actor: 'Công dân trải nghiệm',
                  action: `Đánh giá ${rating}/5 sao`,
                  detail: comment || 'Gửi đánh giá hài lòng trên giao diện tra cứu.',
                },
                ...item.auditLog,
              ],
            }
          : item
      )
    );
  };

  const resetDemoData = () => {
    setCases(structuredClone(INITIAL_MOCK_CASES));
  };

  const startTour = () => {
    setTourStep(0);
    setTourActive(true);
  };

  const stopTour = () => {
    setTourActive(false);
  };

  const getResolvedImage = useCallback(
    (id: string): ImageAssetRecord | undefined => {
      const base = IMAGE_ASSET_MAP[id];
      if (!base) return undefined;
      const serverRow = serverMediaOverrides[id];
      const serverPatch: Partial<ImageAssetRecord> = serverRow
        ? {
            src: serverRow.src,
            ...(serverRow.caption !== null ? { caption: serverRow.caption } : {}),
            ...(serverRow.provider !== null ? { provider: serverRow.provider } : {}),
            ...(serverRow.timePeriod !== null ? { timePeriod: serverRow.timePeriod } : {}),
            ...(serverRow.sourceArticleUrl !== null
              ? { sourceArticleUrl: serverRow.sourceArticleUrl }
              : {}),
            ...(serverRow.author !== null ? { author: serverRow.author } : {}),
            ...(serverRow.verificationStatus !== null
              ? { verificationStatus: serverRow.verificationStatus as ImageVerificationStatus }
              : {}),
          }
        : {};
      const localOverride = imageOverrides[id];
      return { ...base, ...serverPatch, ...(localOverride ?? {}) };
    },
    [serverMediaOverrides, imageOverrides]
  );

  const isServerOverridden = useCallback(
    (id: string): boolean => Boolean(serverMediaOverrides[id]),
    [serverMediaOverrides]
  );

  const updateImageOverride = (id: string, patch: Partial<ImageAssetRecord>) => {
    setImageOverrides((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? {}), ...patch },
    }));
  };

  const resetImageOverride = (id: string) => {
    setImageOverrides((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const resetAllImageOverrides = () => {
    setImageOverrides({});
  };

  const value = useMemo<AppContextValue>(
    () => ({
      cases,
      addCase,
      updateCase,
      rateCase,
      resetDemoData,
      fontScale,
      cycleFontScale,
      darkMode,
      toggleDarkMode: () => setDarkMode((d) => !d),
      reduceMotion,
      toggleReduceMotion: () => setReduceMotion((r) => !r),
      roleView,
      setRoleView,
      searchOpen,
      setSearchOpen,
      tourActive,
      tourStep,
      startTour,
      stopTour,
      setTourStep,
      authorEditMode,
      toggleAuthorEditMode: () => setAuthorEditMode((v) => !v),
      setAuthorEditMode,
      imageOverrides,
      serverMediaOverrides,
      mediaLoaded,
      refreshMediaOverrides,
      getResolvedImage,
      isServerOverridden,
      updateImageOverride,
      resetImageOverride,
      resetAllImageOverrides,
    }),
    [
      cases,
      fontScale,
      darkMode,
      reduceMotion,
      roleView,
      searchOpen,
      tourActive,
      tourStep,
      authorEditMode,
      imageOverrides,
      serverMediaOverrides,
      mediaLoaded,
      refreshMediaOverrides,
      getResolvedImage,
      isServerOverridden,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
