import { createClient, abi } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { toHex, toRlp, fromHex, parseEther } from "viem";

const { encode, decode, makeCalldataObject } = abi.calldata;
const CONTRACT = "0x7Cb72B9FB830d454Ff822D21663ED1a277Dfc7fF";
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
    try { return await fn(); }
    catch (e) {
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

// ── GenLayer RPC (direct gen_call with proper msgpack encoding) ──

function extractGenCallResult(result) {
  if (typeof result === "string") return "0x" + result;
  if (result && typeof result === "object" && "data" in result) {
    if (result.status && result.status.code !== 0) throw new Error("gen_call failed: " + result.status.message);
    return "0x" + result.data;
  }
  throw new Error("Unexpected gen_call response: " + JSON.stringify(result));
}

function decodeGenResult(hexResult) {
  const prefixed = extractGenCallResult(hexResult);
  const bytes = fromHex(prefixed, "bytes");
  return decode(bytes);
}

async function genRead(functionName, args = []) {
  const senderAddress = account || "0x0000000000000000000000000000000000000000";
  const encodedData = [encode(makeCalldataObject(functionName, args)), false];
  const serializedData = serialize(encodedData);
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: Date.now(),
      method: "gen_call",
      params: [{ type: "read", to: CONTRACT, from: senderAddress, data: serializedData, transaction_hash_variant: "latest-nonfinal" }]
    })
  });
  const json = await response.json();
  if (json.error) throw new Error(json.error.message || JSON.stringify(json.error));
  return json.result;
}

// ── Read / Write ──

async function read(method, args = []) {
  if (!client) { toast("Connect wallet first", false); return null; }
  try {
    log(`READ ${method}(${safeStringify(args)})`);
    const raw = await retryCall(() => genRead(method, args));
    const decoded = decodeGenResult(raw);
    log("RESULT: " + safeStringify(decoded).slice(0, 500));
    return decoded;
  } catch (e) {
    const msg = e?.message || e?.shortMessage || String(e);
    log("READ ERROR: " + msg);
    toast("Error: " + msg, false);
    return null;
  }
}

async function write(method, args, value = 0n) {
  if (!client) { toast("Connect wallet first", false); return null; }
  try {
    log(`WRITE ${method}(${safeStringify(args)}) value=${value} wei`);
    toast("Sending transaction...");
    const tx = await retryCall(() => client.writeContract({
      address: CONTRACT, functionName: method, args, value
    }));
    log("TX hash: " + tx);
    toast("TX sent! Waiting for confirmation...");
    // Wait for receipt to catch on-chain errors
    try {
      const receipt = await client.waitForTransactionReceipt({ hash: tx, retries: 60, interval: 2000 });
      const status = receipt?.status || receipt?.execution_result || receipt?.result_name;
      const isSuccess = status === "success" || status === "ACCEPTED" || 
                        status === "FINISHED_WITH_RETURN" || status === "MAJORITY_AGREE" ||
                        receipt?.result === 6;
      if (status && !isSuccess) {
        const err = receipt?.error || receipt?.revert_reason || receipt?.result_name || "Transaction reverted on-chain";
        log("TX FAILED on-chain: " + err);
        toast("Failed: " + err, false);
        return null;
      }
      log("TX confirmed: " + tx);
      toast("Transaction confirmed!");
    } catch (waitErr) {
      log("TX confirm timeout (may still succeed): " + (waitErr?.message || waitErr));
      toast("TX sent but confirmation timed out", false);
    }
    return tx;
  } catch (e) {
    const msg = e?.message || e?.shortMessage || e?.details || String(e);
    log("WRITE ERROR: " + msg);
    toast("Error: " + msg, false);
    return null;
  }
}

// ── Wallet ──

