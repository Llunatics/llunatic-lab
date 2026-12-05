---
title: "safe-anything: Scanner yang Juga Memeriksa Apa yang Boleh Dilakukan AI Agent Kamu"
date: 2026-12-06
tags: [tools, ai-security, scanner, agent-security]
excerpt: "Kebanyakan scanner membaca kode kamu dan mengabaikan file yang memberi tahu AI agent perintah apa saja yang boleh dijalankan. safe-anything, scanner Rust baru dari erKam Yaman, memeriksa keduanya — kode, secret, config, dependency, dan setup agent itu sendiri — dalam satu kali jalan."
cover: /assets/covers/safe-anything-agent-config-scanner.jpg
---

Repository kamu sekarang berisi dua jenis instruksi. Jenis pertama adalah kode kamu: route, query, template, hal-hal yang sudah dibaca scanner selama puluhan tahun. Jenis kedua lebih baru dan lebih senyap — konfigurasi yang memberi tahu AI coding agent tool apa saja yang boleh dipanggil, perintah apa yang sudah disetujui di muka, dan server eksternal mana yang harus dipercaya. Jenis kedua itu berjalan dengan izin kamu, di mesin kamu, sering kali sebelum kamu membaca satu baris pun. Sampai baru-baru ini, hampir tidak ada scanner umum yang memeriksanya.

Celah itulah yang ingin ditutup **safe-anything**. Dibuat pada 22 November 2026 oleh erKam Yaman dan dirilis dengan lisensi MIT, scanner Rust ini mencapai sekitar 700 bintang GitHub dalam tiga hari — angka kecil secara absolut, tetapi cukup bercerita. Developer tidak antusias karena ada pattern matcher baru. Mereka antusias karena akhirnya ada yang memperlakukan konfigurasi agent sebagai bagian dari [[attack surface]].

## Satu kali jalan, lima keluarga masalah

safe-anything menyusuri repository secara paralel, membaca tiap file satu kali, dan menjalankan rule yang relevan sebagai pola [[regular expression]] yang sudah dikompilasi. Di tempat pola tidak bisa membedakan benar dan salah, ia melakukan parsing: konfigurasi [[MCP]] sebagai JSON dengan komentar, stage Dockerfile, dan lockfile dependency. Ia tidak pernah mengeksekusi kode yang dipindainya.

Sebagaimana terdokumentasi pada akhir November, ia membawa 92 rule, masing-masing dipetakan ke identifier [[CWE]] dan kategori [[OWASP]], lengkap dengan tautan ke penjelasannya. Keluarga-keluarganya terasa familiar sampai yang terakhir:

- **Code** — [[SQL injection]], command injection, pola cross-site scripting, `eval`, SSRF, [[path traversal]], deserialization yang tidak aman, JWT `none`, dan hash lemah seperti MD5 dan [[SHA-1]].
- **Secrets** — key cloud dan provider AI, file `.env` yang ter-commit, nilai asli yang tertinggal di `.env.example`, dan [[hardcoded secret]] yang disembunyikan di balik prefix publik seperti `NEXT_PUBLIC_` atau `VITE_`, yang memang terkirim ke browser secara desain.
- **Config** — Dockerfile yang berjalan sebagai root, GitHub Actions yang memakai `pull_request_target` atau `@main` tanpa pin, container privileged, dan Terraform dengan ingress terbuka.
- **Dependencies** — versi dari 14 format [[lockfile]] yang diperiksa ke OSV.dev. Ini satu-satunya panggilan jaringan tool ini, dan `--offline` melewatinya.
- **Agents** — `bypassPermissions`, `--dangerously-skip-permissions`, MCP server yang dijalankan lewat `npx` tanpa pin, token plain-text di konfigurasi MCP, serta hook atau skill yang menyalurkan `curl` ke `sh`.

Keluarga terakhir itulah intinya. File skill yang membaca `~/.ssh`, hook yang mengunduh lalu mengeksekusi script, atau MCP server yang diambil segar dari registry setiap kali start bukanlah dokumentasi. Itu kode dengan keputusan kepercayaan yang menempel padanya, dan keputusan itu biasanya dibuat oleh penulis filenya, bukan oleh kamu.

## Menjalankannya tanpa harus mengadopsinya

Quick start-nya tidak butuh akun dan tidak butuh file konfigurasi:

```bash
cargo install safe-anything
safe-anything .
```

Ia keluar dengan kode 1 ketika menemukan sesuatu yang high atau critical, jadi ia bisa langsung dipakai sebagai pre-commit check atau langkah [[CI/CD]]. Untuk output yang bisa dibaca mesin ada mode `--json` dan [[SARIF]], yang terakhir untuk GitHub code scanning. Di repository yang sudah punya utang temuan, [[baseline]] mencegah tool ini memblokir segalanya di hari pertama:

