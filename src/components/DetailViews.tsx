import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  QrCode,
} from 'lucide-react';
import type {
  NemAccountDetail,
  NemBlock,
  NemTransaction,
} from '../types/explorer';
import { DeterministicQr } from './TraktirKopiCard';
import {
  copyToClipboard,
  downloadCsv,
  formatAge,
  formatBytes,
  formatDateTime,
  formatDifficulty,
  formatNumber,
  formatSupplyShare,
  formatUsdValue,
  formatXem,
  kindColorClass,
  kindLabel,
  shortAddress,
  shortHash,
  typeCodeDescription,
  type TimeZoneMode,
} from '../utils/format';

function CopyInline({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  const handle = async () => {
    if (await copyToClipboard(value)) {
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    }
  };
  return (
    <button
      type="button"
      onClick={handle}
      title={label ?? 'Salin'}
      aria-label={label ?? 'Salin ke papan klip'}
      className="inline-flex items-center justify-center p-1 rounded text-slate-400 hover:text-teal-700 dark:hover:text-amber-400 transition-colors shrink-0"
    >
      {done ? (
        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
    </button>
  );
}

interface BackHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}

function BackHeader({ title, subtitle, onBack, rightSlot }: BackHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-amber-400 dark:hover:text-amber-300 mb-3 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Daftar</span>
        </button>
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white font-display">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums break-all">
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );
}

export function BlockDetailView({
  block,
  latestHeight,
  timeZone = 'local',
  priceUsd,
  onBack,
  onOpenTx,
  onOpenAccount,
  onOpenBlock,
}: {
  block: NemBlock;
  latestHeight?: number;
  timeZone?: TimeZoneMode;
  priceUsd?: number;
  onBack: () => void;
  onOpenTx: (hash: string) => void;
  onOpenAccount: (address: string) => void;
  onOpenBlock: (height: number) => void;
}) {
  const [showFullSig, setShowFullSig] = useState(false);
  const canNext = latestHeight ? block.height < latestHeight : false;
  const confirmations = latestHeight ? Math.max(1, latestHeight - block.height + 1) : 1;
  const volumeUsd = formatUsdValue(block.totalVolumeXem, priceUsd);

  const handleExportTxs = () => {
    downloadCsv(
      `nem-blok-${block.height}-transaksi.csv`,
      ['Hash', 'Jenis', 'Blok', 'Pengirim', 'Penerima', 'Jumlah XEM', 'Biaya XEM', 'Waktu'],
      block.transactions.map((tx) => [
        tx.hash,
        kindLabel(tx.kind),
        tx.height,
        tx.sender,
        tx.recipient,
        tx.amountXem,
        tx.feeXem,
        new Date(tx.timestamp).toISOString(),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 sm:p-6">
        <BackHeader
          title={`Blok #${formatNumber(block.height)}`}
          subtitle={`${formatDateTime(block.timestamp, timeZone)} · ${formatAge(block.timestamp)} · ${formatNumber(confirmations)} konfirmasi`}
          onBack={onBack}
          rightSlot={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenBlock(block.height - 1)}
                disabled={block.height <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenBlock(block.height + 1)}
                disabled={!canNext}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 whitespace-nowrap"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        />

        {/* Quick 4-metric overview */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-5 mb-2 border-b border-slate-200 dark:border-slate-800/90">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Transaksi</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
              {formatNumber(block.txCount)} tx
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Volume</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
              {formatXem(block.totalVolumeXem)} XEM
            </p>
            {volumeUsd && (
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                ≈ {volumeUsd}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Imbalan / Biaya</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 mt-0.5">
              {formatXem(block.blockRewardXem, 4)} XEM
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Ukuran Blok</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
              {formatBytes(block.sizeBytes)}
            </p>
          </div>
        </div>

        <dl className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Status Finalitas</dt>
            <dd className="text-emerald-700 dark:text-emerald-400 font-medium">
              Tersegel · {formatNumber(confirmations)} konfirmasi jaringan
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Hash Blok</dt>
            <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 break-all flex items-center gap-1.5">
              <span>{block.hash}</span>
              <CopyInline value={block.hash} label="Salin hash blok" />
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Hash Blok Sebelumnya</dt>
            <dd className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenBlock(block.height - 1)}
                className="text-left text-teal-700 dark:text-teal-400 underline-offset-2 hover:underline"
              >
                {block.previousBlockHash}
              </button>
              <CopyInline value={block.previousBlockHash} label="Salin hash sebelumnya" />
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Pemanen (Harvester)</dt>
            <dd className="font-mono text-xs flex items-center gap-1.5 break-all">
              <button
                type="button"
                onClick={() => onOpenAccount(block.harvester)}
                className="text-teal-700 dark:text-amber-400 hover:underline text-left"
              >
                {block.harvester}
              </button>
              <CopyInline value={block.harvester} label="Salin alamat harvester" />
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Public Key Pemanen</dt>
            <dd className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all flex items-center gap-1.5">
              <span>{block.harvesterPublicKey || '—'}</span>
              {block.harvesterPublicKey && (
                <CopyInline value={block.harvesterPublicKey} label="Salin public key pemanen" />
              )}
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Kesulitan Jaringan</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatDifficulty(block.difficulty)}{' '}
              <span className="text-xs text-slate-500 dark:text-slate-400">
                ({formatNumber(block.difficulty)})
              </span>
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Versi Protokol</dt>
            <dd className="font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
              {block.version} · NIS1 Mainnet
            </dd>
          </div>
          {block.signature && (
            <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
              <dt className="text-slate-500 dark:text-slate-400">Tanda Tangan Blok</dt>
              <dd className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all space-y-1">
                <div className="flex items-start gap-1.5">
                  <span className="flex-1">
                    {showFullSig ? block.signature : shortHash(block.signature, 28, 20)}
                  </span>
                  <CopyInline value={block.signature} label="Salin tanda tangan blok" />
                </div>
                {block.signature.length > 52 && (
                  <button
                    type="button"
                    onClick={() => setShowFullSig((v) => !v)}
                    className="text-[11px] font-sans font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    {showFullSig ? 'Ringkas tanda tangan' : 'Tampilkan tanda tangan lengkap'}
                  </button>
                )}
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white font-display">
            Transaksi dalam Blok ({block.transactions.length})
          </h3>
          {block.transactions.length > 0 && (
            <button
              type="button"
              onClick={handleExportTxs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
          )}
        </div>
        {block.transactions.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 p-6 text-center">
            Tidak ada transaksi tercatat pada blok ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 font-medium">Hash Transaksi</th>
                  <th className="py-3 px-3 font-medium">Jenis</th>
                  <th className="py-3 px-3 font-medium">Pengirim</th>
                  <th className="py-3 px-3 font-medium">Penerima</th>
                  <th className="py-3 px-3 font-medium text-right">Biaya</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {block.transactions.map((tx) => (
                  <tr
                    key={tx.hash}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3 pl-5 pr-3 font-mono whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenTx(tx.hash)}
                        className="text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        {shortHash(tx.hash, 10, 6)}
                      </button>
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap font-medium ${kindColorClass(tx.kind)}`}>
                      {kindLabel(tx.kind)}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenAccount(tx.sender)}
                        className="hover:text-teal-700 dark:hover:text-teal-400"
                      >
                        {shortAddress(tx.sender, 7, 5)}
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenAccount(tx.recipient)}
                        className="hover:text-teal-700 dark:hover:text-teal-400"
                      >
                        {shortAddress(tx.recipient, 7, 5)}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatXem(tx.feeXem, 4)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatXem(tx.amountXem)} XEM
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function TransactionDetailView({
  tx,
  timeZone = 'local',
  priceUsd,
  onBack,
  onOpenBlock,
  onOpenAccount,
}: {
  tx: NemTransaction;
  timeZone?: TimeZoneMode;
  priceUsd?: number;
  onBack: () => void;
  onOpenBlock: (height: number) => void;
  onOpenAccount: (address: string) => void;
}) {
  const [showRaw, setShowRaw] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const handleCopyJson = async () => {
    const ok = await copyToClipboard(JSON.stringify(tx, null, 2));
    if (ok) {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1600);
    }
  };

  const feeRatio =
    tx.amountXem > 0 ? `${formatNumber((tx.feeXem / tx.amountXem) * 100, 4)}%` : '—';
  const amountUsd = formatUsdValue(tx.amountXem, priceUsd);
  const feeUsd = formatUsdValue(tx.feeXem, priceUsd);
  const rawSignatures = Array.isArray((tx.raw as { signatures?: unknown[] } | undefined)?.signatures)
    ? ((tx.raw as { signatures: Array<{ otherAccount?: string; otherHash?: { data?: string } }> }).signatures)
    : [];

  return (
    <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-6">
      <BackHeader
        title="Detail Transaksi"
        subtitle={tx.hash}
        onBack={onBack}
        rightSlot={<CopyInline value={tx.hash} label="Salin hash transaksi" />}
      />

      {/* Visual Value Flow Card */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center p-4 rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Pengirim</p>
          <button
            type="button"
            onClick={() => onOpenAccount(tx.sender)}
            className="mt-1 font-mono text-xs text-teal-700 dark:text-teal-400 hover:underline break-all text-left block"
          >
            {tx.sender}
          </button>
        </div>

        <div className="flex md:flex-col items-center justify-center gap-1 px-4 py-2 rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-700/90 text-center">
          <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
            {formatXem(tx.amountXem, 4)} XEM
          </p>
          {amountUsd && (
            <p className="font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-300 whitespace-nowrap">
              ≈ {amountUsd}
            </p>
          )}
          <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Biaya {formatXem(tx.feeXem, 4)}
          </p>
        </div>

        <div className="min-w-0 md:text-right">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Penerima</p>
          <button
            type="button"
            onClick={() => onOpenAccount(tx.recipient)}
            className="mt-1 font-mono text-xs text-teal-700 dark:text-teal-400 hover:underline break-all md:text-right block md:ml-auto"
          >
            {tx.recipient}
          </button>
        </div>
      </div>

      <dl className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Status</dt>
          <dd
            className={
              tx.status === 'confirmed'
                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                : 'text-amber-700 dark:text-amber-400 font-medium'
            }
          >
            {tx.status === 'confirmed'
              ? `Terkonfirmasi · ${formatNumber(tx.confirmations)} konfirmasi`
              : 'Menunggu konfirmasi (Mempool)'}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Jenis &amp; Metode NEM</dt>
          <dd className={`font-medium ${kindColorClass(tx.kind)}`}>
            {kindLabel(tx.kind)} · {typeCodeDescription(tx.typeCode)}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Tinggi Blok</dt>
          <dd className="font-mono tabular-nums">
            {tx.status === 'confirmed' ? (
              <button
                type="button"
                onClick={() => onOpenBlock(tx.height)}
                className="text-teal-700 dark:text-amber-400 hover:underline"
              >
                #{formatNumber(tx.height)}
              </button>
            ) : (
              <span className="text-amber-600 dark:text-amber-400">Belum masuk blok (Tertunda)</span>
            )}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Waktu Transaksi</dt>
          <dd className="text-slate-900 dark:text-slate-100 tabular-nums">
            {formatDateTime(tx.timestamp, timeZone)} · {formatAge(tx.timestamp)}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Batas Waktu (Deadline)</dt>
          <dd className="text-slate-700 dark:text-slate-300 tabular-nums text-xs font-mono">
            {formatDateTime(tx.deadline, timeZone)}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Public Key Pengirim</dt>
          <dd className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all flex items-center gap-1.5">
            <span>{tx.senderPublicKey || '—'}</span>
            {tx.senderPublicKey && (
              <CopyInline value={tx.senderPublicKey} label="Salin public key pengirim" />
            )}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Jumlah Transfer</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
            {formatXem(tx.amountXem, 6)} XEM
            {amountUsd && (
              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                (≈ {amountUsd})
              </span>
            )}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Biaya Jaringan</dt>
          <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatXem(tx.feeXem, 6)} XEM{' '}
            <span className="text-xs text-slate-500 dark:text-slate-400">
              ({feeUsd ? `≈ ${feeUsd} · ` : ''}Rasio biaya: {feeRatio})
            </span>
          </dd>
        </div>
        {rawSignatures.length > 0 && (
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">
              Penanda Tangan Multisig ({rawSignatures.length})
            </dt>
            <dd className="space-y-1.5">
              {rawSignatures.map((sig, i) => (
                <div key={i} className="font-mono text-xs flex flex-wrap items-center gap-1.5 break-all">
                  {sig.otherAccount ? (
                    <button
                      type="button"
                      onClick={() => onOpenAccount(sig.otherAccount!)}
                      className="text-teal-700 dark:text-amber-400 hover:underline"
                    >
                      {sig.otherAccount}
                    </button>
                  ) : (
                    <span className="text-slate-500">Penanda tangan #{i + 1}</span>
                  )}
                  {sig.otherHash?.data && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      · Hash inner: {shortHash(sig.otherHash.data, 10, 6)}
                    </span>
                  )}
                </div>
              ))}
            </dd>
          </div>
        )}
        {tx.mosaicName && (
          <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Aset Mosaik</dt>
            <dd className="font-mono text-xs text-sky-700 dark:text-sky-400">
              {tx.mosaicName} · {formatNumber(tx.mosaicQuantity ?? 0)} unit
            </dd>
          </div>
        )}
        <div className="py-3 grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Pesan Transaksi</dt>
          <dd className="text-slate-800 dark:text-slate-200 break-words">
            {tx.message ? (
              <span>
                {tx.message}{' '}
                {tx.messageType === 'encrypted' && (
                  <span className="text-xs text-slate-400">· Terenkripsi</span>
                )}
              </span>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">Tidak ada pesan terlampir</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowRaw((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
        >
          {showRaw ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{showRaw ? 'Sembunyikan Data Mentah (JSON)' : 'Lihat Data Mentah (JSON)'}</span>
        </button>

        {showRaw && (
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copiedJson ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>JSON Disalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin JSON</span>
              </>
            )}
          </button>
        )}
      </div>

      {showRaw && (
        <pre className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-800 dark:text-slate-300 overflow-x-auto leading-relaxed">
          {JSON.stringify(tx, null, 2)}
        </pre>
      )}
    </div>
  );
}

export function AccountDetailView({
  account,
  timeZone = 'local',
  priceUsd,
  onBack,
  onOpenTx,
  onOpenBlock,
  onOpenAccount,
}: {
  account: NemAccountDetail;
  timeZone?: TimeZoneMode;
  priceUsd?: number;
  onBack: () => void;
  onOpenTx: (hash: string) => void;
  onOpenBlock: (height: number) => void;
  onOpenAccount: (address: string) => void;
}) {
  const [section, setSection] = useState<'txs' | 'harvested' | 'mosaics'>('txs');
  const [direction, setDirection] = useState<'all' | 'in' | 'out'>('all');
  const [txSearch, setTxSearch] = useState('');
  const [hideZeroXem, setHideZeroXem] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const balanceUsd = formatUsdValue(account.balanceXem, priceUsd);
  const vestedUsd = formatUsdValue(account.vestedBalanceXem, priceUsd);

  const filteredTxs = useMemo(() => {
    const q = txSearch.trim().toLowerCase().replace(/-/g, '');
    return account.transactions.filter((tx) => {
      if (hideZeroXem && tx.amountXem <= 0) return false;
      if (direction === 'in' && tx.recipient !== account.address) return false;
      if (direction === 'out' && tx.sender !== account.address) return false;
      if (!q) return true;
      return (
        tx.hash.toLowerCase().includes(q) ||
        tx.sender.toLowerCase().includes(q) ||
        tx.recipient.toLowerCase().includes(q) ||
        Boolean(tx.message?.toLowerCase().includes(q)) ||
        Boolean(tx.mosaicName?.toLowerCase().includes(q))
      );
    });
  }, [account.transactions, account.address, direction, txSearch, hideZeroXem]);

  const hiddenZeroCount = useMemo(
    () => account.transactions.filter((tx) => tx.amountXem <= 0).length,
    [account.transactions],
  );

  const accountMosaics = useMemo(() => {
    const map = new Map<string, { name: string; received: number; sent: number; txCount: number }>();
    if (Array.isArray(account.ownedMosaics) && account.ownedMosaics.length > 0) {
      for (const om of account.ownedMosaics) {
        map.set(om.name, {
          name: om.name,
          received: om.quantity,
          sent: 0,
          txCount: om.name === 'nem:xem' ? account.txCount : 0,
        });
      }
    } else {
      map.set('nem:xem', {
        name: 'nem:xem',
        received: account.balanceXem,
        sent: 0,
        txCount: account.txCount,
      });
    }
    for (const tx of account.transactions) {
      if (!tx.mosaicName) continue;
      const qty = tx.mosaicQuantity ?? 0;
      const existing = map.get(tx.mosaicName) ?? {
        name: tx.mosaicName,
        received: 0,
        sent: 0,
        txCount: 0,
      };
      existing.txCount += 1;
      if (!account.ownedMosaics?.some((om) => om.name === tx.mosaicName)) {
        if (tx.recipient === account.address) existing.received += qty;
      }
      if (tx.sender === account.address) existing.sent += qty;
      map.set(tx.mosaicName, existing);
    }
    return Array.from(map.values());
  }, [account]);

  const vestedRatio =
    account.balanceXem > 0
      ? `${formatNumber((account.vestedBalanceXem / account.balanceXem) * 100, 1)}%`
      : '0%';

  const handleExportAccountTxs = () => {
    downloadCsv(
      `nem-akun-${account.address.slice(0, 10)}-transaksi.csv`,
      ['Hash', 'Blok', 'Arah', 'Pengirim', 'Penerima', 'Jumlah XEM', 'Biaya XEM', 'Waktu'],
      filteredTxs.map((tx) => [
        tx.hash,
        tx.height,
        tx.recipient === account.address ? 'Masuk' : 'Keluar',
        tx.sender,
        tx.recipient,
        tx.amountXem,
        tx.feeXem,
        new Date(tx.timestamp).toISOString(),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 sm:p-6">
        <BackHeader
          title={account.label || 'Detail Akun NEM'}
          subtitle={account.address}
          onBack={onBack}
          rightSlot={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyToClipboard(account.address)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Alamat</span>
              </button>
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{showQr ? 'Tutup QR' : 'Kode QR'}</span>
              </button>
            </div>
          }
        />

        {showQr && (
          <div className="mb-5 p-4 rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-4">
            <DeterministicQr
              seed={account.address}
              sizeClass="w-28 h-28"
              label={`Kode QR alamat ${account.address}`}
            />
            <div className="text-center sm:text-left space-y-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Kode QR Alamat Akun
              </p>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 break-all">
                {account.address}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pindai untuk menyalin atau mengirim XEM pada jaringan NEM NIS1.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 py-4 border-y border-slate-200 dark:border-slate-800/90">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Saldo XEM</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 mt-1">
              {formatXem(account.balanceXem)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {balanceUsd ? `≈ ${balanceUsd} · ` : ''}
              {formatSupplyShare(account.balanceXem)} suplai
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Saldo Vested</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatXem(account.vestedBalanceXem)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {vestedUsd ? `≈ ${vestedUsd} · ` : ''}
              {vestedRatio} dari saldo
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Skor Kepentingan</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 mt-1">
              {formatNumber(account.importance, 4)}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Blok Dipanen</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatNumber(account.harvestedBlocks)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Transaksi</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatNumber(account.txCount)}
            </p>
          </div>
        </div>

        <dl className="mt-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <dt className="text-slate-500 dark:text-slate-400 min-w-[110px]">Public Key:</dt>
            <dd className="font-mono text-slate-700 dark:text-slate-300 break-all flex items-center gap-1.5">
              <span>{account.publicKey}</span>
              <CopyInline value={account.publicKey} label="Salin public key akun" />
            </dd>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <dt className="text-slate-500 dark:text-slate-400 min-w-[110px]">Terakhir Aktif:</dt>
            <dd className="text-slate-700 dark:text-slate-300 tabular-nums">
              {formatDateTime(account.lastActive, timeZone)} · {formatAge(account.lastActive)}
            </dd>
          </div>
        </dl>
      </div>

      {/* Sub-navigation tabs inside account detail */}
      <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5 text-xs font-medium overflow-x-auto">
            <button
              type="button"
              onClick={() => setSection('txs')}
              className={`py-2 border-b-2 transition-colors whitespace-nowrap ${
                section === 'txs'
                  ? 'border-teal-600 text-teal-700 dark:border-amber-400 dark:text-amber-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Riwayat Transaksi ({account.transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('harvested')}
              className={`py-2 border-b-2 transition-colors whitespace-nowrap ${
                section === 'harvested'
                  ? 'border-teal-600 text-teal-700 dark:border-amber-400 dark:text-amber-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Blok Dipanen ({account.harvestedList.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('mosaics')}
              className={`py-2 border-b-2 transition-colors whitespace-nowrap ${
                section === 'mosaics'
                  ? 'border-teal-600 text-teal-700 dark:border-amber-400 dark:text-amber-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Aset &amp; Mosaik ({accountMosaics.length})
            </button>
          </div>

          {section === 'txs' && filteredTxs.length > 0 && (
            <button
              type="button"
              onClick={handleExportAccountTxs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
          )}
        </div>

        {section === 'txs' && (
          <div>
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                {(
                  [
                    ['all', 'Semua'],
                    ['in', 'Masuk'],
                    ['out', 'Keluar'],
                  ] as const
                ).map(([val, text]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDirection(val)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      direction === val
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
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
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Saring hash, lawan, atau pesan…"
                  className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
                />
              </div>
            </div>

            {filteredTxs.length === 0 ? (
              <div className="py-8 px-4 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {hideZeroXem && hiddenZeroCount > 0 && txSearch.trim() === ''
                    ? 'Semua transaksi pada filter ini bernilai 0 XEM.'
                    : 'Belum ada transaksi untuk filter ini dalam rentang indeks terbaru.'}
                </p>
                {(direction !== 'all' || txSearch.trim() !== '' || hideZeroXem) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDirection('all');
                      setTxSearch('');
                      setHideZeroXem(false);
                    }}
                    className="mt-3 inline-flex items-center px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-700 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Tampilkan Semua Transaksi
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                      <th className="py-3 pl-5 pr-3 font-medium">Hash</th>
                      <th className="py-3 px-3 font-medium">Jenis</th>
                      <th className="py-3 px-3 font-medium">Blok</th>
                      <th className="py-3 px-3 font-medium">Lawan Transaksi</th>
                      <th className="py-3 px-3 font-medium">Arah</th>
                      <th className="py-3 px-3 font-medium">Waktu</th>
                      <th className="py-3 pl-3 pr-5 font-medium text-right">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredTxs.map((tx) => {
                      const isIncoming = tx.recipient === account.address;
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
                              onClick={() => onOpenTx(tx.hash)}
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
                          <td className={`py-3 px-3 whitespace-nowrap font-medium ${kindColorClass(tx.kind)}`}>
                            {kindLabel(tx.kind)}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenBlock(tx.height)}
                              className="text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400"
                            >
                              #{formatNumber(tx.height)}
                            </button>
                          </td>
                          <td className="py-3 px-3 font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAccount(isIncoming ? tx.sender : tx.recipient)
                              }
                              className="text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400"
                            >
                              {shortAddress(isIncoming ? tx.sender : tx.recipient, 7, 5)}
                            </button>
                          </td>
                          <td
                            className={`py-3 px-3 whitespace-nowrap font-medium ${
                              isIncoming
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {isIncoming ? 'Masuk' : 'Keluar'}
                          </td>
                          <td className="py-3 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {formatAge(tx.timestamp)}
                          </td>
                          <td
                            className={`py-3 pl-3 pr-5 text-right font-mono tabular-nums whitespace-nowrap ${
                              isZero
                                ? 'font-normal text-slate-400 dark:text-slate-500'
                                : 'font-medium text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {isZero ? '' : isIncoming ? '+' : '-'}
                            {formatXem(tx.amountXem)} XEM
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'harvested' && (
          account.harvestedList.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Belum ada blok yang dipanen oleh akun ini dalam indeks aktif.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3 font-medium">Blok</th>
                    <th className="py-3 px-3 font-medium">Waktu</th>
                    <th className="py-3 px-3 font-medium text-right">Jumlah Transaksi</th>
                    <th className="py-3 pl-3 pr-5 font-medium text-right">Imbalan Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {account.harvestedList.map((blk) => (
                    <tr
                      key={blk.height}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-3 pl-5 pr-3 font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={() => onOpenBlock(blk.height)}
                          className="text-teal-700 dark:text-amber-400 hover:underline font-medium"
                        >
                          #{formatNumber(blk.height)}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDateTime(blk.timestamp)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {blk.txCount > 0 ? formatNumber(blk.txCount) : blk.feeXem > 0 ? '—' : '0'}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatXem(blk.feeXem, 4)} XEM
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {section === 'mosaics' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/90 text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 font-medium">Aset / Mosaik</th>
                  <th className="py-3 px-3 font-medium text-right">Aktivitas Tx</th>
                  <th className="py-3 px-3 font-medium text-right">Masuk / Saldo</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">Keluar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {accountMosaics.map((m) => (
                  <tr
                    key={m.name}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3 pl-5 pr-3 font-mono font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                      {m.name}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatNumber(m.txCount)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {m.name === 'nem:xem' ? `${formatXem(m.received)} XEM` : formatNumber(m.received)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {m.name === 'nem:xem' ? '—' : formatNumber(m.sent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
