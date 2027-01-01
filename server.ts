import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import type {
  ChartPoint,
  DataSourceMode,
  MosaicAssetSummary,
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

const DEFAULT_NEM_NODE_URL: string | null = null;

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
  const safeDefaultUrl = parseSafeNodeUrl(DEFAULT_NEM_NODE_URL ?? undefined);
  if (safeDefaultUrl) {
    const parsed = new URL(safeDefaultUrl);
    list.push({
      id: 'default-custom',
      name: `NEM NIS1 Node Utama — ${parsed.host}`,
      url: safeDefaultUrl,
      host: parsed.host,
      protocol: parsed.protocol === 'https:' ? 'HTTPS' : 'HTTP',
      region: 'Global · Utama',
      role: 'Node Utama',
      sourceLabel: 'Konfigurasi Utama NemScan Vault',
      sourceUrl: safeDefaultUrl,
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
  process.env.COFFEE_XEM_ADDRESS || 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP';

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
let unconfirmedTxs: NemTransaction[] = [];
const pubKeyToAddressCache = new Map<string, string>();
let liveMosaics: MosaicAssetSummary[] = [];
const liveSeedAccountSnapshots = new Map<
  string,
  { balanceXem: number; vestedBalanceXem: number; importance: number; harvestedBlocks: number }
>();

let healthyLiveNodes: string[] = [];
const txHashAliases = new Map<string, NemTransaction>();
const NEMSCAN_TXS_URL = 'https://nemscan.io/api/txs';
const NEMSCAN_HOME_URL = 'https://nemscan.io/api/home';
const COINGECKO_NEM_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=nem&vs_currencies=usd&include_market_cap=true&include_24hr_change=true';

let marketSnapshot: {
  priceUsd?: number;
  priceChange24h?: number;
  marketCapUsd?: number;
  fetchedAt: number;
} = { fetchedAt: 0 };

async function refreshMarketSnapshot(force = false): Promise<void> {
  if (!force && Date.now() - marketSnapshot.fetchedAt < 90_000) return;
  try {
    const cg = (await fetchJsonWithTimeout(COINGECKO_NEM_URL, undefined, 3500)) as {
      nem?: { usd?: number; usd_market_cap?: number; usd_24h_change?: number };
    };
    if (cg?.nem && typeof cg.nem.usd === 'number' && cg.nem.usd > 0) {
      marketSnapshot = {
        priceUsd: cg.nem.usd,
        priceChange24h:
          typeof cg.nem.usd_24h_change === 'number' ? cg.nem.usd_24h_change : undefined,
        marketCapUsd:
          typeof cg.nem.usd_market_cap === 'number' ? cg.nem.usd_market_cap : undefined,
        fetchedAt: Date.now(),
      };
      return;
    }
  } catch {
    // Fallback to nemscan.io/api/home
  }
  try {
    const html = await fetchTextWithTimeout(NEMSCAN_HOME_URL, 3500);
    const priceMatch = html.match(/XEM PRICE[\s\S]*?\$([0-9.]+)/i);
    const changeMatch = html.match(/XEM PRICE[\s\S]*?\(([+-]?[0-9.]+)%\)/i);
    const capMatch = html.match(/MARKET CAP[\s\S]*?\$([0-9.]+)([KMB])/i);
    const priceUsd = priceMatch ? Number(priceMatch[1]) : undefined;
    const priceChange24h = changeMatch ? Number(changeMatch[1]) : undefined;
    let marketCapUsd: number | undefined;
    if (capMatch) {
      const base = Number(capMatch[1]);
      const mult = capMatch[2].toUpperCase() === 'B' ? 1e9 : capMatch[2].toUpperCase() === 'M' ? 1e6 : 1e3;
      if (Number.isFinite(base)) marketCapUsd = base * mult;
    }
    if (priceUsd && Number.isFinite(priceUsd)) {
      marketSnapshot = { priceUsd, priceChange24h, marketCapUsd, fetchedAt: Date.now() };
    }
  } catch {
    // Keep last known snapshot silently
  }
}

function getLiveLookupNodes(): string[] {
  const urls: string[] = [];
  if (sourceMode === 'live-node' && activeNodeUrl.startsWith('http')) {
    urls.push(activeNodeUrl);
  }
  for (const url of healthyLiveNodes) {
    if (!urls.includes(url)) urls.push(url);
  }
  for (const url of [
    'https://nem09.symbol-node.com:7891',
    'https://siobeef.tsvr.net:7891',
    'https://nem10.symbol-node.com:7891',
    'https://nem08.symbol-node.com:7891',
    'http://176.9.68.110:7890',
    'http://hugealice3.nem.ninja:7890',
  ]) {
    if (!urls.includes(url)) urls.push(url);
  }
  return urls;
}

async function resolveRealAddressFromPublicKey(
  publicKey: string,
  nodeUrl: string,
): Promise<string> {
  if (!publicKey) return 'N/A';
  const cached = pubKeyToAddressCache.get(publicKey);
  if (cached) return cached;

  const candidates = [nodeUrl, ...getLiveLookupNodes().filter((u) => u !== nodeUrl)].slice(0, 4);
  for (const candidate of candidates) {
    try {
      const resp = (await fetchJsonWithTimeout(
        `${candidate}/account/get/from-public-key?publicKey=${encodeURIComponent(publicKey)}`,
        undefined,
        3000,
      )) as RawNisAccountInfo;
      const addr = resp?.account?.address;
      if (addr) {
        pubKeyToAddressCache.set(publicKey, addr);
        return addr;
      }
    } catch {
      // Try next healthy live node
    }
  }
  return derivePseudoAddress(publicKey);
}

async function fetchLiveBlockByHeight(height: number): Promise<NemBlock | null> {
  if (!Number.isInteger(height) || height <= 0) return null;
  for (const nodeUrl of getLiveLookupNodes()) {
    try {
      const raw = (await fetchJsonWithTimeout(
        `${nodeUrl}/block/at/public`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ height }),
        },
        2800,
      )) as RawNisBlock;
      if (raw && typeof raw.height === 'number' && raw.height === height) {
        const mapped = mapRawNisBlock(raw);
        if (mapped.harvesterPublicKey) {
          const realHarvester = await resolveRealAddressFromPublicKey(
            mapped.harvesterPublicKey,
            nodeUrl,
          );
          mapped.harvester = realHarvester;
        }
        await Promise.all(
          mapped.transactions.map(async (tx) => {
            if (tx.senderPublicKey) {
              tx.sender = await resolveRealAddressFromPublicKey(tx.senderPublicKey, nodeUrl);
            }
          }),
        );
        blockByHeight.set(mapped.height, mapped);
        return mapped;
      }
    } catch {
      // Try next live node
    }
  }
  return null;
}

async function fetchLiveTransactionByHash(hash: string): Promise<NemTransaction | null> {
  const lower = hash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(lower)) return null;
  for (const nodeUrl of getLiveLookupNodes()) {
    try {
      const wrap = (await fetchJsonWithTimeout(
        `${nodeUrl}/transaction/get?hash=${encodeURIComponent(lower)}`,
        undefined,
        3000,
      )) as RawNisTxWrapper;
      if (wrap && (wrap.transaction || wrap.meta?.hash?.data)) {
        const mapped = mapRawNisTx(wrap, wrap.meta?.height ?? currentHeight, 0);
        if (mapped.senderPublicKey) {
          mapped.sender = await resolveRealAddressFromPublicKey(mapped.senderPublicKey, nodeUrl);
        }
        txByHash.set(mapped.hash.toLowerCase(), mapped);
        return mapped;
      }
    } catch {
      // Try next live node
    }
  }
  return null;
}

