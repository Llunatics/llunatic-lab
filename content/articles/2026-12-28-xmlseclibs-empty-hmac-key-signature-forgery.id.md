---
title: "Ditandatangani dengan Ketiadaan: Bagaimana HMAC Key Kosong Memalsukan XML Signature"
date: 2026-12-28
tags: [concept, xml-signature, saml, php]
excerpt: "Pada 26 Desember 2026, xmlseclibs menambal CVE-2026-160417: pemeriksaan signature-nya menerima HMAC key kosong, sehingga siapa pun bisa menandatangani XML palsu - termasuk assertion login - dengan secret yang benar-benar tidak ada. Bug-nya kecil; pelajaran soal apa yang sebenarnya dibuktikan verifikasi tidak kecil."
cover: /assets/covers/xmlseclibs-empty-hmac-key-signature-forgery.jpg
---

Pemeriksaan signature seharusnya menjawab satu pertanyaan: apakah seseorang yang memegang secret menyetujui dokumen ini persis seperti adanya? Pada 26 Desember 2026, library PHP xmlseclibs merilis versi 3.2.1 dan 5.0.3 untuk menutup kasus di mana jawabannya "ya", padahal tidak ada seorang pun yang memegang secret apa pun. Celah itu, dilacak sebagai [[CVE]]-2026-160417 dan dinilai [[CVSS]] v4.0 9.1 oleh VulnCheck selaku otoritas penomorannya, membuat XML palsu lolos verifikasi ketika [[HMAC]] key yang dipakai untuk memeriksanya kosong - atau, pada rilis 3.x yang lebih lama, tidak pernah dimuat sama sekali.

Kedengarannya seperti edge case sempit. Padahal tidak. xmlseclibs berada di bawah library [[SAML]] yang banyak dipakai seperti onelogin/php-saml dan simplesamlphp/saml2, pipa di balik sebagian besar login [[single sign-on]]. Ketika dokumen yang diperiksa adalah assertion login yang berkata "orang ini administrator", signature yang terverifikasi dengan ketiadaan adalah authentication bypass berkostum kriptografi.

## Apa yang sebenarnya dibuktikan verifikasi

Mulai dari konsepnya, karena bug ini hanya masuk akal setelah konsepnya jelas. [[XML signature]] tidak mengenkripsi apa pun. Ia menempelkan sebuah nilai yang dihitung dari dokumen ditambah sebuah key. Verifier menghitung ulang nilai itu lalu membandingkannya. Kalau keduanya cocok, verifier menyimpulkan dokumen tidak diubah dan dibuat oleh pemegang key yang sesuai.

Ada dua keluarga. Pada signature asimetris (RSA, ECDSA), penanda tangan memakai private key dan siapa pun bisa memverifikasi dengan public key; pemalsuan menuntut pencurian separuh private-nya. Pada HMAC, kedua sisi berbagi satu secret: key yang sama menandatangani dan memverifikasi. Simetri itulah seluruh argumen keamanannya - kalau hanya kamu dan identity provider yang tahu secret-nya, HMAC yang cocok membuktikan dokumen berasal dari salah satu dari kalian.

Perhatikan asumsi penopangnya: secret itu ada dan bersifat rahasia. String kosong tidak memenuhi keduanya. HMAC yang dihitung dengan key kosong adalah nilai yang bisa direproduksi siapa pun di Bumi, karena "secret"-nya adalah pengetahuan publik - ia adalah ketiadaan. Verifier yang menerimanya tidak memverifikasi identitas; ia memverifikasi aritmetika.

## Bagaimana ketiadaan menjadi key yang sah

Advisory-nya (GHSA-mwcm-wf7h-hmgq, dilaporkan oleh Rahil Sahu) menjelaskan mekanismenya dengan presisi. Di `XMLSecurityKey::verifySignature()`, sebuah helper memutuskan apakah key yang dimuat layak menjadi material HMAC. Helper itu ada untuk menolak certificate atau public key yang keliru dipakai sebagai HMAC secret, dan ia menjawab "layak" untuk `null` dan string kosong, karena keduanya tidak mengandung struktur certificate yang bisa dideteksi. PHP lalu diam-diam mengubah `null` menjadi `''` saat menghitung `hash_hmac()`, dan signature yang diharapkan menjadi HMAC dokumen di bawah key kosong - persis nilai yang akan dihitung penyerang di rumahnya.

Separuh keduanya adalah [[algorithm confusion]]: siapa yang memilih algoritmanya? Pada 3.x, pola umum `XMLSecurityDSig::locateKey()` membaca algoritma signature dari dokumen yang masuk itu sendiri lalu membangun objek key untuknya, tanpa memuat material key apa pun. Jadi penyerang mengirim XML yang mendeklarasikan HMAC-SHA1, aplikasi dengan patuh membangun HMAC key yang belum terisi, dan verifikasi membandingkan signature key-kosong milik penyerang dengan perhitungan key-kosong miliknya sendiri. Cocok. Dokumen memilih gemboknya, dan gemboknya tidak punya lubang kunci.

Paparan bergantung pada branch. Sebelum 3.2.1, key yang belum terisi dan yang kosong diterima secara default. Pada 4.0.0 sampai 4.0.2, key belum terisi ditolak tetapi yang kosong masih lolos. Pada 5.0.0 sampai 5.0.2, key kosong lolos hanya jika HMAC-SHA1 diaktifkan lewat legacy mode atau daftar allowed algorithms, atau jika `verifySignature()` dipanggil langsung. Aplikasi yang selalu memuat secret, certificate, atau public key yang tidak kosong tidak terdampak - kalimat terpenting di advisory itu, dan kalimat yang kebanyakan tim tidak bisa jawab tentang kode mereka sendiri tanpa melihat.

