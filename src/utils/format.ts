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

export function formatDateTime(timestampMs: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestampMs));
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
