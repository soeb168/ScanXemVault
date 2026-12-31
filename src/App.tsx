import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ChevronRight,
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
import { ThroughputChart } from './components/ThroughputChart';
import { TraktirKopiCard } from './components/TraktirKopiCard';
import type {
  ChartPoint,
  CoffeeConfig,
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
  formatAge,
  formatDateTime,
  formatDifficulty,
  formatNumber,
  formatXem,
  kindColorClass,
  kindLabel,
  shortAddress,
  shortHash,
} from './utils/format';

type NavTab = 'overview' | 'blocks' | 'transactions' | 'accounts' | 'nodes';
type DetailState =
  | { type: 'block'; data: NemBlock }
  | { type: 'transaction'; data: NemTransaction }
  | { type: 'account'; data: NemAccountDetail }
  | null;

const DEFAULT_COFFEE_CONFIG: CoffeeConfig = {
  address: 'NB2XEM7KOPISUPPORT2026NEMSCANINDONESIA9Q',
  label: 'NemScan Vault',
  network: 'NEM (XEM) · NIS1',
};

const TX_FILTERS: Array<{ value: 'all' | TransactionKind; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'mosaic', label: 'Mosaik' },
  { value: 'multisig', label: 'Multisig' },
  { value: 'importance', label: 'Pentingnya' },
  { value: 'namespace', label: 'Namespace' },
];

