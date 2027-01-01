import type { TransactionKind } from '../types/explorer';

export function formatNumber(value: number, maxFractionDigits = 0): string {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatXem(value: number, maxDecimals = 2): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: value % 1 !== 0 ? Math.min(2, maxDecimals) : 0,
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatDifficulty(difficulty: number): string {
  if (!difficulty) return 'NIS1 PoI';
  const trillion = 1e12;
  const billion = 1e9;
  if (difficulty >= trillion) {
    return `${formatNumber(difficulty / trillion, 2)} T`;
  }
  if (difficulty >= billion) {
    return `${formatNumber(difficulty / billion, 2)} B`;
  }
  return formatNumber(difficulty);
}

export function formatAge(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 5) return 'baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} hari lalu`;
}

export type TimeZoneMode = 'local' | 'utc';

export function formatDateTime(timestampMs: number, timeZone: TimeZoneMode = 'local'): string {
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: timeZone === 'utc' ? 'UTC' : undefined,
  }).format(new Date(timestampMs));
  return timeZone === 'utc' ? `${formatted} UTC` : formatted;
}

export function formatPriceUsd(priceUsd: number): string {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return '—';
  if (priceUsd < 0.01) return `$${priceUsd.toFixed(6)}`;
  if (priceUsd < 1) return `$${priceUsd.toFixed(4)}`;
  return `$${priceUsd.toFixed(2)}`;
}

export function formatMarketCap(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return '—';
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`;
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(2)}M`;
  if (usd >= 1e3) return `$${(usd / 1e3).toFixed(1)}K`;
  return `$${usd.toFixed(0)}`;
}

export function formatUsdValue(xemAmount: number, priceUsd?: number): string | null {
  if (!priceUsd || !Number.isFinite(priceUsd) || priceUsd <= 0 || !Number.isFinite(xemAmount)) {
    return null;
  }
  const usd = xemAmount * priceUsd;
  if (usd === 0) return '$0,00';
  if (usd < 0.01) return '<$0,01';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: usd < 1 ? 4 : 2,
  }).format(usd);
}

export function shortHash(hash: string, start = 8, end = 6): string {
  if (!hash) return '';
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

export function shortAddress(address: string, start = 7, end = 5): string {
  if (!address) return '';
  if (address.length <= start + end + 3) return address;
  return `${address.slice(0, start)}…${address.slice(-end)}`;
}

export function kindLabel(kind: TransactionKind): string {
  switch (kind) {
    case 'transfer':
      return 'Transfer XEM';
    case 'mosaic':
      return 'Mosaik';
    case 'multisig':
      return 'Multisig';
    case 'importance':
      return 'Pentingnya';
    case 'namespace':
      return 'Namespace';
    default:
      return 'Transaksi';
  }
}

export function kindColorClass(kind: TransactionKind): string {
  switch (kind) {
    case 'transfer':
      return 'text-teal-700 dark:text-teal-400';
    case 'mosaic':
      return 'text-sky-700 dark:text-sky-400';
    case 'multisig':
      return 'text-amber-700 dark:text-amber-400';
    case 'importance':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'namespace':
      return 'text-slate-700 dark:text-slate-300';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export const NEM_TOTAL_SUPPLY_XEM = 8_999_999_999;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${formatNumber(bytes)} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024, 2)} KB`;
  return `${formatNumber(bytes / (1024 * 1024), 2)} MB`;
}

export function formatSupplyShare(balanceXem: number): string {
  if (!balanceXem || balanceXem <= 0) return '0%';
  const pct = (balanceXem / NEM_TOTAL_SUPPLY_XEM) * 100;
  if (pct < 0.0001) return '<0,0001%';
  return `${formatNumber(pct, 4)}%`;
}

export function typeCodeDescription(typeCode: number): string {
  switch (typeCode) {
    case 257:
      return 'Transfer Standar (NIS1)';
    case 2049:
      return 'Transfer Skor Kepentingan (PoI)';
    case 4097:
      return 'Modifikasi Akun Multisig';
    case 4098:
      return 'Tanda Tangan Bersama Multisig';
    case 4100:
      return 'Transaksi Inisiasi Multisig';
    case 8193:
      return 'Registrasi Namespace';
    case 16385:
      return 'Pembuatan Definisi Mosaik';
    case 16386:
      return 'Perubahan Suplai / Transfer Mosaik';
    default:
      return `Transaksi Protokol (${typeCode})`;
  }
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | undefined | null>>,
): void {
  const escape = (val: string | number | undefined | null): string => {
    const str = val == null ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      return true;
    } catch {
      return false;
    }
  }
}
