import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_SCENARIOS } from '../data/demoScenarios';
import { INITIAL_MOCK_CASES } from '../data/mockCases';
import {
  AI_PIPELINE_STAGES,
  buildSimulationSafetySummary,
  createCaseFromDemoScenario,
} from './simulationPipeline';

test('DEMO_SCENARIOS covers all 10 required fictional situations with complete sample artifacts', () => {
  assert.equal(DEMO_SCENARIOS.length, 10);
  assert.equal(DEMO_SCENARIOS[0].aiSimulation.suggestedType, 'Khiếu nại');
  assert.equal(DEMO_SCENARIOS[1].aiSimulation.suggestedType, 'Khiếu nại');
  assert.equal(DEMO_SCENARIOS[2].aiSimulation.suggestedType, 'Tố cáo');
  assert.equal(DEMO_SCENARIOS[3].aiSimulation.suggestedType, 'Tố cáo');
  assert.equal(DEMO_SCENARIOS[4].aiSimulation.suggestedType, 'Phản ánh');
  assert.equal(DEMO_SCENARIOS[5].isUncertainType, true);
  assert.equal(DEMO_SCENARIOS[5].aiSimulation.suggestedType, 'Cần phân tách / xem xét thêm');
  assert.ok(DEMO_SCENARIOS[5].aiSimulation.uncertaintyGuidance?.options.length);
  assert.equal(DEMO_SCENARIOS[7].isIncompleteOrAnonymous, true);
  assert.equal(DEMO_SCENARIOS[8].isIncompleteOrAnonymous, true);
  assert.equal(DEMO_SCENARIOS[9].isCriminalSignCase, true);

  for (const sc of DEMO_SCENARIOS) {
    assert.ok(sc.sampleDocuments.length >= 1, `${sc.id} must have sample documents`);
    assert.ok(sc.aiSimulation.similarCaseCode.startsWith('DEMO-TT-2027-'));
    assert.ok(sc.aiSimulation.workflowDistinctionNote.length > 10);
    assert.ok(sc.illustrativeWorkflow.length >= 3);
  }
});

test('AI_PIPELINE_STAGES defines all 8 required visual simulation stages ending with awaiting officer confirmation', () => {
  assert.equal(AI_PIPELINE_STAGES.length, 8);
  assert.equal(AI_PIPELINE_STAGES[0].key, 'read-content');
  assert.equal(AI_PIPELINE_STAGES[7].key, 'await-officer');
  assert.match(AI_PIPELINE_STAGES[7].title, /Chờ cán bộ xác nhận/i);
});

test('buildSimulationSafetySummary strictly enforces simulation-only, non-auto-decision, and non-auto-rejection guardrails', () => {
  const toCaoScenario = DEMO_SCENARIOS[2];
  const unconfirmed = buildSimulationSafetySummary(toCaoScenario, false);
  assert.equal(unconfirmed.isSimulationOnly, true);
  assert.equal(unconfirmed.autoDecidesJurisdiction, false);
  assert.equal(unconfirmed.autoDecidesOutcome, false);
  assert.equal(unconfirmed.autoRejectsIncomplete, false);
  assert.equal(unconfirmed.requiresOfficerConfirmation, true);
  assert.equal(unconfirmed.isIdentityProtected, true);

  const confirmed = buildSimulationSafetySummary(toCaoScenario, true);
  assert.equal(confirmed.requiresOfficerConfirmation, false);

  const incompleteSummary = buildSimulationSafetySummary(DEMO_SCENARIOS[7], false);
  assert.equal(incompleteSummary.isIncompleteOrAnonymous, true);
  assert.equal(incompleteSummary.autoRejectsIncomplete, false);

  const criminalSummary = buildSimulationSafetySummary(DEMO_SCENARIOS[9], false);
  assert.equal(criminalSummary.isCriminalSignCase, true);
  assert.equal(criminalSummary.isIdentityProtected, true);
});

test('createCaseFromDemoScenario creates masked whistleblower records, preserves incomplete status, and prevents duplicates', () => {
  const toCaoScenario = DEMO_SCENARIOS[2];
  const created = createCaseFromDemoScenario(toCaoScenario, INITIAL_MOCK_CASES);

  assert.equal(created.caseCode, toCaoScenario.defaultCaseCode);
  assert.equal(created.petitionType, 'Tố cáo');
  assert.match(created.citizenProfile.fullName, /ẩn danh/i);
  assert.equal(created.status, 'Chờ kiểm tra');

  const reused = createCaseFromDemoScenario(toCaoScenario, [created, ...INITIAL_MOCK_CASES]);
  assert.equal(reused, created);

  const incompleteCase = createCaseFromDemoScenario(DEMO_SCENARIOS[7], INITIAL_MOCK_CASES);
  assert.equal(incompleteCase.status, 'Cần bổ sung thông tin');

  const multiContentCase = createCaseFromDemoScenario(DEMO_SCENARIOS[5], INITIAL_MOCK_CASES);
  assert.equal(multiContentCase.petitionType, 'Khiếu nại');
});