async function fetchLiveAccountDetail(address: string): Promise<NemAccountDetail | null> {
  const normalized = address.replace(/[\s-]/g, '').toUpperCase().trim();
  if (!/^N[A-Z2-7]{39}$/.test(normalized) && !/^N[A-Z0-9]{20,45}$/.test(normalized)) {
    return null;
  }
  for (const nodeUrl of getLiveLookupNodes()) {
    try {
      const acctResp = (await fetchJsonWithTimeout(
        `${nodeUrl}/account/get?address=${encodeURIComponent(normalized)}`,
        undefined,
        3000,
      )) as RawNisAccountInfo;
      if (!acctResp?.account?.address) continue;

      const acct = acctResp.account;
      const addr = acct.address;
      if (!addr) continue;
      if (acct.publicKey) pubKeyToAddressCache.set(acct.publicKey, addr);

      const [transfersRes, harvestsRes, ownedMosaicsRes] = await Promise.all([
        fetchJsonWithTimeout(
          `${nodeUrl}/account/transfers/all?address=${encodeURIComponent(addr)}`,
          undefined,
          3500,
        ).catch(() => null) as Promise<{ data?: RawNisTxWrapper[] } | null>,
        fetchJsonWithTimeout(
          `${nodeUrl}/account/harvests?address=${encodeURIComponent(addr)}`,
          undefined,
          3000,
        ).catch(() => null) as Promise<{
          data?: Array<{ height?: number; timeStamp?: number; totalFee?: number }>;
        } | null>,
        fetchJsonWithTimeout(
          `${nodeUrl}/account/mosaic/owned?address=${encodeURIComponent(addr)}`,
          undefined,
          3000,
        ).catch(() => null) as Promise<{
          data?: Array<{ quantity?: number; mosaicId?: { namespaceId?: string; name?: string } }>;
        } | null>,
      ]);

      const rawTxs = Array.isArray(transfersRes?.data) ? transfersRes.data : [];
      const mappedTxs = rawTxs.slice(0, 50).map((wrap, idx) =>
        mapRawNisTx(wrap, wrap.meta?.height ?? currentHeight, idx),
      );
      // Resolve unique sender public keys in gentle batches of 6
      const uniquePubKeys = Array.from(
        new Set(mappedTxs.map((t) => t.senderPublicKey).filter(Boolean)),
      ).slice(0, 20);
      for (let i = 0; i < uniquePubKeys.length; i += 6) {
        await Promise.all(
          uniquePubKeys.slice(i, i + 6).map((pk) => resolveRealAddressFromPublicKey(pk, nodeUrl)),
        );
      }
      for (const tx of mappedTxs) {
        if (tx.senderPublicKey && pubKeyToAddressCache.has(tx.senderPublicKey)) {
          tx.sender = pubKeyToAddressCache.get(tx.senderPublicKey)!;
        }
        txByHash.set(tx.hash.toLowerCase(), tx);
      }

      const harvestedList = (Array.isArray(harvestsRes?.data) ? harvestsRes.data : [])
        .filter((h): h is { height: number; timeStamp?: number; totalFee?: number } => typeof h.height === 'number')
        .slice(0, 30)
        .map((h) => ({
          height: h.height,
          timestamp: formatNemTimestamp(h.timeStamp ?? 0),
          txCount: blockByHeight.get(h.height)?.txCount ?? 0,
          feeXem: Number(((h.totalFee ?? 0) / 1_000_000).toFixed(6)),
        }));

      const ownedMosaics = (Array.isArray(ownedMosaicsRes?.data) ? ownedMosaicsRes.data : [])
        .filter((m) => m?.mosaicId?.namespaceId && m?.mosaicId?.name)
        .map((m) => {
          const ns = m.mosaicId!.namespaceId!;
          const nm = m.mosaicId!.name!;
          const full = `${ns}:${nm}`;
          return {
            name: full,
            quantity: full === 'nem:xem' ? Number(((m.quantity ?? 0) / 1_000_000).toFixed(6)) : (m.quantity ?? 0),
          };
        });

      const known = KNOWN_ACCOUNTS.find((a) => a.address === addr);
      const coffeeNorm = COFFEE_ADDRESS.replace(/[\s-]/g, '').toUpperCase();
      const summary: NemAccountSummary = {
        address: addr,
        label:
          addr === coffeeNorm || addr === 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP'
            ? 'Dompet Donasi NemScan Vault'
            : known?.label,
        balanceXem: Number(((acct.balance ?? 0) / 1_000_000).toFixed(6)),
        vestedBalanceXem: Number(((acct.vestedBalance ?? 0) / 1_000_000).toFixed(6)),
        importance: Number(((acct.importance ?? 0) * 100).toFixed(4)),
        harvestedBlocks: acct.harvestedBlocks ?? harvestedList.length,
        txCount: mappedTxs.length,
        lastActive: mappedTxs[0]?.timestamp ?? accountMap.get(addr)?.lastActive ?? Date.now(),
      };
      accountMap.set(addr, summary);

      return {
        ...summary,
        publicKey: acct.publicKey || deterministicHex(`pub-${addr}`),
        transactions: mappedTxs,
        harvestedList,
        ownedMosaics,
      };
    } catch {
      // Try next live node
    }
  }
  return null;
}

async function fetchLiveAccountByPublicKey(publicKey: string): Promise<NemAccountDetail | null> {
  const lower = publicKey.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(lower)) return null;
  for (const nodeUrl of getLiveLookupNodes()) {
    try {
      const resp = (await fetchJsonWithTimeout(
        `${nodeUrl}/account/get/from-public-key?publicKey=${encodeURIComponent(lower)}`,
        undefined,
        2500,
      )) as RawNisAccountInfo;
      if (resp?.account?.address) {
        return await fetchLiveAccountDetail(resp.account.address);
      }
    } catch {
      // Try next live node
    }
  }
  return null;
}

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
    if (label && !existing.label) existing.label = label;
    return existing;
  }
  const preset = KNOWN_ACCOUNTS.find((a) => a.address === address);
  const coffeeNorm = COFFEE_ADDRESS.replace(/[\s-]/g, '').toUpperCase();
  const resolvedLabel =
    label ??
    (address === coffeeNorm || address === 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP'
      ? 'Dompet Donasi NemScan Vault'
      : preset?.label);
  const isLive = sourceMode === 'live-node';
  const summary: NemAccountSummary = {
    address,
    label: resolvedLabel,
    balanceXem: isLive ? 0 : preset ? preset.balance : randomInt(12_000, 950_000),
    vestedBalanceXem: isLive ? 0 : preset ? Math.round(preset.balance * 0.72) : randomInt(5_000, 600_000),
    importance: isLive
      ? 0
      : preset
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
  unconfirmedCount = randomInt(2, 4);
  unconfirmedTxs = Array.from({ length: unconfirmedCount }, (_, i) => {
    const pending = createSimulatedTransaction(currentHeight + 1, Date.now(), 70 + i);
    pending.status = 'unconfirmed';
    pending.confirmations = 0;
    return pending;
  });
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
  unconfirmedCount = randomInt(1, 4);
  unconfirmedTxs = Array.from({ length: unconfirmedCount }, (_, i) => {
    const pending = createSimulatedTransaction(nextHeight + 1, Date.now(), 90 + i);
    pending.status = 'unconfirmed';
    pending.confirmations = 0;
    return pending;
  });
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
  signature?: string;
  signatures?: Array<{ otherHash?: { data?: string }; otherAccount?: string; fee?: number }>;
  type?: number;
  mosaics?: Array<{ mosaicId?: { namespaceId?: string; name?: string }; quantity?: number }>;
  message?: { type?: number; payload?: string };
  otherTrans?: RawNisTxData;
}

