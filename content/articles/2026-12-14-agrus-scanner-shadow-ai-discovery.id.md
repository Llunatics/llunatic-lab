---
title: "Agrus Scanner: Sapuan Jaringan yang Menemukan Layanan AI Tanpa Persetujuan"
date: 2026-12-14
tags: [tools, shadow-ai, network-scanning, mcp]
excerpt: "Seseorang di jaringanmu hampir pasti menjalankan instance Ollama, server MCP, atau LLM gateway tanpa authentication — dan tidak ada yang membuat tiket untuk itu. Agrus Scanner, yang katalog deteksinya tumbuh jadi 136 probe pada 13 Desember 2026, menyapu subnet dan menyebutkan nama setiap layanan AI yang ia temukan."
cover: /assets/covers/agrus-scanner-shadow-ai-discovery.jpg
---

Tanya tim security AI apa saja yang berjalan di perusahaan dan kamu akan dapat daftar resmi: chatbot yang disetujui, coding assistant yang disahkan, mungkin gateway internal. Lalu jalan-jalanlah di subnet kantor dan kamu akan menemukan sisanya — instance [[Ollama]] di workstation developer, [[vector database]] berisi tiket support, server [[MCP]] yang menjembatani agent ke file share, [[LLM]] gateway yang memegang API key production. Tidak ada yang disetujui. Tidak ada yang dimonitor. Celah itu sekarang punya nama: [[shadow AI]].

Angkanya menunjukkan ini bukan kebiasaan pinggiran. Dalam survei PagerDuty pada Juni 2026 terhadap 1.250 profesional kantor di organisasi berpendapatan minimal 500 juta dolar AS, 66% mengaku pernah memakai tool atau layanan AI di tempat kerja meski mereka percaya kebijakan perusahaan tidak mengizinkannya. Sebagian besar pemakaian itu hidup di browser, tempat network scanner tidak bisa melihatnya. Tapi porsi yang terus tumbuh sudah pindah ke LAN itu sendiri, karena self-hosting jadi gampang: satu perintah container dan model server sudah mendengarkan di jaringan kantor, sering tanpa authentication sama sekali.

Potongan itulah yang ingin ditemukan **Agrus Scanner**. Ini network scanner Windows buatan NYBaywatch, dirilis dengan lisensi MIT, yang katalog deteksinya mencapai 136 definisi probe lewat update signature 13 Desember 2026 — tambahan terbarunya Bifrost, LLM gateway self-hosted yang secara default tidak punya authentication bawaan dan dikenali dari judul web UI-nya di port 8080. Satu entri itu merangkum seluruh masalahnya: gateway yang dirancang memegang provider key, bisa dijangkau siapa pun yang bisa routing ke sana, dan tidak dilindungi apa pun.

## Dari port terbuka ke layanan bernama

Tool [[port scanning]] konvensional memberitahumu ada sesuatu yang mendengarkan di port 11434. Agrus melangkah lebih jauh dan bertanya ke layanannya: kamu ini apa. Scan dimulai dengan [[ping sweep]] — discovery ICMP hingga 256 host bersamaan — lalu TCP connect scan dengan preset: Quick (6 port), Common (22), Extended (58), AI Scan (49 port khusus AI dengan probing layanan), atau Deep AI Scan (seluruh 65.535 port, lambat tapi tuntas). Untuk tiap layanan terbuka, prober mengirim request API khusus AI dan menarik nama model, versi, detail GPU, dan info container, sehingga hasil terbaca seperti `[LLM] Ollama :11434 (llama3, mistral)`, bukan sekadar nomor port telanjang.

Katalognya mencakup lebih dari 100 layanan dalam belasan kategori: runtime LLM (Ollama, vLLM, llama.cpp, LM Studio, LiteLLM, Bifrost), generasi gambar dan suara (ComfyUI, Stable Diffusion, whisper.cpp), platform ML (MLflow, Ray Serve, Triton), front end AI (Open WebUI, LibreChat, Dify, n8n), platform agent (Langflow, OpenHands, AutoGen Studio), stack [[RAG]] (RAGFlow, Onyx, Khoj), vector database (Qdrant, ChromaDB, Weaviate, Milvus), GPU exporter, dan container AI yang dienumerasi lewat [[Docker API]] yang terekspos dengan lebih dari 70 pola image. Deteksi MCP adalah bagian paling modernnya: ia mengenali server MCP lewat Streamable HTTP dan legacy HTTP+SSE, lalu melaporkan nama server, versi, serta tools, resources, dan prompts-nya — persis inventaris yang kamu butuhkan sebelum memutuskan apakah agent boleh mendekatinya.

Dua pilihan keamanan penting di sini. Probe-nya terbatas dan read-only: request POST hanya untuk MCP `initialize`, `server/discover`, dan `ping`, sesi yang dibuka saat deteksi langsung ditutup, dan tidak ada tool MCP yang pernah dipanggil. Scanner ini juga jujur soal sifatnya yang mudah terlihat — ICMP sweep dan connect scan adalah persis traffic yang seharusnya disadari monitoring defender, sehingga Agrus adalah tool untuk jaringan yang kamu miliki atau yang secara eksplisit kamu diizinkan menilainya, bukan instrumen siluman.

## Signature yang tidak bisa berubah jadi code

