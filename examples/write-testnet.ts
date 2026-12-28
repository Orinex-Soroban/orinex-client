import { Keypair } from "@stellar/stellar-sdk";
import { NETWORKS, OrinexClient } from "@orinex-soroban/client";

async function main(): Promise<void> {
  if (process.env["ORINEX_ALLOW_TESTNET_WRITE"] !== "1") {
    throw new Error(
      "Refusing to submit a testnet transaction without ORINEX_ALLOW_TESTNET_WRITE=1.",
    );
  }

  const secret = process.env["ORINEX_SECRET_KEY"]?.trim();
  if (!secret) {
    throw new Error("ORINEX_SECRET_KEY is required (S... testnet secret key).");
  }

  const payerKeypair = Keypair.fromSecret(secret);
  const payer = payerKeypair.publicKey();
  const payee = process.env["ORINEX_PAYEE"]?.trim() || payer;
  const arbiter = process.env["ORINEX_ARBITER"]?.trim() || payer;
  const amount = BigInt(process.env["ORINEX_AMOUNT"] ?? "1000000");
  const deadline =
    BigInt(Math.floor(Date.now() / 1000)) + BigInt(process.env["ORINEX_TTL_SECONDS"] ?? "3600");

  const client = await OrinexClient.from({
    network: NETWORKS.testnet,
    publicKey: payer,
    signTransaction: payerKeypair,
  });

  const dealId = await client.createDeal({
    payer,
    payee,
    arbiter,
    amount,
    deadline,
  });
  console.log("Created deal:", dealId.toString());

  await client.fundDeal(payer, dealId);
  console.log("Funded deal:", dealId.toString());
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
