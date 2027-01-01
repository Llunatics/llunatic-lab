/* LLUNATIC-LAB interactions */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- theme ---------- */
  var ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function setTheme(t) {
    root.setAttribute("data-theme", t);
    try { localStorage.setItem("llunatic-theme", t); } catch (e) {}
    var dark = t !== "light";
    document.querySelectorAll(".theme-toggle").forEach(function (b) {
      b.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      b.innerHTML = dark ? ICON_SUN : ICON_MOON;
    });
  }
  var saved = null;
  try { saved = localStorage.getItem("llunatic-theme"); } catch (e) {}
  setTheme(saved === "light" ? "light" : "dark");
  document.querySelectorAll(".theme-toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      setTheme(root.getAttribute("data-theme") === "light" ? "dark" : "light");
    });
  });

  /* ---------- reversible scroll reveal ---------- */
  var rvEls = document.querySelectorAll(".rv");
  if (!reduceMotion && rvEls.length && "IntersectionObserver" in window) {
    root.classList.add("has-reveal");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        en.target.classList.toggle("in", en.isIntersecting);
      });
    }, { threshold: 0.06, rootMargin: "0px 0px -24px 0px" });
    rvEls.forEach(function (el) { io.observe(el); });
  } else {
    rvEls.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- scroll: topbar, reading progress, back-to-top ---------- */
  var nav = document.querySelector(".nav");
  var prog = document.querySelector(".progress");
  var backTop = document.querySelector(".back-to-top");
  var prose = document.querySelector(".prose");
  var rafPending = false;

  function syncScroll() {
    rafPending = false;
    var y = window.scrollY || window.pageYOffset || root.scrollTop || 0;
    if (nav) nav.classList.toggle("is-scrolled", y > 24);
    if (backTop) backTop.classList.toggle("is-visible", y > 320);
    if (prog) {
      var max;
      if (prose) {
        var proseEnd = prose.offsetTop + prose.offsetHeight - window.innerHeight;
        max = proseEnd > 0 ? proseEnd : (root.scrollHeight - root.clientHeight);
      } else {
        max = root.scrollHeight - root.clientHeight;
      }
      prog.style.width = (max > 0 ? Math.min(100, Math.max(0, (y / max) * 100)) : 0) + "%";
    }
  }
  function onScroll() {
    if (!rafPending) {
      rafPending = true;
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(syncScroll);
      } else {
        syncScroll();
      }
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  syncScroll();

  if (backTop) {
    backTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });
  }

  /* ---------- TOC scrollspy ---------- */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
  if (tocLinks.length && "IntersectionObserver" in window) {
    var heads = tocLinks.map(function (a) {
      return document.getElementById(a.getAttribute("href").slice(1));
    }).filter(Boolean);
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          tocLinks.forEach(function (a) {
            a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id);
          });
        }
      });
    }, { rootMargin: "-18% 0px -70% 0px" });
    heads.forEach(function (h) { spy.observe(h); });
  }

  /* ---------- code copy buttons (clean, no faux dots) ---------- */
  document.querySelectorAll("pre").forEach(function (pre) {
    var code = pre.querySelector("code");
    if (!code) return;
    var lang = (code.className.match(/language-(\w+)/) || [null, "code"])[1];
    var head = document.createElement("div");
    head.className = "code-head";
    var label = document.createElement("span");
    label.className = "code-lang";
    label.textContent = lang;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "copy";
    btn.addEventListener("click", function () {
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(code.innerText).then(function () {
        btn.textContent = "copied ✓";
        setTimeout(function () { btn.textContent = "copy"; }, 1600);
      }).catch(function () {
        btn.textContent = "copy failed";
        setTimeout(function () { btn.textContent = "copy"; }, 1600);
      });
    });
    head.appendChild(label);
    head.appendChild(btn);
    pre.insertBefore(head, pre.firstChild);
  });

  /* ---------- glossary tooltips ---------- */
  var gterms = document.querySelectorAll(".gterm");
  var pop = null;
  var hideTimer = null;

  function hidePop() {
    if (pop) pop.classList.remove("show");
  }
  function ensurePop() {
    if (!pop) {
      pop = document.createElement("div");
      pop.className = "gloss-pop";
      pop.setAttribute("role", "tooltip");
      document.body.appendChild(pop);
      pop.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
      pop.addEventListener("mouseleave", function () { hidePop(); });
    }
    return pop;
  }
  function showPop(term, def, anchor) {
    var p = ensurePop();
    p.textContent = "";
    var b = document.createElement("b");
    b.textContent = term;
    p.appendChild(b);
    p.appendChild(document.createTextNode(def));
    p.classList.add("show");
    var r = anchor.getBoundingClientRect();
    var pw = Math.min(300, window.innerWidth - 32);
    var x = Math.max(16, Math.min(window.innerWidth - pw - 16, r.left + r.width / 2 - pw / 2));
    var y = r.bottom + 10;
    if (y + 140 > window.innerHeight) y = r.top - 150;
    p.style.left = x + "px";
    p.style.top = Math.max(12, y) + "px";
    p.style.maxWidth = pw + "px";
  }

  if (gterms.length) {
    gterms.forEach(function (el) {
      var show = function () {
        showPop(el.getAttribute("data-term"), el.getAttribute("data-def"), el);
      };
      el.setAttribute("tabindex", "0");
      el.addEventListener("mouseenter", function () {
        clearTimeout(hideTimer);
        show();
      });
      el.addEventListener("mouseleave", function () {
        hideTimer = setTimeout(hidePop, 180);
      });
      el.addEventListener("focus", show);
      el.addEventListener("blur", hidePop);
      el.addEventListener("click", function (e) {
        e.preventDefault();
        if (pop && pop.classList.contains("show")) hidePop();
        else show();
      });
    });
    window.addEventListener("scroll", hidePop, { passive: true });
    document.addEventListener("click", function (e) {
      if (pop && pop.classList.contains("show") &&
          !e.target.closest(".gterm") && !e.target.closest(".gloss-pop")) {
        hidePop();
      }
    });
  }

  /* ---------- search ---------- */
  var overlay = document.querySelector(".search-overlay");
  var input = document.querySelector(".search-box input");
  var results = document.querySelector(".search-results");
  var index = null;

  var SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
  document.querySelectorAll(".search-toggle").forEach(function (b) { b.innerHTML = SEARCH_ICON; });

  function openSearch() {
    if (!overlay || !input || !results) return;
    overlay.classList.add("open");
    input.value = "";
    results.textContent = "";
    setTimeout(function () { input.focus(); }, 50);
    if (!index) {
      var searchUrl = document.documentElement.lang === "id" ? "/id/search.json" : "/search.json";
      fetch(searchUrl).then(function (r) { return r.json(); })
        .then(function (j) { index = j; })
        .catch(function () {});
    }
  }
  function closeSearch() {
    if (overlay) overlay.classList.remove("open");
  }

  document.querySelectorAll(".search-toggle").forEach(function (b) {
    b.addEventListener("click", openSearch);
  });
  if (overlay) {
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) closeSearch();
    });
  }
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearch();
    }
    if (e.key === "Escape") {
      closeSearch();
      hidePop();
    }
  });

  if (input && results) {
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      if (!index || q.length < 2) { results.textContent = ""; return; }
      var hits = index.filter(function (a) {
        return (a.title + " " + a.excerpt + " " + a.tags.join(" ")).toLowerCase().indexOf(q) !== -1;
      }).slice(0, 8);
      results.textContent = "";
      if (hits.length) {
        hits.forEach(function (a) {
          var link = document.createElement("a");
          link.href = a.url;
          var t = document.createElement("div");
          t.className = "t";
          t.textContent = a.title;
          var m = document.createElement("div");
          m.className = "m";
          m.textContent = a.date + " · " + a.tags.join(" · ");
          link.appendChild(t);
          link.appendChild(m);
          results.appendChild(link);
        });
      } else {
        var empty = document.createElement("div");
        empty.className = "empty";
        empty.textContent = results.getAttribute("data-empty");
        results.appendChild(empty);
      }
    });
  }

  /* ---------- ticker: seamless loop clone ---------- */
  document.querySelectorAll(".ticker-track").forEach(function (track) {
    if (track.getAttribute("data-cloned") === "1") return;
    var items = Array.prototype.slice.call(track.children);
    items.forEach(function (node) {
      var clone = node.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      if (clone.tagName === "A") clone.setAttribute("tabindex", "-1");
      track.appendChild(clone);
    });
    track.setAttribute("data-cloned", "1");
  });

  /* ---------- live local clock ---------- */
  var clockEls = document.querySelectorAll("[data-clock]");
  if (clockEls.length) {
    function pad2(n) { return n < 10 ? "0" + n : String(n); }
    function formatClock() {
      var now = new Date();
      var hh = pad2(now.getHours());
      var mm = pad2(now.getMinutes());
      var ss = pad2(now.getSeconds());
      var tz = "";
      try {
        var parts = Intl.DateTimeFormat(undefined, { timeZoneName: "short" }).formatToParts(now);
        for (var i = 0; i < parts.length; i++) {
          if (parts[i].type === "timeZoneName") { tz = " " + parts[i].value; break; }
        }
      } catch (e) {}
      return hh + ":" + mm + ":" + ss + tz;
    }
    function tickClock() {
      var txt = formatClock();
      clockEls.forEach(function (el) { el.textContent = txt; });
    }
    tickClock();
    window.setInterval(tickClock, 1000);
  }

  /* ---------- interactive hero terminal (tabs + typing + cursor) ---------- */
  var heroTerm = document.querySelector(".hero-term");
  if (heroTerm) {
    var cmdEl = heroTerm.querySelector("[data-term-cmd]");
    var promptEl = heroTerm.querySelector("[data-term-prompt]");
    var outEl = heroTerm.querySelector("[data-term-out]");
    var panelEl = heroTerm.querySelector("[role='tabpanel']");
    var dataEl = heroTerm.querySelector(".term-data");
    var tabButtons = Array.prototype.slice.call(heroTerm.querySelectorAll("[data-term-tab]"));
    var tabs = [];
    if (dataEl) {
      try { tabs = JSON.parse(dataEl.textContent || "[]"); } catch (e) { tabs = []; }
    }
    var tabMap = {};
    tabs.forEach(function (t) { tabMap[t.id] = t; });

    var termTimer = null;
    var activeTabId = tabs.length ? tabs[0].id : "";

    function renderOut(lines, animate) {
      if (!outEl) return;
      outEl.textContent = "";
      (lines || []).forEach(function (entry, idx) {
        var row = document.createElement("div");
        var text = typeof entry === "string" ? entry : (entry.text || "");
        var tone = typeof entry === "string" ? "normal" : (entry.tone || "normal");
        row.className = "term-out-row tone-" + tone + (animate ? " is-new" : "");
        row.textContent = text;
        if (animate) row.style.animationDelay = (idx * 50) + "ms";
        outEl.appendChild(row);
      });
    }

    function setActiveTabUI(id) {
      activeTabId = id;
      heroTerm.setAttribute("data-term-active", id);
      tabButtons.forEach(function (btn) {
        var selected = btn.getAttribute("data-term-tab") === id;
        btn.classList.toggle("is-active", selected);
        btn.setAttribute("aria-selected", selected ? "true" : "false");
        btn.setAttribute("tabindex", selected ? "0" : "-1");
      });
      if (panelEl) panelEl.setAttribute("aria-labelledby", "term-tab-" + id);
    }

    function scheduleTerm(fn, ms) {
      clearTimeout(termTimer);
      termTimer = window.setTimeout(function () {
        if (document.visibilityState === "hidden") {
          scheduleTerm(fn, 400);
          return;
        }
        fn();
      }, ms);
    }

    function showTab(id, animate) {
      var item = tabMap[id] || tabs[0];
      if (!item || !cmdEl || !outEl) return;
      clearTimeout(termTimer);
      setActiveTabUI(item.id);
      if (promptEl && item.prompt) promptEl.textContent = item.prompt;

      if (reduceMotion || !animate) {
        cmdEl.textContent = item.cmd || "";
        renderOut(item.out || [], false);
        heroTerm.setAttribute("data-term-state", reduceMotion ? "static" : "showing");
        return;
      }

      var cmdText = item.cmd || "";
      outEl.textContent = "";
      cmdEl.textContent = "";
      heroTerm.setAttribute("data-term-state", "typing");

      function step(pos) {
        cmdEl.textContent = cmdText.slice(0, pos);
        if (pos < cmdText.length) {
          var delay = 22 + ((pos * 13) % 18);
          scheduleTerm(function () { step(pos + 1); }, delay);
        } else {
          scheduleTerm(function () {
            heroTerm.setAttribute("data-term-state", "showing");
            renderOut(item.out || [], true);
          }, 130);
        }
      }
      step(1);
    }

    tabButtons.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        showTab(btn.getAttribute("data-term-tab"), !reduceMotion);
      });
      btn.addEventListener("keydown", function (e) {
        var nextIdx = -1;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabButtons.length;
        else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = tabButtons.length - 1;
        if (nextIdx !== -1) {
          e.preventDefault();
          tabButtons[nextIdx].focus();
          showTab(tabButtons[nextIdx].getAttribute("data-term-tab"), !reduceMotion);
        }
      });
    });

    if (reduceMotion || !cmdEl || !outEl || !tabs.length) {
      heroTerm.classList.add("is-static");
      heroTerm.setAttribute("data-term-state", "static");
      if (tabs.length) setActiveTabUI(tabs[0].id);
    } else {
      setActiveTabUI(tabs[0].id);
      scheduleTerm(function () {
        showTab(tabs[0].id, true);
      }, 260);
    }
  }

  /* ---------- page fade transitions ---------- */
  window.addEventListener("pageshow", function () {
    document.body.classList.remove("is-leaving");
  });
  if (!reduceMotion) {
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download")) return;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || href.indexOf("mailto:") === 0 || href.indexOf("tel:") === 0) return;
      var dest;
      try { dest = new URL(a.href, window.location.href); } catch (err) { return; }
      if (dest.origin !== window.location.origin) return;
      if (dest.pathname === window.location.pathname && dest.search === window.location.search) return;
      e.preventDefault();
      document.body.classList.add("is-leaving");
      window.setTimeout(function () {
        window.location.href = dest.href;
      }, 140);
    });
  }

  /* ---------- footer year ---------- */
  document.querySelectorAll(".js-year").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
})();
