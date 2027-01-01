export type TransactionKind =
  | 'transfer'
  | 'mosaic'
  | 'multisig'
  | 'importance'
  | 'namespace';

export interface NemTransaction {
  hash: string;
  height: number;
  status: 'confirmed' | 'unconfirmed';
  kind: TransactionKind;
  typeCode: number;
  timestamp: number; // Unix ms
  deadline: number; // Unix ms
  sender: string;
  senderPublicKey: string;
  recipient: string;
  amountXem: number;
  feeXem: number;
  message?: string;
  messageType?: 'plain' | 'encrypted';
  mosaicName?: string;
  mosaicQuantity?: number;
  confirmations: number;
  raw?: Record<string, unknown>;
}

export interface NemBlock {
  height: number;
  hash: string;
  previousBlockHash: string;
  timestamp: number; // Unix ms
  harvester: string;
  harvesterPublicKey: string;
  difficulty: number;
  txCount: number;
  totalVolumeXem: number;
  totalFeeXem: number;
  blockRewardXem: number;
  sizeBytes: number;
  version: number;
  signature: string;
  transactions: NemTransaction[];
}

export interface NemAccountSummary {
  address: string;
  label?: string;
  balanceXem: number;
  vestedBalanceXem: number;
  importance: number; // 0..100 scale (%)
  harvestedBlocks: number;
  txCount: number;
  lastActive: number; // Unix ms
}

export interface NemAccountDetail extends NemAccountSummary {
  publicKey: string;
  transactions: NemTransaction[];
  harvestedList: Array<{
    height: number;
    timestamp: number;
    txCount: number;
    feeXem: number;
  }>;
  ownedMosaics?: Array<{
    name: string;
    quantity: number;
  }>;
}

export interface ChartPoint {
  height: number;
  timestamp: number;
  txCount: number;
  volumeXem: number;
  feeXem: number;
}

export type DataSourceMode = 'live-node' | 'simulated-stream';

export interface NetworkStats {
  height: number;
  source: DataSourceMode;
  nodeUrl: string;
  nodeName?: string;
  difficulty: number;
  avgBlockTimeSec: number;
  recentTxCount: number;
  recentVolumeXem: number;
  totalTrackedAccounts: number;
  lastUpdated: number;
  priceUsd?: number;
  priceChange24h?: number;
  marketCapUsd?: number;
}

export interface OverviewResponse {
  stats: NetworkStats;
  blocks: NemBlock[];
  transactions: NemTransaction[];
  chart: ChartPoint[];
  unconfirmedCount: number;
  unconfirmedTxs?: NemTransaction[];
}

export interface SearchResult {
  type: 'block' | 'transaction' | 'account' | 'not_found';
  query: string;
  block?: NemBlock;
  transaction?: NemTransaction;
  account?: NemAccountDetail;
}

export interface MosaicAssetSummary {
  name: string;
  namespace: string;
  kind: 'mosaic' | 'namespace';
  txCount: number;
  totalQuantity: number;
  lastHeight: number;
  lastTimestamp: number;
}

export interface CoffeeConfig {
  address: string;
  label: string;
  network: string;
}

export interface CoffeeNote {
  id: string;
  name: string;
  cups: number;
  amountXem: number;
  message: string;
  createdAt: number;
}

export type NodeStatus = 'online' | 'offline' | 'standby';

export interface NodeSourceSummary {
  id: string;
  label: string;
  url: string;
  status: 'ok' | 'unavailable';
  count: number;
}

export interface NemNodeInfo {
  id: string;
  name: string;
  url: string;
  host: string;
  protocol: 'HTTPS' | 'HTTP' | 'LOCAL';
  region: string;
  role: string;
  status: NodeStatus;
  isActive: boolean;
  height: number | null;
  latencyMs: number | null;
  version: string | null;
  nodeReportedName?: string | null;
  sourceLabel?: string;
  sourceUrl?: string;
  uptime?: string | null;
  lastChecked: number;
  error?: string;
}

export interface NodesResponse {
  activeNodeUrl: string;
  activeNodeName: string;
  source: DataSourceMode;
  lastUpdated: number;
  totalScanned?: number;
  sources?: NodeSourceSummary[];
  nodes: NemNodeInfo[];
}

