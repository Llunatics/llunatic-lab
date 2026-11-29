---
title: "Token Kosong yang Membuat Penyerang Login Sebagai Admin: Xen Orchestra CVE-2026-133469"
date: 2026-11-30
tags: [threat-intel, xen-orchestra, authentication-bypass, cve]
excerpt: "Pada 10 November, Vates mengungkapkan celah kritis di Xen Orchestra: satu cookie yang dibuat khusus dan berisi objek JSON kosong — {} — bisa membuat penyerang login sebagai administrator, tanpa password. Celah ini sedang aktif dieksploitasi, tidak meninggalkan jejak di log autentikasi, dan CISA memberi instansi federal tiga hari untuk memperbaikinya."
cover: /assets/covers/xen-orchestra-empty-token-admin.jpg
---

Dua karakter berhasil membobol ruang kendali dari begitu banyak infrastruktur virtualisasi bulan ini: `{}`. Bukan password. Bukan sesi yang dicuri. Sebuah objek JSON kosong, dikirim sebagai cookie, yang dengan sopan diubah server menjadi sesi administrator.

Pada 10 November 2026, Vates menerbitkan security advisory VSA-2026-062 untuk [[Xen Orchestra]], konsol web yang mengelola infrastruktur [[XCP-ng]] dan XenServer. Celah ini, yang kini dilacak sebagai [[CVE]]-2026-133469, mendapat skor 9,8 pada skala [[CVSS]] — dan ini bukan celah teoretis. Vates menyatakan dengan jelas bahwa celah ini sedang aktif dieksploitasi oleh seorang threat actor. Pada 25 November, [[CISA]] memasukkannya ke katalog [[Known Exploited Vulnerabilities]] dengan tenggat perbaikan tiga hari — 28 November — ditambah syarat forensic triage, yang merupakan cara pemerintah mengatakan: jangan cuma menambal, selidiki, karena eksploitasi sudah berlangsung saat entri itu ditulis.

## Kenapa satu konsol ini begitu penting

[[Xen Orchestra]] — biasanya disingkat XO — adalah [[control plane]] untuk infrastruktur virtual yang dibangun di atas [[hypervisor]] Xen. Di mana hypervisor menjalankan virtual machine, XO adalah konsol web yang dipakai administrator untuk melihat, menyalakan dan mematikan, mencadangkan, serta mendelegasikan akses ke virtual machine tersebut. Satu instalasi XO bisa mengelola banyak pool host [[XCP-ng]], setiap host menjalankan banyak virtual machine, dan setiap virtual machine menjalankan workload yang menjadi sandaran organisasi.

Posisi itulah yang membuat [[authentication bypass]] di sini sangat berbahaya. Konsol ini tidak sekadar menampilkan infrastruktur; ia mengendalikannya. Seorang administrator di XO bisa membuat dan menghapus virtual machine, mengakses konsolnya, dan menjalankan perintah lewat lapisan manajemen. Pernyataan dampak dari Vates sendiri mengatakannya secara langsung: "An adversary can bypass authentication and perform actions with 'Admin' privilege. Xen Orchestra compromise can lead to arbitrary code execution on managed pools and a full XCP-ng node takeover as root."

Dari sebuah node yang sudah dikompromikan, penyerang bisa membaca memori dan disk dari setiap virtual machine di node itu — database, kredensial, kunci, data — lalu bergerak lateral ke apa pun yang bisa dijangkau mesin-mesin tersebut. Para peneliti yang dikreditkan atas penemuan ini berasal dari TDC NET Security.

## Bagaimana objek kosong menjadi admin

Celah ini hidup di cara REST API XO mem-parsing cookie login-nya. Saat pengguna login, server menerbitkan sebuah authentication token dan browser menyimpannya dalam cookie bernama `authenticationToken`. Nilai cookie itu adalah string yang di-encode sebagai JSON: huruf `j:` diikuti representasi JSON dari token. Pada setiap request, server membaca cookie, men-decode JSON-nya, dan memeriksa token tersebut terhadap koleksi token yang sudah diterbitkan.

