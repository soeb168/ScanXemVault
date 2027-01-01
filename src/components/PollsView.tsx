import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, ExternalLink, RefreshCw, Vote, X } from 'lucide-react';
import type { PollDetail, PollSummary } from '../types/explorer';
import { formatDateTime, shortAddress, type TimeZoneMode } from '../utils/format';

interface PollsViewProps {
  timeZone: TimeZoneMode;
  onSelectAccount: (address: string) => void;
}

export function PollsView({ timeZone, onSelectAccount }: PollsViewProps) {
  const [polls, setPolls] = useState<PollSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PollDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadPolls = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/polls');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { polls?: PollSummary[] };
      setPolls(Array.isArray(json.polls) ? json.polls : []);
    } catch {
      setError('Gagal memuat daftar polling dari explorer.nemtool.com.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolls();
  }, [loadPolls]);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/polls/${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as PollDetail;
      setDetail(json);
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return polls;
    return polls.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q),
    );
  }, [polls, query]);

  const now = Date.now();

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-amber-400">
            <Vote className="w-4 h-4 shrink-0" />
            <span>Polling Komunitas NEM</span>
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white font-display">
            Daftar Polling On-Chain
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Data diambil langsung dari{' '}
            <a
              href="https://explorer.nemtool.com/#/polllist"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-teal-700 dark:text-amber-400 hover:underline"
            >
              explorer.nemtool.com
              <ExternalLink className="w-3 h-3" />
            </a>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPolls()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Perbarui</span>
        </button>
      </section>

      {selectedId && (
        <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white font-display break-words">
                {detail?.title ?? (detailLoading ? 'Memuat detail polling…' : 'Polling')}
              </h3>
              {detail?.doe && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Berakhir: {formatDateTime(detail.doe, timeZone)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setDetail(null);
              }}
              aria-label="Tutup detail polling"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!detailLoading && detail && (
            <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 text-xs">
              {detail.description && (
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {detail.description}
                </p>
              )}
              {detail.strings.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    Pilihan Jawaban ({detail.multiple ? 'Multi-pilihan' : 'Pilihan tunggal'})
                  </p>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg">
                    {detail.strings.map((opt, idx) => (
                      <li key={`${idx}-${opt}`} className="px-3 py-2 text-slate-800 dark:text-slate-200">
                        {opt}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-[11px] text-slate-500 dark:text-slate-400">
                {detail.creator && (
                  <span>
                    Pembuat:{' '}
                    <button
                      type="button"
                      onClick={() => onSelectAccount(detail.creator)}
                      className="font-mono text-teal-700 dark:text-amber-400 hover:underline"
                    >
                      {shortAddress(detail.creator, 8, 6)}
                    </button>
                  </span>
                )}
                {detail.address && (
                  <span>
                    Alamat Poll:{' '}
                    <button
                      type="button"
                      onClick={() => onSelectAccount(detail.address)}
                      className="font-mono text-teal-700 dark:text-amber-400 hover:underline"
                    >
                      {shortAddress(detail.address, 8, 6)}
                    </button>
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/90">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {filtered.length} polling ditemukan
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul atau alamat poll…"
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
                <th className="py-2.5 pl-5 pr-3 font-medium">Judul Polling</th>
                <th className="py-2.5 pr-3 font-medium">Status</th>
                <th className="py-2.5 pr-3 font-medium text-right">Batas Akhir</th>
                <th className="py-2.5 pr-5 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loading && polls.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Memuat polling dari explorer.nemtool.com…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Tidak ada polling yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((poll) => {
                  const isActive = poll.doe > now;
                  return (
                    <tr
                      key={poll.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-2.5 pl-5 pr-3 font-medium text-slate-900 dark:text-slate-100 max-w-md truncate">
                        {poll.title}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            isActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {isActive ? 'Aktif' : 'Selesai'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {poll.doe ? formatDateTime(poll.doe, timeZone) : '—'}
                      </td>
                      <td className="py-2.5 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void openDetail(poll.id)}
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
