import { xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";

import {
  CONTRACT_ERRORS,
  ContractError,
  ContractErrorCode,
  contractErrorInfo,
  extractContractErrorCode,
  isContractError,
  parseContractError,
} from "../src/index.js";

describe("contract error metadata", () => {
  it("has an entry for every code 1..12", () => {
    for (let code = 1; code <= 12; code += 1) {
      const info = contractErrorInfo(code);
      expect(info, `code ${code}`).toBeDefined();
      expect(info?.code).toBe(code);
      expect(info?.message.length).toBeGreaterThan(0);
      expect(CONTRACT_ERRORS[code as ContractErrorCode]).toBeDefined();
    }
    expect(Object.keys(CONTRACT_ERRORS)).toHaveLength(12);
  });

  it("returns undefined for unknown codes", () => {
    expect(contractErrorInfo(0)).toBeUndefined();
    expect(contractErrorInfo(13)).toBeUndefined();
    expect(contractErrorInfo(1.5)).toBeUndefined();
  });
});

describe("extractContractErrorCode", () => {
  it("reads the code from a host error string", () => {
    expect(extractContractErrorCode("Error(Contract, #8)")).toBe(8);
    expect(
      extractContractErrorCode(
        'Transaction simulation failed: "HostError: Error(Contract, #10)"',
      ),
    ).toBe(10);
  });

  it("reads the code from a base64 ScVal scvError payload", () => {
    const payload = xdr.ScVal.scvError(
      xdr.ScError.sceContract(ContractErrorCode.Unauthorized),
    ).toXdr("base64");
    expect(extractContractErrorCode(payload)).toBe(12);
  });

  it("reads the code from a contract error doc message", () => {
    expect(
      extractContractErrorCode(
        "The deal is not in a status that allows this transition.",
      ),
    ).toBe(ContractErrorCode.InvalidStatus);
    expect(extractContractErrorCode("No deal exists for the given id.")).toBe(
      ContractErrorCode.DealNotFound,
    );
  });

  it("ignores unrelated strings and values", () => {
    expect(extractContractErrorCode("network timeout")).toBeUndefined();
    expect(extractContractErrorCode("AAAA")).toBeUndefined();
    expect(extractContractErrorCode(0)).toBeUndefined();
    expect(extractContractErrorCode("")).toBeUndefined();
  });
});

describe("parseContractError", () => {
  it("parses a plain Error with a contract message", () => {
    const error = parseContractError(new Error("Error(Contract, #7)"));
    expect(error).toBeInstanceOf(ContractError);
    expect(error?.code).toBe(7);
    expect(error?.variant).toBe("DealNotFound");
    expect(error?.message).toContain("DealNotFound");
  });

  it("parses an SDK Err-shaped object with a base64 payload", () => {
    const payload = xdr.ScVal.scvError(xdr.ScError.sceContract(9)).toXdr(
      "base64",
    );
    const error = parseContractError({ error: { message: payload } });
    expect(error?.code).toBe(9);
    expect(error?.variant).toBe("ArithmeticOverflow");
  });

  it("parses an SDK Err-shaped object with a doc message", () => {
    const error = parseContractError({
      message: "The deal deadline has passed and it can no longer be funded.",
    });
    expect(error?.code).toBe(ContractErrorCode.DealExpired);
    expect(error?.variant).toBe("DealExpired");
  });

  it("follows Error.cause chains", () => {
    const inner = new Error("Error(Contract, #12)");
    const outer = new Error("wrapper", { cause: inner });
    const error = parseContractError(outer);
    expect(error?.code).toBe(12);
    expect(error?.variant).toBe("Unauthorized");
  });

  it("returns undefined for unrelated errors", () => {
    expect(parseContractError(new Error("socket hang up"))).toBeUndefined();
    expect(parseContractError("boom")).toBeUndefined();
    expect(parseContractError(null)).toBeUndefined();
  });
});

describe("ContractError", () => {
  it("keeps known codes and messages", () => {
    const error = new ContractError(ContractErrorCode.InvalidFeeBps);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ContractError");
    expect(error.code).toBe(3);
    expect(error.variant).toBe("InvalidFeeBps");
    expect(error.message).toContain("Fee basis points exceed");
  });

  it("accepts unknown future codes", () => {
    const error = new ContractError(42);
    expect(error.code).toBe(42);
    expect(error.variant).toBe("Unknown");
    expect(error.message).toContain("42");
  });

  it("supports the type guard with and without a code", () => {
    const error = new ContractError(5);
    expect(isContractError(error)).toBe(true);
    expect(isContractError(error, 5)).toBe(true);
    expect(isContractError(error, 6)).toBe(false);
    expect(isContractError(new Error("nope"))).toBe(false);
    expect(ContractError.is(error, 5)).toBe(true);
  });
});
