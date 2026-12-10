# MyUang

Aplikasi demo pengelolaan uang saku keluarga menggunakan React, API Node.js, dan SQLite. Dompet simulasi mendukung kirim uang saku serta bayar lewat QR buatan MyUang. Pencatatan dan perencanaan uang sehari-hari tersedia dari menu aplikasi.

## Menjalankan

### Akses admin untuk isi saldo demo

Jalankan aplikasi lalu pilih **Buat akun keluarga** untuk mendaftarkan akun orang tua pribadi. Dari folder `project/`, beri akses admin ke username yang baru didaftarkan. Contoh berikut memakai username `operator_demo` dan database bawaan `start:demo`.

```powershell
npm.cmd run admin:grant -- operator_demo
```

Jika memakai `npm start` atau `npm run dev`, atur `$env:MYUANG_DB = 'data/myuang.sqlite'` sebelum menjalankan perintah tersebut. Untuk sesi `--fresh`, gunakan lokasi SQLite yang dicetak saat server dimulai.

Muat ulang aplikasi dengan akun tersebut. Buka **Akun → Isi saldo orang tua**, pilih penerima, lalu masukkan nominal. Saldo simulasi bisa langsung digunakan oleh orang tua untuk mengirim uang saku.

### Persiapan Vercel gratis

