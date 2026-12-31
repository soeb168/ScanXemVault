import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import type {
  ChartPoint,
  DataSourceMode,
  NemAccountDetail,
  NemAccountSummary,
  NemBlock,
  NemNodeInfo,
  NemTransaction,
  NetworkStats,
  NodeSourceSummary,
  NodesResponse,
  TransactionKind,
} from './src/types/explorer.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const NEM_GENESIS_EPOCH_MS = Date.UTC(2015, 2, 29, 0, 6, 25); // 2015-03-29T00:06:25Z

interface ConfiguredNodeMeta {
  id: string;
  name: string;
  url: string;
  host: string;
  protocol: 'HTTPS' | 'HTTP' | 'LOCAL';
  region: string;
  role: string;
  sourceLabel?: string;
  sourceUrl?: string;
  version?: string | null;
  nodeReportedName?: string | null;
  uptime?: string | null;
}

const LOCAL_FALLBACK_NODE: ConfiguredNodeMeta = {
  id: 'local-stream',
  name: 'Aliran Lokal Real-Time NemScan Vault (Cadangan Internal)',
  url: 'local://nemscan-vault-stream',
  host: 'localhost (mesin server internal)',
  protocol: 'LOCAL',
  region: 'Lokal / Internal',
  role: 'Fallback Real-Time',
  sourceLabel: 'Mesin Internal NemScan Vault',
  sourceUrl: 'local://nemscan-vault-stream',
};

const NEMNODES_DIRECTORY_URL = 'https://nemnodes.org/nodes/';

function parseSafeNodeUrl(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function isSafePublicHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.local') || h.includes(':')) return false;
  if (!/^[a-z0-9.-]+$/.test(h)) return false;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    ) {
      return false;
    }
  }
  return true;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const CUSTOM_NODE_URL = parseSafeNodeUrl(process.env.NEM_NODE_URL);

const DEFAULT_PUBLIC_NODES: ConfiguredNodeMeta[] = [
  {
    id: 'nem09-https',
    name: 'nem09.symbol-node.com (HTTPS)',
    url: 'https://nem09.symbol-node.com:7891',
    host: 'nem09.symbol-node.com:7891',
    protocol: 'HTTPS',
    region: 'Japan',
    role: 'Supernode HTTPS',
    sourceLabel: 'nemnodes.org + HTTPS Mainnet',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'nem08-https',
    name: 'nem08.symbol-node.com (HTTPS)',
    url: 'https://nem08.symbol-node.com:7891',
    host: 'nem08.symbol-node.com:7891',
    protocol: 'HTTPS',
    region: 'Japan',
    role: 'Supernode HTTPS',
    sourceLabel: 'nemnodes.org + HTTPS Mainnet',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'nem10-https',
    name: 'nem10.symbol-node.com (HTTPS)',
    url: 'https://nem10.symbol-node.com:7891',
    host: 'nem10.symbol-node.com:7891',
    protocol: 'HTTPS',
    region: 'Japan',
    role: 'Supernode HTTPS',
    sourceLabel: 'nemnodes.org + HTTPS Mainnet',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'siobeef-https',
    name: 'siobeef (HTTPS)',
    url: 'https://siobeef.tsvr.net:7891',
    host: 'siobeef.tsvr.net:7891',
    protocol: 'HTTPS',
    region: 'Japan',
    role: 'Supernode HTTPS',
    sourceLabel: 'nemnodes.org + HTTPS Mainnet',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'bigalice3-https',
    name: 'NEM NIS1 Mainnet — BigAlice 3 (HTTPS Aman)',
    url: 'https://bigalice3.nem.ninja:7891',
    host: 'bigalice3.nem.ninja:7891',
    protocol: 'HTTPS',
    region: 'Global · Foundation',
    role: 'Seed Utama',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nem.io',
  },
  {
    id: 'bigalice3-http',
    name: 'NEM NIS1 Mainnet — BigAlice 3 (HTTP NIS)',
    url: 'http://bigalice3.nem.ninja:7890',
    host: 'bigalice3.nem.ninja:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Cadangan',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nem.io',
  },
  {
    id: 'hugealice3-http',
    name: 'NEM NIS1 Mainnet — HugeAlice 3 (NALICE3)',
    url: 'http://hugealice3.nem.ninja:7890',
    host: 'hugealice3.nem.ninja:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Arsip Utama',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'hugealice2-http',
    name: 'NEM NIS1 Mainnet — HugeAlice 2 (NALICE2)',
    url: 'http://176.9.68.110:7890',
    host: '176.9.68.110:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Arsip',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'hugealice4-http',
    name: 'NEM NIS1 Mainnet — HugeAlice 4 (NALICE4)',
    url: 'http://199.217.118.114:7890',
    host: '199.217.118.114:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Arsip',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'alice5-http',
    name: 'NEM NIS1 Mainnet — Alice 5 (NALICE5)',
    url: 'http://108.61.182.27:7890',
    host: '108.61.182.27:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Publik',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'alice6-http',
    name: 'NEM NIS1 Mainnet — Alice 6 (NALICE6)',
    url: 'http://108.61.168.86:7890',
    host: '108.61.168.86:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Publik',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'alice7-http',
    name: 'NEM NIS1 Mainnet — Alice 7 (NALICE7)',
    url: 'http://104.238.161.61:7890',
    host: '104.238.161.61:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Publik',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'bigalice-original',
    name: 'NEM NIS1 Mainnet — BigAlice Original (NCBIGALIC)',
    url: 'http://162.55.15.6:7890',
    host: '162.55.15.6:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Publik',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nemnodes.org/nodes/',
  },
  {
    id: 'alice3-http',
    name: 'NEM NIS1 Mainnet — Alice 3 (Foundation)',
    url: 'http://alice3.nem.ninja:7890',
    host: 'alice3.nem.ninja:7890',
    protocol: 'HTTP',
    region: 'Global · Foundation',
    role: 'Seed Publik',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nem.io',
  },
  {
    id: 'go-nem-ninja',
    name: 'NEM NIS1 Mainnet — Go NEM Ninja Gateway',
    url: 'http://go.nem.ninja:7890',
    host: 'go.nem.ninja:7890',
    protocol: 'HTTP',
    region: 'Global · Gateway',
    role: 'Gateway Publik',
    sourceLabel: 'Seed Resmi Foundation',
    sourceUrl: 'https://nem.io',
  },
];

const CONFIGURED_NODES: ConfiguredNodeMeta[] = (() => {
  const list: ConfiguredNodeMeta[] = [];
  if (CUSTOM_NODE_URL) {
    const parsed = new URL(CUSTOM_NODE_URL);
    list.push({
      id: 'custom-env',
      name: `NEM NIS1 Node Kustom — ${parsed.host} (NEM_NODE_URL)`,
      url: CUSTOM_NODE_URL,
      host: parsed.host,
      protocol: parsed.protocol === 'https:' ? 'HTTPS' : 'HTTP',
      region: 'Kustom (ENV)',
      role: 'Node Utama Kustom',
      sourceLabel: 'Variabel Lingkungan (NEM_NODE_URL)',
      sourceUrl: CUSTOM_NODE_URL,
    });
  }
  for (const node of DEFAULT_PUBLIC_NODES) {
    if (!list.some((item) => item.url === node.url)) {
      list.push(node);
    }
  }
  return list;
})();