Celahnya adalah [[type confusion]]: server tidak pernah memeriksa bahwa nilai yang di-decode itu benar-benar sebuah string. Penyerang bisa mengirim cookie yang nilai JSON-nya bukan string token sama sekali, melainkan sebuah objek kosong:

```
Cookie: authenticationToken=j:%7B%7D
```

`%7B%7D` hanyalah bentuk URL-encoded dari `{}`. Parser cookie REST men-decode itu menjadi objek kosong, dan kode autentikasi meneruskan objek tersebut langsung ke token provider tanpa mensyaratkan bahwa ia harus berupa string. Koleksi token kemudian memperlakukan `{}` sebagai lookup tanpa filter — sebuah query tanpa kondisi — dan mengembalikan token pertama dalam koleksi. Di sebagian besar instalasi, token pertama itu milik administrator, karena administrator biasanya adalah akun pertama yang dibuat dan pertama yang login. Penyerang kini terautentikasi sebagai administrator, tanpa pernah tahu password atau token apa pun.

Dari sana, serangan menyelesaikan dirinya sendiri lewat API produk itu sendiri. Route terautentikasi `/rest/v0/users/me/authentication_tokens` mengembalikan daftar ID login token yang bisa dipakai ulang untuk pengguna saat ini — token-token asli yang masih berfungsi dan bisa dipakai penyerang kapan saja. Trik objek kosong itu hanya dibutuhkan sekali; setelah itu, penyerang memegang token-token sah milik akun administrator.

Satu catatan jujur: penyerang tidak bisa memilih token mana yang dikembalikan. Bypass ini membutuhkan token pertama itu belum kedaluwarsa dan milik pengguna yang masih ada. Dalam praktik, pada konsol yang rutin dipakai admin untuk login, kondisi itu biasanya terpenuhi.

## Bagian terburuknya: tidak meninggalkan log

Dua detail membuat celah ini lebih buruk daripada kesan pertamanya. Pertama, serangan ini diam secara desain. Vates menyatakan bahwa dalam kasus eksploitasi yang berhasil, tidak ada log untuk mendeteksi akses yang tidak terautentikasi. Sistem autentikasi itu sendiri adalah hal yang di-bypass, jadi ia tidak mencatat apa pun tentang bypass tersebut — request itu terlihat, di dalam log, seperti request terautentikasi biasa. Log autentikasi yang bersih tidak membuktikan apa pun di sini. Satu-satunya cara melihat serangan ini adalah dengan memeriksa raw HTTP request, sebelum aplikasi mencatatnya, dan mencari pola cookie itu sendiri.

Kedua, celah ini ada di penanganan cookie REST API, yang berarti ia bisa dijangkau dari klien mana pun yang bisa mengirim HTTP request ke antarmuka web XO. Tidak ada pemeriksaan di sisi klien, tidak ada perilaku browser, tidak ada interaksi pengguna. Seluruh serangan adalah satu request.

## Apa yang ditinggalkan kampanye yang teramati

Vates memublikasikan metode deteksi dan indikator untuk kampanye yang mereka identifikasi, dan jejaknya layak diperiksa bahkan jika kamu sudah menambal di hari perbaikan dirilis. Jejak kampanye ini mencakup sebuah virtual machine bernama `pivot2` yang berjalan di infrastruktur yang dikompromikan — sebuah titik staging untuk pivot lebih jauh ke dalam jaringan korban — dan file-file persistence di host XCP-ng, termasuk entri cron di bawah `/etc/cron.d/zz-ustar*` dan file tersembunyi `/.ustar5` dan `/.ustar6`, plus `/etc/ld.so.preload`. Infrastruktur penyerang mencakup alamat 91.211.251.112 pada port 8001 dan sebuah Tor onion service, yang membuat lalu lintas command-and-control lebih sulit dilacak dan lebih sulit diblokir hanya dengan alamat IP.

Vates berhati-hati mencatat bahwa metode deteksinya hanya mencakup kampanye spesifik yang teridentifikasi sejauh ini. Eksploitasi oleh threat actor lain, dengan taktik dan infrastruktur berbeda, tidak bisa dikesampingkan — dan tidak adanya indikator yang dipublikasikan saja tidak cukup untuk menyimpulkan bahwa tidak ada kompromi yang terjadi.

## Apa yang harus dilakukan sekarang

