import test from 'node:test';
import assert from 'node:assert/strict';
import { FAQ_DATA } from '../data/faq';
import { LEGAL_LIBRARY_DATA } from '../data/legalLibrary';
import {
  findStructuredLegalAnswer,
  STRICT_INSUFFICIENT_BASIS_MESSAGE,
} from './faqAssistant';

test('findStructuredLegalAnswer returns structured 7-field answer for 176/2026/TT-BCA and 2025 Hero title', () => {
  const tt176 = findStructuredLegalAnswer('176/2026/TT-BCA', FAQ_DATA, LEGAL_LIBRARY_DATA);
  assert.equal(tt176.matched, true);
  assert.ok(tt176.legalBasisName);
  assert.ok(tt176.documentNumber);
  assert.ok(tt176.appliedArticles);
  assert.ok(tt176.legalStatusLabel);
  assert.ok(tt176.officialUrl);
  assert.ok(tt176.lastVerifiedDate);
  assert.match(tt176.answer, /176\/2026\/TT-BCA|14\/12\/2026|Biểu mẫu/i);

  const hero = findStructuredLegalAnswer(
    'Thanh tra Bộ Công an được phong tặng danh hiệu Anh hùng LLVTND khi nào?',
    FAQ_DATA,
    LEGAL_LIBRARY_DATA
  );
  assert.equal(hero.matched, true);
  assert.match(hero.answer, /10\/12\/2025/);
  assert.match(hero.answer, /2188/);
});

test('findStructuredLegalAnswer returns exact strict fallback message for unverified or out-of-scope queries', () => {
  const emptyRes = findStructuredLegalAnswer('   ', FAQ_DATA, LEGAL_LIBRARY_DATA);
  assert.equal(emptyRes.matched, false);
  assert.equal(emptyRes.answer, STRICT_INSUFFICIENT_BASIS_MESSAGE);

  const unknownRes = findStructuredLegalAnswer(
    'Mức lương cơ sở hay chế độ phụ cấp cụ thể của thanh tra viên năm 2027 là bao nhiêu tiền?',
    FAQ_DATA,
    LEGAL_LIBRARY_DATA
  );
  assert.equal(unknownRes.matched, false);
  assert.equal(unknownRes.answer, STRICT_INSUFFICIENT_BASIS_MESSAGE);
  assert.equal(
    unknownRes.fallbackMessage,
    'Chưa đủ cơ sở để đưa ra hướng dẫn chính xác. Vui lòng đối chiếu văn bản gốc hoặc liên hệ cơ quan có thẩm quyền.'
  );
});
