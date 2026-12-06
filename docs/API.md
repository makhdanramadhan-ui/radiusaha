# Dokumentasi API Radiusaha

Semua endpoint berada di bawah `/api/...` dan berjalan di server (Next.js Route Handlers). Validasi input menggunakan Zod.

## 1. Pencarian Alamat (Nominatim)

- **Endpoint:** `GET /api/geocode`
- **Query Params:**
  - `q` (string, wajib, 2–120 karakter): nama jalan, kecamatan, atau kota di Indonesia.
  - `limit` (number, opsional, 1–10, default `5`).
- **Response `200`:**
  ```json
  {
    "results": [
      {
        "placeId": 123456,
        "displayName": "Lohbener, Indramayu, Jawa Barat, Indonesia",
        "lat": -6.4086,
        "lng": 108.282,
        "type": "administrative"
      }
    ]
  }
  ```

## 2. Analisis Lokasi

- **Endpoint:** `POST /api/analyze`
- **Body:**
  ```json
  {
    "lat": -6.4086,
    "lng": 108.282,
    "radiusKm": 1,
    "address": "Jl. Raya Lohbener, Indramayu",
    "businessPlan": {
      "jenis": "Fotokopi / ATK",
      "modal": 15000000,
      "target": "Mahasiswa"
    }
  }
  ```
  `radiusKm` hanya menerima `0.5`, `1`, atau `2`. `address` dan `businessPlan` opsional.
- **Response `201`:**
  ```json
  {
    "reportId": "a1b2c3d4e5f60718",
    "dataSource": "overpass",
    "snapshotName": null,
    "scores": {
      "point": { "lat": -6.4086, "lng": 108.282 },
      "radiusKm": 1,
      "confidence": {
        "level": "Rendah",
        "totalBusinesses": 2,
        "scaledCount": 2
      },
      "totalBusinesses": 2,
      "categories": [
        {
          "category": "kuliner",
          "name": "Kuliner",
          "demand": 0,
          "supply": 1.48,
          "ratio": 0,
          "calibrationK": null,
          "score": null,
          "label": null,
          "competitorCount": 2,
          "manualCompetitorCount": 0,
          "densityPerKm2": 0.64,
          "sharePct": 100,
          "factors": []
        }
      ],
      "competitors": [],
      "demandPoints": []
    }
  }
  ```
  `dataSource` bernilai `"cache"`, `"overpass"`, atau `"snapshot"`. Jika `data/calibration.json` belum ada atau kunci kategori belum terisi, `score` dan `label` bernilai `null`.
- **Response `422`:** `{ "error": "Lokasi di luar wilayah Indonesia" }` jika koordinat berada di luar batas Indonesia (lat `-11..6`, lng `95..141`).

## 3. Ambil Laporan

- **Endpoint:** `GET /api/reports/[id]`
- **Response `200`:**
  ```json
  {
    "report": {
      "id": "a1b2c3d4e5f60718",
      "lat": -6.4086,
      "lng": 108.282,
      "radiusKm": 1,
      "address": "Jl. Raya Lohbener, Indramayu",
      "scores": {},
      "businessPlan": {},
      "aiAdvice": null,
      "createdAt": "2026-12-04T05:40:00.000Z"
    },
    "manualCompetitors": []
  }
  ```
- **Response `404`:** `{ "error": "Laporan tidak ditemukan" }`

## 4. Kompetitor Manual

### List Kompetitor Manual

- **Endpoint:** `GET /api/reports/[id]/competitors`
- **Response `200`:** `{ "manualCompetitors": [...] }`

### Tambah Kompetitor Manual (Otomatis Hitung Ulang Skor)

- **Endpoint:** `POST /api/reports/[id]/competitors`
- **Body:**
  ```json
  {
    "category": "kafe",
    "lat": -6.409,
    "lng": 108.281,
    "name": "Kedai Kopi Lohbener"
  }
  ```
  `category` harus salah satu dari: `kuliner`, `kafe`, `minimarket`, `laundry`, `fotokopi`, `apotek`, `barbershop`, `bengkel`.
- **Response `201`:** `{ "competitor": {...}, "scores": {...} }`
- **Response `422`:** `{ "error": "Lokasi di luar wilayah Indonesia" }` jika koordinat berada di luar batas Indonesia (lat `-11..6`, lng `95..141`).

### Hapus Kompetitor Manual (Otomatis Hitung Ulang Skor)

