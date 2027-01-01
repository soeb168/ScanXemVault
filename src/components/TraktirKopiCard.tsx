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

export function DeterministicQr({
  seed,
  sizeClass = 'w-28 h-28',
  label = 'Kode QR dukungan kopi',
}: {
  seed: string;
  sizeClass?: string;
  label?: string;
}) {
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
        grid[r][c] = Math.abs(hash) % 10 < 5;
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={`${sizeClass} rounded-lg bg-white p-2 border border-slate-200 dark:border-slate-700 shrink-0`}
      role="img"
      aria-label={label}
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
      localStorage.setItem(COFFEE_STORAGE_KEY, JSON.stringify(notes.slice(0, 8)));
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
    setNotes((prev) => [newNote, ...prev].slice(0, 6));
    setSupporterName('');
    setSupporterMessage('');
    setSentNotice(`Terima kasih, ${cleanName}! Pesan dukunganmu tersimpan.`);
    setTimeout(() => setSentNotice(null), 3500);
  };

  const totalCups = notes.reduce((acc, n) => acc + n.cups, 0);

  return (
    <section
      id="traktir-kopi"
      aria-label="Traktir Kopi"
      className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Column 1: Coffee visual & tier selection */}
        <div className="lg:col-span-4 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800/90">
          <div className="relative h-36 sm:h-40 w-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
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
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent" />
            <div className="absolute bottom-3 left-5 right-5 text-white">
              <h2 className="text-lg font-semibold font-display tracking-tight leading-snug">
                Traktir Kopi
              </h2>
              <p className="text-xs text-slate-200 tabular-nums">
                {totalCups} cangkir terkumpul dari pembaca
              </p>
            </div>
          </div>

          <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Bantu kami menjaga server pemantau blok, indeks transaksi, dan pemindaian node publik tetap cepat serta bebas iklan mengganggu.
            </p>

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
                      className={`py-2 px-2 text-center rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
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
              <p className="mt-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Nominal saran: {formatXem(selectedTier.xem)} XEM
              </p>
            </div>
          </div>
        </div>

        {/* Column 2: XEM Address / QR Code & Copy */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800/90">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setMethod('xem')}
                  className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                    method === 'xem'
                      ? 'border-teal-600 text-teal-700 dark:border-amber-400 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Alamat XEM
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('qris')}
                  className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                    method === 'qris'
                      ? 'border-teal-600 text-teal-700 dark:border-amber-400 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Kode QR
                </button>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 pb-2 whitespace-nowrap">
                {config.network}
              </span>
            </div>

            {method === 'xem' ? (
              <div className="space-y-3">
                <div className="flex items-start gap-4">
                  <div className="hidden sm:block">
                    <DeterministicQr
                      seed={`${config.address}:${selectedTier.xem}`}
                      sizeClass="w-24 h-24"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Tujuan Donasi · {config.label}
                    </p>
                    <div className="bg-slate-50 dark:bg-[#070B14] rounded-lg px-3 py-2.5 border border-slate-200 dark:border-slate-700/90">
                      <code className="text-xs font-mono text-slate-800 dark:text-slate-200 break-all select-all leading-relaxed block">
                        {config.address}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Alamat Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Alamat XEM</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-1 text-center">
                <DeterministicQr
                  seed={`${config.address}:${selectedTier.xem}`}
                  sizeClass="w-32 h-32"
                />
                <p className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  Pindai untuk {selectedTier.label} ({formatXem(selectedTier.xem)} XEM)
                </p>
              </div>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800/80">
            Pastikan jaringan tujuan adalah <span className="font-medium text-slate-700 dark:text-slate-300">NEM (XEM) NIS1</span> sebelum mengirim dukungan.
          </p>
        </div>

        {/* Column 3: Supporter Note Form & Recent Notes */}
        <div className="lg:col-span-4 p-5 flex flex-col gap-4">
          <form onSubmit={handleSubmitNote} className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Tinggalkan Pesan Dukungan
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={supporterName}
                onChange={(e) => setSupporterName(e.target.value)}
                maxLength={32}
                placeholder="Nama (opsional)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
              />
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-teal-700 hover:bg-teal-600 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>Kirim · {selectedTier.label}</span>
              </button>
            </div>
            <textarea
              rows={2}
              value={supporterMessage}
              onChange={(e) => setSupporterMessage(e.target.value)}
              maxLength={120}
              placeholder="Tulis pesan semangat singkat…"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500"
            />
            {sentNotice && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 leading-snug">
                {sentNotice}
              </p>
            )}
          </form>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2 flex-1">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Catatan Dukungan Terbaru
            </h3>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {notes.slice(0, 2).map((note) => (
                <li key={note.id} className="py-2 first:pt-0 last:pb-0 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {note.name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-teal-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                      {note.cups} kopi · {formatAge(note.createdAt)}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                    {note.message}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
