import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const ACCEPTED = "ACCEPTED";
const CONTRACT = "0x88F40F4787EE5543B8911783489c9BAC62d2Fe98";

function getFail(r) {
  const lr = r?.consensus_data?.leader_receipt;
  if (!lr) return null;
  const ex = String(lr.execution_result || "").toUpperCase();
  if (ex && ex !== "SUCCESS") return lr.error || `Execution: ${ex}`;
  return null;
}

async function waitTx(client, tx) {
  const r = await client.waitForTransactionReceipt({ hash: tx, status: ACCEPTED, fullTransaction: true, retries: 120, interval: 3000 });
  const f = getFail(r);
  if (f) throw new Error(f);
  return r;
}

export async function connect(account) {
  return createClient({ chain: studionet, account });
}

export async function deployContract(client, code) {
  await client.connect("studionet");
  await client.initializeConsensusSmartContract();
  return waitTx(client, await client.deployContract({ code: new TextEncoder().encode(code), args: [] }));
}

export async function openDispute(client, { id, seller, product, amount, complaint, evidenceCsv, escrow }) {
  return waitTx(client, await client.writeContract({
    address: CONTRACT, functionName: "open_dispute",
    args: [id.toLowerCase(), seller, product, amount, complaint, evidenceCsv, escrow],
  }));
}

export async function sellerRespond(client, { id, defense, evidenceCsv, escrow }) {
  return waitTx(client, await client.writeContract({
    address: CONTRACT, functionName: "seller_respond",
    args: [id.toLowerCase(), defense, evidenceCsv, escrow],
  }));
}

export async function resolve(client, id) {
  return waitTx(client, await client.writeContract({
    address: CONTRACT, functionName: "resolve", args: [id.toLowerCase()],
  }));
}

export async function appeal(client, { id, newEvidenceUrl }) {
  return waitTx(client, await client.writeContract({
    address: CONTRACT, functionName: "appeal", args: [id.toLowerCase(), newEvidenceUrl],
  }));
}

export async function readDispute(client, id) {
  const raw = await client.readContract({ address: CONTRACT, functionName: "get_dispute", args: [id.toLowerCase()] });
  return typeof raw === "string" ? JSON.parse(raw.replace(/'/g, "\"")) : raw;
}

export async function readReputation(client, address) {
  const raw = await client.readContract({ address: CONTRACT, functionName: "get_reputation", args: [address] });
  return typeof raw === "string" ? JSON.parse(raw.replace(/'/g, "\"")) : raw;
}

export async function getDisputeIds(client) {
  return client.readContract({ address: CONTRACT, functionName: "get_dispute_ids", args: [] });
}