```bash
safe-anything . --write-baseline .safe-anything-baseline.json
safe-anything . --baseline .safe-anything-baseline.json
```

Baseline itu menyimpan rule, path, dan hash SHA-256 dari baris yang bermasalah — bukan barisnya sendiri — jadi aman untuk di-commit. Temuan baru tetap menggagalkan; temuan lama diakui, bukan diam-diam diabaikan. Ada juga GitHub Action, mode MCP server (`safe-anything mcp`) agar agent bisa memindai sebelum commit, dan plugin Claude Code yang panduan triage-nya mengingatkan bahwa secret yang bocor harus dirotasi, bukan sekadar dihapus.

Satu catatan instalasi penting untuk sebuah security tool: `npx safe-anything .` mengunduh dan menjalankan paket npm dari proyek yang sangat muda. Kalau itu membuat kamu tidak nyaman — dan untuk sebuah scanner, sedikit rasa tidak nyaman itu sehat — install dari source dengan Cargo atau pakai binary rilisnya, yang lebih mudah diaudit sebelum menyentuh kode kamu.

## Angka yang jujur, batas yang dinyatakan

README-nya mempublikasikan hasil yang diperiksa manual dari run penulisnya sendiri di Apple M4. Di OWASP Juice Shop, aplikasi yang sengaja dibuat rentan, ia memindai 1.195 file dalam 0,03 detik dan melaporkan 67 temuan dengan dua atau tiga [[false positive]]. Di Express ia melaporkan nol; di Flask, dua temuan yang dalam praktiknya false positive; di repository MCP servers, satu temuan — workflow `pull_request_target` yang layak dilihat. Ini pengukuran penulisnya, bukan benchmark independen, dan harus dibaca seperti itu.

Batasnya dinyatakan sama jelasnya. safe-anything mencocokkan pola yang dikenal; ia tidak menelusuri data melewati program kamu seperti mesin [[static analysis]] yang lebih dalam. Rule-nya yang paling berisik menandai HTML apa pun yang dibangun dari variabel sebagai kemungkinan XSS. Scan yang bersih berarti tidak ada masalah yang dikenalnya yang muncul — bukan berarti kodenya aman. Ia juga proyek satu penulis yang baru berumur beberapa hari ketika trending, jadi menjalankannya dalam mode report-only (`--fail-on never`) selama beberapa minggu sebelum membiarkannya memblokir deploy adalah jalur adopsi yang masuk akal.

## Posisinya di samping Semgrep dan Gitleaks

Kalau kamu sudah menjalankan Semgrep dengan rule kustom dan [[Gitleaks]] di pipeline, safe-anything tidak menggantikan keduanya. Semgrep memahami struktur kode dan membiarkan kamu menulis rule sendiri; Gitleaks punya penyetelan bertahun-tahun di balik pola secret-nya. Yang tidak disasar keduanya adalah lapisan yang menjadi alasan safe-anything dibuat: izin agent, wiring MCP, hook, skill, dan kesalahan `.env`. Untuk tim kecil yang belum punya apa-apa, satu binary di CI dalam lima menit adalah awal yang masuk akal. Untuk tim dengan tooling matang, nilainya lebih sempit tetapi tetap nyata — jalankan ia hanya untuk keluarga konfigurasi agent, dan perlakukan sisanya sebagai pendapat kedua.

Pembingkaian itu mengikuti [[least privilege]] ke dua arah. Agent kamu seharusnya hanya memegang izin yang dibutuhkan tugasnya, dan scanner kamu seharusnya hanya dipercaya untuk kelas masalah yang benar-benar diperiksanya. safe-anything eksplisit soal keduanya, dan itu lebih langka dari seharusnya.

## Aturan yang perlu dipegang

Setiap file yang bisa membuat agent kamu bertindak adalah bagian dari perimeter keamanan kamu, entah berakhiran `.py`, `.json`, atau `.md`. Tinjau konfigurasi agent dengan kecurigaan yang sama seperti kamu memperlakukan shell script dari orang asing — karena secara fungsi, itulah hook, skill, atau MCP server tanpa pin. Scanner yang membaca file-file itu tidak akan membuatkan keputusan untukmu, tetapi setidaknya ia memastikan kamu tahu ada keputusan yang sedang dibuat.

## Sumber

- Jorge Turbica — "Repo of the day: safe-anything, a scanner that also checks what your agent may do" — https://blog.jorgeturbica.dev/en/repo-of-the-day-safe-anything-a-scanner-that-also-checks-what-your-agent-may-do
- Hybrd Studio — "safe-anything: scan your vibe-coded app before someone else does" — https://www.hybrdstudio.com/blog/safe-anything
- ilpunto AI — "safe-anything scans AI agent code, secrets and configurations" — https://www.ilpunto-ai.it/en/news/safe-anything-scans-ai-agent-code-secrets-and-configurations
