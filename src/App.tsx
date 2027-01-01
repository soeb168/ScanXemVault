import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Globe,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import {
  AccountDetailView,
  BlockDetailView,
  TransactionDetailView,
} from './components/DetailViews';
import { NemSmallMark, NemVaultLogo } from './components/NemVaultLogo';
import { NodesView } from './components/NodesView';
import { NsMosaicView } from './components/NsMosaicView';
import { PollsView } from './components/PollsView';
import { SupernodesView } from './components/SupernodesView';
import { ThroughputChart } from './components/ThroughputChart';
import { TraktirKopiCard } from './components/TraktirKopiCard';
import type {
  ChartPoint,
  CoffeeConfig,
  MosaicAssetSummary,
  NemAccountDetail,
  NemAccountSummary,
  NemBlock,
  NemTransaction,
  NetworkStats,
  NodesResponse,
  OverviewResponse,
  SearchResult,
  TransactionKind,
} from './types/explorer';
import { ClientChainEngine } from './utils/clientChainEngine';
import {
  NEM_TOTAL_SUPPLY_XEM,
  copyToClipboard,
  downloadCsv,
  formatAge,
  formatBytes,
  formatDateTime,
  formatDifficulty,
  formatMarketCap,
  formatNumber,
  formatPriceUsd,
  formatSupplyShare,
  formatXem,
  kindColorClass,
  kindLabel,
  shortAddress,
  shortHash,
  type TimeZoneMode,
} from './utils/format';

type NavTab =
  | 'overview'
  | 'blocks'
  | 'transactions'
  | 'accounts'
  | 'nodes'
  | 'supernodes'
  | 'nsmosaics'
  | 'polls';
type TxFilterTab = 'all' | 'mempool' | TransactionKind;
type TxCounts = Record<TxFilterTab, number>;
type AccountSubTab = 'richlist' | 'harvesters' | 'mosaics';
type BlockSort = 'newest' | 'txCount' | 'volume' | 'fee';
type TxSort = 'newest' | 'amount' | 'fee';

type DetailState =
  | { type: 'block'; data: NemBlock }
  | { type: 'transaction'; data: NemTransaction }
  | { type: 'account'; data: NemAccountDetail }
  | null;

const DEFAULT_COFFEE_CONFIG: CoffeeConfig = {
  address: 'NDL5SL3YVN7PXMVPIURG4D46GUKW2X5G2BH5QARP',
  label: 'NemScan Vault',
  network: 'NEM (XEM) · NIS1',
};

const EMPTY_TX_COUNTS: TxCounts = {
  all: 0,
  mempool: 0,
  transfer: 0,
  mosaic: 0,
  multisig: 0,
  importance: 0,
  namespace: 0,
};

function computeTxCounts(list: NemTransaction[], pendingCount: number): TxCounts {
  const counts: TxCounts = {
    all: list.length,
    mempool: pendingCount,
    transfer: 0,
    mosaic: 0,
    multisig: 0,
    importance: 0,
    namespace: 0,
  };
  for (const tx of list) {
    if (tx.kind in counts) {
      counts[tx.kind] += 1;
    }
  }
  return counts;
}

