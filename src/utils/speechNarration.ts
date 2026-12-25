export interface SpeechVoiceLike {
  name: string;
  lang: string;
  default?: boolean;
}

export const NARRATION_SPEED_OPTIONS = [0.85, 1, 1.25, 1.5] as const;
export type NarrationSpeed = (typeof NARRATION_SPEED_OPTIONS)[number];

export function isSpeechSynthesisSupported(win?: {
  speechSynthesis?: unknown;
  SpeechSynthesisUtterance?: unknown;
} | null): boolean {
  const target = win ?? (typeof window !== 'undefined' ? window : null);
  if (!target) return false;
  return Boolean(target.speechSynthesis && target.SpeechSynthesisUtterance);
}

export function selectVietnameseVoice<T extends SpeechVoiceLike>(voices: readonly T[]): T | null {
  if (!voices.length) return null;

  const exactViVN = voices.find((v) => v.lang.toLowerCase() === 'vi-vn');
  if (exactViVN) return exactViVN;

  const anyVi = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
  if (anyVi) return anyVi;

  const namedVietnamese = voices.find((v) => /vietnam|tiếng việt|linh|nam minh|hoai my/i.test(v.name));
  return namedVietnamese ?? null;
}

export function buildRoomNarrationText(roomTitle: string, script: string): string {
  const cleanTitle = roomTitle.trim();
  const cleanScript = script.trim();
  if (!cleanScript) return cleanTitle;
  return `${cleanTitle}. ${cleanScript}`;
}

export function formatSpeedLabel(rate: number): string {
  return `${rate}x`;
}
