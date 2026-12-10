# MyUang · Prototipe v2

Prototipe aplikasi kontrol uang saku keluarga. Tidak ada pembayaran, transfer, top-up, koneksi bank, atau uang yang dikelola oleh aplikasi.

## Membuka aplikasi

Jalankan dari folder `project`:

```powershell
node server.cjs
```

Buka http://127.0.0.1:4173. Alternatif: buka `index.html` langsung; penyimpanan pada URL file bergantung pada dukungan browser. Server lokal lebih disarankan agar semua layar memakai penyimpanan yang sama.

## Yang dapat dicoba

- Catat uang masuk/keluar, kategori, catatan opsional, dan tanggal.
- Sisa uang, alokasi target, perkiraan jatah harian, serta riwayat yang ikut berubah.
- Simulasi pembelian tanpa mengubah uang, simpan rencana, lalu buka ruang orang tua untuk mencatat hasil diskusi.
- Alokasi target, konfirmasi uang yang sudah dipisahkan, dan ubah target tabungan.
- Cocokkan uang nyata dengan catatan melalui koreksi selisih.
- Anggaran mingguan, rencana uang saku, ringkasan minggu/bulan.
- Tantangan meninjau catatan dan kuis singkat.
- Dua profil anak contoh (Raka dan Nadia), ruang anak/orang tua, pembatalan catatan dengan opsi urungkan.

Data contoh dan perubahan disimpan pada `localStorage` dengan kunci `myuang-family-v2`. Semua peran berada pada browser yang sama; pergantian peran bukan autentikasi. Pendaftaran, undangan keluarga, sinkronisasi antarperangkat, notifikasi push, serta penjadwalan server belum tersedia. Rencana uang saku tidak otomatis menambah catatan uang.

## Sumber dan kanvas

`app-core.js` memuat aturan perhitungan dan renderer bersama; `app.js` menangani interaksi browser; `styles.css` berisi token dan tampilan. Setiap `.dc.html` tetap memiliki markup lengkap untuk pratinjau kanvas, dengan struktur `x-dc` dan metadata ukuran. `canvas.json` sudah disesuaikan dengan alur baru. Setelah mengubah renderer atau CSS, jalankan:

```powershell
node build.cjs
node --test --test-isolation=none core.test.cjs app.test.cjs
node verify.cjs
```

Cadangan desain dan PRD awal: `../.backup/MyUang-v1.zip`.

Validasi: 16 pemeriksaan aturan uang dan integrasi interaksi lokal berhasil; referensi berkas, tautan, metadata kanvas, dan sintaks JavaScript diperiksa. Pemeriksaan screenshot browser belum dapat dilakukan: koneksi computer-use tidak tersedia dan Chrome headless ditolak oleh lingkungan eksekusi. Tata letak perlu ditinjau secara visual di browser pengguna.
