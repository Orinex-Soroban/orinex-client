# orinex-client

Typed TypeScript client, generated Soroban contract bindings, and network
configurations for Orinex.

![CI](https://github.com/orinex-soroban/orinex-client/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)

## Overview

`orinex-client` wraps the contract interfaces exported by `orinex-core` into a
strongly typed package consumed by `orinex-relay` and `orinex-console`.

## Installation

```bash
npm install @orinex-soroban/client @stellar/stellar-sdk
```

## Quick Start

```bash
npm install
npm run build
npm test
```

```ts
import { createClient, NETWORKS } from "@orinex-soroban/client";

const client = await createClient({
  network: NETWORKS.testnet,
});

const config = await client.getConfig();
const deal = await client.getDeal(1n);
```

`createClient` loads the contract spec from RPC, so it is asynchronous. Pass
`publicKey` and `signTransaction` (a SEP-43 callback, SDK `Signer`, or
`Keypair`) in the options for write calls.

```ts
import { Keypair } from "@stellar/stellar-sdk";
import { createClient, NETWORKS } from "@orinex-soroban/client";

const payer = Keypair.fromSecret(process.env.PAYER_SECRET!);
const client = await createClient({
  network: NETWORKS.testnet,
  publicKey: payer.publicKey(),
  signTransaction: payer,
});

const dealId = await client.createDeal({
  payer: payer.publicKey(),
  payee: "G…",
  arbiter: "G…",
  amount: 10_000_000n,
  deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
});

await client.fundDeal(payer.publicKey(), dealId);
```

Read methods return decoded values (`Config`, `Deal`, `bigint`). Write methods
simulate, sign, submit and wait for the transaction. Contract failures throw a
`ContractError` with `code` (1-12) and `variant` (the Rust error name).

## Repository Structure

- `src/networks.ts` — RPC URLs, passphrases, and deployed contract IDs
- `src/bindings/` — Typed contract bindings from `orinex-core`
- `src/client.ts` — Typed read/write contract wrapper helpers
- `src/errors.ts` — Contract error codes, `ContractError` and error parsers
- `src/types.ts` — Exported request, response, and error types
- `tests/` — Unit tests for config resolution and client helpers

## Syncing Bindings from `orinex-core`

When `orinex-core` tags a new release, update the bindings in
`src/bindings/primary.ts` to match the new ABI, update contract IDs from
`deployments/*.json`, run `npm run build && npm test`, and open a PR.

`stellar contract bindings typescript` is deprecated in `stellar-cli` 30.0.1
and prints a deprecation notice instead of generating code. The bindings are
therefore maintained by hand against the contract reference and delegate XDR
encoding, simulation and submission to `@stellar/stellar-sdk`. See
`src/bindings/README.md` for the checklist.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for development workflow and commit
conventions.

## Maintainers

| Name | Handle | Contact |
| :--- | :--- | :--- |
| Maintainer | `@handle` | Telegram / Email |

## License

MIT