const PUBLIC_NODES = CONFIGURED_NODES.map((n) => n.url);
const discoveredNodesByUrl = new Map<string, ConfiguredNodeMeta>();

function getNodeDisplayName(url: string): string {
  const configured = CONFIGURED_NODES.find((n) => n.url === url);
  if (configured) return configured.name;
  const discovered = discoveredNodesByUrl.get(url);
  if (discovered) return discovered.name;
  return LOCAL_FALLBACK_NODE.name;
}

const COFFEE_ADDRESS =
  process.env.COFFEE_XEM_ADDRESS || 'NB2XEM7KOPISUPPORT2026NEMSCANINDONESIA9Q';

// Named well-known ecosystem labels for realistic readability
const KNOWN_ACCOUNTS: Array<{ address: string; label?: string; balance: number }> = [
  { address: 'NBZMQO7ZPBYNBDUR7F75MAKA2S3DHDCIFG775N3D', label: 'Binance Hot Wallet', balance: 128_450_220 },
  { address: 'NAGJG3QFWYZ37LMI7IQPSGQNYADGSJCEJ3G53Q5Y', label: 'Upbit NEM Vault', balance: 94_120_840 },
  { address: 'ND2JRPQIWXHKAA26INVGA7SREEUMX5QAI6VU7HNR', label: 'Gate.io Exchange', balance: 42_390_510 },
  { address: 'NCZSJHLTIMESERVBVKOW6US64YDZG2PFGQCSV23J', label: 'NEM Time Service', balance: 1_240_000 },
  { address: 'NCOQ6M4K7M2Z4S2G6Y7L3W5N9P8X2V4R6T7Q3F8K', label: 'Supernode Jakarta #01', balance: 3_420_880 },
  { address: 'ND7K2P9Q4R8T6W3Y5Z7A2C4E6G8H9J2K3M4N5P6Q', label: 'Supernode Surabaya #02', balance: 3_110_420 },
  { address: 'NA4M6P8R2T4V6X8Z2B4D6F8H2J4L6N8Q2S4U6W8Y', label: 'Komunitas NEM ID', balance: 842_150 },
  { address: 'NB7Q9S2U4W6Y8A3C5E7G9J2L4N6P8R3T5V7X9Z2B', label: 'Validator Nusantara', balance: 4_590_310 },
  { address: 'NC3D5F7H9J2L4N6P8R3T5V7X9Z2B4D6F8H2J4L6N', label: 'NEM Foundation Treasury', balance: 18_750_000 },
  { address: 'ND8X2Z4B6D8F2H4J6L8N2P4R6T8V2X4Z6B8D2F4H', label: 'Indodax Hot Wallet', balance: 29_610_445 },
  { address: 'NA9W3Y5A7C9E3G5J7L9N3P5R7T9V3X5Z7B9D3F5H', label: 'Dompet Pribadi A', balance: 145_220 },
  { address: 'NB5K7M9P3R5T7V9X3Z5B7D9F3H5J7L9N3P5R7T9V', label: 'Merchant Kopi Kripto', balance: 68_490 },
  { address: 'NC6L8N2P4R6T8V2X4Z6B8D2F4H6J8L2N4P6R8T2V', label: 'Node Singapore SG-04', balance: 5_215_900 },
  { address: 'ND4J6L8N2P4R6T8V2X4Z6B8D2F4H6J8L2N4P6R8T', label: 'Staking Pool Asia', balance: 11_320_760 },
];

const SAMPLE_MESSAGES = [
  'Pembayaran invoice #2048',
  'Transfer likuiditas node',
  'Donasi server komunitas',
  'Setoran harian pool',
  'Pengiriman aset XEM',
  'Traktir kopi pengembang',
  'Pembaruan delegasi harvest',
  'Pembelian mosaik koleksi',
  'Settlement antar dompet',
  '',
  '',
  '',
];

const SAMPLE_MOSAICS = [
  'nem:xem',
  'idn:rupiah-note',
  'kopi:roast-token',
  'dimcoin:dim',
  'xarcade:xar',
  'nusantara:badge',
];

function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function deterministicHex(seed: string, length = 64): string {
  const hash = crypto.createHash('sha256').update(seed).digest('hex');
  return hash.slice(0, length);
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function classifyTransaction(typeCode: number, hasMosaic?: boolean): TransactionKind {
  if (hasMosaic) return 'mosaic';
  if (typeCode === 2049) return 'importance';
  if (typeCode === 4097 || typeCode === 4100 || typeCode === 4098) return 'multisig';
  if (typeCode === 8193) return 'namespace';
  if (typeCode === 16385 || typeCode === 16386) return 'mosaic';
  return 'transfer';
}

function formatNemTimestamp(rawSecSinceGenesis: number): number {
  return NEM_GENESIS_EPOCH_MS + rawSecSinceGenesis * 1000;
}

function derivePseudoAddress(publicKey: string): string {
  const digest = crypto.createHash('sha256').update(publicKey).digest('hex').toUpperCase();
  const base32Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let out = 'N';
  for (let i = 0; i < 39; i++) {
    const code = parseInt(digest.slice((i * 2) % digest.length, ((i * 2) % digest.length) + 2), 16);
    out += base32Chars[code % base32Chars.length];
  }
  return out;
}

// ---------------------------------------------------------------------------
// In-Memory State (backed by live public node when reachable, or local stream)
// ---------------------------------------------------------------------------
let sourceMode: DataSourceMode = 'simulated-stream';
let activeNodeUrl = 'Aliran Lokal Real-Time';
let blocks: NemBlock[] = [];
const blockByHeight = new Map<number, NemBlock>();
const txByHash = new Map<string, NemTransaction>();
const accountMap = new Map<string, NemAccountSummary>();
let currentHeight = 5_148_290;
let currentDifficulty = 148_500_000_000_000;
let lastUpdated = Date.now();
let unconfirmedCount = 2;

// Connected SSE clients
const sseClients = new Set<Response>();

function broadcastEvent(event: string, payload: unknown): void {
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(message);
    } catch {
      sseClients.delete(client);
    }
  }
}

function upsertAccount(address: string, timestamp: number, label?: string): NemAccountSummary {
  const existing = accountMap.get(address);
  if (existing) {
    existing.lastActive = Math.max(existing.lastActive, timestamp);
    return existing;
  }
  const preset = KNOWN_ACCOUNTS.find((a) => a.address === address);
  const summary: NemAccountSummary = {
    address,
    label: label ?? preset?.label,
    balanceXem: preset ? preset.balance : randomInt(12_000, 950_000),
    vestedBalanceXem: preset ? Math.round(preset.balance * 0.72) : randomInt(5_000, 600_000),
    importance: preset
      ? Number(((preset.balance / 900_000_000) * 1.4).toFixed(4))
      : Number((Math.random() * 0.045 + 0.002).toFixed(4)),
    harvestedBlocks: 0,
    txCount: 0,
    lastActive: timestamp,
  };
  accountMap.set(address, summary);
  return summary;
}

