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
  MosaicTransferEntry,
  NamespaceEntry,
  NodeSourceSummary,
  NodesResponse,
  PollDetail,
  PollSummary,
  SupernodeDetail,
  SupernodePayout,
  SupernodeRoundTests,
  SupernodeStatus,
  SupernodeSummary,
  SupernodesResponse,
  TransactionKind,
} from './src/types/explorer.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const NEM_GENESIS_EPOCH_MS = Date.UTC(2015, 2, 29, 0, 6, 25); // 2015-03-29T00:06:25Z
const NEMTOOL_BASE_URL = 'https://explorer.nemtool.com';
const NEMTOOL_SOURCE_NAME = 'explorer.nemtool.com';

const COFFEE_ADDRESS =
  process.env.COFFEE_XEM_ADDRESS || 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP';

// ---------------------------------------------------------------------------
// Raw explorer.nemtool.com API Types
// ---------------------------------------------------------------------------
interface NemtoolBlockListItem {
  hash: string;
  height: number;
  timeStamp: number;
  txAmount?: number;
  txFee?: number;
  harvester?: string;
  txes?: NemtoolTxListItem[];
}

interface NemtoolTxMessage {
  type?: number;
  payload?: string;
}

interface NemtoolMosaicAttachment {
  mosaicId?: { namespaceId?: string; name?: string };
  quantity?: number;
}

interface NemtoolRawInnerTx {
  timeStamp?: number;
  deadline?: number;
  amount?: number;
  fee?: number;
  recipient?: string;
  signer?: string;
  sender?: string;
  signerAccount?: string;
  signature?: string;
  type?: number;
  version?: number;
  mosaics?: NemtoolMosaicAttachment[];
  message?: NemtoolTxMessage;
  otherTrans?: NemtoolRawInnerTx;
  signatures?: Array<{
    timeStamp?: number;
    deadline?: number;
    fee?: number;
    otherHash?: { data?: string };
    otherAccount?: string;
    sender?: string;
    signer?: string;
    signature?: string;
    type?: number;
  }>;
}

interface NemtoolBlockAtResponse {
  height: number;
  timeStamp: number;
  signature?: string;
  prevBlockHash?: { data?: string };
  previousBlockHash?: { data?: string };
  type?: number;
  version?: number;
  signer?: string;
  difficulty?: number;
  transactions?: NemtoolRawInnerTx[];
}

interface NemtoolTxListItem {
  hash: string;
  height: number;
  sender?: string;
  recipient?: string;
  amount?: number;
  fee?: number;
  timeStamp?: number;
  deadline?: number;
  signature?: string;
  type?: number;
  mosaicTransferFlag?: number;
  message?: NemtoolTxMessage;
  mosaics?: NemtoolMosaicAttachment[];
}

interface NemtoolTxDetailResponse {
  hash?: string;
  innerHash?: string;
  height?: number;
  tx?: NemtoolRawInnerTx;
}

interface NemtoolRichAccountItem {
  address: string;
  balance?: number;
  timeStamp?: number;
  importance?: number;
}

interface NemtoolHarvesterItem {
  address: string;
  importance?: number;
  blocks?: number;
  fees?: number;
  lastBlock?: number;
  remark?: string;
}

interface NemtoolAccountDetailResponse {
  address?: string;
  publicKey?: string;
  balance?: number;
  vestedBalance?: number;
  importance?: number;
  label?: string | null;
  remoteStatus?: string;
  harvestedBlocks?: number;
}

interface NemtoolHarvestSummaryResponse {
  allBlocks?: number;
  dayBlocks?: number;
  monthBlocks?: number;
  allFee?: number;
  dayFee?: number;
  monthFee?: number;
}

interface NemtoolAccountMosaicItem {
  mosaic?: string;
  namespace?: string;
  id?: string;
  quantity?: number;
  div?: number;
}

interface NemtoolMosaicListItem {
  mosaicID?: string;
  mosaicName?: string;
  namespace?: string;
  creator?: string;
  description?: string;
  divisibility?: number;
  height?: number;
  initialSupply?: number;
  timeStamp?: number;
}

interface NemtoolNodeItem {
  host?: string;
  port?: number;
  name?: string;
  version?: string;
  superNodeID?: number;
  height?: number;
}

interface NemtoolMarketResponse {
  btc?: number | string;
  usd?: number | string;
  cap?: number | string;
  change24h?: number | string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function nemTimestampToMs(rawSecSinceGenesis?: number): number {
  if (!rawSecSinceGenesis || !Number.isFinite(rawSecSinceGenesis)) return Date.now();
  return NEM_GENESIS_EPOCH_MS + rawSecSinceGenesis * 1000;
}

function microToXem(micro?: number, decimals = 6): number {
  if (typeof micro !== 'number' || !Number.isFinite(micro)) return 0;
  return Number((micro / 1_000_000).toFixed(decimals));
}

function deterministicHex(seed: string, length = 64): string {
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, length);
}

function classifyTransaction(
  typeCode?: number,
  hasMosaic?: boolean,
  mosaicTransferFlag?: number,
): TransactionKind {
  if (hasMosaic || mosaicTransferFlag === 1) return 'mosaic';
  if (typeCode === 2049) return 'importance';
  if (typeCode === 4097 || typeCode === 4098 || typeCode === 4100) return 'multisig';
  if (typeCode === 8193) return 'namespace';
  if (typeCode === 16385 || typeCode === 16386) return 'mosaic';
  return 'transfer';
}

