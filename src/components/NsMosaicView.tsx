import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Layers, RefreshCw } from 'lucide-react';
import type {
  MosaicAssetSummary,
  MosaicTransferEntry,
  NamespaceEntry,
} from '../types/explorer';
import {
  formatDateTime,
  formatNumber,
  shortAddress,
  shortHash,
  type TimeZoneMode,
} from '../utils/format';

interface NsMosaicViewProps {
  timeZone: TimeZoneMode;
  onSelectAccount: (address: string) => void;
  onSelectTx: (hash: string) => void;
  onSelectBlock: (height: number) => void;
}

type SubTab = 'namespaces' | 'mosaics' | 'transfers';

export function NsMosaicView({
  timeZone,
  onSelectAccount,
  onSelectTx,
  onSelectBlock,
}: NsMosaicViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('namespaces');
  const [namespaces, setNamespaces] = useState<NamespaceEntry[]>([]);
  const [mosaics, setMosaics] = useState<MosaicAssetSummary[]>([]);
  const [transfers, setTransfers] = useState<MosaicTransferEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nsRes, moRes, trRes] = await Promise.all([
        fetch('/api/namespaces').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/mosaics').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/mosaic-transfers').then((r) => (r.ok ? r.json() : null)),
      ]);
      if (Array.isArray(nsRes?.namespaces)) setNamespaces(nsRes.namespaces);
      if (Array.isArray(moRes?.mosaics)) setMosaics(moRes.mosaics);
      if (Array.isArray(trRes?.transfers)) setTransfers(trRes.transfers);
    } catch {
      setError('Gagal memuat data Namespace & Mosaik dari explorer.nemtool.com.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const q = query.trim().toLowerCase();

  const filteredNamespaces = useMemo(
    () =>
      !q
        ? namespaces
        : namespaces.filter(
            (n) =>
              n.namespace.toLowerCase().includes(q) ||
              n.creator.toLowerCase().includes(q),
          ),
    [namespaces, q],
  );

  const filteredMosaics = useMemo(
    () =>
      !q
        ? mosaics
        : mosaics.filter(
            (m) =>
              m.name.toLowerCase().includes(q) ||
              m.namespace.toLowerCase().includes(q),
          ),
    [mosaics, q],
  );

  const filteredTransfers = useMemo(
    () =>
      !q
        ? transfers
        : transfers.filter(
            (t) =>
              t.namespace.toLowerCase().includes(q) ||
              t.mosaic.toLowerCase().includes(q) ||
              t.sender.toLowerCase().includes(q) ||
              t.recipient.toLowerCase().includes(q) ||
              t.hash.toLowerCase().includes(q),
          ),
    [transfers, q],
  );

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-amber-400">
              <Layers className="w-4 h-4 shrink-0" />
              <span>Namespace &amp; Mosaik</span>
            </div>
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white font-display">
              Registri Namespace, Mosaik &amp; Transfer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Data diambil langsung dari{' '}
              <a
                href="https://explorer.nemtool.com/"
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
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/90 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Namespace</p>
            <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatNumber(namespaces.length)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Mosaik</p>
            <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-teal-700 dark:text-amber-400">
              {formatNumber(mosaics.length)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Transfer Mosaik</p>
            <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-sky-700 dark:text-sky-400">
              {formatNumber(transfers.length)}
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/90">
          <div className="flex items-center gap-5 text-xs font-medium overflow-x-auto">
            {(
              [
                ['namespaces', 'Namespace'],
                ['mosaics', 'Mosaik'],
                ['transfers', 'Transfer Mosaik'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  subTab === key
                    ? 'border-teal-600 text-teal-700 dark:border-amber-400 dark:text-amber-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari namespace, mosaik, atau alamat…"
            className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:focus:ring-amber-500/30"
          />
        </div>

        {error && (
          <div className="p-5 text-xs text-rose-600 dark:text-rose-400">{error}</div>
        )}

        <div className="overflow-x-auto">
          {subTab === 'namespaces' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#090F1D]">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Namespace</th>
                  <th className="py-2.5 pr-3 font-medium">Pembuat</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Blok</th>
                  <th className="py-2.5 pr-5 font-medium text-right">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {loading && namespaces.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      Memuat namespace…
                    </td>
                  </tr>
                ) : filteredNamespaces.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      Tidak ada namespace ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredNamespaces.map((n, idx) => (
                    <tr key={`${n.namespace}-${n.height}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35">
                      <td className="py-2.5 pl-5 pr-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {n.namespace}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectAccount(n.creator)}
                          className="font-mono text-[11px] text-teal-700 dark:text-amber-400 hover:underline"
                        >
                          {shortAddress(n.creator, 8, 6)}
                        </button>
                      </td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectBlock(n.height)}
                          className="font-mono tabular-nums text-slate-700 dark:text-slate-300 hover:underline"
                        >
                          #{formatNumber(n.height)}
                        </button>
                      </td>
                      <td className="py-2.5 pr-5 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(n.timestamp, timeZone)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {subTab === 'mosaics' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#090F1D]">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Mosaik</th>
                  <th className="py-2.5 pr-3 font-medium">Namespace</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Suplai Awal</th>
                  <th className="py-2.5 pr-5 font-medium text-right">Blok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {loading && mosaics.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      Memuat mosaik…
                    </td>
                  </tr>
                ) : filteredMosaics.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      Tidak ada mosaik ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredMosaics.map((m, idx) => (
                    <tr key={`${m.name}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35">
                      <td className="py-2.5 pl-5 pr-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {m.name}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {m.namespace}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatNumber(m.totalQuantity)}
                      </td>
                      <td className="py-2.5 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectBlock(m.lastHeight)}
                          className="font-mono tabular-nums text-teal-700 dark:text-amber-400 hover:underline"
                        >
                          #{formatNumber(m.lastHeight)}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {subTab === 'transfers' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#090F1D]">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Hash</th>
                  <th className="py-2.5 pr-3 font-medium">Mosaik</th>
                  <th className="py-2.5 pr-3 font-medium">Dari → Ke</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Jumlah</th>
                  <th className="py-2.5 pr-5 font-medium text-right">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {loading && transfers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      Memuat transfer mosaik…
                    </td>
                  </tr>
                ) : filteredTransfers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      Tidak ada transfer mosaik ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredTransfers.map((t, idx) => {
                    const qty = t.div > 0 ? t.quantity / 10 ** t.div : t.quantity;
                    return (
                      <tr key={`${t.hash}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35">
                        <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectTx(t.hash)}
                            className="font-mono text-teal-700 dark:text-amber-400 hover:underline"
                          >
                            {shortHash(t.hash, 8, 6)}
                          </button>
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {t.namespace}:{t.mosaic}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px]">
                          <button
                            type="button"
                            onClick={() => onSelectAccount(t.sender)}
                            className="text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            {shortAddress(t.sender, 6, 4)}
                          </button>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <button
                            type="button"
                            onClick={() => onSelectAccount(t.recipient)}
                            className="text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            {shortAddress(t.recipient, 6, 4)}
                          </button>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                          {formatNumber(qty, Math.min(4, t.div))}
                        </td>
                        <td className="py-2.5 pr-5 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatDateTime(t.timestamp, timeZone)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
