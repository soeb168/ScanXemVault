import { useState } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import type {
  NemAccountDetail,
  NemBlock,
  NemTransaction,
} from '../types/explorer';
import {
  copyToClipboard,
  formatAge,
  formatDateTime,
  formatDifficulty,
  formatNumber,
  formatXem,
  kindColorClass,
  kindLabel,
  shortAddress,
  shortHash,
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
      className="inline-flex items-center justify-center p-1 rounded text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 transition-colors shrink-0"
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
}

function BackHeader({ title, subtitle, onBack }: BackHeaderProps) {
  return (
    <div className="mb-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 mb-3 whitespace-nowrap"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali</span>
      </button>
      <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white font-display">
        {title}
      </h2>
      {subtitle && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums break-all">
          {subtitle}
        </p>
      )}
    </div>
  );
}

export function BlockDetailView({
  block,
  onBack,
  onOpenTx,
  onOpenAccount,
  onOpenBlock,
}: {
  block: NemBlock;
  onBack: () => void;
  onOpenTx: (hash: string) => void;
  onOpenAccount: (address: string) => void;
  onOpenBlock: (height: number) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <BackHeader
          title={`Blok #${formatNumber(block.height)}`}
          subtitle={`${formatDateTime(block.timestamp)} · ${formatAge(block.timestamp)}`}
          onBack={onBack}
        />

        <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Hash Blok</dt>
            <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 break-all flex items-center gap-1.5">
              <span>{block.hash}</span>
              <CopyInline value={block.hash} label="Salin hash blok" />
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Hash Sebelumnya</dt>
            <dd className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenBlock(block.height - 1)}
                className="text-left hover:text-teal-700 dark:hover:text-teal-400 underline-offset-2 hover:underline"
              >
                {block.previousBlockHash}
              </button>
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Pemanen (Harvester)</dt>
            <dd className="font-mono text-xs flex items-center gap-1.5 break-all">
              <button
                type="button"
                onClick={() => onOpenAccount(block.harvester)}
                className="text-teal-700 dark:text-teal-400 hover:underline text-left"
              >
                {block.harvester}
              </button>
              <CopyInline value={block.harvester} label="Salin alamat harvester" />
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Jumlah Transaksi</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatNumber(block.txCount)} transaksi
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Total Volume</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatXem(block.totalVolumeXem)} XEM
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Total Biaya / Imbalan</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatXem(block.totalFeeXem, 4)} XEM
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Kesulitan</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatDifficulty(block.difficulty)}
            </dd>
          </div>
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Ukuran Blok</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatNumber(block.sizeBytes)} byte
            </dd>
          </div>
        </dl>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          Transaksi dalam Blok ({block.transactions.length})
        </h3>
        {block.transactions.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tidak ada transaksi tercatat pada blok ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Hash</th>
                  <th className="py-2.5 pr-3 font-medium">Jenis</th>
                  <th className="py-2.5 pr-3 font-medium">Dari → Ke</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {block.transactions.map((tx) => (
                  <tr
                    key={tx.hash}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3 pr-3 font-mono whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenTx(tx.hash)}
                        className="text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        {shortHash(tx.hash, 10, 6)}
                      </button>
                    </td>
                    <td className={`py-3 pr-3 whitespace-nowrap font-medium ${kindColorClass(tx.kind)}`}>
                      {kindLabel(tx.kind)}
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenAccount(tx.sender)}
                        className="hover:text-teal-700 dark:hover:text-teal-400"
                      >
                        {shortAddress(tx.sender)}
                      </button>
                      <span className="mx-1.5 text-slate-400">→</span>
                      <button
                        type="button"
                        onClick={() => onOpenAccount(tx.recipient)}
                        className="hover:text-teal-700 dark:hover:text-teal-400"
                      >
                        {shortAddress(tx.recipient)}
                      </button>
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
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
  onBack,
  onOpenBlock,
  onOpenAccount,
}: {
  tx: NemTransaction;
  onBack: () => void;
  onOpenBlock: (height: number) => void;
  onOpenAccount: (address: string) => void;
}) {
  const [showRaw, setShowRaw] = useState(false);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
      <BackHeader
        title="Detail Transaksi"
        subtitle={tx.hash}
        onBack={onBack}
      />

      <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Status</dt>
          <dd className="text-emerald-700 dark:text-emerald-400 font-medium">
            {tx.status === 'confirmed'
              ? `Terkonfirmasi · ${formatNumber(tx.confirmations)} konfirmasi`
              : 'Menunggu konfirmasi'}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Jenis Transaksi</dt>
          <dd className={`font-medium ${kindColorClass(tx.kind)}`}>
            {kindLabel(tx.kind)} · Kode {tx.typeCode}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Tinggi Blok</dt>
          <dd className="font-mono tabular-nums">
            <button
              type="button"
              onClick={() => onOpenBlock(tx.height)}
              className="text-teal-700 dark:text-teal-400 hover:underline"
            >
              #{formatNumber(tx.height)}
            </button>
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Waktu</dt>
          <dd className="text-slate-900 dark:text-slate-100 tabular-nums">
            {formatDateTime(tx.timestamp)} · {formatAge(tx.timestamp)}
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Pengirim</dt>
          <dd className="font-mono text-xs flex items-center gap-1.5 break-all">
            <button
              type="button"
              onClick={() => onOpenAccount(tx.sender)}
              className="text-teal-700 dark:text-teal-400 hover:underline text-left"
            >
              {tx.sender}
            </button>
            <CopyInline value={tx.sender} label="Salin alamat pengirim" />
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Penerima</dt>
          <dd className="font-mono text-xs flex items-center gap-1.5 break-all">
            <button
              type="button"
              onClick={() => onOpenAccount(tx.recipient)}
              className="text-teal-700 dark:text-teal-400 hover:underline text-left"
            >
              {tx.recipient}
            </button>
            <CopyInline value={tx.recipient} label="Salin alamat penerima" />
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Jumlah</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
            {formatXem(tx.amountXem, 6)} XEM
          </dd>
        </div>
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
          <dt className="text-slate-500 dark:text-slate-400">Biaya Jaringan</dt>
          <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatXem(tx.feeXem, 6)} XEM
          </dd>
        </div>
        {tx.mosaicName && (
          <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
            <dt className="text-slate-500 dark:text-slate-400">Mosaik</dt>
            <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">
              {tx.mosaicName} · {formatNumber(tx.mosaicQuantity ?? 0)} unit
            </dd>
          </div>
        )}
        <div className="py-3 grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 items-baseline">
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
              <span className="text-slate-400 dark:text-slate-500">Tidak ada pesan</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setShowRaw((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
        >
          {showRaw ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{showRaw ? 'Sembunyikan Data Mentah (JSON)' : 'Lihat Data Mentah (JSON)'}</span>
        </button>
        {showRaw && (
          <pre className="mt-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-800 dark:text-slate-300 overflow-x-auto leading-relaxed">
            {JSON.stringify(tx, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

export function AccountDetailView({
  account,
  onBack,
  onOpenTx,
  onOpenBlock,
  onOpenAccount,
}: {
  account: NemAccountDetail;
  onBack: () => void;
  onOpenTx: (hash: string) => void;
  onOpenBlock: (height: number) => void;
  onOpenAccount: (address: string) => void;
}) {
  const [direction, setDirection] = useState<'all' | 'in' | 'out'>('all');

  const filteredTxs = account.transactions.filter((tx) => {
    if (direction === 'in') return tx.recipient === account.address;
    if (direction === 'out') return tx.sender === account.address;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <BackHeader
          title={account.label || 'Detail Akun NEM'}
          subtitle={account.address}
          onBack={onBack}
        />

        <div className="flex items-center gap-2 mb-5">
          <button
            type="button"
            onClick={() => copyToClipboard(account.address)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-400"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Salin Alamat</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Saldo XEM</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatXem(account.balanceXem)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Saldo Vested</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatXem(account.vestedBalanceXem)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Skor Kepentingan</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatNumber(account.importance, 4)}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Blok Dipanen</p>
            <p className="text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatNumber(account.harvestedBlocks)}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Riwayat Transaksi ({filteredTxs.length})
          </h3>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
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
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        {filteredTxs.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            Belum ada transaksi untuk filter ini dalam rentang indeks terbaru.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Hash</th>
                  <th className="py-2.5 pr-3 font-medium">Blok</th>
                  <th className="py-2.5 pr-3 font-medium">Lawan Transaksi</th>
                  <th className="py-2.5 pr-3 font-medium">Arah</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredTxs.map((tx) => {
                  const isIncoming = tx.recipient === account.address;
                  return (
                    <tr
                      key={tx.hash}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 pr-3 font-mono whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenTx(tx.hash)}
                          className="text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          {shortHash(tx.hash, 10, 6)}
                        </button>
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenBlock(tx.height)}
                          className="text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
                        >
                          #{formatNumber(tx.height)}
                        </button>
                      </td>
                      <td className="py-3 pr-3 font-mono whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAccount(isIncoming ? tx.sender : tx.recipient)
                          }
                          className="text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400"
                        >
                          {shortAddress(isIncoming ? tx.sender : tx.recipient)}
                        </button>
                      </td>
                      <td
                        className={`py-3 pr-3 whitespace-nowrap font-medium ${
                          isIncoming
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {isIncoming ? 'Masuk' : 'Keluar'}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {isIncoming ? '+' : '-'}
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
    </div>
  );
}
