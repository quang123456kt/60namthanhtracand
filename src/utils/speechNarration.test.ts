import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoomNarrationText,
  formatSpeedLabel,
  isSpeechSynthesisSupported,
  selectVietnameseVoice,
} from './speechNarration';
import { resolveRoomIdFromPeriod } from '../data/museumRooms';

test('isSpeechSynthesisSupported detects Web Speech API support safely', () => {
  assert.equal(isSpeechSynthesisSupported(null), false);
  assert.equal(isSpeechSynthesisSupported({ speechSynthesis: {} }), false);
  assert.equal(
    isSpeechSynthesisSupported({ speechSynthesis: {}, SpeechSynthesisUtterance: function () {} }),
    true
  );
});

test('selectVietnameseVoice prioritizes vi-VN then vi prefix and returns null when unavailable', () => {
  const voices = [
    { name: 'English US', lang: 'en-US' },
    { name: 'Vietnamese Generic', lang: 'vi' },
    { name: 'Microsoft HoaiMy Online (Natural) - Vietnamese', lang: 'vi-VN' },
  ];
  assert.equal(selectVietnameseVoice(voices)?.lang, 'vi-VN');
  assert.equal(selectVietnameseVoice([{ name: 'English US', lang: 'en-US' }]), null);
});

test('buildRoomNarrationText and resolveRoomIdFromPeriod work deterministically', () => {
  const txt = buildRoomNarrationText('Phòng 1: Cội nguồn và sự ra đời', 'Nội dung đã kiểm chứng.');
  assert.equal(txt, 'Phòng 1: Cội nguồn và sự ra đời. Nội dung đã kiểm chứng.');
  assert.equal(formatSpeedLabel(1.25), '1.25x');
  assert.equal(resolveRoomIdFromPeriod('1967-1975'), 'phong-2');
  assert.equal(resolveRoomIdFromPeriod('2010-2020'), 'phong-4');
  assert.equal(resolveRoomIdFromPeriod('2020-nay'), 'phong-6');
});