async function switchToStudionet() {
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_ID_HEX }] });
  } catch (e) {
    if (e.code === 4902 || e?.data?.originalError?.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{ chainId: CHAIN_ID_HEX, chainName: "Genlayer Studio Network", rpcUrls: [RPC_URL], nativeCurrency: { name: "GEN Token", symbol: "GEN", decimals: 18 }, blockExplorerUrls: ["https://explorer-studio.genlayer.com"] }],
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

// ── 1. OPEN DISPUTE (payable — sends GEN escrow) ──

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
    if (id.length < 4) { toast("Dispute ID min 4 characters", false); return; }
    if (product.length < 3) { toast("Product name min 3 chars", false); return; }
    if (complaint.length < 20) { toast("Complaint min 20 chars", false); return; }
    if (!seller.startsWith("0x") || seller.length !== 42) { toast("Invalid seller address", false); return; }
    if (seller.toLowerCase() === account?.toLowerCase()) { toast("Cannot dispute yourself", false); return; }
    const evUrls = evRaw.split("\n").map(u => u.trim()).filter(u => u);
    if (evUrls.length < 1) { toast("At least 1 evidence URL", false); return; }
    for (const u of evUrls) { if (!u.startsWith("https://")) { toast("Evidence must be HTTPS", false); return; } }
    if (parseInt(amount) <= 0) { toast("Order amount must be > 0", false); return; }
    if (!escrow || parseInt(escrow) <= 0) { toast("Escrow must be > 0", false); return; }
    const escrowWei = parseEther(escrow); // Convert GEN to wei
    const tx = await write("open_dispute", [id.toLowerCase(), seller, product, BigInt(amount), complaint, evUrls.join(",")], escrowWei);
    if (tx) {
      document.getElementById("r-id").value = id.toLowerCase();
      toast("Dispute opened with " + escrow + " GEN escrow!", true);
    }
  } catch (e) { log("openDispute: " + (e?.message || e)); toast("Error: " + (e?.message || e), false); }
}

// ── 2. LOAD DISPUTE ──

async function loadForRespond() {
  const id = document.getElementById("r-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  const raw = await read("get_dispute", [id.toLowerCase()]);
  const d = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!d || typeof d !== "object") return;
  document.getElementById("r-product").textContent = d.product_name || "-";
  document.getElementById("r-complaint").textContent = d.complaint || "-";
  document.getElementById("r-escrow-val").textContent = (Number(d.escrow_buyer) / 1e18).toFixed(4) + " GEN";
  document.getElementById("r-phase").textContent = d.phase || "-";
  document.getElementById("r-info").classList.remove("hidden");
  document.getElementById("r-escrow").value = (Number(d.escrow_buyer) / 1e18).toFixed(4);
  log("Phase: " + d.phase + " | Escrow: " + d.escrow_buyer + " wei");
  toast("Dispute loaded! Phase: " + d.phase);
}

// ── 3. SELLER RESPOND (payable — matches buyer escrow) ──

async function sellerRespond() {
  try {
    const id = document.getElementById("r-id").value.trim();
    const defense = document.getElementById("r-defense").value.trim();
    const evRaw = document.getElementById("r-evidence").value.trim();
    const escrow = document.getElementById("r-escrow").value;
    if (!id || !defense || !evRaw) { toast("Fill all fields", false); return; }
    if (defense.length < 20) { toast("Defense min 20 chars", false); return; }
    const evUrls = evRaw.split("\n").map(u => u.trim()).filter(u => u);
    if (evUrls.length < 1) { toast("At least 1 evidence URL", false); return; }
    for (const u of evUrls) { if (!u.startsWith("https://")) { toast("Evidence must be HTTPS", false); return; } }
    if (!escrow || parseFloat(escrow) <= 0) { toast("Must match buyer escrow", false); return; }
    const escrowWei = parseEther(escrow);
    const tx = await write("seller_respond", [id.toLowerCase(), defense, evUrls.join(",")], escrowWei);
    if (tx) {
      document.getElementById("v-id").value = id.toLowerCase();
      toast("Response submitted with " + escrow + " GEN escrow!", true);
    }
  } catch (e) { log("sellerRespond: " + (e?.message || e)); toast("Error: " + (e?.message || e), false); }
}