function decodeHexMessage(payload?: string, type?: number): string | undefined {
  if (!payload) return undefined;
  if (type === 2) return '[Pesan Terenkripsi]';
  const cleanHex = payload.trim().toLowerCase();
  if (cleanHex.startsWith('fe4e5459')) return 'Stempel Waktu Apostille (NTY)';
  if (cleanHex.startsWith('fe')) return `Data biner (${cleanHex.slice(0, 14)}…)`;
  try {
    const rawText = Buffer.from(cleanHex, 'hex').toString('utf8');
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

function normalizeAddress(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[\s-]/g, '').toUpperCase().trim();
}

function isValidNemAddress(addr: string): boolean {
  return /^N[A-Z2-7]{39}$/.test(addr) || /^N[A-Z0-9]{20,45}$/.test(addr);
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 5000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function nemtoolGet<T>(endpoint: string, timeoutMs = 5000): Promise<T> {
  return fetchJsonWithTimeout<T>(`${NEMTOOL_BASE_URL}${endpoint}`, undefined, timeoutMs);
}

async function nemtoolPost<T>(
  endpoint: string,
  body: Record<string, unknown> = {},
  timeoutMs = 6000,
): Promise<T> {
  return fetchJsonWithTimeout<T>(
    `${NEMTOOL_BASE_URL}${endpoint}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    timeoutMs,
  );
}

// ---------------------------------------------------------------------------
// In-Memory Cache (exclusively backed by https://explorer.nemtool.com)
// ---------------------------------------------------------------------------
let sourceMode: DataSourceMode = 'live-node';
let activeNodeUrl = NEMTOOL_BASE_URL;
let currentHeight = 0;
let currentDifficulty = 0;
let lastUpdated = Date.now();
let lastSyncLatencyMs: number | null = null;
let nemtoolReachable = false;

let blocks: NemBlock[] = [];
const blockByHeight = new Map<number, NemBlock>();
let indexedTransactions: NemTransaction[] = [];
const txByHash = new Map<string, NemTransaction>();
const accountMap = new Map<string, NemAccountSummary>();
let richListAccounts: NemAccountSummary[] = [];
let harvesterAccounts: NemAccountSummary[] = [];
let mosaicList: MosaicAssetSummary[] = [];
let unconfirmedTxs: NemTransaction[] = [];
let unconfirmedCount = 0;

let marketSnapshot: {
  priceUsd?: number;
  priceChange24h?: number;
  marketCapUsd?: number;
  fetchedAt: number;
} = { fetchedAt: 0 };

let cachedNodeScan: { data: NodesResponse; at: number } | null = null;
let nemtoolNodesRaw: NemtoolNodeItem[] = [];
const knownNodeUrls = new Set<string>([NEMTOOL_BASE_URL]);

// ---------------------------------------------------------------------------
// Mappers from explorer.nemtool.com payloads to app models
// ---------------------------------------------------------------------------
function mapListTx(item: NemtoolTxListItem, status: 'confirmed' | 'unconfirmed' = 'confirmed'): NemTransaction {
  const height = Number(item.height) || (status === 'unconfirmed' ? currentHeight + 1 : 0);
  const firstMosaic = item.mosaics?.[0];
  const hasMosaic = Boolean(firstMosaic) || item.mosaicTransferFlag === 1;
  const sender = normalizeAddress(item.sender) || 'N/A';
  const recipient = normalizeAddress(item.recipient) || (item.type === 8193 ? 'Namespace' : 'N/A');
  const timestamp = nemTimestampToMs(item.timeStamp);
  const deadline = item.deadline ? nemTimestampToMs(item.deadline) : timestamp + 3_600_000;
  const typeCode = item.type ?? 257;

  return {
    hash: item.hash || deterministicHex(`tx-${height}-${item.signature ?? timestamp}`),
    height,
    status,
    kind: classifyTransaction(typeCode, hasMosaic, item.mosaicTransferFlag),
    typeCode,
    timestamp,
    deadline,
    sender,
    senderPublicKey: '',
    recipient,
    amountXem: microToXem(item.amount),
    feeXem: microToXem(item.fee),
    message: decodeHexMessage(item.message?.payload, item.message?.type),
    messageType:
      item.message?.type === 2 ? 'encrypted' : item.message?.payload ? 'plain' : undefined,
    mosaicName: firstMosaic?.mosaicId
      ? `${firstMosaic.mosaicId.namespaceId}:${firstMosaic.mosaicId.name}`
      : undefined,
    mosaicQuantity: firstMosaic?.quantity,
    confirmations: status === 'confirmed' && height > 0 ? Math.max(1, currentHeight - height + 1) : 0,
  };
}

function mapDetailTx(
  detail: NemtoolTxDetailResponse,
  fallbackHash?: string,
  fallbackStatus: 'confirmed' | 'unconfirmed' = 'confirmed',
): NemTransaction | null {
  const outer = detail?.tx;
  if (!outer) return null;
  const inner = outer.otherTrans;
  const core = inner ?? outer;
  const hash = detail.hash || fallbackHash || deterministicHex(`tx-${detail.height}-${outer.signature ?? ''}`);
  const height = Number(detail.height) || (fallbackStatus === 'unconfirmed' ? currentHeight + 1 : 0);
  const cosigFee = (outer.signatures ?? []).reduce((sum, s) => sum + (s?.fee ?? 0), 0);
  const totalFeeMicro = (outer.fee ?? 0) + (inner?.fee ?? 0) + cosigFee;
  const firstMosaic = core.mosaics?.[0];
  const hasMosaic = Boolean(firstMosaic);
  const sender =
    normalizeAddress(core.sender) ||
    normalizeAddress(inner?.signerAccount) ||
    normalizeAddress(outer.signerAccount) ||
    'N/A';
  const recipient = normalizeAddress(core.recipient) || 'N/A';
  const timestamp = nemTimestampToMs(core.timeStamp ?? outer.timeStamp);
  const deadline = nemTimestampToMs(core.deadline ?? outer.deadline);

  return {
    hash,
    height,
    status: fallbackStatus,
    kind: inner ? 'multisig' : classifyTransaction(core.type ?? outer.type, hasMosaic),
    typeCode: outer.type ?? core.type ?? 257,
    timestamp,
    deadline,
    sender,
    senderPublicKey: core.signer || outer.signer || '',
    recipient,
    amountXem: microToXem(core.amount),
    feeXem: microToXem(totalFeeMicro),
    message: decodeHexMessage(core.message?.payload, core.message?.type),
    messageType:
      core.message?.type === 2 ? 'encrypted' : core.message?.payload ? 'plain' : undefined,
    mosaicName: firstMosaic?.mosaicId
      ? `${firstMosaic.mosaicId.namespaceId}:${firstMosaic.mosaicId.name}`
      : undefined,
    mosaicQuantity: firstMosaic?.quantity,
    confirmations:
      fallbackStatus === 'confirmed' && height > 0 ? Math.max(1, currentHeight - height + 1) : 0,
    raw: outer as unknown as Record<string, unknown>,
  };
}

function mapBlockListItem(item: NemtoolBlockListItem): NemBlock {
  const existing = blockByHeight.get(item.height);
  const mappedTxs: NemTransaction[] = Array.isArray(item.txes)
    ? item.txes.map((t) => mapListTx({ ...t, height: t.height || item.height }))
    : [];
  const txs = mappedTxs.length > 0 ? mappedTxs : existing?.transactions ?? [];
  const totalVolumeXem =
    typeof item.txAmount === 'number'
      ? microToXem(item.txAmount, 4)
      : Number(txs.reduce((s, t) => s + t.amountXem, 0).toFixed(4));
  const totalFeeXem =
    typeof item.txFee === 'number'
      ? microToXem(item.txFee, 4)
      : Number(txs.reduce((s, t) => s + t.feeXem, 0).toFixed(4));

  return {
    height: item.height,
    hash: item.hash || existing?.hash || deterministicHex(`block-${item.height}`),
    previousBlockHash: existing?.previousBlockHash || deterministicHex(`prev-${item.height}`),
    timestamp: nemTimestampToMs(item.timeStamp),
    harvester: normalizeAddress(item.harvester) || existing?.harvester || 'N/A',
    harvesterPublicKey: existing?.harvesterPublicKey || '',
    difficulty: existing?.difficulty || 0,
    txCount: txs.length > 0 ? txs.length : item.txFee && item.txFee > 0 ? 1 : 0,
    totalVolumeXem,
    totalFeeXem,
    blockRewardXem: totalFeeXem,
    sizeBytes: existing?.sizeBytes || 320 + txs.length * 410,
    version: existing?.version || 1744830465,
    signature: existing?.signature || '',
    transactions: txs,
  };
}

function mapBlockAtResponse(
  raw: NemtoolBlockAtResponse,
  summary?: NemBlock,
  knownTxsForHeight: NemTransaction[] = [],
): NemBlock {
  const rawTxs = Array.isArray(raw.transactions) ? raw.transactions : [];
  const mappedTxs: NemTransaction[] = rawTxs.map((tx, idx) => {
    const inner = tx.otherTrans;
    const core = inner ?? tx;
    const cosigFee = (tx.signatures ?? []).reduce((sum, s) => sum + (s?.fee ?? 0), 0);
    const totalFee = (tx.fee ?? 0) + (inner?.fee ?? 0) + cosigFee;
    const amountXem = microToXem(core.amount);
    const feeXem = microToXem(totalFee);
    const recipient = normalizeAddress(core.recipient) || 'N/A';

    // Match against known global tx from nemtool /tx/list to get authentic hash & sender address
    const matched = knownTxsForHeight.find(
      (k) =>
        (tx.signature && k.hash && k.recipient === recipient && Math.abs(k.amountXem - amountXem) < 0.0001) ||
        (k.typeCode === (tx.type ?? core.type ?? 257) && Math.abs(k.feeXem - feeXem) < 0.0001),
    );
    if (matched) {
      return {
        ...matched,
        message: matched.message ?? decodeHexMessage(core.message?.payload, core.message?.type),
        raw: tx as unknown as Record<string, unknown>,
        confirmations: Math.max(1, currentHeight - raw.height + 1),
      };
    }

    const firstMosaic = core.mosaics?.[0];
    return {
      hash: deterministicHex(`nemtool-tx-${raw.height}-${idx}-${tx.signature ?? tx.timeStamp ?? ''}`),
      height: raw.height,
      status: 'confirmed',
      kind: inner ? 'multisig' : classifyTransaction(core.type ?? tx.type, Boolean(firstMosaic)),
      typeCode: tx.type ?? core.type ?? 257,
      timestamp: nemTimestampToMs(core.timeStamp ?? tx.timeStamp ?? raw.timeStamp),
      deadline: nemTimestampToMs(core.deadline ?? tx.deadline ?? raw.timeStamp + 3600),
      sender: normalizeAddress(core.sender) || normalizeAddress(tx.signerAccount) || 'N/A',
      senderPublicKey: core.signer || tx.signer || '',
      recipient,
      amountXem,
      feeXem,
      message: decodeHexMessage(core.message?.payload, core.message?.type),
      messageType:
        core.message?.type === 2 ? 'encrypted' : core.message?.payload ? 'plain' : undefined,
      mosaicName: firstMosaic?.mosaicId
        ? `${firstMosaic.mosaicId.namespaceId}:${firstMosaic.mosaicId.name}`
        : undefined,
      mosaicQuantity: firstMosaic?.quantity,
      confirmations: Math.max(1, currentHeight - raw.height + 1),
      raw: tx as unknown as Record<string, unknown>,
    };
  });

  const finalTxs = mappedTxs.length > 0 ? mappedTxs : knownTxsForHeight;
  const totalVolumeXem = Number(finalTxs.reduce((s, t) => s + t.amountXem, 0).toFixed(4));
  const totalFeeXem = Number(finalTxs.reduce((s, t) => s + t.feeXem, 0).toFixed(4));

  return {
    height: raw.height,
    hash: summary?.hash || deterministicHex(`block-${raw.height}-${raw.signature ?? ''}`),
    previousBlockHash:
      raw.prevBlockHash?.data ||
      raw.previousBlockHash?.data ||
      summary?.previousBlockHash ||
      deterministicHex(`prev-${raw.height}`),
    timestamp: nemTimestampToMs(raw.timeStamp),
    harvester: summary?.harvester || 'N/A',
    harvesterPublicKey: raw.signer || '',
    difficulty: raw.difficulty ?? summary?.difficulty ?? 0,
    txCount: finalTxs.length,
    totalVolumeXem,
    totalFeeXem,
    blockRewardXem: totalFeeXem,
    sizeBytes: JSON.stringify(raw).length,
    version: raw.version ?? 1744830465,
    signature: raw.signature ?? '',
    transactions: finalTxs,
  };
}

function getAllTransactions(): NemTransaction[] {
  const seen = new Set<string>();
  const list: NemTransaction[] = [];
  for (const tx of indexedTransactions) {
    const key = tx.hash.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push(tx);
    }
  }
  for (const b of blocks) {
    for (const tx of b.transactions) {
      const key = tx.hash.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(tx);
      }
    }
  }
  return list.sort((a, b) => b.height - a.height || b.timestamp - a.timestamp);
}

function refreshConfirmations(): void {
  const top = currentHeight || blocks[0]?.height || 0;
  for (const tx of txByHash.values()) {
    if (tx.status === 'confirmed' && tx.height > 0) {
      tx.confirmations = Math.max(1, top - tx.height + 1);
    }
  }
}

function mergeAccountsIndex(): void {
  const merged = new Map<string, NemAccountSummary>();
  const coffeeNorm = normalizeAddress(COFFEE_ADDRESS);

  const upsert = (addr: string, patch: Partial<NemAccountSummary>) => {
    const norm = normalizeAddress(addr);
    if (!norm || !norm.startsWith('N')) return;
    const prev = merged.get(norm);
    const label =
      patch.label ||
      prev?.label ||
      (norm === coffeeNorm || norm === 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP'
        ? 'Dompet Donasi NemScan Vault'
        : undefined);
    merged.set(norm, {
      address: norm,
      label,
      balanceXem: patch.balanceXem ?? prev?.balanceXem ?? 0,
      vestedBalanceXem: patch.vestedBalanceXem ?? prev?.vestedBalanceXem ?? 0,
      importance: patch.importance ?? prev?.importance ?? 0,
      harvestedBlocks: Math.max(patch.harvestedBlocks ?? 0, prev?.harvestedBlocks ?? 0),
      txCount: Math.max(patch.txCount ?? 0, prev?.txCount ?? 0),
      lastActive: Math.max(patch.lastActive ?? 0, prev?.lastActive ?? 0),
    });
  };

  for (const a of richListAccounts) upsert(a.address, a);
  for (const h of harvesterAccounts) upsert(h.address, h);

  const txCounts = new Map<string, { count: number; lastActive: number }>();
  for (const tx of getAllTransactions()) {
    for (const addr of [tx.sender, tx.recipient]) {
      const norm = normalizeAddress(addr);
      if (!isValidNemAddress(norm)) continue;
      const prev = txCounts.get(norm);
      if (prev) {
        prev.count += 1;
        if (tx.timestamp > prev.lastActive) prev.lastActive = tx.timestamp;
      } else {
        txCounts.set(norm, { count: 1, lastActive: tx.timestamp });
      }
    }
  }
  for (const [addr, info] of txCounts.entries()) {
    upsert(addr, { txCount: info.count, lastActive: info.lastActive });
  }
  for (const blk of blocks) {
    if (isValidNemAddress(blk.harvester)) {
      upsert(blk.harvester, { lastActive: blk.timestamp });
    }
  }

  accountMap.clear();
  for (const [k, v] of merged.entries()) {
    accountMap.set(k, v);
  }
}

// ---------------------------------------------------------------------------
// Fetchers from https://explorer.nemtool.com
// ---------------------------------------------------------------------------
async function refreshMarketSnapshot(force = false): Promise<void> {
  if (!force && Date.now() - marketSnapshot.fetchedAt < 90_000) return;
  try {
    const data = await nemtoolPost<NemtoolMarketResponse>('/market/market', {}, 4000);
    const usd = Number(data?.usd);
    const cap = Number(data?.cap);
    const change = Number(data?.change24h);
    if (Number.isFinite(usd) && usd > 0) {
      marketSnapshot = {
        priceUsd: usd,
        marketCapUsd: Number.isFinite(cap) && cap > 0 ? cap : undefined,
        priceChange24h: Number.isFinite(change) ? change : undefined,
        fetchedAt: Date.now(),
      };
    } else {
      marketSnapshot = { fetchedAt: Date.now() };
    }
  } catch {
    // Keep last known snapshot silently
  }
}

async function fetchNemtoolBlockDetail(height: number): Promise<NemBlock | null> {
  if (!Number.isInteger(height) || height <= 0) return null;
  try {
    const raw = await nemtoolPost<NemtoolBlockAtResponse>('/block/at', { height }, 5000);
    if (!raw || typeof raw.height !== 'number') return null;

    const existing = blockByHeight.get(height);
    const knownTxs = getAllTransactions().filter((t) => t.height === height);
    const mapped = mapBlockAtResponse(raw, existing, knownTxs);
    blockByHeight.set(mapped.height, mapped);
    return mapped;
  } catch {
    return null;
  }
}

async function fetchNemtoolTxDetail(hash: string): Promise<NemTransaction | null> {
  const lower = hash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(lower)) return null;
  try {
    const data = await nemtoolPost<NemtoolTxDetailResponse>('/tx/tx', { hash: lower }, 5000);
    const mapped = mapDetailTx(data, lower, 'confirmed');
    if (mapped) {
      txByHash.set(mapped.hash.toLowerCase(), mapped);
      return mapped;
    }
  } catch {
    // Fall through
  }
  return null;
}

async function fetchNemtoolAccountDetail(address: string): Promise<NemAccountDetail | null> {
  const normalized = normalizeAddress(address);
  if (!isValidNemAddress(normalized)) return null;
  try {
    const [detail, rawTxs, rawMosaics, harvestSummary] = await Promise.all([
      nemtoolPost<NemtoolAccountDetailResponse>('/account/detail', { address: normalized }, 5000),
      nemtoolPost<NemtoolTxListItem[]>(
        '/account/detailTXList',
        { address: normalized, page: 1 },
        5000,
      ).catch(() => [] as NemtoolTxListItem[]),
      nemtoolPost<NemtoolAccountMosaicItem[]>(
        '/namespace/mosaicListByAddress',
        { address: normalized },
        4500,
      ).catch(() => [] as NemtoolAccountMosaicItem[]),
      nemtoolPost<NemtoolHarvestSummaryResponse>(
        '/account/loadHarvestBlocks',
        { address: normalized, page: 1 },
        4500,
      ).catch(() => null),
    ]);

    if (!detail?.address) return null;
    const addr = normalizeAddress(detail.address);
    const mappedTxs = (Array.isArray(rawTxs) ? rawTxs : []).slice(0, 50).map((t) => {
      const tx = mapListTx(t, 'confirmed');
      txByHash.set(tx.hash.toLowerCase(), tx);
      return tx;
    });

    const ownedMosaics = (Array.isArray(rawMosaics) ? rawMosaics : [])
      .filter((m) => m?.namespace && (m?.mosaic || m?.id))
      .map((m) => {
        const name = m.mosaic || m.id || '';
        const div = typeof m.div === 'number' && m.div >= 0 ? m.div : 0;
        const qty =
          typeof m.quantity === 'number'
            ? div > 0
              ? Number((m.quantity / 10 ** div).toFixed(Math.min(6, div)))
              : m.quantity
            : 0;
        return {
          name: `${m.namespace}:${name}`,
          quantity: qty,
        };
      });

    const harvestedList = blocks
      .filter((b) => normalizeAddress(b.harvester) === addr)
      .slice(0, 30)
      .map((b) => ({
        height: b.height,
        timestamp: b.timestamp,
        txCount: b.txCount,
        feeXem: b.totalFeeXem,
      }));

    const existingSummary = accountMap.get(addr);
    const coffeeNorm = normalizeAddress(COFFEE_ADDRESS);
    const summary: NemAccountSummary = {
      address: addr,
      label:
        detail.label ||
        existingSummary?.label ||
        (addr === coffeeNorm || addr === 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP'
          ? 'Dompet Donasi NemScan Vault'
          : undefined),
      balanceXem: microToXem(detail.balance),
      vestedBalanceXem: microToXem(detail.vestedBalance),
      importance: Number(((detail.importance ?? 0) * 100).toFixed(4)),
      harvestedBlocks: Math.max(
        detail.harvestedBlocks ?? 0,
        harvestSummary?.allBlocks ?? 0,
        existingSummary?.harvestedBlocks ?? 0,
      ),
      txCount: Math.max(mappedTxs.length, existingSummary?.txCount ?? 0),
      lastActive: mappedTxs[0]?.timestamp ?? existingSummary?.lastActive ?? Date.now(),
    };
    accountMap.set(addr, summary);

    return {
      ...summary,
      publicKey: detail.publicKey || '',
      transactions: mappedTxs,
      harvestedList,
      ownedMosaics,
    };
  } catch {
    return null;
  }
}

async function fetchRecentTransactions(): Promise<NemTransaction[]> {
  const [
    p1,
    p2,
    p3,
    mosaicPage,
    multisigPage,
    namespacePage,
    importancePage,
    aggregatePage,
    apostillePage,
  ] = await Promise.all([
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 1, type: '' }, 5000).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 2, type: '' }, 5000).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 3, type: '' }, 5000).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 1, type: 'mosaic' }, 4500).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 1, type: 'multisig' }, 4500).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 1, type: 'namespace' }, 4500).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 1, type: 'importance' }, 4500).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 1, type: 'aggregate' }, 4500).catch(() => []),
    nemtoolPost<NemtoolTxListItem[]>('/tx/list', { page: 1, type: 'apostille' }, 4500).catch(() => []),
  ]);

  const combined = new Map<string, NemTransaction>();
  for (const list of [
    p1,
    p2,
    p3,
    mosaicPage,
    multisigPage,
    namespacePage,
    importancePage,
    aggregatePage,
    apostillePage,
  ]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item?.hash) continue;
      const key = item.hash.toLowerCase();
      if (!combined.has(key)) {
        const mapped = mapListTx(item, 'confirmed');
        combined.set(key, mapped);
        txByHash.set(key, mapped);
      }
    }
  }
  return Array.from(combined.values()).sort(
    (a, b) => b.height - a.height || b.timestamp - a.timestamp,
  );
}

async function syncFromNemtool(): Promise<boolean> {
  const start = Date.now();
  try {
    const heightRes = await nemtoolGet<{ height?: number }>('/block/height', 5000);
    if (typeof heightRes?.height !== 'number' || heightRes.height <= 0) {
      return false;
    }
    const topHeight = heightRes.height;
    currentHeight = topHeight;
    lastSyncLatencyMs = Date.now() - start;

    const [
      blkPage1,
      blkPage2,
      blkPage3,
      txs,
      unconfirmedRaw,
      richRaw,
      harvestersRaw,
      mosaicsRaw,
      nodesRaw,
    ] = await Promise.all([
      nemtoolPost<NemtoolBlockListItem[]>('/block/list', { page: 1 }, 5000).catch(() => []),
      nemtoolPost<NemtoolBlockListItem[]>('/block/list', { page: 2 }, 5000).catch(() => []),
      nemtoolPost<NemtoolBlockListItem[]>('/block/list', { page: 3 }, 5000).catch(() => []),
      fetchRecentTransactions(),
      nemtoolPost<NemtoolTxListItem[]>('/tx/unconfirmedTXList', {}, 4000).catch(() => []),
      nemtoolPost<NemtoolRichAccountItem[]>('/account/accountList', { page: 1 }, 5000).catch(() => []),
      nemtoolPost<NemtoolHarvesterItem[]>('/account/harvesterList', { page: 1 }, 5000).catch(() => []),
      nemtoolPost<NemtoolMosaicListItem[]>('/mosaic/mosaicList', { page: 1 }, 5000).catch(() => []),
      nemtoolPost<NemtoolNodeItem[]>('/node/list', {}, 5000).catch(() => []),
    ]);

    const mergedBlocks = new Map<number, NemBlock>();
    for (const page of [blkPage1, blkPage2, blkPage3]) {
      if (!Array.isArray(page)) continue;
      for (const item of page) {
        if (!item?.height) continue;
        const mapped = mapBlockListItem(item);
        mergedBlocks.set(mapped.height, mapped);
      }
    }

    if (txs.length > 0) {
      indexedTransactions = txs;
    }

    // Attach known transactions from /tx/list to matching blocks and pull recent active block headers
    const txByHeight = new Map<number, NemTransaction[]>();
    for (const tx of indexedTransactions) {
      const list = txByHeight.get(tx.height) ?? [];
      list.push(tx);
      txByHeight.set(tx.height, list);
    }

    for (const [h, blk] of mergedBlocks.entries()) {
      const matching = txByHeight.get(h);
      if (matching && matching.length > 0) {
        blk.transactions = matching;
        blk.txCount = matching.length;
        blk.totalVolumeXem = Number(matching.reduce((s, t) => s + t.amountXem, 0).toFixed(4));
        blk.totalFeeXem = Number(matching.reduce((s, t) => s + t.feeXem, 0).toFixed(4));
        blk.blockRewardXem = blk.totalFeeXem;
      }
    }

    // Ensure recent active transaction heights also appear in blocks list
    const missingActiveHeights = Array.from(txByHeight.keys())
      .filter((h) => h > 0 && h <= topHeight && !mergedBlocks.has(h))
      .sort((a, b) => b - a)
      .slice(0, 12);

    if (missingActiveHeights.length > 0) {
      const activeDetails = await Promise.all(
        missingActiveHeights.map(async (h) => {
          try {
            const raw = await nemtoolPost<NemtoolBlockAtResponse>('/block/at', { height: h }, 4000);
            if (!raw?.height) return null;
            return mapBlockAtResponse(raw, undefined, txByHeight.get(h) ?? []);
          } catch {
            return null;
          }
        }),
      );
      for (const blk of activeDetails) {
        if (blk) mergedBlocks.set(blk.height, blk);
      }
    }

    if (mergedBlocks.size > 0) {
      blocks = Array.from(mergedBlocks.values()).sort((a, b) => b.height - a.height);
      blockByHeight.clear();
      for (const blk of blocks) {
        blockByHeight.set(blk.height, blk);
      }
    }

    if (Array.isArray(unconfirmedRaw)) {
      unconfirmedTxs = unconfirmedRaw.slice(0, 30).map((t) => mapListTx(t, 'unconfirmed'));
      unconfirmedCount = unconfirmedTxs.length;
    }

    if (Array.isArray(richRaw) && richRaw.length > 0) {
      richListAccounts = richRaw
        .filter((a) => a?.address)
        .map((a) => ({
          address: normalizeAddress(a.address),
          balanceXem: microToXem(a.balance, 2),
          vestedBalanceXem: 0,
          importance: Number(((a.importance ?? 0) * 100).toFixed(4)),
          harvestedBlocks: 0,
          txCount: 0,
          lastActive: nemTimestampToMs(a.timeStamp),
        }));
    }

    if (Array.isArray(harvestersRaw) && harvestersRaw.length > 0) {
      harvesterAccounts = harvestersRaw
        .filter((h) => h?.address)
        .map((h) => ({
          address: normalizeAddress(h.address),
          label: h.remark?.trim() || undefined,
          balanceXem: 0,
          vestedBalanceXem: 0,
          importance: Number(((h.importance ?? 0) * 100).toFixed(4)),
          harvestedBlocks: h.blocks ?? 0,
          txCount: 0,
          lastActive: Date.now(),
        }));
    }

    if (Array.isArray(mosaicsRaw) && mosaicsRaw.length > 0) {
      mosaicList = mosaicsRaw
        .filter((m) => m?.mosaicID || (m?.namespace && m?.mosaicName))
        .map((m) => {
          const name = m.mosaicID || `${m.namespace}:${m.mosaicName}`;
          const div = typeof m.divisibility === 'number' && m.divisibility >= 0 ? m.divisibility : 0;
          const totalQuantity =
            typeof m.initialSupply === 'number' ? m.initialSupply : 0;
          return {
            name: div > 0 ? name : name,
            namespace: m.namespace || name.split(':')[0] || 'nem',
            kind: 'mosaic' as const,
            txCount: 1,
            totalQuantity,
            lastHeight: m.height ?? topHeight,
            lastTimestamp: nemTimestampToMs(m.timeStamp),
          };
        });
    }

    if (Array.isArray(nodesRaw) && nodesRaw.length > 0) {
      nemtoolNodesRaw = nodesRaw;
      knownNodeUrls.clear();
      knownNodeUrls.add(NEMTOOL_BASE_URL);
      for (const n of nodesRaw) {
        if (n?.host && n?.port) {
          const proto = n.port === 7891 ? 'https' : 'http';
          knownNodeUrls.add(`${proto}://${n.host}:${n.port}`);
        }
      }
      cachedNodeScan = null;
    }

    mergeAccountsIndex();
    refreshConfirmations();
    sourceMode = 'live-node';
    activeNodeUrl = NEMTOOL_BASE_URL;
    nemtoolReachable = true;
    lastUpdated = Date.now();
    return true;
  } catch {
    nemtoolReachable = false;
    return false;
  }
}

