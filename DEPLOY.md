# Panduan Deploy `emailnih.net` ke Cloudflare

Panduan ini memandu kamu dari **domain kosong** sampai **service jalan di `https://emailnih.net`** dengan email masuk tersimpan otomatis.

## Prasyarat

1. Domain `emailnih.net` sudah aktif (sudah dibeli) dan **nameserver-nya menunjuk ke Cloudflare** (atau zone-nya ada di Cloudflare).
2. Akun Cloudflare (gratis cukup).
3. Node.js 18+ dan `npm`.

> Kalau nameserver belum di Cloudflare: di dashboard Cloudflare → **Add a site** → masukkan `emailnih.net` → pilih plan Free → ikuti instruksi mengganti nameserver di registrar (Namecheap / Niagahoster / dst). Tunggu sampai status zone jadi **Active**.

---

## 1. Clone & install dependencies

```bash
git clone https://github.com/<user>/clone-mail.git
cd clone-mail
npm install
```

## 2. Login ke Cloudflare via Wrangler

```bash
npx wrangler login
```

Browser akan terbuka, klik authorize.

## 3. Buat D1 database

```bash
npx wrangler d1 create emailnih-db
```

Output akan seperti:

```
[[d1_databases]]
binding = "DB"
database_name = "emailnih-db"
database_id = "5b4e9e63-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Salin `database_id` ke `wrangler.toml` (gantikan `REPLACE_WITH_DATABASE_ID`).

## 4. Buat KV namespace

```bash
npx wrangler kv namespace create emailnih-kv
```

Salin `id` ke `wrangler.toml` (gantikan `REPLACE_WITH_KV_NAMESPACE_ID`).

## 5. Jalankan migration

```bash
npm run db:migrate:remote
```

Verifikasi:

```bash
npm run db:console:remote
# harus menampilkan COUNT(*) = 0
```

## 6. Deploy Worker pertama kali

```bash
npm run deploy
```

Wrangler akan output URL `*.workers.dev` (mis. `https://emailnih.<account>.workers.dev`). Coba buka, UI sudah jalan tapi belum bisa terima email karena DNS / Email Routing belum disambungkan.

## 7. Aktifkan Custom Domain di Worker

Cloudflare dashboard → **Workers & Pages → emailnih → Settings → Domains & Routes → Add → Custom Domain**:

- Tambah `emailnih.net`
- Tambah `www.emailnih.net`

Cloudflare akan **otomatis** membuat DNS record `AAAA` / `CNAME` proxied yang dibutuhkan. Setelah hijau (biasanya < 1 menit), `https://emailnih.net` sudah serve UI.

## 8. Aktifkan Email Routing

1. Cloudflare dashboard → **emailnih.net → Email → Email Routing → Get started**.
2. Cloudflare otomatis menambahkan record berikut ke zone DNS kamu — **biarkan saja**, jangan diubah:
   ```
   Type   Name              Content                                 Priority   Proxy
   MX     emailnih.net      route1.mx.cloudflare.net                 13         DNS only
   MX     emailnih.net      route2.mx.cloudflare.net                 86         DNS only
   MX     emailnih.net      route3.mx.cloudflare.net                 24         DNS only
   TXT    emailnih.net      "v=spf1 include:_spf.mx.cloudflare.net ~all"
   ```
3. Verifikasi di tab **DNS records** bahwa ketiga MX di atas dan TXT SPF muncul. Kalau kamu sudah punya record SPF lain, **gabungkan** menjadi satu (contoh):
   ```
   v=spf1 include:_spf.mx.cloudflare.net include:_spf.google.com ~all
   ```

## 9. Tambahkan DKIM & DMARC (sangat disarankan)

Email Routing **Cloudflare hanya menerima** (inbound). Karena kita tidak mengirim email, kamu cukup tambahkan DMARC supaya domain tidak dimanfaatkan untuk spoofing:

DNS → Add record:

| Type | Name                  | Content                                          | TTL |
|------|-----------------------|--------------------------------------------------|-----|
| TXT  | `_dmarc.emailnih.net` | `v=DMARC1; p=reject; rua=mailto:abuse@emailnih.net; adkim=s; aspf=s` | Auto |

Dan record null-MX untuk subdomain yang **tidak boleh** terima mail (opsional best-practice):

