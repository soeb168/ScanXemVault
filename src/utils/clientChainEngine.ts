import type {
  ChartPoint,
  MosaicAssetSummary,
  NemAccountDetail,
  NemAccountSummary,
  NemBlock,
  NemNodeInfo,
  NemTransaction,
  NetworkStats,
  NodesResponse,
  OverviewResponse,
  SearchResult,
  TransactionKind,
} from '../types/explorer';

// Lightweight client-side chain engine used automatically when deployed to a
// static host such as GitHub Pages (where Express /api routes are unavailable).
const KNOWN_ACCOUNTS = [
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
  { address: 'NA9W3Y5A7C9E3G5J7L9N3P5R7T9V3X5Z7B9D3F5H', label: 'Dompet Vault Alpha', balance: 445_220 },
  { address: 'NB5K7M9P3R5T7V9X3Z5B7D9F3H5J7L9N3P5R7T9V', label: 'Merchant Kopi Kripto', balance: 68_490 },
];

const SAMPLE_MESSAGES = [
  'Setoran ke brankas Vault #04',
  'Transfer likuiditas node',
  'Traktir kopi pengembang',
  'Pembaruan delegasi harvest',
  'Pembayaran invoice #8812',
  'Settlement antar dompet',
  'Pembelian mosaik edisi terbatas',
  '',
  '',
];

const SAMPLE_MOSAICS = [
  'nem:xem',
  'vault:proof-key',
  'kopi:roast-token',
  'idn:rupiah-note',
  'nusantara:badge',
];

