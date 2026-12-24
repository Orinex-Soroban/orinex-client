# Contract bindings

This folder holds the typed bindings that mirror the `orinex-core` `primary`
escrow contract ABI:

- Function names and argument order match `contracts/primary/src/lib.rs`.
- Struct fields and enum values match `Deal`, `Config` and `DealStatus`.
- Error codes match `#[contracterror] Error` (codes 1-12, append-only).

## Source of truth

`primary.ts` is maintained against the contract reference in
`orinex-core` (`docs/contract-reference.md`) and the deployed testnet
deployment record (`deployments/testnet.json`).

`stellar contract bindings typescript` is deprecated in `stellar-cli` 30.0.1
and prints a deprecation notice instead of generating code. `primary.ts`
therefore encodes the same contract surface by hand and delegates XDR
encoding, simulation and submission to `@stellar/stellar-sdk` (pinned to
`17.5.0`). It does not contain stubbed RPC calls.

## Updating the bindings

When a contract function, struct field or error code changes in `orinex-core`:

1. Update `src/bindings/primary.ts` to match the new ABI.
2. Update the domain types in `src/types.ts`.
3. Update the wrapper methods in `src/client.ts`.
4. Update the deployed contract id in `src/networks.ts` if a new deployment
   was made.
5. Run `npm run typecheck` and `npm test`.
