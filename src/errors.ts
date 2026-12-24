import { xdr } from "@stellar/stellar-sdk";

/**
 * Error codes returned by the Orinex `primary` escrow contract.
 *
 * Codes match `#[contracterror] Error` in `contracts/primary/src/errors.rs`
 * (1-12, append-only). Never renumber an existing code.
 */
export const ContractErrorCode = {
  /** `initialize` was called on a contract that already has an admin. */
  AlreadyInitialized: 1,
  /** The contract has not been initialized yet. */
  NotInitialized: 2,
  /** Fee basis points exceed the configured maximum. */
  InvalidFeeBps: 3,
  /** Escrowed amount must be strictly positive. */
  InvalidAmount: 4,
  /** Deal deadline must lie in the future. */
  InvalidDeadline: 5,
  /** Counterparties and arbiter must be distinct addresses. */
  InvalidParty: 6,
  /** No deal exists for the given id. */
  DealNotFound: 7,
  /** The deal is not in a status that allows this transition. */
  InvalidStatus: 8,
  /** A checked arithmetic operation overflowed. */
  ArithmeticOverflow: 9,
  /** The deal deadline has passed and it can no longer be funded. */
  DealExpired: 10,
  /** The deal deadline has not passed yet. */
  DealNotExpired: 11,
  /** The caller is not authorized for this deal operation. */
  Unauthorized: 12,
} as const;

/** Union of the known contract error codes. */
export type ContractErrorCode =
  (typeof ContractErrorCode)[keyof typeof ContractErrorCode];

/** Variant names of the contract errors. */
export type ContractErrorName = keyof typeof ContractErrorCode;

/** Metadata for one contract error code. */
export interface ContractErrorInfo {
  readonly code: ContractErrorCode;
  readonly name: ContractErrorName;
  readonly message: string;
}

/**
 * Variant name and doc message for each contract error code. The messages are
 * the Rust doc comments from `errors.rs`; the SDK reports those comments when
 * it decodes a contract error.
 */
export const CONTRACT_ERRORS: Readonly<
  Record<
    ContractErrorCode,
    { readonly name: ContractErrorName; readonly message: string }
  >
> = Object.freeze({
  [ContractErrorCode.AlreadyInitialized]: {
    name: "AlreadyInitialized",
    message: "`initialize` was called on a contract that already has an admin.",
  },
  [ContractErrorCode.NotInitialized]: {
    name: "NotInitialized",
    message: "The contract has not been initialized yet.",
  },
  [ContractErrorCode.InvalidFeeBps]: {
    name: "InvalidFeeBps",
    message: "Fee basis points exceed the configured maximum.",
  },
  [ContractErrorCode.InvalidAmount]: {
    name: "InvalidAmount",
    message: "Escrowed amount must be strictly positive.",
  },
  [ContractErrorCode.InvalidDeadline]: {
    name: "InvalidDeadline",
    message: "Deal deadline must lie in the future.",
  },
  [ContractErrorCode.InvalidParty]: {
    name: "InvalidParty",
    message: "Counterparties and arbiter must be distinct addresses.",
  },
  [ContractErrorCode.DealNotFound]: {
    name: "DealNotFound",
    message: "No deal exists for the given id.",
  },
  [ContractErrorCode.InvalidStatus]: {
    name: "InvalidStatus",
    message: "The deal is not in a status that allows this transition.",
  },
  [ContractErrorCode.ArithmeticOverflow]: {
    name: "ArithmeticOverflow",
    message: "A checked arithmetic operation overflowed.",
  },
  [ContractErrorCode.DealExpired]: {
    name: "DealExpired",
    message: "The deal deadline has passed and it can no longer be funded.",
  },
  [ContractErrorCode.DealNotExpired]: {
    name: "DealNotExpired",
    message: "The deal deadline has not passed yet.",
  },
  [ContractErrorCode.Unauthorized]: {
    name: "Unauthorized",
    message: "The caller is not authorized for this deal operation.",
  },
});

const ERROR_MESSAGE_TO_CODE: ReadonlyMap<string, ContractErrorCode> = new Map(
  (
    Object.entries(CONTRACT_ERRORS) as [
      string,
      { readonly name: ContractErrorName; readonly message: string },
    ][]
  ).map(([code, info]) => [
    info.message,
    Number.parseInt(code, 10) as ContractErrorCode,
  ]),
);

