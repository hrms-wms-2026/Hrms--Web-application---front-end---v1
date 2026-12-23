# Generated API types

`src/app/shared/api-types/backend-api.generated.ts` holds TypeScript types generated from the backend OpenAPI document. It is committed, so a backend contract change shows up as a diff in review.

## Regenerate

The backend no longer serves Swagger at runtime. It commits its OpenAPI documents to its own repository instead: `docs/api/openapi/tenant-v1.json` is the one for this app.

1. Update your backend checkout (`HRMS-Backend-v1`).
2. `npm run api:types -- --input <backend checkout>/docs/api/openapi/tenant-v1.json`
3. Review the diff of `backend-api.generated.ts`, fix anything that no longer compiles, and commit it together with the frontend change.

`npm run api:types` without `--input` still tries `https://localhost:7229/swagger/v1/swagger.json` (`DEFAULT_SWAGGER_URL` in `scripts/api-types/api-types-lib.mjs`). That URL no longer exists, so the plain command fails.

Other sources:

- Another server that hosts the document: `npm run api:types -- --url <swagger url>` or set `API_SWAGGER_URL`.

The certificate check is skipped only for `localhost`, `127.0.0.1` and `::1`, because the local backend uses a self-signed dev certificate.

## Check (for CI)

`npm run api:types:check` regenerates in memory and exits 1 if the committed file differs. It accepts the same `--input` / `--url` options. The release gate (`.github/workflows/release-gate.yml`, job `api-contract`) runs it only when the repository variable `API_SWAGGER_URL` is set. That URL must point to a hosted copy of `tenant-v1.json`, because the backend has no Swagger endpoint.

## Use

```ts
import type { ApiSchema, Assert, MatchesContract } from '../../../shared/api-types/api-schema';

// A request DTO that is exactly the backend shape: alias it.
export type CancelLeaveRequestRequest =
  ApiSchema<'ONEVO.Api.Contracts.Leave.Requests.CancelLeaveRequestRequest'>;

// A stricter hand-written DTO: keep it, and check it still fits the backend.
export type Contracts = [
  Assert<
    MatchesContract<
      CreateLeaveTypeRequest,
      ApiSchema<'ONEVO.Api.Contracts.Leave.Types.CreateLeaveTypeRequest'>
    >
  >,
];
```

- Schema keys are the full backend type names. Do not shorten them: two `CreateCalendarEventRequest` types exist.
- `MatchesContract` fails the build when a field is renamed, removed, added or retyped, at any nesting level (nested objects and array elements included). The frontend type may be stricter (non-null, string union, optional). It also accepts `readonly` properties and arrays in frontend DTOs (it compares by shape).
- View models (what a component shows) stay hand-written. Only request and response DTOs come from the contract.
- **Response types are not generated yet.** The backend documents no response schemas. See `docs/Improvements/person-4-api-layer-and-cleanup/task-08-backend-contract-gaps.md`.

Reference module: Leave (`src/app/modules/leave/models/leave-api-contract.ts`).

Generator: `openapi-typescript` (types only, no client), options `propertiesRequiredByDefault` and `alphabetize`. Script: `scripts/api-types/`. Tests: `npm run test:scripts`.