function seedKnownAccounts(): void {
  const now = Date.now();
  for (const acct of KNOWN_ACCOUNTS) {
    upsertAccount(acct.address, now - randomInt(60_000, 3_600_000), acct.label);
  }
}

function createSimulatedTransaction(height: number, blockTs: number, idx: number): NemTransaction {
  const senderEntry = pick(KNOWN_ACCOUNTS);
  let recipientEntry = pick(KNOWN_ACCOUNTS);
  if (recipientEntry.address === senderEntry.address) {
    recipientEntry = KNOWN_ACCOUNTS[(KNOWN_ACCOUNTS.indexOf(senderEntry) + 1) % KNOWN_ACCOUNTS.length];
  }

  const roll = Math.random();
  let kind: TransactionKind = 'transfer';
  let typeCode = 257;
  let mosaicName: string | undefined;
  let mosaicQuantity: number | undefined;
  let amountXem = 0;
  let feeXem = 0.05;

  if (roll < 0.62) {
    kind = 'transfer';
    typeCode = 257;
    amountXem =
      Math.random() < 0.25
        ? Number((Math.random() * 85_000 + 5_000).toFixed(2))
        : Number((Math.random() * 2_400 + 15).toFixed(2));
    feeXem = Number((Math.min(1.25, Math.max(0.05, Math.floor(amountXem / 10_000) * 0.05 + 0.05))).toFixed(4));
  } else if (roll < 0.78) {
    kind = 'mosaic';
    typeCode = 16386;
    mosaicName = pick(SAMPLE_MOSAICS);
    mosaicQuantity = randomInt(10, 50_000);
    amountXem = Number((Math.random() * 120 + 1).toFixed(2));
    feeXem = 0.15;
  } else if (roll < 0.89) {
    kind = 'multisig';
    typeCode = 4100;
    amountXem = Number((Math.random() * 18_500 + 250).toFixed(2));
    feeXem = 0.2;
  } else if (roll < 0.96) {
    kind = 'importance';
    typeCode = 2049;
    amountXem = 0;
    feeXem = 0.15;
  } else {
    kind = 'namespace';
    typeCode = 8193;
    amountXem = 100;
    feeXem = 0.15;
  }

  const msg = pick(SAMPLE_MESSAGES);
  const hash = deterministicHex(`${height}-${idx}-${blockTs}-${Math.random()}`);
  const senderPublicKey = deterministicHex(`pub-${senderEntry.address}`);

  const tx: NemTransaction = {
    hash,
    height,
    status: 'confirmed',
    kind,
    typeCode,
    timestamp: blockTs - randomInt(1_000, 14_000),
    deadline: blockTs + 86_400_000,
    sender: senderEntry.address,
    senderPublicKey,
    recipient: recipientEntry.address,
    amountXem,
    feeXem,
    message: msg || undefined,
    messageType: msg ? (Math.random() < 0.15 ? 'encrypted' : 'plain') : undefined,
    mosaicName,
    mosaicQuantity,
    confirmations: 1,
  };

  const sAcct = upsertAccount(tx.sender, tx.timestamp);
  const rAcct = upsertAccount(tx.recipient, tx.timestamp);
  sAcct.txCount += 1;
  rAcct.txCount += 1;
  if (amountXem > 0) {
    sAcct.balanceXem = Math.max(0, Number((sAcct.balanceXem - amountXem - feeXem).toFixed(2)));
    rAcct.balanceXem = Number((rAcct.balanceXem + amountXem).toFixed(2));
  }

  return tx;
}

function createSimulatedBlock(height: number, timestamp: number, previousHash: string): NemBlock {
  const harvesterEntry = pick(KNOWN_ACCOUNTS.filter((a) => a.balance > 800_000));
  const txCount = randomInt(2, 7);
  const txs: NemTransaction[] = [];
  let totalVolumeXem = 0;
  let totalFeeXem = 0;

  for (let i = 0; i < txCount; i++) {
    const tx = createSimulatedTransaction(height, timestamp, i);
    txs.push(tx);
    totalVolumeXem += tx.amountXem;
    totalFeeXem += tx.feeXem;
    txByHash.set(tx.hash, tx);
  }

  const difficultyDelta = randomInt(-4_500_000_000_000, 4_800_000_000_000);
  currentDifficulty = Math.max(95_000_000_000_000, currentDifficulty + difficultyDelta);

  const hash = deterministicHex(`block-${height}-${timestamp}-${previousHash}`);
  const harvesterPublicKey = deterministicHex(`pub-${harvesterEntry.address}`);

  const block: NemBlock = {
    height,
    hash,
    previousBlockHash: previousHash,
    timestamp,
    harvester: harvesterEntry.address,
    harvesterPublicKey,
    difficulty: currentDifficulty,
    txCount: txs.length,
    totalVolumeXem: Number(totalVolumeXem.toFixed(2)),
    totalFeeXem: Number(totalFeeXem.toFixed(4)),
    blockRewardXem: Number(totalFeeXem.toFixed(4)),
    sizeBytes: 320 + txs.length * 418 + randomInt(10, 120),
    version: 1744830465,
    signature: randomHex(64),
    transactions: txs,
  };

  const hAcct = upsertAccount(block.harvester, timestamp);
  hAcct.harvestedBlocks += 1;

  return block;
}

function refreshConfirmations(): void {
  const topHeight = blocks[0]?.height ?? currentHeight;
  for (const tx of txByHash.values()) {
    tx.confirmations = Math.max(1, topHeight - tx.height + 1);
  }
}

function initializeSimulatedChain(): void {
  blocks = [];
  blockByHeight.clear();
  txByHash.clear();
  accountMap.clear();
  seedKnownAccounts();

  const initialCount = 24;
  const now = Date.now();
  let prevHash = deterministicHex('genesis-anchor-seed');

  const startHeight = currentHeight - initialCount + 1;
  for (let i = 0; i < initialCount; i++) {
    const h = startHeight + i;
    const ts = now - (initialCount - 1 - i) * 18_000;
    const block = createSimulatedBlock(h, ts, prevHash);
    prevHash = block.hash;
    blocks.unshift(block);
    blockByHeight.set(h, block);
  }
  currentHeight = blocks[0].height;
  refreshConfirmations();
  lastUpdated = Date.now();
  sourceMode = 'simulated-stream';
  activeNodeUrl = 'Aliran Lokal Real-Time';
}

function appendSimulatedBlock(): NemBlock {
  const prev = blocks[0];
  const nextHeight = (prev?.height ?? currentHeight) + 1;
  const nextBlock = createSimulatedBlock(nextHeight, Date.now(), prev?.hash ?? deterministicHex('prev'));
  blocks.unshift(nextBlock);
  blockByHeight.set(nextHeight, nextBlock);
  if (blocks.length > 60) {
    const removed = blocks.pop();
    if (removed) {
      blockByHeight.delete(removed.height);
    }
  }
  currentHeight = nextHeight;
  unconfirmedCount = randomInt(0, 5);
  refreshConfirmations();
  lastUpdated = Date.now();
  return nextBlock;
}

