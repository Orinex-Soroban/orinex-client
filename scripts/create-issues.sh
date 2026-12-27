#!/usr/bin/env bash
# Create the 15 backlog issues for orinex-client.
#
# Requirements:
#   - gh CLI installed and authenticated (`gh auth login`)
#   - permission to create issues and labels on Orinex-Soroban/orinex-client
#
# Usage:
#   ./scripts/create-issues.sh
#
# Existing issues with the same title are skipped, so the script is safe to
# run more than once.
#
# Labels: no "drips-wave" label and no complexity labels are used.

set -euo pipefail

REPO="${REPO:-Orinex-Soroban/orinex-client}"

ensure_label() {
  local name="$1"
  local color="$2"
  local description="$3"
  gh label create "$name" \
    --repo "$REPO" \
    --color "$color" \
    --description "$description" \
    --force >/dev/null
}

issue_exists() {
  local title="$1"
  gh issue list \
    --repo "$REPO" \
    --state all \
    --limit 200 \
    --json title \
    --jq '.[].title' | grep -Fxq "$title"
}

create_issue() {
  local title="$1"
  local labels="$2"
  local body="$3"

  if issue_exists "$title"; then
    echo "skip: $title"
    return 0
  fi

  gh issue create \
    --repo "$REPO" \
    --title "$title" \
    --label "$labels" \
    --body "$body"
  echo "created: $title"
}

# Labels introduced by this repository. Standard GitHub labels
# (enhancement, documentation, good first issue) already exist.
ensure_label "bindings" "5319e7" "Soroban contract bindings sync"
ensure_label "networks" "0e8a16" "Network manifests and contract IDs"
ensure_label "tests" "fbca04" "Unit tests"
ensure_label "client" "1d76db" "Typed client behavior and helpers"
ensure_label "events" "d4c5f9" "Soroban contract event decoding"
ensure_label "ci" "c5def5" "CI and repository automation"
ensure_label "release" "bfd4f2" "Release and publishing workflow"

# ---------------------------------------------------------------------------
# 1. Bindings sync with orinex-core
# ---------------------------------------------------------------------------
create_issue \
  "feat(bindings): sync primary contract bindings with orinex-core" \
  "enhancement,bindings" \
  "$(cat <<'EOF'
## Summary

Synchronize `src/bindings/primary.ts`, `src/types.ts`, `src/errors.ts`, `src/client.ts` and `src/networks.ts` with the paired `orinex-core` contract release.

`orinex-core` is the source of truth for the contract spec, Wasm version, error codes and deployment manifests. `stellar contract bindings typescript` is deprecated in `stellar-cli` 30.0.1, so the typed bindings are maintained by hand and delegate XDR encoding, Soroban RPC simulation and submission to `@stellar/stellar-sdk` (pinned to `17.5.0`).

Update `PRIMARY_ABI` and `PRIMARY_ERROR_CODES` so ABI drift shows up in tests.

## Acceptance Criteria

- [ ] Function names, argument order and argument object keys match the `orinex-core` contract reference.
- [ ] `Deal`, `Config` and `DealStatus` types match the contract structs and enum discriminants.
- [ ] Contract error codes `1`-`12` match `errors.rs`; existing codes are not renumbered.
- [ ] Testnet contract ID, token ID, RPC URL and passphrase in `src/networks.ts` match `deployments/testnet.json` in the paired `orinex-core` tag.
- [ ] `PRIMARY_ABI`, `PRIMARY_ERROR_CODES` and `tests/abi.test.ts` are updated together.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.
- [ ] The pull request names the paired `orinex-core` release tag and contract IDs.
- [ ] No `any` appears in public exports.

## Tech Stack

- TypeScript (strict, `NodeNext`, `verbatimModuleSyntax`)
- `@stellar/stellar-sdk` `17.5.0` Soroban contract clients and Soroban RPC
- `orinex-core` Soroban contract spec, Wasm and deployment manifests
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 2. Network configuration validation
# ---------------------------------------------------------------------------
create_issue \
  "feat(networks): validate network configuration manifests" \
  "enhancement,networks" \
  "$(cat <<'EOF'
## Summary

Add runtime validation for `NetworkConfig` manifests and the contract ID values used by `createClient`.

A bad contract ID, token ID, RPC URL, passphrase or token decimals currently fails late inside the SDK. Validate these values in `src/networks.ts` and reject invalid custom network configs with a clear `RangeError` before any Soroban RPC request is made.

Validation must cover known networks and caller-supplied custom configs, while keeping the existing exported types and no-`any` public API.

## Acceptance Criteria

