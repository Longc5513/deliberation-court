import { createClient, abi } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { toHex, toRlp } from "viem";

const { encode, makeCalldataObject } = abi.calldata;
const CONTRACT = "0x88F40F4787EE5543B8911783489c9BAC62d2Fe98";
const CHAIN_ID_HEX = "0xf22f";
const RPC_URL = "https://studio.genlayer.com/api";
let client = null;
let account = null;
const logs = [];

function serialize(data) { return toRlp(data.map(d => toHex(d))); }

function safeStringify(obj) {
  return JSON.stringify(obj, (_k, v) => typeof v === "bigint" ? v.toString() + "n" : v);
}

function log(msg) {
  const ts = new Date().toLocaleTimeString();
  logs.push(`[${ts}] ${msg}`);
  const el = document.getElementById("log");
  if (el) { el.textContent = logs.join("\n"); el.scrollTop = 999999; }
}

function toast(msg, ok = true) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast show " + (ok ? "ok" : "err");
  setTimeout(() => (t.className = "toast"), 5000);
}

function tab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
  document.querySelector(`[data-tab="${name}"]`)?.classList.add("active");
  document.getElementById("p-" + name)?.classList.add("active");
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function retryCall(fn, maxRetries = 4, delayMs = 6000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const msg = e?.message || e?.shortMessage || String(e);
      if ((msg.includes("rate limit") || msg.includes("Failed to fetch") || msg.includes("429") || msg.includes("503")) && attempt < maxRetries) {
        log(`Retry ${attempt}/${maxRetries} in ${delayMs/1000}s...`);
        toast(`Retrying... (${attempt}/${maxRetries})`, false);
        await sleep(delayMs);
        delayMs = Math.min(delayMs * 1.5, 30000);
      } else { throw e; }
    }
  }
}

// Direct gen_call with proper GenLayer encoding (msgpack + RLP)
async function genRead(functionName, args = []) {
  const senderAddress = account || "0x0000000000000000000000000000000000000000";
  const encodedData = [encode(makeCalldataObject(functionName, args)), false];
  const serializedData = serialize(encodedData);
  log(`READ ${functionName}(${safeStringify(args)})`);
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "gen_call", params: [{ type: "read", to: CONTRACT, from: senderAddress, data: serializedData, transaction_hash_variant: "latest-nonfinal" }] })
  });
  const json = await response.json();
  if (json.error) throw new Error(json.error.message || JSON.stringify(json.error));
  return json.result;
}

function decodeResult(hexResult) {
  if (!hexResult) return null;
  try {
    const hex = hexResult.startsWith("0x") ? hexResult.slice(2) : hexResult;
    const bytes = new Uint8Array(hex.match(/.{1,2}/g).map(b => parseInt(b, 16)));
    const text = new TextDecoder().decode(bytes);
    return text;
  } catch { return hexResult; }
}

async function read(method, args = []) {
  if (!client) { toast("Connect wallet first", false); return null; }
  try {
    const raw = await retryCall(() => genRead(method, args));
    const decoded = decodeResult(raw);
    log("RESULT: " + (decoded || raw)?.toString().slice(0, 500));
    if (!decoded) return null;
    try { return JSON.parse(decoded.replace(/'/g, '"')); } catch { return decoded; }
  } catch (e) {
    const msg = e?.message || e?.shortMessage || String(e);
    log("READ ERROR: " + msg);
    toast("Error: " + msg, false);
    return null;
  }
}

async function write(method, args) {
  if (!client) { toast("Connect wallet first", false); return null; }
  try {
    log(`WRITE ${method}(${safeStringify(args)})`);
    toast("Sending transaction...");
    const tx = await retryCall(() => client.writeContract({ address: CONTRACT, functionName: method, args }));
    log("TX hash: " + tx);
    toast("Transaction sent!");
    return tx;
  } catch (e) {
    const msg = e?.message || e?.shortMessage || e?.details || String(e);
    log("WRITE ERROR: " + msg);
    toast("Error: " + msg, false);
    return null;
  }
}

async function switchToStudionet() {
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_ID_HEX }] });
  } catch (e) {
    if (e.code === 4902 || e?.data?.originalError?.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{ chainId: CHAIN_ID_HEX, chainName: "Genlayer Studio Network", rpcUrls: [RPC_URL], nativeCurrency: { name: "GEN Token", symbol: "GEN", decimals: 18 }, blockExplorerUrls: ["https://genlayer-explorer.vercel.app"] }],
      });
    } else { throw e; }
  }
}

async function connect() {
  if (!window.ethereum) { toast("Install OKX Wallet or MetaMask", false); return; }
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    account = accounts[0];
    log("Wallet: " + account);
    await switchToStudionet();
    log("On Studionet (61999)");
    client = createClient({ chain: studionet, account, provider: window.ethereum });
    document.getElementById("status").textContent = "Connected:";
    document.getElementById("addr").textContent = account.slice(0, 6) + "..." + account.slice(-4);
    document.getElementById("addr").classList.remove("hidden");
    document.getElementById("connBtn").textContent = "✓";
    document.getElementById("connBtn").disabled = true;
    toast("Connected!");
  } catch (e) { log("Connect error: " + (e?.message || e)); toast("Failed: " + (e?.message || e), false); }
}

