# Arsitektur MyUang

## Antarmuka

React merender satu aplikasi dari `index.html`. Komponen halaman berada di `src/pages/`, komponen bersama di `src/components/`. Navigasi menggunakan History API melalui `src/lib/router.jsx`; Back/Forward browser tetap bekerja dan server mengembalikan shell untuk route aplikasi.

`AppContext` memegang sesi, profil anak aktif, versi data, loading/error, dan status simpan. Form memiliki state sendiri agar input tidak hilang setiap kali angka lain berubah. Dialog memakai elemen `dialog` native, label terhubung ke input, dan tombol proses dinonaktifkan selama pengiriman.

API client menambahkan cookie sesi, token CSRF, batas waktu request, serta pesan kesalahan. Identitas permintaan dibuat di browser; ketika koneksi gagal tanpa jawaban server, percobaan ulang pada aksi yang sama memakai identitas yang sama.

## Server

Node HTTP server memisahkan endpoint `/api/` dari aset aplikasi di `dist/`. Hanya hasil build yang ditayangkan. Data, source, arsip desain, dan file database tidak memiliki route publik.

SQLite menyimpan akun, sesi, profil keluarga, dan identitas command. Profil menyimpan catatan uang serta pengaturan dalam satu dokumen JSON dengan nomor versi. Ini memudahkan transaksi atomik pada demo berukuran kecil, sekaligus menjaga batas modul domain. Skema ini belum dimaksudkan untuk analitik jutaan catatan; pemisahan tabel catatan menjadi langkah berikutnya jika skala membutuhkan.

`BEGIN IMMEDIATE` membatasi satu penulis. Server membandingkan versi form, memeriksa identitas command yang pernah diproses, menjalankan validasi domain, lalu menyimpan perubahan dan command pada transaksi yang sama. Kegagalan menjalankan rollback.

## Uang dan catatan

Uang tercatat = uang awal + pemasukan − pengeluaran − konfirmasi tabungan + koreksi bertanda. Alokasi target merupakan bagian dari uang tersebut, bukan tabungan tambahan.

Konfirmasi tabungan mengurangi uang tersedia serta alokasi dan menambah progres tersimpan sekali. Pembatalan menggunakan `voidedAt`; catatan tidak dihapus fisik. Pengembalian satu catatan memulihkan dampaknya tanpa mengembalikan seluruh database ke snapshot lama.

Simulasi rencana pembelian, diskusi, anggaran, dan jadwal tidak mengubah catatan uang. Penerimaan uang saku nyata membutuhkan konfirmasi eksplisit dan tanggal periodenya hanya boleh dicatat sekali. Koreksi selisih terpisah dari pendapatan dan pengeluaran.

## Dompet simulasi

Pendaftaran menambah satu keluarga, akun orang tua, dan dompet dengan Rp250.000 simulasi. Akun anak baru dimulai dari Rp0. Saat database lama dibuka, skema menyiapkan dompet untuk akun yang sudah ada. Perintah `npm run start:demo -- --fresh` memakai file SQLite baru yang berisi keluarga contoh.

`demo_wallets` menyimpan saldo dan alokasi demo, `demo_invoices` menyimpan tagihan kantin, dan `demo_transactions` menyimpan debit serta kredit dalam satu baris dengan referensi bersama. Saldo kedua dompet diperbarui bersama riwayat dalam transaksi SQLite. Identitas permintaan dibatasi per akun dan tagihan hanya dapat muncul pada satu transaksi. Server menentukan merchant serta nominal dari kode tagihan yang cocok dengan keluarga akun pemindai.

Halaman anak memindai gambar QR secara lokal. Browser memakai HTTPS untuk akses kamera langsung dari HP di jaringan lokal. Foto QR dan kode pendek tersedia untuk demo di HTTP LAN. API memakai sesi dan CSRF yang sama dengan pencatatan uang. Saat TLS diaktifkan langsung di Node, cookie sesi juga memakai atribut `Secure`.

## Autentikasi dan peran

Email/username cocok tanpa membedakan huruf besar-kecil. Password menggunakan scrypt dengan salt acak. Token sesi acak disimpan sebagai hash pada SQLite, dengan cookie HttpOnly dan SameSite=Lax. CSRF diperiksa untuk setiap perubahan setelah login; origin berbeda ditolak. Percobaan login gagal dibatasi pada proses server demo.

Anak hanya bisa membaca/mengubah profilnya. Pengaturan anggaran, jadwal, diskusi, dan pembuatan akun anak memerlukan peran orang tua. Menyembunyikan menu bukan pengganti pemeriksaan akses server.

## Data antarperangkat

HP dan komputer membaca database yang sama melalui server LAN. Data dimuat ulang saat jendela aktif atau setiap 15 detik. Polling tidak mengganggu dialog atau field yang sedang aktif. Respons refresh lama diabaikan jika proses perubahan baru sudah dimulai.

Konflik versi ditampilkan sebagai error dengan tombol memuat ulang data. Form tidak diam-diam menimpa perubahan perangkat lain.

## Batas demo

Ini aplikasi web responsif yang berjalan di browser, belum APK/IPA. Akun contoh sengaja dipublikasikan pada halaman masuk. Penggunaan LAN masih HTTP; layanan publik memerlukan pengaturan deployment, HTTPS, kebijakan data, pemulihan akun, dan proses operasional tersendiri. Tidak ada koneksi bank atau payment provider.