- [ ] Validate `contractId` and `tokenId` as Stellar contract addresses (`C…`, StrKey format) and reject invalid values with `RangeError`.
- [ ] Validate `rpcUrl` as an `https://` URL (allow `http://` only when explicitly requested through SDK `allowHttp` options) and reject invalid URLs.
- [ ] Validate `networkPassphrase` and `name` as non-empty strings.
- [ ] Validate `tokenDecimals` as an integer in a sensible token range (for example `0`-`18`).
- [ ] Validate `explorerUrl` as an `https://` URL that contains the contract ID.
- [ ] `resolveNetwork` keeps rejecting unknown network names and returning custom configs safely.
- [ ] Add unit tests in `tests/networks.test.ts` for valid configs, invalid contract IDs, invalid URLs, bad decimals and custom configs.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.
- [ ] No `any` appears in public exports.

## Tech Stack

- TypeScript (strict, `noUncheckedIndexedAccess`)
- `@stellar/stellar-sdk` (`StrKey` and network helpers)
- Soroban RPC network configuration and contract ID manifests
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 3. Unit tests for uncovered paths
# ---------------------------------------------------------------------------
create_issue \
  "test(client): add unit tests for uncovered write and error paths" \
  "tests,client" \
  "$(cat <<'EOF'
## Summary

Expand deterministic unit tests for the paths that are not covered yet in `src/client.ts`, `src/errors.ts`, `src/types.ts` and `src/networks.ts`.

Cover every failure point in write methods (call assembly, simulation failure, `signAndSend` failure, final sent error), all `ContractError` decoding formats, fee calculation bounds and custom network configs. Mock the contract client or SDK boundary; do not call live Soroban RPC endpoints.

## Acceptance Criteria

- [ ] Tests cover each write method's simulation error path and prove `signAndSend` is not called after a failed simulation.
- [ ] Tests cover thrown errors and `Result` errors from `signAndSend`, including host error strings such as `Error(Contract, #10)`.
- [ ] Tests cover invalid `dealId` values outside the `u64` range and unknown `DealStatus` values.
- [ ] `tests/errors.test.ts` covers all codes `1`-`12`, unknown codes, base64 `ScVal` payloads, nested `cause` objects and `ContractError.is`.
- [ ] Tests cover `calculateFee` and `calculateNet`, including rounding down, zero, negative amount, non-integer fee and the `MAX_FEE_BPS` cap.
- [ ] Tests cover `resolveNetwork` for known names, unknown names and custom configs.
- [ ] No test depends on a live network or a real account key.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `@stellar/stellar-sdk` Soroban contract client types and XDR `ScVal`
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 4. Coverage thresholds in CI
# ---------------------------------------------------------------------------
create_issue \
  "chore(ci): add test coverage reporting and thresholds" \
  "tests,ci" \
  "$(cat <<'EOF'
## Summary

Add coverage reporting to the test suite and enforce a minimum threshold in CI so new code cannot reduce test coverage.

Use the Vitest coverage provider, add a `test:coverage` script, and run it in the existing CI job or a dedicated step. Upload the coverage report as a workflow artifact.

## Acceptance Criteria

- [ ] Add a `vitest.config.ts` with coverage enabled for `src/**/*.ts` and sensible exclusions.
- [ ] Add `npm run test:coverage` and accept the current measured baseline, with thresholds at or above 85% lines/functions and 80% branches.
- [ ] CI runs coverage and fails when a threshold is not met.
- [ ] Coverage output is ignored by git (`coverage/` is already in `.gitignore`).
- [ ] README or `CONTRIBUTING.md` documents the coverage command.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- Vitest and `@vitest/coverage-v8`
- GitHub Actions
EOF
)"

# ---------------------------------------------------------------------------
# 5. Input validation before simulation
# ---------------------------------------------------------------------------
create_issue \
  "feat(client): validate write inputs before Soroban RPC simulation" \
  "enhancement,client" \
  "$(cat <<'EOF'
## Summary

Validate write method inputs locally before the SDK assembles and simulates a Soroban transaction.

Invalid requests currently reach the network and fail with a contract error or an SDK encoding error. Reject malformed local inputs early with `RangeError` while keeping on-chain `ContractError` responses unchanged. Validate only values that do not need a network call.

## Acceptance Criteria

