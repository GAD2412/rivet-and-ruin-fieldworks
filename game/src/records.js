const KEY = 'fieldworks.contract-records.v1';

export function readRecords() {
  try {
    const records = JSON.parse(localStorage.getItem(KEY));
    return records && typeof records === 'object' && !Array.isArray(records) ? records : {};
  } catch {
    return {};
  }
}

export function recordDelivery(records, id, { cost, peakLoad }) {
  const previous = records[id];
  const peak = Math.round(peakLoad * 100);
  const record = {
    cost: Number.isFinite(previous?.cost) ? Math.min(previous.cost, cost) : cost,
    peak: Number.isFinite(previous?.peak) ? Math.min(previous.peak, peak) : peak,
  };
  if (previous?.cost === record.cost && previous?.peak === record.peak) return false;
  records[id] = record;
  try {
    localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    // The current session still retains its records when browser storage is unavailable.
  }
  return true;
}
