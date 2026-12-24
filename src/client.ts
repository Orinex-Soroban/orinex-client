/**
 * High-level typed client for the Orinex `primary` escrow contract.
 *
 * Read methods return decoded values, not SDK simulation wrappers. Write
 * methods simulate, sign, submit and wait for the transaction, then unwrap the
 * contract `Result`. Contract failures throw {@link ContractError}.
 */
import type {
  AssembledTransaction,
  MethodOptions,
  Result,
} from "@stellar/stellar-sdk/contract";

import {
  createPrimaryContractClient,
  type PrimaryContractClient,
  type PrimaryContractClientOptions,
  type PrimaryResult,
  type SdkContractError,
} from "./bindings/primary.js";
import { parseContractError } from "./errors.js";
import {
  resolveNetwork,
  type NetworkConfig,
  type NetworkInput,
  DEFAULT_NETWORK,
} from "./networks.js";
import {
  DEAL_STATUS_NAMES,
  type Address,
  type BasisPoints,
  type Config,
  type CreateDealParams,
  type Deal,
  type DealId,
  type DealStatus,
  type InitializeParams,
} from "./types.js";

function isResult(value: unknown): value is Result<unknown, SdkContractError> {
  return (
    typeof value === "object" &&
    value !== null &&
    "isOk" in value &&
    typeof (value as { isOk?: unknown }).isOk === "function"
  );
}

function errorMessageOf(value: unknown): string | undefined {
  if (value instanceof Error) {
    return value.message;
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    if (typeof record.message === "string") {
      return record.message;
    }
    if (typeof record.error === "object" && record.error !== null) {
      return errorMessageOf(record.error);
    }
  }
  return undefined;
}

function toError(error: unknown): Error {
  const contractError = parseContractError(error);
  if (contractError !== undefined) {
    return contractError;
  }
  if (error instanceof Error) {
    return error;
  }
  const message = errorMessageOf(error) ?? String(error);
  return new Error(message, { cause: error });
}

function unwrapResult<T>(result: Result<T, SdkContractError>): T {
  if (result.isOk()) {
    return result.unwrap();
  }
  throw toError(result.unwrapErr());
}

const MAX_U64 = (1n << 64n) - 1n;

function assertDealId(dealId: DealId): DealId {
  if (typeof dealId !== "bigint" || dealId < 0n || dealId > MAX_U64) {
    throw new RangeError("dealId must be a bigint in the u64 range");
  }
  return dealId;
}

/**
 * Normalize the decoded deal: SDK enum values decode to numbers, so convert to
 * `DealStatus` and validate that the status is one the contract defines.
 */
function normalizeDeal(deal: Deal): Deal {
  const status = deal.status as number;
  if (!Object.hasOwn(DEAL_STATUS_NAMES, status)) {
    throw new RangeError(`Unknown deal status: ${String(status)}`);
  }
  return { ...deal, status: status as DealStatus };
}

/** Options for {@link OrinexClient.from}. */
export interface OrinexClientOptions
  extends Omit<
    Partial<PrimaryContractClientOptions>,
    "contractId" | "networkPassphrase" | "rpcUrl"
  > {
  /** Network name or custom config. Defaults to `"testnet"`. */
  network?: NetworkInput;
  /** Override the network's contract id. */
  contractId?: string;
  /** Override the network's RPC URL. */
  rpcUrl?: string;
  /** Override the network's passphrase. */
  networkPassphrase?: string;
  /** Default method options merged into every call. */
  methodOptions?: MethodOptions;
}

/**
 * Strictly typed client for the `primary` escrow contract.
 *
 * Use {@link OrinexClient.from} to fetch the contract spec from the network
 * and create a client, or construct one directly with an existing
 * {@link PrimaryContractClient} (useful for tests and custom SDK setup).
 */
export class OrinexClient {
  /** Low-level typed SDK client. Use it to inspect or pre-sign transactions. */
  readonly contract: PrimaryContractClient;
  /** Network configuration this client points at. */
  readonly network: NetworkConfig;
  private readonly defaults: MethodOptions;