Untuk prototipe pribadi nonkomersial, siapkan akun Vercel **Hobby**, repositori GitHub pribadi, dan database **Turso Free**. Subdomain `vercel.app` sudah menyediakan HTTPS. Tarif dan kuota dapat dilihat di [Vercel Hobby](https://vercel.com/docs/plans/hobby) dan [Turso Free](https://turso.tech/pricing).

Untuk build frontend, pilih preset **Other**, Node.js **24.x**, perintah **npm run build**, dan output **dist**. Pilih root **project** jika repositori berisi folder proyek ini, atau gunakan root repositori jika isinya langsung dimulai dengan `package.json`. Simpan database lokal, kunci HTTPS di `data/`, dan file `.env` di luar Git.

Backend saat ini menyimpan sesi, saldo, dan pembayaran di file SQLite lokal. Sebelum deploy publik, API perlu dihubungkan ke Vercel Functions dan database persisten, termasuk transaksi isi saldo dan pembayaran QR. Untuk opsi Turso, siapkan URL database dan token akses di environment variables sisi server. Implementasi lokal belum membaca kredensial Turso. Routing juga perlu mengarahkan halaman seperti `/admin` ke aplikasi React dan `/api/*` ke handler API.

### Server lokal

Memerlukan Node.js 24 atau lebih baru.

```powershell
cd project
npm.cmd install
npm.cmd run build
npm.cmd start
```

Komputer: http://localhost:4173. HP: gunakan alamat LAN yang dicetak server, dengan Wi-Fi/hotspot yang sama. Server mendengarkan pada `0.0.0.0:4173`. Aplikasi hanya menayangkan hasil build dari `dist/`; source, arsip, dan database tidak ditayangkan ke browser.

Untuk pengembangan:

```powershell
npm.cmd run dev
```

Perubahan di `src/` dan `shared/` akan dibangun ulang. Muat ulang browser untuk melihat hasilnya. Setelah mengubah kode `server/`, mulai ulang server. Port dapat diubah dengan environment variable `PORT`.

## Demo di dua perangkat

```powershell
cd project
npm.cmd run build
npm.cmd run start:demo -- --fresh
```

- `start:demo` menyimpan data ke `data/myuang-demo.sqlite`. Tambahkan `--fresh` untuk memulai dari keluarga dan saldo contoh dalam file baru di `data/demo-runs/`. File dari sesi sebelumnya tetap bisa diakses melalui `MYUANG_DB` saat menjalankan `npm.cmd start`.
- Di komputer atau iPad, buka alamat LAN server. Masuk sebagai **Ibu Sari** melalui **Akun contoh**, atau pilih **Buat akun keluarga** dan tambahkan akun anak. Dari **Dompet**, kirim Rp100.000, lalu buka **Buat QR Demo** dan buat tagihan Rp15.000.
- Pindai QR dengan kamera bawaan HP dan buka tautannya. Jika belum masuk, gunakan akun anak untuk melanjutkan ke tagihan. Periksa tagihan lalu tekan **Bayar sekarang**. Saldo anak yang dimulai dari Rp0 akan menjadi Rp85.000. Buka **Dompet** di kedua akun untuk melihat riwayat.
- Dari dalam MyUang, buka **Pindai QR** lewat HTTPS tepercaya. Di HP, pemindai membuka kamera belakang dan membaca tagihan saat QR masuk bingkai. Di komputer, pilih **Aktifkan kamera**. QR yang dibuat dari `localhost` juga bisa dibaca di pemindai MyUang.
- `npm.cmd run dev` dan `npm.cmd run start:demo` membuka HTTPS di port 4443 jika `data/lan-https/` berisi `server.pem`, `server-key.pem`, dan `myuang-local-ca.cer` yang masih berlaku dan cocok dengan alamat LAN aktif. Gunakan alamat HTTPS **HP / LAN** dari terminal. Jika port HTTP diatur ke 4443, gunakan port HTTPS 4444.
- Atur `MYUANG_TLS_CERT` dan `MYUANG_TLS_KEY` ke file PEM yang cocok dengan alamat server. Untuk menjalankan HTTP dan HTTPS bersamaan, tambahkan `MYUANG_TLS_PORT`, misalnya `4443`. Atur `MYUANG_TLS_CA` ke sertifikat CA publik dalam format DER. Unduh `/myuang-local-ca.cer` di Android atau pasang `/myuang-local-ca.mobileconfig` lewat Safari di iPhone/iPad. Setelah pemasangan di iPhone/iPad, aktifkan kepercayaan sertifikat di **Pengaturan → Umum → Mengenai → Pengaturan Kepercayaan Sertifikat**.

## Akun demo

| Peran     | Email             | Username | Password |
| --------- | ----------------- | -------- | -------- |
| Orang tua | sari@myuang.demo  | sari     | Demo123! |
| Anak      | raka@myuang.demo  | raka     | Demo123! |
| Anak      | nadia@myuang.demo | nadia    | Demo123! |

Masuk memakai email **atau** username. Tombol akun contoh hanya mengisi form, lalu pengguna menekan Masuk. Untuk pendaftaran prototipe, gunakan data contoh dan password khusus demo. Orang tua dapat menambah akun anak dari Akun keluarga.

## Struktur

```text
project/
  src/
    components/       komponen bersama, layout, dialog, daftar catatan
    context/          sesi, data profil, pembaruan server, status permintaan
    lib/              klien API dan navigasi browser
    pages/            halaman aplikasi
    styles/           token, tampilan, penyesuaian HP
    App.jsx           guard sesi/peran dan pemetaan halaman
    main.jsx          titik masuk React
  server/
    index.js          HTTP server dan penayangan hasil build
    api.js            endpoint autentikasi, profil, akun anak, dan aksi
    database.js       skema SQLite, seed demo, hash password
    domain.js         validasi dan perubahan data uang
  shared/
    money.js          perhitungan uang, tanggal, dan format Rupiah
  tests/              tes domain, API, dan alur antarmuka DOM
  tools/              build dan mode pengembangan
  data/               database lokal (dibuat otomatis, tidak masuk git)
  dist/               aplikasi hasil build (dibuat otomatis)
  docs/               arsitektur dan hasil verifikasi
  archive/
    prototype-v2/     seluruh HTML/kanvas prototipe lama
  index.html          satu shell HTML untuk aplikasi React
  DESIGN.md           arah desain dan alasan pemilihan visual
  package.json
```

Arsip v1/v2 tambahan berada di `../.backup/`. Folder `anti-slop-main/` milik pengguna tetap berada di root workspace sebagai acuan desain. Aplikasi aktif tidak lagi menggunakan satu HTML untuk setiap layar.

## Alur yang berfungsi

- Login, sesi yang tetap ada setelah reload, password terlihat/tersembunyi, ingat perangkat, dan logout.
- Hak akses server: anak hanya profilnya, orang tua seluruh anak dalam keluarga.
- Pembuatan keluarga demo, dompet simulasi, kirim uang saku, **Buat QR Demo**, pindai atau masukkan kode pendek, bukti pembayaran, dan riwayat bersama.
- Catat uang masuk/keluar, kategori, tanggal, nominal cepat, edit, pencarian, filter, pembatalan, serta urungkan pembatalan.
- Uang tercatat, uang kebutuhan, perkiraan jatah harian, alokasi target, dan tabungan tersimpan yang dibedakan.
- Target bisa diubah; alokasi bisa ditambah/dikurangi; tabungan dikonfirmasi setelah uang dipisahkan.
- Simulasi pembelian tanpa perubahan uang, rencana pembelian, dan hasil diskusi orang tua.
- Anggaran kategori, jadwal uang saku, dan konfirmasi penerimaan satu kali per periode.
- Cocokkan uang dengan koreksi selisih; laporan minggu/bulan dan ekspor CSV.
- Peninjauan kebiasaan, kuis, profil anak, dan pembuatan akun anak tambahan.
- Dialog native, navigasi browser, menu HP, serta keadaan loading, kosong, error, dan proses simpan.

## Penyimpanan dan sinkronisasi

Database utama: `data/myuang.sqlite`. Profil, akun, sesi, dan identitas permintaan disimpan di server. Password disimpan sebagai hash scrypt dengan salt. Cookie sesi HttpOnly dan SameSite=Lax; permintaan yang mengubah data memerlukan token CSRF.

Data perangkat lain diperbarui saat jendela aktif kembali atau polling setiap 15 detik. Polling ditunda saat dialog terbuka atau pengguna sedang mengisi form. Versi data mencegah form lama menimpa pembaruan perangkat lain; jika konflik muncul, muat ulang melalui tombol pada pesan error. Identitas permintaan mencegah pengulangan request jaringan membuat catatan dua kali.

Semua akun contoh berbagi satu keluarga demo. Pergantian akun dilakukan lewat logout/login. Data `localStorage` prototipe lama tidak otomatis dimigrasikan. Perangkat harus terhubung ke server komputer yang sama untuk berbagi data.

Server menjalankan HTTP secara default dan mendukung HTTPS dengan sertifikat yang disediakan. Pengujian perangkat fisik dan paket beta iOS, iPadOS, serta Android adalah tahap berikutnya dalam [rencana pengembangan](../PLAN.md).

## Pengujian

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:ui
```

Tes UI menggunakan Happy DOM, API HTTP nyata, dan database SQLite terpisah di memori. Hasilnya bukan pengganti screenshot atau pengujian tata letak pada Chrome/Safari. Rincian tersedia di `docs/VERIFICATION.md`.
