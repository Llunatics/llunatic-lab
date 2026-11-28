---
title: "Pelanggaran Todoist: Bagaimana Satu Kredensial Curian Merangkai Jalan ke Sistem Produksi"
date: 2026-11-29
tags: [case-breakdown, todoist, credential-theft, incident-response]
excerpt: "Antara 22 dan 23 November, satu kredensial developer yang dicuri membuat penyerang menulis ulang workflow CI, merebut sistem sign-in karyawan, lalu masuk ke database produksi Todoist — membocorkan alamat email dan password hash berusia satu dekade milik sekitar 6% pengguna. Pelanggaran ini adalah contoh klasik credential chaining, dan utang teknis yang sudah lama kedaluwarsa."
cover: /assets/covers/todoist-breach-stolen-credential-chain.jpg
---

Daftar tugas Anda tahu banyak hal tentang Anda. Ia tahu proyek Anda, tenggat Anda, ide-ide setengah jadi — dan, bagi banyak orang, password Anda. Pada 23 November 2026, seorang penyerang masuk ke sistem produksi Todoist dan menghabiskan sore hari mengobok-obok data semacam itu. Jalan masuknya bukan zero-day, bukan kegagalan firewall, dan bukan email phishing ke pengguna. Jalan masuknya adalah satu kredensial developer yang dicuri — dan rantai kepercayaan yang membuat satu kredensial itu membuka semua pintu berikutnya.

Inilah anatomi rantai itu, berdasarkan laporan insiden Todoist sendiri, dan apa artinya bagi siapa pun yang membangun software atau menyimpan rahasia di aplikasi catatan.

## Rantainya, jam demi jam

Todoist mempublikasikan timeline detail serangan ini, dan isinya seperti tur berpemandu menyusuri [[lateral movement]] modern — setiap langkah kecil, setiap langkah membuka pintu berikutnya.

**22 November, 14:04 UTC.** Penyerang pertama kali memakai kredensial curian yang terikat ke sistem [[version control]] Todoist. Alih-alih sekadar membaca kode lalu pergi, mereka mengubah automated workflow di tiga repositori. Workflow-workflow itu berjalan dengan hak akses yang tidak dimiliki penyerang — jadi merusaknya adalah cara memanen kredensial *tambahan*. Penyerang juga bisa membaca source code Todoist selama jendela ini. Todoist menyatakan investigasinya tidak menemukan perubahan pada application code.

**23 November, 06:06 UTC.** Salah satu kredensial hasil panen membuka workflow otomasi infrastruktur, yang menyerahkan kepada penyerang kredensial administratif untuk sistem yang dipakai karyawan untuk sign in — [[identity provider]] internal perusahaan.

**06:33–06:54 UTC.** Penyerang mengubah pengaturan autentikasi seorang karyawan lalu sign in ke infrastruktur cloud Todoist *sebagai karyawan itu*. Pada titik ini penyerang bukan lagi orang luar yang mengutak-atik repositori. Bagi platform cloud, mereka adalah karyawan yang sah.

**08:20–08:22 UTC.** Penyerang membuat akun-akun tambahan di dalam infrastruktur — langkah [[persistence]], supaya kehilangan satu kredensial pun tidak mengunci mereka keluar.

**09:08 UTC dan seterusnya.** Penyerang mengakses production database dan menjalankan perintah di dalam infrastruktur produksi.

**12:45–12:51 UTC.** Penyerang mengekspor dan mengunduh file berisi catatan akun.

**13:05–17:12 UTC.** Penyerang melakukan query tertarget untuk token akun, mengakses mailbox Outlook yang terhubung, dan mencari kredensial di konten pelanggan.

**17:01 UTC.** Monitoring keamanan Todoist menandai adanya akun administrator yang tak terduga, dan respons insiden dimulai. Dalam 41 menit, tim menonaktifkan access key buatan penyerang di akun produksi utama, menghapus akun-akun buatan penyerang, dan membatasi remote command execution.

Seluruh penyusupan, dari pemakaian pertama kredensial curian sampai pengusiran, berlangsung sekitar 27 jam. Penyerang menghabiskan kira-kira empat jam di antaranya di dalam production database.

## Apa saja yang diambil

