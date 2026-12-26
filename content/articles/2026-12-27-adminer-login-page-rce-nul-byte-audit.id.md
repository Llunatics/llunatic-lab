---
title: "Halaman Login-nya yang Jadi Exploit: Audit Adminer Setelah RCE NUL Byte 9.8"
date: 2026-12-27
tags: [hands-on, adminer, php, database]
excerpt: "Adminer 6.3.4, dirilis 25 Desember 2026, menutup celah kritis yang membuat pengunjung mana pun yang bisa membuka halaman login dapat menjalankan kode di web server - tanpa akun, tanpa password. Jebakannya ada di jalur update: image Docker resminya masih membawa 6.3.2 yang rentan, jadi pull latest tidak menambal apa pun. Ini cara kerja rantainya dan cara mengaudit semua salinan yang kamu punya."
cover: /assets/covers/adminer-login-page-rce-nul-byte-audit.jpg
---

Kebanyakan halaman login memang membosankan by design: ketik password, diperiksa, masuk atau ditolak. Halaman login Adminer ternyata melakukan bagian menariknya duluan. Pada 25 Desember 2026 proyek ini merilis versi 6.3.4 untuk menutup celah [[pre-authentication]] [[remote code execution]] dengan skor 9.8 dari 10, dengan judul advisory yang sekaligus menjadi seluruh model serangannya: siapa pun yang bisa membuka halaman login dapat menjalankan kode di server.

Adminer adalah database manager PHP satu file yang diam-diam hidup di mana-mana - ditaruh di web root mesin dev, ikut dalam stack Docker compose, dibiarkan berjalan di DMZ karena praktis. Satu file `adminer.php` memberi akses MySQL, PostgreSQL, SQLite, dan lainnya lewat browser. Kepraktisan itulah yang membuat celah ini layak diaudit ke seluruh fleet, bukan cuma diabaikan, apalagi perintah update yang paling wajar ternyata tidak benar-benar mengantarkan perbaikannya.

## Apa yang terjadi

Advisory-nya, tercatat sebagai GHSA-ppcf-545x-q33p (dan PKSA-spqx-vywz-bqz9 di Packagist), diterbitkan pada 25 Desember 2026, hari yang sama dengan rilis 6.3.4. Maintainer-nya memberi rating Critical, skor [[CVSS]] 3.1 sebesar 9.8, tanpa akun dan tanpa interaksi pengguna. Saat diterbitkan belum ada nomor CVE yang ditetapkan, dan itu penting buat defender: scanner atau aturan tiket yang hanya mencocokkan ID CVE tidak akan menandai celah ini. Dilaporkan oleh peneliti dengan kredit thecasual, dan advisory-nya menyertakan [[proof of concept]] lengkap yang bekerja.

Semua rilis Adminer sampai 6.3.3 masuk rentang terdampak, termasuk lini 5.x, yang saat publikasi belum punya rilis perbaikan. Rilis 6.3.4 yang sama juga menutup GHSA-g58q-jvwr-x3pg, celah di mana import dump database bisa mengeksekusi teks dari baris tabel sebagai SQL milik administrator sendiri di MySQL dan MariaDB.

Belum ada serangan terhadap instalasi nyata yang dilaporkan publik ketika The Hacker News meliput rilis ini pada 25 Desember. Itu kabar baiknya, dan kabar baik itu ada masa berlakunya: proof of concept yang bekerja di advisory publik biasanya memperpendek jarak antara disclosure dan scanning.

## Rantainya: connect dulu, periksa belakangan

Akar masalahnya adalah urutan. Adminer membiarkan pengunjung memilih sistem database, server, username, password, dan nama database di form login - lalu membuka koneksi ke server yang disebut pengunjung sebelum memeriksa login-nya. Password diverifikasi setelahnya. Password yang kuat karena itu tidak menolong sama sekali, karena kode yang rentan berjalan sebelum password sempat dilihat.

