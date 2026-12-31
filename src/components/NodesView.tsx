import { useMemo, useState } from 'react';
import { Check, Copy, RefreshCw, Server } from 'lucide-react';
import type { NemNodeInfo, NodesResponse } from '../types/explorer';
import { copyToClipboard, formatAge, formatNumber } from '../utils/format';

interface NodesViewProps {
  data: NodesResponse | null;
  loading: boolean;
  reconnectingUrl: string | null;
  error: string | null;
  nowTick: number;
  staticMode: boolean;
  onRefreshScan: () => void;
  onConnectNode: (url?: string) => void;
}

type NodeFilter = 'all' | 'active' | 'online' | 'offline';

const NODE_FILTERS: Array<{ value: NodeFilter; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Aktif' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
];

export function NodesView({
  data,
  loading,
  reconnectingUrl,
  error,
  nowTick,
  staticMode,
  onRefreshScan,
  onConnectNode,
}: NodesViewProps) {
  const [filter, setFilter] = useState<NodeFilter>('all');
  const [query, setQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const nodes = data?.nodes ?? [];

  const activeNode = useMemo<NemNodeInfo | null>(() => {
    return nodes.find((n) => n.isActive) ?? null;
  }, [nodes]);

  const counts = useMemo(() => {
    let online = 0;
    let offline = 0;
    for (const n of nodes) {
      if (n.status === 'online') online += 1;
      if (n.status === 'offline') offline += 1;
    }
    return { total: nodes.length, online, offline };
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes.filter((n) => {
      if (filter === 'active' && !n.isActive) return false;
      if (filter === 'online' && n.status !== 'online') return false;
      if (filter === 'offline' && n.status !== 'offline') return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.url.toLowerCase().includes(q) ||
        n.host.toLowerCase().includes(q) ||
        n.region.toLowerCase().includes(q) ||
        n.role.toLowerCase().includes(q) ||
        Boolean(n.nodeReportedName?.toLowerCase().includes(q))
      );
    });
  }, [nodes, filter, query]);

  const handleCopy = async (url: string) => {
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl((prev) => (prev === url ? null : prev)), 1800);
    }
  };

  const renderStatus = (node: NemNodeInfo) => {
    if (node.isActive) {
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
          Aktif
        </span>
      );
    }
    if (node.status === 'online') {
      return (
        <span className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400 font-medium whitespace-nowrap">
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-teal-500 dark:bg-teal-400" />
          Online
        </span>
      );
    }
    if (node.status === 'standby') {
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium whitespace-nowrap">
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
          Siaga
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium whitespace-nowrap">
        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
        Offline
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Active Node Summary Card — displays complete untruncated node name */}
      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-amber-400">
              <Server className="w-4 h-4 shrink-0" />
              <span>Node Aktif Saat Ini</span>
            </div>
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white font-display break-words leading-snug">
              {activeNode?.name ?? data?.activeNodeName ?? 'Menyiapkan informasi node…'}
            </h2>
            {activeNode && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <code className="font-mono break-all text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-700/80 px-2.5 py-1 rounded-lg">
                  {activeNode.url}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(activeNode.url)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap"
                >
                  {copiedUrl === activeNode.url ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin URL</span>
                    </>
                  )}
                </button>
              </div>
            )}
            {activeNode?.nodeReportedName && (
              <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                Identitas node: <span className="font-mono text-slate-700 dark:text-slate-200">{activeNode.nodeReportedName}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshScan}
              disabled={loading || Boolean(reconnectingUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Pindai Ulang</span>
            </button>
            {!staticMode && (
              <button
                type="button"
                onClick={() => onConnectNode(undefined)}
                disabled={Boolean(reconnectingUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 text-white text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <span>{reconnectingUrl === '__auto__' ? 'Menyambung…' : 'Sambung Otomatis'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/90 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Total Node Terdaftar</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {counts.total}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Online / Siap</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {counts.online}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Offline</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
              {counts.offline}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Terakhir Dipindai</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {data ? formatAge(data.lastUpdated, nowTick) : '—'}
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </section>

      {/* Full Node Directory */}
      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white font-display">
                Daftar Lengkap Node NEM (NIS1)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Menampilkan nama lengkap, alamat host, protokol, wilayah, dan status setiap node.
              </p>
            </div>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Saring nama lengkap node, host, atau wilayah…"
              className="w-full sm:w-72 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
            {NODE_FILTERS.map((item) => {
              const active = filter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setFilter(item.value)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {loading && nodes.length === 0 ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
            ))}
          </div>
        ) : filteredNodes.length === 0 ? (
          <div className="py-10 px-5 text-center text-xs text-slate-500 dark:text-slate-400">
            Tidak ada node yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredNodes.map((node) => {
              const isConnectingThis = reconnectingUrl === node.url;
              return (
                <article
                  key={node.id}
                  className={`px-5 py-4 transition-colors ${
                    node.isActive
                      ? 'bg-teal-50/40 dark:bg-amber-500/[0.04]'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/35'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    {/* Complete untruncated node identity */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                          {node.name}
                        </h4>
                        {renderStatus(node)}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <code className="font-mono break-all text-slate-700 dark:text-slate-300">
                          {node.url}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopy(node.url)}
                          aria-label={`Salin URL ${node.name}`}
                          className="p-1 rounded text-slate-500 hover:text-teal-700 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-teal-300 dark:hover:bg-slate-700 transition-colors shrink-0"
                        >
                          {copiedUrl === node.url ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>Host: <span className="font-mono break-all text-slate-700 dark:text-slate-300">{node.host}</span></span>
                        <span aria-hidden="true">·</span>
                        <span>Protokol: <span className="font-medium text-slate-700 dark:text-slate-300">{node.protocol}</span></span>
                        <span aria-hidden="true">·</span>
                        <span>Wilayah: {node.region}</span>
                        <span aria-hidden="true">·</span>
                        <span>Peran: {node.role}</span>
                      </div>

                      {node.nodeReportedName && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                          Nama dari server: <span className="font-mono text-slate-700 dark:text-slate-300">{node.nodeReportedName}</span>
                        </p>
                      )}
                      {node.error && node.status !== 'online' && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
                          Keterangan: {node.error}
                        </p>
                      )}
                    </div>

                    {/* Metrics & Action */}
                    <div className="flex flex-wrap lg:flex-nowrap items-center gap-5 shrink-0 text-xs">
                      <div className="min-w-[88px] lg:text-right">
                        <p className="text-slate-500 dark:text-slate-400">Tinggi Blok</p>
                        <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                          {node.height !== null ? `#${formatNumber(node.height)}` : '—'}
                        </p>
                      </div>
                      <div className="min-w-[68px] lg:text-right">
                        <p className="text-slate-500 dark:text-slate-400">Latensi</p>
                        <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                          {node.latencyMs !== null ? `${node.latencyMs} ms` : '—'}
                        </p>
                      </div>
                      <div className="min-w-[76px] lg:text-right">
                        <p className="text-slate-500 dark:text-slate-400">Versi</p>
                        <p className="font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
                          {node.version || '—'}
                        </p>
                      </div>
                      {!staticMode && (
                        <div className="min-w-[104px] lg:text-right">
                          {node.isActive ? (
                            <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 whitespace-nowrap">
                              Digunakan
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onConnectNode(node.url)}
                              disabled={Boolean(reconnectingUrl) || node.status === 'offline'}
                              className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50"
                            >
                              {isConnectingThis ? 'Menyambung…' : 'Gunakan'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