// ---------------------------------------------------------------------------
// Live NEM NIS1 Public Node Connector (with graceful timeout fallback)
// ---------------------------------------------------------------------------
async function fetchJsonWithTimeout(url: string, init?: RequestInit, timeoutMs = 2500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

interface RawNisTxData {
  amount?: number;
  fee?: number;
  timeStamp?: number;
  deadline?: number;
  recipient?: string;
  signer?: string;
  type?: number;
  mosaics?: Array<{ mosaicId?: { namespaceId?: string; name?: string }; quantity?: number }>;
  message?: { type?: number; payload?: string };
  otherTrans?: RawNisTxData;
}

interface RawNisTxWrapper {
  meta?: {
    hash?: { data?: string };
    innerHash?: { data?: string };
    height?: number;
  };
  transaction?: RawNisTxData;
}

interface RawNisBlock {
  height: number;
  timeStamp: number;
  difficulty?: number;
  prevBlockHash?: { data?: string };
  previousBlockHash?: { data?: string };
  signer?: string;
  signature?: string;
  version?: number;
  transactions?: RawNisTxWrapper[];
}

interface RawNisAccountInfo {
  account?: {
    address?: string;
    balance?: number;
    vestedBalance?: number;
    importance?: number;
    harvestedBlocks?: number;
    publicKey?: string;
  };
}

let liveTransactions: NemTransaction[] = [];

function decodeHexMessage(payload?: string, type?: number): string | undefined {
  if (!payload) return undefined;
  if (type === 2) return '[Pesan Terenkripsi]';
  try {
    const buf = Buffer.from(payload, 'hex');
    const text = buf.toString('utf8').replace(/[^\x20-\x7E\u00A0-\u024F]/g, '').trim();
    return text || undefined;
  } catch {
    return undefined;
  }
}

function mapRawNisTx(wrap: RawNisTxWrapper, fallbackHeight: number, idx: number): NemTransaction {
  const outer = wrap.transaction ?? {};
  const inner = outer.otherTrans;
  const tx = inner ?? outer;
  const hash =
    wrap.meta?.hash?.data ||
    wrap.meta?.innerHash?.data ||
    deterministicHex(`tx-${fallbackHeight}-${idx}-${outer.timeStamp ?? ''}`);
  const height = wrap.meta?.height ?? fallbackHeight;
  const amountXem = Number(((tx.amount ?? 0) / 1_000_000).toFixed(6));
  const feeXem = Number((((outer.fee ?? 0) + (inner?.fee ?? 0)) / 1_000_000).toFixed(6));
  const hasMosaic = Boolean(tx.mosaics && tx.mosaics.length > 0);
  const firstMosaic = hasMosaic ? tx.mosaics?.[0] : undefined;
  const senderPub = tx.signer || outer.signer || '';
  const sender = senderPub ? derivePseudoAddress(senderPub) : 'N/A';
  const recipient = tx.recipient || 'N/A';

  const item: NemTransaction = {
    hash,
    height,
    status: 'confirmed',
    kind: inner ? 'multisig' : classifyTransaction(tx.type ?? 257, hasMosaic),
    typeCode: outer.type ?? tx.type ?? 257,
    timestamp: formatNemTimestamp(tx.timeStamp ?? outer.timeStamp ?? 0),
    deadline: formatNemTimestamp(tx.deadline ?? outer.deadline ?? (tx.timeStamp ?? 0) + 3600),
    sender,
    senderPublicKey: senderPub,
    recipient,
    amountXem,
    feeXem,
    message: decodeHexMessage(tx.message?.payload, tx.message?.type),
    messageType: tx.message?.type === 2 ? 'encrypted' : tx.message?.payload ? 'plain' : undefined,
    mosaicName: firstMosaic?.mosaicId
      ? `${firstMosaic.mosaicId.namespaceId}:${firstMosaic.mosaicId.name}`
      : undefined,
    mosaicQuantity: firstMosaic?.quantity,
    confirmations: Math.max(1, currentHeight - height + 1),
    raw: outer as unknown as Record<string, unknown>,
  };

  txByHash.set(hash, item);
  upsertAccount(sender, item.timestamp).txCount += 1;
  upsertAccount(recipient, item.timestamp).txCount += 1;
  return item;
}

function mapRawNisBlock(raw: RawNisBlock): NemBlock {
  const ts = formatNemTimestamp(raw.timeStamp || 0);
  const harvesterPub = raw.signer || '';
  const harvester = harvesterPub ? derivePseudoAddress(harvesterPub) : 'N/A';
  const prevHash =
    raw.prevBlockHash?.data ||
    raw.previousBlockHash?.data ||
    deterministicHex(`prev-${raw.height}`);

  const mappedTxs: NemTransaction[] = (raw.transactions ?? []).map((wrap, idx) =>
    mapRawNisTx(wrap, raw.height, idx),
  );

  const totalVolumeXem = Number(mappedTxs.reduce((acc, t) => acc + t.amountXem, 0).toFixed(4));
  const totalFeeXem = Number(mappedTxs.reduce((acc, t) => acc + t.feeXem, 0).toFixed(4));
  const block: NemBlock = {
    height: raw.height,
    hash: deterministicHex(`${raw.height}-${raw.signature ?? ''}-${prevHash}`),
    previousBlockHash: prevHash,
    timestamp: ts,
    harvester,
    harvesterPublicKey: harvesterPub,
    difficulty: raw.difficulty ?? 0,
    txCount: mappedTxs.length,
    totalVolumeXem,
    totalFeeXem,
    blockRewardXem: totalFeeXem,
    sizeBytes: JSON.stringify(raw).length,
    version: raw.version ?? 1744830465,
    signature: raw.signature ?? '',
    transactions: mappedTxs,
  };
  upsertAccount(harvester, ts).harvestedBlocks += 1;
  return block;
}

async function fetchLiveAccountTransfers(nodeUrl: string): Promise<NemTransaction[]> {
  const seedAddresses = [
    'NBZMQO7ZPBYNBDUR7F75MAKA2S3DHDCIFG775N3D', // Binance Hot Wallet
    'NAGJG3QFWYZ37LMI7IQPSGQNYADGSJCEJ3G53Q5Y', // Upbit NEM Vault
    'ND2JRPQIWXHKAA26INVGA7SREEUMX5QAI6VU7HNR', // Gate.io Exchange
    'NCZSJHLTIMESERVBVKOW6US64YDZG2PFGQCSV23J', // NEM Time Service
  ];
  const collected = new Map<string, NemTransaction>();

  await Promise.all(
    seedAddresses.map(async (address) => {
      try {
        const acctResp = (await fetchJsonWithTimeout(
          `${nodeUrl}/account/get?address=${address}`,
          undefined,
          2500,
        )) as RawNisAccountInfo;
        if (acctResp?.account) {
          const existing = upsertAccount(address, Date.now());
          existing.balanceXem = Number(((acctResp.account.balance ?? 0) / 1_000_000).toFixed(2));
          existing.vestedBalanceXem = Number(
            ((acctResp.account.vestedBalance ?? 0) / 1_000_000).toFixed(2),
          );
          existing.importance = Number(((acctResp.account.importance ?? 0) * 100).toFixed(4));
          existing.harvestedBlocks = acctResp.account.harvestedBlocks ?? existing.harvestedBlocks;
        }
      } catch {
        // Ignore single account fetch error
      }

      try {
        const resp = (await fetchJsonWithTimeout(
          `${nodeUrl}/account/transfers/all?address=${address}`,
          undefined,
          3000,
        )) as { data?: RawNisTxWrapper[] };
        for (const [idx, wrap] of (resp?.data ?? []).entries()) {
          const tx = mapRawNisTx(wrap, wrap.meta?.height ?? currentHeight, idx);
          collected.set(tx.hash, tx);
        }
      } catch {
        // Ignore single transfer history fetch error
      }
    }),
  );

  return Array.from(collected.values()).sort(
    (a, b) => b.height - a.height || b.timestamp - a.timestamp,
  );
}

async function tryConnectPublicNode(preferredUrl?: string): Promise<boolean> {
  let candidates: string[];
  if (preferredUrl) {
    candidates = [preferredUrl];
  } else {
    // Probe all configured nodes in parallel and try the fastest online ones first
    const probed = await Promise.all(
      PUBLIC_NODES.map(async (url) => {
        const start = Date.now();
        try {
          const resp = (await fetchJsonWithTimeout(`${url}/chain/height`, undefined, 1800)) as {
            height?: number;
          };
          if (typeof resp?.height === 'number' && resp.height > 0) {
            return { url, latencyMs: Date.now() - start };
          }
        } catch {
          // Ignore unreachable node during latency ranking
        }
        return null;
      }),
    );
    candidates = probed
      .filter((item): item is { url: string; latencyMs: number } => item !== null)
      .sort((a, b) => a.latencyMs - b.latencyMs)
      .map((item) => item.url);
  }
  for (const nodeUrl of candidates) {
    try {
      const heightResp = (await fetchJsonWithTimeout(`${nodeUrl}/chain/height`, undefined, 2200)) as {
        height?: number;
      };
      if (typeof heightResp?.height !== 'number' || heightResp.height <= 0) continue;

      const topHeight = heightResp.height;
      currentHeight = topHeight;
      const fetched: NemBlock[] = [];
      const count = 16;
      for (let i = 0; i < count; i++) {
        const h = topHeight - i;
        if (h <= 0) break;
        const rawBlock = (await fetchJsonWithTimeout(
          `${nodeUrl}/block/at/public`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ height: h }),
          },
          2200,
        )) as RawNisBlock;
        if (rawBlock && typeof rawBlock.height === 'number') {
          fetched.push(mapRawNisBlock(rawBlock));
        }
      }

      if (fetched.length > 0) {
        blocks = fetched;
        blockByHeight.clear();
        for (const b of blocks) blockByHeight.set(b.height, b);
        currentHeight = topHeight;
        currentDifficulty = blocks[0].difficulty || 0;
        sourceMode = 'live-node';
        activeNodeUrl = nodeUrl;

        // Fetch real mainnet transaction history so Penjelajah Transaksi is always rich
        const historicalTxs = await fetchLiveAccountTransfers(nodeUrl);
        liveTransactions = historicalTxs;

        // Also update unconfirmed count from active wallet if available
        try {
          const unc = (await fetchJsonWithTimeout(
            `${nodeUrl}/account/unconfirmedTransactions?address=NBZMQO7ZPBYNBDUR7F75MAKA2S3DHDCIFG775N3D`,
            undefined,
            1800,
          )) as { data?: unknown[] };
          unconfirmedCount = Array.isArray(unc?.data) ? unc.data.length : 0;
        } catch {
          unconfirmedCount = 0;
        }

        refreshConfirmations();
        lastUpdated = Date.now();
        cachedNodeScan = null;
        return true;
      }
    } catch {
      // Node unreachable from this environment; try next
    }
  }
  return false;
}

