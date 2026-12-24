import {
  Err,
  Ok,
  type AssembledTransaction,
  type MethodOptions,
} from "@stellar/stellar-sdk/contract";
import { describe, expect, it, vi } from "vitest";

import {
  ContractError,
  DealStatus,
  OrinexClient,
  TESTNET,
  createClient,
  type Config,
  type Deal,
  type PrimaryContractClient,
  type PrimaryResult,
} from "../src/index.js";

const CONFIG: Config = {
  admin: "GADMIN",
  token: "CTOKEN",
  fee_recipient: "GFEE",
  fee_bps: 250,
};

const DEAL: Deal = {
  id: 1n,
  payer: "GPAYER",
  payee: "GPAYEE",
  arbiter: "GARBITER",
  amount: 10_000_000n,
  deadline: 1_795_861_931n,
  status: DealStatus.Funded,
  created_at: 1_795_775_534n,
};

function resultTx<T>(
  result: PrimaryResult<T>,
  sentResult: PrimaryResult<T> = result,
): {
  assembled: AssembledTransaction<PrimaryResult<T>>;
  signAndSend: ReturnType<typeof vi.fn>;
} {
  const signAndSend = vi.fn(async () => ({ result: sentResult }));
  const assembled = {
    result,
    signAndSend,
  } as unknown as AssembledTransaction<PrimaryResult<T>>;
  return { assembled, signAndSend };
}

function bareTx<T>(value: T): AssembledTransaction<T> {
  return {
    result: value,
    signAndSend: vi.fn(),
  } as unknown as AssembledTransaction<T>;
}

function makeClient(
  contract: Record<string, unknown>,
  defaults: MethodOptions = {},
  network = TESTNET,
): OrinexClient {
  return new OrinexClient(
    contract as unknown as PrimaryContractClient,
    network,
    defaults,
  );
}

describe("createClient", () => {
  it("rejects an unknown network name before any RPC call", async () => {
    await expect(
      createClient({ network: "futurenet" as "testnet" }),
    ).rejects.toThrow(RangeError);
  });
});

describe("OrinexClient reads", () => {
  it("gets the config and merges method options", async () => {
    const getConfig = vi.fn(async (_options?: MethodOptions) =>
      resultTx(new Ok(CONFIG)).assembled,
    );
    const client = makeClient({ get_config: getConfig }, { timeoutInSeconds: 30 });

    const config = await client.getConfig({ fee: "200" });

    expect(config).toEqual(CONFIG);
    expect(getConfig).toHaveBeenCalledWith({ timeoutInSeconds: 30, fee: "200" });
  });

  it("reads a deal and returns its status", async () => {
    const getDeal = vi.fn(
      async (_args: { deal_id: bigint }, _options?: MethodOptions) =>
        resultTx(new Ok(DEAL)).assembled,
    );
    const client = makeClient({ get_deal: getDeal });

    const deal = await client.getDeal(1n);

    expect(deal).toEqual(DEAL);
    expect(deal.status).toBe(DealStatus.Funded);
    expect(getDeal).toHaveBeenCalledWith({ deal_id: 1n }, {});
  });

  it("rejects a deal status the contract does not define", async () => {
    const getDeal = vi.fn(async () =>
      resultTx(new Ok({ ...DEAL, status: 99 as DealStatus })).assembled,
    );
    const client = makeClient({ get_deal: getDeal });

    await expect(client.getDeal(1n)).rejects.toThrow(RangeError);
  });

  it("turns a DealNotFound result into a ContractError", async () => {
    const getDeal = vi.fn(async () =>
      resultTx(new Err({ message: "No deal exists for the given id." }))
        .assembled,
    );
    const client = makeClient({ get_deal: getDeal });

    const error = await client.getDeal(404n).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ContractError);
    expect(error).toMatchObject({ code: 7, variant: "DealNotFound" });
  });

  it("returns the bare deal count", async () => {
    const getDealCount = vi.fn(async (_options?: MethodOptions) =>
      bareTx(3n),
    );
    const client = makeClient({ get_deal_count: getDealCount });

    await expect(client.getDealCount()).resolves.toBe(3n);
    expect(getDealCount).toHaveBeenCalledWith({});
  });

  it("rejects an invalid deal id before calling the contract", async () => {
    const getDeal = vi.fn();
    const client = makeClient({ get_deal: getDeal });

    await expect(client.getDeal(-1n)).rejects.toThrow(RangeError);
    expect(getDeal).not.toHaveBeenCalled();
  });

  it("rethrows unrelated SDK errors unchanged", async () => {
    const failure = new Error("rpc unavailable");
    const getConfig = vi.fn(async () => {
      throw failure;
    });
    const client = makeClient({ get_config: getConfig });

    const error = await client.getConfig().catch((caught: unknown) => caught);
    expect(error).toBe(failure);
  });

  it("decodes a host error thrown during simulation", async () => {
    const getConfig = vi.fn(async () => {
      throw new Error("Transaction simulation failed: Error(Contract, #2)");
    });
    const client = makeClient({ get_config: getConfig });

    const error = await client.getConfig().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ContractError);
    expect(error).toMatchObject({ code: 2, variant: "NotInitialized" });
  });
});

