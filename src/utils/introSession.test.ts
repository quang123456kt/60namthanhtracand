import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_SESSION_STORAGE_KEY,
  markExhibitionIntroSeen,
  shouldShowExhibitionIntro,
  StorageLike,
} from './introSession';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('shouldShowExhibitionIntro displays once per session and suppresses on subsequent checks', () => {
  const storage = createMemoryStorage();
  assert.equal(shouldShowExhibitionIntro(storage, ''), true);

  markExhibitionIntroSeen(storage);
  assert.equal(storage.getItem(INTRO_SESSION_STORAGE_KEY), '1');
  assert.equal(shouldShowExhibitionIntro(storage, ''), false);
});

test('shouldShowExhibitionIntro respects skipIntro and autostart query parameters', () => {
  const storage = createMemoryStorage();
  assert.equal(shouldShowExhibitionIntro(storage, '?skipIntro=1'), false);
  assert.equal(shouldShowExhibitionIntro(storage, '?autostart=1'), false);
});
