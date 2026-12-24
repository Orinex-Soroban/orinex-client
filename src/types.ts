/**
 * Domain types for the Orinex `primary` escrow contract.
 *
 * Field names, argument order and enum values mirror
 * `contracts/primary/src/storage.rs` and `lib.rs` in `orinex-core` so that
 * values decoded by `@stellar/stellar-sdk` can be used without a translation
 * layer.
 */

/** A Stellar account (`G…`) or contract (`C…`) address. */
export type Address = string;

/** A deal id assigned by the contract. Deal ids start at `1`. */
export type DealId = bigint;

/** An amount in the escrowed token's smallest unit (contract `i128`). */
export type Amount = bigint;

/** A Unix timestamp in seconds (contract `u64`). */
export type UnixTimestamp = bigint;

/** Basis points, where `10_000` = 100%. The contract caps fees at 1_000. */
export type BasisPoints = number;

/** Hard cap on the protocol fee: 10% (`1_000` basis points). */
export const MAX_FEE_BPS = 1_000 as const;

/** Basis point denominator: `10_000` basis points == 100%. */
export const BPS_DENOMINATOR = 10_000 as const;

/**
 * Lifecycle of an escrow deal. Values match the contract enum discriminant.
 */
export const DealStatus = {
  /** Terms agreed, funds not yet deposited. */
  Created: 0,
  /** Funds are held by the contract. */
  Funded: 1,
  /** Funds were paid out to the payee (minus fee). */
  Released: 2,
  /** Funds were returned to the payer. */
  Refunded: 3,
  /** Funds are held and settlement is delegated to the arbiter. */
  Disputed: 4,
} as const;

/** Union of the numeric `DealStatus` values. */
export type DealStatus = (typeof DealStatus)[keyof typeof DealStatus];

/** Union of the `DealStatus` names. */
export type DealStatusName = keyof typeof DealStatus;

/** Human-readable names for every `DealStatus` value. */
export const DEAL_STATUS_NAMES: Readonly<Record<DealStatus, DealStatusName>> =
  Object.freeze({
    [DealStatus.Created]: "Created",
    [DealStatus.Funded]: "Funded",
    [DealStatus.Released]: "Released",
    [DealStatus.Refunded]: "Refunded",
    [DealStatus.Disputed]: "Disputed",
  });

/** Return the name of a deal status. */
export function dealStatusName(status: DealStatus): DealStatusName {
  return DEAL_STATUS_NAMES[status];
}

/** `Released` and `Refunded` are terminal: no transition can leave them. */
export function isTerminalStatus(status: DealStatus): boolean {
  return status === DealStatus.Released || status === DealStatus.Refunded;
}

/**
 * Immutable protocol configuration (`Config` in the contract).
 */
export interface Config {
  admin: Address;
  token: Address;
  fee_recipient: Address;
  fee_bps: BasisPoints;
}

/**
 * A single escrow deal (`Deal` in the contract).
 */
export interface Deal {
  id: DealId;
  payer: Address;
  payee: Address;
  arbiter: Address;
  /** Amount held in escrow, in the token's smallest unit. */
  amount: Amount;
  /** Unix timestamp after which the deal can no longer be funded. */
  deadline: UnixTimestamp;
  status: DealStatus;
  /** Unix timestamp at which the deal was created. */
  created_at: UnixTimestamp;
}

/** Parameters for `OrinexClient.initialize`. */
export interface InitializeParams {
  admin: Address;
  token: Address;
  feeBps: BasisPoints;
  feeRecipient: Address;
}

/** Parameters for `OrinexClient.createDeal`. */
export interface CreateDealParams {
  payer: Address;
  payee: Address;
  arbiter: Address;
  amount: Amount;
  deadline: UnixTimestamp;
}

/**
 * Protocol fee for `amount` at `feeBps` basis points, rounded down like the
 * contract: `amount * feeBps / 10_000`.
 *
 * @throws RangeError if `amount` is negative or `feeBps` is not an integer in
 *   `0..=MAX_FEE_BPS`.
 */
export function calculateFee(amount: Amount, feeBps: BasisPoints): Amount {
  if (amount < 0n) {
    throw new RangeError("amount must not be negative");
  }
  if (
    !Number.isInteger(feeBps) ||
    feeBps < 0 ||
    feeBps > MAX_FEE_BPS
  ) {
    throw new RangeError(
      `feeBps must be an integer between 0 and ${MAX_FEE_BPS}`,
    );
  }
  return (amount * BigInt(feeBps)) / BigInt(BPS_DENOMINATOR);
}

/** Amount the payee receives on release: `amount - fee`. */
export function calculateNet(amount: Amount, feeBps: BasisPoints): Amount {
  return amount - calculateFee(amount, feeBps);
}
