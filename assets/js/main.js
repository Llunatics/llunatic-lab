/* LLUNATIC-LAB interactions */
(function () {
  "use strict";
  var root = document.documentElement;
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function prefersReducedMotion() {
    return !!(motionQuery && motionQuery.matches);
  }

  /* ---------- theme ---------- */
  function setTheme(t) {
    root.setAttribute("data-theme", t);
    try { localStorage.setItem("llunatic-theme", t); } catch (e) {}
    var dark = t !== "light";
    document.querySelectorAll(".theme-toggle").forEach(function (b) {
      b.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      b.innerHTML = dark ? ICON_SUN : ICON_MOON;
    });
  }
  var ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var saved = null;
  try { saved = localStorage.getItem("llunatic-theme"); } catch (e) {}
  setTheme(saved || "dark");
  document.querySelectorAll(".theme-toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      setTheme(root.getAttribute("data-theme") === "light" ? "dark" : "light");
    });
  });

  /* ---------- scroll state: topbar, reading progress, back-to-top ---------- */
  var nav = document.querySelector(".nav");
  var prog = document.querySelector(".progress");
  var articleBody = document.querySelector(".article-body");
  var backTop = document.querySelector(".back-to-top");
  var scrollTicking = false;

  function updateScrollState() {
    scrollTicking = false;
    var y = window.scrollY || document.documentElement.scrollTop || 0;

    if (nav) {
      nav.classList.toggle("is-scrolled", y > 12);
    }

    if (prog) {
      if (articleBody) {
        var h = document.documentElement;
        var max = Math.max(1, h.scrollHeight - h.clientHeight);
        var artEnd = articleBody.offsetTop + articleBody.offsetHeight - window.innerHeight;
        var denom = artEnd > 40 ? Math.min(max, artEnd) : max;
        var pct = Math.max(0, Math.min(100, (y / denom) * 100));
        prog.style.width = pct.toFixed(2) + "%";
        prog.classList.toggle("is-active", y > 4);
      } else {
        prog.style.width = "0%";
        prog.classList.remove("is-active");
      }
    }

    if (backTop) {
      backTop.classList.toggle("is-visible", y > 360);
    }
  }

  function onScrollFrame() {
    if (!scrollTicking) {
      scrollTicking = true;
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(updateScrollState);
      } else {
        updateScrollState();
      }
    }
  }

  window.addEventListener("scroll", onScrollFrame, { passive: true });
  window.addEventListener("resize", onScrollFrame, { passive: true });
  updateScrollState();

  if (backTop) {
    backTop.addEventListener("click", function () {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth"
      });
    });
  }

  /* ---------- reversible scroll reveal ---------- */
  if (articleBody) {
    articleBody.querySelectorAll(".prose > h2, .prose > pre, .prose > blockquote, .prose > .tbl-wrap").forEach(function (el) {
      el.classList.add("rv");
    });
  }
  var revealEls = Array.prototype.slice.call(document.querySelectorAll(".rv"));
  var revealObserver = null;

  function teardownReveal() {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    root.classList.remove("has-reveal");
    revealEls.forEach(function (el) { el.classList.remove("in"); });
  }

  function setupReveal() {
    if (!revealEls.length || !("IntersectionObserver" in window) || prefersReducedMotion()) {
      teardownReveal();
      return;
    }
    root.classList.add("has-reveal");
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("in");
        } else {
          en.target.classList.remove("in");
        }
      });
    }, {
      threshold: 0.01,
      rootMargin: "0px 0px -24px 0px"
    });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  setupReveal();
  if (motionQuery) {
    var onMotionChange = function () {
      if (prefersReducedMotion()) teardownReveal();
      else if (!revealObserver) setupReveal();
    };
    if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  }

  /* ---------- TOC scrollspy ---------- */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
  if (tocLinks.length) {
    var heads = tocLinks.map(function (a) { return document.querySelector(a.getAttribute("href")); })
      .filter(Boolean);
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          tocLinks.forEach(function (a) {
            a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id);
          });
        }
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    heads.forEach(function (h) { spy.observe(h); });
  }

  /* ---------- code copy buttons ---------- */
  document.querySelectorAll("pre").forEach(function (pre) {
    var code = pre.querySelector("code");
    if (!code) return;
    var lang = (code.className.match(/language-(\w+)/) || [null, "code"])[1];
    var head = document.createElement("div");
    head.className = "code-head";
    var label = document.createElement("span");
    label.textContent = lang;
    head.appendChild(label);
    var btn = document.createElement("button");
    btn.className = "copy-btn";
    btn.textContent = "Copy";
    btn.addEventListener("click", function () {
      navigator.clipboard.writeText(code.innerText).then(function () {
        btn.classList.remove("is-error");
        btn.classList.add("is-copied");
        btn.textContent = "Copied";
        setTimeout(function () {
          btn.classList.remove("is-copied");
          btn.textContent = "Copy";
        }, 1600);
      }).catch(function () {
        btn.classList.add("is-error");
        btn.textContent = "Copy failed";
        setTimeout(function () {
          btn.classList.remove("is-error");
          btn.textContent = "Copy";
        }, 1600);
      });
    });
    head.appendChild(btn);
    pre.insertBefore(head, pre.firstChild);
  });

  /* ---------- glossary tooltips ---------- */
  var pop = document.createElement("div");
  pop.className = "gloss-pop";
  document.body.appendChild(pop);
  var hideTimer = null;

  function showPop(term, def, anchor) {
    // textContent, bukan innerHTML: data-def berasal dari glossary.json dan
    // tidak boleh bisa menyuntik HTML.
    pop.textContent = "";
    var b = document.createElement("b");
    b.textContent = term;
    pop.appendChild(b);
    pop.appendChild(document.createTextNode(def));
    pop.classList.add("show");
    var isMobile = window.matchMedia && window.matchMedia("(max-width: 639px)").matches;
    if (isMobile) {
      pop.style.left = "";
      pop.style.top = "";
      pop.style.maxWidth = "";
      return;
    }
    var r = anchor.getBoundingClientRect();
    var pw = Math.min(300, window.innerWidth - 32);
    var x = Math.max(16, Math.min(window.innerWidth - pw - 16, r.left + r.width / 2 - pw / 2));
    var y = r.bottom + 10;
    if (y + 140 > window.innerHeight) y = r.top - 150;
    pop.style.left = x + "px";
    pop.style.top = Math.max(12, y) + "px";
    pop.style.maxWidth = pw + "px";
  }
  function hidePop() { pop.classList.remove("show"); }

  document.querySelectorAll(".gterm").forEach(function (el) {
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
    var show = function () {
      showPop(el.getAttribute("data-term"), el.getAttribute("data-def"), el);
    };
    el.addEventListener("mouseenter", function () {
      clearTimeout(hideTimer);
      show();
    });
    el.addEventListener("mouseleave", function () {
      hideTimer = setTimeout(hidePop, 180);
    });
    el.addEventListener("focus", function () {
      clearTimeout(hideTimer);
      show();
    });
    el.addEventListener("blur", function () {
      hidePop();
    });
    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (pop.classList.contains("show")) hidePop();
        else show();
      }
    });
    el.addEventListener("click", function (e) {
      e.preventDefault();
      if (pop.classList.contains("show")) hidePop();
      else show();
    });
  });
  pop.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
  pop.addEventListener("mouseleave", function () { hidePop(); });
  window.addEventListener("scroll", hidePop, { passive: true });
  document.addEventListener("pointerdown", function (e) {
    if (!pop.classList.contains("show")) return;
    if (!pop.contains(e.target) && !(e.target.closest && e.target.closest(".gterm"))) {
      hidePop();
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") hidePop();
  });

  /* ---------- search ---------- */
  var overlay = document.querySelector(".search-overlay");
  var input = document.querySelector(".search-box input");
  var results = document.querySelector(".search-results");
  var index = null;

  function openSearch() {
    overlay.classList.add("open");
    input.value = "";
    results.innerHTML = "";
    setTimeout(function () { input.focus(); }, 60);
    if (!index) {
      var searchUrl = document.documentElement.lang === "id" ? "/id/search.json" : "/search.json";
      fetch(searchUrl).then(function (r) {
        if (r.ok === false) throw new Error("search failed");
        return r.json();
      }).then(function (j) { index = j; }).catch(function () {
        results.textContent = "";
        var err = document.createElement("div");
        err.className = "empty is-error";
        err.textContent = document.documentElement.lang === "id"
          ? "Gagal memuat indeks pencarian."
          : "Failed to load search index.";
        results.appendChild(err);
      });
    }
  }
  function closeSearch() { overlay.classList.remove("open"); }

  document.querySelectorAll(".search-toggle").forEach(function (b) {
    b.addEventListener("click", openSearch);
  });
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) closeSearch();
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
    if (e.key === "Escape") closeSearch();
  });
  var SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
  document.querySelectorAll(".search-toggle").forEach(function (b) { b.innerHTML = SEARCH_ICON; });

  if (input) {
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      if (!index || q.length < 2) { results.innerHTML = ""; return; }
      var hits = index.filter(function (a) {
        return (a.title + " " + a.excerpt + " " + a.tags.join(" ")).toLowerCase().indexOf(q) !== -1;
      }).slice(0, 8);
      results.textContent = "";
      if (hits.length) {
        // DOM API, bukan innerHTML: judul di search.json adalah teks mentah.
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

  /* ---------- ticker: clone items once for seamless left-scrolling marquee ---------- */
  document.querySelectorAll(".ticker-track").forEach(function (track) {
    if (track.getAttribute("data-cloned") === "1") return;
    var items = Array.prototype.slice.call(track.children);
    if (!items.length) return;
    var frag = document.createDocumentFragment();
    items.forEach(function (node) {
      var clone = node.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      if (clone.tagName === "A") clone.setAttribute("tabindex", "-1");
      frag.appendChild(clone);
    });
    track.appendChild(frag);
    track.setAttribute("data-cloned", "1");
    if (track.parentElement) track.parentElement.classList.add("is-ready");
  });

  /* ---------- footer year ---------- */
  document.querySelectorAll(".js-year").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
})();