Todoist membagi akun yang terdampak ke dalam empat kelompok, dengan irisan yang minimal:

- **Sekitar 6% pengguna:** alamat email, [[password hash]], dan tanggal pembuatan akun. Mereka adalah pengguna yang passwordnya disimpan dengan metode lama — salted [[SHA-1]] — karena mereka belum pernah mengganti password sejak Todoist berhenti memakai metode itu *lebih dari satu dekade lalu*. Todoist blak-blakan soal ini: "We should have retired support for it sooner and have now done so." Hash SHA-1 yang diberi salt memang bukan password teks polos, tapi SHA-1 cukup cepat sehingga password yang lemah bisa dipecahkan dengan menebak dalam skala besar — itulah mengapa usia metode hashing lebih penting daripada keberadaan salt.
- **Sekitar 0,003% pengguna:** [[API token]] Todoist dan token integrasi Slack. Untuk sebagian kecil lagi, penyerang memakai API token yang bocor untuk menarik data proyek, task, dan komentar lewat endpoint `/sync` API Todoist.
- **Sekitar 0,001% pengguna:** konten yang menyerupai kredensial. Penyerang mencari teks task dan komentar, nama file lampiran, dan nama proyek dengan kata kunci seperti `seed`, `seed phrase`, `mnemonic`, `private key`, `metamask`, dan `recovery phrase`, ditambah format yang dikenali untuk API key, kredensial cloud, dan Slack webhook. Scanner otomatis kemudian memperluas jangkauan ke pola kredensial GitHub, AWS, Google, Azure, Cloudflare, OpenAI, Anthropic, Stripe, Slack, Discord, Telegram, dan banyak lagi. Pencarian manual mengembalikan 300–320 karakter pertama dari entri yang cocok; scanner otomatis meminta hingga 700 karakter. Entri yang pendek bisa jadi tertangkap utuh.
- **Sekitar 0,001% pengguna:** mailbox Outlook yang terhubung. Memakai kredensial yang dicuri dari add-in Todoist for Outlook, penyerang meminta subjek email, informasi pengirim, 255 karakter pertama isi pesan, dan nama lampiran — preview dari 10 pesan terbaru di tiap mailbox, plus pencarian kata kunci seperti `password`, `api key`, `AWS`, `VPN`, dan nama-nama bursa kripto.

Todoist menyatakan tinjauannya terhadap sesi sign-in baru tidak menemukan indikasi penyerang sign in langsung ke akun pelanggan yang terdampak. Perusahaan menonaktifkan password yang terdampak, mencabut API token, memutuskan aplikasi [[OAuth]] yang terhubung, dan mengakhiri sesi aktif. Mereka juga menonaktifkan add-in Outlook sepenuhnya pada 24 November dan sejak itu mewajibkan persetujuan ulang.

Satu fakta yang *tidak* diketahui Todoist: bagaimana kredensial aslinya dicuri. Teori utama mereka adalah perangkat seorang karyawan mungkin telah dikompromikan — tapi mereka menegaskan hal itu belum terkonfirmasi.

## Mengapa pelanggaran ini layak dipelajari

Tiga pelajaran menonjol, dan tidak satu pun spesifik untuk Todoist.

**1. CI/CD adalah sistem identitas, bukan sekadar alat build.** Penyerang tidak pernah membobol server. Mereka mengedit file workflow, dan hak akses workflow itu sendiri yang menyelesaikan sisanya. Setiap pipeline [[CI/CD]] adalah mesin yang menjalankan kode dengan kredensial kuat — dan kredensial apa pun yang bisa mengubah pipeline pada dasarnya adalah kredensial untuk semua yang bisa dijangkau pipeline itu. Kalau workflow Anda bisa membaca kredensial cloud, sistem version control Anda *adalah* perimeter produksi Anda. Perlakukan akses tulis ke repositori dengan semestinya: wajibkan review untuk perubahan workflow, pin action ke hash, dan beri workflow izin sesempit mungkin yang masih berfungsi.