interface RawNisTxWrapper extends RawNisTxData {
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
  transactions?: Array<RawNisTxWrapper | RawNisTxData>;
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
  const cleanHex = payload.trim().toLowerCase();
  if (cleanHex.startsWith('fe4e5459')) {
    return 'Stempel Waktu Apostille (NTY)';
  }
  if (cleanHex.startsWith('fe')) {
    return `Data biner (${cleanHex.slice(0, 14)}…)`;
  }
  try {
    const buf = Buffer.from(cleanHex, 'hex');
    const rawText = buf.toString('utf8');
    // Filter out control chars and garbled non-printable binary strings
    const cleaned = rawText.replace(/[\x00-\x1F\x7F]/g, '').trim();
    if (!cleaned) return undefined;
    const printableCount = (cleaned.match(/[\x20-\x7E\u00A0-\u024F]/g) || []).length;
    if (printableCount / cleaned.length < 0.75) {
      return `Data biner (${cleanHex.slice(0, 14)}…)`;
    }
    return cleaned;
  } catch {
    return undefined;
  }
}

function mapRawNisTx(
  wrap: RawNisTxWrapper | RawNisTxData,
  fallbackHeight: number,
  idx: number,
): NemTransaction {
  // Handle both wrapped { meta, transaction } (from /account/transfers/all)
  // and flat transaction objects (from /block/at/public).
  const isWrapped = 'transaction' in wrap && Boolean(wrap.transaction);
  const meta = 'meta' in wrap ? wrap.meta : undefined;
  const outer: RawNisTxData = isWrapped ? (wrap as RawNisTxWrapper).transaction ?? {} : wrap;
  const inner = outer.otherTrans;
  const tx = inner ?? outer;
  const cosigOtherHash = outer.signatures?.find((s) => s?.otherHash?.data)?.otherHash?.data;
  const hash =
    meta?.hash?.data ||
    meta?.innerHash?.data ||
    cosigOtherHash ||
    deterministicHex(
      `tx-${fallbackHeight}-${idx}-${outer.signature ?? outer.timeStamp ?? ''}`,
    );
  const height = meta?.height ?? fallbackHeight;
  const amountXem = Number(((tx.amount ?? 0) / 1_000_000).toFixed(6));
  const cosigFee = (outer.signatures ?? []).reduce((acc, s) => acc + (s?.fee ?? 0), 0);
  const feeXem = Number((((outer.fee ?? 0) + (inner?.fee ?? 0) + cosigFee) / 1_000_000).toFixed(6));
  const hasMosaic = Boolean(tx.mosaics && tx.mosaics.length > 0);
  const firstMosaic = hasMosaic ? tx.mosaics?.[0] : undefined;
  const senderPub = tx.signer || outer.signer || '';
  const sender = senderPub
    ? pubKeyToAddressCache.get(senderPub) ?? derivePseudoAddress(senderPub)
    : 'N/A';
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

  txByHash.set(hash.toLowerCase(), item);
  if (sender !== 'N/A') upsertAccount(sender, item.timestamp).txCount += 1;
  if (recipient !== 'N/A') upsertAccount(recipient, item.timestamp).txCount += 1;
  return item;
}

function mapRawNisBlock(raw: RawNisBlock): NemBlock {
  const ts = formatNemTimestamp(raw.timeStamp || 0);
  const harvesterPub = raw.signer || '';
  const harvester = harvesterPub
    ? pubKeyToAddressCache.get(harvesterPub) ?? derivePseudoAddress(harvesterPub)
    : 'N/A';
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
  if (harvester !== 'N/A') upsertAccount(harvester, ts).harvestedBlocks += 1;
  return block;
}

interface DiscoveredGlobalTx {
  height: number;
  hash: string | null;
  type: TransactionKind;
  sender: string;
  recipient: string;
  amountXem: number;
  feeXem: number;
  timestamp: number;
}

function parseNemScanKind(label: string): TransactionKind {
  const lower = label.toLowerCase();
  if (lower.includes('multisig')) return 'multisig';
  if (lower.includes('mosaic')) return 'mosaic';
  if (lower.includes('namespace')) return 'namespace';
  if (lower.includes('importance')) return 'importance';
  return 'transfer';
}

