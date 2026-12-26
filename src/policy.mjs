// Only an explicit replay-safe read may be repeated after uncertain delivery.
// A 522 can follow a successful submission. Application 500 and 503 are answers.
const unreachable = new Set([502, 504, 520, 521, 522, 523, 524, 525, 526, 530]);
const neverArrived = new Set([521, 523, 525, 526, 530]);

export function shouldFailOver(replaySafe, status) {
  if (status === null) return replaySafe === true;
  return (replaySafe === true ? unreachable : neverArrived).has(status);
}

// Hold the previous decision between the two thresholds to prevent oscillation.
export function divertTraffic(previous, bytes, high = 250_000_000, low = 150_000_000) {
  if (!Number.isSafeInteger(high) || !Number.isSafeInteger(low) || low < 0 || low >= high)
    throw new RangeError('Expected ordered byte thresholds');
  return previous ? bytes >= low : bytes > high;
}

export const DAY_MS = 86_400_000;
const BUCKET_MS = 300_000;

// A sampled provider may need a small margin inside its maximum query range.
export function usageWindowStart(now, margin = 0) {
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(margin) || margin < 0 || margin >= DAY_MS)
    throw new RangeError('Expected a timestamp and a margin shorter than a day');
  return now - DAY_MS + margin;
}

// Keep the existing persisted slot numbers and shape. The caller owns storage.
export function rollingTraffic(state, bytes, now, high, low) {
  if (!Number.isSafeInteger(bytes) || bytes < 0) throw new RangeError('Invalid byte count');
  const cutoff = Math.floor(usageWindowStart(now) / BUCKET_MS);
  const slot = Math.floor(now / BUCKET_MS);
  const buckets = { ...state.buckets };
  if (bytes) buckets[slot] = (buckets[slot] ?? 0) + bytes;
  let total = 0;
  for (const key of Object.keys(buckets)) {
    if (Number(key) <= cutoff) delete buckets[key];
    else total += buckets[key];
  }
  return { buckets, full: divertTraffic(state.full, total, high, low) };
}
