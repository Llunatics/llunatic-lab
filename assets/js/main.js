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

  /* ---------- staggered reversible scroll reveal ---------- */
  var rvEls = document.querySelectorAll(".rv");
  if (!reduceMotion && rvEls.length && "IntersectionObserver" in window) {
    root.classList.add("has-reveal");
    var io = new IntersectionObserver(function (entries) {
      var shown = 0;
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.style.setProperty("--rv-d", Math.min(shown * 52, 260) + "ms");
          en.target.classList.add("in");
          shown++;
        } else {
          en.target.style.removeProperty("--rv-d");
          en.target.classList.remove("in");
        }
      });
    }, { threshold: 0.06, rootMargin: "0px 0px -24px 0px" });
    rvEls.forEach(function (el) { io.observe(el); });
  } else {
    rvEls.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- fluid scroll: interpolated sticky nav, hero parallax, progress ---------- */
  var nav = document.querySelector(".nav");
  var heroLanding = document.querySelector(".hero-landing");
  var prog = document.querySelector(".progress");
  var backTop = document.querySelector(".back-to-top");
  var prose = document.querySelector(".prose");
  var rafPending = false;

  function syncScroll() {
    rafPending = false;
    var y = window.scrollY || window.pageYOffset || root.scrollTop || 0;
    if (nav) nav.classList.toggle("is-scrolled", y > 24);
    if (backTop) backTop.classList.toggle("is-visible", y > 320);

    if (reduceMotion) {
      root.style.setProperty("--nav-p", y > 24 ? "1" : "0");
      root.style.setProperty("--hero-p", "0");
    } else {
      var navRange = heroLanding ? 220 : 120;
      var navP = Math.min(1, Math.max(0, y / navRange));
      root.style.setProperty("--nav-p", navP.toFixed(4));
      if (heroLanding) {
        var heroH = Math.max(heroLanding.offsetHeight || window.innerHeight || 640, 320);
        var heroP = Math.min(1, Math.max(0, y / (heroH * 0.85)));
        root.style.setProperty("--hero-p", heroP.toFixed(4));
      } else {
        root.style.setProperty("--hero-p", "0");
      }
    }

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
  window.addEventListener("resize", onScroll, { passive: true });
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

  /* ---------- live multi-session hero terminal (continuous loop per tab) ---------- */
  var heroTerm = document.querySelector(".hero-term");
  if (heroTerm) {
    var cmdEl = heroTerm.querySelector("[data-term-cmd]");
    var promptEl = heroTerm.querySelector("[data-term-prompt]");
    var outEl = heroTerm.querySelector("[data-term-out]");
    var ttyEl = heroTerm.querySelector("[data-term-tty]");
    var statusEl = heroTerm.querySelector("[data-term-status]");
    var panelEl = heroTerm.querySelector("[role='tabpanel']");
    var dataEl = heroTerm.querySelector(".term-data");
    var tabButtons = Array.prototype.slice.call(heroTerm.querySelectorAll("[data-term-tab]"));
    var tabs = [];
    if (dataEl) {
      try { tabs = JSON.parse(dataEl.textContent || "[]"); } catch (e) { tabs = []; }
    }

    function pad2t(n) { return n < 10 ? "0" + n : String(n); }
    function nowHms() {
      var d = new Date();
      return pad2t(d.getHours()) + ":" + pad2t(d.getMinutes()) + ":" + pad2t(d.getSeconds());
    }
    function stampLine(text) {
      return String(text || "").replace(/\{\{ts\}\}/g, nowHms());
    }

    var sessionsById = {};
    tabs.forEach(function (t, idx) {
      var list = Array.isArray(t.sessions) && t.sessions.length
        ? t.sessions
        : [{ cmd: t.cmd || "", out: t.out || [] }];
      sessionsById[t.id] = {
        id: t.id,
        label: t.label || t.id,
        tty: t.tty || ("tty" + idx + " · " + t.id),
        prompt: t.prompt || "kou@lab:~$",
        sessions: list,
        sessionIdx: 0,
        phase: "typing",
        charPos: 0,
        lineIdx: 0,
        rendered: [],
        timer: null,
        cycles: 0,
      };
    });

    var activeTabId = tabs.length ? tabs[0].id : "";

    function makeRowEl(entry, animate) {
      var row = document.createElement("div");
      var text = typeof entry === "string" ? entry : (entry.text || "");
      var tone = typeof entry === "string" ? "normal" : (entry.tone || "normal");
      row.className = "term-out-row tone-" + tone + (animate ? " is-new" : "");
      row.textContent = text;
      return row;
    }

    function syncActiveDOM(st) {
      if (!st || !cmdEl || !outEl) return;
      var cur = st.sessions[st.sessionIdx] || st.sessions[0];
      if (promptEl) promptEl.textContent = st.prompt;
      if (ttyEl) ttyEl.textContent = st.tty;
      if (statusEl) {
        var idxLabel = (st.sessionIdx + 1) + "/" + st.sessions.length;
        statusEl.textContent = reduceMotion
          ? ("cmd " + idxLabel)
          : (st.phase === "typing" ? "exec " + idxLabel : "live " + idxLabel);
      }
      cmdEl.textContent = (cur.cmd || "").slice(0, st.charPos);
      outEl.textContent = "";
      st.rendered.forEach(function (entry) {
        outEl.appendChild(makeRowEl(entry, false));
      });
      var stateAttr = reduceMotion ? "static" : (st.phase === "holding" ? "showing" : st.phase);
      heroTerm.setAttribute("data-term-state", stateAttr);
      heroTerm.setAttribute("data-term-cmd-index", String(st.sessionIdx));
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
      var st = sessionsById[id];
      if (st) syncActiveDOM(st);
    }

    function scheduleSession(st, fn, ms) {
      clearTimeout(st.timer);
      st.timer = window.setTimeout(function () {
        if (document.visibilityState === "hidden") {
          scheduleSession(st, fn, 500);
          return;
        }
        fn();
      }, ms);
    }

    function tickSession(st) {
      var cur = st.sessions[st.sessionIdx] || st.sessions[0];
      var cmdText = cur.cmd || "";
      var outList = cur.out || [];
      var isActive = st.id === activeTabId;

      if (st.phase === "typing") {
        st.charPos = Math.min(cmdText.length, st.charPos + 1);
        if (isActive) {
          cmdEl.textContent = cmdText.slice(0, st.charPos);
          heroTerm.setAttribute("data-term-state", "typing");
          if (statusEl) statusEl.textContent = "exec " + (st.sessionIdx + 1) + "/" + st.sessions.length;
        }
        if (st.charPos < cmdText.length) {
          var delay = 20 + ((st.charPos * 11 + st.sessionIdx * 7) % 20);
          scheduleSession(st, function () { tickSession(st); }, delay);
        } else {
          st.phase = "streaming";
          st.lineIdx = 0;
          st.rendered = [];
          if (isActive) outEl.textContent = "";
          scheduleSession(st, function () { tickSession(st); }, 210);
        }
        return;
      }

      if (st.phase === "streaming") {
        if (st.lineIdx < outList.length) {
          var raw = outList[st.lineIdx];
          var stamped = {
            text: stampLine(typeof raw === "string" ? raw : raw.text),
            tone: typeof raw === "string" ? "normal" : (raw.tone || "normal"),
          };
          st.rendered.push(stamped);
          st.lineIdx += 1;
          if (isActive) {
            outEl.appendChild(makeRowEl(stamped, true));
            heroTerm.setAttribute("data-term-state", "streaming");
            if (statusEl) statusEl.textContent = "live " + (st.sessionIdx + 1) + "/" + st.sessions.length;
          }
          if (st.lineIdx < outList.length) {
            var lineDelay = 210 + ((st.lineIdx * 73) % 170);
            scheduleSession(st, function () { tickSession(st); }, lineDelay);
          } else {
            st.phase = "holding";
            if (isActive) heroTerm.setAttribute("data-term-state", "showing");
            scheduleSession(st, function () { tickSession(st); }, 3400);
          }
        } else {
          st.phase = "holding";
          if (isActive) heroTerm.setAttribute("data-term-state", "showing");
          scheduleSession(st, function () { tickSession(st); }, 3400);
        }
        return;
      }

      /* holding -> advance to next command in loop */
      st.sessionIdx = (st.sessionIdx + 1) % st.sessions.length;
      st.cycles += 1;
      st.phase = "typing";
      st.charPos = 0;
      st.lineIdx = 0;
      st.rendered = [];
      if (isActive) {
        cmdEl.textContent = "";
        outEl.textContent = "";
        heroTerm.setAttribute("data-term-cmd-index", String(st.sessionIdx));
        heroTerm.setAttribute("data-term-state", "typing");
      }
      scheduleSession(st, function () { tickSession(st); }, 180);
    }

    function selectTab(id) {
      var st = sessionsById[id];
      if (!st) return;
      setActiveTabUI(id);
      /* If user switches to a tab that was mid-hold, keep it responsive without resetting its live session */
      if (!reduceMotion && st.phase === "holding") {
        scheduleSession(st, function () { tickSession(st); }, 1800);
      }
    }

    tabButtons.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        selectTab(btn.getAttribute("data-term-tab"));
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
          selectTab(tabButtons[nextIdx].getAttribute("data-term-tab"));
        }
      });
    });

    if (reduceMotion || !cmdEl || !outEl || !tabs.length) {
      heroTerm.classList.add("is-static");
      tabs.forEach(function (t) {
        var st = sessionsById[t.id];
        var cur = st.sessions[0];
        st.charPos = (cur.cmd || "").length;
        st.rendered = (cur.out || []).map(function (entry) {
          return {
            text: stampLine(typeof entry === "string" ? entry : entry.text),
            tone: typeof entry === "string" ? "normal" : (entry.tone || "normal"),
          };
        });
        st.phase = "holding";
      });
      if (tabs.length) setActiveTabUI(tabs[0].id);
    } else {
      setActiveTabUI(tabs[0].id);
      /* Start all tab sessions independently so each tab has a live ongoing session */
      tabs.forEach(function (t, idx) {
        var st = sessionsById[t.id];
        st.charPos = 0;
        st.rendered = [];
        st.phase = "typing";
        scheduleSession(st, function () { tickSession(st); }, 180 + idx * 320);
      });
    }
  }

  /* ---------- homepage List / Graph view toggle (lazy-loads graph.js) ---------- */
  var viewButtons = Array.prototype.slice.call(document.querySelectorAll("[data-view-switch]"));
  if (viewButtons.length) {
    var listPanel = document.querySelector('[data-view-panel="list"]');
    var graphPanel = document.querySelector('[data-view-panel="graph"]');
    var graphScriptPromise = null;

    function ensureGraphScript() {
      if (window.LlunaticGraph) return Promise.resolve(window.LlunaticGraph);
      if (graphScriptPromise) return graphScriptPromise;
      graphScriptPromise = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = "/assets/js/graph.js";
        s.onload = function () { resolve(window.LlunaticGraph); };
        s.onerror = reject;
        document.body.appendChild(s);
      });
      return graphScriptPromise;
    }

    function setViewMode(mode) {
      var showGraph = mode === "graph";
      viewButtons.forEach(function (btn) {
        var active = btn.getAttribute("data-view-switch") === mode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      });
      if (listPanel) listPanel.hidden = showGraph;
      if (graphPanel) graphPanel.hidden = !showGraph;

      var mountEl = graphPanel ? graphPanel.querySelector("[data-graph-mount]") : null;
      if (showGraph && mountEl) {
        ensureGraphScript().then(function (api) {
          if (api && typeof api.mount === "function") {
            api.mount(mountEl);
            if (typeof api.resume === "function") api.resume(mountEl);
          }
        }).catch(function () {});
      } else if (!showGraph && mountEl && window.LlunaticGraph && typeof window.LlunaticGraph.pause === "function") {
        window.LlunaticGraph.pause(mountEl);
      }
    }

    viewButtons.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        setViewMode(btn.getAttribute("data-view-switch"));
      });
      btn.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          var next = viewButtons[(idx + 1) % viewButtons.length];
          next.focus();
          setViewMode(next.getAttribute("data-view-switch"));
        }
      });
    });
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
