# Radiusaha

Cek persaingan sebelum buka usaha.

Platform analisis kompetitor dan skor peluang bisnis berbasis lokasi (IT Competition 2026 — Cabang Web Development).

Angka skor dihitung secara deterministik dari data OpenStreetMap (Overpass API) dan rumus permintaan-persaingan di `src/lib/scoring/`. AI (Groq dengan cadangan Gemini) hanya menarasikan JSON hasil hitungan tersebut.

## Teknologi

- **Framework:** Next.js (App Router) + TypeScript strict + Tailwind CSS
- **Database & Cache:** Supabase PostgreSQL (akses server-only via service role key, RLS aktif tanpa policy publik)
- **Data Spasial:** Overpass API (rotasi 3 server + cache 7 hari + snapshot demo) & Nominatim
- **AI:** Groq SDK (`qwen/qwen3.8-27b`) dengan fallback `@google/genai` (`gemini-3.5-flash-lite`) + validasi Zod
- **Testing & Kualitas:** Vitest, ESLint, Prettier, GitHub Actions

## Struktur Penting

- `src/lib/scoring/` — Modul rumus skor murni (tanpa dependensi framework, siap dipanggil skrip kalibrasi `scripts/calibrate.ts`)
- `src/lib/finance/breakEven.ts` — Modul kalkulasi simulasi balik modal (break-even)
- `src/lib/osm/` — Klien Overpass (rotasi server), Nominatim (rate limit 1 req/detik), dan pembaca snapshot demo
- `src/lib/ai/advisor.ts` — Klien Groq -> Gemini dengan validasi skema Zod
- `src/app/api/` — Endpoint backend (`docs/API.md`)
- `supabase/migrations/` — Skema SQL tabel `overpass_cache`, `reports`, `manual_competitors`, `ai_usage`
- `data/izin-usaha.json` — Daftar persyaratan izin usaha per kategori dari sumber resmi pemerintah
- `data/snapshots/` — Snapshot JSON Overpass nyata sebagai cadangan terakhir

## Instalasi Lokal

1. **Install dependensi:**

   ```bash
   npm install
   ```

2. **Siapkan environment variables:**
   Salin `.env.example` menjadi `.env.local` dan isi semua nilai:

   ```bash
   cp .env.example .env.local
   ```

   Variabel wajib:
   - `SUPABASE_URL`: URL proyek Supabase
   - `SUPABASE_SERVICE_ROLE_KEY`: Service role key Supabase (hanya di server)
   - `GROQ_API_KEY`: API key Groq
   - `GEMINI_API_KEY`: API key Gemini (cadangan)
   - `CRON_SECRET`: Token rahasia untuk `/api/cron/keepalive`
   - `IP_HASH_SALT`: Salt acak untuk hashing IP pada `ai_usage`

3. **Jalankan migrasi Supabase:**
   Jalankan isi file `supabase/migrations/202612040001_init.sql` melalui Supabase SQL Editor atau CLI:

   ```bash
   supabase db push
   ```

4. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```

## Perintah Pengujian & Cek Kualitas

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

Dokumentasi lengkap setiap endpoint tersedia di `docs/API.md`.
