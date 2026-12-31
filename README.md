# NemScan Vault

Eksplorasi blok dan pelacakan transaksi jaringan **NEM (XEM)** secara real-time dengan antarmuka brankas modern (mode gelap obsidian dan mode terang), grafik aktivitas per blok, pencarian hash/blok/alamat, serta kolom dukungan **Traktir Kopi**.

---

## Alamat Web Setelah Push ke GitHub (GitHub Pages)

Setelah repositori ini di-push ke GitHub dan GitHub Pages diaktifkan, alamat web aktifnya akan mengikuti format berikut:

```text
https://<username-github>.github.io/<nama-repo>/
```

Contoh jika username Anda `budi` dan nama repositori `nemscan-vault`:

```text
https://budi.github.io/nemscan-vault/
```

Jika repositori dinamai `<username-github>.github.io`, alamat webnya langsung:

```text
https://<username-github>.github.io/
```

> Alamat web hasil deploy juga akan tampil otomatis di tab **Actions → Deploy NemScan Vault to GitHub Pages → Summary** setelah proses build selesai.

### Cara Mengaktifkan GitHub Pages

1. Push proyek ini ke branch `main` di GitHub.
2. Buka tab **Settings → Pages** di repositori GitHub Anda.
3. Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
4. Workflow `.github/workflows/deploy.yml` akan otomatis menjalankan `npm run build` dan menerbitkan isi folder `dist/` ke alamat `github.io` Anda.

> **Catatan teknis:** GitHub Pages hanya menjalankan situs statis (tanpa server Node.js/Express). Ketika dibuka di domain `github.io`, NemScan Vault otomatis beralih ke mesin real-time lokal di browser sehingga tampilan blok, transaksi, grafik, pencarian, dan **Traktir Kopi** tetap berjalan normal. Jika ingin terhubung langsung ke node publik mainnet NEM (`hugealice3.nem.ninja:7890` / `NEM_NODE_URL`), jalankan aplikasi di hosting full-stack Node.js (misalnya Cloud Run, Railway, atau Render).

---

## Fitur Utama

- **Eksplorasi Blok & Transaksi Real-Time** — pembaruan otomatis via Server-Sent Events (SSE) saat memakai server backend, atau aliran lokal saat di GitHub Pages.
- **Koneksi Node Publik NEM NIS1** — mengindeks tinggi blok terbaru dan riwayat transaksi aktif dari mainnet NEM secara langsung (termasuk dukungan pembacaan transaksi multisig).
- **Pencarian Universal** — cari berdasarkan tinggi blok, hash transaksi, maupun alamat dompet `N...`.
- **Detail Lengkap** — rincian blok, hash sebelumnya, pemanen (harvester), biaya, payload pesan, saldo akun, serta data mentah JSON.
- **Kolom Traktir Kopi** — pilihan porsi kopi, alamat XEM siap salin (dapat diatur lewat `COFFEE_XEM_ADDRESS`), tampilan kode QR, dan catatan dukungan lokal.
- **Logo XEM Tahan Kuantum** — tampilan modern gelap obsidian/emas/teal dengan logo XEM bergerak halus (mengapung tanpa berputar) dan keterangan **Tahan Kuantum**.

---

## Kelebihan NEM (XEM) dibanding XRP dan XLM

Ketiga jaringan — **NEM (XEM)**, **Ripple (XRP)**, dan **Stellar (XLM)** — sama-sama dirancang agar cepat dan hemat biaya tanpa *mining* Proof-of-Work berat. Namun, **NEM (XEM)** memiliki beberapa keunggulan arsitektural yang khas dibanding XRP dan XLM:

### 1. Konsensus Proof-of-Importance (PoI) & Harvesting
- **XEM** menggunakan **Proof-of-Importance (PoI)** yang mempertimbangkan saldo *vested*, jumlah transaksi, dan partisipasi jaringan. Pemilik saldo yang memenuhi syarat dapat melakukan **harvesting** (termasuk *delegated harvesting* dengan aman) untuk ikut memvalidasi blok dan memperoleh biaya transaksi.
- **XRP** bergantung pada daftar validator terpercaya (*Unique Node List / UNL*), sementara **XLM** menggunakan *Stellar Consensus Protocol (SCP)* dengan *quorum slices*. Keduanya sangat cepat untuk penyelesaian pembayaran, tetapi tidak memberikan mekanisme *harvesting* imbalan langsung bagi pengguna umum seperti PoI pada NEM.