  constructor(
    contract: PrimaryContractClient,
    network: NetworkConfig = resolveNetwork(DEFAULT_NETWORK),
    defaults: MethodOptions = {},
  ) {
    this.contract = contract;
    this.network = network;
    this.defaults = defaults;
  }

  /**
   * Create a client for `options.network` (default testnet).
   *
   * Loads the contract spec from the network, so this is asynchronous. For
   * writes, pass `publicKey` and `signTransaction` (a SEP-43 callback, SDK
   * `Signer`, or `Keypair`) in the options.
   */
  static async from(
    options: OrinexClientOptions = {},
  ): Promise<OrinexClient> {
    const {
      network: networkInput,
      contractId,
      rpcUrl,
      networkPassphrase,
      methodOptions,
      ...clientOptions
    } = options;
    const network = resolveNetwork(networkInput ?? DEFAULT_NETWORK);
    const contract = await createPrimaryContractClient({
      ...clientOptions,
      contractId: contractId ?? network.contractId,
      rpcUrl: rpcUrl ?? network.rpcUrl,
      networkPassphrase: networkPassphrase ?? network.networkPassphrase,
    });
    return new OrinexClient(contract, network, methodOptions);
  }

  private withDefaults(options?: MethodOptions): MethodOptions {
    return { ...this.defaults, ...options };
  }

  private async read<T>(
    call: () => Promise<AssembledTransaction<PrimaryResult<T>>>,
  ): Promise<T> {
    try {
      const tx = await call();
      return unwrapResult(tx.result);
    } catch (error) {
      throw toError(error);
    }
  }

  private async readBare<T>(
    call: () => Promise<AssembledTransaction<T>>,
  ): Promise<T> {
    try {
      const tx = await call();
      const result: unknown = tx.result;
      if (isResult(result)) {
        return unwrapResult(result) as T;
      }
      return result as T;
    } catch (error) {
      throw toError(error);
    }
  }

  private async write<T>(
    call: () => Promise<AssembledTransaction<PrimaryResult<T>>>,
  ): Promise<T> {
    let tx: AssembledTransaction<PrimaryResult<T>>;
    try {
      tx = await call();
    } catch (error) {
      throw toError(error);
    }

    // Check the simulated result first so a rejected call fails before asking
    // a signer for a signature.
    try {
      const simulated = tx.result;
      if (isResult(simulated) && simulated.isErr()) {
        throw toError(simulated.unwrapErr());
      }
    } catch (error) {
      throw toError(error);
    }

    try {
      const sent = await tx.signAndSend();
      const result: unknown = sent.result;
      if (isResult(result)) {
        return unwrapResult(result) as T;
      }
      return result as T;
    } catch (error) {
      throw toError(error);
    }
  }

  // ---------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------

  /** Read the protocol configuration (`get_config`). */
  async getConfig(options?: MethodOptions): Promise<Config> {
    return this.read(() =>
      this.contract.get_config(this.withDefaults(options)),
    );
  }

  /** Read a deal by id (`get_deal`). Throws `DealNotFound` if it does not exist. */
  async getDeal(dealId: DealId, options?: MethodOptions): Promise<Deal> {
    const id = assertDealId(dealId);
    const deal = await this.read(() =>
      this.contract.get_deal({ deal_id: id }, this.withDefaults(options)),
    );
    return normalizeDeal(deal);
  }

  /** Total number of deals created so far (`get_deal_count`). */
  async getDealCount(options?: MethodOptions): Promise<DealId> {
    return this.readBare(() =>
      this.contract.get_deal_count(this.withDefaults(options)),
    );
  }

  // ---------------------------------------------------------------------
  // Writes
  // ---------------------------------------------------------------------

  /** Configure the contract once (`initialize`). Admin must sign. */
  async initialize(
    params: InitializeParams,
    options?: MethodOptions,
  ): Promise<void> {
    await this.write(() =>
      this.contract.initialize(
        {
          admin: params.admin,
          token: params.token,
          fee_bps: params.feeBps,
          fee_recipient: params.feeRecipient,
        },
        this.withDefaults(options),
      ),
    );
  }

