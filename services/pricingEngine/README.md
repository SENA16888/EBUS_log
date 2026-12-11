# Pricing engine (Pricing Master V1.1)

Pure TypeScript, no Firebase, no clock. The same code will run in the elog simulator (Phase 1C)
and in the server API (Phase 3). Spec: `EBUS_UNIFIED_SYSTEM_SPEC_V1.0.md`; plan: `EBUS_IMPLEMENTATION_PLAN.md`.

```ts
import { quote, toPublicQuote, VERSION_V11 } from './services/pricingEngine';
const result = quote(request, VERSION_V11, { today: '2026-12-11' }); // throws QuoteInputError on bad input
const forCustomer = toPublicQuote(result);                          // no cost / margin / floor
```

- **Money:** prices are integer VND. Internal costs are integer milli-VND (`fullCostMilli`) so the
  spec's fractional allocations (3,760,833.375đ/day vehicle, 206,250đ × weight) stay exact.
  `fullCost` is that value rounded to VND. Rates are basis points.
- **Order of calculation (spec 5.4):** launch → stations (instance × day, never per rotation) →
  extra waves (+40%) → custom (+20%) → show → workshop → add-ons → externals → minimum 9.9m →
  floor `cost / (1 − margin − commission)` → round up to 100k. Each adjustment is its own line.
- **Status:** any BLOCK → `BLOCKED`; else any REVIEW → `REVIEW_REQUIRED`; else `ESTIMATE_READY`.
- **Capacity in 1A** is the spec 6.2 group-size and duration check plus the tablet pool and VR limits.
  The slot-by-slot scheduler and live inventory come in Phase 2.
- **Seed `VERSION_V11`** is `APPROVED_INTERNAL`, never `PUBLISHED`. It contains internal costs:
  do not import it into anything shipped to browsers until Phase 1B rules are in place; the
  version will then be loaded from Firestore.
- Tests: `npm run test:pricing` (scenarios G01–G08, P01–P14, C02–C10, S01, input validation, public DTO).