Bahan kedua adalah [[NUL byte]] - karakter penanda akhir string dalam penanganan ala C - yang ditaruh di parameter nama database. Di driver [[PDO]] PostgreSQL, Adminer membangun [[connection string]] dengan nama database dibungkus tanda kutip, meng-escape tanda kutip dan backslash tapi tidak NUL byte. PHP memotong connection string di NUL byte itu, tanda kutip penutupnya hilang, dan username yang diketik pengunjung lalu di-parse sebagai connection options, bukan username. Salah satu option itu, `sslkey`, bisa membuat OpenSSL memuat sebuah file sebagai program library - dan pengunjung bisa meng-upload file itu dalam request yang sama. Hasilnya eksekusi kode sebagai akun web server.

Ada detail pahit di riwayatnya: versi 6.3.1 sebenarnya sudah menambahkan pemeriksaan NUL ke driver `pgsql` biasa, tapi varian PDO tidak punya, dan sebuah parameter request membiarkan pengunjung memilih jalur PDO meski kedua driver terpasang. Versi 6.3.4 memindahkan pemeriksaan itu ke kode PDO bersama, yang menurut advisory mencakup semua driver PDO. Memperbaiki instance yang kamu temukan tidak sama dengan memperbaiki kelas masalahnya - seperti inilah wujud celah itu dalam praktik.

Serangan yang diterbitkan butuh empat kondisi: driver `pdo_pgsql` ada di PHP, web server bisa membuka koneksi keluar ke host yang dikendalikan penyerang, direktori temporary mengizinkan program berjalan (tidak di-mount [[noexec]]), dan OpenSSL 3.x dengan dukungan engine dipakai. Perhatikan apa yang tidak ada di daftar itu: benar-benar memakai PostgreSQL. Tim yang hanya pernah menghubungkan Adminer ke MySQL tetap bisa punya driver PostgreSQL terpasang di runtime PHP-nya, dan itu sudah cukup. Advisory melaporkan serangan ini didemonstrasikan di image Docker 6.3.3, 6.3.2, 5.4.2, dan 5.0.6, serta dengan 6.3.3 di Debian 13 di bawah Apache dengan mod_php maupun nginx dengan PHP-FPM.

Kode berjalan sebagai akun web server, bukan root, dan tidak ada escape ke host Docker yang didemonstrasikan. Tapi di image Docker resmi akun itu memiliki direktori web, jadi penyerang bisa mengubah Adminer itu sendiri dan memanen login database yang diketik orang ke dalamnya. Halaman login berubah jadi titik pengumpulan credential bagi setiap admin yang memakainya setelah itu.

## Jebakan update-nya

Ini bagian yang harus membuat siapa pun yang menjalankan container-nya waspada. Tak lama setelah 15:30 UTC pada 25 Desember, tag `latest` image resmi masih menunjuk ke 6.3.2 - rilis terdampak yang build standarnya memasang persis driver yang dibutuhkan serangan ini. Tag-tag itu di-push minggu sebelumnya, sebelum perbaikannya ada. Docker Hub menghitung lebih dari 100 juta pull untuk image ini, angka unduhan bukan salinan yang berjalan, tapi itu menunjukkan betapa rutinnya `docker pull adminer` di stack orang-orang.

Jadi refleks standar - pull latest, recreate, lanjut - diam-diam membiarkanmu tetap rentan sambil merasa sudah ter-patch. Nomor versi di dalam container yang berjalan adalah satu-satunya kebenaran di sini; nama tag adalah janji yang harus ditepati orang lain.

## Audit salinanmu

1. **Temukan semua Adminer, bukan cuma yang kamu ingat.** Cari di web root dan file compose untuk file dan image-nya, termasuk salinan yang diganti namanya jadi sesuatu yang samar:

```bash
find /var/www /srv /opt -iname '*adminer*' 2>/dev/null
grep -RIn "image:.*adminer" /srv /opt 2>/dev/null
docker ps --format '{{.Names}} {{.Image}}' | grep -i adminer
```

