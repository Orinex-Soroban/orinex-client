import { Networks } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";

import {
  DEFAULT_NETWORK,
  NETWORKS,
  TESTNET,
  isNetworkName,
  resolveNetwork,
} from "../src/index.js";

describe("networks", () => {
  it("matches the deployed testnet record", () => {
    expect(TESTNET).toEqual({
      name: "testnet",
      networkPassphrase: Networks.TESTNET,
      rpcUrl: "https://soroban-testnet.stellar.org",
      contractId:
        "CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV",
      tokenId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
      tokenDecimals: 7,
      explorerUrl:
        "https://stellar.expert/explorer/testnet/contract/CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV",
    });
    expect(NETWORKS.testnet).toBe(TESTNET);
  });

  it("defaults to testnet", () => {
    expect(DEFAULT_NETWORK).toBe("testnet");
    expect(resolveNetwork()).toBe(TESTNET);
    expect(resolveNetwork("testnet")).toBe(TESTNET);
  });

  it("returns custom network configs unchanged", () => {
    const custom = {
      ...TESTNET,
      name: "local",
      rpcUrl: "http://localhost:8000",
      contractId: "C".padEnd(56, "A"),
    };
    expect(resolveNetwork(custom)).toBe(custom);
  });

  it("rejects unknown network names", () => {
    expect(() => resolveNetwork("futurenet" as "testnet")).toThrow(RangeError);
    expect(isNetworkName("testnet")).toBe(true);
    expect(isNetworkName("futurenet")).toBe(false);
    expect(isNetworkName("toString")).toBe(false);
  });
});
