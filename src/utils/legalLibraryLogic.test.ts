import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGAL_LIBRARY_DATA,
  LEGAL_STATUS_OPTIONS,
  LEGAL_TOPIC_GROUPS,
} from '../data/legalLibrary';
import {
  filterLegalDocuments,
  formatLegalCitation,
  getLegalStatusBadgeStyle,
} from './legalLibraryLogic';

test('LEGAL_LIBRARY_DATA covers all 10 topic groups and verified 2025-2026 status classifications', () => {
  assert.ok(LEGAL_LIBRARY_DATA.length >= 22);
  assert.equal(LEGAL_TOPIC_GROUPS.length, 10);
  assert.equal(LEGAL_STATUS_OPTIONS.length, 5);

  for (const group of LEGAL_TOPIC_GROUPS) {
    const count = LEGAL_LIBRARY_DATA.filter((doc) => doc.topicGroup === group).length;
    assert.ok(count >= 1, `Topic group "${group}" must contain at least 1 document`);
  }
});

test('filterLegalDocuments accurately filters active, partially repealed, fully repealed, and unverified laws', () => {
  const partial = filterLegalDocuments(LEGAL_LIBRARY_DATA, {
    search: '',
    topicGroup: 'Tất cả',
    legalStatus: 'Hết hiệu lực một phần',
    issuer: 'Tất cả',
  });
  const partialNumbers = partial.map((d) => d.documentNumber);
  assert.ok(partialNumbers.includes('01/2023/TT-BCA'));
  assert.ok(partialNumbers.includes('42/2013/QH13'));
  assert.ok(partialNumbers.includes('02/2011/QH13'));
  assert.ok(partialNumbers.includes('25/2018/QH14'));

  const repealed = filterLegalDocuments(LEGAL_LIBRARY_DATA, {
    search: '',
    topicGroup: 'Tất cả',
    legalStatus: 'Hết hiệu lực toàn bộ',
    issuer: 'Tất cả',
  });
  const repealedNumbers = repealed.map((d) => d.documentNumber);
  assert.ok(repealedNumbers.includes('11/2022/QH15'));
  assert.ok(repealedNumbers.includes('41/2014/NĐ-CP'));
  assert.ok(repealedNumbers.includes('64/2014/NĐ-CP'));
  assert.ok(repealedNumbers.includes('19/2022/TT-BCA'));
  assert.ok(repealedNumbers.includes('85/2020/TT-BCA'));

  const unverified = filterLegalDocuments(LEGAL_LIBRARY_DATA, {
    search: '',
    topicGroup: 'Tất cả',
    legalStatus: 'Chưa kiểm chứng',
    issuer: 'Tất cả',
  });
  const unverifiedNumbers = unverified.map((d) => d.documentNumber);
  assert.ok(unverifiedNumbers.some((n) => n.includes('101/2015/QH13')));
  assert.ok(unverifiedNumbers.includes('29/2018/QH14'));

  const search176 = filterLegalDocuments(LEGAL_LIBRARY_DATA, {
    search: '176/2026',
    topicGroup: 'Tất cả',
    legalStatus: 'Tất cả',
    issuer: 'Tất cả',
  });
  assert.equal(search176.length >= 1, true);
  assert.equal(search176[0].documentNumber, '176/2026/TT-BCA');
  assert.equal(search176[0].legalStatus, 'Còn hiệu lực');
});

test('getLegalStatusBadgeStyle and formatLegalCitation cover all 5 statuses cleanly', () => {
  for (const st of LEGAL_STATUS_OPTIONS) {
    const style = getLegalStatusBadgeStyle(st);
    assert.ok(style.bg.length > 0);
    assert.ok(style.text.length > 0);
    assert.ok(style.border.length > 0);
  }

  const doc176 = LEGAL_LIBRARY_DATA.find((d) => d.id === 'law-tt-176-2026');
  assert.ok(doc176);
  const citation = formatLegalCitation(doc176);
  assert.match(citation, /176\/2026\/TT-BCA/);
  assert.match(citation, /Còn hiệu lực/);
});
