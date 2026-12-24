---
title: "Rotasi Secret-nya, Penyusupnya Tetap Tinggal: Storm-3429 dan Breach Ivanti ITSM"
date: 2026-12-25
tags: [case-breakdown, ivanti, entra-id, supply-chain]
excerpt: "Penyerang mencapai database kredensial integrasi yang disimpan pelanggan di service desk cloud Ivanti, lalu sign-in ke tenant Microsoft pelanggan sebagai aplikasi tepercaya. Pelajaran paling tajamnya bukan pencuriannya - melainkan bahwa di beberapa tenant penyerang menerbitkan secret barunya sendiri, sehingga merotasi secret yang dicuri tidak mengusir siapa pun."
cover: /assets/covers/ivanti-itsm-storm-3429-self-issued-secrets.jpg
---

Setiap rencana incident response punya momen yang memuaskan: kredensial yang dicuri ketemu, dirotasi, dan kunci penyusup berhenti bekerja. Breach [[ITSM]] Ivanti adalah studi kasus kenapa momen itu bisa jadi ilusi. Di beberapa tenant pelanggan, penyerang memakai kunci curian itu untuk mencetak kunci baru miliknya sendiri - dan kunci baru itu tetap hidup setelah kunci aslinya dirotasi.

## Apa yang terjadi

Platform IT Service Management cloud milik Ivanti adalah service desk yang oleh banyak organisasi dihubungkan ke segala hal: email, identity, chat, database, dan tools vendor lain. Agar integrasi itu jalan, pelanggan menyimpan kredensial di platform tersebut - [[client secret]], [[API token]], password bind account, sampai private key sertifikat.

Ivanti pertama mencatat aktivitas mencurigakan di satu environment cloud pada 17 Desember 2026. Pada 20 Desember, login mencurigakan terlihat di environment lain, awalnya dari Hong Kong, Tiongkok daratan, dan Singapura. Pada 21 Desember, Ivanti menangguhkan semua environment ITSM cloud dan menghentikan layanan VPN, BIDS, dan Anonymous User sebagai langkah pencegahan. Tidak ada estimasi waktu pemulihan, dan Ivanti menyatakan sifat serangan ini membuat failover ke infrastruktur disaster recovery tidak memungkinkan.

Inti insidennya adalah sebuah database. Ivanti mengonfirmasi penyerang mengakses database yang menyimpan kredensial yang dibagikan pelanggan ke layanan hosted tersebut. Pada 22 Desember pesannya dipertegas: kredensial yang dibagikan semua pelanggan komersial ITSM cloud harus dianggap compromised dan dirotasi, dan ratusan pelanggan melaporkan percobaan eksploitasi memakai kredensial itu. Ivanti menyatakan tidak melihat kompromi data tiket di dalam ITSM kecuali pada satu pelanggan, yang sudah dihubungi langsung. Ivanti juga menyatakan saat ini tidak percaya ada celah [[zero-day]] yang dipakai; serangan ini menyalahgunakan fungsi sah produk, digerakkan tooling AI otomatis termasuk framework bernama ARTEX.

## Sisi tenant: Storm-3429

Microsoft melacak aktivitas lanjutan di tenant pelanggan dengan nama Storm-3429, sebutan untuk klaster aktivitas yang sedang muncul, bukan atribusi ke aktor tertentu. Sign-in sukses paling awal yang diamati Microsoft terjadi pukul 08:13 UTC pada 18 Desember 2026, ke aplikasi bernama "Ivanti Entra ID Connector" di tenant [[Entra ID]] salah satu pelanggan.

Detail itu penting. Integrasi seperti ini adalah [[service principal]]: aplikasi sign-in sebagai dirinya sendiri, memakai client secret miliknya, di dalam izin yang diberikan pelanggan. Tidak ada pengguna, tidak ada prompt password, dan tidak ada tantangan [[MFA]] yang bisa gagal. Siapa pun yang memegang secret itu, di mata tenant, adalah aplikasi tepercaya tersebut. Microsoft menilai penyerang memakai [[agentic offensive framework]] untuk mengotomatisasi pekerjaan ini dalam skala besar, menggabungkan kredensial aplikasi curian dengan tooling berbasis AI sehingga reconnaissance dan akses tidak butuh sign-in interaktif sama sekali.

Setelah masuk, penyerang memakai [[Microsoft Graph]] untuk memetakan pengguna, role, dan aplikasi, plus managed device bila izinnya memungkinkan. Mailbox dicari isinya untuk password dan secret, dan pesan-pesan tertentu diambil. Bila aplikasi yang dikompromikan juga punya hak Azure, penyerang melangkah lebih jauh: mengambil storage account key dan kredensial admin Azure Kubernetes Service, serta mencoba me-list isi Key Vault - langkah yang mengembalikan nama dan atribut, bukan nilai secret, tapi tetap memberi tahu penyerang persis di mana barang berharganya berada.

Lalu datang langkah yang mendefinisikan kasus ini. Antara 18 dan 21 Desember, di banyak tenant, penyerang menambahkan client secret dan sertifikat miliknya sendiri ke aplikasi dan service principal lain, lalu sign-in memakai beberapa di antaranya. Microsoft mencocokkan sign-in berikutnya dengan kredensial tambahan itu; secret tambahannya diset kedaluwarsa Desember 2028, sertifikatnya Januari 2027. Itu [[persistence]] dengan sumbu dua tahun, ditanam di aplikasi yang tidak ada hubungannya dengan Ivanti.

## Kenapa rotasi saja gagal di sini

