# Pemeriksaan MyUang v3

Implementasi memakai anti-slop mode During. Arah desain: `../DESIGN.md`. Pengujian dilakukan pada kode aplikasi aktif, bukan arsip HTML.

## Hasil yang sudah diperiksa

- Build produksi: `npm.cmd run build` berhasil. Satu entry React dibundel bersama CSS, dengan nama aset memakai hash.
- Smoke test LAN: `/`, `/masuk`, `/target`, `/api/health`, serta bundle JS/CSS mengembalikan HTTP 200 pada `172.20.10.4:4173`. Login demo melalui alamat LAN berhasil. Permintaan ke source server, database, dan arsip HTML mengembalikan 404.
- Domain, database, dan API: `npm.cmd test`, 21 tes berhasil. Termasuk login email/username, hak akses, CSRF, sesi, command berulang, konflik versi, pembuatan akun anak, uang/tabungan, koreksi, pembatalan, jadwal, kuis, dan penyimpanan setelah SQLite dibuka ulang.
- Interaksi: `npm.cmd run test:ui`, 26 pemeriksaan alur DOM berhasil dengan API HTTP nyata serta SQLite terpisah di memori. Tidak ada error runtime React; respons 401 pada belum-login/password salah merupakan hasil yang memang diharapkan.
- Responsif: aturan CSS navigasi berhasil berganti pada 320, 390, 760, 820, 1024, dan 1440px melalui pemeriksaan computed style Happy DOM. Ini tidak mengukur posisi piksel, overflow nyata, atau hasil render Chrome/Safari.
- Kontras pasangan inti: teks muted di cream 4,68:1; putih di forest 8,33:1; lime di forest 6,54:1; teks amber di warning 5,95:1. Placeholder disamakan dengan teks muted setelah pemeriksaan menemukan rasio sebelumnya terlalu rendah.
- Semua field mobile memakai setidaknya 16px untuk menghindari zoom form pada Safari. Tombol utama dan ikon memiliki target minimal 44px berdasarkan CSS; menu bawah menyediakan ruang safe-area.

## Bukti interaksi, satu per alur

1. Login kosong: validasi required aktif.
2. Password salah: pesan dari server tampil pada form.
3. Lihat/sembunyikan password: kedua keadaan berfungsi.
4. Pilih akun demo dan Masuk: membuka beranda anak.
5. Catat pengeluaran: membuat catatan API, menutup dialog, memperbarui uang.
6. Detail dan edit catatan: nominal dan uang dihitung ulang.
7. Konfirmasi pembatalan dan Urungkan: memulihkan satu catatan beserta dampaknya.
8. Pencarian/filter: daftar cocok dan keadaan kosong tampil.
9. Alokasi dan konfirmasi tabungan: konfirmasi wajib dan nilai uang dipisahkan.
10. Simulasi dan simpan rencana: tidak menggerakkan uang.
11. Login orang tua terpisah: rencana anak terlihat dan hasil diskusi disimpan.
12. Anggaran orang tua: dua penyimpanan berturut-turut berhasil.
13. Jadwal uang saku: uang berubah hanya setelah penerimaan dikonfirmasi, lalu jadwal maju.
14. Tambah anak: profil dan akun masuk terbentuk.
15. Jendela aktif kembali: anak memperoleh hasil diskusi orang tua.
16. Tinjauan harian dan tiga soal kuis: skor, penjelasan, dan hasil akhir diperbarui server.
17. Periode laporan: mengganti minggu/bulan menghitung ulang ringkasan.
18. Ekspor CSV: tombol membuat dokumen CSV berisi catatan; perilaku unduhan OS tidak disimulasikan.
19. Uang masuk dan nominal cepat: nominal terpilih dicatat sebagai penerimaan.
20. Cocokkan uang: hanya selisih yang dicatat sebagai koreksi bertanda.
21. Kurangi alokasi dan ubah target: rencana berubah tanpa menggerakkan uang.
22. Media query enam lebar: sidebar/menu bawah berganti sesuai breakpoint.
23. Pemilih anak: data Nadia terpisah dari catatan Raka.
24. Menu Lainnya: membuka dan menutup melalui event cancel dialog native.
25. Logout yang dikonfirmasi: kembali ke halaman masuk.
26. Seluruh alur di atas: tanpa error runtime React.

Hasil mesin tersimpan pada `../test-results/ui-flow.json` setelah runner dijalankan.

## Delivery Gate anti-slop

PASS di bawah menyatakan bukti yang diperiksa, dengan batasnya. Persetujuan visual penuh belum diberikan karena browser pengujian tidak dapat dijalankan di lingkungan ini.