interface RawNisNodeInfo {
  identity?: { name?: string };
  metaData?: { version?: string; application?: string };
}

interface RawNisPeerEntry {
  identity?: { name?: string };
  endpoint?: { protocol?: string; port?: number; host?: string };
  metaData?: { version?: string };
}

let cachedNodeScan: { data: NodesResponse; at: number } | null = null;

async function fetchTextWithTimeout(url: string, timeoutMs = 4500): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function discoverFromNemNodesOrg(): Promise<{ nodes: ConfiguredNodeMeta[]; ok: boolean }> {
  try {
    const html = await fetchTextWithTimeout(NEMNODES_DIRECTORY_URL, 5000);
    const rows = html.match(/<tr[^>]*class="d[01]"[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
    const results: ConfiguredNodeMeta[] = [];

    for (const row of rows) {
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
      if (cells.length < 11) continue;

      const rawHost = stripHtmlTags(cells[1]).toLowerCase();
      const rawPort = Number(stripHtmlTags(cells[2]));
      const rawName = stripHtmlTags(cells[5]);
      const rawVersion = stripHtmlTags(cells[6]);
      const rawRegion = stripHtmlTags(cells[9]);
      const rawUptime = stripHtmlTags(cells[10]);
      const heightCellHtml = cells[11] ?? '';

      if (!isSafePublicHost(rawHost)) continue;
      if (rawPort !== 7890 && rawPort !== 7891) continue;

      const hasHttps = /https:\/\/[^"']*?:7891/i.test(heightCellHtml);
      const isSupernode = row.includes('class="snode"');

      const httpUrl = `http://${rawHost}:${rawPort}`;
      const displayName = rawName ? rawName : rawHost;
      results.push({
        id: `nemnodes-${rawHost}-${rawPort}`,
        name: displayName,
        url: httpUrl,
        host: `${rawHost}:${rawPort}`,
        protocol: rawPort === 7891 ? 'HTTPS' : 'HTTP',
        region: rawRegion || 'Global',
        role: isSupernode ? 'Supernode Publik' : 'Node Publik NIS1',
        sourceLabel: 'nemnodes.org',
        sourceUrl: NEMNODES_DIRECTORY_URL,
        version: rawVersion || null,
        nodeReportedName: rawName || null,
        uptime: rawUptime || null,
      });

      if (hasHttps) {
        const httpsUrl = `https://${rawHost}:7891`;
        results.push({
          id: `nemnodes-${rawHost}-7891`,
          name: `${displayName} (HTTPS)`,
          url: httpsUrl,
          host: `${rawHost}:7891`,
          protocol: 'HTTPS',
          region: rawRegion || 'Global',
          role: isSupernode ? 'Supernode HTTPS' : 'Node Publik HTTPS',
          sourceLabel: 'nemnodes.org',
          sourceUrl: NEMNODES_DIRECTORY_URL,
          version: rawVersion || null,
          nodeReportedName: rawName || null,
          uptime: rawUptime || null,
        });
      }
    }

    return { nodes: results, ok: results.length > 0 };
  } catch {
    return { nodes: [], ok: false };
  }
}

async function discoverFromNisPeerLists(): Promise<{ nodes: ConfiguredNodeMeta[]; ok: boolean }> {
  const seeds = ['http://hugealice3.nem.ninja:7890', 'http://176.9.68.110:7890'];
  const collected: ConfiguredNodeMeta[] = [];
  let anyOk = false;

  await Promise.all(
    seeds.map(async (seed) => {
      try {
        const resp = (await fetchJsonWithTimeout(
          `${seed}/node/peer-list/reachable`,
          undefined,
          3500,
        )) as { data?: RawNisPeerEntry[] };
        if (!Array.isArray(resp?.data)) return;
        anyOk = true;
        for (const peer of resp.data) {
          const host = peer?.endpoint?.host?.trim().toLowerCase();
          const port = peer?.endpoint?.port;
          const proto = peer?.endpoint?.protocol?.toLowerCase() === 'https' ? 'https' : 'http';
          if (!host || !isSafePublicHost(host)) continue;
          if (port !== 7890 && port !== 7891) continue;
          const url = `${proto}://${host}:${port}`;
          const name = peer?.identity?.name?.trim() || host;
          collected.push({
            id: `peer-${host}-${port}`,
            name,
            url,
            host: `${host}:${port}`,
            protocol: proto === 'https' ? 'HTTPS' : 'HTTP',
            region: 'Jaringan P2P Global',
            role: 'Peer Aktif NIS1',
            sourceLabel: 'NIS1 Peer Discovery',
            sourceUrl: `${seed}/node/peer-list/reachable`,
            version: peer?.metaData?.version ?? null,
            nodeReportedName: peer?.identity?.name?.trim() ?? null,
          });
        }
      } catch {
        // Ignore single seed peer-list failure
      }
    }),
  );

  return { nodes: collected, ok: anyOk };
}

async function probeInBatches<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    const res = await Promise.all(chunk.map(fn));
    out.push(...res);
  }
  return out;
}

async function probeSingleNode(meta: ConfiguredNodeMeta): Promise<NemNodeInfo> {
  const checkedAt = Date.now();
  const isActive = sourceMode === 'live-node' && activeNodeUrl === meta.url;
  const start = Date.now();
  try {
    const heightResp = (await fetchJsonWithTimeout(`${meta.url}/chain/height`, undefined, 1600)) as {
      height?: number;
    };
    const latencyMs = Date.now() - start;
    const height = typeof heightResp?.height === 'number' ? heightResp.height : null;

    let version: string | null = meta.version ?? null;
    let nodeReportedName: string | null = meta.nodeReportedName ?? null;
    // Only query /node/info if we don't already have name/version from peer list or nemnodes.org
    if (!version || !nodeReportedName) {
      try {
        const infoResp = (await fetchJsonWithTimeout(
          `${meta.url}/node/info`,
          undefined,
          1200,
        )) as RawNisNodeInfo;
        if (infoResp?.metaData?.version) version = infoResp.metaData.version;
        if (infoResp?.identity?.name) nodeReportedName = infoResp.identity.name;
      } catch {
        // Optional /node/info endpoint may be disabled on some public nodes
      }
    }

    const displayName =
      meta.name && meta.name !== meta.host.split(':')[0]
        ? meta.name
        : nodeReportedName || meta.name;

    return {
      ...meta,
      name: displayName,
      status: height !== null ? 'online' : 'standby',
      isActive,
      height,
      latencyMs,
      version,
      nodeReportedName,
      lastChecked: checkedAt,
    };
  } catch (err) {
    return {
      ...meta,
      status: 'offline',
      isActive,
      height: isActive ? currentHeight : null,
      latencyMs: null,
      version: meta.version ?? null,
      nodeReportedName: meta.nodeReportedName ?? null,
      lastChecked: checkedAt,
      error: err instanceof Error && err.name === 'AbortError' ? 'Waktu tunggu habis' : 'Tidak terjangkau',
    };
  }
}

async function scanAllNodes(forceRefresh = false): Promise<NodesResponse> {
  const now = Date.now();
  if (!forceRefresh && cachedNodeScan && now - cachedNodeScan.at < 30_000) {
    // Keep active flags synced even when returning cached probe data
    return {
      ...cachedNodeScan.data,
      activeNodeUrl,
      activeNodeName: getNodeDisplayName(activeNodeUrl),
      source: sourceMode,
      nodes: cachedNodeScan.data.nodes.map((n) => ({
        ...n,
        isActive:
          n.id === LOCAL_FALLBACK_NODE.id
            ? sourceMode === 'simulated-stream'
            : sourceMode === 'live-node' && activeNodeUrl === n.url,
      })),
    };
  }

  // Gather candidates from ALL real XEM web node sources in parallel
  const [nemNodesRes, peerRes] = await Promise.all([
    discoverFromNemNodesOrg(),
    discoverFromNisPeerLists(),
  ]);

  const merged = new Map<string, ConfiguredNodeMeta>();

  // 1. Foundation / Alice / Custom env seeds take highest metadata priority
  for (const seed of CONFIGURED_NODES) {
    merged.set(seed.url, { ...seed });
  }

  // 2. Enrich or add from nemnodes.org directory (country, uptime, HTTPS, version, full name)
  for (const entry of nemNodesRes.nodes) {
    const existing = merged.get(entry.url);
    if (existing) {
      merged.set(entry.url, {
        ...existing,
        region: entry.region !== 'Global' ? entry.region : existing.region,
        uptime: entry.uptime ?? existing.uptime,
        version: entry.version ?? existing.version,
        nodeReportedName: entry.nodeReportedName ?? existing.nodeReportedName,
        sourceLabel: existing.sourceLabel
          ? `${existing.sourceLabel} + nemnodes.org`
          : entry.sourceLabel,
      });
    } else {
      merged.set(entry.url, entry);
    }
  }

  // 3. Enrich or add from NIS1 /node/peer-list/reachable
  for (const entry of peerRes.nodes) {
    const existing = merged.get(entry.url);
    if (existing) {
      merged.set(entry.url, {
        ...existing,
        version: existing.version ?? entry.version,
        nodeReportedName: existing.nodeReportedName ?? entry.nodeReportedName,
        sourceLabel: existing.sourceLabel?.includes('Peer Discovery')
          ? existing.sourceLabel
          : `${existing.sourceLabel ?? 'Publik'} + Peer Discovery`,
      });
    } else {
      merged.set(entry.url, entry);
    }
  }

  // Update allowlist for safe node switching via POST /api/node/reconnect
  discoveredNodesByUrl.clear();
  for (const [url, meta] of merged.entries()) {
    discoveredNodesByUrl.set(url, meta);
  }

  // Probe candidates (cap at 100 for predictable scan speed) in batches of 20
  const candidates = Array.from(merged.values()).slice(0, 100);
  const probedPublic = await probeInBatches(candidates, 20, probeSingleNode);

  const hasOnlinePublic = probedPublic.some((n) => n.status === 'online');
  const localEntry: NemNodeInfo = {
    ...LOCAL_FALLBACK_NODE,
    status: !hasOnlinePublic || sourceMode === 'simulated-stream' ? 'online' : 'standby',
    isActive: sourceMode === 'simulated-stream',
    height: currentHeight,
    latencyMs: null,
    version: 'NIS1-Stream',
    nodeReportedName: 'NemScan Vault Local Stream',
    lastChecked: now,
  };

  const allNodes = [...probedPublic, localEntry].sort((a, b) => {
    const aRealOnline = a.protocol !== 'LOCAL' && a.status === 'online' ? 1 : 0;
    const bRealOnline = b.protocol !== 'LOCAL' && b.status === 'online' ? 1 : 0;
    if (aRealOnline !== bRealOnline) return bRealOnline - aRealOnline;
    const aOnline = a.status === 'online' || a.isActive ? 1 : 0;
    const bOnline = b.status === 'online' || b.isActive ? 1 : 0;
    if (aOnline !== bOnline) return bOnline - aOnline;
    const aLat = a.latencyMs ?? Number.MAX_SAFE_INTEGER;
    const bLat = b.latencyMs ?? Number.MAX_SAFE_INTEGER;
    if (aLat !== bLat) return aLat - bLat;
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    return (b.height ?? 0) - (a.height ?? 0);
  });

  const sources: NodeSourceSummary[] = [
    {
      id: 'nemnodes-org',
      label: 'Direktori Web nemnodes.org',
      url: NEMNODES_DIRECTORY_URL,
      status: nemNodesRes.ok ? 'ok' : 'unavailable',
      count: nemNodesRes.nodes.length,
    },
    {
      id: 'nis1-peers',
      label: 'NIS1 Peer Discovery (/node/peer-list/reachable)',
      url: 'http://hugealice3.nem.ninja:7890/node/peer-list/reachable',
      status: peerRes.ok ? 'ok' : 'unavailable',
      count: peerRes.nodes.length,
    },
    {
      id: 'foundation-seeds',
      label: 'Seed Resmi Foundation / Alice',
      url: 'https://nem.io',
      status: 'ok',
      count: CONFIGURED_NODES.length,
    },
  ];

  const payload: NodesResponse = {
    activeNodeUrl,
    activeNodeName: getNodeDisplayName(activeNodeUrl),
    source: sourceMode,
    lastUpdated: now,
    totalScanned: allNodes.length,
    sources,
    nodes: allNodes,
  };
  cachedNodeScan = { data: payload, at: now };
  return payload;
}

function getAllTransactions(): NemTransaction[] {
  const seen = new Set<string>();
  const list: NemTransaction[] = [];
  for (const b of blocks) {
    for (const tx of b.transactions) {
      if (!seen.has(tx.hash)) {
        seen.add(tx.hash);
        list.push(tx);
      }
    }
  }
  for (const tx of liveTransactions) {
    if (!seen.has(tx.hash)) {
      seen.add(tx.hash);
      list.push(tx);
    }
  }
  return list.sort((a, b) => b.height - a.height || b.timestamp - a.timestamp);
}

function buildChart(): ChartPoint[] {
  return [...blocks]
    .slice(0, 20)
    .reverse()
    .map((b) => ({
      height: b.height,
      timestamp: b.timestamp,
      txCount: b.txCount,
      volumeXem: Number(b.totalVolumeXem.toFixed(2)),
      feeXem: Number(b.totalFeeXem.toFixed(4)),
    }));
}

function buildStats(): NetworkStats {
  const recentBlocks = blocks.slice(0, 10);
  let avgBlockTimeSec = 18;
  if (recentBlocks.length >= 2) {
    const spanSec =
      (recentBlocks[0].timestamp - recentBlocks[recentBlocks.length - 1].timestamp) / 1000;
    avgBlockTimeSec = Math.max(1, Math.round(spanSec / (recentBlocks.length - 1)));
  }
  const recentTxCount = recentBlocks.reduce((sum, b) => sum + b.txCount, 0);
  const recentVolumeXem = Number(
    recentBlocks.reduce((sum, b) => sum + b.totalVolumeXem, 0).toFixed(2),
  );

  return {
    height: currentHeight,
    source: sourceMode,
    nodeUrl: activeNodeUrl,
    nodeName: getNodeDisplayName(activeNodeUrl),
    difficulty: currentDifficulty,
    avgBlockTimeSec,
    recentTxCount,
    recentVolumeXem,
    totalTrackedAccounts: accountMap.size,
    lastUpdated,
  };
}

function buildAccountDetail(address: string): NemAccountDetail | null {
  const normalized = address.replace(/-/g, '').toUpperCase().trim();
  if (!/^N[A-Z0-9]{10,45}$/.test(normalized)) return null;

  const summary = accountMap.get(normalized);
  const relatedTxs = getAllTransactions().filter(
    (t) => t.sender.toUpperCase() === normalized || t.recipient.toUpperCase() === normalized,
  );
  const harvestedList = blocks
    .filter((b) => b.harvester.toUpperCase() === normalized)
    .map((b) => ({
      height: b.height,
      timestamp: b.timestamp,
      txCount: b.txCount,
      feeXem: b.totalFeeXem,
    }));

  if (!summary && relatedTxs.length === 0 && harvestedList.length === 0) {
    return null;
  }

  const base: NemAccountSummary = summary ?? {
    address: normalized,
    balanceXem: 0,
    vestedBalanceXem: 0,
    importance: 0,
    harvestedBlocks: harvestedList.length,
    txCount: relatedTxs.length,
    lastActive: relatedTxs[0]?.timestamp ?? Date.now(),
  };

  return {
    ...base,
    publicKey: deterministicHex(`pub-${normalized}`),
    transactions: relatedTxs,
    harvestedList,
  };
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
const app = express();
app.use(express.json());

app.get('/api/overview', (_req: Request, res: Response) => {
  res.json({
    stats: buildStats(),
    blocks: blocks.slice(0, 8),
    transactions: getAllTransactions().slice(0, 10),
    chart: buildChart(),
    unconfirmedCount,
  });
});

app.get('/api/blocks', (req: Request, res: Response) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  res.json({
    total: blocks.length,
    blocks: blocks.slice(offset, offset + limit),
    stats: buildStats(),
  });
});

app.get('/api/blocks/:height', (req: Request, res: Response) => {
  const height = Number(req.params.height);
  if (!Number.isInteger(height) || height <= 0) {
    res.status(400).json({ error: 'Tinggi blok tidak valid.' });
    return;
  }
  const block = blockByHeight.get(height);
  if (!block) {
    res.status(404).json({ error: `Blok #${height} belum tersedia dalam indeks aktif.` });
    return;
  }
  res.json(block);
});

app.get('/api/transactions', (req: Request, res: Response) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const typeFilter = String(req.query.type || 'all').toLowerCase();
  const q = String(req.query.q || '').trim().toLowerCase().replace(/-/g, '');

  let list = getAllTransactions();
  if (typeFilter !== 'all') {
    list = list.filter((tx) => tx.kind === typeFilter);
  }
  if (q) {
    list = list.filter(
      (tx) =>
        tx.hash.toLowerCase().includes(q) ||
        tx.sender.toLowerCase().includes(q) ||
        tx.recipient.toLowerCase().includes(q) ||
        (tx.message && tx.message.toLowerCase().includes(q)),
    );
  }

  res.json({
    total: list.length,
    transactions: list.slice(offset, offset + limit),
    stats: buildStats(),
  });
});