async function openDispute() {
  try {
    const id = document.getElementById("o-id").value.trim();
    const seller = document.getElementById("o-seller").value.trim();
    const product = document.getElementById("o-product").value.trim();
    const amount = document.getElementById("o-amount").value;
    const complaint = document.getElementById("o-complaint").value.trim();
    const evRaw = document.getElementById("o-evidence").value.trim();
    const escrow = document.getElementById("o-escrow").value;
    if (!id || !seller || !product || !complaint || !evRaw) { toast("Fill all fields", false); return; }
    if (complaint.length < 20) { toast("Complaint min 20 chars", false); return; }
    if (!seller.startsWith("0x") || seller.length !== 42) { toast("Invalid seller address", false); return; }
    if (seller.toLowerCase() === account?.toLowerCase()) { toast("Cannot dispute yourself", false); return; }
    const evUrls = evRaw.split("\n").map(u => u.trim()).filter(u => u);
    for (const u of evUrls) { if (!u.startsWith("https://")) { toast("Evidence must be HTTPS", false); return; } }
    await write("open_dispute", [id.toLowerCase(), seller, product, BigInt(amount || "0"), complaint, evUrls.join(","), BigInt(escrow || "0")]);
  } catch (e) { log("openDispute: " + (e?.message || e)); toast("Error: " + (e?.message || e), false); }
}

async function loadForRespond() {
  const id = document.getElementById("r-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  const d = await read("get_dispute", [id.toLowerCase()]);
  if (!d) return;
  if (typeof d === "object") {
    document.getElementById("r-product").textContent = d.product_name || "-";
    document.getElementById("r-complaint").textContent = d.complaint || "-";
    document.getElementById("r-escrow-val").textContent = d.escrow_buyer || "-";
    document.getElementById("r-phase").textContent = d.phase || "-";
    document.getElementById("r-info").classList.remove("hidden");
    document.getElementById("r-escrow").value = d.escrow_buyer || "";
    toast("Dispute loaded!");
  }
}

async function sellerRespond() {
  try {
    const id = document.getElementById("r-id").value.trim();
    const defense = document.getElementById("r-defense").value.trim();
    const evRaw = document.getElementById("r-evidence").value.trim();
    const escrow = document.getElementById("r-escrow").value;
    if (!id || !defense || !evRaw) { toast("Fill all fields", false); return; }
    if (defense.length < 20) { toast("Defense min 20 chars", false); return; }
    const evUrls = evRaw.split("\n").map(u => u.trim()).filter(u => u);
    await write("seller_respond", [id.toLowerCase(), defense, evUrls.join(","), BigInt(escrow || "0")]);
  } catch (e) { log("sellerRespond: " + (e?.message || e)); toast("Error: " + (e?.message || e), false); }
}

async function resolve() {
  const id = document.getElementById("v-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  toast("Running 3-jury deliberation... (~2 min)");
  await write("resolve", [id.toLowerCase()]);
  await sleep(8000);
  await readDispute();
}

function resolveFromRespond() {
  const id = document.getElementById("r-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  document.getElementById("v-id").value = id;
  tab("resolve");
  resolve();
}

async function readDispute() {
  const id = document.getElementById("v-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  const d = await read("get_dispute", [id.toLowerCase()]);
  if (!d || typeof d !== "object") return;
  const vClass = d.final_verdict === "full_refund" ? "full" : d.final_verdict === "no_refund" ? "none" : "partial";
  const vText = d.final_verdict === "full_refund" ? `Full Refund (${d.refund_pct}%)` :
                d.final_verdict === "no_refund" ? "No Refund" :
                d.final_verdict === "partial_refund" ? `Partial Refund (${d.refund_pct}%)` : "Pending";
  let juryHtml = "";
  if (d.jury_verdicts?.length) {
    juryHtml = '<h4 style="color:#f59e0b;margin:1rem 0 0.5rem;">Jury Votes</h4>';
    d.jury_verdicts.forEach((v, i) => {
      const jc = v === "full_refund" ? "full" : v === "no_refund" ? "none" : "partial";
      juryHtml += `<div class="jury"><span>Juror #${i+1}: </span><span class="jury-v ${jc}">${v}</span></div>`;
    });
  }
  document.getElementById("v-result").classList.remove("hidden");
  document.getElementById("v-card").innerHTML = `
    <div class="verdict verdict-${vClass}">
      <div class="v-label">${vText}</div>
      <p style="color:#9ca3af;">Phase: ${d.phase} | Escrow: ${d.escrow_buyer} / ${d.escrow_seller} GEN</p>
      <p style="color:#9ca3af;margin-top:0.5rem;">${d.reasoning || "No reasoning yet"}</p>
    </div>
    ${juryHtml}
    <p style="color:#6b7280;font-size:0.8rem;margin-top:0.5rem;">Product: ${d.product_name} | Amount: ${d.order_amount} GEN</p>
  `;
}

async function loadIds() {
  const ids = await read("get_dispute_ids");
  if (!ids) return;
  const list = document.getElementById("d-list");
  const arr = Array.isArray(ids) ? ids : [];
  if (!arr.length) { list.innerHTML = '<p style="color:#6b7280;">No disputes yet.</p>'; return; }
  list.innerHTML = arr.map(id => `<div class="dispute" onclick="document.getElementById('v-id').value='${id}';tab('resolve');readDispute();"><strong>${id}</strong></div>`).join("");
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("connBtn")?.addEventListener("click", connect);
  document.querySelectorAll("[data-tab]").forEach(el => el.addEventListener("click", () => tab(el.dataset.tab)));
  document.getElementById("o-open")?.addEventListener("click", openDispute);
  document.getElementById("r-submit")?.addEventListener("click", sellerRespond);
  document.getElementById("r-load")?.addEventListener("click", loadForRespond);
  document.getElementById("r-resolve")?.addEventListener("click", resolveFromRespond);
  document.getElementById("v-resolve")?.addEventListener("click", resolve);
  document.getElementById("v-read")?.addEventListener("click", readDispute);
  document.getElementById("v-load-ids")?.addEventListener("click", loadIds);
});
