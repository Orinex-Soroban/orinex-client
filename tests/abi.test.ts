import { describe, expect, it } from "vitest";

import {
  BPS_DENOMINATOR,
  ContractErrorCode,
  DealStatus,
  MAX_FEE_BPS,
  PRIMARY_ABI,
  PRIMARY_ERROR_CODES,
} from "../src/index.js";

describe("PRIMARY_ABI", () => {
  it("lists every contract function with arguments in contract order", () => {
    expect(PRIMARY_ABI.functions).toEqual({
      initialize: ["admin", "token", "fee_bps", "fee_recipient"],
      set_fee_bps: ["fee_bps"],
      set_fee_recipient: ["fee_recipient"],
      create_deal: ["payer", "payee", "arbiter", "amount", "deadline"],
      fund_deal: ["payer", "deal_id"],
      release: ["payer", "deal_id"],
      refund: ["payee", "deal_id"],
      raise_dispute: ["caller", "deal_id"],
      resolve_dispute: ["deal_id", "release_to_payee"],
      refund_expired: ["payer", "deal_id"],
      get_config: [],
      get_deal: ["deal_id"],
      get_deal_count: [],
    });
  });

  it("matches the DealStatus discriminants", () => {
    expect(PRIMARY_ABI.dealStatus).toEqual({
      Created: 0,
      Funded: 1,
      Released: 2,
      Refunded: 3,
      Disputed: 4,
    });
    expect(DealStatus).toEqual(PRIMARY_ABI.dealStatus);
  });

  it("records the 12 append-only error codes", () => {
    expect(Object.keys(PRIMARY_ERROR_CODES)).toHaveLength(12);
    expect(PRIMARY_ERROR_CODES).toEqual({
      1: "AlreadyInitialized",
      2: "NotInitialized",
      3: "InvalidFeeBps",
      4: "InvalidAmount",
      5: "InvalidDeadline",
      6: "InvalidParty",
      7: "DealNotFound",
      8: "InvalidStatus",
      9: "ArithmeticOverflow",
      10: "DealExpired",
      11: "DealNotExpired",
      12: "Unauthorized",
    });
    expect(PRIMARY_ABI.errorCodes).toEqual(ContractErrorCode);
  });

  it("records the fee cap and denominator", () => {
    expect(MAX_FEE_BPS).toBe(1_000);
    expect(BPS_DENOMINATOR).toBe(10_000);
    expect(PRIMARY_ABI.maxFeeBps).toBe(1_000);
    expect(PRIMARY_ABI.bpsDenominator).toBe(10_000);
  });
});