app.get('/api/transactions/:hash', (req: Request, res: Response) => {
  const hash = String(req.params.hash || '').trim().toLowerCase();
  const tx = txByHash.get(hash);
  if (!tx) {
    res.status(404).json({ error: 'Transaksi tidak ditemukan dalam indeks terbaru.' });
    return;
  }
  res.json(tx);
});

app.get('/api/accounts', (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().toLowerCase().replace(/-/g, '');
  let list = Array.from(accountMap.values()).sort((a, b) => b.balanceXem - a.balanceXem);
  if (q) {
    list = list.filter(
      (a) =>
        a.address.toLowerCase().includes(q) ||
        (a.label && a.label.toLowerCase().includes(q)),
    );
  }
  res.json({
    total: list.length,
    accounts: list,
  });
});

app.get('/api/accounts/:address', (req: Request, res: Response) => {
  const detail = buildAccountDetail(String(req.params.address || ''));
  if (!detail) {
    res.status(404).json({ error: 'Alamat akun tidak ditemukan atau format tidak valid.' });
    return;
  }
  res.json(detail);
});

app.get('/api/search', (req: Request, res: Response) => {
  const rawQuery = String(req.query.q || '').trim();
  const clean = rawQuery.replace(/-/g, '');
  if (!clean) {
    res.json({ type: 'not_found', query: rawQuery });
    return;
  }

  // 1. Numeric block height
  if (/^\d+$/.test(clean)) {
    const block = blockByHeight.get(Number(clean));
    if (block) {
      res.json({ type: 'block', query: rawQuery, block });
      return;
    }
  }

  // 2. Transaction hash (exact or prefix >= 10 hex)
  if (/^[a-fA-F0-9]{8,64}$/.test(clean)) {
    const lower = clean.toLowerCase();
    const exact = txByHash.get(lower);
    if (exact) {
      res.json({ type: 'transaction', query: rawQuery, transaction: exact });
      return;
    }
    const prefixMatch = Array.from(txByHash.values()).find((t) =>
      t.hash.toLowerCase().startsWith(lower),
    );
    if (prefixMatch) {
      res.json({ type: 'transaction', query: rawQuery, transaction: prefixMatch });
      return;
    }
  }

  // 3. NEM address or label match
  const upper = clean.toUpperCase();
  const directAccount = buildAccountDetail(upper);
  if (directAccount) {
    res.json({ type: 'account', query: rawQuery, account: directAccount });
    return;
  }

  const labelMatch = Array.from(accountMap.values()).find(
    (a) =>
      a.label?.toLowerCase().includes(rawQuery.toLowerCase()) ||
      a.address.toLowerCase().includes(clean.toLowerCase()),
  );
  if (labelMatch) {
    const detail = buildAccountDetail(labelMatch.address);
    if (detail) {
      res.json({ type: 'account', query: rawQuery, account: detail });
      return;
    }
  }

  res.json({ type: 'not_found', query: rawQuery });
});