**Tambal dulu.** Perbaikan dirilis bersamaan dengan advisory pada 10 November: upgrade ke Xen Orchestra 6.9.2 pada channel stable (xo-server 5.211.2) atau 6.10.1 pada channel latest (xo-server 5.213.1). Xen Orchestra Appliance terdampak pada versi yang sama dan membutuhkan upgrade yang sama. Instalasi dari source harus update ke build yang mengandung perbaikan (PR #10748). Konfirmasi versi yang berjalan di halaman About setelah upgrade — lalu tetap selidiki kemungkinan kompromi sebelum penambalan, karena perbaikan sudah keluar sejak 10 November dan jendela eksploitasi dihitung dalam hitungan minggu.

**Berburu, jangan cuma memeriksa log.** Cari di raw HTTP traffic kamu — log proxy, packet capture, log WAF — pola cookie `authenticationToken=j:%7B%7D` atau `authenticationToken=j:{}`. Request apa pun yang membawa nilai itu adalah upaya eksploitasi, berhasil atau tidak. Lalu periksa infrastrukturnya sendiri: cari virtual machine bernama `pivot2`, virtual machine yang membawa parameter `hvm_serial: file`, dan file-file persistence yang disebutkan di atas pada host kamu. Jika lingkunganmu tidak menyimpan log HTTP request untuk antarmuka manajemen, mulailah menyimpannya sekarang — dan perlakukan ketiadaan log sebagai celah, bukan sebagai bukti keamanan.

**Jika menemukan tanda-tanda kompromi, asumsikan yang terburuk.** Vates merekomendasikan memutar (rotate) semua password dan secret yang dipakai XO: proxy, backup remote (NFS, S3, Azure, SMB), akun root, pool secret, akun pengguna, secret OTP, dan kredensial mail server. Dan Vates merekomendasikan instalasi ulang penuh setelah kompromi yang terkonfirmasi, karena pembersihan saja tidak bisa menjamin setiap backdoor sudah hilang.

**Jika upgrade harus menunggu,** cabut XO dari internet — Vates bilang jangan mengeksposnya — dan batasi antarmuka web hanya ke jaringan tepercaya. Aturan reverse proxy atau WAF yang memblokir pola cookie token kosong bisa membantu sebagai penahan sementara, tapi Vates memperingatkan bahwa aturan itu bisa di-bypass dengan format lain. Tak satu pun dari ini menggantikan update.

## Pelajaran dari dua karakter

Ini adalah celah yang bisa dihentikan oleh satu baris validasi: periksa bahwa token yang di-decode adalah string sebelum menyerahkannya ke token provider. Ia duduk di sebuah parser yang dilewati setiap request login, di dalam sebuah konsol yang menjaga seluruh infrastruktur virtual, dan satu-satunya hal yang berdiri antara penyerang dan admin adalah pengecekan tipe yang tidak pernah ditulis.

Pola ini layak diingat jauh melampaui Xen Orchestra. Kapan pun kodemu men-decode input yang tidak tepercaya menjadi nilai bertipe longgar — JSON di dalam cookie, parameter query, objek yang di-deserialize — tanyakan apa yang terjadi ketika nilainya punya bentuk yang benar bagi parser tapi tipe yang salah bagi logika. Sebuah objek kosong bukanlah ketiadaan. Di lookup yang salah, ia adalah segalanya.

Tambal ke 6.9.2 atau 6.10.1, buru pola cookie itu di traffic-mu, dan perlakukan log autentikasi yang bersih sebagaimana adanya di sini: keheningan, bukan keamanan.

## Sumber

- Vates security advisory VSA-2026-062 — https://docs.vates.tech/security-advisories/advisories/2026/vates-sa-2026-062/
- Entri NVD untuk CVE-2026-133469 — https://nvd.nist.gov/vuln/detail/CVE-2026-133469
- Katalog Known Exploited Vulnerabilities CISA — https://www.cisa.gov/known-exploited-vulnerabilities-catalog?field_cve=CVE-2026-133469
- GitHub advisory GHSA-2r3w-c2vx-fv5g — https://github.com/vatesfr/xen-orchestra/security/advisories/GHSA-2r3w-c2vx-fv5g