export default function App() {
  // Vault defaults to sleek obsidian dark mode; users can still toggle light mode cleanly
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('nemscan_vault_theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  const [tab, setTab] = useState<NavTab>('overview');
  const [detail, setDetail] = useState<DetailState>(null);

  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [recentBlocks, setRecentBlocks] = useState<NemBlock[]>([]);
  const [recentTxs, setRecentTxs] = useState<NemTransaction[]>([]);
  const [allBlocks, setAllBlocks] = useState<NemBlock[]>([]);
  const [allTxs, setAllTxs] = useState<NemTransaction[]>([]);
  const [accounts, setAccounts] = useState<NemAccountSummary[]>([]);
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
  const [txFilterType, setTxFilterType] = useState<'all' | TransactionKind>('all');
  const [txFilterText, setTxFilterText] = useState('');
  const [accountFilterText, setAccountFilterText] = useState('');

  const liveEnabledRef = useRef(liveEnabled);
  liveEnabledRef.current = liveEnabled;
  const staticEngineRef = useRef<ClientChainEngine | null>(null);
  const staticModeRef = useRef(staticMode);
  staticModeRef.current = staticMode;

  const ensureClientEngine = useCallback(() => {
    if (!staticEngineRef.current) {
      staticEngineRef.current = new ClientChainEngine();
    }
    return staticEngineRef.current;
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('nemscan_vault_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const applyClientOverview = useCallback(() => {
    const engine = ensureClientEngine();
    const data = engine.getOverview();
    setStats(data.stats);
    setRecentBlocks(data.blocks);
    setRecentTxs(data.transactions);
    setChartPoints(data.chart);
    setUnconfirmedCount(data.unconfirmedCount);
    setAllBlocks(engine.getBlocks(40));
    setAllTxs(engine.getTransactions('all', ''));
    setAccounts(engine.getAccounts(''));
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
        setStaticMode(false);
      } catch {
        // Automatic seamless fallback for GitHub Pages / static hosts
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
      setAllBlocks(engine.getBlocks(40));
      setStats(engine.getStats());
      return;
    }
    try {
      const res = await fetch('/api/blocks?limit=40');
      if (!res.ok) return;
      const data = (await res.json()) as { blocks: NemBlock[]; stats: NetworkStats };
      setAllBlocks(data.blocks);
      setStats(data.stats);
    } catch {
      // Ignore transient error
    }
  }, [ensureClientEngine]);

  const loadTransactions = useCallback(async () => {
    if (staticModeRef.current) {
      const engine = ensureClientEngine();
      setAllTxs(engine.getTransactions(txFilterType, txFilterText));
      setStats(engine.getStats());
      return;
    }
    try {
      const params = new URLSearchParams({
        limit: '60',
        type: txFilterType,
        q: txFilterText.trim(),
      });
      const res = await fetch(`/api/transactions?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { transactions: NemTransaction[]; stats: NetworkStats };
      setAllTxs(data.transactions);
      setStats(data.stats);
    } catch {
      // Ignore transient error
    }
  }, [ensureClientEngine, txFilterType, txFilterText]);

  const loadAccounts = useCallback(async () => {
    if (staticModeRef.current) {
      setAccounts(ensureClientEngine().getAccounts(accountFilterText));
      return;
    }
    try {
      const params = new URLSearchParams({ q: accountFilterText.trim() });
      const res = await fetch(`/api/accounts?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { accounts: NemAccountSummary[] };
      setAccounts(data.accounts);
    } catch {
      // Ignore transient error
    }
  }, [ensureClientEngine, accountFilterText]);

  const loadNodes = useCallback(
    async (forceRefresh = false) => {
      setNodesLoading(true);
      setNodesError(null);
      try {
        // Always attempt the backend /api/nodes endpoint so a transient error never locks us in static mode
        const res = await fetch(`/api/nodes${forceRefresh ? '?refresh=1' : ''}`);
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Backend node scanner tidak tersedia');
        }
        const data = (await res.json()) as NodesResponse;
        setStaticMode(false);
        setNodesData(data);
      } catch {
        // Fallback: scan real CORS-enabled HTTPS NEM NIS1 nodes directly from the browser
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
      .then((r) => (r.ok && (r.headers.get('content-type') || '').includes('application/json') ? r.json() : null))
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

  // Real-time stream: SSE when backend exists, browser ticker when on static host (GitHub Pages)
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
        setLatestArrivedHeight(next.block.height);
        setRecentBlocks(engine.getBlocks(8));
        setRecentTxs(engine.getAllTransactions().slice(0, 10));
        setAllBlocks(engine.getBlocks(40));
        setAllTxs(engine.getTransactions(txFilterType, txFilterText));
        setAccounts(engine.getAccounts(accountFilterText));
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
        };
        setStats(payload.stats);
        setChartPoints(payload.chart);
        setUnconfirmedCount(payload.unconfirmedCount);
        setLatestArrivedHeight(payload.block.height);
        setRecentBlocks((prev) =>
          [payload.block, ...prev.filter((b) => b.height !== payload.block.height)].slice(0, 8),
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
            .slice(0, 10);
        });
        setAllBlocks((prev) =>
          prev.length > 0
            ? [payload.block, ...prev.filter((b) => b.height !== payload.block.height)].slice(0, 40)
            : prev,
        );
        setAllTxs((prev) =>
          prev.length > 0 && txFilterType === 'all' && !txFilterText.trim()
            ? [...payload.block.transactions, ...prev].slice(0, 60)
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

  const handleManualRefresh = () => {
    loadOverview(true);
    if (tab === 'blocks') loadBlocks();
    if (tab === 'transactions') loadTransactions();
    if (tab === 'accounts') loadAccounts();
    if (tab === 'nodes') loadNodes(true);
  };

  const sourceLabel =
    stats?.source === 'live-node'
      ? `Node Publik NEM — ${stats.nodeName || (nodesData?.activeNodeUrl === stats.nodeUrl ? nodesData.activeNodeName : stats.nodeUrl)}`
      : staticMode
        ? stats?.nodeName || 'Aliran Lokal Real-Time NemScan Vault (Mode Browser / Statis GitHub)'
        : stats?.nodeName || 'Aliran Lokal Real-Time NemScan Vault';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {/* Top Bar — Strict 3-zone contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0A101D]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Rotating Mini Emblem + Single Wordmark */}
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

          {/* Zone 2: 4 clean single-line text nav links */}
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

          {/* Zone 3: 1 primary action */}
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
        {/* Distinct Vault Hero Banner with Large Rotating NEM Logo */}
        <section className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 px-6 py-8 sm:px-10 sm:py-10">
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left: Vault Title + Search */}
            <div className="lg:col-span-8 space-y-5">
              <div>
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight font-display text-slate-900 dark:text-white [text-wrap:balance]">
                  NemScan <span className="text-amber-600 dark:text-amber-400">Vault</span>
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2.5 max-w-2xl leading-relaxed">
                  Brankas pemantauan blok, arus transfer XEM, dan verifikasi alamat jaringan NEM secara real-time dengan presisi tinggi.
                </p>
              </div>

              <div className="max-w-2xl space-y-2.5">
                <form onSubmit={handleSearch} className="flex items-stretch gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Masukkan hash transaksi, tinggi blok, atau alamat N…"
                      className="w-full h-12 pl-10 pr-3 rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-700/90 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
                    />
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

                {recentBlocks[0] && recentTxs[0] && !searchError && (
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>Coba cepat:</span>
                    <button
                      type="button"
                      onClick={(e) => handleSearch(e, String(recentBlocks[0].height))}
                      className="font-mono tabular-nums text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      Blok #{formatNumber(recentBlocks[0].height)}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={(e) => handleSearch(e, recentTxs[0].hash)}
                      className="font-mono text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      {shortHash(recentTxs[0].hash, 6, 4)}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={(e) => handleSearch(e, recentTxs[0].sender)}
                      className="font-mono text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      {shortAddress(recentTxs[0].sender, 6, 4)}
                    </button>
                  </div>
                )}
              </div>

              {/* Integrated Hero Telemetry Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 pt-4 border-t border-slate-200 dark:border-slate-800/90">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Tinggi Blok</p>
                  <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                    {stats ? formatNumber(stats.height) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Volume 10 Blok</p>
                  <p className="text-lg font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                    {stats ? `${formatXem(stats.recentVolumeXem, 0)} XEM` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Transaksi (10 Blok)</p>
                  <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                    {stats ? formatNumber(stats.recentTxCount) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Kesulitan</p>
                  <p className="text-lg font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 mt-0.5">
                    {stats ? formatDifficulty(stats.difficulty) : '—'}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Moving (Non-Rotating) XEM Logo with Tahan Kuantum Caption */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <NemVaultLogo size={196} />
              <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center">
                {stats ? `~${stats.avgBlockTimeSec} dtk / blok · ${unconfirmedCount} tertunda` : 'Menyiapkan sinkronisasi…'}
              </p>
            </div>
          </div>
        </section>

        {/* Main 12-col Asymmetric Layout: Vault Explorer (9 cols) + Traktir Kopi (3 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-9 min-w-0 space-y-6">
            {/* Workspace Control Strip */}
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
                      Diperbarui {formatAge(stats.lastUpdated, nowTick)}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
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
                onBack={() => setDetail(null)}
                onOpenTx={openTransaction}
                onOpenAccount={openAccount}
                onOpenBlock={openBlock}
              />
            )}
            {detail?.type === 'transaction' && (
              <TransactionDetailView
                tx={detail.data}
                onBack={() => setDetail(null)}
                onOpenBlock={openBlock}
                onOpenAccount={openAccount}
              />
            )}
            {detail?.type === 'account' && (
              <AccountDetailView
                account={detail.data}
                onBack={() => setDetail(null)}
                onOpenTx={openTransaction}
                onOpenBlock={openBlock}
                onOpenAccount={openAccount}
              />
            )}

            {/* Tab 1: Ringkasan — Distinct Vault Chamber Ribbon + Chart + Tx Ledger */}
            {!detail && tab === 'overview' && (
              <div className="space-y-6">
                {/* 4-Card Live Vault Block Ribbon */}
                <section aria-label="Blok terbaru tersegel">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                      Ruang Blok Terbaru
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('blocks')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-amber-400 dark:hover:text-amber-300 whitespace-nowrap"
                    >
                      <span>Semua blok</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {loading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      {recentBlocks.slice(0, 4).map((b, idx) => (
                        <button
                          key={b.height}
                          type="button"
                          onClick={() => openBlock(b.height)}
                          className={`text-left p-4 rounded-xl bg-white dark:bg-[#0D1322] border transition-colors hover:border-teal-500 dark:hover:border-amber-400/70 ${
                            idx === 0
                              ? 'border-teal-500/60 dark:border-amber-500/50'
                              : 'border-slate-200 dark:border-slate-800/90'
                          } ${b.height === latestArrivedHeight ? 'animate-row-arrive' : ''}`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-mono tabular-nums text-sm font-semibold text-teal-700 dark:text-amber-400">
                              #{formatNumber(b.height)}
                            </span>
                            <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {formatAge(b.timestamp, nowTick)}
                            </span>
                          </div>
                          <p className="mt-3 text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            {formatXem(b.totalVolumeXem, 0)}{' '}
                            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                              XEM
                            </span>
                          </p>
                          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                            {b.txCount} tx · {shortAddress(b.harvester, 6, 4)}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Full-Width Throughput Chart */}
                <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5">
                  <ThroughputChart points={chartPoints} onSelectBlock={openBlock} />
                </div>

                {/* Live Transaction Feed Table */}
                <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                      Arus Transaksi Real-Time
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('transactions')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-amber-400 dark:hover:text-amber-300 whitespace-nowrap"
                    >
                      <span>Jelajahi semua</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                          <th className="py-3 pl-5 pr-3 font-medium">Hash</th>
                          <th className="py-3 px-3 font-medium">Jenis</th>
                          <th className="py-3 px-3 font-medium">Blok</th>
                          <th className="py-3 px-3 font-medium">Dari → Ke</th>
                          <th className="py-3 px-3 font-medium">Waktu</th>
                          <th className="py-3 pl-3 pr-5 font-medium text-right">Jumlah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {recentTxs.slice(0, 10).map((tx) => (
                          <tr
                            key={tx.hash}
                            className={`hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors ${
                              tx.height === latestArrivedHeight ? 'animate-row-arrive' : ''
                            }`}
                          >
                            <td className="py-3 pl-5 pr-3 font-mono whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openTransaction(tx.hash)}
                                className="text-teal-700 dark:text-teal-400 hover:underline"
                              >
                                {shortHash(tx.hash, 10, 6)}
                              </button>
                            </td>
                            <td className={`py-3 px-3 font-medium whitespace-nowrap ${kindColorClass(tx.kind)}`}>
                              {kindLabel(tx.kind)}
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openBlock(tx.height)}
                                className="text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400"
                              >
                                #{formatNumber(tx.height)}
                              </button>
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
                            <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white whitespace-nowrap">
                              {formatXem(tx.amountXem)} XEM
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* Tab 2: Blok */}
            {!detail && tab === 'blocks' && (
              <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                    Daftar Blok Terbaru
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Menampilkan {allBlocks.length} blok terakhir yang terindeks.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                        <th className="py-3 pl-5 pr-3 font-medium">Blok</th>
                        <th className="py-3 px-3 font-medium">Waktu</th>
                        <th className="py-3 px-3 font-medium">Pemanen</th>
                        <th className="py-3 px-3 font-medium text-right">Tx</th>
                        <th className="py-3 px-3 font-medium text-right">Volume</th>
                        <th className="py-3 px-3 font-medium text-right">Biaya</th>
                        <th className="py-3 pl-3 pr-5 font-medium text-right">Kesulitan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {allBlocks.map((b) => (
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
                          <td className="py-3 px-3 font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openAccount(b.harvester)}
                              className="text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
                            >
                              {shortAddress(b.harvester, 8, 5)}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {b.txCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatXem(b.totalVolumeXem)} XEM
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatXem(b.totalFeeXem, 4)}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatDifficulty(b.difficulty)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Tab 3: Transaksi */}
            {!detail && tab === 'transactions' && (
              <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                        Penjelajah Transaksi
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {allTxs.length} transaksi sesuai filter saat ini.
                      </p>
                    </div>
                    <input
                      type="text"
                      value={txFilterText}
                      onChange={(e) => setTxFilterText(e.target.value)}
                      placeholder="Saring hash, alamat, atau pesan…"
                      className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
                    {TX_FILTERS.map((f) => {
                      const active = txFilterType === f.value;
                      return (
                        <button
                          key={f.value}
                          type="button"
                          onClick={() => setTxFilterType(f.value)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {f.label}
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
                        <th className="py-3 px-3 font-medium">Blok</th>
                        <th className="py-3 px-3 font-medium">Dari → Ke</th>
                        <th className="py-3 px-3 font-medium">Waktu</th>
                        <th className="py-3 pl-3 pr-5 font-medium text-right">Jumlah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {allTxs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                            Tidak ada transaksi yang cocok dengan filter tersebut.
                          </td>
                        </tr>
                      ) : (
                        allTxs.map((tx) => (
                          <tr
                            key={tx.hash}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                          >
                            <td className="py-3 pl-5 pr-3 font-mono whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openTransaction(tx.hash)}
                                className="text-teal-700 dark:text-teal-400 hover:underline"
                              >
                                {shortHash(tx.hash, 10, 6)}
                              </button>
                            </td>
                            <td className={`py-3 px-3 font-medium whitespace-nowrap ${kindColorClass(tx.kind)}`}>
                              {kindLabel(tx.kind)}
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openBlock(tx.height)}
                                className="text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400"
                              >
                                #{formatNumber(tx.height)}
                              </button>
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
                            <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {formatXem(tx.amountXem)} XEM
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Tab 4: Akun */}
            {!detail && tab === 'accounts' && (
              <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                      Akun Terpantau
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      Diurutkan berdasarkan saldo XEM tertinggi dari aktivitas jaringan.
                    </p>
                  </div>
                  <input
                    type="text"
                    value={accountFilterText}
                    onChange={(e) => setAccountFilterText(e.target.value)}
                    placeholder="Saring alamat atau label…"
                    className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                        <th className="py-3 pl-5 pr-3 font-medium">Alamat</th>
                        <th className="py-3 px-3 font-medium">Label</th>
                        <th className="py-3 px-3 font-medium text-right">Saldo XEM</th>
                        <th className="py-3 px-3 font-medium text-right">Kepentingan</th>
                        <th className="py-3 px-3 font-medium text-right">Tx</th>
                        <th className="py-3 pl-3 pr-5 font-medium text-right">Terakhir Aktif</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {accounts.map((acct) => (
                        <tr
                          key={acct.address}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                        >
                          <td className="py-3 pl-5 pr-3 font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openAccount(acct.address)}
                              className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
                            >
                              <span>{shortAddress(acct.address, 9, 6)}</span>
                              <ChevronRight className="w-3 h-3 opacity-60" />
                            </button>
                          </td>
                          <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {acct.label || '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatXem(acct.balanceXem)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatNumber(acct.importance, 4)}%
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {formatNumber(acct.txCount)}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {formatDateTime(acct.lastActive)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
          </div>

          {/* Right Small Sidebar Column: Traktir Kopi */}
          <div className="lg:col-span-3 min-w-0">
            <TraktirKopiCard config={coffeeConfig} />
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="mt-12 border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0A101D]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>© 2026 NemScan Vault v1.1.0 · Eksplorasi Blok &amp; Transaksi NEM (XEM)</p>
          <div className="flex items-center gap-5">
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
              onClick={() => switchTab('nodes')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Node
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
