<!-- Banner / logo slot: replace this block with the Orinex banner image when available. -->
<!-- Example: <p align="center"><img src="docs/assets/banner.png" alt="Orinex banner" width="100%" /></p> -->
<p align="center">
  <strong>orinex-client</strong><br />
  <sub>Typed Soroban contract bindings, RPC client and network manifests for Orinex</sub>
</p>

# orinex-client

[![CI](https://github.com/Orinex-Soroban/orinex-client/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Orinex-Soroban/orinex-client/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.12.0-brightgreen.svg)](package.json)
[![TypeScript strict](https://img.shields.io/badge/typescript-strict-3178c6.svg)](tsconfig.json)
[![Version](https://img.shields.io/badge/version-0.1.0-blue.svg)](package.json)

Strictly typed TypeScript client for the Orinex `primary` Soroban escrow
contract. It ships typed contract bindings, Soroban RPC simulation and
invocation through `@stellar/stellar-sdk`, contract ID manifests for each
network, and decoded contract errors.

## Soroban client overview

- **Contract bindings only.** `src/bindings/primary.ts` mirrors the
  `orinex-core` contract ABI: function names, argument names, structs, enum
  values and error codes. There is no Horizon, REST or non-Soroban client.
- **SDK-backed RPC.** `@stellar/stellar-sdk` (pinned to `17.5.0`) loads the
  contract spec from Soroban RPC, encodes arguments, simulates reads and
  writes, signs, submits and waits for transactions. `stellar contract
  bindings typescript` is deprecated in `stellar-cli` 30.0.1, so the bindings
  encode the typed surface by hand and delegate XDR and RPC work to the SDK.
- **Contract ID manifests.** `src/networks.ts` holds the RPC URL, network
  passphrase, `primary` contract ID, escrowed SEP-41 token ID, token decimals
  and explorer link for each deployment. Values come from
  `deployments/*.json` in `orinex-core`.
- **Typed results and errors.** Reads return decoded values (`Config`, `Deal`,
  `bigint`). Writes throw `ContractError` with a `code` (`1`-`12`) and a
  `variant` name from the Rust contract error enum.
- **Strict TypeScript.** No `any` in public exports. The package builds with
  `strict`, `noUncheckedIndexedAccess` and `verbatimModuleSyntax`.

## Installation

```bash
npm install @orinex-soroban/client @stellar/stellar-sdk
```

Until the first npm release, consume a pinned GitHub archive or tag. This is
how `orinex-relay` and `orinex-console` currently depend on the package:

```json
{
  "dependencies": {
    "@orinex-soroban/client": "https://github.com/Orinex-Soroban/orinex-client/archive/refs/tags/v0.1.0.tar.gz",
    "@stellar/stellar-sdk": "17.5.0"
  }
}
```

Requires Node.js `22.12.0` or newer.

## Usage

### Read contract state

```ts
import { createClient, NETWORKS } from "@orinex-soroban/client";

const client = await createClient({
  network: NETWORKS.testnet,
});

const config = await client.getConfig();
const deal = await client.getDeal(1n);
const count = await client.getDealCount();
```

`createClient` loads the contract spec from Soroban RPC, so it is
asynchronous. `network` accepts a known network name or a full `NetworkConfig`
for a custom deployment. An unknown network name throws `RangeError`.

### Write to the contract

Pass `publicKey` and `signTransaction` (a SEP-43 callback, SDK `Signer`, or
`Keypair`) for write calls:

```ts
import { Keypair } from "@stellar/stellar-sdk";
import {
  createClient,
  NETWORKS,
  isContractError,
  ContractErrorCode,
} from "@orinex-soroban/client";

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

try {
  await client.release(payer.publicKey(), dealId);
} catch (error) {
  if (isContractError(error, ContractErrorCode.InvalidStatus)) {
    console.error("Deal is not in the Funded status");
  }
}
```

Write methods simulate first, sign, submit and wait for the transaction, then
unwrap the contract `Result`. A failed simulation fails before the signer is
called.

### Network configuration

Known deployments are exported as `NETWORKS`:

| Network | Passphrase | RPC URL | `primary` contract ID | Token ID |
| :--- | :--- | :--- | :--- | :--- |
| `testnet` | `Networks.TESTNET` | `https://soroban-testnet.stellar.org` | `CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV` | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

Use `resolveNetwork("testnet")` or pass a custom `NetworkConfig` to target
another deployment. Override `contractId`, `rpcUrl` or `networkPassphrase` in
`createClient` options when needed.

## Repository structure

- `src/networks.ts` — RPC URLs, passphrases and deployed contract IDs
- `src/bindings/primary.ts` — typed contract bindings, ABI snapshot and
  contract client factory
- `src/client.ts` — typed read/write wrapper with simulation, signing and
  error unwrapping
- `src/errors.ts` — contract error codes, `ContractError` and XDR error
  parsers
- `src/types.ts` — exported request, response and fee types
- `tests/` — unit tests for ABI drift, error parsing, fee math, networks and
  client helpers

## Repository relationships

`orinex-core` is the source of truth for the contract. This package is the
shared TypeScript boundary consumed by the off-chain services.

| Repository | Role | Relationship to `orinex-client` |
| :--- | :--- | :--- |
| [`orinex-core`](https://github.com/Orinex-Soroban/orinex-core) | Rust Soroban smart contracts, tests, Wasm build scripts and deployment manifests | **Cross-repo dependency.** This package mirrors the contract spec and Wasm version from a paired `orinex-core` release. Contract function signatures, error codes (`1`-`12`), struct layouts and deployed contract IDs must match that release. A contract change without a bindings update breaks compatibility. |
| [`orinex-client`](https://github.com/Orinex-Soroban/orinex-client) | This package: typed bindings, Soroban RPC client and network manifests | Source of typed contract access for the other repositories. |
| [`orinex-relay`](https://github.com/Orinex-Soroban/orinex-relay) | Off-chain Soroban RPC event poller, state indexer and background worker | Depends on this package (currently a pinned GitHub archive) for contract IDs, typed reads and contract error decoding. Keep it on the same paired contract release when the ABI or deployment changes. |
| [`orinex-console`](https://github.com/Orinex-Soroban/orinex-console) | Web interface for wallet connection, Soroban transaction signing and contract state inspection | Depends on this package (currently a pinned GitHub archive) for contract calls. It passes a wallet `signTransaction` callback (SEP-43 / Freighter) to `createClient` for write methods. |

### Version compatibility

| Component | Current pairing |
| :--- | :--- |
| `orinex-client` | `0.1.0` |
| `orinex-core` contract/Wasm release | Paired tag recorded in the latest release notes (see `scripts/release-v0.1.0.sh`) |
| Soroban RPC contract ID (testnet) | `CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV` |
| Escrowed SEP-41 token (testnet) | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| `@stellar/stellar-sdk` | `17.5.0` |

## Syncing bindings from `orinex-core`

When `orinex-core` tags a contract release:

1. Read the contract reference and `deployments/<network>.json` from that tag.
2. Compare the contract spec and Wasm version with the current bindings.
3. Update `src/bindings/primary.ts` for function names, argument order,
   structs, enum values, `PRIMARY_ABI` and `PRIMARY_ERROR_CODES`.
4. Update `src/types.ts`, `src/errors.ts` and `src/client.ts` to match.
5. Update contract IDs, token IDs and RPC URLs in `src/networks.ts` from the
   deployment manifest.
6. Update tests, especially ABI drift and network manifest tests.
7. Run:

   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

8. Open a pull request that names the paired `orinex-core` tag and the
   contract IDs.
9. Cut a release with `scripts/release-v0.1.0.sh` (or the next version script)
   so the release body records the paired `orinex-core` release and IDs.

See [`src/bindings/README.md`](src/bindings/README.md) for the bindings
checklist.

## Examples

Runnable Soroban RPC testnet examples live in [`examples/`](examples/):

- [`examples/read-testnet.ts`](examples/read-testnet.ts) — reads contract config, deal count, and an optional deal (`ORINEX_DEAL_ID`, default `0`) from `NETWORKS.testnet`.
  ```bash
  npm run build && npm run example:read
  ```
- [`examples/write-testnet.ts`](examples/write-testnet.ts) — creates and funds a deal on `NETWORKS.testnet`. Requires explicit opt-in (`ORINEX_ALLOW_TESTNET_WRITE=1`) and `ORINEX_SECRET_KEY` (plus optional `ORINEX_PAYEE`, `ORINEX_ARBITER`, `ORINEX_AMOUNT`, `ORINEX_TTL_SECONDS`).
  ```bash
  ORINEX_ALLOW_TESTNET_WRITE=1 ORINEX_SECRET_KEY=S... npm run example:write
  ```

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the strict TypeScript rules,
test checks, bindings sync steps and Conventional Commit rules. CI runs the
job **`Typecheck, test, build`** on pushes and pull requests to `main`.

Report security issues privately as described in [`SECURITY.md`](SECURITY.md).

## Maintainers

| Name | Handle | Role | Contact |
| :--- | :--- | :--- | :--- |
| Orinex maintainers | [@Deyanju23](https://github.com/Deyanju23) | Maintainer | GitHub issues or private security advisory |

## Contributors

<a href="https://github.com/Orinex-Soroban/orinex-client/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Orinex-Soroban/orinex-client" alt="Contributors" />
</a>

## License

[MIT](LICENSE) © 2026 Orinex contributors