function pseudoHex(seed: string, length = 64): string {
  let out = '';
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let round = 0; out.length < length; round++) {
    for (let i = 0; i < seed.length; i++) {
      const ch = seed.charCodeAt(i) + round * 13;
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    out += (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }
  return out.slice(0, length);
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class ClientChainEngine {
  private blocks: NemBlock[] = [];
  private unconfirmedTxs: NemTransaction[] = [];
  private accounts = new Map<string, NemAccountSummary>();
  private currentHeight = 5_152_840;
  private currentDifficulty = 152_400_000_000_000;
  private lastUpdated = Date.now();

  constructor() {
    this.seed();
  }

  private upsertAccount(address: string, timestamp: number): NemAccountSummary {
    const existing = this.accounts.get(address);
    if (existing) {
      existing.lastActive = Math.max(existing.lastActive, timestamp);
      return existing;
    }
    const preset = KNOWN_ACCOUNTS.find((a) => a.address === address);
    const summary: NemAccountSummary = {
      address,
      label: preset?.label,
      balanceXem: preset ? preset.balance : randInt(15_000, 700_000),
      vestedBalanceXem: preset ? Math.round(preset.balance * 0.74) : randInt(5_000, 400_000),
      importance: preset
        ? Number(((preset.balance / 900_000_000) * 1.4).toFixed(4))
        : Number((Math.random() * 0.04 + 0.002).toFixed(4)),
      harvestedBlocks: 0,
      txCount: 0,
      lastActive: timestamp,
    };
    this.accounts.set(address, summary);
    return summary;
  }

  private makeTx(height: number, blockTs: number, idx: number): NemTransaction {
    const sender = pick(KNOWN_ACCOUNTS);
    let recipient = pick(KNOWN_ACCOUNTS);
    if (recipient.address === sender.address) {
      recipient = KNOWN_ACCOUNTS[(KNOWN_ACCOUNTS.indexOf(sender) + 1) % KNOWN_ACCOUNTS.length];
    }
    const roll = Math.random();
    let kind: TransactionKind = 'transfer';
    let typeCode = 257;
    let amountXem = 0;
    let feeXem = 0.05;
    let mosaicName: string | undefined;
    let mosaicQuantity: number | undefined;

    if (roll < 0.62) {
      amountXem = Number((Math.random() * 24_000 + 20).toFixed(2));
      feeXem = Number(Math.min(1.25, Math.max(0.05, Math.floor(amountXem / 10_000) * 0.05 + 0.05)).toFixed(4));
    } else if (roll < 0.78) {
      kind = 'mosaic';
      typeCode = 16386;
      mosaicName = pick(SAMPLE_MOSAICS);
      mosaicQuantity = randInt(10, 25_000);
      amountXem = Number((Math.random() * 90 + 1).toFixed(2));
      feeXem = 0.15;
    } else if (roll < 0.9) {
      kind = 'multisig';
      typeCode = 4100;
      amountXem = Number((Math.random() * 14_500 + 200).toFixed(2));
      feeXem = 0.2;
    } else if (roll < 0.96) {
      kind = 'importance';
      typeCode = 2049;
      feeXem = 0.15;
    } else {
      kind = 'namespace';
      typeCode = 8193;
      amountXem = 100;
      feeXem = 0.15;
    }

    const msg = pick(SAMPLE_MESSAGES);
    const tx: NemTransaction = {
      hash: pseudoHex(`gh-${height}-${idx}-${blockTs}-${Math.random()}`),
      height,
      status: 'confirmed',
      kind,
      typeCode,
      timestamp: blockTs - randInt(500, 12_000),
      deadline: blockTs + 86_400_000,
      sender: sender.address,
      senderPublicKey: pseudoHex(`pub-${sender.address}`),
      recipient: recipient.address,
      amountXem,
      feeXem,
      message: msg || undefined,
      messageType: msg ? 'plain' : undefined,
      mosaicName,
      mosaicQuantity,
      confirmations: 1,
    };

    const s = this.upsertAccount(tx.sender, tx.timestamp);
    const r = this.upsertAccount(tx.recipient, tx.timestamp);
    s.txCount += 1;
    r.txCount += 1;
    return tx;
  }

  private makeBlock(height: number, timestamp: number, prevHash: string): NemBlock {
    const harvester = pick(KNOWN_ACCOUNTS.filter((a) => a.balance > 800_000));
    const txCount = randInt(2, 6);
    const txs = Array.from({ length: txCount }, (_, i) => this.makeTx(height, timestamp, i));
    const totalVolumeXem = Number(txs.reduce((sum, t) => sum + t.amountXem, 0).toFixed(2));
    const totalFeeXem = Number(txs.reduce((sum, t) => sum + t.feeXem, 0).toFixed(4));
    this.currentDifficulty = Math.max(
      98_000_000_000_000,
      this.currentDifficulty + randInt(-3_500_000_000_000, 3_800_000_000_000),
    );
    const block: NemBlock = {
      height,
      hash: pseudoHex(`vault-blk-${height}-${timestamp}-${prevHash}`),
      previousBlockHash: prevHash,
      timestamp,
      harvester: harvester.address,
      harvesterPublicKey: pseudoHex(`pub-${harvester.address}`),
      difficulty: this.currentDifficulty,
      txCount: txs.length,
      totalVolumeXem,
      totalFeeXem,
      blockRewardXem: totalFeeXem,
      sizeBytes: 340 + txs.length * 410,
      version: 1744830465,
      signature: pseudoHex(`sig-${height}-${timestamp}`, 128),
      transactions: txs,
    };
    this.upsertAccount(harvester.address, timestamp).harvestedBlocks += 1;
    return block;
  }

  private refreshConfirmations(): void {
    const top = this.blocks[0]?.height ?? this.currentHeight;
    for (const blk of this.blocks) {
      for (const tx of blk.transactions) {
        tx.confirmations = Math.max(1, top - tx.height + 1);
      }
    }
  }

  private seed(): void {
    const now = Date.now();
    let prev = pseudoHex('vault-genesis');
    const count = 24;
    const start = this.currentHeight - count + 1;
    for (let i = 0; i < count; i++) {
      const b = this.makeBlock(start + i, now - (count - 1 - i) * 16_000, prev);
      prev = b.hash;
      this.blocks.unshift(b);
    }
    this.currentHeight = this.blocks[0].height;
    this.unconfirmedTxs = this.generatePending(this.currentHeight + 1);
    this.refreshConfirmations();
    this.lastUpdated = Date.now();
  }

  private generatePending(nextHeight: number): NemTransaction[] {
    const count = randInt(2, 4);
    return Array.from({ length: count }, (_, i) => {
      const tx = this.makeTx(nextHeight, Date.now(), 80 + i);
      tx.status = 'unconfirmed';
      tx.confirmations = 0;
      return tx;
    });
  }

  tick(): {
    block: NemBlock;
    stats: NetworkStats;
    chart: ChartPoint[];
    unconfirmedCount: number;
    unconfirmedTxs: NemTransaction[];
  } {
    const prev = this.blocks[0];
    const next = this.makeBlock(prev.height + 1, Date.now(), prev.hash);
    this.blocks.unshift(next);
    if (this.blocks.length > 50) this.blocks.pop();
    this.currentHeight = next.height;
    this.unconfirmedTxs = this.generatePending(next.height + 1);
    this.refreshConfirmations();
    this.lastUpdated = Date.now();
    return {
      block: next,
      stats: this.getStats(),
      chart: this.getChart(),
      unconfirmedCount: this.unconfirmedTxs.length,
      unconfirmedTxs: this.unconfirmedTxs,
    };
  }

  getStats(): NetworkStats {
    const recent = this.blocks.slice(0, 10);
    const span =
      recent.length >= 2
        ? Math.max(1, Math.round((recent[0].timestamp - recent[recent.length - 1].timestamp) / 1000 / (recent.length - 1)))
        : 16;
    return {
      height: this.currentHeight,
      source: 'simulated-stream',
      nodeUrl: 'Mode Statis GitHub / Browser',
      nodeName: 'Aliran Lokal Real-Time NemScan Vault (Mode Browser / Statis GitHub)',
      difficulty: this.currentDifficulty,
      avgBlockTimeSec: span,
      recentTxCount: recent.reduce((s, b) => s + b.txCount, 0),
      recentVolumeXem: Number(recent.reduce((s, b) => s + b.totalVolumeXem, 0).toFixed(2)),
      totalTrackedAccounts: this.accounts.size,
      lastUpdated: this.lastUpdated,
    };
  }

  getChart(): ChartPoint[] {
    return [...this.blocks]
      .slice(0, 20)
      .reverse()
      .map((b) => ({
        height: b.height,
        timestamp: b.timestamp,
        txCount: b.txCount,
        volumeXem: b.totalVolumeXem,
        feeXem: b.totalFeeXem,
      }));
  }

  getOverview(): OverviewResponse {
    return {
      stats: this.getStats(),
      blocks: this.blocks.slice(0, 10),
      transactions: this.getAllTransactions().slice(0, 12),
      chart: this.getChart(),
      unconfirmedCount: this.unconfirmedTxs.length,
      unconfirmedTxs: this.unconfirmedTxs,
    };
  }

  getUnconfirmedTransactions(): NemTransaction[] {
    return this.unconfirmedTxs;
  }

  getMosaics(): MosaicAssetSummary[] {
    const map = new Map<string, MosaicAssetSummary>();
    for (const tx of this.getAllTransactions()) {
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

  getBlocks(limit = 40): NemBlock[] {
    return this.blocks.slice(0, limit);
  }

  getBlock(height: number): NemBlock | null {
    return this.blocks.find((b) => b.height === height) ?? null;
  }

  getAllTransactions(): NemTransaction[] {
    return this.blocks.flatMap((b) => b.transactions);
  }

  getTransactions(type: 'all' | TransactionKind, q: string): NemTransaction[] {
    const clean = q.trim().toLowerCase().replace(/-/g, '');
    return this.getAllTransactions().filter((tx) => {
      if (type !== 'all' && tx.kind !== type) return false;
      if (!clean) return true;
      return (
        tx.hash.toLowerCase().includes(clean) ||
        tx.sender.toLowerCase().includes(clean) ||
        tx.recipient.toLowerCase().includes(clean) ||
        Boolean(tx.message?.toLowerCase().includes(clean))
      );
    });
  }

  getTransaction(hash: string): NemTransaction | null {
    const lower = hash.trim().toLowerCase();
    return this.getAllTransactions().find((t) => t.hash.toLowerCase() === lower) ?? null;
  }

  getAccounts(q = ''): NemAccountSummary[] {
    const clean = q.trim().toLowerCase().replace(/-/g, '');
    return Array.from(this.accounts.values())
      .filter((a) => !clean || a.address.toLowerCase().includes(clean) || a.label?.toLowerCase().includes(clean))
      .sort((a, b) => b.balanceXem - a.balanceXem);
  }

  getAccount(address: string): NemAccountDetail | null {
    const norm = address.replace(/-/g, '').toUpperCase().trim();
    const summary = this.accounts.get(norm);
    if (!summary) return null;
    return {
      ...summary,
      publicKey: pseudoHex(`pub-${norm}`),
      transactions: this.getAllTransactions().filter(
        (t) => t.sender === norm || t.recipient === norm,
      ),
      harvestedList: this.blocks
        .filter((b) => b.harvester === norm)
        .map((b) => ({
          height: b.height,
          timestamp: b.timestamp,
          txCount: b.txCount,
          feeXem: b.totalFeeXem,
        })),
    };
  }

  search(raw: string): SearchResult {
    const q = raw.trim();
    if (!q) return { type: 'not_found', query: q };

    const cleanNoDash = q.replace(/[\s-]/g, '');
    const numericCandidate = q
      .replace(/^(blok|block)\s*/i, '')
      .replace(/^[#]/, '')
      .replace(/[.,\s]/g, '');

    if (/^\d+$/.test(numericCandidate)) {
      const blk = this.getBlock(Number(numericCandidate));
      if (blk) return { type: 'block', query: q, block: blk };
    }

    if (/^[a-fA-F0-9]{6,64}$/.test(cleanNoDash)) {
      const lower = cleanNoDash.toLowerCase();
      const tx =
        this.getAllTransactions().find((t) => t.hash.toLowerCase().startsWith(lower)) ??
        this.unconfirmedTxs.find((t) => t.hash.toLowerCase().startsWith(lower));
      if (tx) return { type: 'transaction', query: q, transaction: tx };

      const blk = this.blocks.find(
        (b) =>
          b.hash.toLowerCase().startsWith(lower) ||
          b.previousBlockHash.toLowerCase() === lower,
      );
      if (blk) return { type: 'block', query: q, block: blk };
    }

    const acct = this.getAccount(cleanNoDash);
    if (acct) return { type: 'account', query: q, account: acct };

    const byLabel = this.getAccounts(q)[0];
    if (byLabel) {
      const detail = this.getAccount(byLabel.address);
      if (detail) return { type: 'account', query: q, account: detail };
    }

    const qLower = q.toLowerCase();
    const byMsgOrMosaic = this.getAllTransactions().find(
      (t) =>
        t.message?.toLowerCase().includes(qLower) ||
        t.mosaicName?.toLowerCase().includes(qLower),
    );
    if (byMsgOrMosaic) {
      return { type: 'transaction', query: q, transaction: byMsgOrMosaic };
    }

    return { type: 'not_found', query: q };
  }

  private getSeedBrowserNodes(): NemNodeInfo[] {
    const now = Date.now();
    return [
      {
        id: 'https-nem09',
        name: 'nem09.symbol-node.com (HTTPS)',
        url: 'https://nem09.symbol-node.com:7891',
        host: 'nem09.symbol-node.com:7891',
        protocol: 'HTTPS',
        region: 'Japan',
        role: 'Supernode HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'nem09.symbol-node.com',
        lastChecked: now,
      },
      {
        id: 'https-nem08',
        name: 'nem08.symbol-node.com (HTTPS)',
        url: 'https://nem08.symbol-node.com:7891',
        host: 'nem08.symbol-node.com:7891',
        protocol: 'HTTPS',
        region: 'Japan',
        role: 'Supernode HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'nem08.symbol-node.com',
        lastChecked: now,
      },
      {
        id: 'https-nem10',
        name: 'nem10.symbol-node.com (HTTPS)',
        url: 'https://nem10.symbol-node.com:7891',
        host: 'nem10.symbol-node.com:7891',
        protocol: 'HTTPS',
        region: 'Japan',
        role: 'Supernode HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'nem10.symbol-node.com',
        lastChecked: now,
      },
      {
        id: 'https-siobeef',
        name: 'siobeef (HTTPS)',
        url: 'https://siobeef.tsvr.net:7891',
        host: 'siobeef.tsvr.net:7891',
        protocol: 'HTTPS',
        region: 'Japan',
        role: 'Supernode HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'siobeef',
        lastChecked: now,
      },
      {
        id: 'https-sika',
        name: 'sika@17 (HTTPS)',
        url: 'https://sika.dusanjp.com:7891',
        host: 'sika.dusanjp.com:7891',
        protocol: 'HTTPS',
        region: 'India',
        role: 'Supernode HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'sika@17',
        lastChecked: now,
      },
      {
        id: 'https-sn7',
        name: 'sn7@18 (HTTPS)',
        url: 'https://sn7.dusanjp.com:7891',
        host: 'sn7.dusanjp.com:7891',
        protocol: 'HTTPS',
        region: 'Japan',
        role: 'Supernode HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'sn7@18',
        lastChecked: now,
      },
      {
        id: 'https-symbolism',
        name: 'symbolism.from.nagoya_nis1 (HTTPS)',
        url: 'https://symbolism.from.nagoya:7891',
        host: 'symbolism.from.nagoya:7891',
        protocol: 'HTTPS',
        region: 'United States',
        role: 'Node Publik HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'symbolism.from.nagoya_nis1',
        lastChecked: now,
      },
      {
        id: 'https-sakia',
        name: 'sakia (HTTPS)',
        url: 'https://sakia.nis1.harvestasya.com:7891',
        host: 'sakia.nis1.harvestasya.com:7891',
        protocol: 'HTTPS',
        region: 'France',
        role: 'Supernode HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'sakia',
        lastChecked: now,
      },
      {
        id: 'https-symbol',
        name: 'symbol.from.nagoya_nis1 (HTTPS)',
        url: 'https://symbol.from.nagoya:7891',
        host: 'symbol.from.nagoya:7891',
        protocol: 'HTTPS',
        region: 'France',
        role: 'Node Publik HTTPS',
        sourceLabel: 'nemnodes.org + HTTPS Mainnet',
        sourceUrl: 'https://nemnodes.org/nodes/',
        status: 'standby',
        isActive: false,
        height: null,
        latencyMs: null,
        version: '0.6.102',
        nodeReportedName: 'symbol.from.nagoya_nis1',
        lastChecked: now,
      },
    ];
  }

  getNodes(): NodesResponse {
    const now = Date.now();
    const seeds = this.getSeedBrowserNodes();
    const localEntry: NemNodeInfo = {
      id: 'browser-stream',
      name: 'Aliran Lokal Real-Time NemScan Vault (Cadangan Browser)',
      url: 'local://nemscan-vault-browser-stream',
      host: 'browser (mesin lokal klien)',
      protocol: 'LOCAL',
      region: 'Lokal / Browser',
      role: 'Fallback Real-Time',
      sourceLabel: 'Mesin Klien NemScan Vault',
      sourceUrl: 'local://nemscan-vault-browser-stream',
      status: 'standby',
      isActive: true,
      height: this.currentHeight,
      latencyMs: null,
      version: 'NIS1-Browser',
      nodeReportedName: 'NemScan Vault Client Chain Engine',
      lastChecked: now,
    };

    return {
      activeNodeUrl: localEntry.url,
      activeNodeName: localEntry.name,
      source: 'simulated-stream',
      lastUpdated: now,
      totalScanned: seeds.length + 1,
      sources: [
        {
          id: 'nemnodes-https',
          label: 'Node HTTPS Publik NEM (nemnodes.org)',
          url: 'https://nemnodes.org/nodes/',
          status: 'ok',
          count: seeds.length,
        },
        {
          id: 'nis1-peers-browser',
          label: 'NIS1 Peer Discovery (HTTPS)',
          url: 'https://nem09.symbol-node.com:7891/node/peer-list/reachable',
          status: 'unavailable',
          count: 0,
        },
      ],
      nodes: [...seeds, localEntry],
    };
  }

  async scanBrowserNodes(): Promise<NodesResponse> {
    const now = Date.now();
    const merged = new Map<string, NemNodeInfo>();
    for (const seed of this.getSeedBrowserNodes()) {
      merged.set(seed.url, seed);
    }

    // Attempt live HTTPS peer discovery directly from browser (CORS-enabled node)
    let peerOk = false;
    let peerCount = 0;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2800);
      const res = await fetch('https://nem09.symbol-node.com:7891/node/peer-list/reachable', {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            identity?: { name?: string };
            endpoint?: { protocol?: string; port?: number; host?: string };
            metaData?: { version?: string };
          }>;
        };
        if (Array.isArray(json?.data)) {
          peerOk = true;
          peerCount = json.data.length;
          for (const peer of json.data) {
            const host = peer?.endpoint?.host?.trim().toLowerCase();
            const port = peer?.endpoint?.port;
            if (!host || !/^[a-z0-9.-]+$/.test(host)) continue;
            if (port !== 7890 && port !== 7891) continue;
            // Upgrade known port to HTTPS :7891 only for https-capable endpoints
            if (peer?.endpoint?.protocol?.toLowerCase() !== 'https' && port !== 7891) continue;
            const url = `https://${host}:${port}`;
            if (!merged.has(url)) {
              const name = peer?.identity?.name?.trim() || host;
              merged.set(url, {
                id: `browser-peer-${host}-${port}`,
                name: `${name} (HTTPS)`,
                url,
                host: `${host}:${port}`,
                protocol: 'HTTPS',
                region: 'Jaringan P2P Global',
                role: 'Peer Aktif NIS1',
                sourceLabel: 'NIS1 Peer Discovery',
                sourceUrl: 'https://nem09.symbol-node.com:7891/node/peer-list/reachable',
                status: 'standby',
                isActive: false,
                height: null,
                latencyMs: null,
                version: peer?.metaData?.version ?? null,
                nodeReportedName: peer?.identity?.name?.trim() ?? null,
                lastChecked: now,
              });
            }
          }
        }
      }
    } catch {
      // Peer discovery unreachable from browser; continue probing HTTPS seeds
    }

    const candidates = Array.from(merged.values()).slice(0, 24);
    const probed = await Promise.all(
      candidates.map(async (node): Promise<NemNodeInfo> => {
        const start = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2400);
        try {
          const res = await fetch(`${node.url}/chain/height`, { signal: controller.signal });
          clearTimeout(timer);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = (await res.json()) as { height?: number };
          const latencyMs = Date.now() - start;
          const height = typeof data?.height === 'number' ? data.height : null;
          return {
            ...node,
            status: height !== null ? 'online' : 'standby',
            height,
            latencyMs,
            lastChecked: Date.now(),
          };
        } catch {
          clearTimeout(timer);
          return {
            ...node,
            status: 'offline',
            latencyMs: null,
            lastChecked: Date.now(),
            error: 'Tidak terjangkau dari browser',
          };
        }
      }),
    );

    const onlineNodes = probed
      .filter((n) => n.status === 'online')
      .sort((a, b) => (a.latencyMs ?? Number.MAX_SAFE_INTEGER) - (b.latencyMs ?? Number.MAX_SAFE_INTEGER));
    const offlineNodes = probed.filter((n) => n.status !== 'online');

    const topOnline = onlineNodes[0] ?? null;
    const localEntry: NemNodeInfo = {
      id: 'browser-stream',
      name: 'Aliran Lokal Real-Time NemScan Vault (Cadangan Browser)',
      url: 'local://nemscan-vault-browser-stream',
      host: 'browser (mesin lokal klien)',
      protocol: 'LOCAL',
      region: 'Lokal / Browser',
      role: 'Fallback Real-Time',
      sourceLabel: 'Mesin Klien NemScan Vault',
      sourceUrl: 'local://nemscan-vault-browser-stream',
      status: onlineNodes.length === 0 ? 'online' : 'standby',
      isActive: onlineNodes.length === 0,
      height: this.currentHeight,
      latencyMs: null,
      version: 'NIS1-Browser',
      nodeReportedName: 'NemScan Vault Client Chain Engine',
      lastChecked: now,
    };

    const sortedNodes = [
      ...onlineNodes.map((n, idx) => ({ ...n, isActive: idx === 0 })),
      ...offlineNodes,
      localEntry,
    ];

    return {
      activeNodeUrl: topOnline ? topOnline.url : localEntry.url,
      activeNodeName: topOnline ? topOnline.name : localEntry.name,
      source: 'simulated-stream',
      lastUpdated: Date.now(),
      totalScanned: sortedNodes.length,
      sources: [
        {
          id: 'nemnodes-https',
          label: 'Node HTTPS Publik NEM (nemnodes.org)',
          url: 'https://nemnodes.org/nodes/',
          status: onlineNodes.length > 0 ? 'ok' : 'unavailable',
          count: this.getSeedBrowserNodes().length,
        },
        {
          id: 'nis1-peers-browser',
          label: 'NIS1 Peer Discovery (HTTPS)',
          url: 'https://nem09.symbol-node.com:7891/node/peer-list/reachable',
          status: peerOk ? 'ok' : 'unavailable',
          count: peerCount,
        },
      ],
      nodes: sortedNodes,
    };
  }
}