app.get('/api/coffee/config', (_req: Request, res: Response) => {
  res.json({
    address: COFFEE_ADDRESS,
    label: 'NemScan Vault',
    network: 'NEM (XEM) · NIS1',
  });
});

app.get('/api/nodes', async (req: Request, res: Response) => {
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  try {
    const data = await scanAllNodes(forceRefresh);
    res.json(data);
  } catch {
    res.status(500).json({ error: 'Gagal memindai daftar node NEM.' });
  }
});

app.post('/api/node/reconnect', async (req: Request, res: Response) => {
  const requestedUrl =
    typeof req.body?.url === 'string' ? req.body.url.trim() : undefined;

  if (requestedUrl === LOCAL_FALLBACK_NODE.url) {
    initializeSimulatedChain();
    cachedNodeScan = null;
    broadcastEvent('source', { stats: buildStats() });
    res.json({
      connected: true,
      stats: buildStats(),
      nodes: await scanAllNodes(false),
    });
    return;
  }

  if (
    requestedUrl &&
    !PUBLIC_NODES.includes(requestedUrl) &&
    !discoveredNodesByUrl.has(requestedUrl)
  ) {
    res.status(400).json({ error: 'URL node tidak terdaftar dalam hasil pemindaian node XEM.' });
    return;
  }

  const connected = await tryConnectPublicNode(requestedUrl);
  if (!connected && blocks.length === 0) {
    initializeSimulatedChain();
  }
  if (connected) {
    broadcastEvent('source', { stats: buildStats() });
  }
  res.json({
    connected,
    stats: buildStats(),
    nodes: await scanAllNodes(false),
  });
});