- **Endpoint:** `DELETE /api/reports/[id]/competitors/[competitorId]`
- **Response `200`:** `{ "deletedId": "...", "scores": {...} }`

## 5. Saran AI Business Advisor

- **Endpoint:** `POST /api/reports/[id]/advice`
- **Body (opsional):**
  ```json
  {
    "jenis": "Fotokopi / ATK",
    "modal": 15000000,
    "target": "Mahasiswa",
    "simulasi": {
      "modalAwal": 15000000,
      "hargaJual": 20000,
      "hppPerUnit": 8000,
      "biayaBulanan": 3000000,
      "penjualanPerHari": 25,
      "hariBukaPerBulan": 26
    }
  }
  ```
- **Perilaku:**
  - Jika `simulasi` disertakan, server menghitung `computeBreakEven(simulasi)` dan menyertakan hasilnya ke JSON input AI, serta melewati pembacaan/penulisan cache `ai_advice` agar hasil tetap sesuai dengan skenario simulasi tersebut.
  - Jika `simulasi` tidak disertakan dan `ai_advice` sudah tersimpan di laporan dengan `business_plan` yang sama, langsung mengembalikan hasil tersimpan (`cached: true`) tanpa memanggil AI atau mengurangi kuota.
  - Rate limit per IP hash: default 10 permintaan/jam (`ai_usage`). Jika melebihi, mengembalikan `429`.
  - Mencoba Groq terlebih dahulu (`qwen/qwen3.8-27b`), lalu fallback ke Gemini (`gemini-3.5-flash-lite`). Jika keduanya gagal, mengembalikan `200` dengan `available: false` agar skor tetap tampil.
- **Response `200` (berhasil):**
  ```json
  {
    "available": true,
    "provider": "groq",
    "cached": false,
    "advice": {
      "kelebihan": ["..."],
      "risiko": ["..."],
      "strategi": ["..."]
    }
  }
  ```

## 6. Simulasi Balik Modal (Break-Even)

- **Endpoint:** `POST /api/simulate`
- **Body:**
  ```json
  {
    "modalAwal": 15000000,
    "hargaJual": 20000,
    "hppPerUnit": 8000,
    "biayaBulanan": 3000000,
    "penjualanPerHari": 25,
    "hariBukaPerBulan": 26
  }
  ```
  `hariBukaPerBulan` opsional (1–31, default `26`).
- **Response `200`:**
  ```json
  {
    "labaKotorPerUnit": 12000,
    "unitPerBulan": 650,
    "omzetBulanan": 13000000,
    "labaBersihBulanan": 4800000,
    "bepBulan": 3.2,
    "unitImpasPerBulan": 250,
    "status": "untung"
  }
  ```
  `bepBulan` bernilai `null` jika `labaBersihBulanan <= 0`; `unitImpasPerBulan` bernilai `null` jika `labaKotorPerUnit <= 0`; `status` bernilai `"untung"`, `"impas"`, atau `"rugi"`.
- **Response `400`:** `{ "error": "Input tidak valid", "details": [...] }` jika input tidak memenuhi skema.

## 7. Daftar Perizinan Usaha

- **Endpoint:** `GET /api/permits?kategori=<id>`
- **Query Params:**
  - `kategori` (wajib): salah satu dari `kuliner`, `kafe`, `minimarket`, `laundry`, `fotokopi`, `apotek`, `barbershop`, `bengkel`.
- **Response `200`:**
  ```json
  {
    "kategori": "kafe",
    "items": [
      {
        "nama": "Nomor Induk Berusaha (NIB)",
        "instansi": "Kementerian Investasi/BKPM (OSS-RBA)",
        "wajib": true,
        "keterangan": "Identitas berusaha resmi yang sekaligus mencakup SPPL untuk usaha berisiko rendah.",
        "sumber": "https://oss.go.id",
        "diverifikasiPada": "2026-12-06"
      }
    ]
  }
  ```
- **Response `404`:** `{ "error": "Kategori izin tidak ditemukan" }` jika kategori tidak dikenal.

## 8. Cron Keepalive & Pembersih Cache

- **Endpoint:** `GET /api/cron/keepalive`
- **Header Wajib:** `Authorization: Bearer <CRON_SECRET>`
- **Response `200`:** `{ "ok": true, "deletedExpiredCache": 0, "timestamp": "..." }`
- **Response `401`:** `{ "error": "Unauthorized" }`
