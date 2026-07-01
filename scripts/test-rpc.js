#!/usr/bin/env node
// Plato Wallet — RPC Endpoint Health Check
// Tests every configured network's RPC URL directly (no extension needed).
// Usage: node scripts/test-rpc.js
// Requires Node 18+ (built-in fetch)

const NETWORKS = [
    { name: "Ethereum Mainnet", chainId: "1",     rpc: "https://ethereum.publicnode.com" },
    { name: "Polygon",          chainId: "137",    rpc: "https://polygon-bor-rpc.publicnode.com" },
    { name: "BNB Chain",        chainId: "56",     rpc: "https://bsc-dataseed.binance.org" },
    { name: "Arbitrum One",     chainId: "42161",  rpc: "https://arb1.arbitrum.io/rpc" },
    { name: "Base",             chainId: "8453",   rpc: "https://mainnet.base.org" },
];

const TIMEOUT_MS = 8000;

// ── ANSI colours ──────────────────────────────────────────────────────────────
const C = {
    reset:  "\x1b[0m",
    bold:   "\x1b[1m",
    dim:    "\x1b[2m",
    green:  "\x1b[32m",
    red:    "\x1b[31m",
    yellow: "\x1b[33m",
    cyan:   "\x1b[36m",
    white:  "\x1b[37m",
};

function ok(msg)   { console.log(`  ${C.green}OK${C.reset} ${msg}`); }
function fail(msg) { console.log(`  ${C.red}X${C.reset} ${msg}`); }
function warn(msg) { console.log(`  ${C.yellow}!${C.reset} ${msg}`); }
function info(msg) { console.log(`  ${C.dim}·${C.reset} ${msg}`); }

// ── JSON-RPC helper ────────────────────────────────────────────────────────────
async function call(rpcUrl, method, params = []) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(rpcUrl, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            signal:  controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.error) throw new Error(`RPC error ${json.error.code}: ${json.error.message}`);
        return json.result;
    } catch (e) {
        clearTimeout(timer);
        throw e;
    }
}

function hexToDecimal(hex) {
    return parseInt(hex, 16).toString();
}

// ── Per-network test suite ─────────────────────────────────────────────────────
async function testNetwork(network) {
    console.log(`\n${C.bold}${C.white}${network.name}${C.reset} ${C.dim}(chainId ${network.chainId})${C.reset}`);
    console.log(`  ${C.dim}${network.rpc}${C.reset}`);

    let passed = 0;
    let failed = 0;

    async function run(label, method, params, validate) {
        try {
            const result = await call(network.rpc, method, params);
            const detail = validate ? validate(result) : String(result);
            ok(`${label}: ${C.cyan}${detail}${C.reset}`);
            passed++;
        } catch (e) {
            fail(`${label}: ${e.message}`);
            failed++;
        }
    }

    // ── eth_chainId ──────────────────────────────────────────────────────────
    await run("eth_chainId", "eth_chainId", [], result => {
        const decimal = hexToDecimal(result);
        if (decimal !== network.chainId) throw new Error(`expected ${network.chainId}, got ${decimal}`);
        return `${result} (decimal: ${decimal}) OK matches config`;
    });

    // ── net_version ──────────────────────────────────────────────────────────
    await run("net_version", "net_version", [], result => {
        if (result !== network.chainId) throw new Error(`expected ${network.chainId}, got ${result}`);
        return `${result} OK matches chainId`;
    });

    // ── eth_blockNumber ──────────────────────────────────────────────────────
    await run("eth_blockNumber", "eth_blockNumber", [], result => {
        const block = hexToDecimal(result);
        if (parseInt(block) < 1) throw new Error("block number suspiciously low");
        return `block #${parseInt(block).toLocaleString()}`;
    });

    // ── eth_gasPrice ─────────────────────────────────────────────────────────
    await run("eth_gasPrice", "eth_gasPrice", [], result => {
        const gwei = (parseInt(result, 16) / 1e9).toFixed(2);
        return `${gwei} Gwei`;
    });

    // ── eth_getBalance (vitalik.eth) ─────────────────────────────────────────
    await run("eth_getBalance", "eth_getBalance", [
        "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "latest",
    ], result => {
        const eth = (parseInt(result, 16) / 1e18).toFixed(4);
        return `${eth} ETH`;
    });

    // ── eth_getTransactionCount ──────────────────────────────────────────────
    await run("eth_getTransactionCount", "eth_getTransactionCount", [
        "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "latest",
    ], result => `${parseInt(result, 16).toLocaleString()} txns`);

    // ── eth_call (USDC name on Ethereum only) ─────────────────────────────────
    if (network.chainId === "1") {
        await run("eth_call (USDC.name)", "eth_call", [
            {
                to:   "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
                data: "0x06fdde03", // name()
            },
            "latest",
        ], result => {
            // ABI-decode string result
            try {
                const hex = result.slice(2);
                const offset = parseInt(hex.slice(0, 64), 16) * 2;
                const len    = parseInt(hex.slice(offset, offset + 64), 16);
                const str    = Buffer.from(hex.slice(offset + 64, offset + 64 + len * 2), "hex").toString("utf8");
                return `"${str}"`;
            } catch { return result; }
        });
    }

    // ── eth_getBlockByNumber (latest) ────────────────────────────────────────
    await run("eth_getBlockByNumber", "eth_getBlockByNumber", ["latest", false], result => {
        if (!result || !result.number) throw new Error("no block returned");
        const ts = new Date(parseInt(result.timestamp, 16) * 1000);
        const age = Math.round((Date.now() - ts) / 1000);
        if (age > 120) throw new Error(`latest block is ${age}s old — RPC may be stale`);
        return `#${parseInt(result.number, 16)} (${age}s ago)`;
    });

    // ── Summary ───────────────────────────────────────────────────────────────
    const total = passed + failed;
    const color = failed === 0 ? C.green : failed < total / 2 ? C.yellow : C.red;
    console.log(`  ${color}${C.bold}${passed}/${total} passed${C.reset}`);

    return { passed, failed };
}

// ── Main ───────────────────────────────────────────────────────────────────────
async function main() {
    console.log(`\n${C.bold}${C.cyan}Plato Wallet — RPC Endpoint Health Check${C.reset}`);
    console.log(`${C.dim}${"─".repeat(48)}${C.reset}`);

    const results = [];

    for (const network of NETWORKS) {
        const r = await testNetwork(network);
        results.push({ name: network.name, ...r });
    }

    // ── Global summary ────────────────────────────────────────────────────────
    console.log(`\n${C.bold}Summary${C.reset}`);
    console.log(`${C.dim}${"─".repeat(48)}${C.reset}`);

    let totalPassed = 0;
    let totalFailed = 0;

    for (const r of results) {
        const status  = r.failed === 0 ? `${C.green}OK all pass${C.reset}` : `${C.red}X ${r.failed} fail${C.reset}`;
        const padding = " ".repeat(Math.max(0, 18 - r.name.length));
        console.log(`  ${r.name}${padding}${status}`);
        totalPassed += r.passed;
        totalFailed += r.failed;
    }

    const total = totalPassed + totalFailed;
    const color = totalFailed === 0 ? C.green : C.red;
    console.log(`\n  ${color}${C.bold}${totalPassed}/${total} total checks passed${C.reset}\n`);

    process.exit(totalFailed > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