| Aturan     | Status dan bukti                                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-02       | PASS: copy aplikasi memakai kalimat langsung; tidak ada em dash pada source UI.                                                                                        |
| R-03       | TERBATAS: media query enam lebar, reflow kolom, target sentuh, ukuran input, dan safe-area diperiksa; overflow/render nyata belum diverifikasi.                        |
| R-17       | PASS: nominal berasal dari keluarga berlabel demo atau catatan pengguna; tidak ada statistik pemasaran.                                                                |
| R-18       | PASS: tidak ada testimonial atau identitas pelanggan rekaan.                                                                                                           |
| R-23       | PASS: mempertahankan arah MyUang yang disetujui; wordmark teks dan avatar inisial, tanpa aset visual baru.                                                             |
| R-24       | PASS: semua menu memiliki route dan komponen yang nyata.                                                                                                               |
| R-25       | PASS untuk pasangan inti yang diukur di atas; warna status dan label ditinjau di source. Pemeriksaan seluruh piksel tetap menunggu browser.                            |
| R-26       | PASS untuk kontrol pada 26 alur yang direkam; tindakan dipetakan ke event React/API, bukan tautan kosong.                                                              |
| R-27       | PASS: loading, kosong, error API/form, timeout, konflik versi, dan status simpan tersedia.                                                                             |
| R-28       | PASS: tidak ada FAQ template.                                                                                                                                          |
| R-32       | TERBATAS: elemen native, label, indikator focus-visible, dan cancel dialog diperiksa; urutan Tab/Escape pada browser nyata belum diuji.                                |
| R-33       | PASS: fitur ditulis langsung pada komponen/CSS. Build hanya menghasilkan artefak di dist.                                                                              |
| R-34       | PASS: satu tema terang sesuai arah produk; tidak ada toggle tema yang setengah berfungsi.                                                                              |
| R-35       | TERBATAS: build, domain/API, dan klik DOM dijalankan; click-through visual Chrome/Safari belum dapat dilakukan.                                                        |
| R-36       | PASS: tidak ada klaim sertifikasi, kecepatan, atau pengguna tanpa bukti.                                                                                               |
| R-37       | PASS: arah dari PRD/v2 dicatat pada DESIGN.md sebelum antarmuka baru ditulis.                                                                                          |
| R-38       | PASS: contoh akun dan uang diberi penanda demo.                                                                                                                        |
| R-39       | PASS pada inspeksi/DOM: kontrol native bernama, label terlihat, title/lang/landmark tersedia, zoom tidak diblokir, reduced motion didukung.                            |
| R-40       | PASS pada source: tidak ada media eksternal tanpa dimensi atau script pihak ketiga yang memblokir; tidak ada klaim Core Web Vitals.                                    |
| R-01       | PASS: forest untuk ringkasan uang, cream sebagai dasar, lime untuk jatah/progres. Alasan tertulis pada DESIGN.md.                                                      |
| R-04       | PASS: ikon dipilih sesuai aksi; alasan bobot/stroke dan relevansi tertulis.                                                                                            |
| R-06       | PASS: tipografi mengikuti identitas awal, dengan fallback system font dan alasan keterbacaan.                                                                          |
| R-07       | PASS: tidak ada grid/pola dekoratif latar.                                                                                                                             |
| R-08       | PASS: panah hanya menandai navigasi atau masuk, bukan setiap tombol.                                                                                                   |
| R-09       | PASS: label status menyatakan keadaan diskusi atau tantangan yang nyata.                                                                                               |
| R-10       | PASS: tidak memakai glassmorphism.                                                                                                                                     |
| R-12       | PASS: bayangan hanya untuk lapisan dialog/pesan.                                                                                                                       |
| R-13       | PASS: tidak memakai glow dekoratif.                                                                                                                                    |
| R-14       | PASS: ringkasan uang, daftar catatan, target, dan refleksi memiliki komposisi sesuai isi.                                                                              |
| R-19       | PASS: animasi dibatasi pada status loading dan respons tombol; reduced motion mematikannya.                                                                            |
| R-22       | PASS: tidak menambahkan ilustrasi generik. Ring target menampilkan data progres.                                                                                       |
| Liveliness | PASS pada arah/source: ENERGY 2 / RHYTHM 2 / MOTION 1; nominal uang menjadi fokus, forest/lime dan angka target menjadi motif. Hasil visual perlu ditinjau di browser. |
| C-1        | PASS: alasan visual tertulis pada DESIGN.md.                                                                                                                           |
| C-2        | PASS pada alur yang dijalankan; daftar bukti di atas.                                                                                                                  |
| C-3        | PASS: bagian halaman mengikuti catatan, anggaran, dan keputusan uang yang benar-benar dipakai.                                                                         |
| C-4        | TERBATAS: keadaan data dan media query diperiksa, pengukuran layout/keyboard browser belum selesai.                                                                    |
| C-5        | PASS: bukti pengujian dibedakan dari klaim visual yang belum terverifikasi.                                                                                            |
| R-05       | PASS: komposisi mengikuti isi aplikasi, tanpa bagian landing page yang mengisi template.                                                                               |
| R-11       | PASS: radius field/tombol 12px, panel 18px, ringkasan 24px, bukan seluruhnya pill.                                                                                     |
| R-15       | PASS: CTA menyebut tindakan, seperti Simpan catatan dan Konfirmasi tersimpan.                                                                                          |
| R-16       | PASS: copy menjelaskan catatan dan keputusan, tanpa buzzword pemasaran.                                                                                                |
| R-20       | PASS pada arah/source: identitas uang saku, alokasi, dan impian anak dipertahankan.                                                                                    |
| R-21       | PASS: tema terang dipilih untuk penggunaan keluarga; tidak ada dark mode paksa.                                                                                        |
| R-29       | PASS: forest, cream, dan satu aksen lime; warna semantik hanya pada keadaan terkait.                                                                                   |
| R-30       | PASS: tidak meniru produk lain atau memakai screenshot produk pihak lain.                                                                                              |
| R-31       | PASS: keputusan utama dan batas demo dicatat pada DESIGN.md dan ARCHITECTURE.md.                                                                                       |

## Keterbatasan pemeriksaan visual

Computer-use gagal tersambung dengan pesan native pipe unavailable. Chrome headless juga berhenti karena akses IPC ditolak lingkungan. Pengujian DOM tidak memiliki mesin layout Chrome/Safari, sehingga dokumen ini tidak menyatakan tampilan bebas cacat piksel.

Pemeriksaan berikut masih diperlukan pada browser nyata: scroll horizontal/teks panjang di setiap halaman, urutan Tab dan Escape, zoom 200%, posisi dialog saat keyboard HP terbuka, serta unduhan CSV. Aplikasi tetap dapat dibuka melalui alamat LAN server untuk peninjauan tersebut.