### 2. Multisig On-Chain Bawaan (*Native Multisig*)
- Pada **NEM**, fitur **akun multisig** (misalnya persetujuan `2-dari-3` atau `3-dari-5` penanda tangan) sudah tertanam langsung di level protokol inti tanpa perlu menulis atau mengaudit *smart contract* tambahan.
- Desain ini membuat pengelolaan dana organisasi, brankas bersama (*vault*), dan perlindungan keamanan dompet jauh lebih sederhana dan minim risiko bug kontrak.

### 3. Namespace & Mosaic di Level Protokol
- **NEM** menyediakan **Namespaces** (identitas nama unik mirip domain untuk bisnis/proyek) dan **Mosaics** (aset/token digital yang dapat diatur jumlah pasokan, sifat dapat dipindah-tangan, pajak/levy, dan deskripsi).
- Semuanya dikelola lewat transaksi terstruktur langsung di jaringan, sehingga developer maupun pelaku usaha dapat menerbitkan aset representasi poin, sertifikat, atau token komunitas secara rapi.

### 4. Sistem Reputasi Node *Eigentrust++*
- **NEM** menyertakan algoritma **Eigentrust++** untuk menilai reputasi dan perilaku setiap node secara otomatis dalam jaringan *peer-to-peer*, membantu mendeteksi serta mengisolasi node yang berperilaku buruk atau tidak sinkron.

### 5. Dukungan Pesan Terenkripsi Langsung dalam Transaksi
- Setiap transaksi transfer **XEM** mendukung penyertaan **pesan teks biasa maupun pesan terenkripsi** secara bawaan di payload transaksi. Ini mempermudah pencatatan nomor invoice, referensi pembayaran, atau memo privat antar dua dompet tanpa layanan perantara.

### 6. Pendekatan API & Kemudahan Integrasi Aplikasi
- Node **NEM NIS1** mengekspos **REST API JSON** yang lugas (`port 7890` / `7891`), memudahkan integrasi dengan aplikasi web, explorer, sistem kasir, atau backend perusahaan tanpa ketergantungan pada *bytecode* kontrak yang kompleks.

### Ringkasan Perbandingan

| Aspek | NEM (XEM) | Ripple (XRP) | Stellar (XLM) |
| :--- | :--- | :--- | :--- |
| **Fokus Utama** | Ekosistem bisnis, aset kustom (*Mosaic*), *smart asset* | Pembayaran lintas batas perbankan & institusi | Remitansi cepat, pembayaran mikro & *stablecoin* |
| **Mekanisme Konsensus** | Proof-of-Importance (PoI) | Ripple Protocol Consensus (UNL) | Stellar Consensus Protocol (SCP) |
| **Partisipasi Imbalan Pengguna** | Ya, lewat *harvesting* biaya blok | Tidak (validator tidak menerima *block reward*) | Tidak |
| **Multisig & Aset Kustom** | Bawaan protokol (*Native Multisig, Namespace, Mosaic*) | Tersedia di ledger (fokus pembayaran & *issued assets*) | Tersedia di ledger (multi-sig & *anchored assets*) |
| **Reputasi Node P2P** | *Eigentrust++* bawaan | Kurasi daftar validator (UNL) | *Quorum slices* berbasis kepercayaan |
| **Pesan Transaksi** | Teks biasa & terenkripsi bawaan | *Destination Tag* & memo | Memo teks / hash / ID |

> **Catatan objektif:** XRP dan XLM unggul dalam kematangan likuiditas institusional, adopsi perbankan/remitansi global, serta finalitas transaksi yang sangat cepat (~3–5 detik). Di sisi lain, keunggulan XEM terletak pada rancangan fitur *smart asset* bawaan protokol (PoI + *harvesting*, *native multisig*, *namespace/mosaic*, *Eigentrust++*, dan pesan terenkripsi) yang mempermudah kebutuhan keamanan brankas, identitas aset, dan integrasi aplikasi bisnis. Ekosistem NEM juga memiliki catatan evolusi menuju jaringan penerusnya (**Symbol / XYM**) untuk peningkatan performa modern dan kesiapan keamanan jangka panjang.

---

## Menjalankan secara Lokal

```bash
npm install
npm run dev
```

Build produksi (statis untuk GitHub Pages):

```bash
npm run build
```

Variabel lingkungan opsional (`.env`):

- `NEM_NODE_URL` — URL node publik NEM NIS1 kustom.
- `COFFEE_XEM_ADDRESS` — Alamat dompet XEM yang ditampilkan pada kolom **Traktir Kopi**.