async function pollNewBlocksFromNemtool(): Promise<NemBlock | null> {
  const start = Date.now();
  try {
    const heightRes = await nemtoolGet<{ height?: number }>('/block/height', 4000);
    if (typeof heightRes?.height !== 'number' || heightRes.height <= 0) return null;
    lastSyncLatencyMs = Date.now() - start;
    nemtoolReachable = true;

    if (heightRes.height <= currentHeight) return null;

    const latestPage = await nemtoolPost<NemtoolBlockListItem[]>('/block/list', { page: 1 }, 4500);
    if (!Array.isArray(latestPage) || latestPage.length === 0) return null;

    currentHeight = heightRes.height;
    let newest: NemBlock | null = null;

    for (const item of latestPage) {
      if (!item?.height) continue;
      const mapped = mapBlockListItem(item);
      if (!newest || mapped.height > newest.height) newest = mapped;
      blockByHeight.set(mapped.height, mapped);
    }

    const merged = Array.from(blockByHeight.values())
      .sort((a, b) => b.height - a.height)
      .slice(0, 60);
    blocks = merged;
    refreshConfirmations();
    lastUpdated = Date.now();
    return newest;
  } catch {
    return null;
  }
}

async function buildNodesResponse(forceRefresh = false): Promise<NodesResponse> {
  const now = Date.now();
  if (!forceRefresh && cachedNodeScan && now - cachedNodeScan.at < 30_000) {
    return cachedNodeScan.data;
  }

  if (forceRefresh || nemtoolNodesRaw.length === 0) {
    try {
      const start = Date.now();
      const [nodesRaw, heightRes] = await Promise.all([
        nemtoolPost<NemtoolNodeItem[]>('/node/list', {}, 5000),
        nemtoolGet<{ height?: number }>('/block/height', 4000).catch(() => null),
      ]);
      if (Array.isArray(nodesRaw) && nodesRaw.length > 0) {
        nemtoolNodesRaw = nodesRaw;
        lastSyncLatencyMs = Date.now() - start;
        nemtoolReachable = true;
      }
      if (typeof heightRes?.height === 'number' && heightRes.height > 0) {
        currentHeight = heightRes.height;
      }
    } catch {
      // Keep cached nodes if temporarily unreachable
    }
  }

  const primaryEntry: NemNodeInfo = {
    id: 'explorer-nemtool-primary',
    name: NEMTOOL_SOURCE_NAME,
    url: NEMTOOL_BASE_URL,
    host: NEMTOOL_SOURCE_NAME,
    protocol: 'HTTPS',
    region: 'Global',
    role: 'Sumber Data Utama',
    status: nemtoolReachable ? 'online' : 'offline',
    isActive: true,
    height: currentHeight > 0 ? currentHeight : null,
    latencyMs: lastSyncLatencyMs,
    version: 'NIS1 API',
    nodeReportedName: 'NEM BlockChain Explorer (nemtool.com)',
    sourceLabel: NEMTOOL_SOURCE_NAME,
    sourceUrl: NEMTOOL_BASE_URL,
    lastChecked: now,
  };

  const listedNodes: NemNodeInfo[] = nemtoolNodesRaw
    .filter((n) => n?.host && (n.port === 7890 || n.port === 7891))
    .slice(0, 120)
    .map((n, idx) => {
      const host = String(n.host).trim();
      const port = Number(n.port);
      const isHttps = port === 7891;
      const url = `${isHttps ? 'https' : 'http'}://${host}:${port}`;
      knownNodeUrls.add(url);
      return {
        id: `nemtool-${idx}-${host}-${port}`,
        name: n.name?.trim() || host,
        url,
        host: `${host}:${port}`,
        protocol: isHttps ? 'HTTPS' : 'HTTP',
        region: 'Jaringan Global',
        role: n.superNodeID ? `Supernode #${n.superNodeID}` : 'Node Publik NIS1',
        status: n.height === 1 ? 'online' : 'standby',
        isActive: false,
        height: n.height === 1 && currentHeight > 0 ? currentHeight : null,
        latencyMs: null,
        version: n.version ?? null,
        nodeReportedName: n.name?.trim() ?? null,
        sourceLabel: NEMTOOL_SOURCE_NAME,
        sourceUrl: `${NEMTOOL_BASE_URL}/#/nodelist`,
        lastChecked: now,
      };
    });

  const allNodes = [primaryEntry, ...listedNodes];
  const sources: NodeSourceSummary[] = [
    {
      id: 'explorer-nemtool',
      label: `API ${NEMTOOL_SOURCE_NAME}`,
      url: NEMTOOL_BASE_URL,
      status: nemtoolReachable ? 'ok' : 'unavailable',
      count: listedNodes.length + 1,
    },
  ];

  const response: NodesResponse = {
    activeNodeUrl: NEMTOOL_BASE_URL,
    activeNodeName: NEMTOOL_SOURCE_NAME,
    source: sourceMode,
    lastUpdated: now,
    totalScanned: allNodes.length,
    sources,
    nodes: allNodes,
  };
  cachedNodeScan = { data: response, at: now };
  return response;
}

