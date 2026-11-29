import test from 'node:test';
import assert from 'node:assert/strict';
import { readRecords, recordDelivery } from '../game/src/records.js';

test('records keep the cheapest build and lowest strain independently per job', () => {
  const records = readRecords();
  assert.equal(recordDelivery(records, 'span', { cost: 70, peakLoad: .60 }), true);
  assert.equal(recordDelivery(records, 'span', { cost: 57, peakLoad: .96 }), true);
  assert.deepEqual(records.span, { cost: 57, peak: 60 });
  assert.equal(recordDelivery(records, 'span', { cost: 75, peakLoad: .75 }), false);
  recordDelivery(records, 'storm-shelter', { cost: 59, peakLoad: .3 });
  assert.deepEqual(records['storm-shelter'], { cost: 59, peak: 30 });
  assert.deepEqual(records.span, { cost: 57, peak: 60 });
});
