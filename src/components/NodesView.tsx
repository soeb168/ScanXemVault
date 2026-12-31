import { useMemo, useState } from 'react';
import { Check, Copy, RefreshCw, Server, Zap } from 'lucide-react';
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

function compareBySpeed(a: NemNodeInfo, b: NemNodeInfo): number {
  const aLocal = a.protocol === 'LOCAL' ? 1 : 0;
  const bLocal = b.protocol === 'LOCAL' ? 1 : 0;
  if (aLocal !== bLocal) return aLocal - bLocal;
  const aLat = a.latencyMs ?? Number.MAX_SAFE_INTEGER;
  const bLat = b.latencyMs ?? Number.MAX_SAFE_INTEGER;
  if (aLat !== bLat) return aLat - bLat;
  if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
  return (b.height ?? 0) - (a.height ?? 0);
}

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
  const [query, setQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const allNodes = data?.nodes ?? [];

  // Only active/online nodes, strictly sorted with real network nodes fastest-first
  const activeOnlineNodes = useMemo(() => {
    return allNodes
      .filter((n) => n.status === 'online' || n.isActive)
      .sort(compareBySpeed);
  }, [allNodes]);

  const hiddenCount = Math.max(0, allNodes.length - activeOnlineNodes.length);

  const activeNode = useMemo<NemNodeInfo | null>(() => {
    return activeOnlineNodes.find((n) => n.isActive) ?? allNodes.find((n) => n.isActive) ?? null;
  }, [activeOnlineNodes, allNodes]);

  const fastestNode = useMemo<NemNodeInfo | null>(() => {
    return (
      activeOnlineNodes.find((n) => n.protocol !== 'LOCAL' && n.latencyMs !== null) ?? null
    );
  }, [activeOnlineNodes]);

  const filteredNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeOnlineNodes;
    return activeOnlineNodes.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.url.toLowerCase().includes(q) ||
        n.host.toLowerCase().includes(q) ||
        n.region.toLowerCase().includes(q) ||
        n.role.toLowerCase().includes(q) ||
        Boolean(n.sourceLabel?.toLowerCase().includes(q)) ||
        Boolean(n.nodeReportedName?.toLowerCase().includes(q)),
    );
  }, [activeOnlineNodes, query]);

  const handleCopy = async (url: string) => {
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl((prev) => (prev === url ? null : prev)), 1800);
    }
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
                Identitas node:{' '}
                <span className="font-mono text-slate-700 dark:text-slate-200">
                  {activeNode.nodeReportedName}
                </span>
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
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {reconnectingUrl === '__auto__' ? 'Menyambung…' : 'Sambung ke Tercepat'}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/90 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Node Aktif &amp; Online</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {activeOnlineNodes.length}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Latensi Tercepat</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-teal-700 dark:text-amber-400">
              {fastestNode?.latencyMs != null ? `${fastestNode.latencyMs} ms` : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Tidak Aktif Disembunyikan</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300">
              {hiddenCount}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Terakhir Dipindai</p>
            <p className="mt-0.5 text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {data ? formatAge(data.lastUpdated, nowTick) : '—'}
            </p>
          </div>
        </div>

        {data?.sources && data.sources.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800/90 space-y-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Sumber Data Node XEM
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {data.sources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200/90 dark:border-slate-800/90 px-3 py-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-100 break-words">
                      {src.label}
                    </span>
                    <span
                      className={`shrink-0 w-1.5 h-1.5 rounded-full ${
                        src.status === 'ok'
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {src.status === 'ok' ? `${src.count} entri ditemukan` : 'Tidak terjangkau'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </section>

      {/* Active & Fastest Node Directory */}
      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white font-display">
              Node Aktif &amp; Tercepat
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hanya menampilkan node yang sedang aktif/online, diurutkan otomatis dari latensi terendah.
              {hiddenCount > 0 ? ` ${hiddenCount} node tidak aktif disembunyikan.` : ''}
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

        {loading && allNodes.length === 0 ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-16 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
            ))}
          </div>
        ) : filteredNodes.length === 0 ? (
          <div className="py-10 px-5 text-center text-xs text-slate-500 dark:text-slate-400">
            {activeOnlineNodes.length === 0
              ? 'Belum ada node aktif yang terdeteksi saat ini. Coba klik Pindai Ulang.'
              : 'Tidak ada node aktif yang cocok dengan pencarian tersebut.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredNodes.map((node, idx) => {
              const isFastest =
                fastestNode?.id === node.id &&
                node.protocol !== 'LOCAL' &&
                node.latencyMs !== null;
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
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                          #{idx + 1}
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                          {node.name}
                        </h4>
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
                          />
                          {node.isActive ? 'Aktif' : 'Online'}
                        </span>
                        {isFastest && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-amber-400 whitespace-nowrap">
                            <Zap className="w-3 h-3" />
                            Tercepat
                          </span>
                        )}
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
                        <span>
                          Host:{' '}
                          <span className="font-mono break-all text-slate-700 dark:text-slate-300">
                            {node.host}
                          </span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Protokol:{' '}
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {node.protocol}
                          </span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Wilayah: {node.region}</span>
                        <span aria-hidden="true">·</span>
                        <span>Peran: {node.role}</span>
                        {node.sourceLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Sumber:{' '}
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {node.sourceLabel}
                              </span>
                            </span>
                          </>
                        )}
                        {node.uptime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">Uptime: {node.uptime}</span>
                          </>
                        )}
                      </div>

                      {node.nodeReportedName && node.nodeReportedName !== node.name && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                          Nama dari server:{' '}
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {node.nodeReportedName}
                          </span>
                        </p>
                      )}
                    </div>

                    {/* Metrics & Action */}
                    <div className="flex flex-wrap lg:flex-nowrap items-center gap-5 shrink-0 text-xs">
                      <div className="min-w-[68px] lg:text-right">
                        <p className="text-slate-500 dark:text-slate-400">Latensi</p>
                        <p
                          className={`font-mono tabular-nums font-semibold mt-0.5 ${
                            isFastest
                              ? 'text-teal-700 dark:text-amber-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {node.latencyMs !== null ? `${node.latencyMs} ms` : '—'}
                        </p>
                      </div>
                      <div className="min-w-[88px] lg:text-right">
                        <p className="text-slate-500 dark:text-slate-400">Tinggi Blok</p>
                        <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                          {node.height !== null ? `#${formatNumber(node.height)}` : '—'}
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
                              disabled={Boolean(reconnectingUrl)}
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