  /** Update the protocol fee (`set_fee_bps`). Stored admin must sign. */
  async setFeeBps(
    feeBps: BasisPoints,
    options?: MethodOptions,
  ): Promise<void> {
    await this.write(() =>
      this.contract.set_fee_bps(
        { fee_bps: feeBps },
        this.withDefaults(options),
      ),
    );
  }

  /** Update the fee recipient (`set_fee_recipient`). Stored admin must sign. */
  async setFeeRecipient(
    feeRecipient: Address,
    options?: MethodOptions,
  ): Promise<void> {
    await this.write(() =>
      this.contract.set_fee_recipient(
        { fee_recipient: feeRecipient },
        this.withDefaults(options),
      ),
    );
  }

  /** Create a deal and return its id (`create_deal`). Payer must sign. */
  async createDeal(
    params: CreateDealParams,
    options?: MethodOptions,
  ): Promise<DealId> {
    return this.write(() =>
      this.contract.create_deal(
        {
          payer: params.payer,
          payee: params.payee,
          arbiter: params.arbiter,
          amount: params.amount,
          deadline: params.deadline,
        },
        this.withDefaults(options),
      ),
    );
  }

  /** Deposit the deal amount into escrow (`fund_deal`). Payer must sign. */
  async fundDeal(
    payer: Address,
    dealId: DealId,
    options?: MethodOptions,
  ): Promise<void> {
    const id = assertDealId(dealId);
    await this.write(() =>
      this.contract.fund_deal(
        { payer, deal_id: id },
        this.withDefaults(options),
      ),
    );
  }

  /** Release escrowed funds to the payee (`release`). Payer must sign. */
  async release(
    payer: Address,
    dealId: DealId,
    options?: MethodOptions,
  ): Promise<void> {
    const id = assertDealId(dealId);
    await this.write(() =>
      this.contract.release({ payer, deal_id: id }, this.withDefaults(options)),
    );
  }

  /** Return escrowed funds to the payer (`refund`). Payee must sign. */
  async refund(
    payee: Address,
    dealId: DealId,
    options?: MethodOptions,
  ): Promise<void> {
    const id = assertDealId(dealId);
    await this.write(() =>
      this.contract.refund({ payee, deal_id: id }, this.withDefaults(options)),
    );
  }

  /** Escalate a funded deal to the arbiter (`raise_dispute`). Payer or payee signs. */
  async raiseDispute(
    caller: Address,
    dealId: DealId,
    options?: MethodOptions,
  ): Promise<void> {
    const id = assertDealId(dealId);
    await this.write(() =>
      this.contract.raise_dispute(
        { caller, deal_id: id },
        this.withDefaults(options),
      ),
    );
  }

  /** Settle a disputed deal (`resolve_dispute`). The deal's arbiter signs. */
  async resolveDispute(
    dealId: DealId,
    releaseToPayee: boolean,
    options?: MethodOptions,
  ): Promise<void> {
    const id = assertDealId(dealId);
    await this.write(() =>
      this.contract.resolve_dispute(
        { deal_id: id, release_to_payee: releaseToPayee },
        this.withDefaults(options),
      ),
    );
  }

  /** Reclaim a funded deal after its deadline (`refund_expired`). Payer signs. */
  async refundExpired(
    payer: Address,
    dealId: DealId,
    options?: MethodOptions,
  ): Promise<void> {
    const id = assertDealId(dealId);
    await this.write(() =>
      this.contract.refund_expired(
        { payer, deal_id: id },
        this.withDefaults(options),
      ),
    );
  }
}

/**
 * Create a client for `options.network` (default testnet).
 *
 * Alias for {@link OrinexClient.from}. Loads the contract spec from the
 * network, so it must be awaited.
 */
export async function createClient(
  options: OrinexClientOptions = {},
): Promise<OrinexClient> {
  return OrinexClient.from(options);
}

export { parseContractError };