function parseXemCell(raw: string): number {
  const cleaned = raw.replace(/[^0-9.,-]/g, '').replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

async function fetchNemScanGlobalRecentTxs(): Promise<DiscoveredGlobalTx[]> {
  try {
    const html = await fetchTextWithTimeout(NEMSCAN_TXS_URL, 4500);
    const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].slice(1);
    const parsed: DiscoveredGlobalTx[] = [];
    for (const m of rows) {
      const r = m[1];
      const heightStr = (r.match(/href="\/block\/(\d+)"/) || [])[1];
      if (!heightStr) continue;
      const height = Number(heightStr);
      if (!Number.isInteger(height) || height <= 0) continue;
      const hash = (r.match(/href="\/tx\/([a-f0-9]{64})/i) || [])[1]?.toLowerCase() ?? null;
      const addrs = [...r.matchAll(/href="\/account\/(N[A-Z2-7]{39})"/g)].map((x) => x[1]);
      const typeRaw = (r.match(/class="type-pill[^"]*">([^<]+)</) || [])[1] ?? 'Transfer';
      const dtStr = (r.match(/datetime="([^"]+)"/) || [])[1] ?? '';
      const tds = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) =>
        stripHtmlTags(x[1]),
      );
      const ts = dtStr ? Date.parse(dtStr) : Date.now();
      parsed.push({
        height,
        hash,
        type: parseNemScanKind(typeRaw),
        sender: addrs[0] || 'N/A',
        recipient: addrs[1] || 'N/A',
        amountXem: parseXemCell(tds[5] || ''),
        feeXem: parseXemCell(tds[6] || ''),
        timestamp: Number.isFinite(ts) ? ts : Date.now(),
      });
    }
    return parsed;
  } catch {
    return [];
  }
}

async function fetchLiveAccountTransfers(nodeUrl: string): Promise<NemTransaction[]> {
  const globalRecent = await fetchNemScanGlobalRecentTxs();
  const globalAddrs = Array.from(
    new Set(
      globalRecent
        .flatMap((g) => [g.sender, g.recipient])
        .filter((a) => a && a !== 'N/A' && a.startsWith('N')),
    ),
  );

  const seedAddresses: Array<{ address: string; maxTxs?: number }> = [
    { address: 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP' }, // Dompet Donasi NemScan Vault
    { address: 'NBZMQO7ZPBYNBDUR7F75MAKA2S3DHDCIFG775N3D' }, // Binance Hot Wallet
    { address: 'ND2JRPQIWXHKAA26INVGA7SREEUMX5QAI6VU7HNR' }, // Gate.io Exchange
    { address: 'NAGJG3QFWYZ37LMI7IQPSGQNYADGSJCEJ3G53Q5Y' }, // Upbit NEM Vault
    { address: 'NCZSJHLTIMESERVBVKOW6US64YDZG2PFGQCSV23J', maxTxs: 3 }, // NEM Time Service
  ];
  const seedSet = new Set(seedAddresses.map((s) => s.address));
  for (const addr of globalAddrs.slice(0, 12)) {
    if (!seedSet.has(addr)) {
      seedAddresses.push({ address: addr, maxTxs: 6 });
      seedSet.add(addr);
    }
  }

  const collected = new Map<string, NemTransaction>();
  const mosaicAgg = new Map<string, MosaicAssetSummary>();
  const lookupNodes = [nodeUrl, ...getLiveLookupNodes().filter((u) => u !== nodeUrl)];
  const pickNode = (idx: number) => lookupNodes[idx % lookupNodes.length] || nodeUrl;

  txHashAliases.clear();

  // Fetch seed wallet balances/mosaics + transfer histories across healthy nodes
  for (let i = 0; i < seedAddresses.length; i += 6) {
    const chunk = seedAddresses.slice(i, i + 6);
    await Promise.all(
      chunk.map(async ({ address, maxTxs }, localIdx) => {
        const targetNode = pickNode(i + localIdx);
        const isCoreSeed = i + localIdx < 5;
        if (isCoreSeed) {
          try {
            const [acctResp, mosaicResp] = await Promise.all([
              fetchJsonWithTimeout(
                `${targetNode}/account/get?address=${address}`,
                undefined,
                2500,
              ) as Promise<RawNisAccountInfo>,
              fetchJsonWithTimeout(
                `${targetNode}/account/mosaic/owned?address=${address}`,
                undefined,
                2500,
              ).catch(() => null) as Promise<{
                data?: Array<{ quantity?: number; mosaicId?: { namespaceId?: string; name?: string } }>;
              } | null>,
            ]);
            if (acctResp?.account) {
              const snap = {
                balanceXem: Number(((acctResp.account.balance ?? 0) / 1_000_000).toFixed(2)),
                vestedBalanceXem: Number(
                  ((acctResp.account.vestedBalance ?? 0) / 1_000_000).toFixed(2),
                ),
                importance: Number(((acctResp.account.importance ?? 0) * 100).toFixed(4)),
                harvestedBlocks: acctResp.account.harvestedBlocks ?? 0,
              };
              liveSeedAccountSnapshots.set(address, snap);
              const existing = upsertAccount(address, Date.now());
              existing.balanceXem = snap.balanceXem;
              existing.vestedBalanceXem = snap.vestedBalanceXem;
              existing.importance = snap.importance;
              existing.harvestedBlocks = snap.harvestedBlocks;
              if (acctResp.account.publicKey) {
                pubKeyToAddressCache.set(acctResp.account.publicKey, address);
              }
            }
            for (const m of Array.isArray(mosaicResp?.data) ? mosaicResp!.data : []) {
              const ns = m?.mosaicId?.namespaceId;
              const nm = m?.mosaicId?.name;
              if (!ns || !nm) continue;
              const full = `${ns}:${nm}`;
              const qty =
                full === 'nem:xem'
                  ? Number(((m.quantity ?? 0) / 1_000_000).toFixed(2))
                  : (m.quantity ?? 0);
              const prev = mosaicAgg.get(full);
              if (prev) {
                prev.txCount += 1;
                prev.totalQuantity = Number((prev.totalQuantity + qty).toFixed(2));
              } else {
                mosaicAgg.set(full, {
                  name: full,
                  namespace: ns,
                  kind: 'mosaic',
                  txCount: 1,
                  totalQuantity: qty,
                  lastHeight: currentHeight,
                  lastTimestamp: Date.now(),
                });
              }
            }
          } catch {
            // Ignore single account fetch error
          }
        }

        try {
          const resp = (await fetchJsonWithTimeout(
            `${targetNode}/account/transfers/all?address=${address}`,
            undefined,
            3000,
          )) as { data?: RawNisTxWrapper[] };
          const entries = Array.isArray(resp?.data)
            ? maxTxs
              ? resp.data.slice(0, maxTxs)
              : resp.data
            : [];
          for (const [idx, wrap] of entries.entries()) {
            const tx = mapRawNisTx(wrap, wrap.meta?.height ?? currentHeight, idx);
            collected.set(tx.hash.toLowerCase(), tx);
          }
        } catch {
          // Ignore single transfer history fetch error
        }
      }),
    );
  }

  // Ensure every global mainnet tx discovered from nemscan.io exists in our live feed
  // (including multisig or v2 transfers whose hash differs from NIS1 cache hash)
  const collectedList = Array.from(collected.values());
  const globalMatches = await Promise.all(
    globalRecent.map(async (g, idx) => {
      if (g.hash) {
        const direct = collected.get(g.hash);
        if (direct) {
          txHashAliases.set(g.hash, direct);
          return null;
        }
        // Check if NIS1 has it directly by hash
        const byHash = await fetchLiveTransactionByHash(g.hash);
        if (byHash) {
          collected.set(byHash.hash.toLowerCase(), byHash);
          txHashAliases.set(g.hash, byHash);
          return null;
        }
      }
      // Check if an already-collected tx matches the same height & amount/recipient (e.g. v2 transfer hash difference)
      const matched = collectedList.find(
        (tx) =>
          tx.height === g.height &&
          (tx.kind === g.type ||
            (tx.recipient === g.recipient && Math.abs(tx.amountXem - g.amountXem) < 0.001)),
      );
      if (matched) {
        if (g.hash) txHashAliases.set(g.hash, matched);
        return null;
      }
      // Try fetching the real sealed block directly from NIS1 for authentic multisig/transfer details
      for (const candidateNode of lookupNodes.slice(0, 3)) {
        try {
          const rawBlk = (await fetchJsonWithTimeout(
            `${candidateNode}/block/at/public`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ height: g.height }),
            },
            2500,
          )) as RawNisBlock;
          if (rawBlk && Array.isArray(rawBlk.transactions) && rawBlk.transactions.length > 0) {
            const mappedList = rawBlk.transactions.map((t, tIdx) =>
              mapRawNisTx(t, rawBlk.height, tIdx),
            );
            for (const mt of mappedList) {
              if (mt.senderPublicKey) {
                mt.sender = await resolveRealAddressFromPublicKey(mt.senderPublicKey, candidateNode);
              }
              if (mt.sender === 'N/A' && g.sender !== 'N/A') mt.sender = g.sender;
              if (g.hash) txHashAliases.set(g.hash, mt);
              collected.set(mt.hash.toLowerCase(), mt);
            }
            return null;
          }
        } catch {
          // Try next node
        }
      }
      // Last-resort authentic record from nemscan.io discovery when node timed out
      if (g.hash) {
        const fallbackTx: NemTransaction = {
          hash: g.hash,
          height: g.height,
          status: 'confirmed',
          kind: g.type,
          typeCode: g.type === 'multisig' ? 4100 : 257,
          timestamp: g.timestamp,
          deadline: g.timestamp + 3_600_000,
          sender: g.sender,
          senderPublicKey: '',
          recipient: g.recipient,
          amountXem: g.amountXem,
          feeXem: g.feeXem,
          confirmations: Math.max(1, currentHeight - g.height + 1),
        };
        txHashAliases.set(g.hash, fallbackTx);
        return fallbackTx;
      }
      return {
        hash: deterministicHex(`nemscan-${g.height}-${g.sender}-${g.type}-${idx}`),
        height: g.height,
        status: 'confirmed' as const,
        kind: g.type,
        typeCode: g.type === 'multisig' ? 4100 : 257,
        timestamp: g.timestamp,
        deadline: g.timestamp + 3_600_000,
        sender: g.sender,
        senderPublicKey: '',
        recipient: g.recipient,
        amountXem: g.amountXem,
        feeXem: g.feeXem,
        confirmations: Math.max(1, currentHeight - g.height + 1),
      };
    }),
  );

  for (const extra of globalMatches) {
    if (extra) {
      collected.set(extra.hash.toLowerCase(), extra);
      txByHash.set(extra.hash.toLowerCase(), extra);
    }
  }

  liveMosaics = Array.from(mosaicAgg.values()).sort(
    (a, b) => b.txCount - a.txCount || b.totalQuantity - a.totalQuantity,
  );

  // Resolve real sender addresses for top unique public keys across healthy nodes
  const allCollected = Array.from(collected.values()).sort(
    (a, b) => b.height - a.height || b.timestamp - a.timestamp,
  );
  const uniquePubKeys = Array.from(
    new Set(
      allCollected
        .slice(0, 60)
        .map((t) => t.senderPublicKey)
        .filter((pk) => pk && !pubKeyToAddressCache.has(pk)),
    ),
  );
  for (let i = 0; i < uniquePubKeys.length; i += 6) {
    await Promise.all(
      uniquePubKeys
        .slice(i, i + 6)
        .map((pk, localIdx) => resolveRealAddressFromPublicKey(pk, pickNode(i + localIdx))),
    );
  }
  for (const tx of allCollected) {
    if (tx.senderPublicKey && pubKeyToAddressCache.has(tx.senderPublicKey)) {
      const realSender = pubKeyToAddressCache.get(tx.senderPublicKey)!;
      tx.sender = realSender;
      txByHash.set(tx.hash.toLowerCase(), tx);
    }
  }

  return allCollected;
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
    healthyLiveNodes = candidates;
  }
  const activePool = healthyLiveNodes.length > 0 ? healthyLiveNodes : candidates;
  for (const nodeUrl of candidates) {
    try {
      const heightResp = (await fetchJsonWithTimeout(`${nodeUrl}/chain/height`, undefined, 2200)) as {
        height?: number;
      };
      if (typeof heightResp?.height !== 'number' || heightResp.height <= 0) continue;

      const topHeight = heightResp.height;
      currentHeight = topHeight;
      const nodePool = [nodeUrl, ...activePool.filter((u) => u !== nodeUrl)];

      const fetchSingleRawBlock = async (h: number, slot = 0): Promise<RawNisBlock | null> => {
        if (h <= 0) return null;
        for (let attempt = 0; attempt < Math.min(2, nodePool.length); attempt++) {
          const target = nodePool[(slot + attempt) % nodePool.length];
          try {
            const rawBlock = (await fetchJsonWithTimeout(
              `${target}/block/at/public`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ height: h }),
              },
              2500,
            )) as RawNisBlock;
            if (rawBlock && typeof rawBlock.height === 'number') return rawBlock;
          } catch {
            // Try next healthy node
          }
        }
        return null;
      };

      // Fetch latest 12 sequential tip blocks and live transaction history in parallel
      const tipHeights = Array.from({ length: 12 }, (_, i) => topHeight - i).filter((h) => h > 0);
      const [tipRawBlocks, historicalTxs] = await Promise.all([
        Promise.all(tipHeights.map((h, idx) => fetchSingleRawBlock(h, idx))),
        fetchLiveAccountTransfers(nodeUrl),
      ]);

      const rawBlocksMap = new Map<number, RawNisBlock>();
      for (const rb of tipRawBlocks) {
        if (rb) rawBlocksMap.set(rb.height, rb);
      }

      // Discover recent non-empty sealed blocks from real mainnet transactions
      const activeHeightCandidates = Array.from(
        new Set(
          historicalTxs
            .filter((t) => t.height > 0 && t.height <= topHeight && !rawBlocksMap.has(t.height))
            .map((t) => t.height),
        ),
      )
        .sort((a, b) => b - a)
        .slice(0, 20);

      const activeRawBlocks = await Promise.all(
        activeHeightCandidates.map((h, idx) => fetchSingleRawBlock(h, idx)),
      );
      for (const rb of activeRawBlocks) {
        if (rb) rawBlocksMap.set(rb.height, rb);
      }

      if (rawBlocksMap.size > 0) {
        const fetched = Array.from(rawBlocksMap.values())
          .sort((a, b) => b.height - a.height)
          .map((rb) => mapRawNisBlock(rb));

        // Enrich block transactions with real hashes from historicalTxs when matched
        const histByHeight = new Map<number, NemTransaction[]>();
        for (const ht of historicalTxs) {
          const list = histByHeight.get(ht.height) ?? [];
          list.push(ht);
          histByHeight.set(ht.height, list);
        }
        for (const blk of fetched) {
          const knownTxs = histByHeight.get(blk.height);
          if (!knownTxs || knownTxs.length === 0 || blk.transactions.length === 0) continue;
          blk.transactions = blk.transactions.map((btx) => {
            const matched = knownTxs.find(
              (ht) =>
                ht.recipient === btx.recipient &&
                Math.abs(ht.amountXem - btx.amountXem) < 0.000001 &&
                (!ht.senderPublicKey || !btx.senderPublicKey || ht.senderPublicKey === btx.senderPublicKey),
            );
            return matched ? { ...matched, confirmations: btx.confirmations } : btx;
          });
          blk.totalVolumeXem = Number(
            blk.transactions.reduce((acc, t) => acc + t.amountXem, 0).toFixed(4),
          );
          blk.totalFeeXem = Number(
            blk.transactions.reduce((acc, t) => acc + t.feeXem, 0).toFixed(4),
          );
          blk.blockRewardXem = blk.totalFeeXem;
        }

        // Resolve ALL real harvester & sender addresses distributed across healthy nodes (cached)
        const pubKeysToResolve = new Set<string>();
        for (const blk of fetched) {
          if (blk.harvesterPublicKey && !pubKeyToAddressCache.has(blk.harvesterPublicKey)) {
            pubKeysToResolve.add(blk.harvesterPublicKey);
          }
          for (const tx of blk.transactions) {
            if (tx.senderPublicKey && !pubKeyToAddressCache.has(tx.senderPublicKey)) {
              pubKeysToResolve.add(tx.senderPublicKey);
            }
          }
        }
        const uniquePubList = Array.from(pubKeysToResolve);
        for (let i = 0; i < uniquePubList.length; i += 6) {
          await Promise.all(
            uniquePubList
              .slice(i, i + 6)
              .map((pk, localIdx) =>
                resolveRealAddressFromPublicKey(pk, nodePool[(i + localIdx) % nodePool.length]),
              ),
          );
        }
        for (const blk of fetched) {
          if (blk.harvesterPublicKey && pubKeyToAddressCache.has(blk.harvesterPublicKey)) {
            blk.harvester = pubKeyToAddressCache.get(blk.harvesterPublicKey)!;
          }
          for (const tx of blk.transactions) {
            if (tx.senderPublicKey && pubKeyToAddressCache.has(tx.senderPublicKey)) {
              tx.sender = pubKeyToAddressCache.get(tx.senderPublicKey)!;
            }
          }
        }

        // Rebuild account index exclusively from authentic live mainnet accounts
        const prevMode = sourceMode;
        sourceMode = 'live-node';
        activeNodeUrl = nodeUrl;
        blocks = fetched;
        blockByHeight.clear();
        for (const b of blocks) blockByHeight.set(b.height, b);
        currentHeight = topHeight;
        currentDifficulty = blocks[0].difficulty || 0;
        liveTransactions = historicalTxs;

        // Clear any leftover simulated accounts/transactions when upgrading from fallback stream
        if (prevMode !== 'live-node') {
          accountMap.clear();
          txByHash.clear();
        } else {
          accountMap.clear();
        }

        const allLiveTxs = getAllTransactions();
        const txCountByAddr = new Map<string, { count: number; lastActive: number }>();
        const harvSeenByAddr = new Map<string, number>();

        for (const tx of allLiveTxs) {
          txByHash.set(tx.hash.toLowerCase(), tx);
          for (const addr of [tx.sender, tx.recipient]) {
            if (!addr || addr === 'N/A' || !addr.startsWith('N')) continue;
            const prev = txCountByAddr.get(addr);
            if (prev) {
              prev.count += 1;
              if (tx.timestamp > prev.lastActive) prev.lastActive = tx.timestamp;
            } else {
              txCountByAddr.set(addr, { count: 1, lastActive: tx.timestamp });
            }
          }
        }
        for (const blk of blocks) {
          if (!blk.harvester || blk.harvester === 'N/A' || !blk.harvester.startsWith('N')) continue;
          harvSeenByAddr.set(blk.harvester, (harvSeenByAddr.get(blk.harvester) ?? 0) + 1);
          const prev = txCountByAddr.get(blk.harvester);
          if (!prev) {
            txCountByAddr.set(blk.harvester, { count: 0, lastActive: blk.timestamp });
          } else if (blk.timestamp > prev.lastActive) {
            prev.lastActive = blk.timestamp;
          }
        }

        // Seed clean live summaries for every real discovered account
        const rankedAddresses = Array.from(txCountByAddr.entries())
          .sort((a, b) => b[1].count - a[1].count || b[1].lastActive - a[1].lastActive)
          .map(([addr, info]) => {
            const summary = upsertAccount(addr, info.lastActive);
            summary.txCount = info.count;
            summary.harvestedBlocks = harvSeenByAddr.get(addr) ?? 0;
            const snap = liveSeedAccountSnapshots.get(addr);
            if (snap) {
              summary.balanceXem = snap.balanceXem;
              summary.vestedBalanceXem = snap.vestedBalanceXem;
              summary.importance = snap.importance;
              summary.harvestedBlocks = Math.max(summary.harvestedBlocks, snap.harvestedBlocks);
            }
            return addr;
          });

        // Also ensure every seed snapshot account appears even if it had 0 recent transfers
        for (const [addr, snap] of liveSeedAccountSnapshots.entries()) {
          if (!accountMap.has(addr)) {
            const summary = upsertAccount(addr, Date.now());
            summary.balanceXem = snap.balanceXem;
            summary.vestedBalanceXem = snap.vestedBalanceXem;
            summary.importance = snap.importance;
            summary.harvestedBlocks = snap.harvestedBlocks;
          }
        }

        // Fetch real on-chain balance/vested/importance/harvestedBlocks for remaining active accounts
        const remainingAddrs = rankedAddresses
          .filter((addr) => !liveSeedAccountSnapshots.has(addr))
          .slice(0, 12);

        for (let i = 0; i < remainingAddrs.length; i += 6) {
          await Promise.all(
            remainingAddrs.slice(i, i + 6).map(async (addr) => {
              try {
                const resp = (await fetchJsonWithTimeout(
                  `${nodeUrl}/account/get?address=${encodeURIComponent(addr)}`,
                  undefined,
                  2200,
                )) as RawNisAccountInfo;
                if (resp?.account) {
                  const s = upsertAccount(addr, txCountByAddr.get(addr)?.lastActive ?? Date.now());
                  s.balanceXem = Number(((resp.account.balance ?? 0) / 1_000_000).toFixed(2));
                  s.vestedBalanceXem = Number(
                    ((resp.account.vestedBalance ?? 0) / 1_000_000).toFixed(2),
                  );
                  s.importance = Number(((resp.account.importance ?? 0) * 100).toFixed(4));
                  if (typeof resp.account.harvestedBlocks === 'number') {
                    s.harvestedBlocks = resp.account.harvestedBlocks;
                  }
                  if (resp.account.publicKey) {
                    pubKeyToAddressCache.set(resp.account.publicKey, addr);
                  }
                }
              } catch {
                // Keep clean zero-balance entry
              }
            }),
          );
        }

        // Also update unconfirmed transactions from active wallet if available
        try {
          const unc = (await fetchJsonWithTimeout(
            `${nodeUrl}/account/unconfirmedTransactions?address=NBZMQO7ZPBYNBDUR7F75MAKA2S3DHDCIFG775N3D`,
            undefined,
            1800,
          )) as { data?: RawNisTxWrapper[] };
          if (Array.isArray(unc?.data)) {
            unconfirmedTxs = unc.data.slice(0, 20).map((wrap, idx) => {
              const mapped = mapRawNisTx(wrap, currentHeight + 1, idx);
              mapped.status = 'unconfirmed';
              mapped.confirmations = 0;
              return mapped;
            });
            unconfirmedCount = unconfirmedTxs.length;
          } else {
            unconfirmedTxs = [];
            unconfirmedCount = 0;
          }
        } catch {
          unconfirmedTxs = [];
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
  const recentWindow = blocks.slice(0, 20);
  const nonEmptyInWindow = recentWindow.filter((b) => b.txCount > 0).length;
  const activeBlocks = blocks.filter((b) => b.txCount > 0).slice(0, 20);
  const source =
    nonEmptyInWindow >= 12 || activeBlocks.length < 4 ? recentWindow : activeBlocks;
  const chartBlocks = source.length > 0 ? source : recentWindow;

  return [...chartBlocks].reverse().map((b) => ({
    height: b.height,
    timestamp: b.timestamp,
    txCount: b.txCount,
    volumeXem: Number(b.totalVolumeXem.toFixed(2)),
    feeXem: Number(b.totalFeeXem.toFixed(4)),
  }));
}

function buildStats(): NetworkStats {
  // Compute average block time from consecutive sealed blocks so gaps between
  // historical active blocks don't distort the real ~60s block interval.
  const consecutiveDiffs: number[] = [];
  for (let i = 0; i < Math.min(12, blocks.length - 1); i++) {
    const a = blocks[i];
    const b = blocks[i + 1];
    if (a.height - b.height === 1 && a.timestamp > b.timestamp) {
      consecutiveDiffs.push((a.timestamp - b.timestamp) / 1000);
    }
  }
  const avgBlockTimeSec =
    consecutiveDiffs.length > 0
      ? Math.max(
          1,
          Math.round(consecutiveDiffs.reduce((s, d) => s + d, 0) / consecutiveDiffs.length),
        )
      : sourceMode === 'live-node'
        ? 60
        : 18;

  const topTen = blocks.slice(0, 10);
  const hasTopTx = topTen.some((b) => b.txCount > 0);
  const volumeSource = hasTopTx
    ? topTen
    : blocks.filter((b) => b.txCount > 0).slice(0, 10);
  const recentTxCount = volumeSource.reduce((sum, b) => sum + b.txCount, 0);
  const recentVolumeXem = Number(
    volumeSource.reduce((sum, b) => sum + b.totalVolumeXem, 0).toFixed(2),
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
    priceUsd: marketSnapshot.priceUsd,
    priceChange24h: marketSnapshot.priceChange24h,
    marketCapUsd: marketSnapshot.marketCapUsd,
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

function buildMosaicsSummary(): MosaicAssetSummary[] {
  const map = new Map<string, MosaicAssetSummary>();
  for (const lm of liveMosaics) {
    map.set(lm.name, { ...lm });
  }
  for (const tx of getAllTransactions()) {
    if (tx.mosaicName) {
      const [ns = 'nem'] = tx.mosaicName.split(':');
      const existing = map.get(tx.mosaicName);
      if (existing) {
        existing.txCount += 1;
        existing.totalQuantity += tx.mosaicQuantity ?? 0;
        if (tx.height > existing.lastHeight) {
          existing.lastHeight = tx.height;
          existing.lastTimestamp = tx.timestamp;
        }
      } else {
        map.set(tx.mosaicName, {
          name: tx.mosaicName,
          namespace: ns,
          kind: 'mosaic',
          txCount: 1,
          totalQuantity: tx.mosaicQuantity ?? 0,
          lastHeight: tx.height,
          lastTimestamp: tx.timestamp,
        });
      }
    } else if (tx.kind === 'namespace') {
      const key = `namespace:${tx.sender.slice(0, 6).toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.txCount += 1;
        if (tx.height > existing.lastHeight) {
          existing.lastHeight = tx.height;
          existing.lastTimestamp = tx.timestamp;
        }
      } else {
        map.set(key, {
          name: `ns:${tx.sender.slice(0, 6).toLowerCase()}`,
          namespace: tx.sender.slice(0, 6).toLowerCase(),
          kind: 'namespace',
          txCount: 1,
          totalQuantity: 1,
          lastHeight: tx.height,
          lastTimestamp: tx.timestamp,
        });
      }
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.txCount - a.txCount || b.lastHeight - a.lastHeight,
  );
}

app.get('/api/overview', (_req: Request, res: Response) => {
  res.json({
    stats: buildStats(),
    blocks: blocks.slice(0, 28),
    transactions: getAllTransactions().slice(0, 15),
    chart: buildChart(),
    unconfirmedCount,
    unconfirmedTxs: unconfirmedTxs.slice(0, 20),
  });
});

app.get('/api/mempool', (_req: Request, res: Response) => {
  res.json({
    count: unconfirmedCount,
    transactions: unconfirmedTxs,
    stats: buildStats(),
  });
});

app.get('/api/mosaics', (_req: Request, res: Response) => {
  const mosaics = buildMosaicsSummary();
  res.json({
    total: mosaics.length,
    mosaics,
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

app.get('/api/blocks/:height', async (req: Request, res: Response) => {
  const raw = String(req.params.height || '').replace(/[^\d]/g, '');
  const height = Number(raw);
  if (!Number.isInteger(height) || height <= 0) {
    res.status(400).json({ error: 'Tinggi blok tidak valid.' });
    return;
  }
  const cached = blockByHeight.get(height);
  if (cached) {
    res.json(cached);
    return;
  }
  const liveBlock = await fetchLiveBlockByHeight(height);
  if (liveBlock) {
    res.json(liveBlock);
    return;
  }
  res.status(404).json({ error: `Blok #${height} belum tersedia atau belum tercipta di jaringan.` });
});

app.get('/api/transactions', (req: Request, res: Response) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const typeFilter = String(req.query.type || 'all').toLowerCase();
  const q = String(req.query.q || '').trim().toLowerCase().replace(/-/g, '');

  const all = getAllTransactions();
  const counts = {
    all: all.length,
    mempool: unconfirmedCount,
    transfer: 0,
    mosaic: 0,
    multisig: 0,
    importance: 0,
    namespace: 0,
  };
  for (const tx of all) {
    if (tx.kind in counts) {
      counts[tx.kind] += 1;
    }
  }

  let list = all;
  if (typeFilter !== 'all') {
    list = list.filter((tx) => tx.kind === typeFilter);
  }
  if (q) {
    list = list.filter(
      (tx) =>
        tx.hash.toLowerCase().includes(q) ||
        tx.sender.toLowerCase().includes(q) ||
        tx.recipient.toLowerCase().includes(q) ||
        (tx.message && tx.message.toLowerCase().includes(q)) ||
        (tx.mosaicName && tx.mosaicName.toLowerCase().includes(q)),
    );
  }

  res.json({
    total: list.length,
    counts,
    transactions: list.slice(offset, offset + limit),
    stats: buildStats(),
  });
});

app.get('/api/transactions/:hash', async (req: Request, res: Response) => {
  const hash = String(req.params.hash || '').trim().toLowerCase();
  const localTx =
    txByHash.get(hash) ??
    txHashAliases.get(hash) ??
    unconfirmedTxs.find((t) => t.hash.toLowerCase() === hash);
  if (localTx) {
    res.json(localTx);
    return;
  }
  const liveTx = await fetchLiveTransactionByHash(hash);
  if (liveTx) {
    res.json(liveTx);
    return;
  }
  res.status(404).json({ error: 'Transaksi tidak ditemukan di indeks maupun node publik NEM.' });
});

app.get('/api/accounts', (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().toLowerCase().replace(/-/g, '');
  let list = Array.from(accountMap.values()).sort(
    (a, b) => b.balanceXem - a.balanceXem || b.txCount - a.txCount,
  );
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

app.get('/api/accounts/:address', async (req: Request, res: Response) => {
  const rawAddress = String(req.params.address || '').replace(/[\s-]/g, '').toUpperCase().trim();
  const liveDetail = await fetchLiveAccountDetail(rawAddress);
  if (liveDetail) {
    res.json(liveDetail);
    return;
  }
  const detail = buildAccountDetail(rawAddress);
  if (!detail) {
    res.status(404).json({ error: 'Alamat akun tidak ditemukan atau format tidak valid.' });
    return;
  }
  res.json(detail);
});

app.get('/api/search', async (req: Request, res: Response) => {
  const rawQuery = String(req.query.q || '').trim();
  if (!rawQuery) {
    res.json({ type: 'not_found', query: rawQuery });
    return;
  }

  // Normalize common pasted formats: "#5.934.488", "Blok #5148290", "NDL5SL-3YVN7P-..."
  const cleanNoDash = rawQuery.replace(/[\s-]/g, '');
  const numericCandidate = rawQuery
    .replace(/^(blok|block)\s*/i, '')
    .replace(/^[#]/, '')
    .replace(/[.,\s]/g, '');

  // 1. Numeric block height (cache first, then live NEM mainnet node)
  if (/^\d+$/.test(numericCandidate)) {
    const height = Number(numericCandidate);
    const localBlock = blockByHeight.get(height);
    if (localBlock) {
      res.json({ type: 'block', query: rawQuery, block: localBlock });
      return;
    }
    const liveBlock = await fetchLiveBlockByHeight(height);
    if (liveBlock) {
      res.json({ type: 'block', query: rawQuery, block: liveBlock });
      return;
    }
  }

  // 2. Hex hash: transaction hash, mempool tx hash, block hash, or public key
  if (/^[a-fA-F0-9]{6,64}$/.test(cleanNoDash)) {
    const lower = cleanNoDash.toLowerCase();

    const exactTx =
      txByHash.get(lower) ??
      txHashAliases.get(lower) ??
      unconfirmedTxs.find((t) => t.hash.toLowerCase() === lower);
    if (exactTx) {
      res.json({ type: 'transaction', query: rawQuery, transaction: exactTx });
      return;
    }

    const prefixTx =
      Array.from(txByHash.values()).find((t) => t.hash.toLowerCase().startsWith(lower)) ??
      Array.from(txHashAliases.entries()).find(([k]) => k.startsWith(lower))?.[1] ??
      unconfirmedTxs.find((t) => t.hash.toLowerCase().startsWith(lower));
    if (prefixTx) {
      res.json({ type: 'transaction', query: rawQuery, transaction: prefixTx });
      return;
    }

    const matchedBlock = blocks.find(
      (b) =>
        b.hash.toLowerCase() === lower ||
        b.hash.toLowerCase().startsWith(lower) ||
        b.previousBlockHash.toLowerCase() === lower,
    );
    if (matchedBlock) {
      res.json({ type: 'block', query: rawQuery, block: matchedBlock });
      return;
    }

    if (lower.length === 64) {
      const liveTx = await fetchLiveTransactionByHash(lower);
      if (liveTx) {
        res.json({ type: 'transaction', query: rawQuery, transaction: liveTx });
        return;
      }
      const liveByPk = await fetchLiveAccountByPublicKey(lower);
      if (liveByPk) {
        res.json({ type: 'account', query: rawQuery, account: liveByPk });
        return;
      }
    }
  }

  // 3. NEM address (live mainnet lookup first for accurate balance & tx history, then local cache)
  const upper = cleanNoDash.toUpperCase();
  if (/^N[A-Z2-7]{39}$/.test(upper) || /^N[A-Z0-9]{20,45}$/.test(upper)) {
    const liveAccount = await fetchLiveAccountDetail(upper);
    if (liveAccount) {
      res.json({ type: 'account', query: rawQuery, account: liveAccount });
      return;
    }
    const localAccount = buildAccountDetail(upper);
    if (localAccount) {
      res.json({ type: 'account', query: rawQuery, account: localAccount });
      return;
    }
  }

  // 4. Label / partial address / message / mosaic search in local index
  const qLower = rawQuery.toLowerCase();
  const cleanLower = cleanNoDash.toLowerCase();
  const labelMatch = Array.from(accountMap.values()).find(
    (a) =>
      a.label?.toLowerCase().includes(qLower) ||
      a.address.toLowerCase().includes(cleanLower),
  );
  if (labelMatch) {
    const detail = buildAccountDetail(labelMatch.address);
    if (detail) {
      res.json({ type: 'account', query: rawQuery, account: detail });
      return;
    }
  }

  const msgOrMosaicMatch = getAllTransactions().find(
    (t) =>
      t.message?.toLowerCase().includes(qLower) ||
      t.mosaicName?.toLowerCase().includes(qLower),
  );
  if (msgOrMosaicMatch) {
    res.json({ type: 'transaction', query: rawQuery, transaction: msgOrMosaicMatch });
    return;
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
  // Always initialize fast with simulated chain, then attempt live public node + market data upgrade
  initializeSimulatedChain();
  void refreshMarketSnapshot(true);
  tryConnectPublicNode().then((ok) => {
    if (ok) {
      broadcastEvent('source', { stats: buildStats() });
    }
  });

  // Periodic market snapshot + global transaction sync (every 60s)
  let lastGlobalSyncAt = Date.now();
  setInterval(async () => {
    await refreshMarketSnapshot();
    if (sourceMode === 'live-node' && Date.now() - lastGlobalSyncAt >= 60_000) {
      lastGlobalSyncAt = Date.now();
      try {
        const refreshed = await fetchLiveAccountTransfers(activeNodeUrl);
        if (refreshed.length > 0) {
          liveTransactions = refreshed;
          refreshConfirmations();
          lastUpdated = Date.now();
          broadcastEvent('source', { stats: buildStats() });
        }
      } catch {
        // Keep last valid state silently
      }
    }
  }, 30_000);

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
          if (mapped.harvesterPublicKey) {
            mapped.harvester = await resolveRealAddressFromPublicKey(
              mapped.harvesterPublicKey,
              activeNodeUrl,
            );
          }
          await Promise.all(
            mapped.transactions.map(async (tx) => {
              if (tx.senderPublicKey) {
                tx.sender = await resolveRealAddressFromPublicKey(
                  tx.senderPublicKey,
                  activeNodeUrl,
                );
              }
            }),
          );
          blocks = [mapped, ...blocks.filter((b) => b.height !== mapped.height)]
            .sort((a, b) => b.height - a.height)
            .slice(0, 60);
          blockByHeight.set(mapped.height, mapped);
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
            unconfirmedTxs: unconfirmedTxs.slice(0, 20),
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
        unconfirmedTxs: unconfirmedTxs.slice(0, 20),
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
