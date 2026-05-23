# EmailNih

Layanan email sementara (disposable / temporary mail) yang berjalan **100% di Cloudflare** untuk domain **`emailnih.net`**.

- **Cloudflare Workers** menjalankan UI + API.
- **Cloudflare Email Routing** menerima email masuk dan meneruskannya ke Worker.
- **Cloudflare D1** menyimpan inbox + pesan.
- **Cloudflare KV** untuk rate-limit ringan & token (opsional).
- **Cron Trigger** otomatis menghapus inbox/pesan kedaluwarsa.

> Catatan: ini bukan _clone_ kode dari emailqu.com. Ini implementasi orisinal yang menyediakan fungsi serupa untuk domain Anda sendiri.

## Fitur

- Generate alamat acak (`adjective.noun.xxxx@emailnih.net`) atau pilih sendiri.
- Auto-refresh kotak masuk tiap 8 detik.
- Lihat email HTML (di-sandbox) atau plain text.
- Lampiran ditampilkan metadata-nya (nama, ukuran, tipe).
- Dark mode + light mode + auto.
- Bahasa Indonesia & English (toggle).
- Mobile responsive.
- Token bearer di `localStorage` agar bisa dibuka kembali sampai inbox kedaluwarsa.
- Auto cleanup setiap 30 menit via cron.

## Stack file

```
clone-mail/
├── wrangler.toml          # konfigurasi Cloudflare
├── package.json
├── tsconfig.json
├── migrations/
│   └── 0001_init.sql      # skema D1
├── src/
│   ├── index.ts           # entry Worker (fetch / email / scheduled)
│   ├── api.ts             # endpoint JSON /api/*
│   ├── email.ts           # handler Email Routing
│   ├── db.ts              # helper query D1
│   ├── utils.ts           # helper umum + sanitiser HTML
│   └── types.ts
└── public/                # statis (HTML/CSS/JS) di-bind via [assets]
    ├── index.html
    ├── styles.css
    ├── app.js
    ├── favicon.svg
    ├── manifest.webmanifest
    └── robots.txt
```

## Quickstart deploy

Lihat [`DEPLOY.md`](./DEPLOY.md) untuk panduan langkah-demi-langkah lengkap dengan setting MX dan Email Routing.

Ringkas:

```bash
npm install
npx wrangler login
npx wrangler d1 create emailnih-db        # salin database_id ke wrangler.toml
npx wrangler kv namespace create emailnih-kv  # salin id ke wrangler.toml
npm run db:migrate:remote
npx wrangler secret put ADMIN_TOKEN       # untuk akses /admin
npm run deploy
```

Lalu di Cloudflare dashboard:

1. **Websites → emailnih.net → DNS**: tambah record sesuai [`DEPLOY.md`](./DEPLOY.md).
2. **Email → Email Routing → Enable** dan biarkan Cloudflare menambahkan MX record otomatis.
3. **Email Routing → Routes → Catch-all**: pilih action **Send to a Worker → emailnih**.
4. **Workers & Pages → emailnih → Settings → Triggers → Custom Domains**: tambah `emailnih.net` dan `www.emailnih.net`.

Selesai. Buka `https://emailnih.net`. Admin panel tersedia di `https://emailnih.net/admin`.

## Admin panel

Akses di `https://emailnih.net/admin` (login pakai `ADMIN_TOKEN`).

Fitur:
- **Overview**: counter aktif, baru 24 jam, dan breakdown per-domain.
- **Domains**: tambah / hapus / aktifkan / nonaktifkan domain. Tidak perlu redeploy.
- **Inboxes**: cari, filter per domain, force-delete inbox apa pun.
- **Tools**: tombol manual cleanup, info konfigurasi.

### Menambah domain baru (multi-domain)

1. Di Cloudflare dashboard, **Add Site** untuk domain baru → ganti nameserver di registrar → tunggu Active.
2. **Email → Email Routing → Get started** untuk domain baru itu (MX otomatis ditambahkan).
3. **Email Routing → Routes → Catch-all → Send to a Worker → `emailnih`**.
4. Buka `https://emailnih.net/admin` → tab **Domains** → **Tambah domain** → masukkan domain baru.
5. Selesai. User bisa langsung pilih domain itu di dropdown saat bikin alamat.

> Catatan: Setelah langkah 1-3 selesai, domain ada di Cloudflare account yang sama dengan Worker. Step 4 cuma bilang ke aplikasi "domain ini boleh dipakai".

## Endpoint API (ringkas)

| Method | Path | Auth | Kegunaan |
|--------|------|------|----------|
| GET    | `/api/config`             | -      | Domain yang didukung, TTL, dsb |
| POST   | `/api/inboxes`            | -      | Buat inbox baru (`{local?, domain?}`) |
| GET    | `/api/inbox`              | Bearer | Detail inbox milik token |
| POST   | `/api/inbox/refresh`      | Bearer | Perpanjang masa berlaku |
| DELETE | `/api/inbox`              | Bearer | Hapus inbox + pesannya |
| GET    | `/api/messages`           | Bearer | List pesan (metadata) |
| GET    | `/api/messages/:id`       | Bearer | Detail pesan (text + html) |
| DELETE | `/api/messages/:id`       | Bearer | Hapus satu pesan |
| GET    | `/api/stats`              | -      | Statistik publik |
| POST   | `/api/admin/login`        | -      | Validasi admin token |
| GET    | `/api/admin/me`           | Admin  | Cek token admin masih valid |
| GET    | `/api/admin/stats`        | Admin  | Statistik lengkap + per-domain |
| GET    | `/api/admin/domains`      | Admin  | Daftar domain |
| POST   | `/api/admin/domains`      | Admin  | Tambah domain (`{domain, note?, enabled?}`) |
| PATCH  | `/api/admin/domains/:d`   | Admin  | Update enabled / note |
| DELETE | `/api/admin/domains/:d`   | Admin  | Hapus domain (`?cascade=1` untuk cascade) |
| GET    | `/api/admin/inboxes`      | Admin  | List inbox (q, domain, limit, offset) |
| DELETE | `/api/admin/inboxes/:addr`| Admin  | Force delete inbox |
| POST   | `/api/admin/cleanup`      | Admin  | Jalankan cleanup expired sekarang |

`Bearer` = token user dari `POST /api/inboxes`. `Admin` = `Authorization: Bearer <ADMIN_TOKEN>`.

## Konfigurasi (wrangler.toml `[vars]`)

| Var | Default | Keterangan |
|-----|---------|------------|
| `DOMAIN` | `emailnih.net` | Domain utama |
| `SUPPORTED_DOMAINS` | `emailnih.net` | Daftar domain dipisahkan koma |
| `MESSAGE_TTL_HOURS` | `24` | Pesan dihapus setelah X jam |
| `INBOX_TTL_HOURS` | `24` | Inbox dihapus setelah X jam |
| `MAX_MESSAGES_PER_INBOX` | `50` | Cap pesan per inbox |
| `MAX_MESSAGE_SIZE_BYTES` | `1048576` | 1 MB per email |
| `SITE_NAME` | `EmailNih` | Nama brand |
| `DEFAULT_LANG` | `id` | `id` atau `en` |

## Pengembangan lokal

```bash
npm install
npm run db:migrate:local
npm run dev
```

`wrangler dev` akan menjalankan Worker + assets di `http://localhost:8787`. Untuk simulasi email masuk gunakan
[`wrangler dev --test-scheduled`](https://developers.cloudflare.com/workers/runtime-apis/handlers/email/) atau kirim email
asli setelah deploy.

## Lisensi

MIT.
