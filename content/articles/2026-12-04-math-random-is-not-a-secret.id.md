---
title: "Math.random() Bukan Rahasia: Bagaimana Randomness yang Bisa Ditebak Memalsukan Sesi Admin"
date: 2026-12-04
tags: [concept, randomness, session-security, cve]
excerpt: "Rejetto HFS membangun signing key session cookie-nya dari Math.random(), lalu membagikan output dari generator yang sama ke siapa pun yang mencoba login. Penyerang mengumpulkan beberapa respons, membangun ulang state generatornya, dan memalsukan sesi administrator — pelajaran bersih tentang kenapa 'terlihat acak' tidak sama dengan rahasia."
cover: /assets/covers/math-random-is-not-a-secret.jpg
---

Sebuah angka acak bisa terlihat sama sekali tidak bisa ditebak, tapi tetap menjadi rahasia yang buruk. Perbedaan itu — antara angka yang hanya terlihat berserakan dan angka yang benar-benar tidak bisa dibangun ulang oleh penyerang — adalah inti cerita di balik [[CVE]]-2026-61500, celah kritis di Rejetto HFS yang dimasukkan [[CISA]] ke katalog [[KEV]] pada 30 November 2026 dengan tenggat patch federal 3 Desember.

HFS adalah web file server gratis dan open-source yang di-self-host orang untuk berbagi file. Pada versi 3.0.0 sampai 3.2.0, ia menurunkan [[signing key]] untuk [[session cookie]]-nya dari [[Math.random()]], generator praktis bawaan JavaScript. Lebih buruk lagi, alur login-nya membocorkan output dari generator yang sama ke client yang belum terautentikasi. Kumpulkan sejumlah kecil respons login, bangun ulang state internal generatornya, pulihkan signing key-nya, palsukan sesi administrator yang valid, lalu gunakan fitur konfigurasi `server_code` untuk [[remote code execution]]. Tanpa password sama sekali. Celah ini berskor 9,3 pada [[CVSS]] v4.0 (9,8 pada v3.1), dan bukan teori: GreyNoise mengamati kelompok yang mereka lacak sebagai GT13 mengompromikan sebuah server HFS pada 2 Oktober 2026 dan memakainya sebagai relay operasional dalam serangan yang mengompromikan dua lusin server manajemen Check Point Security di 22 organisasi antara 17 Oktober dan 2 November.

Perbaikannya sudah ada sejak 13 Juli 2026, ketika Rejetto merilis HFS 3.2.1. Jadi ini sebenarnya bukan cerita tentang patch yang belum ada. Ini cerita tentang kesalahan kategori yang terus berulang di codebase nyata — dan yang bisa kamu audit dalam satu sore.

## Terlihat acak bukan berarti tidak bisa ditebak

Setiap [[PRNG]] — pseudo-random number generator — adalah mesin deterministik. Ia memegang state internal, dan setiap output dihitung dari state itu dengan algoritma tetap. Beri dua salinan state yang sama, dan keduanya menghasilkan aliran yang identik selamanya. Determinisme itu adalah fitur untuk simulasi, game, dan mengacak playlist: cepat, bisa direproduksi, cukup bagus.

Keamanan butuh sesuatu yang lebih kuat: [[CSPRNG]], generator yang aman secara kriptografis, dirancang agar melihat berapa pun output tidak memberi tahu apa pun yang berguna tentang state atau tentang output sebelum dan sesudahnya. Bedanya bukan kualitas statistik. Generator yang lemah bisa lolos semua tes "apakah ini terlihat acak?" sambil tetap bisa dibalik sepenuhnya oleh orang yang tahu algoritmanya — dan algoritmanya tidak pernah rahasia.

`Math.random()` jelas berada di sisi kepraktisan. Di V8, engine JavaScript di balik Node.js dan Chrome, ia ditopang [[xorshift128+]], algoritma non-kriptografis cepat yang output-nya bisa dijalankan mundur. Amati cukup banyak nilai dan state internalnya terbongkar; begitu state didapat, setiap nilai lain yang pernah dihasilkan generator itu — termasuk yang dihasilkan lebih awal — menjadi bisa dihitung. Dokumentasinya sudah bertahun-tahun memperingatkan bahwa `Math.random()` tidak boleh dipakai untuk apa pun yang berkaitan dengan keamanan. HFS memakainya untuk satu nilai yang paling perlu tetap rahasia.