// ── 4. RESOLVE ──

async function resolve() {
  const id = document.getElementById("v-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  // Check if dispute exists first
  const existing = await read("get_dispute", [id.toLowerCase()]);
  if (!existing) { toast("Dispute not found. Open a dispute first.", false); return; }
  const d = typeof existing === "string" ? JSON.parse(existing) : existing;
  if (d.phase !== "evidence_closed") { toast(`Cannot resolve: phase is "${d.phase}", need "evidence_closed"`, false); return; }
  toast("Running 3-jury deliberation... (~2 min)");
  const tx = await write("resolve", [id.toLowerCase()]);
  if (tx) { await sleep(10000); await readDispute(); }
}

function resolveFromRespond() {
  const id = document.getElementById("r-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  document.getElementById("v-id").value = id;
  tab("resolve");
  resolve();
}

// ── 5. READ DISPUTE ──

async function readDispute() {
  const id = document.getElementById("v-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  const raw = await read("get_dispute", [id.toLowerCase()]);
  const d = typeof raw === "string" ? JSON.parse(raw) : raw;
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
  const canAppeal = d.phase === "resolved" && (d.appeal_count || 0) < 1;
  const canWithdraw = d.phase === "open" && d.escrow_buyer > 0;
  const canClaimTimeout = d.phase === "open" && d.escrow_buyer > 0;
  const canFinalize = d.phase === "resolved" && (d.escrow_buyer > 0 || d.escrow_seller > 0);

  const withdrawHtml = canWithdraw ? `
    <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid #1f2937;">
      <h4 style="color:#10b981;margin-bottom:0.5rem;">Withdraw Escrow</h4>
      <p style="color:#9ca3af;font-size:0.85rem;margin-bottom:0.5rem;">You can withdraw your escrow before the seller responds.</p>
      <button class="btn btn-sm" style="background:#10b981;color:#fff;" onclick="window._withdraw()">Withdraw Escrow</button>
    </div>
  ` : "";

  const timeoutHtml = canClaimTimeout ? `
    <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid #1f2937;">
      <h4 style="color:#f59e0b;margin-bottom:0.5rem;">Claim Timeout</h4>
      <p style="color:#9ca3af;font-size:0.85rem;margin-bottom:0.5rem;">If the seller hasn't responded past the deadline, claim your refund.</p>
      <button class="btn btn-sm" style="background:#f59e0b;color:#000;" onclick="window._claimTimeout()">Claim Timeout Refund</button>
    </div>
  ` : "";

  const appealHtml = canAppeal ? `
    <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid #1f2937;">
      <h4 style="color:#f59e0b;margin-bottom:0.5rem;">Appeal (1 chance, must send GEN bond)</h4>
      <label style="color:#9ca3af;font-size:0.85rem;">New Evidence URL (HTTPS)</label>
      <input id="a-evidence" placeholder="https://imgur.com/new-evidence.jpg" style="width:100%;background:#1f2937;border:1px solid #374151;border-radius:8px;padding:0.6rem;color:#fff;font-size:0.9rem;margin-bottom:0.5rem;">
      <label style="color:#9ca3af;font-size:0.85rem;">Appeal Bond (GEN)</label>
      <input id="a-bond" type="number" placeholder="1" step="0.01" style="width:100%;background:#1f2937;border:1px solid #374151;border-radius:8px;padding:0.6rem;color:#fff;font-size:0.9rem;margin-bottom:0.5rem;">
      <button class="btn btn-sm" style="background:#374151;color:#fff;" onclick="window._appeal()">Appeal</button>
    </div>
  ` : "";

  const finalizeHtml = canFinalize ? `
    <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid #1f2937;">
      <h4 style="color:#10b981;margin-bottom:0.5rem;">Finalize Settlement</h4>
      <p style="color:#9ca3af;font-size:0.85rem;margin-bottom:0.5rem;">Appeal window expired. Settle escrow to winner.</p>
      <button class="btn btn-sm" style="background:#10b981;color:#fff;" onclick="window._finalize()">Finalize & Settle</button>
    </div>
  ` : "";

  document.getElementById("v-result").classList.remove("hidden");
  document.getElementById("v-card").innerHTML = `
    <div class="verdict verdict-${vClass}">
      <div class="v-label">${vText}</div>
      <p style="color:#9ca3af;">Phase: ${d.phase} | Escrow: ${(Number(d.escrow_buyer)/1e18).toFixed(4)} / ${(Number(d.escrow_seller)/1e18).toFixed(4)} GEN</p>
      <p style="color:#9ca3af;margin-top:0.5rem;">${d.reasoning || "No reasoning yet"}</p>
      ${d.key_issues ? `<p style="color:#6b7280;font-size:0.8rem;margin-top:0.5rem;">Key issues: ${d.key_issues}</p>` : ""}
    </div>
    ${juryHtml}
    <p style="color:#6b7280;font-size:0.8rem;margin-top:0.5rem;">Product: ${d.product_name} | Amount: ${d.order_amount} GEN | Appeals: ${d.appeal_count || 0}</p>
    ${appealHtml}
    ${withdrawHtml}
    ${timeoutHtml}
    ${finalizeHtml}
  `;
}

// ── 6. APPEAL (payable) ──

async function appeal() {
  const id = document.getElementById("v-id").value.trim();
  const evUrl = document.getElementById("a-evidence")?.value?.trim();
  const bond = document.getElementById("a-bond")?.value;
  if (!id) { toast("Enter dispute ID", false); return; }
  if (!evUrl || !evUrl.startsWith("https://")) { toast("Valid HTTPS evidence URL required", false); return; }
  if (!bond || parseFloat(bond) <= 0) { toast("Must send appeal bond", false); return; }
  const bondWei = parseEther(bond);
  const tx = await write("appeal", [id.toLowerCase(), evUrl], bondWei);
  if (tx) { await sleep(5000); await readDispute(); toast("Appeal submitted!"); }
}
window._appeal = appeal;

// ── 6a. WITHDRAW ESCROW ──

async function withdraw() {
  const id = document.getElementById("v-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  const tx = await write("buyer_withdraw", [id.toLowerCase()]);
  if (tx) { await sleep(5000); await readDispute(); toast("Escrow withdrawn!"); }
}
window._withdraw = withdraw;

// ── 6b. CLAIM TIMEOUT ──

async function claimTimeout() {
  const id = document.getElementById("v-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  const tx = await write("claim_timeout", [id.toLowerCase()]);
  if (tx) { await sleep(5000); await readDispute(); toast("Timeout refund claimed!"); }
}
window._claimTimeout = claimTimeout;

// ── 6c. FINALIZE (settle after appeal window) ──

async function finalize() {
  const id = document.getElementById("v-id").value.trim();
  if (!id) { toast("Enter dispute ID", false); return; }
  const tx = await write("finalize", [id.toLowerCase()]);
  if (tx) { await sleep(5000); await readDispute(); toast("Escrow settled!"); }
}
window._finalize = finalize;

// ── 7. VIEW ALL DISPUTES ──

async function loadIds() {
  const ids = await read("get_dispute_ids");
  if (!ids) return;
  const list = document.getElementById("d-list");
  const arr = Array.isArray(ids) ? ids : [];
  if (!arr.length) { list.innerHTML = '<p style="color:#6b7280;">No disputes yet. Open one!</p>'; return; }
  list.innerHTML = arr.map(id => `<div class="dispute" onclick="document.getElementById('v-id').value='${id}';tab('resolve');readDispute();"><strong>${id}</strong></div>`).join("");
}

// ── Events ──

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
