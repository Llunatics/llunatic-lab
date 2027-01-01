/* LLUNATIC-LAB Classified Intelligence Index Graph (vanilla Canvas, zero deps) */
(function () {
  "use strict";

  var dataCache = {};
  var instances = new WeakMap();
  var reduceMotion = !!(window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function fetchGraphData(url) {
    if (dataCache[url]) return dataCache[url];
    dataCache[url] = fetch(url).then(function (r) {
      if (!r.ok) throw new Error("graph.json load failed: " + r.status);
      return r.json();
    });
    return dataCache[url];
  }

  function readPalette() {
    var isLight = document.documentElement.getAttribute("data-theme") === "light";
    if (isLight) {
      return {
        isLight: true,
        bg: "#f0ede5",
        centerGlow: "rgba(63, 98, 18, 0.045)",
        ring: "rgba(20, 19, 16, 0.075)",
        cross: "rgba(20, 19, 16, 0.08)",
        sweep: "rgba(63, 98, 18, 0.24)",
        acid: "#3f6212",
        acidRgb: "63, 98, 18",
        ink: "#141310",
        inkRgb: "20, 19, 16",
        inkDim: "#4c4940",
        inkFaint: "#6e6a5e",
        edgeHub: "rgba(20, 19, 16, 0.14)",
        edgeLeaf: "rgba(20, 19, 16, 0.07)",
        edgeRel: "rgba(63, 98, 18, 0.19)",
        edgeActive: "rgba(63, 98, 18, 0.82)",
        edgeRelActive: "rgba(63, 98, 18, 0.62)",
        articleCore: "#1c1b18",
        articleHalo: "rgba(20, 19, 16, 0.12)",
        topicHalo: "rgba(63, 98, 18, 0.14)",
        topicStroke: "rgba(63, 98, 18, 0.82)",
        leafStroke: "rgba(20, 19, 16, 0.28)",
        labelHalo: "rgba(240, 237, 229, 0.92)",
      };
    }
    return {
      isLight: false,
      bg: "#050507",
      centerGlow: "rgba(190, 242, 100, 0.045)",
      ring: "rgba(190, 242, 100, 0.055)",
      cross: "rgba(232, 231, 225, 0.055)",
      sweep: "rgba(190, 242, 100, 0.32)",
      acid: "#bef264",
      acidRgb: "190, 242, 100",
      ink: "#f2f1eb",
      inkRgb: "242, 241, 235",
      inkDim: "#a4a399",
      inkFaint: "#78776e",
      edgeHub: "rgba(232, 231, 225, 0.13)",
      edgeLeaf: "rgba(232, 231, 225, 0.055)",
      edgeRel: "rgba(190, 242, 100, 0.17)",
      edgeActive: "rgba(190, 242, 100, 0.84)",
      edgeRelActive: "rgba(190, 242, 100, 0.62)",
      articleCore: "#e6e5de",
      articleHalo: "rgba(238, 237, 230, 0.18)",
      topicHalo: "rgba(190, 242, 100, 0.20)",
      topicStroke: "rgba(190, 242, 100, 0.84)",
      leafStroke: "rgba(232, 231, 225, 0.26)",
      labelHalo: "rgba(5, 5, 7, 0.92)",
    };
  }

  function parseI18n(el) {
    var defaults = {
      statusInit: "decrypting index…",
      statusReady: "signal locked",
      statusFilter: "filter",
      statusMatch: "match",
      entries: "entries",
      topics: "topics",
      nodes: "nodes",
      links: "links",
      minShort: "min",
      dossierEntry: "dossier // entry",
      dossierTopic: "index // topic filter",
      metaDate: "date",
      metaRead: "read",
      metaLinks: "links",
      metaTopics: "topics",
      metaRelated: "connected entries",
      metaEntries: "linked entries",
      openArticle: "open file →",
      openTag: "open topic index →",
      clickAgain: "click node again or open file",
      topicAgain: "click node again for full topic",
    };
    var raw = el.getAttribute("data-graph-i18n");
    if (!raw) return defaults;
    try {
      var parsed = JSON.parse(raw);
      Object.keys(parsed).forEach(function (k) { defaults[k] = parsed[k]; });
    } catch (e) {}
    return defaults;
  }

  function createGraphInstance(mountEl) {
    var canvas = mountEl.querySelector(".intel-canvas");
    var stage = mountEl.querySelector(".intel-stage");
    var searchInput = mountEl.querySelector(".intel-search");
    var statusEl = mountEl.querySelector("[data-graph-status]");
    var statsEl = mountEl.querySelector("[data-graph-stats]");
    var zoomEl = mountEl.querySelector("[data-graph-zoom-readout]");
    var dossierEl = mountEl.querySelector("[data-graph-dossier]");
    var dossierKindEl = mountEl.querySelector("[data-dossier-kind]");
    var dossierBodyEl = mountEl.querySelector("[data-dossier-body]");
    var dossierLinkEl = mountEl.querySelector("[data-dossier-link]");
    var dossierHintEl = mountEl.querySelector("[data-dossier-hint]");
    var dossierCloseBtn = mountEl.querySelector("[data-dossier-close]");

    var srcUrl = mountEl.getAttribute("data-graph-src") || "/graph.json";
    var i18n = parseI18n(mountEl);
    var ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    var palette = readPalette();

    var state = {
      nodes: [],
      edges: [],
      nodeMap: {},
      adj: {},
      pulses: [],
      width: 960,
      height: 640,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      scale: 1,
      tx: 0,
      ty: 0,
      targetScale: null,
      targetTx: null,
      targetTy: null,
      alpha: 0.7,
      showTags: true,
      showRelated: true,
      query: "",
      matchedIds: null,
      hovered: null,
      selected: null,
      dragNode: null,
      isPanning: false,
      pointerDown: false,
      downX: 0,
      downY: 0,
      lastX: 0,
      lastY: 0,
      movedDist: 0,
      pinchDist: 0,
      paused: false,
      rafId: null,
      ready: false,
      startTime: 0,
      now: 0,
      reveal: reduceMotion ? 1 : 0,
      decrypted: reduceMotion,
      maxWorldR: 480,
    };

    function isNodeVisible(n) {
      if (n.type === "tag" && !state.showTags) return false;
      return true;
    }

    function isEdgeVisible(e) {
      if (e.type === "tag" && !state.showTags) return false;
      if (e.type === "related" && !state.showRelated) return false;
      return true;
    }

    function worldToScreen(wx, wy) {
      return {
        x: wx * state.scale + state.tx,
        y: wy * state.scale + state.ty,
      };
    }

    function screenToWorld(sx, sy) {
      return {
        x: (sx - state.tx) / state.scale,
        y: (sy - state.ty) / state.scale,
      };
    }

    function getNodeRenderPos(n) {
      if (reduceMotion || state.dragNode === n || n.fx !== null) {
        return { x: n.x, y: n.y };
      }
      var t = state.now * 0.00055;
      var amp = n.type === "tag" && n.count === 1 ? 1.1 : 1.9;
      return {
        x: n.x + Math.cos(t * n.driftFreq + n.driftPhase) * amp,
        y: n.y + Math.sin(t * n.driftFreq * 0.85 + n.driftPhase * 1.3) * amp,
      };
    }

    function updateZoomReadout() {
      if (zoomEl) zoomEl.textContent = state.scale.toFixed(2) + "×";
    }

    function updateStatusLine() {
      if (!statusEl) return;
      if (!state.decrypted) {
        statusEl.textContent = i18n.statusInit;
        return;
      }
      if (state.selected && state.selected.type === "tag") {
        statusEl.textContent = i18n.statusFilter + ": " + state.selected.label + " (" + state.selected.count + ")";
        return;
      }
      if (state.selected && state.selected.type === "article") {
        var deg = (state.adj[state.selected.id] && state.adj[state.selected.id].size) || 0;
        statusEl.textContent = state.selected.date + " · " + deg + " " + i18n.links;
        return;
      }
      if (state.matchedIds) {
        statusEl.textContent = i18n.statusMatch + ": " + state.matchedIds.size + " " + i18n.nodes;
        return;
      }
      statusEl.textContent = i18n.statusReady;
    }

    function updateStats() {
      if (!statsEl) return;
      var entries = 0, topics = 0, edges = 0;
      for (var i = 0; i < state.nodes.length; i++) {
        var n = state.nodes[i];
        if (!isNodeVisible(n)) continue;
        if (n.type === "article") entries++;
        else topics++;
      }
      for (var j = 0; j < state.edges.length; j++) {
        if (isEdgeVisible(state.edges[j])) edges++;
      }
      var parts = [entries + " " + i18n.entries];
      if (state.showTags) parts.push(topics + " " + i18n.topics);
      parts.push(edges + " " + i18n.links);
      statsEl.textContent = parts.join(" · ");
    }

    function resize() {
      if (!canvas || !stage) return;
      var rect = stage.getBoundingClientRect();
      var w = Math.max(280, Math.round(rect.width || stage.clientWidth || 960));
      var h = Math.max(280, Math.round(rect.height || stage.clientHeight || 640));
      var prevW = state.width;
      var prevH = state.height;
      state.width = w;
      state.height = h;
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * state.dpr);
      canvas.height = Math.round(h * state.dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      if (state.ready && prevW && prevH) {
        state.tx += (w - prevW) * 0.5;
        state.ty += (h - prevH) * 0.5;
        render();
      }
    }

    function computeFitTransform() {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      var count = 0;
      for (var i = 0; i < state.nodes.length; i++) {
        var n = state.nodes[i];
        if (!isNodeVisible(n)) continue;
        /* Weight fit primarily on articles + multi-article hubs so lone rim tags don't shrink core */
        var weightNode = n.type === "article" || n.count >= 2;
        if (!weightNode && state.nodes.length > 30) continue;
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
        count++;
      }
      if (!count) return { scale: 1, tx: state.width * 0.5, ty: state.height * 0.5 };
      var padX = state.width < 520 ? 34 : 74;
      var padY = state.height < 520 ? 44 : 68;
      var gw = Math.max(120, maxX - minX);
      var gh = Math.max(120, maxY - minY);
      var s = Math.min((state.width - padX * 2) / gw, (state.height - padY * 2) / gh);
      s = clamp(s, 0.36, 1.55);
      var cx = (minX + maxX) * 0.5;
      var cy = (minY + maxY) * 0.5;
      return {
        scale: s,
        tx: state.width * 0.5 - cx * s,
        ty: state.height * 0.5 - cy * s,
      };
    }

    function fitView(animate) {
      var tr = computeFitTransform();
      if (animate && !reduceMotion) {
        state.targetScale = tr.scale;
        state.targetTx = tr.tx;
        state.targetTy = tr.ty;
        startLoop();
      } else {
        state.targetScale = null;
        state.targetTx = null;
        state.targetTy = null;
        state.scale = tr.scale;
        state.tx = tr.tx;
        state.ty = tr.ty;
        updateZoomReadout();
        render();
      }
    }

    function focusNodeCamera(node, minScale) {
      if (!node) return;
      var isMobileDrawer = state.width <= 680 && !!state.selected;
      var drawerW = (!isMobileDrawer && state.selected && dossierEl)
        ? Math.min(360, dossierEl.offsetWidth || 360)
        : 0;
      var drawerH = (isMobileDrawer && dossierEl)
        ? Math.min(state.height * 0.56, dossierEl.offsetHeight || Math.round(state.height * 0.50))
        : 0;
      var targetMin = isMobileDrawer ? Math.min(minScale || 0.95, 0.95) : (minScale || 1.08);
      var nextScale = Math.max(state.scale, targetMin);
      nextScale = clamp(nextScale, 0.4, 2.4);
      var viewCenterX = (state.width - drawerW) * 0.5;
      var viewCenterY = (state.height - drawerH) * 0.5;
      var tx = viewCenterX - node.x * nextScale;
      var ty = viewCenterY - node.y * nextScale;
      if (reduceMotion) {
        state.scale = nextScale;
        state.tx = tx;
        state.ty = ty;
        updateZoomReadout();
        render();
      } else {
        state.targetScale = nextScale;
        state.targetTx = tx;
        state.targetTy = ty;
        startLoop();
      }
    }

    function zoomBy(factor, cx, cy) {
      state.targetScale = null;
      state.targetTx = null;
      state.targetTy = null;
      var px = typeof cx === "number" ? cx : state.width * 0.5;
      var py = typeof cy === "number" ? cy : state.height * 0.5;
      var nextScale = clamp(state.scale * factor, 0.28, 3.8);
      var ratio = nextScale / state.scale;
      state.tx = px - (px - state.tx) * ratio;
      state.ty = py - (py - state.ty) * ratio;
      state.scale = nextScale;
      updateZoomReadout();
      render();
    }

    /* ---------- Classified Dossier Drawer ---------- */
    function clearDossier() {
      state.selected = null;
      mountEl.classList.remove("has-dossier");
      if (dossierEl) dossierEl.hidden = true;
      updateStatusLine();
      render();
    }

    function renderDossier(node) {
      if (!dossierEl || !dossierBodyEl || !dossierKindEl || !dossierLinkEl) return;
      if (!node) {
        clearDossier();
        return;
      }

      dossierBodyEl.textContent = "";
      mountEl.classList.add("has-dossier");
      dossierEl.hidden = false;

      var neighborIds = state.adj[node.id] ? Array.from(state.adj[node.id]) : [];
      var deg = neighborIds.length;

      if (node.type === "article") {
        dossierKindEl.textContent = i18n.dossierEntry;

        /* 3-column mono metadata row */
        var metaRow = document.createElement("div");
        metaRow.className = "dossier-meta-row";
        var metaPairs = [
          [i18n.metaDate, node.date || "—"],
          [i18n.metaRead, (node.mins || 1) + " " + i18n.minShort],
          [i18n.metaLinks, String(deg).padStart(2, "0")],
        ];
        metaPairs.forEach(function (pair) {
          var cell = document.createElement("div");
          cell.className = "dossier-meta-cell";
          var k = document.createElement("span");
          k.className = "dossier-meta-k";
          k.textContent = pair[0];
          var v = document.createElement("span");
          v.className = "dossier-meta-v";
          v.textContent = pair[1];
          cell.appendChild(k);
          cell.appendChild(v);
          metaRow.appendChild(cell);
        });
        dossierBodyEl.appendChild(metaRow);

        /* Serif title */
        var titleEl = document.createElement("h2");
        titleEl.className = "dossier-title";
        titleEl.textContent = node.label;
        dossierBodyEl.appendChild(titleEl);

        /* Excerpt */
        if (node.excerpt) {
          var exEl = document.createElement("p");
          exEl.className = "dossier-excerpt";
          exEl.textContent = node.excerpt;
          dossierBodyEl.appendChild(exEl);
        }

        /* Connected Topics (clickable to pivot filter) */
        if (node.tags && node.tags.length) {
          var tagSec = document.createElement("div");
          tagSec.className = "dossier-section";
          var tagLabel = document.createElement("div");
          tagLabel.className = "dossier-sec-label";
          tagLabel.textContent = i18n.metaTopics;
          tagSec.appendChild(tagLabel);

          var tagsWrap = document.createElement("div");
          tagsWrap.className = "dossier-tags";
          node.tags.forEach(function (t) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "dossier-tag-btn";
            btn.textContent = "#" + t;
            btn.addEventListener("click", function () {
              var tn = state.nodeMap["t:" + t];
              if (tn) {
                if (!state.showTags) {
                  state.showTags = true;
                  var tBtn = mountEl.querySelector('[data-graph-toggle="tags"]');
                  if (tBtn) {
                    tBtn.classList.add("is-active");
                    tBtn.setAttribute("aria-pressed", "true");
                  }
                  updateStats();
                }
                selectNode(tn, true);
              }
            });
            tagsWrap.appendChild(btn);
          });
          tagSec.appendChild(tagsWrap);
          dossierBodyEl.appendChild(tagSec);
        }

        /* Connected related articles (by direct shared-topic link or shared hub) */
        var relatedArticles = [];
        var seenArt = {};
        seenArt[node.id] = true;
        neighborIds.forEach(function (id) {
          var nb = state.nodeMap[id];
          if (nb && nb.type === "article" && !seenArt[nb.id]) {
            seenArt[nb.id] = true;
            relatedArticles.push(nb);
          }
        });
        if (relatedArticles.length < 4) {
          node.tags.forEach(function (t) {
            var tn = state.nodeMap["t:" + t];
            if (!tn || !state.adj[tn.id]) return;
            state.adj[tn.id].forEach(function (aid) {
              var cand = state.nodeMap[aid];
              if (cand && cand.type === "article" && !seenArt[cand.id]) {
                seenArt[cand.id] = true;
                relatedArticles.push(cand);
              }
            });
          });
        }
        relatedArticles.sort(function (a, b) {
          return (b.isoDate || "").localeCompare(a.isoDate || "");
        });

        if (relatedArticles.length) {
          var relSec = document.createElement("div");
          relSec.className = "dossier-section";
          var relLabel = document.createElement("div");
          relLabel.className = "dossier-sec-label";
          relLabel.textContent = i18n.metaRelated;
          relSec.appendChild(relLabel);

          var list = document.createElement("ul");
          list.className = "dossier-list";
          relatedArticles.slice(0, 5).forEach(function (art) {
            var li = document.createElement("li");
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "dossier-item-btn";
            var ds = document.createElement("span");
            ds.className = "dossier-item-date";
            ds.textContent = art.date;
            var ts = document.createElement("span");
            ts.className = "dossier-item-title";
            ts.textContent = art.label;
            btn.appendChild(ds);
            btn.appendChild(ts);
            btn.addEventListener("click", function () {
              selectNode(art, true);
            });
            li.appendChild(btn);
            list.appendChild(li);
          });
          relSec.appendChild(list);
          dossierBodyEl.appendChild(relSec);
        }

        dossierLinkEl.textContent = i18n.openArticle;
        dossierLinkEl.href = node.url;
        if (dossierHintEl) dossierHintEl.textContent = i18n.clickAgain;
      } else {
        /* Topic filter dossier */
        dossierKindEl.textContent = i18n.dossierTopic;

        var tTitle = document.createElement("h2");
        tTitle.className = "dossier-title is-topic";
        tTitle.textContent = node.label;
        dossierBodyEl.appendChild(tTitle);

        var linkedArticles = neighborIds
          .map(function (id) { return state.nodeMap[id]; })
          .filter(function (x) { return x && x.type === "article"; })
          .sort(function (a, b) { return (b.isoDate || "").localeCompare(a.isoDate || ""); });

        var tMeta = document.createElement("div");
        tMeta.className = "dossier-meta-row";
        var tPairs = [
          [i18n.metaEntries, String(linkedArticles.length).padStart(2, "0")],
          [i18n.metaDate, linkedArticles.length ? linkedArticles[0].date : "—"],
          [i18n.metaLinks, String(deg).padStart(2, "0")],
        ];
        tPairs.forEach(function (pair) {
          var cell = document.createElement("div");
          cell.className = "dossier-meta-cell";
          var k = document.createElement("span");
          k.className = "dossier-meta-k";
          k.textContent = pair[0];
          var v = document.createElement("span");
          v.className = "dossier-meta-v";
          v.textContent = pair[1];
          cell.appendChild(k);
          cell.appendChild(v);
          tMeta.appendChild(cell);
        });
        dossierBodyEl.appendChild(tMeta);

        if (linkedArticles.length) {
          var entSec = document.createElement("div");
          entSec.className = "dossier-section";
          var entLabel = document.createElement("div");
          entLabel.className = "dossier-sec-label";
          entLabel.textContent = i18n.metaEntries;
          entSec.appendChild(entLabel);

          var eList = document.createElement("ul");
          eList.className = "dossier-list";
          linkedArticles.forEach(function (art) {
            var li = document.createElement("li");
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "dossier-item-btn";
            var ds = document.createElement("span");
            ds.className = "dossier-item-date";
            ds.textContent = art.date;
            var ts = document.createElement("span");
            ts.className = "dossier-item-title";
            ts.textContent = art.label;
            btn.appendChild(ds);
            btn.appendChild(ts);
            btn.addEventListener("click", function () {
              selectNode(art, true);
            });
            li.appendChild(btn);
            eList.appendChild(li);
          });
          entSec.appendChild(eList);
          dossierBodyEl.appendChild(entSec);
        }

        dossierLinkEl.textContent = i18n.openTag;
        dossierLinkEl.href = node.url;
        if (dossierHintEl) dossierHintEl.textContent = i18n.topicAgain;
      }

      updateStatusLine();
    }

    function selectNode(node, panTo) {
      state.selected = node;
      renderDossier(node);
      if (node && panTo) {
        focusNodeCamera(node, node.type === "tag" ? 0.92 : 1.12);
      } else {
        render();
      }
      seedFocusPulses(node);
    }

    /* ---------- Signal Flow Pulses ---------- */
    function seedAmbientPulses(rand) {
      var pool = [];
      var candidates = state.edges.filter(function (e) {
        return e.type === "related" || (e.type === "tag" && e.target.count >= 3);
      });
      var total = Math.min(24, candidates.length);
      for (var i = 0; i < total; i++) {
        var idx = Math.floor(rand() * candidates.length);
        pool.push({
          edge: candidates[idx],
          t: rand(),
          speed: 0.0018 + rand() * 0.0024,
          dir: rand() > 0.5 ? 1 : -1,
          active: false,
        });
      }
      state.pulses = pool;
    }

    function seedFocusPulses(node) {
      if (reduceMotion) return;
      state.pulses = state.pulses.filter(function (p) { return !p.active; });
      if (!node) return;
      var count = 0;
      for (var i = 0; i < state.edges.length && count < 18; i++) {
        var e = state.edges[i];
        if (!isEdgeVisible(e)) continue;
        if (e.source.id === node.id || e.target.id === node.id) {
          state.pulses.push({
            edge: e,
            t: (count * 0.17) % 1,
            speed: 0.0042 + (count % 4) * 0.0007,
            dir: e.source.id === node.id ? 1 : -1,
            active: true,
          });
          count++;
        }
      }
    }

    /* ---------- Layout Initialization & Physics ---------- */
    function initLayout(raw) {
      var rand = mulberry32(20270419);
      var nodes = (raw.nodes || []).map(function (n) {
        return {
          id: n.id,
          type: n.type,
          slug: n.slug || "",
          label: n.label,
          excerpt: n.excerpt || "",
          url: n.url,
          date: n.date || "",
          isoDate: n.isoDate || "",
          mins: n.mins || 1,
          tags: n.tags || [],
          primaryTag: n.primaryTag || "",
          tag: n.tag || "",
          count: n.count || 1,
          deg: 0,
          r: 4.5,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          fx: null,
          fy: null,
          normDist: 0,
          driftPhase: rand() * Math.PI * 2,
          driftFreq: 0.65 + rand() * 0.65,
        };
      });

      var nodeMap = {};
      var adj = {};
      nodes.forEach(function (n) {
        nodeMap[n.id] = n;
        adj[n.id] = new Set();
      });

      var edges = [];
      (raw.edges || []).forEach(function (e) {
        var s = nodeMap[e.source];
        var t = nodeMap[e.target];
        if (!s || !t) return;
        edges.push({
          source: s,
          target: t,
          type: e.type || "tag",
          weight: e.weight || 1,
        });
        s.deg += 1;
        t.deg += 1;
        adj[s.id].add(t.id);
        adj[t.id].add(s.id);
      });

      /* Tiered golden-angle constellation seeding (wider horizontal aspect on desktop) */
      var aspectX = state.width >= state.height ? 1.24 : 0.96;
      var aspectY = state.width >= state.height ? 0.88 : 1.12;
      var golden = Math.PI * (3 - Math.sqrt(5));

      var majorHubs = nodes
        .filter(function (n) { return n.type === "tag" && n.count >= 3; })
        .sort(function (a, b) { return b.count - a.count; });
      majorHubs.forEach(function (h, i) {
        var angle = i * golden;
        var rad = 95 + Math.sqrt(i + 0.5) * 62;
        h.x = Math.cos(angle) * rad * aspectX;
        h.y = Math.sin(angle) * rad * aspectY;
        h.r = clamp(5.8 + Math.sqrt(h.count) * 1.65, 6.4, 11.4);
      });

      var midHubs = nodes.filter(function (n) { return n.type === "tag" && n.count === 2; });
      midHubs.forEach(function (h, i) {
        var angle = (i + majorHubs.length) * golden;
        var rad = 240 + (i % 4) * 32;
        h.x = Math.cos(angle) * rad * aspectX;
        h.y = Math.sin(angle) * rad * aspectY;
        h.r = 5.4;
      });

      nodes.forEach(function (n) {
        if (n.type === "article") {
          n.r = clamp(3.0 + Math.sqrt(n.deg) * 0.62, 3.2, 5.2);
          var cx = 0, cy = 0, cnt = 0;
          n.tags.forEach(function (t) {
            var tn = nodeMap["t:" + t];
            if (tn && tn.count >= 2) {
              cx += tn.x;
              cy += tn.y;
              cnt++;
            }
          });
          if (cnt > 0) {
            var jitterA = rand() * Math.PI * 2;
            var jitterR = 45 + rand() * 55;
            n.x = cx / cnt + Math.cos(jitterA) * jitterR;
            n.y = cy / cnt + Math.sin(jitterA) * jitterR;
          } else {
            var a = rand() * Math.PI * 2;
            var r = 210 + rand() * 140;
            n.x = Math.cos(a) * r * aspectX;
            n.y = Math.sin(a) * r * aspectY;
          }
        }
      });

      nodes.forEach(function (n) {
        if (n.type === "tag" && n.count < 2) {
          n.r = 2.8;
          var parent = null;
          adj[n.id].forEach(function (id) { if (!parent) parent = nodeMap[id]; });
          if (parent) {
            var outA = Math.atan2(parent.y, parent.x) + (rand() - 0.5) * 1.3;
            n.x = parent.x + Math.cos(outA) * 34;
            n.y = parent.y + Math.sin(outA) * 34;
          } else {
            n.x = (rand() - 0.5) * 360;
            n.y = (rand() - 0.5) * 360;
          }
        }
      });

      state.nodes = nodes;
      state.edges = edges;
      state.nodeMap = nodeMap;
      state.adj = adj;
      mountEl.setAttribute("data-node-count", String(nodes.length));
      mountEl.setAttribute("data-edge-count", String(edges.length));

      /* Synchronous cooling warmup so constellation opens crisp and spacious */
      for (var step = 0; step < 175; step++) {
        var cool = 0.85 * (1 - step / 210);
        physicsTick(cool);
      }

      /* Compute radial distances for cinematic sweep reveal */
      var maxR = 1;
      for (var i = 0; i < nodes.length; i++) {
        var d = Math.hypot(nodes[i].x, nodes[i].y);
        if (d > maxR) maxR = d;
      }
      state.maxWorldR = maxR;
      for (var j = 0; j < nodes.length; j++) {
        nodes[j].normDist = Math.hypot(nodes[j].x, nodes[j].y) / maxR;
      }

      seedAmbientPulses(rand);

      state.alpha = reduceMotion ? 0 : 0.08;
      state.startTime = performance.now ? performance.now() : Date.now();
      state.now = state.startTime;
      state.reveal = reduceMotion ? 1 : 0;
      state.decrypted = reduceMotion;
      if (reduceMotion) mountEl.setAttribute("data-graph-decrypted", "1");

      state.ready = true;
      mountEl.setAttribute("data-graph-ready", "1");
      updateStats();
      updateStatusLine();
      fitView(false);
      startLoop();
    }

    function physicsTick(alphaOverride) {
      var a = typeof alphaOverride === "number" ? alphaOverride : state.alpha;
      var nodes = state.nodes;
      var edges = state.edges;
      var len = nodes.length;

      /* Pairwise repulsion + collision separation */
      for (var i = 0; i < len; i++) {
        var n1 = nodes[i];
        if (!isNodeVisible(n1)) continue;
        var leaf1 = n1.type === "tag" && n1.count === 1;
        for (var j = i + 1; j < len; j++) {
          var n2 = nodes[j];
          if (!isNodeVisible(n2)) continue;
          var leaf2 = n2.type === "tag" && n2.count === 1;
          var dx = n2.x - n1.x;
          var dy = n2.y - n1.y;
          var distSq = dx * dx + dy * dy + 0.01;
          if (distSq > 340000) continue;
          var dist = Math.sqrt(distSq);

          var baseRepel = 2500;
          if (n1.type === "tag" && n2.type === "tag" && !leaf1 && !leaf2) baseRepel = 5600;
          else if (n1.type === "article" && n2.type === "article") baseRepel = 3100;
          else if (leaf1 && leaf2) baseRepel = 520;
          else if (leaf1 || leaf2) baseRepel = 980;

          var repel = (baseRepel * a) / (distSq + 70);
          var minSep = (leaf1 || leaf2) ? (n1.r + n2.r + 12) : (n1.r + n2.r + 22);
          if (dist < minSep) {
            repel += ((minSep - dist) / dist) * 0.55;
          }
          var fx = (dx / dist) * repel;
          var fy = (dy / dist) * repel;
          n1.vx -= fx;
          n1.vy -= fy;
          n2.vx += fx;
          n2.vy += fy;
        }
      }

      /* Spring forces along edges */
      for (var k = 0; k < edges.length; k++) {
        var e = edges[k];
        if (!isEdgeVisible(e)) continue;
        var s = e.source;
        var t = e.target;
        var edx = t.x - s.x;
        var edy = t.y - s.y;
        var edist = Math.sqrt(edx * edx + edy * edy) || 0.01;
        var targetLen, strength;
        if (e.type === "tag") {
          var isLeaf = t.count < 2;
          targetLen = isLeaf ? 34 : (84 + Math.min(44, t.count * 3.6));
          strength = (isLeaf ? 0.11 : 0.048) * a;
        } else {
          targetLen = 128;
          strength = 0.018 * Math.min(e.weight, 3) * a;
        }
        var pull = (edist - targetLen) * strength;
        var pfx = (edx / edist) * pull;
        var pfy = (edy / edist) * pull;
        s.vx += pfx;
        s.vy += pfy;
        t.vx -= pfx;
        t.vy -= pfy;
      }

      /* Gentle elliptical gravity + integration */
      var gravX = state.width >= state.height ? 0.011 : 0.016;
      var gravY = state.width >= state.height ? 0.016 : 0.011;
      for (var m = 0; m < len; m++) {
        var n = nodes[m];
        if (!isNodeVisible(n)) continue;
        if (n.fx !== null && n.fy !== null) {
          n.x = n.fx;
          n.y = n.fy;
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        var gMult = (n.type === "tag" && n.count >= 3) ? 1.25 : 0.9;
        n.vx -= n.x * gravX * gMult * a;
        n.vy -= n.y * gravY * gMult * a;
        n.vx *= 0.82;
        n.vy *= 0.82;
        var spd = Math.hypot(n.vx, n.vy);
        if (spd > 26) {
          n.vx = (n.vx / spd) * 26;
          n.vy = (n.vy / spd) * 26;
        }
        n.x += n.vx;
        n.y += n.vy;
      }
    }

    function activeFocusNode() {
      return state.hovered || state.selected;
    }

    function isNeighbor(focus, nodeId) {
      if (!focus) return false;
      if (focus.id === nodeId) return true;
      var set = state.adj[focus.id];
      return !!(set && set.has(nodeId));
    }

    /* ---------- Canvas Drawing Helpers ---------- */
    function drawTacticalBackdrop(w, h) {
      /* Subtle central ambient glow */
      var origin = worldToScreen(0, 0);
      var glowR = Math.max(w, h) * 0.52;
      var grad = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, glowR);
      grad.addColorStop(0, palette.centerGlow);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      /* Subtle tactical range rings centered on graph origin */
      var rings = [140, 280, 420, 560];
      ctx.strokeStyle = palette.ring;
      ctx.lineWidth = 1;
      for (var i = 0; i < rings.length; i++) {
        var sr = rings[i] * state.scale;
        if (sr < 24 || sr > Math.max(w, h) * 1.9) continue;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, sr, 0, Math.PI * 2);
        ctx.stroke();

        /* Cardinal precision tick marks on inner/mid rings */
        if (i === 1 || i === 2) {
          for (var a = 0; a < 4; a++) {
            var ang = a * Math.PI * 0.5;
            var x1 = origin.x + Math.cos(ang) * (sr - 4);
            var y1 = origin.y + Math.sin(ang) * (sr - 4);
            var x2 = origin.x + Math.cos(ang) * (sr + 4);
            var y2 = origin.y + Math.sin(ang) * (sr + 4);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
        }
      }

      /* Faint origin registration crosshair */
      ctx.strokeStyle = palette.cross;
      ctx.beginPath();
      ctx.moveTo(origin.x - 10, origin.y);
      ctx.lineTo(origin.x + 10, origin.y);
      ctx.moveTo(origin.x, origin.y - 10);
      ctx.lineTo(origin.x, origin.y + 10);
      ctx.stroke();

      /* Sparse world-space coordinate crosses */
      var step = 180 * state.scale;
      if (step >= 56 && step <= 320) {
        var startX = ((origin.x % step) + step) % step;
        var startY = ((origin.y % step) + step) % step;
        ctx.strokeStyle = palette.cross;
        ctx.lineWidth = 1;
        for (var gx = startX; gx < w; gx += step) {
          for (var gy = startY; gy < h; gy += step) {
            ctx.beginPath();
            ctx.moveTo(gx - 3, gy);
            ctx.lineTo(gx + 3, gy);
            ctx.moveTo(gx, gy - 3);
            ctx.lineTo(gx, gy + 3);
            ctx.stroke();
          }
        }
      }

      /* Cinematic radial decrypt sweep ring during entrance */
      if (state.reveal < 1) {
        var sweepR = state.reveal * state.maxWorldR * 1.18 * state.scale;
        ctx.save();
        ctx.strokeStyle = palette.sweep;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = (1 - state.reveal) * 0.9;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, sweepR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawDiamond(x, y, r) {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
    }

    function drawTargetReticle(x, y, r, rot) {
      var arm = r + 7;
      var tick = 4.5;
      ctx.save();
      ctx.strokeStyle = palette.acid;
      ctx.lineWidth = 1.25;
      ctx.globalAlpha = 0.85;
      /* Corner target brackets */
      var corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (var i = 0; i < 4; i++) {
        var sx = corners[i][0];
        var sy = corners[i][1];
        var cx = x + sx * arm;
        var cy = y + sy * arm;
        ctx.beginPath();
        ctx.moveTo(cx - sx * tick, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy - sy * tick);
        ctx.stroke();
      }
      /* Subtle rotating dashed ring */
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.setLineDash([4, 5]);
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    /* ---------- Main Frame Render ---------- */
    function render() {
      if (!ctx || !state.ready) return;
      var w = state.width;
      var h = state.height;

      ctx.save();
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, w, h);

      drawTacticalBackdrop(w, h);

      var focus = activeFocusNode();
      var matches = state.matchedIds;
      var hasFilter = !!(focus || matches);
      var rev = state.reveal;
      var zoomFactor = clamp(Math.pow(state.scale, 0.42), 0.72, 1.48);

      /* Cache screen positions for this frame */
      var screenPos = {};
      var revealMap = {};
      for (var i = 0; i < state.nodes.length; i++) {
        var nd = state.nodes[i];
        if (!isNodeVisible(nd)) continue;
        var wp = getNodeRenderPos(nd);
        screenPos[nd.id] = worldToScreen(wp.x, wp.y);
        revealMap[nd.id] = rev >= 1 ? 1 : clamp((rev * 1.32 - nd.normDist * 0.68) / 0.34, 0, 1);
      }

      /* 1. Edges */
      for (var ei = 0; ei < state.edges.length; ei++) {
        var e = state.edges[ei];
        if (!isEdgeVisible(e)) continue;
        var p1 = screenPos[e.source.id];
        var p2 = screenPos[e.target.id];
        if (!p1 || !p2) continue;
        if ((p1.x < -50 && p2.x < -50) || (p1.x > w + 50 && p2.x > w + 50) ||
            (p1.y < -50 && p2.y < -50) || (p1.y > h + 50 && p2.y > h + 50)) {
          continue;
        }
        var er = Math.min(revealMap[e.source.id] || 0, revealMap[e.target.id] || 0);
        if (er <= 0.01) continue;

        var isLeafEdge = e.type === "tag" && e.target.count < 2;
        var highlighted = false;
        if (focus) {
          highlighted = (e.source.id === focus.id || e.target.id === focus.id);
        } else if (matches) {
          highlighted = matches.has(e.source.id) && matches.has(e.target.id);
        }

        /* Progressive trace during entrance reveal */
        var ex = p1.x + (p2.x - p1.x) * er;
        var ey = p1.y + (p2.y - p1.y) * er;

        ctx.beginPath();
        if (e.type === "related") ctx.setLineDash([3, 4]);
        else ctx.setLineDash([]);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(ex, ey);

        if (highlighted) {
          ctx.strokeStyle = e.type === "related" ? palette.edgeRelActive : palette.edgeActive;
          ctx.lineWidth = e.type === "related" ? 1.1 : 1.35;
          ctx.globalAlpha = er;
        } else if (hasFilter) {
          ctx.strokeStyle = e.type === "related" ? palette.edgeRel : palette.edgeHub;
          ctx.lineWidth = 0.8;
          ctx.globalAlpha = (isLeafEdge ? 0.04 : 0.11) * er;
        } else {
          ctx.strokeStyle = e.type === "related"
            ? palette.edgeRel
            : (isLeafEdge ? palette.edgeLeaf : palette.edgeHub);
          ctx.lineWidth = isLeafEdge ? 0.75 : 0.9;
          ctx.globalAlpha = er;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      /* 2. Signal flow pulses along edges */
      if (!reduceMotion && rev > 0.75) {
        for (var pi = 0; pi < state.pulses.length; pi++) {
          var pulse = state.pulses[pi];
          var pe = pulse.edge;
          if (!isEdgeVisible(pe)) continue;
          if (hasFilter && !pulse.active) continue;
          var pp1 = screenPos[pe.source.id];
          var pp2 = screenPos[pe.target.id];
          if (!pp1 || !pp2) continue;

          var u = pulse.dir > 0 ? pulse.t : (1 - pulse.t);
          var tailLen = pulse.active ? 0.16 : 0.11;
          var uTail = clamp(u - pulse.dir * tailLen, 0, 1);

          var hx = pp1.x + (pp2.x - pp1.x) * u;
          var hy = pp1.y + (pp2.y - pp1.y) * u;
          var tx = pp1.x + (pp2.x - pp1.x) * uTail;
          var ty = pp1.y + (pp2.y - pp1.y) * uTail;

          var edgeFade = Math.sin(pulse.t * Math.PI);
          var pAlpha = (pulse.active ? 0.85 : 0.42) * edgeFade * clamp((rev - 0.75) * 4, 0, 1);
          if (pAlpha <= 0.02) continue;

          var pGrad = ctx.createLinearGradient(tx, ty, hx, hy);
          pGrad.addColorStop(0, "rgba(" + palette.acidRgb + ", 0)");
          pGrad.addColorStop(1, "rgba(" + palette.acidRgb + ", " + pAlpha.toFixed(3) + ")");
          ctx.strokeStyle = pGrad;
          ctx.lineWidth = pulse.active ? 1.8 : 1.25;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(hx, hy);
          ctx.stroke();

          ctx.fillStyle = "rgba(" + palette.acidRgb + ", " + Math.min(1, pAlpha * 1.25).toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(hx, hy, pulse.active ? 1.9 : 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      /* 3. Nodes */
      var labelCandidates = [];
      var rot = reduceMotion ? 0 : (state.now * 0.0005);
      for (var ni = 0; ni < state.nodes.length; ni++) {
        var n = state.nodes[ni];
        if (!isNodeVisible(n)) continue;
        var nr = revealMap[n.id] || 0;
        if (nr <= 0.01) continue;
        var p = screenPos[n.id];
        if (!p || p.x < -36 || p.x > w + 36 || p.y < -36 || p.y > h + 36) continue;

        var isSelected = state.selected && state.selected.id === n.id;
        var isHovered = state.hovered && state.hovered.id === n.id;
        var isFocus = isSelected || isHovered;
        var isNb = focus && isNeighbor(focus, n.id);
        var isMatch = matches && matches.has(n.id);
        var isLeaf = n.type === "tag" && n.count < 2;
        var dimmed = hasFilter && !isFocus && !isNb && !isMatch;
        var r = Math.max(2.3, n.r * zoomFactor * (0.6 + 0.4 * nr));

        var baseAlpha = dimmed ? 0.14 : (isLeaf && !isFocus && !isNb && !isMatch ? 0.48 : 1);
        ctx.globalAlpha = baseAlpha * nr;

        if (n.type === "tag") {
          /* Soft radial aura for major hubs or focused topics */
          if (!dimmed && (n.count >= 3 || isFocus || isMatch)) {
            var haloR = r * (isFocus ? 3.2 : 2.5);
            var tg = ctx.createRadialGradient(p.x, p.y, r * 0.3, p.x, p.y, haloR);
            tg.addColorStop(0, isFocus
              ? "rgba(" + palette.acidRgb + ", 0.34)"
              : palette.topicHalo);
            tg.addColorStop(1, "rgba(" + palette.acidRgb + ", 0)");
            ctx.fillStyle = tg;
            ctx.beginPath();
            ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
            ctx.fill();
          }

          /* Precision diamond shape */
          drawDiamond(p.x, p.y, r);
          ctx.fillStyle = palette.bg;
          ctx.fill();
          ctx.strokeStyle = (isFocus || isNb || isMatch || n.count >= 2)
            ? palette.topicStroke
            : palette.leafStroke;
          ctx.lineWidth = isFocus ? 1.85 : (n.count >= 3 ? 1.45 : (n.count >= 2 ? 1.2 : 0.95));
          ctx.stroke();

          /* Center beacon pip for multi-article hubs or focused topic */
          if (n.count >= 2 || isFocus || isMatch) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, isFocus ? Math.max(2.1, r * 0.34) : Math.max(1.3, r * 0.24), 0, Math.PI * 2);
            ctx.fillStyle = palette.acid;
            ctx.fill();
          }
        } else {
          /* Article node: soft luminous bloom + precision core */
          if (!dimmed) {
            var aHaloR = r * (isFocus || isMatch ? 3.5 : 2.6);
            var ag = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, aHaloR);
            ag.addColorStop(0, (isFocus || isMatch)
              ? "rgba(" + palette.acidRgb + ", 0.42)"
              : palette.articleHalo);
            ag.addColorStop(1, "rgba(" + palette.inkRgb + ", 0)");
            ctx.fillStyle = ag;
            ctx.beginPath();
            ctx.arc(p.x, p.y, aHaloR, 0, Math.PI * 2);
            ctx.fill();
          }

          /* Delicate outer precision ring for well-connected entries */
          if (!dimmed && !isFocus && n.deg >= 6) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, r + 2.4, 0, Math.PI * 2);
            ctx.strokeStyle = isNb
              ? "rgba(" + palette.acidRgb + ", 0.45)"
              : "rgba(" + palette.inkRgb + ", 0.20)";
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = (isFocus || isMatch)
            ? palette.acid
            : (isNb ? palette.ink : palette.articleCore);
          ctx.fill();

          if (isNb && !isFocus && !isMatch) {
            ctx.strokeStyle = palette.acid;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        }

        if (isFocus) {
          drawTargetReticle(p.x, p.y, r, isSelected ? rot : -rot * 1.4);
        }

        /* Label priority & zoom-based fade */
        var prio = -1;
        var labelAlpha = 1;
        if (isSelected) { prio = 120; labelAlpha = 1; }
        else if (isHovered) { prio = 115; labelAlpha = 1; }
        else if (isMatch) { prio = 90; labelAlpha = 0.96; }
        else if (isNb) { prio = 78 + (n.type === "article" ? 5 : 0); labelAlpha = 0.94; }
        else if (!hasFilter && n.type === "tag" && n.count >= 4) {
          prio = 55 + n.count;
          labelAlpha = clamp((state.scale - 0.34) * 2.1, 0.55, 0.92);
        } else if (!hasFilter && n.type === "tag" && n.count >= 2 && state.scale >= 0.72) {
          prio = 36 + n.count;
          labelAlpha = clamp((state.scale - 0.68) * 2.2, 0, 0.84);
        } else if (!hasFilter && n.type === "article" && state.scale >= 1.12) {
          prio = 22 + n.deg;
          labelAlpha = clamp((state.scale - 1.08) * 2.1, 0, 0.85);
        } else if (!hasFilter && isLeaf && state.scale >= 1.65) {
          prio = 12;
          labelAlpha = clamp((state.scale - 1.6) * 1.8, 0, 0.72);
        }

        if (prio >= 0 && labelAlpha > 0.05) {
          labelCandidates.push({
            node: n,
            x: p.x,
            y: p.y,
            r: r,
            prio: prio,
            alpha: labelAlpha * nr,
            isFocus: isFocus,
            isNb: !!(isNb || isMatch),
          });
        }
      }

      /* 4. Non-overlapping crisp labels (text-halo, zero boxy cards) */
      labelCandidates.sort(function (a, b) { return b.prio - a.prio; });
      var narrow = w < 520;
      var placed = [];
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.lineJoin = "round";

      for (var c = 0; c < labelCandidates.length; c++) {
        var item = labelCandidates[c];
        var isTag = item.node.type === "tag";
        ctx.font = isTag
          ? (narrow ? '500 10px "JetBrains Mono", ui-monospace, monospace'
                    : '500 11px "JetBrains Mono", ui-monospace, monospace')
          : (narrow ? '500 10.5px "Inter", system-ui, sans-serif'
                    : '500 11.5px "Inter", system-ui, sans-serif');

        var rawTxt = item.node.label;
        var maxChars = item.isFocus
          ? (narrow ? 30 : 48)
          : (isTag ? (narrow ? 18 : 22) : (narrow ? 22 : 34));
        var txt = rawTxt.length > maxChars ? rawTxt.slice(0, maxChars - 1) + "…" : rawTxt;
        var tw = ctx.measureText(txt).width;

        var offset = item.r + (item.isFocus ? 13 : 8);
        var lx = item.x + offset;
        var ly = item.y;
        var rightLimit = (state.width > 680 && state.selected) ? (w - 372) : (w - 10);
        if (lx + tw > rightLimit) {
          lx = item.x - offset - tw;
        }
        lx = clamp(lx, 10, Math.max(10, rightLimit - tw));
        ly = clamp(ly, 18, h - 40);

        var box = { x1: lx - 4, y1: ly - 9, x2: lx + tw + 4, y2: ly + 9 };
        if (!item.isFocus) {
          var overlaps = false;
          for (var b = 0; b < placed.length; b++) {
            var pb = placed[b];
            if (!(box.x2 < pb.x1 || box.x1 > pb.x2 || box.y2 < pb.y1 || box.y1 > pb.y2)) {
              overlaps = true;
              break;
            }
          }
          if (overlaps) continue;
        }
        placed.push(box);

        ctx.globalAlpha = item.alpha;
        ctx.strokeStyle = palette.labelHalo;
        ctx.lineWidth = 3.5;
        ctx.strokeText(txt, lx, ly);

        if (item.isFocus) {
          ctx.fillStyle = palette.acid;
        } else if (item.isNb) {
          ctx.fillStyle = isTag ? palette.acid : palette.ink;
        } else {
          ctx.fillStyle = isTag ? palette.inkDim : palette.inkFaint;
        }
        ctx.fillText(txt, lx, ly);
      }

      ctx.restore();
    }

    /* ---------- Animation Loop ---------- */
    function stepLoop(ts) {
      state.rafId = null;
      if (state.paused) return;
      state.now = ts || (performance.now ? performance.now() : Date.now());

      /* Cinematic entrance progression */
      if (!reduceMotion && state.reveal < 1) {
        var elapsed = state.now - state.startTime;
        state.reveal = clamp(elapsed / 1150, 0, 1);
        if (state.reveal >= 1 && !state.decrypted) {
          state.decrypted = true;
          mountEl.setAttribute("data-graph-decrypted", "1");
          updateStatusLine();
        }
      }

      /* Smooth camera tweening */
      if (state.targetScale !== null) {
        var ease = 0.14;
        state.scale += (state.targetScale - state.scale) * ease;
        state.tx += (state.targetTx - state.tx) * ease;
        state.ty += (state.targetTy - state.ty) * ease;
        updateZoomReadout();
        if (Math.abs(state.targetScale - state.scale) < 0.002 &&
            Math.abs(state.targetTx - state.tx) < 0.4 &&
            Math.abs(state.targetTy - state.ty) < 0.4) {
          state.scale = state.targetScale;
          state.tx = state.targetTx;
          state.ty = state.targetTy;
          state.targetScale = null;
          state.targetTx = null;
          state.targetTy = null;
          updateZoomReadout();
        }
      }

      /* Physics step when active */
      if (!reduceMotion && (state.alpha > 0.0025 || state.dragNode)) {
        physicsTick();
        if (!state.dragNode) state.alpha *= 0.985;
      }

      /* Advance signal pulses */
      if (!reduceMotion) {
        for (var i = 0; i < state.pulses.length; i++) {
          var p = state.pulses[i];
          p.t += p.speed;
          if (p.t >= 1) p.t -= 1;
        }
      }

      render();

      if (!reduceMotion) {
        state.rafId = window.requestAnimationFrame(stepLoop);
      }
    }

    function startLoop() {
      if (state.paused || state.rafId) return;
      if (typeof window.requestAnimationFrame === "function" && !reduceMotion) {
        state.rafId = window.requestAnimationFrame(stepLoop);
      } else {
        render();
      }
    }

    function reheat(val) {
      if (reduceMotion) {
        render();
        return;
      }
      state.alpha = Math.max(state.alpha, val || 0.28);
      startLoop();
    }

    /* ---------- Hit Testing & Pointer Handling ---------- */
    function hitTest(sx, sy) {
      var best = null;
      var bestDist = Infinity;
      for (var i = 0; i < state.nodes.length; i++) {
        var n = state.nodes[i];
        if (!isNodeVisible(n)) continue;
        var wp = getNodeRenderPos(n);
        var p = worldToScreen(wp.x, wp.y);
        var d = Math.hypot(p.x - sx, p.y - sy);
        var hitR = Math.max(13, n.r * clamp(state.scale, 0.75, 1.5) + 8);
        if (d <= hitR && d < bestDist) {
          best = n;
          bestDist = d;
        }
      }
      return best;
    }

    function canvasCoords(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    }

    function handleNodeClick(node) {
      if (!node) {
        clearDossier();
        seedFocusPulses(null);
        return;
      }
      /* Clicking the already-selected node a second time navigates to its file/topic page */
      if (state.selected && state.selected.id === node.id) {
        window.location.href = node.url;
        return;
      }
      selectNode(node, true);
    }

    if (canvas) {
      canvas.addEventListener("mousedown", function (e) {
        if (e.button !== 0 || !state.ready) return;
        state.targetScale = null;
        state.targetTx = null;
        state.targetTy = null;
        var pt = canvasCoords(e.clientX, e.clientY);
        var hit = hitTest(pt.x, pt.y);
        state.pointerDown = true;
        state.downX = pt.x;
        state.downY = pt.y;
        state.lastX = pt.x;
        state.lastY = pt.y;
        state.movedDist = 0;
        if (hit) {
          state.dragNode = hit;
          var wpt = screenToWorld(pt.x, pt.y);
          hit.fx = wpt.x;
          hit.fy = wpt.y;
          state.hovered = hit;
          canvas.classList.add("is-dragging");
          reheat(0.32);
        } else {
          state.isPanning = true;
          canvas.classList.add("is-dragging");
        }
      });

      window.addEventListener("mousemove", function (e) {
        if (!state.ready) return;
        var pt = canvasCoords(e.clientX, e.clientY);
        if (state.dragNode) {
          var dx = pt.x - state.lastX;
          var dy = pt.y - state.lastY;
          state.movedDist += Math.hypot(dx, dy);
          state.lastX = pt.x;
          state.lastY = pt.y;
          var wpt = screenToWorld(pt.x, pt.y);
          state.dragNode.fx = wpt.x;
          state.dragNode.fy = wpt.y;
          state.dragNode.x = wpt.x;
          state.dragNode.y = wpt.y;
          reheat(0.28);
          return;
        }
        if (state.isPanning) {
          var pdx = pt.x - state.lastX;
          var pdy = pt.y - state.lastY;
          state.movedDist += Math.hypot(pdx, pdy);
          state.tx += pdx;
          state.ty += pdy;
          state.lastX = pt.x;
          state.lastY = pt.y;
          render();
          return;
        }
        if (e.target === canvas) {
          var hit = hitTest(pt.x, pt.y);
          if (hit !== state.hovered) {
            state.hovered = hit;
            canvas.classList.toggle("is-pointer", !!hit);
            if (!state.selected) seedFocusPulses(hit);
            render();
          }
        }
      });

      window.addEventListener("mouseup", function (e) {
        if (!state.pointerDown) return;
        var wasClick = state.movedDist < 6;
        var dragged = state.dragNode;
        if (dragged) {
          dragged.fx = null;
          dragged.fy = null;
        }
        state.dragNode = null;
        state.isPanning = false;
        state.pointerDown = false;
        canvas.classList.remove("is-dragging");
        if (wasClick) {
          var pt = canvasCoords(e.clientX, e.clientY);
          handleNodeClick(dragged || hitTest(pt.x, pt.y));
        }
      });

      canvas.addEventListener("dblclick", function (e) {
        var pt = canvasCoords(e.clientX, e.clientY);
        if (!hitTest(pt.x, pt.y)) fitView(true);
      });

      canvas.addEventListener("mouseleave", function () {
        if (!state.pointerDown && state.hovered) {
          state.hovered = null;
          canvas.classList.remove("is-pointer");
          if (!state.selected) seedFocusPulses(null);
          render();
        }
      });

      canvas.addEventListener("wheel", function (e) {
        e.preventDefault();
        var pt = canvasCoords(e.clientX, e.clientY);
        var factor = e.deltaY < 0 ? 1.12 : 0.89;
        zoomBy(factor, pt.x, pt.y);
      }, { passive: false });

      /* Touch: single-finger drag/pan, two-finger pinch zoom */
      canvas.addEventListener("touchstart", function (e) {
        if (!state.ready) return;
        state.targetScale = null;
        state.targetTx = null;
        state.targetTy = null;
        if (e.touches.length === 1) {
          e.preventDefault();
          var t = e.touches[0];
          var pt = canvasCoords(t.clientX, t.clientY);
          var hit = hitTest(pt.x, pt.y);
          state.pointerDown = true;
          state.downX = pt.x;
          state.downY = pt.y;
          state.lastX = pt.x;
          state.lastY = pt.y;
          state.movedDist = 0;
          state.pinchDist = 0;
          if (hit) {
            state.dragNode = hit;
            var wpt = screenToWorld(pt.x, pt.y);
            hit.fx = wpt.x;
            hit.fy = wpt.y;
            state.hovered = hit;
            reheat(0.32);
          } else {
            state.isPanning = true;
          }
        } else if (e.touches.length === 2) {
          e.preventDefault();
          if (state.dragNode) {
            state.dragNode.fx = null;
            state.dragNode.fy = null;
            state.dragNode = null;
          }
          state.isPanning = false;
          var p1 = canvasCoords(e.touches[0].clientX, e.touches[0].clientY);
          var p2 = canvasCoords(e.touches[1].clientX, e.touches[1].clientY);
          state.pinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          state.lastX = (p1.x + p2.x) * 0.5;
          state.lastY = (p1.y + p2.y) * 0.5;
        }
      }, { passive: false });

      canvas.addEventListener("touchmove", function (e) {
        if (!state.ready) return;
        if (e.touches.length === 1 && state.pointerDown) {
          e.preventDefault();
          var t = e.touches[0];
          var pt = canvasCoords(t.clientX, t.clientY);
          var dx = pt.x - state.lastX;
          var dy = pt.y - state.lastY;
          state.movedDist += Math.hypot(dx, dy);
          state.lastX = pt.x;
          state.lastY = pt.y;
          if (state.dragNode) {
            var wpt = screenToWorld(pt.x, pt.y);
            state.dragNode.fx = wpt.x;
            state.dragNode.fy = wpt.y;
            state.dragNode.x = wpt.x;
            state.dragNode.y = wpt.y;
            reheat(0.28);
          } else if (state.isPanning) {
            state.tx += dx;
            state.ty += dy;
            render();
          }
        } else if (e.touches.length === 2) {
          e.preventDefault();
          var p1 = canvasCoords(e.touches[0].clientX, e.touches[0].clientY);
          var p2 = canvasCoords(e.touches[1].clientX, e.touches[1].clientY);
          var dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          var midX = (p1.x + p2.x) * 0.5;
          var midY = (p1.y + p2.y) * 0.5;
          state.tx += midX - state.lastX;
          state.ty += midY - state.lastY;
          if (state.pinchDist > 8 && dist > 8) {
            zoomBy(dist / state.pinchDist, midX, midY);
          } else {
            render();
          }
          state.pinchDist = dist;
          state.lastX = midX;
          state.lastY = midY;
          state.movedDist = 99;
        }
      }, { passive: false });

      canvas.addEventListener("touchend", function (e) {
        if (e.touches.length === 0) {
          var wasTap = state.pointerDown && state.movedDist < 9;
          var dragged = state.dragNode;
          if (dragged) {
            dragged.fx = null;
            dragged.fy = null;
          }
          state.dragNode = null;
          state.isPanning = false;
          state.pointerDown = false;
          state.pinchDist = 0;
          state.hovered = null;
          if (wasTap) {
            handleNodeClick(dragged || hitTest(state.downX, state.downY));
          }
        }
      });
    }

    /* ---------- Controls, Dossier Close, Search & Keyboard ---------- */
    if (dossierCloseBtn) {
      dossierCloseBtn.addEventListener("click", function () {
        clearDossier();
        seedFocusPulses(null);
      });
    }

    mountEl.querySelectorAll("[data-graph-zoom]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var action = btn.getAttribute("data-graph-zoom");
        if (action === "in") zoomBy(1.24);
        else if (action === "out") zoomBy(0.8);
        else if (action === "fit") fitView(true);
      });
    });

    mountEl.querySelectorAll("[data-graph-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-graph-toggle");
        if (key === "tags") {
          state.showTags = !state.showTags;
          btn.classList.toggle("is-active", state.showTags);
          btn.setAttribute("aria-pressed", state.showTags ? "true" : "false");
          if (!state.showTags && state.selected && state.selected.type === "tag") {
            clearDossier();
          }
        } else if (key === "related") {
          state.showRelated = !state.showRelated;
          btn.classList.toggle("is-active", state.showRelated);
          btn.setAttribute("aria-pressed", state.showRelated ? "true" : "false");
        }
        updateStats();
        reheat(0.24);
      });
    });

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        var q = searchInput.value.trim().toLowerCase();
        var cleanQ = q.charAt(0) === "#" ? q.slice(1) : q;
        state.query = q;
        if (!cleanQ) {
          state.matchedIds = null;
          updateStatusLine();
          render();
          return;
        }
        var set = new Set();
        state.nodes.forEach(function (n) {
          if (!isNodeVisible(n)) return;
          var hay = (n.label + " " + (n.excerpt || "") + " " + (n.tags ? n.tags.join(" ") : "")).toLowerCase();
          if (hay.indexOf(cleanQ) !== -1 || hay.indexOf(q) !== -1) {
            set.add(n.id);
          }
        });
        state.matchedIds = set;
        updateStatusLine();
        render();
      });

      searchInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && state.matchedIds && state.matchedIds.size) {
          var firstId = state.matchedIds.values().next().value;
          var node = state.nodeMap[firstId];
          if (node) selectNode(node, true);
        } else if (e.key === "Escape") {
          searchInput.value = "";
          state.query = "";
          state.matchedIds = null;
          searchInput.blur();
          updateStatusLine();
          render();
        }
      });
    }

    document.addEventListener("keydown", function (e) {
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      var typing = tag === "input" || tag === "textarea";
      if (e.key === "Escape" && !typing && state.selected) {
        clearDossier();
        seedFocusPulses(null);
      } else if (e.key === "/" && !typing && searchInput) {
        e.preventDefault();
        searchInput.focus();
      } else if (!typing && (e.key === "+" || e.key === "=")) {
        zoomBy(1.2);
      } else if (!typing && e.key === "-") {
        zoomBy(0.82);
      } else if (!typing && e.key === "0") {
        fitView(true);
      }
    });

    /* Resize & theme change observers */
    if (typeof window.ResizeObserver === "function" && stage) {
      var ro = new window.ResizeObserver(function () { resize(); });
      ro.observe(stage);
    } else {
      window.addEventListener("resize", resize);
    }
    if (typeof window.MutationObserver === "function") {
      var mo = new window.MutationObserver(function () {
        palette = readPalette();
        render();
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }

    resize();
    fetchGraphData(srcUrl).then(initLayout).catch(function () {});

    var api = {
      resize: resize,
      fitView: fitView,
      zoomBy: zoomBy,
      clearSelection: clearDossier,
      pause: function () {
        state.paused = true;
        if (state.rafId && typeof window.cancelAnimationFrame === "function") {
          window.cancelAnimationFrame(state.rafId);
        }
        state.rafId = null;
      },
      resume: function () {
        state.paused = false;
        resize();
        if (state.ready) startLoop();
      },
      getState: function () {
        return {
          ready: state.ready,
          decrypted: state.decrypted,
          scale: state.scale,
          tx: state.tx,
          ty: state.ty,
          nodeCount: state.nodes.length,
          edgeCount: state.edges.length,
          hovered: state.hovered ? state.hovered.id : null,
          selected: state.selected ? state.selected.id : null,
          matchedCount: state.matchedIds ? state.matchedIds.size : 0,
        };
      },
      nodes: function () { return state.nodes; },
      worldToScreen: worldToScreen,
      screenToWorld: screenToWorld,
      selectNodeById: function (id) {
        var n = state.nodeMap[id] || null;
        if (!n) {
          clearDossier();
          return null;
        }
        selectNode(n, false);
        return n;
      },
    };
    mountEl.__graph = api;
    return api;
  }

  function mount(el) {
    if (!el) return null;
    if (instances.has(el)) return instances.get(el);
    var inst = createGraphInstance(el);
    instances.set(el, inst);
    return inst;
  }

  function mountAll() {
    document.querySelectorAll("[data-graph-mount]").forEach(function (el) {
      if (el.closest("[hidden]")) return;
      mount(el);
    });
  }

  window.LlunaticGraph = {
    mount: mount,
    mountAll: mountAll,
    pause: function (el) {
      var inst = instances.get(el);
      if (inst) inst.pause();
    },
    resume: function (el) {
      var inst = instances.get(el);
      if (inst) inst.resume();
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAll);
  } else {
    mountAll();
  }
})();
