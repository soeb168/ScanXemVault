import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Coffee, Copy, Heart } from 'lucide-react';
import coffeeCupImg from '../assets/images/traktir_kopi_cup_1798686701199.jpg';
import type { CoffeeConfig, CoffeeNote } from '../types/explorer';
import { copyToClipboard, formatAge, formatXem } from '../utils/format';

const COFFEE_STORAGE_KEY = 'nemscan_vault_coffee_notes_v1';
const COFFEE_TIERS = [
  { cups: 1, xem: 25, label: '1 Kopi' },
  { cups: 2, xem: 50, label: '2 Kopi' },
  { cups: 3, xem: 100, label: '3 Kopi' },
];

const INITIAL_NOTES: CoffeeNote[] = [
  {
    id: 'seed-1',
    name: 'Raka Pratama',
    cups: 2,
    amountXem: 50,
    message: 'Desain Vault keren dan logo NEM-nya hidup!',
    createdAt: Date.now() - 1000 * 60 * 42,
  },
  {
    id: 'seed-2',
    name: 'Dina Kusuma',
    cups: 1,
    amountXem: 25,
    message: 'Semangat terus merawat indeks NemScan Vault.',
    createdAt: Date.now() - 1000 * 60 * 185,
  },
];

function DeterministicQr({ seed }: { seed: string }) {
  const size = 21;
  const cells = useMemo(() => {
    const grid: boolean[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => false),
    );

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = isBorder || isCore;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= size - 8;
        const inBottomLeft = r >= size - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = (Math.abs(hash) % 10) < 5;
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-32 h-32 mx-auto rounded bg-white p-2 border border-slate-200 dark:border-slate-700"
      role="img"
      aria-label="Kode QR dukungan kopi"
    >
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c}
              y={r}
              width={1}
              height={1}
              className="fill-slate-900"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

interface TraktirKopiCardProps {
  config: CoffeeConfig;
}

export function TraktirKopiCard({ config }: TraktirKopiCardProps) {
  const [selectedTier, setSelectedTier] = useState(COFFEE_TIERS[0]);
  const [method, setMethod] = useState<'xem' | 'qris'>('xem');
  const [copied, setCopied] = useState(false);
  const [supporterName, setSupporterName] = useState('');
  const [supporterMessage, setSupporterMessage] = useState('');
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [notes, setNotes] = useState<CoffeeNote[]>(() => {
    try {
      const saved = localStorage.getItem(COFFEE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CoffeeNote[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage access errors
    }
    return INITIAL_NOTES;
  });

  useEffect(() => {
    try {
      localStorage.setItem(COFFEE_STORAGE_KEY, JSON.stringify(notes.slice(0, 6)));
    } catch {
      // Ignore storage quota errors
    }
  }, [notes]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(config.address);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleSubmitNote = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = supporterName.trim() || 'Anonim';
    const cleanMsg = supporterMessage.trim();
    const newNote: CoffeeNote = {
      id: `note-${Date.now()}`,
      name: cleanName,
      cups: selectedTier.cups,
      amountXem: selectedTier.xem,
      message: cleanMsg || `Traktir ${selectedTier.label} untuk NemScan Vault.`,
      createdAt: Date.now(),
    };
    setNotes((prev) => [newNote, ...prev].slice(0, 5));
    setSupporterName('');
    setSupporterMessage('');
    setSentNotice(`Terima kasih, ${cleanName}! Pesan dukunganmu tersimpan.`);
    setTimeout(() => setSentNotice(null), 3500);
  };

  const totalCups = notes.reduce((acc, n) => acc + n.cups, 0);

  return (
    <aside
      id="traktir-kopi"
      aria-label="Traktir Kopi"
      className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden lg:sticky lg:top-20"
    >
      {/* Editorial minimalist coffee photo */}
      <div className="relative h-32 w-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
        {!imgFailed ? (
          <img
            src={coffeeCupImg}
            alt="Secangkir kopi pour-over hangat"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-200 to-teal-100 dark:from-slate-800 dark:to-teal-950 text-teal-700 dark:text-teal-300">
            <Coffee className="w-8 h-8" strokeWidth={1.5} />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4 text-white">
          <h2 className="text-base font-semibold tracking-tight leading-snug">
            Traktir Kopi
          </h2>
          <p className="text-xs text-slate-200 tabular-nums">
            {totalCups} cangkir terkumpul dari pembaca
          </p>
        </div>
      </div>

      <div className="p-4 space-y-4">
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Bantu kami menjaga server pemantau blok dan pembaruan indeks tetap cepat tanpa iklan mengganggu.
        </p>

        {/* Tier segmented buttons */}
        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Pilih porsi kopi
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            {COFFEE_TIERS.map((tier) => {
              const active = tier.cups === selectedTier.cups;
              return (
                <button
                  key={tier.cups}
                  type="button"
                  onClick={() => setSelectedTier(tier)}
                  className={`py-2 px-1 text-center rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Nominal saran: {formatXem(selectedTier.xem)} XEM
          </p>
        </div>

        {/* Method switch */}
        <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">
          <button
            type="button"
            onClick={() => setMethod('xem')}
            className={`pb-2 border-b-2 transition-colors whitespace-nowrap ${
              method === 'xem'
                ? 'border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Alamat XEM
          </button>
          <button
            type="button"
            onClick={() => setMethod('qris')}
            className={`pb-2 border-b-2 transition-colors whitespace-nowrap ${
              method === 'qris'
                ? 'border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Kode QR
          </button>
        </div>

        {method === 'xem' ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{config.network}</span>
              <span>{config.label}</span>
            </div>
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/70 rounded-lg px-3 py-2 border border-slate-200 dark:border-slate-700">
              <code className="text-[11px] font-mono text-slate-800 dark:text-slate-200 truncate flex-1 select-all">
                {config.address}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Salin alamat XEM"
                className="shrink-0 p-1.5 rounded text-slate-600 hover:text-teal-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-teal-300 dark:hover:bg-slate-700 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            {copied && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Alamat dompet berhasil disalin.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2 text-center">
            <DeterministicQr seed={`${config.address}:${selectedTier.xem}`} />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pindai untuk {selectedTier.label} ({formatXem(selectedTier.xem)} XEM)
            </p>
          </div>
        )}

        {/* Short supporter note form */}
        <form onSubmit={handleSubmitNote} className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={supporterName}
            onChange={(e) => setSupporterName(e.target.value)}
            maxLength={32}
            placeholder="Nama (opsional)"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
          <textarea
            rows={2}
            value={supporterMessage}
            onChange={(e) => setSupporterMessage(e.target.value)}
            maxLength={120}
            placeholder="Tulis pesan semangat singkat…"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-600"
          >
            <Heart className="w-3.5 h-3.5" />
            <span>Kirim Dukungan · {selectedTier.label}</span>
          </button>
          {sentNotice && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 leading-snug">
              {sentNotice}
            </p>
          )}
        </form>

        {/* Recent notes */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Catatan Dukungan Terbaru
          </h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {notes.slice(0, 3).map((note) => (
              <li key={note.id} className="py-2 first:pt-0 last:pb-0 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {note.name}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-teal-700 dark:text-teal-400 whitespace-nowrap shrink-0">
                    {note.cups} kopi
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                  {note.message}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  {formatAge(note.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