// ---------------------------------------------------------------------------
// Response Builders
// ---------------------------------------------------------------------------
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
  const consecutiveDiffs: number[] = [];
  for (let i = 0; i < Math.min(15, blocks.length - 1); i++) {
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
      : 60;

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
    nodeName: NEMTOOL_SOURCE_NAME,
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

function buildAccountDetailFromCache(address: string): NemAccountDetail | null {
  const normalized = normalizeAddress(address);
  if (!isValidNemAddress(normalized)) return null;

  const summary = accountMap.get(normalized);
  const relatedTxs = getAllTransactions().filter(
    (t) =>
      normalizeAddress(t.sender) === normalized ||
      normalizeAddress(t.recipient) === normalized,
  );
  const harvestedList = blocks
    .filter((b) => normalizeAddress(b.harvester) === normalized)
    .map((b) => ({
      height: b.height,
      timestamp: b.timestamp,
      txCount: b.txCount,
      feeXem: b.totalFeeXem,
    }));

  if (!summary && relatedTxs.length === 0 && harvestedList.length === 0) return null;

  return {
    ...(summary ?? {
      address: normalized,
      balanceXem: 0,
      vestedBalanceXem: 0,
      importance: 0,
      harvestedBlocks: harvestedList.length,
      txCount: relatedTxs.length,
      lastActive: relatedTxs[0]?.timestamp ?? Date.now(),
    }),
    publicKey: '',
    transactions: relatedTxs,
    harvestedList,
  };
}

// ---------------------------------------------------------------------------
// SSE Broadcasting
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
const app = express();
app.use(express.json());

app.get('/api/overview', (_req: Request, res: Response) => {
  res.json({
    stats: buildStats(),
    blocks: blocks.slice(0, 30),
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
  res.json({
    total: mosaicList.length,
    mosaics: mosaicList,
  });
});

app.get('/api/blocks', (req: Request, res: Response) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 25));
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
  if (cached && cached.signature) {
    res.json(cached);
    return;
  }
  const detail = await fetchNemtoolBlockDetail(height);
  if (detail) {
    res.json(detail);
    return;
  }
  if (cached) {
    res.json(cached);
    return;
  }
  res.status(404).json({ error: `Blok #${height} belum tersedia di ${NEMTOOL_SOURCE_NAME}.` });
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
    if (tx.kind in counts) counts[tx.kind] += 1;
  }

  let list = all;
  if (typeFilter === 'mempool') {
    list = unconfirmedTxs;
  } else if (typeFilter !== 'all') {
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
  const liveTx = await fetchNemtoolTxDetail(hash);
  if (liveTx) {
    res.json(liveTx);
    return;
  }
  const cached =
    txByHash.get(hash) ?? unconfirmedTxs.find((t) => t.hash.toLowerCase() === hash);
  if (cached) {
    res.json(cached);
    return;
  }
  res.status(404).json({ error: `Transaksi tidak ditemukan di ${NEMTOOL_SOURCE_NAME}.` });
});