[[Credential rotation]] menjawab pertanyaan "apakah penyerang masih bisa memakai kunci yang ia curi?" Ia tidak menjawab "kunci apa saja yang sekarang ada padahal minggu lalu tidak ada?" Kalau penyerang menambahkan secret ke aplikasi lain yang tidak terkait, merotasi semua kredensial Ivanti membiarkan secret itu tetap valid penuh. Logika yang sama berlaku ke hilir: storage account key yang sudah diambil tetap valid sampai di-regenerate, dan kredensial admin AKS tetap valid sampai dirotasi, apa pun yang terjadi pada aplikasi Entra yang mengambilnya.

Ada asimetri kedua. Aplikasi-aplikasi ini adalah registrasi single-tenant yang hidup di tenant masing-masing pelanggan, jadi Ivanti tidak bisa menonaktifkannya atau merotasi secret-nya atas nama pelanggan. Vendor bisa mematikan cloud-nya; hanya pelanggan yang bisa membersihkan tenant-nya sendiri. Dan karena sign-in-nya adalah sign-in aplikasi, tripwire yang biasa - log sign-in pengguna, alert MFA - tidak pernah berbunyi. Defender yang hanya mengawasi manusia tidak akan melihat apa-apa.

## Yang harus dilakukan kalau kamu menyimpan secret di Ivanti ITSM cloud

1. **Rotasi semua yang pernah dibagikan, sesuai urutan Ivanti.** Mulai dari email dan kolaborasi, lalu identity and access management, baru sisanya. Daftarnya mencapai sekitar 30 jenis kredensial: secret Exchange dan Graph, key service account Gmail, password mailbox, client secret Entra ID dan [[OAuth]], private key sertifikat ADFS/SAML, password bind LDAP dan Active Directory, plus token GitHub, Jira, SAP, Salesforce, database, webhook, dan lainnya. Jangan menunggu layanannya kembali; nilai baru dimasukkan saat layanan pulih.
2. **Buru kredensial terbitan sendiri di seluruh tenant.** Periksa audit log Entra sejak 17 Desember untuk client secret baru, sertifikat, pemberian izin, dan perubahan ownership di aplikasi mana pun, bukan hanya yang terkait Ivanti. Hapus apa pun yang tidak dibuat timmu. Perhatikan khusus secret yang kedaluwarsa sekitar Desember 2028 dan sertifikat yang kedaluwarsa sekitar Januari 2027.
3. **Periksa sign-in service principal, bukan sign-in pengguna.** Cari aplikasi integrasi Ivanti yang autentikasi dari negara baru atau range cloud hosting, dan perlakukan percobaan gagal yang diikuti sukses sebagai petunjuk prioritas. Ivanti menyarankan trafik masuk yang tampak berasal dari ITSM, terutama trafik service principal, dianggap berbahaya dan diblokir selama layanan ditangguhkan.
4. **Cek apa yang diminta ke Graph dan Azure.** Cari panggilan tidak biasa ke users, directory roles, dan mail folders, akses mailbox pada akun service desk dan IT support, serta pengambilan storage key atau kredensial AKS. Regenerate key dan rotasi kredensial cluster bila panggilan itu berhasil.
5. **Kecilkan blast radius untuk kejadian berikutnya.** Terapkan [[least privilege]] pada izin integrasi - service desk jarang butuh baca mail se-tenant - dan pertimbangkan [[Conditional Access]] untuk [[workload identity]] agar service principal hanya bisa sign-in dari alamat asal yang disetujui. Utamakan kredensial berumur pendek dan buat alert untuk penambahan kredensial ke aplikasi; satu event itulah titik serangan ini mengubah akses menjadi tempat tinggal.

## Kesimpulan

Kasus ini tidak membutuhkan exploit yang spektakuler. Satu vendor memegang simpanan terkonsentrasi kunci milik perusahaan lain, framework otomatis membelanjakannya dengan cepat, dan identitas aplikasi - identitas paling sunyi di tenant mana pun - membawa penyerang melewati kontrol yang dirancang untuk manusia. Pelajaran yang awet adalah soal pengusiran: setelah pencurian kredensial integrasi apa pun, unit pembersihannya bukan secret yang dicuri. Unitnya adalah setiap kredensial, key, dan grant yang dibuat selama penyerang memegangnya. Rotasi secret-nya, tentu. Lalu cari secret yang diterbitkan penyusup untuk dirinya sendiri.

## Sumber

- Microsoft Threat Intelligence dan Microsoft Defender Experts, "Storm-3429 uses AOFs and targets Ivanti integration credentials for Microsoft Graph reconnaissance and mailbox access", 22 Desember 2026, diringkas The Hacker News - https://thehackernews.com/2026/12/microsoft-links-ivanti-credential-abuse.html
- Beazley Security, "Emerging Threat: Ivanti Cloud IT Service Management Breach Exposes Customer Integration Credentials", 22 Desember 2026 - https://labs.beazley.security/advisories/BSL-A1275
- The Register, "Ivanti down and out: Pulls IT service management cloud offline after AI-powered attack", 22 Desember 2026 - https://www.theregister.com/security/2026/12/22/ivanti-down-and-out-pulls-it-service-management-cloud-offline-after-ai-powered-attack/5318108
- Cloud Security Alliance Labs, "Rotated but Still Resident: Storm-3429's Self-Issued Entra App Secrets", Desember 2026 - https://labs.cloudsecurityalliance.org/research/csa-research-note-storm3429-ivanti-itsm-entra-app-secret-per/