| Type | Name              | Content | Priority |
|------|-------------------|---------|----------|
| MX   | `*.emailnih.net`  | `.`     | 0        |

> `MX .` (hanya titik) artinya "domain ini tidak menerima email".

## 10. Sambungkan Email Routing ke Worker

Email → Email Routing → **Routes** tab → **Catch-all address** (di paling bawah):

- Action: **Send to a Worker**
- Destination Worker: pilih `emailnih`
- Klik **Save**.

> Pastikan toggle **Catch-all address** di posisi **Enabled**.

Cloudflare akan menampilkan banner verifikasi: status harus **Active**. Kalau perlu, klik **Verify** lagi.

## 11. Tes ujung-ke-ujung

1. Buka `https://emailnih.net`.
2. UI akan otomatis generate alamat, mis. `swift.tiger.7k3p@emailnih.net`.
3. Salin alamat itu, lalu kirim email dari Gmail / Yahoo / Outlook ke alamat tersebut.
4. Dalam 5–15 detik kotak masuk akan menampilkan email tersebut.

## 12. Set secret (admin token)

```bash
npx wrangler secret put ADMIN_TOKEN
# masukkan token panjang & acak (mis. dari `openssl rand -hex 32`)

npx wrangler secret put TURNSTILE_SECRET
# kalau mau pasang Cloudflare Turnstile sebagai anti-bot
```

`ADMIN_TOKEN` dipakai untuk login ke `/admin`. Kalau belum di-set, semua endpoint admin akan return `503 admin_disabled`.

## 13. Tambah domain baru via admin (multi-domain)

Sekarang kamu bisa tambah domain baru tanpa redeploy:

1. Tambah domain baru ke Cloudflare account yang sama (Add Site → ubah nameserver).
2. Enable Email Routing untuk domain baru tersebut.
3. Routes → Catch-all → Send to a Worker → `emailnih`.
4. Buka `https://emailnih.net/admin` → tab **Domains** → **Tambah domain** → masukkan domain baru → centang "Aktifkan langsung".
5. Selesai. Domain baru otomatis muncul di dropdown user.

Untuk menonaktifkan sementara: toggle switch di kolom Status. Untuk hapus permanen: tombol **Hapus** (cascade akan ikut menghapus inbox dan pesan).

## 14. Auto cleanup

Sudah aktif default lewat cron `*/30 * * * *` (setiap 30 menit). Tidak perlu konfigurasi manual. Bisa juga di-trigger manual dari **Admin → Tools → Jalankan cleanup**.

## Troubleshooting

| Gejala | Kemungkinan penyebab | Solusi |
|--------|----------------------|--------|
| Email tidak masuk | Catch-all belum **Send to a Worker** | Set ulang di tab Routes |
| Banner "Mailbox does not exist" pada pengirim | Inbox belum dibuat di UI | Buka site dulu untuk generate alamat |
| `Domain not handled` | `SUPPORTED_DOMAINS` salah | Edit `wrangler.toml`, redeploy |
| `Could not parse message` | Email payload aneh | Lihat `wrangler tail` untuk log |
| TLS / sertifikat error | Custom Domain belum hijau | Tunggu, atau hapus & tambah ulang Custom Domain |

`wrangler tail` di terminal saat ngetes:

```bash
npm run tail
```

## Hasil DNS akhir (referensi)

Setelah semua langkah di atas, DNS zone `emailnih.net` di Cloudflare akan mirip:

```
Type   Name                Content                                            Proxy
A/AAAA emailnih.net        (otomatis dari Custom Domain Worker)                Proxied
CNAME  www                 emailnih.net                                        Proxied
MX     emailnih.net        route1.mx.cloudflare.net  (priority 13)             DNS only
MX     emailnih.net        route2.mx.cloudflare.net  (priority 86)             DNS only
MX     emailnih.net        route3.mx.cloudflare.net  (priority 24)             DNS only
TXT    emailnih.net        "v=spf1 include:_spf.mx.cloudflare.net ~all"
TXT    _dmarc              "v=DMARC1; p=reject; rua=mailto:abuse@emailnih.net; adkim=s; aspf=s"
MX     *                   .  (priority 0)   -> menolak mail ke subdomain
```

Semua selesai.