- [ ] `createDeal` rejects non-positive amounts, deadlines outside the `u64` range, and identical payer/payee/arbiter addresses with `RangeError`.
- [ ] `initialize` and `setFeeBps` reject fee values that are not integers in `0..=MAX_FEE_BPS`.
- [ ] Address arguments are checked as non-empty Stellar addresses (`G…` or `C…`, StrKey format) where practical.
- [ ] `resolveDispute`, `setFeeRecipient` and all deal-id methods reuse the shared validators.
- [ ] Local validation happens before the contract method is called; contract errors from simulation still surface as `ContractError`.
- [ ] Unit tests cover each validation branch and the no-RPC-failure path.
- [ ] No `any` appears in public exports.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `@stellar/stellar-sdk` (`StrKey` and contract client types)
- Soroban contract bindings
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 6. Dry-run simulation methods
# ---------------------------------------------------------------------------
create_issue \
  "feat(client): add dry-run simulation methods for write calls" \
  "enhancement,client" \
  "$(cat <<'EOF'
## Summary

Add simulation-only helpers for write calls so `orinex-console` and other consumers can preview a transaction and detect contract errors before asking a wallet to sign.

The helpers should call the SDK contract method to assemble and simulate the transaction, return the typed result or throw `ContractError`, and never call `signAndSend`.

## Acceptance Criteria

- [ ] Add simulation methods for the write surface, for example `simulateCreateDeal`, `simulateFundDeal` and `simulateRelease` (alias them consistently or use a small shared helper).
- [ ] Simulation returns the decoded contract result and updates nothing on-chain.
- [ ] A simulated contract error throws `ContractError` with the correct `code` and `variant`.
- [ ] Signers (`signTransaction`, `Keypair`) are never invoked by a simulation helper.
- [ ] Method options and client defaults are merged like the existing write methods.
- [ ] Unit tests cover success, contract error and signer-not-called behavior.
- [ ] README documents one simulation example using Soroban RPC testnet.
- [ ] No `any` appears in public exports.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `@stellar/stellar-sdk` `AssembledTransaction` simulation and Soroban RPC
- Soroban contract bindings
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 7. Token amount helpers
# ---------------------------------------------------------------------------
create_issue \
  "feat(client): add token amount formatting and parsing helpers" \
  "enhancement,client" \
  "$(cat <<'EOF'
## Summary

Add strict helpers to convert between contract `bigint` amounts (smallest token unit) and human-readable decimal strings.

`NetworkConfig.tokenDecimals` already exists but no helpers use it. Consumers such as `orinex-console` need safe display values and input parsing without floating-point math.

## Acceptance Criteria

- [ ] Export `formatTokenAmount(amount: bigint, decimals: number): string` from the package entry point.
- [ ] Export `parseTokenAmount(value: string, decimals: number): bigint` from the package entry point.
- [ ] Formatting supports zero, negative amounts, trailing-zero trimming and large `i128`-scale values.
- [ ] Parsing rejects empty strings, non-decimal characters, too many fractional digits and values outside the `i128` range with `RangeError`.
- [ ] Decimals must be an integer in `0..=18`; invalid decimals throw `RangeError`.
- [ ] Add tests for rounding-free conversion in both directions and all error cases.
- [ ] README shows a short example using `NETWORKS.testnet.tokenDecimals`.
- [ ] No `any` appears in public exports.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `bigint` arithmetic for Stellar `i128` token amounts
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 8. Retryable RPC error classification
# ---------------------------------------------------------------------------
create_issue \
  "feat(errors): classify transient Soroban RPC errors for retries" \
  "enhancement,client" \
  "$(cat <<'EOF'
## Summary

Add a small helper that tells consumers whether an error is a transient Soroban RPC failure that is safe to retry.

`orinex-relay` polls and submits transactions in the background. It needs to retry timeouts, rate limits and connection failures, while never retrying decoded contract errors.

## Acceptance Criteria

- [ ] Export `isRetryableRpcError(error: unknown): boolean` from the package entry point.
- [ ] `ContractError` instances always return `false`, including nested in a `cause` chain.
- [ ] Detect common transient failures such as request timeouts, HTTP 429/5xx, connection reset and fetch failures.
- [ ] Return `false` for validation errors, `RangeError` and unknown non-RPC errors.
- [ ] Do not change the existing `parseContractError` behavior or error codes.
- [ ] Add unit tests for retryable errors, non-retryable HTTP statuses, contract errors and nested `cause` values.
- [ ] Document the helper in README with a short usage note.
- [ ] No `any` appears in public exports.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict, `useUnknownInCatchVariables`)
- `@stellar/stellar-sdk` Soroban RPC errors
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 9. Contract event decoding for relay
# ---------------------------------------------------------------------------
create_issue \
  "feat(events): add typed contract event decoding helpers for orinex-relay" \
  "enhancement,events,bindings" \
  "$(cat <<'EOF'
## Summary

Add typed decoding helpers for `primary` contract events so `orinex-relay` can turn Soroban RPC event topics and values into typed event objects.

