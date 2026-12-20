---
title: "Jangan Buka wp-admin: Feed Notifikasi Popup Maker yang Diracuni Memasang Backdoor"
date: 2026-12-21
tags: [concept, wordpress, supply-chain, popup-maker]
excerpt: "Penyerang meracuni feed notifikasi resmi Popup Maker, plugin WordPress dengan lebih dari 600.000 instalasi, sehingga sebuah notice di dashboard menjalankan JavaScript di browser admin dan memasang plugin backdoor. Perbaikannya adalah versi 1.25.0, dan jebakannya: kamu harus memasangnya tanpa membuka wp-admin."
cover: /assets/covers/popup-maker-poisoned-notice-feed.jpg
---

Ada kalimat yang tidak ingin dibaca pemilik situs mana pun: cara paling aman menambal situsmu adalah dengan tidak login ke situs itu. Itulah saran untuk Popup Maker minggu lalu. Penyerang meracuni feed notifikasi resmi plugin tersebut, saluran kecil yang menampilkan "community notices" di dalam dashboard [[WordPress]], dan mengubah kunjungan admin biasa menjadi pemasangan [[backdoor]]. Tanpa klik link mencurigakan. Tanpa download apa pun. Membuka halaman wp-admin mana pun sambil login sebagai administrator adalah pemicunya.

Popup Maker membuat jendela pop-up yang dipakai situs untuk signup newsletter dan pengumuman, dan instalasi aktifnya lebih dari 600.000. Menurut Wordfence, [[supply chain attack]] ini mengenai Popup Maker Core versi 1.17.1 sampai 1.24.0. Kira-kira separuh penggunanya masih di bawah versi 1.25 saat berita ini pecah, jadi populasi yang terekspos ada di kisaran 300.000 situs. Versi 1.25.0, yang rilis sejak 10 September 2026, tidak terdampak, karena versi itu menghapus mekanisme remote notice sepenuhnya.

## Notice bukan konten kalau bisa menjalankan code

Versi lama Popup Maker mengambil notice dari server vendor dan menampilkannya di wp-admin. Plugin itu memang memfilter kontennya lewat sanitizer `wp_kses()` milik WordPress, tetapi allowlist kustomnya mengizinkan tag `<script>`. Satu izin itulah seluruh ceritanya. Notice yang boleh berisi script bukan lagi pengumuman; itu remote code yang bisa dikirim server vendor ke halaman paling berhak istimewa di situsmu, berjalan di browser siapa pun yang memegang [[session cookie]] admin.

Seseorang menaruh notice berbahaya, ID 491648, di feed resmi dan menandainya global, sehingga muncul di setiap halaman admin. Script inline-nya memuat loader tahap kedua dari `wpopupmakerr[.]com`, domain mirip-miripan dari `wppopupmaker.com` yang asli. Analisis Wordfence atas salinan loader yang berhasil dipulihkan menunjukkan apa yang terjadi berikutnya, semuanya memakai session terautentikasi milik admin sendiri: ambil security token plugin-upload WordPress, download ZIP pilihan penyerang, upload dan aktifkan sebagai plugin, lalu kirim kredensial dan URL login tanpa password ke penyerang. Dengan endpoint yang tepat, loader itu juga bisa menulis PHP probe ke `wp-content/uploads`.

Kasus ini terungkap lewat Arne De Meulenaere dari Blue Fox Marketing di Belgia, yang sedang menyelidiki situs klien dengan Popup Maker 1.20.5. Ia menemukan enam upload plugin, masing-masing tiga sampai delapan detik setelah seorang administrator membuka halaman wp-admin. Plugin yang ter-upload menamakan dirinya "WP Uploads Manager". Plugin itu membuat akun administrator tersembunyi untuk [[persistence]], memberi penyerang login tanpa password, file manager, dan eksekusi code PHP, serta bisa memperbaiki dirinya sendiri kalau dihapus. Yang menarik, file Popup Maker di situs terdampak cocok dengan checksum WordPress.org. Tidak ada yang diutak-atik di situsnya. Racunnya datang lewat feed tepercaya, persis seperti desainnya.

## Timeline, dan kenapa jendela waktunya penting

Wordfence mencatat upload berbahaya pertama yang dilaporkan pada 13 Desember 2026 pukul 23:02 UTC, dan feed masih menyajikan notice 491648 saat diperiksa pukul 03:58 UTC pada 14 Desember. Founder Popup Maker, Daniel Iser, menulis di pernyataan vendor 16 Desember bahwa timnya menurunkan notice berbahaya terakhir yang diketahui pukul 18:27 UTC pada 14 Desember dan mengonfirmasi feed kosong semenit kemudian. Core 1.24.0 meng-cache notice sampai 12 jam, jadi salinan yang diambil tepat sebelum takedown bisa hidup sampai kira-kira 06:29 UTC pada 15 Desember. Vendor belum memastikan kapan notice berbahaya pertama tayang, atau bagaimana penyerang masuk ke feed itu sama sekali.

