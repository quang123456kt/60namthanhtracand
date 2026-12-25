export const INTRO_SESSION_STORAGE_KEY = 'ttcand_60_exhibition_intro_seen_v1';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function shouldShowExhibitionIntro(storage?: StorageLike | null, search = ''): boolean {
  if (search) {
    const params = new URLSearchParams(search);
    if (
      params.get('skipIntro') === '1' ||
      params.get('autostart') === '1' ||
      params.get('judge') === '1'
    ) {
      return false;
    }
  }
  if (!storage) return true;
  try {
    return storage.getItem(INTRO_SESSION_STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

export function markExhibitionIntroSeen(storage?: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(INTRO_SESSION_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota or restricted-context errors
  }
}
