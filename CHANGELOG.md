# Catatan Rilis — NemScan Vault

## v1.1.0 (2026-12-30)

### Peningkatan Utama
- **Menu Node Baru**: Ditambahkan menu **Node** di navigasi atas dan footer yang menampilkan **nama lengkap node**, alamat URL/host utuh tanpa dipotong, protokol (`HTTPS` / `HTTP` / `LOCAL`), wilayah, peran, status koneksi, tinggi blok, latensi, dan versi NIS1.
- **Pemindaian & Pemilihan Node Langsung**: Backend menyediakan endpoint `GET /api/nodes` (dengan cache singkat dan opsi `?refresh=1`) serta `POST /api/node/reconnect` tervalidasi terhadap daftar node yang diizinkan agar pengguna dapat memindai ulang dan beralih ke node online dengan aman.
- **Nama Node Lengkap di Ringkasan**: `NetworkStats` kini langsung menyertakan `nodeName` sehingga nama lengkap node aktif tampil konsisten sejak awal pemuatan halaman.
- **Mode Statis Tetap Utuh**: Mesin klien (`ClientChainEngine`) turut menyediakan daftar node bawaan agar menu **Node** tetap berfungsi saat dijalankan di host statis seperti GitHub Pages.

### Perbaikan & Kesiapan Rilis
- Standardisasi paket menggunakan `npm` (penghapusan `bun.lock`) dan penambahan `.env.example` yang mendokumentasikan variabel lingkungan opsional (`NEM_NODE_URL`, `COFFEE_XEM_ADDRESS`, `PORT`, `GEMINI_API_KEY`).
- Kompatibel langsung dengan Node.js 22 (`server.ts` lolos pemeriksaan eksekusi langsung) dan build produksi Vite 8 + TypeScript tanpa galat.