/** Look up metadata for a contract error code. Returns `undefined` if unknown. */
export function contractErrorInfo(code: number): ContractErrorInfo | undefined {
  if (!Number.isInteger(code) || code < 1) {
    return undefined;
  }
  if (!Object.hasOwn(CONTRACT_ERRORS, code)) {
    return undefined;
  }
  const info = CONTRACT_ERRORS[code as ContractErrorCode];
  return {
    code: code as ContractErrorCode,
    name: info.name,
    message: info.message,
  };
}

/**
 * A decoded error returned by the escrow contract.
 */
export class ContractError extends Error {
  /** Contract error code. Known codes are `1..=12`. */
  readonly code: ContractErrorCode | number;
  /** Variant name, or `"Unknown"` for a code this client does not know yet. */
  readonly variant: ContractErrorName | "Unknown";

  constructor(code: number, options?: ErrorOptions) {
    const info = contractErrorInfo(code);
    super(
      info
        ? `${info.name}: ${info.message} (contract error ${info.code})`
        : `Unknown contract error (${code})`,
      options,
    );
    this.name = "ContractError";
    this.code = info ? info.code : code;
    this.variant = info ? info.name : "Unknown";
  }

  /**
   * Type guard for a `ContractError`, optionally for one specific code.
   */
  static is(error: unknown, code?: number): error is ContractError {
    return (
      error instanceof ContractError &&
      (code === undefined || error.code === code)
    );
  }
}

function toErrorCode(value: unknown): number | undefined {
  let number: number;
  if (typeof value === "bigint") {
    if (value <= 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
      return undefined;
    }
    number = Number(value);
  } else if (typeof value === "number") {
    number = value;
  } else {
    return undefined;
  }
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

function decodeScValErrorCode(value: string): number | undefined {
  const text = value.trim();
  if (
    text.length === 0 ||
    text.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(text)
  ) {
    return undefined;
  }
  try {
    const scVal = xdr.ScVal.fromXdr(text, "base64");
    if (scVal.type !== "scvError") {
      return undefined;
    }
    const scError = scVal.value as unknown as {
      type?: unknown;
      contractCode?: unknown;
    };
    if (scError.type !== "sceContract") {
      return undefined;
    }
    return toErrorCode(scError.contractCode);
  } catch {
    // Not base64 XDR; fall through to the other parsers.
    return undefined;
  }
}

const HOST_ERROR_PATTERN = /Error\(\s*Contract\s*,\s*#?(\d+)\s*\)/i;

/**
 * Extract a contract error code from its common representations:
 *
 * - a host error string such as `Error(Contract, #8)`;
 * - a base64 `ScVal` `scvError` payload (what the SDK puts in `Err`);
 * - the Rust doc message of a contract error (what the SDK puts in `Err`
 *   after matching an error code from the contract spec).
 */
export function extractContractErrorCode(input: unknown): number | undefined {
  const direct = toErrorCode(input);
  if (direct !== undefined) {
    return direct;
  }
  if (typeof input !== "string") {
    return undefined;
  }
  const text = input.trim();
  if (text.length === 0) {
    return undefined;
  }
  const hostMatch = HOST_ERROR_PATTERN.exec(text);
  if (hostMatch?.[1] !== undefined) {
    return toErrorCode(Number.parseInt(hostMatch[1], 10));
  }
  const fromXdr = decodeScValErrorCode(text);
  if (fromXdr !== undefined) {
    return fromXdr;
  }
  return ERROR_MESSAGE_TO_CODE.get(text);
}

/**
 * Try to turn an SDK result error, thrown error or message into a typed
 * {@link ContractError}. Returns `undefined` when the input is not a contract
 * error.
 */
export function parseContractError(input: unknown): ContractError | undefined {
  const seen = new Set<unknown>();

  const walk = (value: unknown): ContractError | undefined => {
    if (value instanceof ContractError) {
      return value;
    }
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "bigint"
    ) {
      const code = extractContractErrorCode(value);
      return code === undefined
        ? undefined
        : new ContractError(code, { cause: value });
    }
    if (typeof value !== "object" || value === null) {
      return undefined;
    }
    if (seen.has(value)) {
      return undefined;
    }
    seen.add(value);

    const record = value as Record<string, unknown>;
    for (const key of ["error", "message", "cause", "reason"] as const) {
      if (key in record) {
        const found = walk(record[key]);
        if (found !== undefined) {
          return found;
        }
      }
    }
    return undefined;
  };

  return walk(input);
}

/** Type guard for a `ContractError`, optionally for one specific code. */
export function isContractError(
  error: unknown,
  code?: number,
): error is ContractError {
  return ContractError.is(error, code);
}
