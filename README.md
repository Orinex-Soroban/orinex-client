# @orinex-soroban/client

Strictly typed TypeScript client for the Orinex `primary` Soroban escrow
contract.

- Typed bindings that mirror the deployed contract ABI (functions, arguments,
  `Deal`, `Config`, `DealStatus`, error codes 1-12).
- High-level `OrinexClient` with decoded reads and one-call writes.
- Typed `ContractError` decoding for contract failures.
- Testnet deployment configuration for the live Orinex contract.

XDR encoding, simulation, signing and submission are done by
`@stellar/stellar-sdk`. The client loads the contract spec from RPC, so it uses
the same ABI as the deployed contract.

## Install

```bash
npm install @orinex-soroban/client
```

Requires Node.js 22.12 or newer. The package is ESM.

## Quick start

### Read calls

```ts
import { OrinexClient } from "@orinex-soroban/client";

const client = await OrinexClient.from({ network: "testnet" });

const config = await client.getConfig();
console.log(config.admin, config.token, config.fee_bps);

const dealCount = await client.getDealCount(); // bigint
const deal = await client.getDeal(1n);
console.log(deal.status, deal.amount, deal.deadline);
```

### Write calls with a keypair (Node scripts)

```ts
import { Keypair } from "@stellar/stellar-sdk";
import { OrinexClient } from "@orinex-soroban/client";

const payer = Keypair.fromSecret(process.env.PAYER_SECRET!);
const client = await OrinexClient.from({
  network: "testnet",
  publicKey: payer.publicKey(),
  signTransaction: payer, // SDK accepts a Keypair, Signer or SEP-43 callback
});

const dealId = await client.createDeal({
  payer: payer.publicKey(),
  payee: "G…",
  arbiter: "G…",
  amount: 10_000_000n, // 1 XLM in stroops
  deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
});

await client.fundDeal(payer.publicKey(), dealId);
```

### Write calls with a wallet (browser)

Pass the wallet address and its SEP-43 `signTransaction` callback:

```ts
const client = await OrinexClient.from({
  network: "testnet",
  publicKey: walletAddress,
  signTransaction: (xdr, opts) => wallet.signTransaction(xdr, opts),
});
```

`OrinexClient.from` fetches the contract spec from the network, so it is
asynchronous. Write methods simulate the call, check the simulated result,
sign, submit, wait for the transaction, and return the decoded result. If the
contract returns an error, the method throws a `ContractError`.

## Client API

`OrinexClient` returns the decoded contract value for each call.

| Method | Contract function | Who signs | Returns |
| --- | --- | --- | --- |
| `getConfig()` | `get_config` | none | `Config` |
| `getDeal(dealId)` | `get_deal` | none | `Deal` |
| `getDealCount()` | `get_deal_count` | none | `bigint` |
| `initialize({ admin, token, feeBps, feeRecipient })` | `initialize` | admin | `void` |
| `setFeeBps(feeBps)` | `set_fee_bps` | admin | `void` |
| `setFeeRecipient(feeRecipient)` | `set_fee_recipient` | admin | `void` |
| `createDeal({ payer, payee, arbiter, amount, deadline })` | `create_deal` | payer | `bigint` deal id |
| `fundDeal(payer, dealId)` | `fund_deal` | payer | `void` |
| `release(payer, dealId)` | `release` | payer | `void` |
| `refund(payee, dealId)` | `refund` | payee | `void` |
| `raiseDispute(caller, dealId)` | `raise_dispute` | payer or payee | `void` |
| `resolveDispute(dealId, releaseToPayee)` | `resolve_dispute` | arbiter | `void` |
| `refundExpired(payer, dealId)` | `refund_expired` | payer | `void` |

Every method accepts an optional final `MethodOptions` argument (fee, timeout,
`simulate`, `restore`). Defaults can be set with `OrinexClient.from({ methodOptions })`.

The low-level typed SDK client is available as `client.contract` for advanced
workflows, such as inspecting or pre-signing an `AssembledTransaction`.

All write methods except `initialize` require the caller address as the first
argument (or in the parameter object). The address must match the role the
contract requires, and its signer must be provided to the client.

## Types