Untuk situsmu sendiri, pertanyaannya sempit: apakah ada orang dengan akses admin yang memuat halaman wp-admin saat versi terdampak aktif, dari 13 Desember sampai kamu update? Pengunjung publik tidak pernah memicu script-nya. Admin yang me-refresh dashboard untuk update plugin lain, iya. Dan ini insiden kedua sejenisnya bulan ini: pada 6 Desember Wordfence menjelaskan pengiriman lewat notice beracun yang sama terhadap Kubio dan tujuh plugin ExtendThemes lainnya, juga berujung admin tersembunyi. Wordfence bilang tidak ada bukti yang menghubungkan keduanya ke penyerang yang sama, tetapi tekniknya jelas sedang beredar, karena ia memanfaatkan kebiasaan desain yang dimiliki separuh ekosistem plugin.

## Yang harus dilakukan, berurutan

**1. Update dari luar dashboard.** Di versi terdampak, membuka wp-admin bisa menjalankan loader, jadi update masuk duluan, lewat panel hosting, atau dengan [[WP-CLI]]:

```bash
wp --skip-plugins --skip-themes plugin update popup-maker --version=1.25.0
```

Versi 1.25.0 butuh WordPress 6.7 dan PHP 7.4. Kalau sebuah situs belum bisa memenuhinya, nonaktifkan Popup Maker dari luar wp-admin, misalnya dengan me-rename foldernya lewat SFTP, sampai bisa. Catat bahwa `--skip-plugins` tidak melewati must-use plugin, jadi backdoor yang terpasang sebagai mu-plugin akan tetap jalan; periksa `wp-content/mu-plugins` secara manual.

**2. Simpan dulu, baru hapus, notice yang ter-cache.** Plugin menyimpan notice yang diambil di sebuah [[transient]] bernama `pum_plugin_notices`. Lihat dulu sebelum menghapus, karena isinya adalah [[indicator of compromise]]: kecocokan dengan `491648` atau domain mirip-miripan itu berarti notice beracun sampai ke situs ini. Lalu hapus:

```bash
wp --skip-plugins --skip-themes transient delete pum_plugin_notices
```

Flush juga Redis atau Memcached kalau situs memakai persistent object cache. Tidak ada kecocokan bukan berarti situs bersih; transient-nya mungkin sudah kedaluwarsa.

**3. Berburu di tempat yang tidak bisa dilihat dashboard.** Plugin jahat itu menyembunyikan dirinya dan akun-akunnya, jadi layar Users dan Plugins tidak bisa dipercaya. Query database langsung untuk semua administrator, periksa folder `wp-content/plugins/wp-uploads-manager` dan file PHP liar di `wp-content/uploads`, dan minta access log dari 13 Desember ke host kamu, cari upload plugin beberapa detik setelah halaman admin dimuat. Update ke 1.25.0 tidak menghapus semua itu; ia hanya menutup jalur pengirimannya.

**4. Kalau menemukan sesuatu, anggap password sudah diketahui.** Loader itu mengirim kredensial ke penyerang. Snapshot dulu, lalu hapus user dan file jahat, reset semua password admin dan hosting dari perangkat bersih, logout semua session, dan generate ulang authentication keys dan salts di `wp-config.php`. Kalau situs menerima pembayaran atau kamu tidak punya baseline bersih, serahkan ke host atau incident responder.

## Pelajaran di balik feed ini

Setiap plugin yang menampilkan konten remote vendor di dalam wp-admin memintamu mempercayakan session admin-mu ke server vendor itu. Notice, banner upsell, panel "what's new": kalau salah satunya bisa membawa script, [[attack surface]] kamu mencakup infrastruktur yang tidak kamu kendalikan dan tidak bisa kamu audit, dan kompromi satu feed marketing menjadi kompromi setiap pelanggan yang login minggu itu. Perbaikan yang dirilis Popup Maker di September bukanlah filter yang lebih baik. Perbaikannya adalah menghapus feed-nya. Itulah standar yang harus dituntut dari plugin lain: notice harus berupa teks, ditampilkan inert, atau tidak diambil sama sekali. Sampai saat itu, dashboard yang kamu buka untuk memeriksa situsmu layak dicurigai sama seperti halaman lain yang menjalankan code orang lain.

## Sumber

- Wordfence - PSA: Supply Chain Compromise in Popup Maker via Poisoned Notification Feeds, Desember 2026 - https://www.wordfence.com/blog/2026/12/popup-maker-supply-chain-compromise/
- BleepingComputer - Hackers poison Popup Maker plugin feed to backdoor WordPress websites, 14 Desember 2026 - https://www.bleepingcomputer.com/news/security/hackers-poison-popup-maker-plugin-feed-to-backdoor-wordpress-websites/
- WP in EU - Popup Maker Notice Feed Hijack: Update Outside wp-admin, Desember 2026 - https://wp.wpineu.com/popup-maker-notice-feed-hijack-update-outside-wp-admin/