## Dua kesalahan yang saling mengalikan

Generator lemah saja sudah buruk. HFS memasangkannya dengan kebocoran, dan kombinasinya yang membuat serangan ini praktis.

**Kesalahan pertama: rahasianya berasal dari generator lemah.** Ketika tidak ada signing key yang dikonfigurasi, HFS membuatnya dengan helper yang dibangun di atas `Math.random()`. [[signing key]] adalah yang membuat server bisa memercayai cookie-nya sendiri: isi cookie bisa dibaca client, tapi tanda tangannya membuktikan server yang menerbitkannya. Siapa pun yang mengetahui key-nya bisa mencetak cookie yang akan diterima server sebagai asli — termasuk cookie yang menyatakan "pengunjung ini administrator." Signing bukan enkripsi, dan memang tidak pernah dimaksudkan menyembunyikan isi; ia hanya bekerja selama key-nya tetap rahasia.

**Kesalahan kedua: generator yang sama berbicara ke orang asing.** Selama handshake login yang belum terautentikasi, HFS memberikan identifier numerik yang dihasilkan aliran generator yang sama persis itu ke client. Setiap percobaan login dengan demikian membocorkan sampel segar dari mesin yang telah menghasilkan signing key. Penyerang tidak perlu menebak apa pun atau mem-brute-force keyspace; mereka cukup meminta output ke server, menyelesaikan state-nya, lalu memutar aliran itu mundur sampai ke key-nya.

Salah satu kesalahan saja masih bisa selamat. Key yang kuat dengan halaman login yang bocor hanya membocorkan angka tak berbahaya. Generator lemah yang output-nya tidak pernah keluar server tetap salah, tapi jauh lebih sulit dieksploitasi. Bersama-sama, keduanya mengubah "acak" menjadi "bisa dibangun ulang", dan bisa dibangun ulang menjadi akses admin. Pola itu — primitif lemah plus oracle yang mengekspos output-nya — layak dihafal, karena ia muncul jauh melampaui satu file server ini.

## Kenapa celah patch lebih penting daripada bug-nya

Rejetto memperbaiki celah ini di 3.2.1 pada 13 Juli 2026, mengganti pembuatan key yang bisa ditebak dengan randomness yang aman secara kriptografis. Lini rilis saat ini sudah bergerak sejak itu — 3.4.2 dirilis 24 November. Namun honeypot VulnCheck melihat probing ke server rentan di awal Oktober, GreyNoise menyaksikan GT13 mengambil alih satu server pada 2 Oktober, dan Shadowserver masih melacak lebih dari 900 instance HFS terekspos online. Entri KEV CISA, dengan tenggat federal tiga hari dan kewajiban [[forensic triage]], pada dasarnya adalah pernyataan resmi bahwa server yang belum di-patch harus diasumsikan sudah dikompromikan sampai diperiksa, bukan sekadar ketinggalan versi.

Itulah aritmetika tidak nyaman dari software self-hosted: patch yang sudah ada dan patch yang sudah terpasang adalah dua peristiwa berbeda, kadang terpisah berbulan-bulan. File server yang dinyalakan untuk proyek akhir pekan diam-diam menjadi infrastruktur permanen, dan tidak ada yang memiliki jadwal update-nya. Penyerang tahu ini, itulah kenapa box HFS yang dikompromikan berharga bagi GT13 bukan karena file di dalamnya, melainkan sebagai relay — pijakan yang terlihat bersih untuk menyerang organisasi lain.

## Audit kode-mu sendiri untuk pola ini

Kamu tidak perlu menjalankan HFS untuk punya bug ini. Cari di codebase-mu randomness praktis di mana pun dekat keputusan keamanan:

```bash
grep -rn "Math.random" src/ --include="*.js" --include="*.ts"
grep -rn "random.random\|randint\|mt_rand\|rand()" src/
```