**2. Password hash lawas adalah utang yang bunganya terus berjalan.** Kelompok 6% itu bukan terkena karena password mereka lemah di tahun 2026. Mereka terkena karena metode hashing yang sudah dipensiunkan lebih dari sepuluh tahun lalu masih diam-diam dihormati untuk akun yang tak pernah mengganti password. Algoritma [[hashing]] tidak kedaluwarsa dengan berisik — ia duduk di database, bekerja dengan baik, sampai suatu hari seseorang mengunduh file itu. Kalau sistem Anda masih memverifikasi format hash lawas apa pun, paksakan migrasi: saat login berikutnya, hash ulang dengan algoritma modern, dan tetapkan tenggat setelah itu akun yang belum bermigrasi wajib reset. Todoist mempelajari ini di depan publik; semua orang lain bisa mempelajarinya gratis.

**3. Aplikasi to-do Anda adalah brankas rahasia, entah Anda merencanakannya atau tidak.** Bagian paling mengungkapkan dari insiden ini adalah daftar belanja penyerang: seed phrase, private key, API token, password Wi-Fi. Mereka tidak mencari task di Todoist. Mereka mencari *kredensial* — karena mereka tahu, dengan benar, bahwa orang menempelkan rahasia ke task manager, aplikasi catatan, dan komentar. Setiap aplikasi yang menyimpan teks tulisan pengguna adalah calon tempat penyimpanan kredensial, dan penyerang sudah belajar meng-grep-nya. Kalau sebuah rahasia tinggal di task, komentar, atau catatan, anggap saja ia bisa dicari, disalin, dan dipakai — dan taruh di secrets manager yang sesungguhnya.

## Apa yang harus dilakukan

**Kalau Anda memakai Todoist:** periksa apakah Anda menerima email dari `no-reply@notify.todoist.com`. Kalau tidak, Todoist menyatakan tidak ada yang perlu dilakukan. Kalau ya, ikuti instruksi di email itu — reset password Anda, ubah juga di layanan lain tempat Anda memakai ulang password yang sama, sambungkan ulang integrasi Slack dan Outlook, dan putar ulang API token atau rahasia apa pun yang pernah Anda tempel ke task atau komentar. Menghapus kontennya tidak membantu: rahasia yang sudah disalin tetap berlaku sampai Anda mencabutnya. Dan waspadai email phishing yang menyamar sebagai pemberitahuan Todoist — perusahaan menyatakan mereka tidak akan pernah meminta password Anda atau meminta Anda memasang software terkait insiden ini.

**Kalau Anda membangun software:** audit apa saja yang bisa dijangkau workflow CI Anda. Workflow yang bisa membaca kredensial cloud adalah kredensial itu sendiri. Berlakukan token berumur pendek, batasi perubahan apa saja yang bisa memicu workflow sensitif, dan tambahkan review otomatis yang menandai perubahan pada file workflow dan apa pun yang bisa mengekspor data — persis seperti yang kini ditambahkan Todoist. Tinjau format hash lawas Anda dengan urgensi yang sama seperti saat Anda menangani kerentanan aktif, karena bagi penyerang yang memegang file unduhan, format itu adalah satu kerentanan.

**Kalau Anda menjalankan sistem identitas:** kredensial admin untuk sistem sign-in karyawan adalah kunci utama. Pantau akun administrator yang tak terduga dan perubahan pengaturan autentikasi seperti Anda memantau pelanggaran — karena memang itulah pelanggarannya. Todoist menangkap penyusup lewat sinyal itu, sekitar empat jam setelah penyerang mencapai produksi. Tanpa sinyal itu, timeline-nya bisa jauh lebih panjang.

## Intinya

Pelanggaran Todoist tidak melibatkan kerentanan eksotis dan tidak melibatkan malware canggih. Yang ada hanyalah kredensial curian, pipeline yang terlalu percaya, sistem identitas dengan terlalu banyak kuasa di satu tempat, dan format hash berusia satu dekade yang tak pernah dipaksa pensiun. Setiap mata rantai itu secara terpisah tampak wajar. Bersama-sama, mereka membawa penyerang dari sebuah repositori ke database produksi dalam waktu kurang dari sehari.

Keamanan jarang dikalahkan oleh satu kegagalan besar. Ia dikalahkan oleh rantai — dan rantai dibangun dari kepercayaan-kepercayaan kecil yang biasa, yang sudah berhenti kita perhatikan. Audit milik Anda sebelum orang lain yang menapaki jalannya.