// Real-time Server-Sent Events stream
app.get('/api/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(
    `event: connected\ndata: ${JSON.stringify({ source: sourceMode, height: currentHeight })}\n\n`,
  );
  sseClients.add(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 15_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

async function bootstrap(): Promise<void> {
  // Always initialize fast with simulated chain, then attempt live public node upgrade
  initializeSimulatedChain();
  tryConnectPublicNode().then((ok) => {
    if (ok) {
      broadcastEvent('source', { stats: buildStats() });
    }
  });

  // Real-time block stream loop (every 6 seconds on simulated stream; polls live node every 15s)
  setInterval(async () => {
    if (sourceMode === 'live-node') {
      try {
        const resp = (await fetchJsonWithTimeout(`${activeNodeUrl}/chain/height`, undefined, 2500)) as {
          height?: number;
        };
        if (typeof resp?.height === 'number' && resp.height > currentHeight) {
          const raw = (await fetchJsonWithTimeout(
            `${activeNodeUrl}/block/at/public`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ height: resp.height }),
            },
            2500,
          )) as RawNisBlock;
          const mapped = mapRawNisBlock(raw);
          blocks.unshift(mapped);
          blockByHeight.set(mapped.height, mapped);
          if (blocks.length > 60) blocks.pop();
          currentHeight = mapped.height;
          if (mapped.difficulty > 0) currentDifficulty = mapped.difficulty;
          if (mapped.transactions.length > 0) {
            liveTransactions = [...mapped.transactions, ...liveTransactions].slice(0, 120);
          }
          refreshConfirmations();
          lastUpdated = Date.now();
          broadcastEvent('new-block', {
            block: mapped,
            stats: buildStats(),
            chart: buildChart(),
            unconfirmedCount,
          });
        }
      } catch {
        // Keep last valid state silently
      }
    } else {
      const nextBlock = appendSimulatedBlock();
      broadcastEvent('new-block', {
        block: nextBlock,
        stats: buildStats(),
        chart: buildChart(),
        unconfirmedCount,
      });
    }
  }, 6000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build belum tersedia. Jalankan npm run build terlebih dahulu.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NemScan server berjalan di http://localhost:${PORT} (${sourceMode})`);
  });
}

bootstrap().catch((err) => {
  console.error('Gagal memulai server NemScan:', err);
  process.exit(1);
});
