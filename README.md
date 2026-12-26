# Waypoint Policy

Decide when a request can safely reach a second origin and when traffic should divert to stay within a rolling byte budget. These functions use no external packages and perform no network or storage operations.

Run `npm test` with Node 22 or 24. No install required. Import the module directly or embed a reviewed copy in a single-file worker.

```js
import { shouldFailOver } from './src/policy.mjs';

shouldFailOver(true, 522)   // true for a read that is safe to repeat
shouldFailOver(false, 522)  // false when the first attempt may have committed
shouldFailOver(true, 503)   // false for an application response
```

## Try a second origin

Call `shouldFailOver(replaySafe, status)` after the first attempt. Use null for a transport exception. Mark a request replay-safe only if repeating it cannot cause harm. Even GET requests can trigger actions. Only attempt a single fallback. A diagnostic request for a specific origin should stay there.

This policy assumes a trusted Cloudflare edge issued 521, 523, 525, 526 or 530 before the request reached the origin. Those are the only statuses that allow retrying a write. A service that can return one of these codes after processing the request violates that assumption. Do not use this policy for writes in that environment. An ambiguous timeout can follow a successful write.

## Track a daily byte budget

Call `rollingTraffic({ buckets: {}, full: false }, bytes, Date.now(), high, low)` with a nonnegative integer increment. Persist the returned state for the next call. Use zero to age out old entries. Slots span five minutes. By default diversion starts above 250 million bytes and ends below 150 million. Boundary equality preserves the previous decision. The caller owns storage, routing and handling lost samples. This policy cannot cap a bill.

## Embed

For single-file hosts surround the generated block with lines containing `// BEGIN kontourai/waypoint` and `// END kontourai/waypoint`. Run `node scripts/embed.mjs --write worker.mjs` on a scratch copy and verify with `node scripts/embed.mjs --check worker.mjs`. Review the diff before using the generated file.

## License

[Apache License 2.0](LICENSE). Retain the license when redistributing embedded copies.