describe("OrinexClient writes", () => {
  it("creates a deal with snake_case contract arguments", async () => {
    const tx = resultTx(new Ok(7n));
    const createDeal = vi.fn(
      async (_args: unknown, _options?: MethodOptions) => tx.assembled,
    );
    const client = makeClient({ create_deal: createDeal }, { timeoutInSeconds: 15 });

    const params = {
      payer: "GPAYER",
      payee: "GPAYEE",
      arbiter: "GARBITER",
      amount: 10_000_000n,
      deadline: 1_795_861_931n,
    };
    const dealId = await client.createDeal(params);

    expect(dealId).toBe(7n);
    expect(createDeal).toHaveBeenCalledWith(
      {
        payer: "GPAYER",
        payee: "GPAYEE",
        arbiter: "GARBITER",
        amount: 10_000_000n,
        deadline: 1_795_861_931n,
      },
      { timeoutInSeconds: 15 },
    );
    expect(tx.signAndSend).toHaveBeenCalledTimes(1);
  });

  it("stops before signing when simulation returns a contract error", async () => {
    const tx = resultTx(
      new Err({
        message: "Counterparties and arbiter must be distinct addresses.",
      }),
    );
    const createDeal = vi.fn(async () => tx.assembled);
    const client = makeClient({ create_deal: createDeal });

    const error = await client
      .createDeal({
        payer: "GPAYER",
        payee: "GPAYER",
        arbiter: "GARBITER",
        amount: 1n,
        deadline: 2n,
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ContractError);
    expect(error).toMatchObject({ code: 6, variant: "InvalidParty" });
    expect(tx.signAndSend).not.toHaveBeenCalled();
  });

  it("decodes an error from the final sent result", async () => {
    const tx = resultTx(
      new Ok(1n),
      new Err({ message: "A checked arithmetic operation overflowed." }),
    );
    const client = makeClient({
      create_deal: vi.fn(async () => tx.assembled),
    });

    const error = await client
      .createDeal({
        payer: "GPAYER",
        payee: "GPAYEE",
        arbiter: "GARBITER",
        amount: 1n,
        deadline: 2n,
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ContractError);
    expect(error).toMatchObject({ code: 9, variant: "ArithmeticOverflow" });
    expect(tx.signAndSend).toHaveBeenCalledTimes(1);
  });

  it("maps initialize parameters to the contract names", async () => {
    const tx = resultTx(new Ok(null));
    const initialize = vi.fn(
      async (_args: unknown, _options?: MethodOptions) => tx.assembled,
    );
    const client = makeClient({ initialize });

    await client.initialize({
      admin: "GADMIN",
      token: "CTOKEN",
      feeBps: 250,
      feeRecipient: "GFEE",
    });

    expect(initialize).toHaveBeenCalledWith(
      {
        admin: "GADMIN",
        token: "CTOKEN",
        fee_bps: 250,
        fee_recipient: "GFEE",
      },
      {},
    );
    expect(tx.signAndSend).toHaveBeenCalledTimes(1);
  });

  it("maps every remaining write method to its contract arguments", async () => {
    const tx = () => resultTx(new Ok(null));
    const fns = {
      set_fee_bps: vi.fn(async () => tx().assembled),
      set_fee_recipient: vi.fn(async () => tx().assembled),
      fund_deal: vi.fn(async () => tx().assembled),
      release: vi.fn(async () => tx().assembled),
      refund: vi.fn(async () => tx().assembled),
      raise_dispute: vi.fn(async () => tx().assembled),
      resolve_dispute: vi.fn(async () => tx().assembled),
      refund_expired: vi.fn(async () => tx().assembled),
    };
    const client = makeClient(fns);

    await client.setFeeBps(500);
    await client.setFeeRecipient("GNEWFEE");
    await client.fundDeal("GPAYER", 1n);
    await client.release("GPAYER", 1n);
    await client.refund("GPAYEE", 1n);
    await client.raiseDispute("GPAYEE", 1n);
    await client.resolveDispute(1n, true);
    await client.refundExpired("GPAYER", 1n);

    expect(fns.set_fee_bps).toHaveBeenCalledWith({ fee_bps: 500 }, {});
    expect(fns.set_fee_recipient).toHaveBeenCalledWith(
      { fee_recipient: "GNEWFEE" },
      {},
    );
    expect(fns.fund_deal).toHaveBeenCalledWith(
      { payer: "GPAYER", deal_id: 1n },
      {},
    );
    expect(fns.release).toHaveBeenCalledWith(
      { payer: "GPAYER", deal_id: 1n },
      {},
    );
    expect(fns.refund).toHaveBeenCalledWith(
      { payee: "GPAYEE", deal_id: 1n },
      {},
    );
    expect(fns.raise_dispute).toHaveBeenCalledWith(
      { caller: "GPAYEE", deal_id: 1n },
      {},
    );
    expect(fns.resolve_dispute).toHaveBeenCalledWith(
      { deal_id: 1n, release_to_payee: true },
      {},
    );
    expect(fns.refund_expired).toHaveBeenCalledWith(
      { payer: "GPAYER", deal_id: 1n },
      {},
    );
  });

  it("decodes a host error thrown while sending", async () => {
    const tx = {
      result: new Ok(null),
      signAndSend: vi.fn(async () => {
        throw new Error("HostError: Error(Contract, #10)");
      }),
    } as unknown as AssembledTransaction<PrimaryResult<null>>;
    const client = makeClient({
      fund_deal: vi.fn(async () => tx),
    });

    const error = await client
      .fundDeal("GPAYER", 1n)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ContractError);
    expect(error).toMatchObject({ code: 10, variant: "DealExpired" });
  });
});
