import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  SupernodeDetail,
  SupernodeStatus,
  SupernodesResponse,
} from '../types/explorer';
import {
  copyToClipboard,
  formatAge,
  formatDateTime,
  formatNumber,
  formatXem,
  shortHash,
  type TimeZoneMode,
} from '../utils/format';

interface SupernodesViewProps {
  timeZone: TimeZoneMode;
  onSelectTx: (hash: string) => void;
}

type StatusFilter = SupernodeStatus | 'all';

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Tidak Aktif' },
  { value: 'stale', label: 'Usang' },
  { value: 'all', label: 'Semua' },
];

function statusLabel(status: SupernodeStatus): string {
  if (status === 'active') return 'Aktif';
  if (status === 'inactive') return 'Tidak Aktif';
  return 'Usang';
}

function statusTextClass(status: SupernodeStatus): string {
  if (status === 'active') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'inactive') return 'text-amber-700 dark:text-amber-400';
  return 'text-slate-500 dark:text-slate-400';
}

function statusDotClass(status: SupernodeStatus): string {
  if (status === 'active') return 'bg-emerald-500';
  if (status === 'inactive') return 'bg-amber-500';
  return 'bg-slate-400';
}

export function SupernodesView({ timeZone, onSelectTx }: SupernodesViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('active');
  const [data, setData] = useState<SupernodesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<SupernodeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadList = useCallback(async (status: StatusFilter, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const url = `/api/supernodes?status=${status}${force ? '&refresh=1' : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as SupernodesResponse;
      setData(json);
    } catch {
      setError('Gagal memuat daftar supernode dari nem.io/supernode.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList(filter, false);
  }, [filter, loadList]);

  const openDetail = async (id: number) => {
    setSelectedId(id);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await fetch(`/api/supernodes/${id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as SupernodeDetail;
      setDetail(json);
    } catch {
      setDetailError('Gagal memuat detail evaluasi dan payout supernode.');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCopy = async (value: string) => {
    if (await copyToClipboard(value)) {
      setCopiedKey(value);
      setTimeout(() => setCopiedKey((prev) => (prev === value ? null : prev)), 1600);
    }
  };

  const filteredNodes = useMemo(() => {
    const list = data?.nodes ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.endpoint.toLowerCase().includes(q) ||
        String(n.id).includes(q),
    );
  }, [data, query]);

  const counts = data?.counts ?? { active: 0, inactive: 0, stale: 0 };

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-amber-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Program Supernode NEM</span>
            </div>
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white font-display">
              Daftar Supernode Resmi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Data peserta, status evaluasi ronde, dan riwayat payout diambil langsung dari{' '}
              <a
                href="https://nem.io/supernode"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-teal-700 dark:text-amber-400 hover:underline"
              >
                nem.io/supernode
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadList(filter, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/90 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Aktif</p>
            <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatNumber(counts.active)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Tidak Aktif</p>
            <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {formatNumber(counts.inactive)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Usang (sampel)</p>
            <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formatNumber(counts.stale)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Diperbarui</p>
            <p className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-200">
              {data?.lastUpdated ? formatAge(data.lastUpdated) : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* Expandable Detail Panel */}
      {selectedId !== null && (
        <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  ID #{selectedId}
                </span>
                {detail && (
                  <span className={`inline-flex items-center gap-1.5 font-medium ${statusTextClass(detail.status)}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass(detail.status)}`} />
                    {statusLabel(detail.status)}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white font-display break-words">
                {detail?.name ?? (detailLoading ? 'Memuat detail supernode…' : `Supernode #${selectedId}`)}
              </h3>
              {detail?.endpoint && (
                <code className="inline-block text-xs font-mono text-slate-600 dark:text-slate-400 break-all">
                  {detail.endpoint}
                </code>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setDetail(null);
                setDetailError(null);
              }}
              aria-label="Tutup detail supernode"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {detailError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{detailError}</p>
          )}

          {detailLoading && (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Mengambil hasil ronde dan riwayat payout dari nem.io/supernode…
            </div>
          )}

          {!detailLoading && detail && (
            <div className="space-y-5">
              {/* Rewards KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/80 text-xs">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Total Reward</p>
                  <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-teal-700 dark:text-amber-400">
                    {formatXem(detail.totalRewardsEarnedXem, 2)} XEM
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Jumlah Payout</p>
                  <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatNumber(detail.rewardCount)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Ronde Payout Terakhir</p>
                  <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {detail.lastPayoutRound ? `#${formatNumber(detail.lastPayoutRound)}` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Ronde Evaluasi Terakhir</p>
                  <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {detail.lastResultsRound ? `#${formatNumber(detail.lastResultsRound)}` : '—'}
                  </p>
                </div>
              </div>

              {/* Round Evaluation Tests */}
              {detail.roundTests && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2.5">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Hasil Evaluasi Ronde #{detail.lastResultsRound}
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <TestMetric
                      label="Saldo"
                      value={
                        typeof detail.roundTests.balanceActual === 'number'
                          ? `${formatNumber(detail.roundTests.balanceActual)} XEM`
                          : '—'
                      }
                      ok={
                        typeof detail.roundTests.balanceActual === 'number' &&
                        typeof detail.roundTests.balanceExpected === 'number'
                          ? detail.roundTests.balanceActual >= detail.roundTests.balanceExpected
                          : undefined
                      }
                    />
                    <TestMetric
                      label="Versi NIS"
                      value={detail.roundTests.versionActual || '—'}
                      ok={
                        detail.roundTests.versionActual && detail.roundTests.versionExpected
                          ? detail.roundTests.versionActual === detail.roundTests.versionExpected
                          : undefined
                      }
                    />
                    <TestMetric
                      label="Tinggi Blok"
                      value={
                        detail.roundTests.chainHeightActual
                          ? `#${formatNumber(detail.roundTests.chainHeightActual)}`
                          : '—'
                      }
                      ok={
                        detail.roundTests.chainHeightActual && detail.roundTests.chainHeightExpected
                          ? Math.abs(
                              detail.roundTests.chainHeightActual -
                                detail.roundTests.chainHeightExpected,
                            ) <= 2
                          : undefined
                      }
                    />
                    <TestMetric
                      label="Chain Part"
                      value={detail.roundTests.chainPartPass ? 'Lulus' : 'Tidak Lulus'}
                      ok={detail.roundTests.chainPartPass}
                    />
                    <TestMetric
                      label="Ping Rata-rata"
                      value={
                        typeof detail.roundTests.pingAvgMs === 'number'
                          ? `${detail.roundTests.pingAvgMs} ms`
                          : '—'
                      }
                    />
                    <TestMetric
                      label="Bandwidth"
                      value={
                        typeof detail.roundTests.bandwidthSpeed === 'number'
                          ? `${formatNumber(detail.roundTests.bandwidthSpeed)} B/s`
                          : '—'
                      }
                    />
                    <TestMetric
                      label="Responsivitas"
                      value={
                        typeof detail.roundTests.responsivenessMs === 'number'
                          ? `${detail.roundTests.responsivenessMs} ms`
                          : '—'
                      }
                    />
                    <TestMetric
                      label="Komputasi"
                      value={
                        typeof detail.roundTests.computingPowerMs === 'number'
                          ? `${detail.roundTests.computingPowerMs} ms`
                          : '—'
                      }
                    />
                  </div>
                </div>
              )}

              {/* Public Keys */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800/80 text-xs">
                <div className="space-y-1 min-w-0">
                  <span className="text-slate-500 dark:text-slate-400">Main Public Key</span>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 min-w-0 truncate font-mono text-[11px] bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300">
                      {detail.mainPublicKey || '—'}
                    </code>
                    {detail.mainPublicKey && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(detail.mainPublicKey)}
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        aria-label="Salin main public key"
                      >
                        {copiedKey === detail.mainPublicKey ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-1 min-w-0">
                  <span className="text-slate-500 dark:text-slate-400">Remote Public Key</span>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 min-w-0 truncate font-mono text-[11px] bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300">
                      {detail.remotePublicKey || '—'}
                    </code>
                    {detail.remotePublicKey && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(detail.remotePublicKey)}
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        aria-label="Salin remote public key"
                      >
                        {copiedKey === detail.remotePublicKey ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Recent Payouts */}
              {detail.payouts.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Riwayat Payout Terbaru
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-3 font-medium">Ronde</th>
                          <th className="py-2 pr-3 font-medium">Jumlah</th>
                          <th className="py-2 pr-3 font-medium">Hash Transaksi</th>
                          <th className="py-2 font-medium text-right">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {detail.payouts.map((p, idx) => (
                          <tr key={`${p.transactionHash}-${idx}`}>
                            <td className="py-2 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              #{p.fromRoundId}–#{p.toRoundId}
                            </td>
                            <td className="py-2 pr-3 font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {formatXem(p.amountXem, 2)} XEM
                            </td>
                            <td className="py-2 pr-3 whitespace-nowrap">
                              {p.transactionHash ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectTx(p.transactionHash)}
                                  className="font-mono text-teal-700 dark:text-amber-400 hover:underline"
                                >
                                  {shortHash(p.transactionHash, 10, 8)}
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {p.timestamp
                                ? formatDateTime(Date.parse(p.timestamp), timeZone)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* List & Controls */}
      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/90">
          <div className="flex items-center gap-4 text-xs font-medium overflow-x-auto">
            {STATUS_TABS.map((t) => {
              const active = filter === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setFilter(t.value)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-teal-600 text-teal-700 dark:border-amber-400 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, endpoint, atau ID…"
            className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:focus:ring-amber-500/30"
          />
        </div>

        {error && (
          <div className="p-5 text-xs text-rose-600 dark:text-rose-400">{error}</div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#090F1D]">
                <th className="py-2.5 pl-5 pr-3 font-medium">ID</th>
                <th className="py-2.5 pr-3 font-medium">Nama Supernode</th>
                <th className="py-2.5 pr-3 font-medium">Endpoint</th>
                <th className="py-2.5 pr-3 font-medium">Status</th>
                <th className="py-2.5 pr-5 font-medium text-right">Evaluasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loading && !data ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Memuat supernode dari nem.io/supernode…
                  </td>
                </tr>
              ) : filteredNodes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Tidak ada supernode yang cocok dengan pencarian.
                  </td>
                </tr>
              ) : (
                filteredNodes.map((node) => {
                  const isSelected = selectedId === node.id;
                  return (
                    <tr
                      key={node.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-teal-50/60 dark:bg-amber-500/5'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
                      }`}
                    >
                      <td className="py-2.5 pl-5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        #{node.id}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {node.name}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <code className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {node.endpoint || '—'}
                          </code>
                          {node.endpoint && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(node.endpoint)}
                              className="text-slate-400 hover:text-teal-700 dark:hover:text-amber-400 transition-colors"
                              aria-label={`Salin endpoint ${node.name}`}
                            >
                              {copiedKey === node.endpoint ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${statusTextClass(node.status)}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass(node.status)}`} />
                          {statusLabel(node.status)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void openDetail(node.id)}
                          className="inline-flex items-center gap-0.5 text-teal-700 dark:text-amber-400 hover:underline font-medium"
                        >
                          <span>Detail</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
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
  );
}

function TestMetric({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok?: boolean;
}) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800/80 bg-slate-50/60 dark:bg-[#070B14]/60 px-3 py-2">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
        {ok === true && (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        )}
        {ok === false && (
          <AlertCircle className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
        )}
      </div>
      <p className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200 truncate">
        {value}
      </p>
    </div>
  );
}
