import { Networks } from "@stellar/stellar-sdk";

/**
 * Configuration needed to reach one deployed Orinex `primary` contract.
 */
export interface NetworkConfig {
  /** Short network name, for example `"testnet"`. */
  readonly name: string;
  /** Stellar network passphrase used to sign transactions. */
  readonly networkPassphrase: string;
  /** Soroban RPC endpoint. */
  readonly rpcUrl: string;
  /** Deployed `primary` escrow contract id. */
  readonly contractId: string;
  /** SEP-41 asset contract escrowed by this deployment. */
  readonly tokenId: string;
  /** Decimals of the escrowed asset, for display helpers. */
  readonly tokenDecimals: number;
  /** Block explorer page for the deployed contract. */
  readonly explorerUrl: string;
}

/**
 * Orinex `primary` on Stellar testnet. Values come from
 * `deployments/testnet.json` in `orinex-core`.
 */
export const TESTNET: NetworkConfig = Object.freeze({
  name: "testnet",
  networkPassphrase: Networks.TESTNET,
  rpcUrl: "https://soroban-testnet.stellar.org",
  contractId: "CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV",
  tokenId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  tokenDecimals: 7,
  explorerUrl:
    "https://stellar.expert/explorer/testnet/contract/CA43UELWFPN2YF2H77XIVCWR7KMBG66VHMKOOHO2YMD4Q5ODDGDRABZV",
});

/** Known network deployments keyed by name. */
export const NETWORKS = Object.freeze({
  testnet: TESTNET,
} as const);

/** Name of a known network deployment. */
export type NetworkName = keyof typeof NETWORKS;

/** A network name or a full custom configuration. */
export type NetworkInput = NetworkName | NetworkConfig;

/** Network used when no network is given. */
export const DEFAULT_NETWORK: NetworkName = "testnet";

/** True when `value` is the name of a known network. */
export function isNetworkName(value: string): value is NetworkName {
  return Object.hasOwn(NETWORKS, value);
}

/**
 * Resolve a network name to its config, or return a custom config unchanged.
 *
 * @throws RangeError if the name is unknown.
 */
export function resolveNetwork(
  network: NetworkInput = DEFAULT_NETWORK,
): NetworkConfig {
  if (typeof network !== "string") {
    return network;
  }
  if (!isNetworkName(network)) {
    throw new RangeError(
      `Unknown network "${network}". Known networks: ${Object.keys(NETWORKS).join(", ")}`,
    );
  }
  return NETWORKS[network];
}