app.get('/api/accounts', (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().toLowerCase().replace(/-/g, '');
  let list = Array.from(accountMap.values()).sort(
    (a, b) => b.balanceXem - a.balanceXem || b.harvestedBlocks - a.harvestedBlocks || b.txCount - a.txCount,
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
  const rawAddress = normalizeAddress(String(req.params.address || ''));
  const liveDetail = await fetchNemtoolAccountDetail(rawAddress);
  if (liveDetail) {
    res.json(liveDetail);
    return;
  }
  const cached = buildAccountDetailFromCache(rawAddress);
  if (!cached) {
    res.status(404).json({ error: `Alamat akun tidak ditemukan di ${NEMTOOL_SOURCE_NAME}.` });
    return;
  }
  res.json(cached);
});

app.get('/api/search', async (req: Request, res: Response) => {
  const rawQuery = String(req.query.q || '').trim();
  if (!rawQuery) {
    res.json({ type: 'not_found', query: rawQuery });
    return;
  }

  const cleanNoDash = rawQuery.replace(/[\s-]/g, '');
  const numericCandidate = rawQuery
    .replace(/^(blok|block)\s*/i, '')
    .replace(/^[#]/, '')
    .replace(/[.,\s]/g, '');

  // 1. Block height
  if (/^\d+$/.test(numericCandidate)) {
    const height = Number(numericCandidate);
    const liveBlock = await fetchNemtoolBlockDetail(height);
    if (liveBlock) {
      res.json({ type: 'block', query: rawQuery, block: liveBlock });
      return;
    }
    const localBlock = blockByHeight.get(height);
    if (localBlock) {
      res.json({ type: 'block', query: rawQuery, block: localBlock });
      return;
    }
  }

  // 2. Hex hash (tx hash / block hash)
  if (/^[a-fA-F0-9]{6,64}$/.test(cleanNoDash)) {
    const lower = cleanNoDash.toLowerCase();

    if (lower.length === 64) {
      const liveTx = await fetchNemtoolTxDetail(lower);
      if (liveTx) {
        res.json({ type: 'transaction', query: rawQuery, transaction: liveTx });
        return;
      }
    }

    const cachedTx =
      txByHash.get(lower) ??
      Array.from(txByHash.values()).find((t) => t.hash.toLowerCase().startsWith(lower)) ??
      unconfirmedTxs.find((t) => t.hash.toLowerCase().startsWith(lower));
    if (cachedTx) {
      res.json({ type: 'transaction', query: rawQuery, transaction: cachedTx });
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
  }

  // 3. NEM address
  const upper = cleanNoDash.toUpperCase();
  if (isValidNemAddress(upper)) {
    const liveAccount = await fetchNemtoolAccountDetail(upper);
    if (liveAccount) {
      res.json({ type: 'account', query: rawQuery, account: liveAccount });
      return;
    }
    const cachedAccount = buildAccountDetailFromCache(upper);
    if (cachedAccount) {
      res.json({ type: 'account', query: rawQuery, account: cachedAccount });
      return;
    }
  }

  // 4. Label / partial address / message / mosaic search in nemtool cache
  const qLower = rawQuery.toLowerCase();
  const cleanLower = cleanNoDash.toLowerCase();
  const labelMatch = Array.from(accountMap.values()).find(
    (a) =>
      a.label?.toLowerCase().includes(qLower) ||
      a.address.toLowerCase().includes(cleanLower),
  );
  if (labelMatch) {
    const detail = (await fetchNemtoolAccountDetail(labelMatch.address)) ?? buildAccountDetailFromCache(labelMatch.address);
    if (detail) {
      res.json({ type: 'account', query: rawQuery, account: detail });
      return;
    }
  }

  const txMatch = getAllTransactions().find(
    (t) =>
      t.message?.toLowerCase().includes(qLower) ||
      t.mosaicName?.toLowerCase().includes(qLower),
  );
  if (txMatch) {
    res.json({ type: 'transaction', query: rawQuery, transaction: txMatch });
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
    const data = await buildNodesResponse(forceRefresh);
    res.json(data);
  } catch {
    res.status(500).json({ error: `Gagal memuat daftar node dari ${NEMTOOL_SOURCE_NAME}.` });
  }
});

app.post('/api/node/reconnect', async (req: Request, res: Response) => {
  const requestedUrl =
    typeof req.body?.url === 'string' ? req.body.url.trim() : undefined;

  if (requestedUrl && !knownNodeUrls.has(requestedUrl)) {
    res.status(400).json({ error: `URL tidak ada dalam daftar node ${NEMTOOL_SOURCE_NAME}.` });
    return;
  }

  const connected = await syncFromNemtool();
  await refreshMarketSnapshot(true);
  if (connected) {
    broadcastEvent('source', { stats: buildStats() });
  }
  res.json({
    connected,
    stats: buildStats(),
    nodes: await buildNodesResponse(true),
  });
});

// ---------------------------------------------------------------------------
// Official NEM Supernode Program API (https://nem.io/supernode/api)
// ---------------------------------------------------------------------------
const SUPERNODE_API_BASE = 'https://nem.io/supernode/api';
const SUPERNODE_WEB_URL = 'https://nem.io/supernode';

interface RawSupernodeListItem {
  id: number;
  name?: string;
  endpoint?: string;
  status?: string;
}

interface RawSupernodeDetail {
  id: number;
  name?: string;
  endpoint?: string;
  status?: string;
  mainPublicKey?: string;
  remotePublicKey?: string;
  lastPayoutRound?: number | null;
  lastResultsRound?: number | null;
  rewardCount?: number;
  totalRewardsEarned?: number;
}

interface RawSupernodePayout {
  amount?: number;
  fromRoundId?: number;
  toRoundId?: number;
  isPaid?: boolean;
  timestamp?: string;
  transactionHash?: string;
}

interface RawSupernodeRoundDetails {
  balance?: { actual?: number; expected?: number; timestamp?: string };
  bandwidth?: { downloadSpeed?: number; timestamp?: string };
  chainHeight?: { actual?: number; expected?: number; timestamp?: string };
  chainPart?: { actual?: string; expected?: string; timestamp?: string };
  computingPower?: { elapsedTime?: number; timestamp?: string };
  ping?: { samples?: number[]; timestamp?: string };
  responsiveness?: { elapsedTime?: number; timestamp?: string };
  version?: { actual?: string; expected?: string; timestamp?: string };
}

function normalizeSupernodeStatus(raw?: string): SupernodeStatus {
  const s = (raw || '').toLowerCase();
  if (s === 'active') return 'active';
  if (s === 'inactive') return 'inactive';
  return 'stale';
}

const supernodesCache = new Map<string, { data: SupernodesResponse; at: number }>();
const supernodeCountsCache: { counts: { active: number; inactive: number; stale: number }; at: number } = {
  counts: { active: 0, inactive: 0, stale: 0 },
  at: 0,
};

async function fetchSupernodesByStatus(status: SupernodeStatus): Promise<SupernodeSummary[]> {
  const raw = await fetchJsonWithTimeout<RawSupernodeListItem[]>(
    `${SUPERNODE_API_BASE}/nodes?status=${status}&count=100`,
    undefined,
    6000,
  );
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((n) => n && typeof n.id === 'number')
    .map((n) => ({
      id: n.id,
      name: n.name?.trim() || `Supernode #${n.id}`,
      endpoint: n.endpoint?.trim() || '',
      status: normalizeSupernodeStatus(n.status || status),
    }));
}

async function getSupernodesList(
  filter: SupernodeStatus | 'all',
  forceRefresh = false,
): Promise<SupernodesResponse> {
  const now = Date.now();
  const cached = supernodesCache.get(filter);
  if (!forceRefresh && cached && now - cached.at < 60_000) {
    return cached.data;
  }

  let nodes: SupernodeSummary[] = [];
  if (filter === 'all' || forceRefresh || now - supernodeCountsCache.at >= 120_000) {
    const [activeList, inactiveList, staleList] = await Promise.all([
      fetchSupernodesByStatus('active').catch(() => [] as SupernodeSummary[]),
      fetchSupernodesByStatus('inactive').catch(() => [] as SupernodeSummary[]),
      fetchSupernodesByStatus('stale').catch(() => [] as SupernodeSummary[]),
    ]);
    supernodeCountsCache.counts = {
      active: activeList.length,
      inactive: inactiveList.length,
      stale: staleList.length,
    };
    supernodeCountsCache.at = now;

    if (filter === 'active') nodes = activeList;
    else if (filter === 'inactive') nodes = inactiveList;
    else if (filter === 'stale') nodes = staleList;
    else {
      const seen = new Set<number>();
      for (const item of [...activeList, ...inactiveList, ...staleList]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          nodes.push(item);
        }
      }
    }
  } else {
    nodes = await fetchSupernodesByStatus(filter);
  }

  const response: SupernodesResponse = {
    sourceUrl: SUPERNODE_WEB_URL,
    filter,
    counts: supernodeCountsCache.counts,
    lastUpdated: now,
    nodes,
  };
  supernodesCache.set(filter, { data: response, at: now });
  return response;
}

app.get('/api/supernodes', async (req: Request, res: Response) => {
  const rawStatus = String(req.query.status || 'active').toLowerCase();
  const filter: SupernodeStatus | 'all' =
    rawStatus === 'inactive' || rawStatus === 'stale' || rawStatus === 'all'
      ? rawStatus
      : 'active';
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

  try {
    const data = await getSupernodesList(filter, forceRefresh);
    res.json(data);
  } catch {
    res.status(502).json({ error: 'Gagal memuat daftar supernode dari nem.io/supernode.' });
  }
});

app.get('/api/supernodes/:id', async (req: Request, res: Response) => {
  const rawId = String(req.params.id || '').trim();
  if (!/^\d+$/.test(rawId)) {
    res.status(400).json({ error: 'ID supernode tidak valid.' });
    return;
  }
  const id = Number(rawId);

  try {
    const [detail, payoutsRaw] = await Promise.all([
      fetchJsonWithTimeout<RawSupernodeDetail>(`${SUPERNODE_API_BASE}/node/${id}`, undefined, 5500),
      fetchJsonWithTimeout<RawSupernodePayout[]>(
        `${SUPERNODE_API_BASE}/node/${id}/payouts?count=10`,
        undefined,
        5000,
      ).catch(() => [] as RawSupernodePayout[]),
    ]);

    if (!detail || typeof detail.id !== 'number') {
      res.status(404).json({ error: 'Supernode tidak ditemukan.' });
      return;
    }

    let roundTests: SupernodeRoundTests | null = null;
    if (typeof detail.lastResultsRound === 'number' && detail.lastResultsRound > 0) {
      try {
        const rd = await fetchJsonWithTimeout<RawSupernodeRoundDetails>(
          `${SUPERNODE_API_BASE}/node/${id}/details/round/${detail.lastResultsRound}`,
          undefined,
          4500,
        );
        const pingSamples = Array.isArray(rd?.ping?.samples)
          ? rd.ping.samples.filter((v) => typeof v === 'number' && Number.isFinite(v))
          : [];
        const pingAvgMs =
          pingSamples.length > 0
            ? Math.round(pingSamples.reduce((a, b) => a + b, 0) / pingSamples.length)
            : undefined;
        roundTests = {
          balanceActual: rd?.balance?.actual,
          balanceExpected: rd?.balance?.expected,
          versionActual: rd?.version?.actual,
          versionExpected: rd?.version?.expected,
          chainHeightActual: rd?.chainHeight?.actual,
          chainHeightExpected: rd?.chainHeight?.expected,
          bandwidthSpeed: rd?.bandwidth?.downloadSpeed,
          responsivenessMs: rd?.responsiveness?.elapsedTime,
          computingPowerMs: rd?.computingPower?.elapsedTime,
          pingAvgMs,
          chainPartPass:
            Boolean(rd?.chainPart?.actual && rd?.chainPart?.expected) &&
            rd.chainPart?.actual === rd.chainPart?.expected,
          timestamp:
            rd?.bandwidth?.timestamp ||
            rd?.chainHeight?.timestamp ||
            rd?.version?.timestamp,
        };
      } catch {
        roundTests = null;
      }
    }

    const payouts: SupernodePayout[] = (Array.isArray(payoutsRaw) ? payoutsRaw : []).map((p) => ({
      amountXem: microToXem(p.amount, 2),
      fromRoundId: p.fromRoundId ?? 0,
      toRoundId: p.toRoundId ?? 0,
      isPaid: Boolean(p.isPaid),
      timestamp: p.timestamp || '',
      transactionHash: (p.transactionHash || '').toLowerCase(),
    }));

    const payload: SupernodeDetail = {
      id: detail.id,
      name: detail.name?.trim() || `Supernode #${detail.id}`,
      endpoint: detail.endpoint?.trim() || '',
      status: normalizeSupernodeStatus(detail.status),
      mainPublicKey: detail.mainPublicKey || '',
      remotePublicKey: detail.remotePublicKey || '',
      lastPayoutRound: detail.lastPayoutRound ?? null,
      lastResultsRound: detail.lastResultsRound ?? null,
      rewardCount: detail.rewardCount ?? 0,
      totalRewardsEarnedXem: microToXem(detail.totalRewardsEarned, 2),
      payouts,
      roundTests,
      sourceUrl: `${SUPERNODE_WEB_URL}/#/node/${id}`,
    };

    res.json(payload);
  } catch {
    res.status(502).json({ error: 'Gagal memuat detail supernode dari nem.io/supernode.' });
  }
});

// ---------------------------------------------------------------------------
// Namespaces, Mosaic Transfers & Polls from https://explorer.nemtool.com
// ---------------------------------------------------------------------------
interface NemtoolRootNamespaceItem {
  namespace?: string;
  rootNamespace?: string;
  creator?: string;
  height?: number;
  timeStamp?: number;
  expiredTime?: number;
}

interface NemtoolMosaicTransferItem {
  hash?: string;
  sender?: string;
  recipient?: string;
  timeStamp?: number;
  namespace?: string;
  mosaic?: string;
  quantity?: number;
  div?: number;
}

interface NemtoolPollListItem {
  id?: string;
  address?: string;
  title?: string;
  type?: number;
  doe?: number;
}

interface NemtoolPollDetailItem {
  _id?: string;
  id?: string;
  address?: string;
  creator?: string;
  title?: string;
  description?: string;
  type?: number;
  doe?: number;
  strings?: string[];
  multiple?: number | boolean;
}

app.get('/api/namespaces', async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  try {
    const raw = await nemtoolPost<NemtoolRootNamespaceItem[]>(
      '/namespace/rootNamespaceList',
      { page },
      6000,
    );
    const namespaces: NamespaceEntry[] = (Array.isArray(raw) ? raw : [])
      .filter((n) => n?.namespace || n?.rootNamespace)
      .map((n) => ({
        namespace: n.namespace || n.rootNamespace || '',
        rootNamespace: n.rootNamespace || n.namespace || '',
        creator: normalizeAddress(n.creator),
        height: n.height ?? 0,
        timestamp: nemTimestampToMs(n.timeStamp),
        expiredTime: n.expiredTime ? nemTimestampToMs(n.expiredTime) : 0,
      }));
    res.json({ total: namespaces.length, namespaces });
  } catch {
    res.status(502).json({ error: `Gagal memuat namespace dari ${NEMTOOL_SOURCE_NAME}.` });
  }
});

app.get('/api/mosaic-transfers', async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  try {
    const raw = await nemtoolPost<NemtoolMosaicTransferItem[]>(
      '/mosaic/mosaicTransferList',
      { page },
      6000,
    );
    const transfers: MosaicTransferEntry[] = (Array.isArray(raw) ? raw : [])
      .filter((t) => t?.hash)
      .map((t) => ({
        hash: (t.hash || '').toLowerCase(),
        sender: normalizeAddress(t.sender),
        recipient: normalizeAddress(t.recipient),
        timestamp: nemTimestampToMs(t.timeStamp),
        namespace: t.namespace || 'nem',
        mosaic: t.mosaic || '',
        quantity: typeof t.quantity === 'number' ? t.quantity : 0,
        div: typeof t.div === 'number' ? t.div : 0,
      }));
    res.json({ total: transfers.length, transfers });
  } catch {
    res.status(502).json({ error: `Gagal memuat transfer mosaik dari ${NEMTOOL_SOURCE_NAME}.` });
  }
});

let cachedPolls: { polls: PollSummary[]; at: number } | null = null;

app.get('/api/polls', async (req: Request, res: Response) => {
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  const now = Date.now();
  try {
    if (!forceRefresh && cachedPolls && now - cachedPolls.at < 120_000) {
      res.json({ total: cachedPolls.polls.length, polls: cachedPolls.polls });
      return;
    }
    const raw = await nemtoolPost<NemtoolPollListItem[]>('/poll/list', {}, 6000);
    const polls: PollSummary[] = (Array.isArray(raw) ? raw : [])
      .filter((p) => p?.id && p?.title)
      .map((p) => ({
        id: String(p.id),
        address: normalizeAddress(p.address),
        title: String(p.title),
        type: p.type ?? 0,
        doe: typeof p.doe === 'number' ? p.doe : 0,
      }));
    cachedPolls = { polls, at: now };
    res.json({ total: polls.length, polls });
  } catch {
    res.status(502).json({ error: `Gagal memuat polling dari ${NEMTOOL_SOURCE_NAME}.` });
  }
});

app.get('/api/polls/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!/^[a-f0-9]{16,40}$/i.test(id)) {
    res.status(400).json({ error: 'ID polling tidak valid.' });
    return;
  }
  try {
    const raw = await nemtoolPost<NemtoolPollDetailItem>('/poll/poll', { id }, 5500);
    if (!raw || (!raw._id && !raw.id)) {
      res.status(404).json({ error: 'Polling tidak ditemukan.' });
      return;
    }
    const detail: PollDetail = {
      id: String(raw._id || raw.id),
      address: normalizeAddress(raw.address),
      creator: normalizeAddress(raw.creator),
      title: raw.title || 'Polling',
      description: raw.description || '',
      type: raw.type ?? 0,
      doe: typeof raw.doe === 'number' ? raw.doe : 0,
      strings: Array.isArray(raw.strings) ? raw.strings.map(String) : [],
      multiple: Boolean(raw.multiple),
    };
    res.json(detail);
  } catch {
    res.status(502).json({ error: `Gagal memuat detail polling dari ${NEMTOOL_SOURCE_NAME}.` });
  }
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
  // Initial full sync exclusively from https://explorer.nemtool.com
  await Promise.all([syncFromNemtool(), refreshMarketSnapshot(true)]);

  // Poll new blocks every 12 seconds from explorer.nemtool.com
  setInterval(async () => {
    const newest = await pollNewBlocksFromNemtool();
    if (newest) {
      broadcastEvent('new-block', {
        block: newest,
        stats: buildStats(),
        chart: buildChart(),
        unconfirmedCount,
        unconfirmedTxs: unconfirmedTxs.slice(0, 20),
      });
    }
  }, 12_000);

  // Full background refresh (transactions, mempool, rich list, harvesters, mosaics, market) every 45s
  setInterval(async () => {
    await Promise.all([syncFromNemtool(), refreshMarketSnapshot()]);
    broadcastEvent('source', { stats: buildStats() });
  }, 45_000);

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
    console.log(
      `NemScan server berjalan di http://localhost:${PORT} (sumber: ${NEMTOOL_SOURCE_NAME}, height: ${currentHeight})`,
    );
  });
}

bootstrap().catch((err) => {
  console.error('Gagal memulai server NemScan:', err);
  process.exit(1);
});