## Mengapa "tidak terdampak" sulit diklaim

Inilah bagian yang tidak nyaman. Kebanyakan aplikasi tidak pernah memanggil xmlseclibs secara langsung; ia datang sebagai dependency transitif dari library SAML, dan jalur verifikasinya dirakit dari konfigurasi: path certificate di sini, secret dari environment variable di sana. Kalau environment variable itu hilang di satu deployment, nilai config default-nya string kosong, atau jalur fallback membangun key dari dokumen, aplikasi bisa tergelincir ke pola rentan tanpa satu baris kode pun yang jelas-jelas salah.

Itulah pelajaran yang bisa digeneralisasi, dan jangkauannya jauh melampaui PHP. Setiap rutin verifikasi punya tiga input: dokumen, algoritma, dan key. Keamanan menuntut verifier - bukan dokumen - yang mengunci algoritma, dan menuntut key hadir serta tidak remeh sebelum perbandingan apa pun terjadi. Pemeriksaan yang tetap jalan ketika inputnya hilang bukanlah [[fail closed]]; itu fail open dengan langkah ekstra. Perbaikan di 3.2.1 adalah satu baris penalaran persis ini: terima hanya key skalar yang bentuk string-nya tidak kosong. Versi 5.0.3 melangkah lebih jauh dan melempar exception eksplisit, karena dalam kode keamanan, crash yang keras mengalahkan "ya" yang senyap.

Juga tidak ada key yang bisa dirotasi sesudahnya. Key kosong tidak pernah menjadi secret, jadi tidak ada yang bisa dicabut - tetapi assertion apa pun yang pernah diterima jalur itu patut dicurigai, dan signature palsu meninggalkan verifikasi sukses di log, bukan error. Per 27 Desember 2026, belum ada eksploitasi di dunia nyata yang dilaporkan dan CVE ini tidak ada di katalog Known Exploited Vulnerabilities milik CISA. Namun pemalsuannya bisa direproduksi siapa pun yang bisa mengirim dokumen, jadi status itu harus diperlakukan sebagai keunggulan awal, bukan vonis.

## Apa yang harus dilakukan

1. **Inventarisasi dependency-nya, termasuk salinan transitif.**

```bash
composer show robrichards/xmlseclibs
composer why robrichards/xmlseclibs
grep -n -A 3 '"name": "robrichards/xmlseclibs"' composer.lock
```

2. **Upgrade ke jalur yang sudah ditambal.** Pindahkan instalasi 1.x, 2.x, dan 3.x ke 3.2.1 atau lebih baru, dan instalasi 4.x atau 5.x ke 5.0.3 atau lebih baru - tidak ada patch 4.x, jadi pengguna 4.x menyeberangi major version dan harus menguji jalur signature mereka. Lalu deploy ulang dan buat ulang container; perubahan lock file tidak mengubah proses yang sedang berjalan.

3. **Audit jalur verifikasinya, bukan cuma versinya.** Cari referensi `locateKey` dan HMAC-SHA1, lalu baca kode di sekitarnya: apakah key atau certificate asli selalu dimuat sebelum `verify()` berjalan, di setiap jalur, termasuk jalur error dan fallback? Kalau belum bisa upgrade segera, memuat key tidak kosong di semua tempat adalah workaround-nya - tetapi ia harus mencakup SAML, SOAP, dan XML kustom sekaligus, karena satu jalur yang terlupa membiarkan pintunya terbuka.

4. **Kunci algoritma di sisi verifier.** Putuskan di konfigurasi kamu sendiri algoritma signature apa saja yang diterima, dan tolak dokumen yang mendeklarasikan selain itu. Begitu dokumen yang memilih algoritma, kamu tinggal berjarak satu keanehan library dari memverifikasi dengan key apa pun yang ada di kepala penyerang.

5. **Periksa log untuk algoritma yang salah.** Kalau deployment kamu mengharapkan assertion RSA atau ECDSA, cari HMAC-SHA1 yang muncul di metadata signature. Temuan adalah petunjuk, bukan bukti - sebagian deployment memakai HMAC secara sah - tetapi korelasikan dengan akun dan aksi yang tidak bisa kamu jelaskan.

## Vonisnya

CVE-2026-160417 adalah bug satu baris dengan moral buku teks: pemeriksaan signature membuktikan kepemilikan secret hanya jika kodenya menolak berjalan tanpa secret. "Kosong" harus diperlakukan sebagai "tidak ada", tidak ada harus berarti tolak, dan algoritma harus datang dari kebijakan verifier, tidak pernah dari dokumen yang minta dipercaya. Tambal xmlseclibs ke 3.2.1 atau 5.0.3, lalu baca jalur verifikasi kamu sendiri dan ajukan pertanyaan yang dipaksakan bug ini: kalau key-nya diam-diam gagal dimuat malam ini, apakah login saya akan gagal - atau justru mulai menerima signature dari siapa pun?

## Sumber

- Ostorlab, "xmlseclibs Signature Forgery via Empty HMAC Key (CVE-2026-160417)", 27 Desember 2026 - https://blog.ostorlab.co/xmlseclibs-signature-forgery-empty-hmac-cve-2026-160417.html
- Valitron, "Flash: Forged XML signatures via empty HMAC key in xmlseclibs (CVE-2026-160417)", 27 Desember 2026 - https://www.valitron.se/lang/en/news/2026-12-27-xmlseclibs-cve-2026-160417/
- ForeThreat, "xmlseclibs fixes a signature forgery flaw that accepts an empty HMAC key", 26 Desember 2026 - https://forethreat.com/news/xmlseclibs-cve-2026-160417-signature-forgery-dec-2026/