Keputusan desain yang layak dicuri adalah cara update deteksinya bekerja. Sejak versi 1.0, apa yang bisa dideteksi Agrus terpisah dari aplikasinya sendiri, seperti antivirus memisahkan engine dari definisinya. Setiap probe hidup di satu katalog; salinan baseline ikut di tiap rilis sehingga aplikasi bekerja penuh secara offline, dan signature baru datang lewat feed bertanda tangan, biasanya mingguan. Paket ditandatangani ECDSA P-256 di CI, diverifikasi terhadap public key yang tertanam di aplikasi, dan ditolak jika gagal verifikasi, lebih tua dari set aktif, atau gagal pemeriksaan struktural.

Batasan yang membuatnya bisa dipercaya: paket signature hanya boleh menambah atau menyempurnakan deteksi. Ia tidak bisa menambah code, tidak bisa memperluas port yang di-scan di luar preset AI, dan tidak bisa membuat scanner mengirim apa pun di luar set tetap request discovery read-only-nya. Feed yang terkompromi dengan begitu merosot jadi "scanner salah memberi label", bukan "scanner menjalankan code penyerang di mesin admin security". Untuk tool yang tugasnya menyentuh layanan tak tepercaya, itu mode kegagalan yang benar. Installer-nya sendiri bertanda tangan Authenticode, dan dua request keluar yang opsional — cek update aplikasi dan cek feed signature — bisa dimatikan; traffic scan hanya pergi ke rentang IP yang kamu masukkan.

Agrus juga mengekspos dirinya sebagai server MCP, sehingga agent seperti Claude Code bisa memanggil `scan_network`, `probe_host`, `export_results`, dan `list_presets` langsung. Mode desktop hanya bind ke `localhost:8999` dan memvalidasi header Host melawan [[DNS rebinding]]; build headless lintas platform menolak listener non-loopback kecuali bearer token dikonfigurasi. Detail itu adalah tool yang mempraktikkan khotbahnya sendiri — ironi finder shadow AI yang berubah jadi layanan jaringan tanpa authentication akan sulit dilupakan.

## Menjalankan sapuan yang berarti

Alur GUI-nya sengaja polos: masukkan rentang [[CIDR]], pilih preset AI Scan, mulai, ekspor ke CSV atau TXT. Pekerjaan berguna terjadi setelah ekspor:

1. **Klasifikasikan tiap temuan berdasarkan pemilik.** Layanan tanpa pemilik adalah temuannya. Sisanya adalah percakapan.
2. **Periksa bind address dan auth dulu.** Model server di [[loopback]] adalah tool pribadi; server yang sama di `0.0.0.0` tanpa authentication adalah API internal yang bisa dipanggil siapa pun di segmen itu — dan untuk gateway seperti Bifrost atau LiteLLM, berpotensi menghabiskan anggaran provider-mu atau membaca traffic key-mu.
3. **Tutup pintu berbahaya.** Docker API yang terekspos pada praktiknya adalah root di host itu. Server MCP dengan tool file atau shell adalah remote code execution dengan langkah ekstra. Dua hal ini mengalahkan segalanya di daftar.
4. **Segmentasikan yang bertahan.** Layanan AI yang disetujui tempatnya di balik authentication dan [[network segmentation]], bisa dijangkau tim yang membutuhkannya — bukan setiap printer dan laptop tamu di LAN datar.
5. **Scan ulang terjadwal.** Shadow AI bukan bersih-bersih sekali jalan; ia tumbuh lagi secepat `docker run`. Sapuan mingguan dengan diff terhadap ekspor minggu lalu mengubah discovery jadi inventaris.

## Batasan yang jujur

Agrus hanya melihat apa yang bisa dijangkau jaringan. Ia tidak akan menemukan akun chatbot pribadi di tab browser, fitur AI yang diam-diam diaktifkan di dalam tool SaaS, atau model server yang bind ke loopback lalu di-tunnel keluar — yang, jujur saja, adalah sebagian besar shadow AI dari sisi volume. GUI-nya hanya Windows 10/11 (build MCP headless lintas platform), layanan yang dilindungi authentication mungkin hanya menunjukkan port terbuka, dan preset Deep AI di subnet besar cukup lambat dan berisik sehingga kamu sebaiknya memberi tahu siapa pun yang mengawasi IDS. Ini juga proyek kecil yang masih muda; perlakukan katalognya sebagai inventaris awal yang kuat, bukan kebenaran mutlak.

Semua itu tidak mengurangi intinya. Kamu tidak bisa mengatur layanan AI yang tidak bisa kamu sebut namanya, dan saat ini kebanyakan organisasi tidak bisa menyebutkan milik mereka. Scanner yang mengubah "ada sesuatu mendengarkan di 8080" menjadi "LLM gateway tanpa authentication, tidak dimiliki siapa pun, memegang key" adalah perbedaan antara dokumen kebijakan dan inventaris. Jalankan sapuannya di jaringanmu sendiri sebelum pihak yang kurang ramah menjalankan milik mereka.

## Sumber

- NYBaywatch — repositori dan README AgrusScanner (update signature 13 Desember 2026) — https://github.com/NYBaywatch/AgrusScanner
- PagerDuty / Wakefield Research — survei Shadow AI, Juni 2026 — https://cdn.pagerduty.com/wp-content/uploads/2026/06/FINAL-PagerDuty-Shadow-AI-Report-June-11-2026-1.pdf
- TrustedTech / Censuswide — Shadow AI in the Workplace, Maret 2026 — https://storage.pardot.com/1073191/177852515937c8gWj3/Shadow_AI_in_the_Workplace.pdf