Lalu ajukan satu pertanyaan ke setiap hasil: apakah nilai ini perlu tetap rahasia atau tidak bisa ditebak? Session identifier, token reset password, API key, signing key, kode sekali pakai, dan salt password semuanya gagal tes itu jika berasal dari generator non-kriptografis. Begitu juga URL "tidak bisa ditebak" dan link undangan — tidak bisa ditebak adalah properti keamanan, dan ia membutuhkan [[entropy]] sungguhan.

Penggantinya membosankan, dan memang itu intinya. Di Node.js:

```javascript
import { randomBytes, randomUUID } from "node:crypto";

const signingKey = randomBytes(32);   // untuk secret dan key
const sessionId = randomUUID();       // untuk identifier
```

Di browser, `crypto.getRandomValues()` dan `crypto.randomUUID()` melakukan tugas yang sama. Di Python, modul `secrets` ada persis agar kamu tidak pernah meraih `random` saat mencetak token. Setiap platform mainstream menyediakan CSPRNG; memakainya hanya butuh satu nama fungsi yang berbeda.

Dua kebiasaan lagi menutup separuh kedua pola HFS. Pertama, jangan pernah mengekspos output generator mentah — atau apa pun yang diturunkan secara reversibel darinya — ke client yang belum terautentikasi; identifier yang kamu bagikan juga harus berasal dari CSPRNG, agar kebocoran tidak mengungkap apa pun. Kedua, perlakukan signing key sebagai secret yang bisa dirotasi: hasilkan dengan entropy penuh, simpan di luar codebase, dan siapkan cara menggantinya yang membatalkan setiap sesi yang masih berlaku. Jika operator HFS merotasi key saat upgrade, cookie palsu akan mati bersama patch-nya.

## Jika kamu menjalankan HFS

Upgrade ke 3.2.1 atau lebih baru — idealnya rilis saat ini — dan restart service-nya, lalu konfirmasi versi yang berjalan alih-alih memercayai file unduhannya. Karena eksploitasi mendahului pencantuman KEV hampir dua bulan, patch saja bukan akhir: rotasi password administrator dan secret apa pun yang bisa dibaca server, dan cari jejak yang digambarkan GreyNoise, seperti ledakan request login tanpa autentikasi yang diikuti aksi administratif, SSH key yang tidak dikenal, serta perubahan `server_code` atau middleware yang tidak diharapkan. Update menutup lubangnya; ia tidak mengusir siapa pun yang sudah di dalam.

## Aturan yang perlu dipegang

Randomness punya dua tugas yang terlihat identik dari luar. Satu adalah variasi: acak playlist, beri jitter pada timer retry, sebarkan partikel. Satunya lagi adalah kerahasiaan: key, token, dan sesi yang tidak boleh bisa diprediksi atau dibangun ulang penyerang. `Math.random()` dibuat untuk tugas pertama dan diam-diam bencana untuk tugas kedua — bukan karena angkanya terlihat berpola, tapi karena state-nya bisa dipulihkan dari output-nya.

Jadi pegang aturan yang cukup sederhana untuk ditempel di monitor: jika menebak angkanya akan menyakitkan, hasilkan dengan CSPRNG, dan jangan pernah biarkan generator yang membuat secret-mu berbicara ke orang asing. HFS mempelajari pelajaran itu di depan publik, pada skor 9,3. Codebase-mu bisa mempelajarinya dari sebuah grep.

## Sumber

- BleepingComputer — "CISA orders federal agencies to patch HFS servers by Thursday" — https://www.bleepingcomputer.com/news/security/cisa-orders-feds-to-patch-critical-hfs-flaw-exploited-in-attacks-by-thursday/
- Ostorlab — "Rejetto HFS Session Forgery to RCE, Exploited (CVE-2026-61500)" — https://blog.ostorlab.co/rejetto-hfs-session-forgery-rce-cve-2026-61500.html
- SecurityAffairs — "U.S. CISA adds Rejetto HTTP File Server and TYPO3 CMS flaws to its Known Exploited Vulnerabilities catalog" — https://securityaffairs.com/204439/security/u-s-cisa-adds-rejetto-http-file-server-and-typo3-cms-flaws-to-its-known-exploited-vulnerabilities-catalog.html
- Beazley Security Labs — "Critical Remote Code Execution Vulnerability in Rejetto HTTP File Server Under Active Exploitation (CVE-2026-61500)" — https://labs.beazley.security/advisories/BSL-A1255
