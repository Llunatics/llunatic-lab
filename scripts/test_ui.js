/* Uji interaksi main.js llunatic-lab via jsdom — butuh server lokal di $LAB_PORT. */
"use strict";
const assert = require("assert");
const { JSDOM, ResourceLoader } = require("jsdom");

const PORT = process.env.LAB_PORT || "8125";
const BASE = `http://127.0.0.1:${PORT}`;

class LocalResources extends ResourceLoader {
  fetch(url, options) {
    if (!url.startsWith(BASE)) return Promise.resolve(Buffer.from(""));
    return super.fetch(url, options);
  }
}

(async () => {
  let n = 0;
  const ok = (c, name) => { n++; assert(c, "GAGAL UI: " + name); console.log("ok", n, "-", name); };

  let revealObs = null;
  const dom = await JSDOM.fromURL(BASE + "/", {
    runScripts: "dangerously", resources: new LocalResources(),
    // jsdom tidak punya IntersectionObserver (ada di browser asli) — stub minimal
    beforeParse(window) {
      window.requestAnimationFrame = cb => { cb(); return 1; };
      window.IntersectionObserver = class {
        constructor(cb) { this.cb = cb; revealObs = this; }
        observe(el) { this.cb([{ isIntersecting: true, target: el }], this); }
        unobserve() {} disconnect() {}
      };
    },
  });
  await new Promise(r => setTimeout(r, 1500));
  const { document } = dom.window;
  const win = dom.window;

  // 1. theme toggle: klik sungguhan + ticker marquee
  ok(document.documentElement.getAttribute("data-theme") === "dark", "tema awal dark");
  const langToggle = document.querySelector(".lang-toggle");
  ok(langToggle !== null && langToggle.getAttribute("href") === "/id/", "lang-toggle ada dan mengarah ke /id/");
  const tickerTrack = document.querySelector(".ticker-track");
  ok(tickerTrack !== null && tickerTrack.getAttribute("data-cloned") === "1", "ticker marquee aktif dan diduplikasi seamless");
  ok(tickerTrack.querySelectorAll("a.ticker-item").length >= 16, "ticker berisi link artikel asli + klon loop");
  const clockEl = document.querySelector("[data-clock]");
  ok(clockEl !== null && /\d{2}:\d{2}:\d{2}/.test(clockEl.textContent), "jam lokal live terformat HH:MM:SS");
  const heroTerm = document.querySelector(".hero-term");
  ok(heroTerm !== null && ["typing", "showing"].includes(heroTerm.getAttribute("data-term-state")),
    "hero terminal hidup berjalan");
  const termTabs = document.querySelectorAll("[data-term-tab]");
  ok(termTabs.length === 3 && [...termTabs].map(b => b.getAttribute("data-term-tab")).join(",") === "recon,scan,logs",
    "terminal memiliki tab recon, scan, logs");
  const scanTab = document.querySelector('[data-term-tab="scan"]');
  scanTab.click();
  ok(scanTab.getAttribute("aria-selected") === "true" && heroTerm.getAttribute("data-term-active") === "scan",
    "klik tab scan mengaktifkan tab scan");
  ok(heroTerm.getAttribute("data-term-state") === "typing", "klik tab memicu animasi mengetik");
  const logsTab = document.querySelector('[data-term-tab="logs"]');
  logsTab.click();
  ok(logsTab.getAttribute("aria-selected") === "true" && heroTerm.getAttribute("data-term-active") === "logs",
    "klik tab logs mengaktifkan tab logs");
  ok(document.body.classList.contains("is-home"), "beranda memiliki class is-home");
  document.querySelector(".theme-toggle").click();
  ok(document.documentElement.getAttribute("data-theme") === "light", "toggle -> light");
  ok(win.localStorage.getItem("llunatic-theme") === "light", "tema tersimpan");
  document.querySelector(".theme-toggle").click();

  // 1b. UX scroll: topbar transparent->solid, reversible reveal, back-to-top
  const nav = document.querySelector(".nav");
  const backTop = document.querySelector(".back-to-top");
  ok(nav !== null && !nav.classList.contains("is-scrolled"), "topbar transparan di paling atas");
  ok(backTop !== null && !backTop.classList.contains("is-visible"), "back-to-top tersembunyi di atas");
  ok(document.documentElement.classList.contains("has-reveal"), "scroll reveal aktif");
  const firstRv = document.querySelector(".index-row.rv");
  ok(firstRv !== null && firstRv.classList.contains("in"), "elemen reveal masuk viewport -> .in");
  revealObs.cb([{ isIntersecting: false, target: firstRv }], revealObs);
  ok(!firstRv.classList.contains("in"), "reveal reversible saat keluar viewport");
  revealObs.cb([{ isIntersecting: true, target: firstRv }], revealObs);
  ok(firstRv.classList.contains("in"), "reveal muncul kembali saat masuk viewport lagi");

  Object.defineProperty(win, "scrollY", { value: 420, configurable: true });
  win.dispatchEvent(new win.Event("scroll"));
  ok(nav.classList.contains("is-scrolled"), "topbar jadi solid saat scroll");
  ok(backTop.classList.contains("is-visible"), "back-to-top muncul saat scroll");
  Object.defineProperty(win, "scrollY", { value: 0, configurable: true });
  win.dispatchEvent(new win.Event("scroll"));
  ok(!nav.classList.contains("is-scrolled"), "topbar kembali transparan di atas");
  ok(!backTop.classList.contains("is-visible"), "back-to-top sembunyi lagi di atas");

  // 2. search dengan judul jahat: stub fetch -> hasil harus teks, bukan elemen
  const evil = [{ title: '<img src=x onerror="window.__xss=1">', excerpt: "e", tags: ["t"], date: "1 Jan", url: "/artikel/x/" }];
  win.fetch = () => Promise.resolve({ json: () => Promise.resolve(evil) });
  document.querySelector(".search-toggle").click();
  await new Promise(r => setTimeout(r, 300));
  const input = document.querySelector(".search-box input");
  input.value = "img";
  input.dispatchEvent(new win.Event("input", { bubbles: true }));
  await new Promise(r => setTimeout(r, 200));
  const res = document.querySelector(".search-results");
  ok(res.querySelector("img") === null, "judul jahat tidak jadi <img>");
  ok(res.querySelector("a") !== null && res.textContent.includes('<img src=x'),
    "judul jahat tampil sebagai teks");
  ok(win.__xss !== 1, "tidak ada eksekusi onerror");
  ok(res.querySelector("a").getAttribute("href") === "/artikel/x/", "link hasil benar");
  // empty state
  input.value = "zzz-tidak-ada";
  input.dispatchEvent(new win.Event("input", { bubbles: true }));
  await new Promise(r => setTimeout(r, 200));
  ok(res.querySelector(".empty") !== null, "empty state muncul");
  win.document.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  ok(!document.querySelector(".search-overlay").classList.contains("open"), "Escape menutup search");

  // 3. halaman artikel dulu (tooltip + copy + TOC semuanya di sini)
  const dom2 = await JSDOM.fromURL(BASE + "/artikel/nuclei-poc-to-template/", {
    runScripts: "dangerously", resources: new LocalResources(),
    beforeParse(window) {
      window.IntersectionObserver = class {
        constructor(cb) { this.cb = cb; }
        observe(el) { this.cb([{ isIntersecting: true, target: el }], this); }
        unobserve() {} disconnect() {}
      };
    },
  });
  await new Promise(r => setTimeout(r, 1500));
  const d2 = dom2.window.document;

  // tooltip glossary: hover -> pop tanpa HTML aktif
  const g = d2.querySelector(".gterm");
  if (g) {
    g.dispatchEvent(new dom2.window.Event("mouseenter", { bubbles: true }));
    await new Promise(r => setTimeout(r, 100));
    const pop = d2.querySelector(".gloss-pop");
    ok(pop.classList.contains("show"), "tooltip muncul");
    ok(pop.querySelector("script") === null && pop.querySelector("img") === null,
      "tooltip tidak menyuntik HTML");
    ok(pop.textContent.includes(g.getAttribute("data-term")), "tooltip memuat istilah");
    // definisi jahat (simulasi): tetap teks — pakai gterm asli, timpa data-def-nya
    g.setAttribute("data-def", "<img src=x onerror=alert(1)>");
    g.dispatchEvent(new dom2.window.Event("mouseenter", { bubbles: true }));
    await new Promise(r => setTimeout(r, 100));
    ok(pop.querySelector("img") === null, "definisi jahat tidak jadi elemen");
    ok(pop.textContent.includes("<img src=x"), "definisi jahat tampil sebagai teks");
    // popover closes on Escape and scroll
    d2.dispatchEvent(new dom2.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    ok(!pop.classList.contains("show"), "Escape menutup popover");
    g.dispatchEvent(new dom2.window.Event("mouseenter", { bubbles: true }));
    await new Promise(r => setTimeout(r, 50));
    ok(pop.classList.contains("show"), "popover buka lagi sebelum scroll");
    dom2.window.dispatchEvent(new dom2.window.Event("scroll"));
    ok(!pop.classList.contains("show"), "scroll menutup popover");
  } else {
    console.log("(skip tooltip: tidak ada .gterm di artikel)");
  }

  // 4. tombol copy + TOC
  const pres = d2.querySelectorAll("pre");
  ok(pres.length > 0, "artikel punya code block");
  ok(d2.querySelector(".copy-btn") !== null, "tombol copy terpasang");
  ok(d2.querySelector(".code-head .dots") === null, "tidak ada faux macOS dots di code-head");
  const tocLinks = d2.querySelectorAll(".toc a");
  const ids = [...tocLinks].map(a => a.getAttribute("href").slice(1));
  ok(ids.length > 0 && new Set(ids).size === ids.length, "TOC link unik");
  ok(ids.every(id => d2.getElementById(id) !== null), "semua TOC link punya target");

  // 5. prefers-reduced-motion mematikan scroll reveal
  const dom3 = await JSDOM.fromURL(BASE + "/", {
    runScripts: "dangerously", resources: new LocalResources(),
    beforeParse(window) {
      window.matchMedia = q => ({ matches: q.includes("prefers-reduced-motion"), addEventListener() {}, removeEventListener() {} });
      window.IntersectionObserver = class {
        constructor(cb) { this.cb = cb; }
        observe(el) { this.cb([{ isIntersecting: false, target: el }], this); }
        unobserve() {} disconnect() {}
      };
    },
  });
  await new Promise(r => setTimeout(r, 800));
  ok(!dom3.window.document.documentElement.classList.contains("has-reveal"),
    "prefers-reduced-motion menonaktifkan has-reveal");
  const staticTerm = dom3.window.document.querySelector(".hero-term");
  ok(staticTerm !== null && staticTerm.classList.contains("is-static"),
    "prefers-reduced-motion membekukan animasi typing terminal");
  const staticLogsTab = dom3.window.document.querySelector('[data-term-tab="logs"]');
  staticLogsTab.click();
  ok(staticTerm.getAttribute("data-term-active") === "logs" &&
     dom3.window.document.querySelector("[data-term-cmd]").textContent.includes("audit.log"),
    "prefers-reduced-motion tetap mengizinkan ganti tab secara instan");

  dom.window.close();
  dom2.window.close();
  dom3.window.close();
  console.log("\n" + n + " asersi UI lolos.");
})().catch(e => { console.error(e); process.exit(1); });