const TX_FILTERS: Array<{ value: TxFilterTab; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'mempool', label: 'Tertunda' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'mosaic', label: 'Mosaik' },
  { value: 'multisig', label: 'Multisig' },
  { value: 'importance', label: 'Pentingnya' },
  { value: 'namespace', label: 'Namespace' },
];

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('nemscan_vault_theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  const [timeZone, setTimeZone] = useState<TimeZoneMode>(() => {
    try {
      const saved = localStorage.getItem('nemscan_vault_tz');
      return saved === 'utc' ? 'utc' : 'local';
    } catch {
      return 'local';
    }
  });
  const [copiedTxHash, setCopiedTxHash] = useState<string | null>(null);

  const [tab, setTab] = useState<NavTab>('overview');
  const [detail, setDetail] = useState<DetailState>(null);

  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [recentBlocks, setRecentBlocks] = useState<NemBlock[]>([]);
  const [recentTxs, setRecentTxs] = useState<NemTransaction[]>([]);
  const [allBlocks, setAllBlocks] = useState<NemBlock[]>([]);
  const [allTxs, setAllTxs] = useState<NemTransaction[]>([]);
  const [mempoolTxs, setMempoolTxs] = useState<NemTransaction[]>([]);
  const [accounts, setAccounts] = useState<NemAccountSummary[]>([]);
  const [mosaics, setMosaics] = useState<MosaicAssetSummary[]>([]);
  const [nodesData, setNodesData] = useState<NodesResponse | null>(null);
  const [nodesLoading, setNodesLoading] = useState(false);
  const [nodesError, setNodesError] = useState<string | null>(null);
  const [reconnectingNodeUrl, setReconnectingNodeUrl] = useState<string | null>(null);
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);
  const [unconfirmedCount, setUnconfirmedCount] = useState(0);
  const [coffeeConfig, setCoffeeConfig] = useState<CoffeeConfig>(DEFAULT_COFFEE_CONFIG);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [streamActive, setStreamActive] = useState(false);
  const [staticMode, setStaticMode] = useState(false);
  const [latestArrivedHeight, setLatestArrivedHeight] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Explorer controls
  const [overviewBlockFilter, setOverviewBlockFilter] = useState<'active' | 'all'>('active');
  const [blockSort, setBlockSort] = useState<BlockSort>('newest');
  const [blockLimit, setBlockLimit] = useState<number>(25);
  const [hideEmptyBlocks, setHideEmptyBlocks] = useState<boolean>(false);
  const [txFilterType, setTxFilterType] = useState<TxFilterTab>('all');
  const [txFilterText, setTxFilterText] = useState('');
  const [txSort, setTxSort] = useState<TxSort>('newest');
  const [txLimit, setTxLimit] = useState<number>(30);
  const [hideZeroXem, setHideZeroXem] = useState<boolean>(false);
  const [txCounts, setTxCounts] = useState<TxCounts>(EMPTY_TX_COUNTS);
  const [accountSubTab, setAccountSubTab] = useState<AccountSubTab>('richlist');
  const [accountFilterText, setAccountFilterText] = useState('');
  const [onlyWithTx, setOnlyWithTx] = useState(false);
  const [openingAccount, setOpeningAccount] = useState<string | null>(null);

  const liveEnabledRef = useRef(liveEnabled);
  liveEnabledRef.current = liveEnabled;
  const staticEngineRef = useRef<ClientChainEngine | null>(null);
  const staticModeRef = useRef(staticMode);
  staticModeRef.current = staticMode;
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const deepLinkHandledRef = useRef(false);

  const ensureClientEngine = useCallback(() => {
    if (!staticEngineRef.current) {
      staticEngineRef.current = new ClientChainEngine();
    }
    return staticEngineRef.current;
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('nemscan_vault_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('nemscan_vault_tz', timeZone);
    } catch {
      // Ignore storage errors
    }
  }, [timeZone]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard shortcuts: / or Ctrl/Cmd+K focuses search, Esc returns from detail view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === 'Escape' && detail) {
        setDetail(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detail]);

  // Keep browser URL query params synced for shareable deep links
  useEffect(() => {
    if (!deepLinkHandledRef.current) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('block');
      url.searchParams.delete('tx');
      url.searchParams.delete('account');
      url.searchParams.delete('tab');
      if (detail?.type === 'block') {
        url.searchParams.set('block', String(detail.data.height));
      } else if (detail?.type === 'transaction') {
        url.searchParams.set('tx', detail.data.hash);
      } else if (detail?.type === 'account') {
        url.searchParams.set('account', detail.data.address);
      } else if (tab !== 'overview') {
        url.searchParams.set('tab', tab);
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API errors in sandboxed iframes
    }
  }, [detail, tab]);

  // Restore deep link from URL once on initial load
  useEffect(() => {
    if (deepLinkHandledRef.current || loading) return;
    deepLinkHandledRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const blockParam = params.get('block');
      const txParam = params.get('tx');
      const accountParam = params.get('account');
      const tabParam = params.get('tab') as NavTab | null;
      if (blockParam && /^\d+$/.test(blockParam)) {
        void openBlock(Number(blockParam));
      } else if (txParam) {
        void openTransaction(txParam);
      } else if (accountParam) {
        void openAccount(accountParam);
      } else if (
        tabParam &&
        (
          [
            'overview',
            'blocks',
            'transactions',
            'accounts',
            'nodes',
            'supernodes',
            'nsmosaics',
            'polls',
          ] as const
        ).includes(tabParam)
      ) {
        setTab(tabParam);
      }
    } catch {
      // Ignore URL parse issues
    }
  }, [loading]);

  const handleInlineCopy = async (value: string) => {
    if (await copyToClipboard(value)) {
      setCopiedTxHash(value);
      setTimeout(() => {
        setCopiedTxHash((prev) => (prev === value ? null : prev));
      }, 1500);
    }
  };

  const applyClientOverview = useCallback(() => {
    const engine = ensureClientEngine();
    const data = engine.getOverview();
    setStats(data.stats);
    setRecentBlocks(data.blocks);
    setRecentTxs(data.transactions);
    setChartPoints(data.chart);
    setUnconfirmedCount(data.unconfirmedCount);
    setMempoolTxs(data.unconfirmedTxs ?? engine.getUnconfirmedTransactions());
    setAllBlocks(engine.getBlocks(50));
    const clientTxs = engine.getTransactions('all', '');
    setAllTxs(clientTxs);
    setTxCounts(computeTxCounts(clientTxs, data.unconfirmedCount));
    setAccounts(engine.getAccounts(''));
    setMosaics(engine.getMosaics());
  }, [ensureClientEngine]);

  const loadOverview = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      if (staticModeRef.current && !isManual) {
        applyClientOverview();
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const res = await fetch('/api/overview');
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Static host detected');
        }
        const data = (await res.json()) as OverviewResponse;
        setStats(data.stats);
        setRecentBlocks(data.blocks);
        setRecentTxs(data.transactions);
        setChartPoints(data.chart);
        setUnconfirmedCount(data.unconfirmedCount);
        if (Array.isArray(data.unconfirmedTxs)) {
          setMempoolTxs(data.unconfirmedTxs);
        }
        setStaticMode(false);
      } catch {
        setStaticMode(true);
        setStreamActive(true);
        applyClientOverview();
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyClientOverview],
  );

  const loadBlocks = useCallback(async () => {
    if (staticModeRef.current) {
      const engine = ensureClientEngine();
      setAllBlocks(engine.getBlocks(50));
      setStats(engine.getStats());
      return;
    }
    try {
      const res = await fetch('/api/blocks?limit=50');
      if (!res.ok) return;
      const data = (await res.json()) as { blocks: NemBlock[]; stats: NetworkStats };
      setAllBlocks(data.blocks);
      setStats(data.stats);
    } catch {
      // Ignore transient error
    }
  }, [ensureClientEngine]);

  const loadTransactions = useCallback(async () => {
    if (txFilterType === 'mempool') {
      if (staticModeRef.current) {
        const engine = ensureClientEngine();
        const pending = engine.getUnconfirmedTransactions();
        setMempoolTxs(pending);
        setUnconfirmedCount(pending.length);
        setTxCounts(computeTxCounts(engine.getAllTransactions(), pending.length));
        return;
      }
      try {
        const res = await fetch('/api/mempool');
        if (!res.ok) return;
        const data = (await res.json()) as {
          count: number;
          transactions: NemTransaction[];
          stats: NetworkStats;
        };
        setMempoolTxs(data.transactions);
        setUnconfirmedCount(data.count);
        setTxCounts((prev) => ({ ...prev, mempool: data.count }));
        setStats(data.stats);
      } catch {
        // Ignore transient error
      }
      return;
    }

    if (staticModeRef.current) {
      const engine = ensureClientEngine();
      setAllTxs(engine.getTransactions(txFilterType, txFilterText));
      setTxCounts(
        computeTxCounts(engine.getAllTransactions(), engine.getUnconfirmedTransactions().length),
      );
      setStats(engine.getStats());
      return;
    }
    try {
      const params = new URLSearchParams({
        limit: '100',
        type: txFilterType,
        q: txFilterText.trim(),
      });
      const res = await fetch(`/api/transactions?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        transactions: NemTransaction[];
        counts?: TxCounts;
        stats: NetworkStats;
      };
      setAllTxs(data.transactions);
      if (data.counts) {
        setTxCounts(data.counts);
      } else {
        setTxCounts((prev) => ({ ...prev, mempool: unconfirmedCount }));
      }
      setStats(data.stats);
    } catch {
      // Ignore transient error
    }
  }, [ensureClientEngine, txFilterType, txFilterText, unconfirmedCount]);

  const loadAccounts = useCallback(async () => {
    if (staticModeRef.current) {
      const engine = ensureClientEngine();
      setAccounts(engine.getAccounts(accountFilterText));
      setMosaics(engine.getMosaics());
      return;
    }
    try {
      const params = new URLSearchParams({ q: accountFilterText.trim() });
      const [acctRes, mosRes] = await Promise.all([
        fetch(`/api/accounts?${params.toString()}`),
        fetch('/api/mosaics'),
      ]);
      if (acctRes.ok) {
        const data = (await acctRes.json()) as { accounts: NemAccountSummary[] };
        setAccounts(data.accounts);
      }
      if (mosRes.ok) {
        const mData = (await mosRes.json()) as { mosaics: MosaicAssetSummary[] };
        setMosaics(mData.mosaics);
      }
    } catch {
      // Ignore transient error
    }
  }, [ensureClientEngine, accountFilterText]);

  const loadNodes = useCallback(
    async (forceRefresh = false) => {
      setNodesLoading(true);
      setNodesError(null);
      try {
        const res = await fetch(`/api/nodes${forceRefresh ? '?refresh=1' : ''}`);
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Backend node scanner tidak tersedia');
        }
        const data = (await res.json()) as NodesResponse;
        setStaticMode(false);
        setNodesData(data);
      } catch {
        const browserScan = await ensureClientEngine().scanBrowserNodes();
        setNodesData(browserScan);
        const onlineRealCount = browserScan.nodes.filter(
          (n) => n.protocol !== 'LOCAL' && n.status === 'online',
        ).length;
        if (onlineRealCount === 0) {
          setNodesError(
            'Tidak ada node publik HTTPS yang terjangkau dari browser saat ini. Coba klik Pindai Ulang.',
          );
        }
      } finally {
        setNodesLoading(false);
      }
    },
    [ensureClientEngine],
  );

  const handleConnectNode = useCallback(
    async (url?: string) => {
      setNodesError(null);
      setReconnectingNodeUrl(url ?? '__auto__');
      try {
        const res = await fetch('/api/node/reconnect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(url ? { url } : {}),
        });
        const data = (await res.json()) as {
          connected?: boolean;
          error?: string;
          stats?: NetworkStats;
          nodes?: NodesResponse;
        };
        if (!res.ok) {
          setNodesError(data.error || 'Gagal menyambungkan ke node yang dipilih.');
          return;
        }
        if (data.stats) setStats(data.stats);
        if (data.nodes) setNodesData(data.nodes);
        if (!data.connected) {
          setNodesError(
            'Tidak ada node publik NEM yang terjangkau saat ini; tetap menggunakan aliran lokal real-time.',
          );
        } else {
          await loadOverview(false);
        }
      } catch {
        setNodesError('Gagal menghubungi server saat menyambung ulang node.');
      } finally {
        setReconnectingNodeUrl(null);
      }
    },
    [loadOverview],
  );

  useEffect(() => {
    loadOverview(false);
    fetch('/api/coffee/config')
      .then((r) =>
        r.ok && (r.headers.get('content-type') || '').includes('application/json')
          ? r.json()
          : null,
      )
      .then((cfg: CoffeeConfig | null) => {
        if (cfg?.address) setCoffeeConfig(cfg);
      })
      .catch(() => {});
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'blocks') loadBlocks();
    if (tab === 'transactions') loadTransactions();
    if (tab === 'accounts') loadAccounts();
    if (tab === 'nodes') loadNodes(false);
  }, [tab, loadBlocks, loadTransactions, loadAccounts, loadNodes]);

  useEffect(() => {
    if (staticMode) {
      setStreamActive(true);
      const timer = setInterval(() => {
        if (!liveEnabledRef.current) return;
        const engine = ensureClientEngine();
        const next = engine.tick();
        setStats(next.stats);
        setChartPoints(next.chart);
        setUnconfirmedCount(next.unconfirmedCount);
        setMempoolTxs(next.unconfirmedTxs);
        setLatestArrivedHeight(next.block.height);
        setRecentBlocks(engine.getBlocks(10));
        setRecentTxs(engine.getAllTransactions().slice(0, 12));
        setAllBlocks(engine.getBlocks(50));
        if (txFilterType !== 'mempool') {
          setAllTxs(engine.getTransactions(txFilterType, txFilterText));
        }
        setTxCounts(computeTxCounts(engine.getAllTransactions(), next.unconfirmedCount));
        setAccounts(engine.getAccounts(accountFilterText));
        setMosaics(engine.getMosaics());
        setNowTick(Date.now());
      }, 6000);
      return () => clearInterval(timer);
    }

    const es = new EventSource('/api/stream');
    es.addEventListener('connected', () => setStreamActive(true));
    es.addEventListener('source', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as { stats: NetworkStats };
        setStats(payload.stats);
        loadOverview(false);
      } catch {
        // Ignore parse error
      }
    });
    es.addEventListener('new-block', (evt) => {
      if (!liveEnabledRef.current) return;
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          block: NemBlock;
          stats: NetworkStats;
          chart: ChartPoint[];
          unconfirmedCount: number;
          unconfirmedTxs?: NemTransaction[];
        };
        setStats(payload.stats);
        setChartPoints(payload.chart);
        setUnconfirmedCount(payload.unconfirmedCount);
        if (Array.isArray(payload.unconfirmedTxs)) {
          setMempoolTxs(payload.unconfirmedTxs);
        }
        setLatestArrivedHeight(payload.block.height);
        setRecentBlocks((prev) =>
          [payload.block, ...prev.filter((b) => b.height !== payload.block.height)].slice(0, 28),
        );
        setRecentTxs((prev) => {
          const merged = [...payload.block.transactions, ...prev];
          const seen = new Set<string>();
          return merged
            .filter((t) => {
              if (seen.has(t.hash)) return false;
              seen.add(t.hash);
              return true;
            })
            .slice(0, 12);
        });
        setAllBlocks((prev) =>
          prev.length > 0
            ? [payload.block, ...prev.filter((b) => b.height !== payload.block.height)].slice(0, 50)
            : prev,
        );
        setAllTxs((prev) =>
          prev.length > 0 && txFilterType === 'all' && !txFilterText.trim()
            ? [...payload.block.transactions, ...prev].slice(0, 100)
            : prev,
        );
        setNowTick(Date.now());
      } catch {
        // Ignore parse error
      }
    });
    es.onerror = () => {
      setStreamActive(false);
    };
    return () => {
      es.close();
    };
  }, [staticMode, ensureClientEngine, loadOverview, txFilterType, txFilterText, accountFilterText]);

  const openBlock = async (height: number) => {
    setSearchError(null);
    if (staticModeRef.current) {
      const blk = ensureClientEngine().getBlock(height);
      if (!blk) {
        setSearchError(`Blok #${height} belum tersedia.`);
        return;
      }
      setDetail({ type: 'block', data: blk });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    try {
      const res = await fetch(`/api/blocks/${height}`);
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setSearchError(err.error || `Blok #${height} tidak ditemukan.`);
        return;
      }
      setDetail({ type: 'block', data: (await res.json()) as NemBlock });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSearchError('Gagal memuat detail blok.');
    }
  };

  const openTransaction = async (hash: string) => {
    setSearchError(null);
    const localPending = mempoolTxs.find((t) => t.hash.toLowerCase() === hash.toLowerCase());
    if (localPending) {
      setDetail({ type: 'transaction', data: localPending });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (staticModeRef.current) {
      const tx = ensureClientEngine().getTransaction(hash);
      if (!tx) {
        setSearchError('Transaksi tidak ditemukan.');
        return;
      }
      setDetail({ type: 'transaction', data: tx });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    try {
      const res = await fetch(`/api/transactions/${encodeURIComponent(hash)}`);
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setSearchError(err.error || 'Transaksi tidak ditemukan.');
        return;
      }
      setDetail({ type: 'transaction', data: (await res.json()) as NemTransaction });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSearchError('Gagal memuat detail transaksi.');
    }
  };

  const openAccount = async (address: string) => {
    setSearchError(null);
    if (!address || address === 'N/A') {
      setSearchError('Alamat akun tidak tersedia pada transaksi ini.');
      return;
    }
    if (staticModeRef.current) {
      const acct = ensureClientEngine().getAccount(address);
      if (!acct) {
        setSearchError('Alamat akun tidak ditemukan.');
        return;
      }
      setDetail({ type: 'account', data: acct });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setOpeningAccount(address);
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(address)}`);
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setSearchError(err.error || 'Alamat akun tidak ditemukan.');
        return;
      }
      setDetail({ type: 'account', data: (await res.json()) as NemAccountDetail });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSearchError('Gagal memuat detail akun.');
    } finally {
      setOpeningAccount(null);
    }
  };

  const handleSearch = async (e: FormEvent, overrideQuery?: string) => {
    e.preventDefault();
    const q = (overrideQuery ?? searchQuery).trim();
    if (!q) return;
    if (overrideQuery) setSearchQuery(overrideQuery);
    setSearching(true);
    setSearchError(null);

    if (staticModeRef.current) {
      const result = ensureClientEngine().search(q);
      if (result.type === 'block' && result.block) setDetail({ type: 'block', data: result.block });
      else if (result.type === 'transaction' && result.transaction)
        setDetail({ type: 'transaction', data: result.transaction });
      else if (result.type === 'account' && result.account)
        setDetail({ type: 'account', data: result.account });
      else setSearchError(`Tidak ditemukan blok, transaksi, atau alamat untuk "${q}".`);
      setSearching(false);
      return;
    }

    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error();
      const result = (await res.json()) as SearchResult;
      if (result.type === 'block' && result.block) setDetail({ type: 'block', data: result.block });
      else if (result.type === 'transaction' && result.transaction)
        setDetail({ type: 'transaction', data: result.transaction });
      else if (result.type === 'account' && result.account)
        setDetail({ type: 'account', data: result.account });
      else setSearchError(`Tidak ditemukan blok, transaksi, atau alamat untuk "${q}".`);
    } catch {
      setSearchError('Pencarian gagal diproses. Silakan coba lagi.');
    } finally {
      setSearching(false);
    }
  };

  const switchTab = (next: NavTab) => {
    setDetail(null);
    setSearchError(null);
    setTab(next);
  };

  const openMempoolView = () => {
    setDetail(null);
    setTxFilterType('mempool');
    setTab('transactions');
  };

  const handleManualRefresh = () => {
    loadOverview(true);
    if (tab === 'blocks') loadBlocks();
    if (tab === 'transactions') loadTransactions();
    if (tab === 'accounts') loadAccounts();
    if (tab === 'nodes') loadNodes(true);
  };

  // Sorted & sliced lists for rich explorer views
  const emptyBlocksCount = useMemo(
    () => allBlocks.filter((b) => b.txCount === 0).length,
    [allBlocks],
  );

  const overviewHasActiveBlocks = useMemo(
    () => recentBlocks.some((b) => b.txCount > 0),
    [recentBlocks],
  );

  const visibleOverviewBlocks = useMemo(() => {
    const list =
      overviewBlockFilter === 'active' && overviewHasActiveBlocks
        ? recentBlocks.filter((b) => b.txCount > 0)
        : recentBlocks;
    return list.slice(0, 8);
  }, [recentBlocks, overviewBlockFilter, overviewHasActiveBlocks]);

  const displayedBlocks = useMemo(() => {
    const copy = hideEmptyBlocks ? allBlocks.filter((b) => b.txCount > 0) : [...allBlocks];
    if (blockSort === 'txCount') copy.sort((a, b) => b.txCount - a.txCount);
    else if (blockSort === 'volume') copy.sort((a, b) => b.totalVolumeXem - a.totalVolumeXem);
    else if (blockSort === 'fee') copy.sort((a, b) => b.totalFeeXem - a.totalFeeXem);
    else copy.sort((a, b) => b.height - a.height);
    return copy.slice(0, blockLimit);
  }, [allBlocks, blockSort, blockLimit, hideEmptyBlocks]);

  const blockStatsSummary = useMemo(() => {
    if (allBlocks.length === 0) return { avgTx: 0, avgSize: 0, totalFees: 0 };
    const totalTx = allBlocks.reduce((s, b) => s + b.txCount, 0);
    const totalSize = allBlocks.reduce((s, b) => s + b.sizeBytes, 0);
    const totalFees = allBlocks.reduce((s, b) => s + b.totalFeeXem, 0);
    return {
      avgTx: totalTx / allBlocks.length,
      avgSize: Math.round(totalSize / allBlocks.length),
      totalFees,
    };
  }, [allBlocks]);

  const displayedTxs = useMemo(() => {
    const base = txFilterType === 'mempool' ? mempoolTxs : allTxs;
    const q = txFilterText.trim().toLowerCase().replace(/-/g, '');
    const filtered = base.filter((tx) => {
      if (hideZeroXem && tx.amountXem <= 0) return false;
      if (!q) return true;
      return (
        tx.hash.toLowerCase().includes(q) ||
        tx.sender.toLowerCase().includes(q) ||
        tx.recipient.toLowerCase().includes(q) ||
        Boolean(tx.message?.toLowerCase().includes(q)) ||
        Boolean(tx.mosaicName?.toLowerCase().includes(q))
      );
    });

    if (txSort === 'amount') filtered.sort((a, b) => b.amountXem - a.amountXem);
    else if (txSort === 'fee') filtered.sort((a, b) => b.feeXem - a.feeXem);
    else filtered.sort((a, b) => b.height - a.height || b.timestamp - a.timestamp);
    return filtered.slice(0, txLimit);
  }, [txFilterType, mempoolTxs, allTxs, txFilterText, txSort, txLimit, hideZeroXem]);

  const hiddenZeroCount = useMemo(() => {
    const base = txFilterType === 'mempool' ? mempoolTxs : allTxs;
    return base.filter((tx) => tx.amountXem <= 0).length;
  }, [txFilterType, mempoolTxs, allTxs]);

  const sortedAccounts = useMemo(() => {
    const base = onlyWithTx ? accounts.filter((a) => a.txCount > 0) : accounts;
    const list = [...base];
    if (accountSubTab === 'harvesters') {
      return list.sort((a, b) => b.harvestedBlocks - a.harvestedBlocks || b.importance - a.importance);
    }
    return list.sort((a, b) => b.balanceXem - a.balanceXem || b.txCount - a.txCount);
  }, [accounts, accountSubTab, onlyWithTx]);

  const topBalance = useMemo(
    () => Math.max(1, ...accounts.map((a) => a.balanceXem)),
    [accounts],
  );

  const filteredMosaics = useMemo(() => {
    const q = accountFilterText.trim().toLowerCase();
    if (!q) return mosaics;
    return mosaics.filter(
      (m) => m.name.toLowerCase().includes(q) || m.namespace.toLowerCase().includes(q),
    );
  }, [mosaics, accountFilterText]);

  const sourceLabel =
    stats?.source === 'live-node'
      ? `Sumber Data — ${stats.nodeName || (nodesData?.activeNodeUrl === stats.nodeUrl ? nodesData.activeNodeName : stats.nodeUrl)}`
      : staticMode
        ? stats?.nodeName || 'Aliran Lokal Real-Time NemScan Vault (Mode Browser)'
        : stats?.nodeName || 'Aliran Lokal Real-Time NemScan Vault';

  const handleExportBlocks = () => {
    downloadCsv(
      'nemscan-blok.csv',
      ['Blok', 'Hash', 'Pemanen', 'Tx', 'Ukuran (Byte)', 'Volume XEM', 'Biaya XEM', 'Kesulitan', 'Waktu'],
      displayedBlocks.map((b) => [
        b.height,
        b.hash,
        b.harvester,
        b.txCount,
        b.sizeBytes,
        b.totalVolumeXem,
        b.totalFeeXem,
        b.difficulty,
        new Date(b.timestamp).toISOString(),
      ]),
    );
  };

  const handleExportTxs = () => {
    downloadCsv(
      `nemscan-transaksi-${txFilterType}.csv`,
      ['Hash', 'Jenis', 'Status', 'Blok', 'Pengirim', 'Penerima', 'Jumlah XEM', 'Biaya XEM', 'Mosaik', 'Pesan', 'Waktu'],
      displayedTxs.map((tx) => [
        tx.hash,
        kindLabel(tx.kind),
        tx.status,
        tx.height,
        tx.sender,
        tx.recipient,
        tx.amountXem,
        tx.feeXem,
        tx.mosaicName ?? '',
        tx.message ?? '',
        new Date(tx.timestamp).toISOString(),
      ]),
    );
  };

  const handleExportAccounts = () => {
    if (accountSubTab === 'mosaics') {
      downloadCsv(
        'nemscan-mosaik.csv',
        ['Nama', 'Namespace', 'Jenis', 'Aktivitas Tx', 'Total Unit', 'Blok Terakhir'],
        filteredMosaics.map((m) => [m.name, m.namespace, m.kind, m.txCount, m.totalQuantity, m.lastHeight]),
      );
      return;
    }
    downloadCsv(
      `nemscan-akun-${accountSubTab}.csv`,
      ['Peringkat', 'Alamat', 'Label', 'Saldo XEM', 'Porsi Suplai', 'Saldo Vested', 'Skor PoI (%)', 'Blok Dipanen', 'Tx'],
      sortedAccounts.map((a, idx) => [
        idx + 1,
        a.address,
        a.label ?? '',
        a.balanceXem,
        formatSupplyShare(a.balanceXem),
        a.vestedBalanceXem,
        a.importance,
        a.harvestedBlocks,
        a.txCount,
      ]),
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {/* Top Bar — Clean 3-zone contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0A101D]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => switchTab('overview')}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight font-display text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded"
          >
            <NemSmallMark />
            <span>
              NemScan <span className="text-amber-600 dark:text-amber-400">Vault</span>
            </span>
          </button>

          <nav
            aria-label="Navigasi utama"
            className="flex items-center gap-4 sm:gap-6 text-sm font-medium overflow-x-auto"
          >
            {(
              [
                ['overview', 'Ringkasan'],
                ['blocks', 'Blok'],
                ['transactions', 'Transaksi'],
                ['accounts', 'Akun'],
                ['nodes', 'Node'],
                ['supernodes', 'Supernode'],
                ['nsmosaics', 'NS & Mosaik'],
                ['polls', 'Polling'],
              ] as const
            ).map(([key, label]) => {
              const active = tab === key && !detail;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => switchTab(key)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-amber-500 text-slate-900 dark:border-amber-400 dark:text-white'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Hero Banner with Search & Rotating NEM Vault Emblem */}
        <section className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 px-6 py-7 sm:px-10 sm:py-9">
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-5">
              <div>
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight font-display text-slate-900 dark:text-white [text-wrap:balance]">
                  NemScan <span className="text-amber-600 dark:text-amber-400">Vault</span>
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2 max-w-2xl leading-relaxed">
                  Penjelajah blockchain NEM (XEM) NIS1 lengkap: pantau blok, transaksi terkonfirmasi, mempool, daftar kaya, mosaik, dan node jaringan secara real-time.
                </p>
              </div>

              <div className="max-w-2xl space-y-2.5">
                <form onSubmit={handleSearch} className="flex items-stretch gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari tinggi blok, hash transaksi, alamat N…, atau label dompet…"
                      className="w-full h-12 pl-10 pr-12 rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-700/90 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
                    />
                    <kbd
                      aria-hidden="true"
                      className="hidden sm:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 rounded pointer-events-none"
                    >
                      /
                    </kbd>
                  </div>
                  <button
                    type="submit"
                    disabled={searching}
                    className="h-12 px-6 rounded-xl bg-teal-700 hover:bg-teal-600 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {searching ? 'Melacak…' : 'Lacak'}
                  </button>
                </form>

                {searchError && (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                    {searchError}
                  </p>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <NemVaultLogo size={184} />
              <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center">
                NEM NIS1 · Konsensus Proof of Importance
              </p>
            </div>
          </div>

          {/* Full-width 6-metric network telemetry strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-4 pt-6 mt-6 border-t border-slate-200 dark:border-slate-800/90">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Harga XEM</p>
              <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5 whitespace-nowrap">
                {stats?.priceUsd ? formatPriceUsd(stats.priceUsd) : '—'}
              </p>
              {typeof stats?.priceChange24h === 'number' && (
                <p
                  className={`text-[11px] font-mono tabular-nums font-medium mt-0.5 ${
                    stats.priceChange24h >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {stats.priceChange24h >= 0 ? '▲ +' : '▼ '}
                  {stats.priceChange24h.toFixed(2)}% (24j)
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Kap. Pasar</p>
              <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                {stats?.marketCapUsd ? formatMarketCap(stats.marketCapUsd) : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                Suplai {formatNumber(NEM_TOTAL_SUPPLY_XEM / 1e9, 2)}B XEM
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tinggi Blok</p>
              <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                {stats ? formatNumber(stats.height) : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Waktu Blok Rata-rata</p>
              <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                {stats ? `~${stats.avgBlockTimeSec} dtk` : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Volume 10 Blok</p>
              <p className="text-lg font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                {stats ? `${formatXem(stats.recentVolumeXem, 0)}` : '—'}{' '}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">XEM</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Mempool (Tertunda)</p>
              <button
                type="button"
                onClick={openMempoolView}
                className="text-lg font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 hover:underline mt-0.5 block"
              >
                {formatNumber(unconfirmedCount)} tx
              </button>
            </div>
          </div>
        </section>

        {/* Full-Width Workspace Control Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
              {streamActive && liveEnabled && (
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
                />
              )}
              {streamActive && liveEnabled ? 'Aliran langsung aktif' : 'Aliran dijeda'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{sourceLabel}</span>
            {stats && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {formatNumber(stats.totalTrackedAccounts)} akun terpantau
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Diperbarui {formatAge(stats.lastUpdated, nowTick)}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTimeZone((tz) => (tz === 'utc' ? 'local' : 'utc'))}
              title="Ubah zona waktu tampilan timestamp"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{timeZone === 'utc' ? 'UTC' : 'Lokal'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLiveEnabled((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium transition-colors whitespace-nowrap"
            >
              {liveEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{liveEnabled ? 'Jeda' : 'Lanjutkan'}</span>
            </button>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* Active Detail Views */}
        {detail?.type === 'block' && (
          <BlockDetailView
            block={detail.data}
            latestHeight={stats?.height}
            timeZone={timeZone}
            priceUsd={stats?.priceUsd}
            onBack={() => setDetail(null)}
            onOpenTx={openTransaction}
            onOpenAccount={openAccount}
            onOpenBlock={openBlock}
          />
        )}
        {detail?.type === 'transaction' && (
          <TransactionDetailView
            tx={detail.data}
            timeZone={timeZone}
            priceUsd={stats?.priceUsd}
            onBack={() => setDetail(null)}
            onOpenBlock={openBlock}
            onOpenAccount={openAccount}
          />
        )}
        {detail?.type === 'account' && (
          <AccountDetailView
            account={detail.data}
            timeZone={timeZone}
            priceUsd={stats?.priceUsd}
            onBack={() => setDetail(null)}
            onOpenTx={openTransaction}
            onOpenBlock={openBlock}
            onOpenAccount={openAccount}
          />
        )}

        {/* Tab 1: Ringkasan — Full-Width Chart + Dual Live Panels (Etherscan / BscScan layout) */}
        {!detail && tab === 'overview' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 sm:p-6">
              <ThroughputChart points={chartPoints} onSelectBlock={openBlock} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* Left: Latest Blocks */}
              <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                      Blok Terbaru
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {overviewBlockFilter === 'active' && overviewHasActiveBlocks
                        ? 'Blok tersegel terbaru berisi transaksi'
                        : 'Termasuk blok kosong di ujung rantai'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setOverviewBlockFilter('active')}
                        className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap ${
                          overviewBlockFilter === 'active'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        Ada Tx
                      </button>
                      <button
                        type="button"
                        onClick={() => setOverviewBlockFilter('all')}
                        className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap ${
                          overviewBlockFilter === 'all'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        Semua
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchTab('blocks')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-amber-400 dark:hover:text-amber-300 whitespace-nowrap"
                    >
                      <span>Lihat semua</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div className="p-5 space-y-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 flex-1">
                    {visibleOverviewBlocks.map((b) => {
                      const isEmpty = b.txCount === 0;
                      return (
                        <li
                          key={b.height}
                          className={`px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors flex items-center justify-between gap-4 ${
                            b.height === latestArrivedHeight ? 'animate-row-arrive' : ''
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-3.5">
                            <button
                              type="button"
                              onClick={() => openBlock(b.height)}
                              className={`shrink-0 w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs font-mono font-semibold hover:border-amber-500 transition-colors ${
                                isEmpty
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : 'text-teal-700 dark:text-amber-400'
                              }`}
                            >
                              Bk
                            </button>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openBlock(b.height)}
                                  className="font-mono tabular-nums text-sm font-semibold text-teal-700 dark:text-amber-400 hover:underline"
                                >
                                  #{formatNumber(b.height)}
                                </button>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {formatAge(b.timestamp, nowTick)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                                Pemanen{' '}
                                <button
                                  type="button"
                                  onClick={() => openAccount(b.harvester)}
                                  className="font-mono text-slate-800 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400"
                                >
                                  {shortAddress(b.harvester, 7, 5)}
                                </button>
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0 space-y-0.5">
                            <p
                              className={`font-mono tabular-nums text-xs whitespace-nowrap ${
                                isEmpty
                                  ? 'font-normal text-slate-400 dark:text-slate-500'
                                  : 'font-semibold text-slate-900 dark:text-white'
                              }`}
                            >
                              {isEmpty ? 'Blok kosong' : `${formatXem(b.totalVolumeXem, 2)} XEM`}
                            </p>
                            <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {b.txCount} tx · Biaya {formatXem(b.totalFeeXem, 3)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Right: Latest Transactions */}
              <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                      Transaksi Terbaru
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Arus transfer XEM, mosaik, dan multisig
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab('transactions')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-amber-400 dark:hover:text-amber-300 whitespace-nowrap"
                  >
                    <span>Lihat semua</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {loading ? (
                  <div className="p-5 space-y-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 flex-1">
                    {recentTxs.slice(0, 8).map((tx) => (
                      <li
                        key={tx.hash}
                        className={`px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors flex items-center justify-between gap-4 ${
                          tx.height === latestArrivedHeight ? 'animate-row-arrive' : ''
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-3.5">
                          <button
                            type="button"
                            onClick={() => openTransaction(tx.hash)}
                            className="shrink-0 w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs font-mono font-semibold text-teal-700 dark:text-teal-400 hover:border-teal-500 transition-colors"
                          >
                            Tx
                          </button>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => openTransaction(tx.hash)}
                                className="font-mono text-xs sm:text-sm font-medium text-teal-700 dark:text-teal-400 hover:underline truncate"
                              >
                                {shortHash(tx.hash, 8, 6)}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleInlineCopy(tx.hash)}
                                title="Salin hash transaksi"
                                aria-label="Salin hash transaksi"
                                className="p-0.5 rounded text-slate-400 hover:text-teal-700 dark:hover:text-amber-400 transition-colors shrink-0"
                              >
                                {copiedTxHash === tx.hash ? (
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              <span className={`text-[11px] font-medium whitespace-nowrap ${kindColorClass(tx.kind)}`}>
                                {kindLabel(tx.kind)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5 font-mono">
                              <button
                                type="button"
                                onClick={() => openAccount(tx.sender)}
                                className="hover:text-teal-700 dark:hover:text-teal-400"
                              >
                                {shortAddress(tx.sender, 5, 4)}
                              </button>
                              <span className="mx-1 text-slate-400">→</span>
                              <button
                                type="button"
                                onClick={() => openAccount(tx.recipient)}
                                className="hover:text-teal-700 dark:hover:text-teal-400"
                              >
                                {shortAddress(tx.recipient, 5, 4)}
                              </button>
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-0.5">
                          <p
                            className={`font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                              tx.amountXem > 0
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-400 dark:text-slate-500 font-normal'
                            }`}
                          >
                            {formatXem(tx.amountXem)} XEM
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatAge(tx.timestamp, nowTick)} · Biaya {formatXem(tx.feeXem, 3)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}

        {/* Tab 2: Blok — Full Blockchain Block Table */}
        {!detail && tab === 'blocks' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-xl p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Blok Terindeks</p>
                <p className="text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
                  {formatNumber(allBlocks.length)}
                </p>
              </div>
              <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-xl p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Rata-rata Tx / Blok</p>
                <p className="text-xl font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 mt-1">
                  {formatNumber(blockStatsSummary.avgTx, 1)}
                </p>
              </div>
              <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-xl p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Rata-rata Ukuran</p>
                <p className="text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
                  {formatBytes(blockStatsSummary.avgSize)}
                </p>
              </div>
              <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-xl p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Imbalan Biaya</p>
                <p className="text-xl font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 mt-1">
                  {formatXem(blockStatsSummary.totalFees, 4)} XEM
                </p>
              </div>
            </div>

            <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                    Penjelajah Blok
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    Menampilkan {displayedBlocks.length} dari {allBlocks.length} blok terindeks
                    {emptyBlocksCount > 0 ? ` (${emptyBlocksCount} blok kosong)` : ''}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    aria-label="Urutkan blok"
                    value={blockSort}
                    onChange={(e) => setBlockSort(e.target.value as BlockSort)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/35"
                  >
                    <option value="newest">Terbaru</option>
                    <option value="txCount">Tx Terbanyak</option>
                    <option value="volume">Volume Terbesar</option>
                    <option value="fee">Biaya Terbesar</option>
                  </select>
                  <select
                    aria-label="Jumlah baris blok"
                    value={blockLimit}
                    onChange={(e) => setBlockLimit(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/35"
                  >
                    <option value={15}>15 / halaman</option>
                    <option value={25}>25 / halaman</option>
                    <option value={50}>50 / halaman</option>
                  </select>
                  <button
                    type="button"
                    aria-pressed={hideEmptyBlocks}
                    onClick={() => setHideEmptyBlocks((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border font-medium whitespace-nowrap transition-colors ${
                      hideEmptyBlocks
                        ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:border-amber-400/70 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    Sembunyikan Blok Kosong
                  </button>
                  <button
                    type="button"
                    onClick={handleExportBlocks}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                      <th className="py-3 pl-5 pr-3 font-medium">Blok</th>
                      <th className="py-3 px-3 font-medium">Waktu</th>
                      <th className="py-3 px-3 font-medium">Hash Blok</th>
                      <th className="py-3 px-3 font-medium">Pemanen</th>
                      <th className="py-3 px-3 font-medium text-right">Tx</th>
                      <th className="py-3 px-3 font-medium text-right">Ukuran</th>
                      <th className="py-3 px-3 font-medium text-right">Volume XEM</th>
                      <th className="py-3 px-3 font-medium text-right">Biaya</th>
                      <th className="py-3 pl-3 pr-5 font-medium text-right">Kesulitan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {displayedBlocks.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 px-4 text-center">
                          <p className="text-slate-500 dark:text-slate-400">
                            {hideEmptyBlocks && emptyBlocksCount > 0
                              ? 'Semua blok yang dimuat saat ini tidak memiliki transaksi (0 tx).'
                              : 'Belum ada blok yang tersedia saat ini.'}
                          </p>
                          {hideEmptyBlocks && (
                            <button
                              type="button"
                              onClick={() => setHideEmptyBlocks(false)}
                              className="mt-3 inline-flex items-center px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-700 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                              Tampilkan Semua Blok
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      displayedBlocks.map((b) => {
                        const isEmpty = b.txCount === 0;
                        return (
                          <tr
                            key={b.height}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                          >
                            <td className="py-3 pl-5 pr-3 font-mono tabular-nums font-medium whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openBlock(b.height)}
                                className="text-teal-700 dark:text-amber-400 hover:underline"
                              >
                                #{formatNumber(b.height)}
                              </button>
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                              {formatAge(b.timestamp, nowTick)}
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openBlock(b.height)}
                                className="hover:text-teal-700 dark:hover:text-teal-400 block"
                              >
                                {shortHash(b.hash, 8, 6)}
                              </button>
                              {isEmpty && (
                                <span className="text-[11px] font-sans italic text-slate-400 dark:text-slate-500">
                                  Kosong (0 tx)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openAccount(b.harvester)}
                                className="text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
                              >
                                {shortAddress(b.harvester, 8, 5)}
                              </button>
                            </td>
                            <td
                              className={`py-3 px-3 text-right font-mono tabular-nums ${
                                isEmpty
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : 'font-medium text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {b.txCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatBytes(b.sizeBytes)}
                            </td>
                            <td
                              className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                                isEmpty
                                  ? 'font-normal text-slate-400 dark:text-slate-500'
                                  : 'font-medium text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {formatXem(b.totalVolumeXem)} XEM
                            </td>
                            <td
                              className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                                isEmpty
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {formatXem(b.totalFeeXem, 4)}
                            </td>
                            <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatDifficulty(b.difficulty)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* Tab 3: Transaksi — Including Mempool (Tertunda), Filters, Sort, CSV */}
        {!detail && tab === 'transactions' && (
          <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                    {txFilterType === 'mempool'
                      ? 'Transaksi Tertunda (Mempool)'
                      : 'Penjelajah Transaksi'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {displayedTxs.length} transaksi ditampilkan
                    {txFilterType === 'mempool'
                      ? ' · Menunggu dimasukkan ke blok berikutnya.'
                      : ' sesuai filter dan urutan saat ini.'}
                    {hideZeroXem && hiddenZeroCount > 0
                      ? ` (${hiddenZeroCount} tx 0 XEM disembunyikan)`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="text"
                    value={txFilterText}
                    onChange={(e) => setTxFilterText(e.target.value)}
                    placeholder="Saring hash, alamat, mosaik, atau pesan…"
                    className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
                  />
                  <select
                    aria-label="Urutkan transaksi"
                    value={txSort}
                    onChange={(e) => setTxSort(e.target.value as TxSort)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="newest">Terbaru</option>
                    <option value="amount">Jumlah Terbesar</option>
                    <option value="fee">Biaya Terbesar</option>
                  </select>
                  <select
                    aria-label="Jumlah baris transaksi"
                    value={txLimit}
                    onChange={(e) => setTxLimit(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value={20}>20 / halaman</option>
                    <option value={30}>30 / halaman</option>
                    <option value={60}>60 / halaman</option>
                    <option value={100}>100 / halaman</option>
                  </select>
                  <button
                    type="button"
                    aria-pressed={hideZeroXem}
                    onClick={() => setHideZeroXem((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border font-medium whitespace-nowrap transition-colors ${
                      hideZeroXem
                        ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:border-amber-400/70 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    Sembunyikan 0 XEM
                  </button>
                  <button
                    type="button"
                    onClick={handleExportTxs}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
                {TX_FILTERS.map((f) => {
                  const active = txFilterType === f.value;
                  const count = f.value === 'mempool' ? unconfirmedCount : txCounts[f.value];
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setTxFilterType(f.value)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          f.value === 'mempool' && count > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : count === 0
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3 font-medium">Hash</th>
                    <th className="py-3 px-3 font-medium">Jenis</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-3 font-medium">Blok</th>
                    <th className="py-3 px-3 font-medium">Dari → Ke</th>
                    <th className="py-3 px-3 font-medium">Waktu</th>
                    <th className="py-3 px-3 font-medium text-right">Biaya</th>
                    <th className="py-3 pl-3 pr-5 font-medium text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {displayedTxs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 px-4 text-center">
                        <p className="text-slate-500 dark:text-slate-400">
                          {txFilterType === 'mempool'
                            ? 'Saat ini tidak ada transaksi yang tertunda di mempool.'
                            : hideZeroXem && hiddenZeroCount > 0 && txFilterText.trim() === ''
                              ? 'Semua transaksi pada filter ini bernilai 0 XEM.'
                              : txFilterText.trim()
                                ? `Tidak ada transaksi yang cocok dengan "${txFilterText.trim()}".`
                                : `Belum ada transaksi jenis "${TX_FILTERS.find((f) => f.value === txFilterType)?.label ?? txFilterType}" pada cuplikan node aktif saat ini.`}
                        </p>
                        {(txFilterType !== 'all' || txFilterText.trim() !== '' || hideZeroXem) && (
                          <button
                            type="button"
                            onClick={() => {
                              setTxFilterType('all');
                              setTxFilterText('');
                              setHideZeroXem(false);
                            }}
                            className="mt-3 inline-flex items-center px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-700 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                          >
                            Tampilkan Semua Transaksi
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    displayedTxs.map((tx) => {
                      const isZero = tx.amountXem <= 0;
                      const subtitle = tx.mosaicName
                        ? tx.mosaicName
                        : tx.message
                          ? tx.message
                          : isZero
                            ? 'Tanpa nilai transfer (pesan / metadata)'
                            : null;
                      return (
                        <tr
                          key={tx.hash}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                        >
                          <td className="py-3 pl-5 pr-3 font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openTransaction(tx.hash)}
                              className="text-teal-700 dark:text-teal-400 hover:underline block"
                            >
                              {shortHash(tx.hash, 10, 6)}
                            </button>
                            {subtitle && (
                              <span
                                className={`text-[11px] font-sans truncate max-w-[220px] block ${
                                  tx.mosaicName || tx.message
                                    ? 'text-slate-500 dark:text-slate-400'
                                    : 'text-slate-400 dark:text-slate-500 italic'
                                }`}
                              >
                                {subtitle}
                              </span>
                            )}
                          </td>
                          <td className={`py-3 px-3 font-medium whitespace-nowrap ${kindColorClass(tx.kind)}`}>
                            {kindLabel(tx.kind)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {tx.status === 'confirmed' ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Terkonfirmasi
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                                <Clock className="w-3 h-3" />
                                Tertunda
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            {tx.status === 'confirmed' ? (
                              <button
                                type="button"
                                onClick={() => openBlock(tx.height)}
                                className="text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400"
                              >
                                #{formatNumber(tx.height)}
                              </button>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openAccount(tx.sender)}
                              className="hover:text-teal-700 dark:hover:text-teal-400"
                            >
                              {shortAddress(tx.sender, 6, 4)}
                            </button>
                            <span className="mx-1.5 text-slate-400">→</span>
                            <button
                              type="button"
                              onClick={() => openAccount(tx.recipient)}
                              className="hover:text-teal-700 dark:hover:text-teal-400"
                            >
                              {shortAddress(tx.recipient, 6, 4)}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {formatAge(tx.timestamp, nowTick)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatXem(tx.feeXem, 4)}
                          </td>
                          <td
                            className={`py-3 pl-3 pr-5 text-right font-mono tabular-nums whitespace-nowrap ${
                              isZero
                                ? 'font-normal text-slate-400 dark:text-slate-500'
                                : 'font-medium text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {formatXem(tx.amountXem)} XEM
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 4: Akun — Rich List, Top Harvesters, Mosaics & Namespaces */}
        {!detail && tab === 'accounts' && (
          <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                    {accountSubTab === 'richlist'
                      ? 'Daftar Kaya (Rich List)'
                      : accountSubTab === 'harvesters'
                        ? 'Pemanen Blok Teratas (Top Harvesters)'
                        : 'Indeks Mosaik & Namespace'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {accountSubTab === 'mosaics'
                      ? `${filteredMosaics.length} aset mosaik/namespace terdeteksi dari aktivitas jaringan.`
                      : `${sortedAccounts.length} akun terpantau berdasarkan aktivitas on-chain.`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="text"
                    value={accountFilterText}
                    onChange={(e) => setAccountFilterText(e.target.value)}
                    placeholder={
                      accountSubTab === 'mosaics'
                        ? 'Saring nama mosaik atau namespace…'
                        : 'Saring alamat atau label…'
                    }
                    className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
                  />
                  {accountSubTab !== 'mosaics' && (
                    <button
                      type="button"
                      aria-pressed={onlyWithTx}
                      onClick={() => setOnlyWithTx((v) => !v)}
                      className={`px-3 py-1.5 rounded-lg border font-medium whitespace-nowrap transition-colors ${
                        onlyWithTx
                          ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:border-amber-400/70 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      Hanya Punya Tx
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportAccounts}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
                {(
                  [
                    ['richlist', 'Daftar Kaya'],
                    ['harvesters', 'Pemanen Teratas'],
                    ['mosaics', 'Mosaik & Namespace'],
                  ] as const
                ).map(([val, label]) => {
                  const active = accountSubTab === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAccountSubTab(val)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {accountSubTab === 'mosaics' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                      <th className="py-3 pl-5 pr-3 font-medium">Nama Aset</th>
                      <th className="py-3 px-3 font-medium">Namespace</th>
                      <th className="py-3 px-3 font-medium">Jenis</th>
                      <th className="py-3 px-3 font-medium text-right">Aktivitas Tx</th>
                      <th className="py-3 px-3 font-medium text-right">Total Unit</th>
                      <th className="py-3 px-3 font-medium text-right">Blok Terakhir</th>
                      <th className="py-3 pl-3 pr-5 font-medium text-right">Waktu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredMosaics.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                          Belum ada mosaik atau namespace yang cocok dengan pencarian.
                        </td>
                      </tr>
                    ) : (
                      filteredMosaics.map((m) => (
                        <tr
                          key={m.name}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                        >
                          <td className="py-3 pl-5 pr-3 font-mono font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                            {m.name}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {m.namespace}
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {m.kind === 'mosaic' ? 'Mosaik' : 'Namespace'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatNumber(m.txCount)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {formatNumber(m.totalQuantity)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openBlock(m.lastHeight)}
                              className="text-teal-700 dark:text-amber-400 hover:underline"
                            >
                              #{formatNumber(m.lastHeight)}
                            </button>
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {formatAge(m.lastTimestamp, nowTick)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                      <th className="py-3 pl-5 pr-2 font-medium">#</th>
                      <th className="py-3 px-3 font-medium">Alamat NEM</th>
                      <th className="py-3 px-3 font-medium">Label</th>
                      <th className="py-3 px-3 font-medium text-right">Saldo XEM</th>
                      <th className="py-3 px-3 font-medium text-right">% Suplai</th>
                      <th className="py-3 px-3 font-medium text-right">Kepentingan</th>
                      <th className="py-3 px-3 font-medium text-right">Blok Panen</th>
                      <th className="py-3 px-3 font-medium text-right">Tx</th>
                      <th className="py-3 pl-3 pr-5 font-medium text-right">Terakhir Aktif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {sortedAccounts.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 px-4 text-center">
                          <p className="text-slate-500 dark:text-slate-400">
                            Tidak ada akun yang cocok dengan filter saat ini.
                          </p>
                          {(accountFilterText.trim() !== '' || onlyWithTx) && (
                            <button
                              type="button"
                              onClick={() => {
                                setAccountFilterText('');
                                setOnlyWithTx(false);
                              }}
                              className="mt-3 inline-flex items-center px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-700 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                              Tampilkan Semua Akun
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      sortedAccounts.map((acct, idx) => {
                        const barPct = Math.max(
                          acct.balanceXem > 0 ? 2 : 0,
                          Math.round((acct.balanceXem / topBalance) * 100),
                        );
                        const isOpening = openingAccount === acct.address;
                        return (
                          <tr
                            key={acct.address}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                          >
                            <td className="py-3 pl-5 pr-2 font-mono tabular-nums text-slate-400 dark:text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-3 font-mono whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openAccount(acct.address)}
                                disabled={isOpening}
                                className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-60"
                              >
                                <span>{shortAddress(acct.address, 9, 6)}</span>
                                {isOpening ? (
                                  <RefreshCw className="w-3 h-3 animate-spin opacity-80" />
                                ) : (
                                  <ChevronRight className="w-3 h-3 opacity-60" />
                                )}
                              </button>
                            </td>
                            <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {acct.label || '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              <div className={acct.balanceXem <= 0 ? 'font-normal text-slate-400 dark:text-slate-500' : ''}>
                                {formatXem(acct.balanceXem)}
                              </div>
                              <div className="mt-1 h-1 w-24 ml-auto rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full bg-amber-500 dark:bg-amber-400 rounded-full"
                                  style={{ width: `${barPct}%` }}
                                />
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatSupplyShare(acct.balanceXem)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {formatNumber(acct.importance, 4)}%
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatNumber(acct.harvestedBlocks)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              <button
                                type="button"
                                onClick={() => openAccount(acct.address)}
                                className={`hover:underline ${
                                  acct.txCount > 0
                                    ? 'text-teal-700 dark:text-amber-400 font-medium'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {formatNumber(acct.txCount)} tx
                              </button>
                            </td>
                            <td className="py-3 pl-3 pr-5 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                              {formatDateTime(acct.lastActive)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Tab 5: Node */}
        {!detail && tab === 'nodes' && (
          <NodesView
            data={nodesData}
            loading={nodesLoading}
            reconnectingUrl={reconnectingNodeUrl}
            error={nodesError}
            nowTick={nowTick}
            staticMode={staticMode}
            onRefreshScan={() => loadNodes(true)}
            onConnectNode={handleConnectNode}
          />
        )}

        {/* Tab 6: Supernode */}
        {!detail && tab === 'supernodes' && (
          <SupernodesView
            timeZone={timeZone}
            onSelectTx={(hash) => void openTransaction(hash)}
          />
        )}

        {/* Tab 7: NS & Mosaik */}
        {!detail && tab === 'nsmosaics' && (
          <NsMosaicView
            timeZone={timeZone}
            onSelectAccount={(addr) => void openAccount(addr)}
            onSelectTx={(hash) => void openTransaction(hash)}
            onSelectBlock={(h) => void openBlock(h)}
          />
        )}

        {/* Tab 8: Polling */}
        {!detail && tab === 'polls' && (
          <PollsView
            timeZone={timeZone}
            onSelectAccount={(addr) => void openAccount(addr)}
          />
        )}

        {/* Traktir Kopi — Full-width bottom section above footer */}
        <div className="pt-4">
          <TraktirKopiCard config={coffeeConfig} />
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="mt-8 border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0A101D]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>© 2026 NemScan Vault · Penjelajah Blok &amp; Transaksi NEM (XEM) NIS1</p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => switchTab('overview')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Ringkasan
            </button>
            <button
              type="button"
              onClick={() => switchTab('blocks')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Blok
            </button>
            <button
              type="button"
              onClick={() => switchTab('transactions')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Transaksi
            </button>
            <button
              type="button"
              onClick={() => {
                setDetail(null);
                setAccountSubTab('richlist');
                setTab('accounts');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Rich List
            </button>
            <button
              type="button"
              onClick={() => {
                setDetail(null);
                setAccountSubTab('mosaics');
                setTab('accounts');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Mosaik
            </button>
            <button
              type="button"
              onClick={() => switchTab('nodes')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Node
            </button>
            <button
              type="button"
              onClick={() => switchTab('supernodes')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Supernode
            </button>
            <button
              type="button"
              onClick={() => switchTab('nsmosaics')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              NS &amp; Mosaik
            </button>
            <button
              type="button"
              onClick={() => switchTab('polls')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Polling
            </button>
            <a
              href="#traktir-kopi"
              className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
            >
              Traktir Kopi
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