The event names, topic layout and payload fields must match the `orinex-core` contract release. Use `@stellar/stellar-sdk` XDR helpers to decode `ScVal` values; do not add a second RPC client.

## Acceptance Criteria

- [ ] Confirm the event schema (names, topics, data fields) with the paired `orinex-core` contract release or `docs/contract-reference.md`.
- [ ] Export typed event interfaces and a decoder such as `decodeContractEvent(event)` from the package entry point.
- [ ] Decoders handle every event emitted by `primary` (for example deal created, funded, released, refunded and disputed).
- [ ] Unknown event topics return `undefined` or throw a clear `RangeError`; choose and document one behavior.
- [ ] Add `PRIMARY_EVENTS` (or similar) snapshot data so ABI drift shows up in tests.
- [ ] Unit tests use base64 `ScVal` fixtures; no live RPC calls.
- [ ] README documents the event helper and the `orinex-relay` use case.
- [ ] No `any` appears in public exports.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `@stellar/stellar-sdk` XDR (`ScVal`) and Soroban RPC events
- `orinex-core` contract event spec
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 10. Multi-network manifest support
# ---------------------------------------------------------------------------
create_issue \
  "feat(networks): support additional orinex-core network deployment manifests" \
  "enhancement,networks" \
  "$(cat <<'EOF'
## Summary

Prepare `src/networks.ts` for additional `orinex-core` deployments (for example futurenet or mainnet) without breaking the existing testnet default.

Only add a network when `orinex-core` publishes a matching `deployments/<network>.json` manifest with real contract IDs. Do not invent or copy contract IDs between networks.

## Acceptance Criteria

- [ ] Add a documented workflow in `src/bindings/README.md` for copying a deployment manifest from `orinex-core` into `NETWORKS`.
- [ ] Add support (and tests) for at least one additional deployment manifest shape, or a fixture-based test that proves adding a network is a data-only change.
- [ ] `DEFAULT_NETWORK` stays `testnet` unless a release decision changes it.
- [ ] `resolveNetwork`, `isNetworkName` and `createClient` work with every registered network.
- [ ] `tests/networks.test.ts` verifies every manifest, including the explorer URL and contract ID.
- [ ] README compatibility table lists every supported network.
- [ ] Network validation from the validation issue is reused if already merged.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `@stellar/stellar-sdk` network helpers
- `orinex-core` `deployments/*.json` manifests
- Soroban RPC endpoints
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 11. Bounded deal range read helper
# ---------------------------------------------------------------------------
create_issue \
  "feat(client): add bounded deal range read helper" \
  "enhancement,client" \
  "$(cat <<'EOF'
## Summary

Add a helper that reads a bounded range of deals using `get_deal_count` and `get_deal`, with limited concurrency.

`orinex-console` and `orinex-relay` often need several deals at once. A shared helper avoids unbounded `Promise.all` calls against Soroban RPC and keeps error handling consistent.

## Acceptance Criteria

- [ ] Export a helper such as `getDealsInRange({ from, to, concurrency })` or `getDeals(ids, { concurrency })` on `OrinexClient`.
- [ ] Reject invalid ranges (negative ids, `from > to`, range larger than a documented cap) with `RangeError`.
- [ ] Default concurrency is small (for example 4) and configurable; never exceed the requested limit.
- [ ] Deal results keep the existing `Deal` normalization and `ContractError` behavior.
- [ ] Missing deals surface `ContractError` (code 7, `DealNotFound`) with the failed deal id in the error context or message.
- [ ] Add unit tests for normal ranges, invalid ranges, concurrency limit and error propagation with a mocked contract client.
- [ ] README documents one read example using Soroban RPC testnet.
- [ ] No `any` appears in public exports.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `@stellar/stellar-sdk` Soroban contract client
- Soroban RPC
- Vitest
EOF
)"

# ---------------------------------------------------------------------------
# 12. Runnable examples
# ---------------------------------------------------------------------------
create_issue \
  "docs(examples): add runnable Soroban RPC read and write examples" \
  "documentation,good first issue" \
  "$(cat <<'EOF'
## Summary

Add an `examples/` folder with small, runnable TypeScript scripts that use the package against Soroban RPC testnet.

Examples must use only Soroban RPC and typed contract clients. Keep secrets out of the repository and make write examples opt-in.

## Acceptance Criteria

