#!/usr/bin/env node
/**
 * Standalone Single-Wallet / Single-Proxy FLOP Inference & Voucher Earner
 * - Uses 1 proxy + 1 independent wallet (wallet.pem + config.json).
 * - Uses patched @flop-labs/sdk (optimisticOpen) + HTTPS RPC + verified live miners.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { setupSingleProxy } from './proxy_setup.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_FILE = path.join(__dirname, 'config.json');
const WALLET_FILE = path.join(__dirname, 'wallet.pem');
const INTENT_FILE = path.join(__dirname, 'intent.json');

const HTTPS_RPC = 'https://testnet.flop.network/';
const VOUCHER_INSTRUMENT = '0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee';
process.env.FLOP_RPC_TIMEOUT_MS = process.env.FLOP_RPC_TIMEOUT_MS || '120000';

const VERIFIED_MINERS = [
  { name: 'ada-02', miner: '5GeVBuys6RPFED34XjiF2brn4aE6Rphnxu6PVm5N25zysdWh', model: 'qwen/qwen3-14b', endpoint: 'https://ada-02.trenddddd.com' },
  { name: 'no202', miner: '5CD2biTNt2kaPhmg3YSf3rgq4b8Ma9P7RUBrHTafMzKi2NWq', model: 'qwen/qwen3-8b', endpoint: 'https://no202.flopnode202.shop' },
  { name: 'q4b-01', miner: '5GRRXhGwJHSU73uFDPHSiQHnZFk4yj7qG4a72NYScy5nLr1s', model: 'qwen/qwen3-4b', endpoint: 'https://q4b-01.trenddddd.com' },
  { name: 'div-02', miner: '5CURWY8CRR5EB7pfkGX7DcLgECKTVhaa9X7KP1fBtwL8Vn14', model: 'qwen/qwen3-14b', endpoint: 'https://div-02.trenddddd.com' }
];

const PROMPTS = [
  'Say hello in exactly one word.',
  'Reply with one word: Verified.',
  'Name one color in one word.'
];

async function main() {
  if (!fs.existsSync(CONFIG_FILE) || !fs.existsSync(WALLET_FILE)) {
    throw new Error('config.json or wallet.pem missing. Run ./setup.sh first.');
  }

  const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  setupSingleProxy(cfg.proxy);

  // Verify proxied IP via global fetch before touching chain
  const ipRes = await fetch('https://api64.ipify.org?format=json', { signal: AbortSignal.timeout(10000) });
  const ipJson = await ipRes.json();
  console.log(`[PROXY] Verified Node.js fetch() Egress IP: ${ipJson.ip}`);

  const { FlopClient } = await import('@flop-labs/sdk/dist/client.js');
  const { runDirectSession } = await import('@flop-labs/sdk/dist/compute-channel/direct-session.js');
  const { Keyring } = require('@polkadot/keyring');
  const { cryptoWaitReady } = require('@polkadot/util-crypto');

  await cryptoWaitReady();
  const wData = JSON.parse(fs.readFileSync(WALLET_FILE, 'utf8'));
  const pair = new Keyring({ type: 'ed25519', ss58Format: 42 }).addFromSeed(Buffer.from(wData.privateKey.d, 'base64url'));

  const client = await FlopClient.createWithKeypair(HTTPS_RPC, pair);
  const bal = Number(await client.getBalance());
  const escrowFlop = Number(process.argv[2] || 0.8);
  console.log(`[WALLET] ${pair.address} | Free: ${bal.toFixed(4)} FLOP`);

  if (bal < escrowFlop + 0.05) {
    console.log(`[SKIP] Balance (${bal.toFixed(4)} FLOP) below ${escrowFlop + 0.05} FLOP.`);
    await client.disconnect();
    return;
  }

  const maxFlop = BigInt(Math.floor(escrowFlop * 1000)) * 10n ** 15n;
  for (const target of VERIFIED_MINERS) {
    try {
      const probe = await fetch(`${target.endpoint}/session/info`, { signal: AbortSignal.timeout(6000) });
      if (probe.status !== 401 && probe.status !== 200) continue;
    } catch { continue; }

    console.log(`[INFER] Trying ${target.name} (${target.model}) with ${escrowFlop} FLOP...`);
    try {
      const res = await runDirectSession({
        api: client.api,
        signer: pair,
        miner: target.miner,
        model: target.model,
        prompt: PROMPTS[Math.floor(Math.random() * PROMPTS.length)],
        maxFlop,
        maxTokens: 16,
        maxDurationSeconds: 1200,
        via: 'force',
        endpoint: target.endpoint,
        onPrepared: async (intent) => {
          fs.writeFileSync(INTENT_FILE, JSON.stringify(intent, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2), { mode: 0o600 });
        }
      });
      if (fs.existsSync(INTENT_FILE)) fs.unlinkSync(INTENT_FILE);

      let voucher = '0';
      if (client.api.query.assets?.account) {
        const v = await client.api.query.assets.account(VOUCHER_INSTRUMENT, pair.address);
        if (v.isSome) voucher = v.unwrap().balance.toString();
      }
      console.log(`[SETTLED] Miner=${target.name} | SettleTx=${res.settleTx} | Voucher=${voucher} | Reply=${(res.reply || '').slice(0, 80)}`);
      break;
    } catch (e) {
      console.error(`[FAIL] ${target.name}: ${e.message || e}`);
      if (fs.existsSync(INTENT_FILE)) fs.unlinkSync(INTENT_FILE);
    }
  }

  await client.disconnect();
}

main().catch(err => {
  console.error('ERROR:', err.message || err);
  process.exit(1);
});
