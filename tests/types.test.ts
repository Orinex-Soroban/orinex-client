import { describe, expect, it } from "vitest";

import {
  DealStatus,
  calculateFee,
  calculateNet,
  dealStatusName,
  isTerminalStatus,
} from "../src/index.js";

describe("DealStatus", () => {
  it("names every status", () => {
    expect(dealStatusName(DealStatus.Created)).toBe("Created");
    expect(dealStatusName(DealStatus.Funded)).toBe("Funded");
    expect(dealStatusName(DealStatus.Released)).toBe("Released");
    expect(dealStatusName(DealStatus.Refunded)).toBe("Refunded");
    expect(dealStatusName(DealStatus.Disputed)).toBe("Disputed");
  });

  it("marks only Released and Refunded as terminal", () => {
    expect(isTerminalStatus(DealStatus.Created)).toBe(false);
    expect(isTerminalStatus(DealStatus.Funded)).toBe(false);
    expect(isTerminalStatus(DealStatus.Disputed)).toBe(false);
    expect(isTerminalStatus(DealStatus.Released)).toBe(true);
    expect(isTerminalStatus(DealStatus.Refunded)).toBe(true);
  });
});

describe("fee calculation", () => {
  it("matches the worked examples in the contract docs", () => {
    expect(calculateFee(10_000_000n, 250)).toBe(250_000n);
    expect(calculateNet(10_000_000n, 250)).toBe(9_750_000n);

    expect(calculateFee(10_000_000n, 0)).toBe(0n);
    expect(calculateFee(10_000_000n, 500)).toBe(500_000n);
    expect(calculateFee(10_000_000n, 1_000)).toBe(1_000_000n);
    expect(calculateNet(10_000_000n, 1_000)).toBe(9_000_000n);
  });

  it("floors fees like the contract", () => {
    expect(calculateFee(9n, 1_000)).toBe(0n);
    expect(calculateFee(10n, 1_000)).toBe(1n);
    expect(calculateFee(19n, 1_000)).toBe(1n);
    expect(calculateFee(1_000_000_007n, 1_000)).toBe(100_000_000n);
    expect(calculateNet(1_000_000_007n, 1_000)).toBe(900_000_007n);
  });

  it("rejects invalid input", () => {
    expect(() => calculateFee(-1n, 250)).toThrow(RangeError);
    expect(() => calculateFee(100n, -1)).toThrow(RangeError);
    expect(() => calculateFee(100n, 1_001)).toThrow(RangeError);
    expect(() => calculateFee(100n, 2.5)).toThrow(RangeError);
  });
});
