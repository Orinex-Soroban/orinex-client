import { NETWORKS, OrinexClient } from "@orinex-soroban/client";

async function main(): Promise<void> {
  const client = await OrinexClient.from({ network: NETWORKS.testnet });

  const config = await client.getConfig();
  const dealCount = await client.getDealCount();

  console.log("Network:", NETWORKS.testnet.name, NETWORKS.testnet.contractId);
  console.log("Config:", {
    admin: config.admin,
    fee_bps: config.fee_bps,
    fee_recipient: config.fee_recipient,
    token: config.token,
  });
  console.log("Deal count:", dealCount.toString());

  if (dealCount > 0n) {
    const dealId = BigInt(process.env["ORINEX_DEAL_ID"] ?? "0");
    const deal = await client.getDeal(dealId);
    console.log(`Deal #${dealId.toString()}:`, deal);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