- [ ] `examples/read-testnet.ts` reads config, deal count and one deal from testnet and prints decoded values.
- [ ] `examples/write-testnet.ts` reads a keypair from an environment variable and runs a create/fund flow on testnet only; it refuses to run without explicit opt-in.
- [ ] Examples import the package through its public entry point and use `NETWORKS.testnet`.
- [ ] No secret keys, mnemonics or private RPC URLs are committed.
- [ ] Add npm scripts to run the examples (add `tsx` as a dev dependency if needed).
- [ ] README links to both examples and explains required environment variables.
- [ ] `npm run typecheck` covers the examples (add a tsconfig include or a separate typecheck command).
- [ ] `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict, ESM)
- `@stellar/stellar-sdk` Soroban RPC and contract clients
- Node.js `>=22.12.0`
- `tsx` (if required)
EOF
)"

# ---------------------------------------------------------------------------
# 13. npm publish workflow with provenance
# ---------------------------------------------------------------------------
create_issue \
  "chore(ci): add npm publish workflow with provenance for tagged releases" \
  "ci,release" \
  "$(cat <<'EOF'
## Summary

Add a GitHub Actions workflow that publishes `@orinex-soroban/client` to npm from a version tag with a provenance attestation.

Use npm Trusted Publishing (OIDC) where possible, or `npm publish --provenance` with a restricted token if OIDC is not yet configured. The workflow must verify that the tag matches `package.json` version.

## Acceptance Criteria

- [ ] Add `.github/workflows/publish.yml` triggered on `v*` tags (and optionally `workflow_dispatch`).
- [ ] Workflow runs `npm ci`, `npm run typecheck`, `npm test` and `npm run build` before publishing.
- [ ] Workflow verifies that `vX.Y.Z` equals the `version` field in `package.json` and exits on mismatch.
- [ ] Workflow uses least privileges; OIDC publishing uses `permissions: id-token: write` and `contents: read`.
- [ ] Publishing uses `npm publish --provenance --access public` and fails if `dist/` is missing.
- [ ] Do not commit npm tokens; document required repository or npm trusted-publisher settings.
- [ ] Update `SECURITY.md` provenance notes and README installation instructions once the first npm release exists.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- GitHub Actions
- npm Trusted Publishing / provenance (OIDC)
- TypeScript build output (`dist/`)
- `@stellar/stellar-sdk` package metadata
EOF
)"

# ---------------------------------------------------------------------------
# 14. Dependency audit and Dependabot
# ---------------------------------------------------------------------------
create_issue \
  "chore(ci): add Dependabot and high-severity npm audit checks" \
  "ci" \
  "$(cat <<'EOF'
## Summary

Add automated dependency updates and a high-severity audit gate to enforce the supply-chain policy in `SECURITY.md`.

The package has one runtime dependency (`@stellar/stellar-sdk`), but `package-lock.json` includes dev and transitive dependencies that must be reviewed.

## Acceptance Criteria

- [ ] Add `.github/dependabot.yml` with weekly updates for `npm` and `github-actions`.
- [ ] Group minor and patch updates for dev dependencies where practical; keep `@stellar/stellar-sdk` updates visible as their own pull request.
- [ ] Add an `audit` npm script or CI step running `npm audit --audit-level=high`.
- [ ] CI runs the audit check on pull requests and pushes to `main`.
- [ ] A failing audit blocks merge unless a linked issue documents a reviewed exception.
- [ ] `CONTRIBUTING.md` and `SECURITY.md` reference the audit command and dependency PR requirements.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- GitHub Actions
- Dependabot
- npm audit and `package-lock.json`
- TypeScript
EOF
)"

# ---------------------------------------------------------------------------
# 15. TypeDoc API reference
# ---------------------------------------------------------------------------
create_issue \
  "docs(api): generate typed API reference with TypeDoc" \
  "documentation,good first issue" \
  "$(cat <<'EOF'
## Summary

Generate an API reference for the exported client, bindings, errors, networks and types from the package entry point.

The README covers usage, but consumers such as `orinex-console` and `orinex-relay` need a browsable reference for every exported symbol and method.

## Acceptance Criteria

- [ ] Add `typedoc` as a dev dependency and a `typedoc.json` that points at `src/index.ts`.
- [ ] Add an `npm run docs` script that builds the HTML reference without warnings.
- [ ] Document exported classes, interfaces, functions and constants; exclude internal helper types if appropriate.
- [ ] Build the reference in CI and upload it as an artifact, or add a GitHub Pages workflow that deploys it from `main`/tags.
- [ ] Ignore generated output (`docs/api/` or `site/`) in `.gitignore` if it is not committed.
- [ ] README links to the API reference location.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeDoc
- TypeScript (strict)
- GitHub Actions (artifact or GitHub Pages)
- Node.js `>=22.12.0`
EOF
)"

echo "Done. 15 issues for $REPO are ready."