2. **Ganti file PHP-nya dengan 6.3.4 atau lebih baru.** Kalau kamu men-deploy file tunggalnya, tukar langsung dari rilis resmi. Kalau kamu menjalankan image Docker, periksa versi di dalam container dan, sampai tag yang sudah diperbaiki ada, mount atau build dengan file 6.3.4 alih-alih percaya `latest`. Lini 5.x terdampak tanpa rilis perbaikan yang terdaftar, jadi bertahan di 5.x berarti bertahan rentan.

3. **Periksa apakah driver-nya ada.** Di runtime PHP yang melayani Adminer:

```bash
php -m | grep -i pdo_pgsql
```

Kalau tidak ada, rantai spesifik ini tidak bisa menyala - tapi tetap patch, karena celah pre-auth berikutnya bisa butuh driver lain, dan rekam jejak Adminer belakangan ini (eksekusi kode tanpa autentikasi lewat driver MSSQL di bulan Juli, dua celah SSRF pre-auth di bulan September, dan SSRF lama CVE-2021-21311 yang duduk di katalog Known Exploited Vulnerabilities CISA sejak September 2025) menunjukkan halaman login terus menjadi permukaan yang menarik.

4. **Persempit siapa yang bisa mencapai halaman login.** Sampai ter-update, batasi akses di level jaringan atau web server. Advisory-nya eksplisit bahwa plugin `login-ip` tidak menghentikan serangan ini, karena koneksinya terjadi sebelum pemeriksaan itu. Advisory menyebut HTTP authentication di depan Adminer dan menolak request dengan `%00` di query string sebagai opsi, keduanya ditandai belum teruji. Untuk jangka panjang, tool admin database yang bisa dijangkau dari internet terbuka adalah [[attack surface]] yang kamu pilih dengan sengaja - taruh di belakang VPN atau [[reverse proxy]] terautentikasi dan biarkan di sana.

5. **Buru log-nya.** Cari di access log web request ke Adminer di mana parameter `db` membawa `%00` dan username membawa `sslkey`. Kombinasi itu sidik jari rantai yang diterbitkan. Kalau kamu menemukannya dari alamat yang tidak kamu kenali, patching bukan lagi seluruh pekerjaannya: bandingkan file Adminer yang ter-deploy dengan salinan yang diketahui bersih, dan rotasi credential database yang pernah diketik ke instalasi yang mungkin sudah diutak-atik.

## Vonisnya

Tidak ada yang eksotis di rantai ini: koneksi yang dibuka sebelum pemeriksaan auth, penanda akhir string yang tidak ditolak siapa pun, driver yang terpasang tapi tidak pernah dipakai, dan tag update yang tertinggal dari perbaikannya. Setiap lapisan terlihat masuk akal kalau dilihat sendiri-sendiri. Justru karena itu audit-nya lebih penting daripada patch-nya - patch-nya cuma satu file, tapi pertanyaan yang diangkatnya (apa lagi yang connect sebelum autentikasi, driver apa saja yang ikut terbawa tanpa dipakai, tag "latest" mana saja yang benar-benar mutakhir) berlaku untuk setiap tool admin yang kamu jalankan. Update Adminer ke 6.3.4, verifikasi versi di dalam yang benar-benar melayani traffic, lalu ajukan pertanyaan-pertanyaan itu ke sisa toolbox-mu.

## Sources

- The Hacker News, "Adminer Fixes Critical Pre-Auth RCE Flaw, But Official Docker Image Still Ships Vulnerable Version", 25 December 2026 - https://thehackernews.com/2026/12/adminer-fixes-critical-pre-auth-rce.html
- Adminer security advisory GHSA-ppcf-545x-q33p, "Anyone who can open the login page can run code on the server (PDO PostgreSQL, NUL byte in db)", 25 December 2026, via the analysis at https://dev.to/dohyeontech/open-the-login-page-run-code-on-the-server-adminers-pre-auth-rce-is-a-nul-byte-in-db-14ag
- Frame, "Adminer 6.3.4 patches a critical login-page flaw", 26 December 2026 - https://frameprivacy.com/blog/adminer-preauth-rce-postgresql-6-3-4-2026
