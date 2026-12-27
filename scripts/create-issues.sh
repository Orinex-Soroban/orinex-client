#!/usr/bin/env bash
# Create the initial Drips Wave issues for orinex-client.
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

ensure_label "enhancement" "a2eeef" "New feature or improvement"
ensure_label "bindings" "5319e7" "Soroban contract bindings sync"
ensure_label "networks" "0e8a16" "Network manifests and contract IDs"
ensure_label "tests" "fbca04" "Unit tests"
ensure_label "wave" "1d76db" "Drips Wave task"

# ---------------------------------------------------------------------------
# 1. Bindings sync with orinex-core
# ---------------------------------------------------------------------------
create_issue \
  "feat(bindings): sync primary contract bindings with orinex-core" \
  "enhancement,bindings,wave" \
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
  "enhancement,networks,wave" \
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
# 3. Unit tests
# ---------------------------------------------------------------------------
create_issue \
  "test(client): add unit tests for client, errors and fee helpers" \
  "tests,wave" \
  "$(cat <<'EOF'
## Summary

Expand deterministic unit test coverage for the typed Soroban client and its helpers.

Cover read and write behavior with mocked contract clients, simulation failures that happen before signing, `Result` unwrapping, `ContractError` decoding (host error strings, base64 `ScVal` payloads and Rust error messages), fee calculations and network resolution. Do not call live Soroban RPC endpoints in unit tests.

## Acceptance Criteria

- [ ] `tests/client.test.ts` covers read methods (`getConfig`, `getDeal`, `getDealCount`) and write methods (`createDeal`, `fundDeal`, `release`, `refund`, `raiseDispute`, `resolveDispute`, `refundExpired`) with mocked `AssembledTransaction` results.
- [ ] Tests prove that a failed write simulation throws before `signAndSend` is called.
- [ ] Tests prove that contract `Result` errors are converted to `ContractError` with the correct `code` and `variant`.
- [ ] Tests cover invalid `dealId` values outside the `u64` range and unknown `DealStatus` values.
- [ ] `tests/errors.test.ts` covers every error code `1`-`12` and unknown codes, plus `ContractError.is` and `isContractError`.
- [ ] Tests cover `calculateFee` and `calculateNet`, including rounding and `RangeError` bounds.
- [ ] Tests cover `resolveNetwork` for known names, unknown names and custom configs.
- [ ] No unit test depends on a live network or real account keys.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.

## Tech Stack

- TypeScript (strict)
- `@stellar/stellar-sdk` Soroban contract client types and XDR `ScVal`
- Vitest
EOF
)"

echo "Done. Issues for $REPO are ready."