```ts
type Address = string;        // G… account or C… contract
type DealId = bigint;         // u64
type Amount = bigint;         // i128, smallest token unit
type UnixTimestamp = bigint;  // u64, Unix seconds
type BasisPoints = number;    // u32, 10_000 = 100%

const DealStatus = {
  Created: 0,
  Funded: 1,
  Released: 2,
  Refunded: 3,
  Disputed: 4,
} as const;

interface Config {
  admin: Address;
  token: Address;
  fee_recipient: Address;
  fee_bps: BasisPoints;
}

interface Deal {
  id: DealId;
  payer: Address;
  payee: Address;
  arbiter: Address;
  amount: Amount;
  deadline: UnixTimestamp;
  status: DealStatus;
  created_at: UnixTimestamp;
}
```

Field names match the contract structs (`snake_case`). Amounts, ids and
timestamps are `bigint`; use a JSON replacer if you serialize them:

```ts
JSON.stringify(deal, (_, value) =>
  typeof value === "bigint" ? value.toString() : value,
);
```

Helpers exported from the package root:

- `DealStatus`, `DEAL_STATUS_NAMES`, `dealStatusName(status)`, `isTerminalStatus(status)`
- `MAX_FEE_BPS` (`1_000`), `BPS_DENOMINATOR` (`10_000`)
- `calculateFee(amount, feeBps)` and `calculateNet(amount, feeBps)`, using the
  contract's floor rounding and fee cap
- `createPrimaryContractClient(options)`, `PRIMARY_ABI`, `PRIMARY_ERROR_CODES`
- `ContractError`, `parseContractError(error)`, `extractContractErrorCode(input)`,
  `isContractError(error, code?)`

## Errors

Contract failures throw a `ContractError` with `code` and `variant` (the Rust
variant name):

| Code | Variant | Meaning |
| --- | --- | --- |
| 1 | `AlreadyInitialized` | `initialize` called twice |
| 2 | `NotInitialized` | contract has no admin/config |
| 3 | `InvalidFeeBps` | fee above `MAX_FEE_BPS` (1000) |
| 4 | `InvalidAmount` | amount `<= 0` |
| 5 | `InvalidDeadline` | deadline not in the future at creation |
| 6 | `InvalidParty` | payer, payee and arbiter not all distinct |
| 7 | `DealNotFound` | no deal with that id |
| 8 | `InvalidStatus` | transition not allowed from current status |
| 9 | `ArithmeticOverflow` | checked `i128` arithmetic overflowed |
| 10 | `DealExpired` | deadline passed; cannot fund |
| 11 | `DealNotExpired` | deadline not reached; cannot reclaim |
| 12 | `Unauthorized` | caller is not the required party |

Codes are append-only. An unknown future code still becomes a `ContractError`
with `variant: "Unknown"`.

```ts
import { ContractError, ContractErrorCode } from "@orinex-soroban/client";

try {
  await client.release(payer, dealId);
} catch (error) {
  if (ContractError.is(error, ContractErrorCode.InvalidStatus)) {
    // The deal already moved; re-read it before retrying.
  }
}
```

## Networks

```ts
const TESTNET = {
  name: "testnet",
  networkPassphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  contractId: "CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV",
  tokenId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  tokenDecimals: 7,
  explorerUrl: "https://stellar.expert/explorer/testnet/contract/CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV",
};
```

`DEFAULT_NETWORK` is `"testnet"`. Use `TESTNET`, `NETWORKS`, `resolveNetwork`,
and `isNetworkName` to inspect known deployments.

For a custom deployment, pass a full network config or override individual
fields:

```ts
const client = await OrinexClient.from({
  network: {
    ...TESTNET,
    name: "local",
    rpcUrl: "http://localhost:8000",
    contractId: "C…",
    tokenId: "C…",
  },
});

// Or override only some fields:
const other = await OrinexClient.from({
  network: "testnet",
  contractId: "C…",
  rpcUrl: "https://rpc.example.com",
});
```

## Contract bindings

`src/bindings/primary.ts` holds the hand-maintained typed bindings for the
contract ABI. See [`src/bindings/README.md`](src/bindings/README.md) for the
source of truth and the update checklist.

## Development

```bash
npm ci
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # emit dist/
```

CI runs typecheck, tests and build on pushes and pull requests to `main`.

## Notes

- The contract does not know token decimals. Amounts are always in the token's
  smallest unit; the testnet token uses 7 decimals.
- Fees are read from config at settlement time and rounded down, so a deal can
  settle under a rate changed after creation.
- A funded deal can end from `Funded` via `release`, `refund` or
  `refund_expired`, and from `Disputed` via `resolve_dispute`.
