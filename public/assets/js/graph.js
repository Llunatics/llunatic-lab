/* LLUNATIC-LAB Obsidian-style force-directed knowledge graph (vanilla Canvas, zero deps) */
(function () {
  "use strict";

  var dataCache = {};
  var instances = new WeakMap();
  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  function fetchGraphData(url) {
    if (dataCache[url]) return dataCache[url];
    dataCache[url] = fetch(url).then(function (r) {
      if (!r.ok) throw new Error("graph.json load failed: " + r.status);
      return r.json();
    });
    return dataCache[url];
  }

  function readPalette() {
    var cs = window.getComputedStyle(document.documentElement);
    var isLight = document.documentElement.getAttribute("data-theme") === "light";
    var get = function (k, fb) {
      var v = cs.getPropertyValue(k);
      return (v && v.trim()) || fb;
    };
    return {
      isLight: isLight,
      bg: get("--bg", isLight ? "#f4f2eb" : "#09090b"),
      bgElev: get("--bg-elev", isLight ? "#eae7dc" : "#101014"),
      ink: get("--ink", isLight ? "#141310" : "#e8e7e1"),
      inkDim: get("--ink-dim", isLight ? "#4c4940" : "#9e9d94"),
      inkFaint: get("--ink-faint", isLight ? "#676357" : "#7b7a71"),
      acid: get("--acid", isLight ? "#3f6212" : "#bef264"),
      edgeTag: isLight ? "rgba(20, 19, 16, 0.14)" : "rgba(232, 231, 225, 0.13)",
      edgeRel: isLight ? "rgba(63, 98, 18, 0.20)" : "rgba(190, 242, 100, 0.18)",
      edgeActive: isLight ? "rgba(63, 98, 18, 0.85)" : "rgba(190, 242, 100, 0.78)",
      edgeRelActive: isLight ? "rgba(63, 98, 18, 0.65)" : "rgba(190, 242, 100, 0.56)",
      tagStroke: isLight ? "rgba(63, 98, 18, 0.75)" : "rgba(190, 242, 100, 0.68)",
      tagLeafStroke: isLight ? "rgba(20, 19, 16, 0.34)" : "rgba(232, 231, 225, 0.30)",
      labelBg: isLight ? "rgba(244, 242, 235, 0.92)" : "rgba(9, 9, 11, 0.88)",
      labelBorder: isLight ? "rgba(63, 98, 18, 0.45)" : "rgba(190, 242, 100, 0.42)",
    };
  }

  function createGraphInstance(mountEl) {
    var canvas = mountEl.querySelector(".graph-canvas");
    var stage = mountEl.querySelector(".graph-stage");
    var searchInput = mountEl.querySelector(".graph-search");
    var hudTitle = mountEl.querySelector("[data-graph-hud-title]");
    var hudMeta = mountEl.querySelector("[data-graph-hud-meta]");
    var hudLink = mountEl.querySelector("[data-graph-hud-link]");
    var statsEl = mountEl.querySelector("[data-graph-stats]");
    var srcUrl = mountEl.getAttribute("data-graph-src") || "/graph.json";
    var labelOpenArticle = mountEl.getAttribute("data-label-open-article") || "Open entry →";
    var labelOpenTag = mountEl.getAttribute("data-label-open-tag") || "View topic →";
    var labelNodes = mountEl.getAttribute("data-label-nodes") || "nodes";
    var labelLinks = mountEl.getAttribute("data-label-links") || "links";
    var defaultHudTitle = hudTitle ? hudTitle.textContent : "";
    var defaultHudMeta = hudMeta ? hudMeta.textContent : "";

    var ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    var palette = readPalette();

    var state = {
      nodes: [],
      edges: [],
      nodeMap: {},
      adj: {},
      width: 640,
      height: 480,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      scale: 1,
      tx: 0,
      ty: 0,
      alpha: 0.6,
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
      touches: {},
      pinchDist: 0,
      paused: false,
      rafId: null,
      ready: false,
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

    function resize() {
      if (!canvas || !stage) return;
      var rect = stage.getBoundingClientRect();
      var w = Math.max(260, Math.round(rect.width || stage.clientWidth || 640));
      var h = Math.max(260, Math.round(rect.height || stage.clientHeight || 460));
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

    function fitView() {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      var count = 0;
      for (var i = 0; i < state.nodes.length; i++) {
        var n = state.nodes[i];
        if (!isNodeVisible(n)) continue;
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
        count++;
      }
      if (!count) return;
      var pad = Math.min(state.width, state.height) < 460 ? 36 : 56;
      var gw = Math.max(80, maxX - minX);
      var gh = Math.max(80, maxY - minY);
      var s = Math.min((state.width - pad * 2) / gw, (state.height - pad * 2) / gh);
      state.scale = Math.max(0.28, Math.min(1.65, s));
      var cx = (minX + maxX) * 0.5;
      var cy = (minY + maxY) * 0.5;
      state.tx = state.width * 0.5 - cx * state.scale;
      state.ty = state.height * 0.5 - cy * state.scale;
      render();
    }

    function zoomBy(factor, cx, cy) {
      var px = typeof cx === "number" ? cx : state.width * 0.5;
      var py = typeof cy === "number" ? cy : state.height * 0.5;
      var nextScale = Math.max(0.24, Math.min(4.2, state.scale * factor));
      var ratio = nextScale / state.scale;
      state.tx = px - (px - state.tx) * ratio;
      state.ty = py - (py - state.ty) * ratio;
      state.scale = nextScale;
      render();
    }

    function updateHud(node) {
      if (!hudTitle || !hudMeta || !hudLink) return;
      if (!node) {
        hudTitle.textContent = defaultHudTitle;
        hudMeta.textContent = defaultHudMeta;
        hudLink.hidden = true;
        hudLink.removeAttribute("href");
        return;
      }
      var deg = (state.adj[node.id] && state.adj[node.id].size) || 0;
      hudTitle.textContent = node.label;
      if (node.type === "article") {
        var tagStr = (node.tags || []).slice(0, 4).map(function (t) { return "#" + t; }).join(" ");
        hudMeta.textContent = (node.date ? node.date + " · " : "") + tagStr;
        hudLink.textContent = labelOpenArticle;
        hudLink.href = node.url;
        hudLink.hidden = false;
      } else {
        hudMeta.textContent = node.count + " " + labelLinks + " · " + deg + " " + labelNodes;
        hudLink.textContent = labelOpenTag;
        hudLink.href = node.url;
        hudLink.hidden = false;
      }
    }

    function updateStats() {
      if (!statsEl) return;
      var vn = 0, ve = 0;
      for (var i = 0; i < state.nodes.length; i++) if (isNodeVisible(state.nodes[i])) vn++;
      for (var j = 0; j < state.edges.length; j++) if (isEdgeVisible(state.edges[j])) ve++;
      var txt = vn + " " + labelNodes + " · " + ve + " " + labelLinks;
      statsEl.textContent = txt;
      defaultHudTitle = txt;
      if (!state.hovered && !state.selected && hudTitle) {
        hudTitle.textContent = txt;
      }
    }

    function initLayout(raw) {
      var rand = mulberry32(20270102);
      var nodes = (raw.nodes || []).map(function (n) {
        return {
          id: n.id,
          type: n.type,
          label: n.label,
          url: n.url,
          date: n.date || "",
          tags: n.tags || [],
          primaryTag: n.primaryTag || "",
          tag: n.tag || "",
          count: n.count || 1,
          deg: 0,
          r: 4,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          fx: null,
          fy: null,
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

      /* Compute visual radii and cluster-seeded positions */
      var hubs = nodes.filter(function (n) { return n.type === "tag" && n.count >= 2; });
      var hubAngleStep = (Math.PI * 2) / Math.max(1, hubs.length);
      hubs.forEach(function (h, i) {
        var angle = i * hubAngleStep;
        var ring = i < 6 ? 115 : 225 + (i % 3) * 35;
        h.x = Math.cos(angle) * ring + (rand() - 0.5) * 24;
        h.y = Math.sin(angle) * ring + (rand() - 0.5) * 24;
        h.r = Math.min(11.5, 4.4 + Math.sqrt(h.count) * 1.9);
      });

      nodes.forEach(function (n) {
        if (n.type === "article") {
          n.r = Math.min(7.2, 4.0 + Math.min(3.0, n.deg * 0.35));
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
            n.x = cx / cnt + (rand() - 0.5) * 70;
            n.y = cy / cnt + (rand() - 0.5) * 70;
          } else {
            var a = rand() * Math.PI * 2;
            var r = 160 + rand() * 140;
            n.x = Math.cos(a) * r;
            n.y = Math.sin(a) * r;
          }
        }
      });

      nodes.forEach(function (n) {
        if (n.type === "tag" && n.count < 2) {
          n.r = 3.1;
          var firstNb = null;
          adj[n.id].forEach(function (id) { if (!firstNb) firstNb = nodeMap[id]; });
          if (firstNb) {
            var a = rand() * Math.PI * 2;
            n.x = firstNb.x + Math.cos(a) * 44;
            n.y = firstNb.y + Math.sin(a) * 44;
          } else {
            n.x = (rand() - 0.5) * 300;
            n.y = (rand() - 0.5) * 300;
          }
        }
      });

      state.nodes = nodes;
      state.edges = edges;
      state.nodeMap = nodeMap;
      state.adj = adj;
      state.alpha = 0.85;
      mountEl.setAttribute("data-node-count", String(nodes.length));
      mountEl.setAttribute("data-edge-count", String(edges.length));

      /* Synchronous warm-up so graph opens cleanly structured */
      var warmup = reduceMotion ? 160 : 120;
      for (var step = 0; step < warmup; step++) {
        physicsTick(0.65);
      }
      state.alpha = reduceMotion ? 0 : 0.22;
      state.ready = true;
      mountEl.setAttribute("data-graph-ready", "1");
      updateStats();
      fitView();
      startLoop();
    }

    function physicsTick(alphaOverride) {
      var a = typeof alphaOverride === "number" ? alphaOverride : state.alpha;
      var nodes = state.nodes;
      var edges = state.edges;
      var len = nodes.length;

      /* Repulsion + collision */
      for (var i = 0; i < len; i++) {
        var n1 = nodes[i];
        if (!isNodeVisible(n1)) continue;
        for (var j = i + 1; j < len; j++) {
          var n2 = nodes[j];
          if (!isNodeVisible(n2)) continue;
          var dx = n2.x - n1.x;
          var dy = n2.y - n1.y;
          var distSq = dx * dx + dy * dy + 0.01;
          if (distSq > 190000) continue;
          var dist = Math.sqrt(distSq);
          var repel = (n1.type === "tag" && n2.type === "tag" ? 2100 : 1450) * a / (distSq + 45);
          var minSep = n1.r + n2.r + 10;
          if (dist < minSep) {
            repel += ((minSep - dist) / dist) * 0.45;
          }
          var fx = (dx / dist) * repel;
          var fy = (dy / dist) * repel;
          n1.vx -= fx;
          n1.vy -= fy;
          n2.vx += fx;
          n2.vy += fy;
        }
      }

      /* Edge springs */
      for (var k = 0; k < edges.length; k++) {
        var e = edges[k];
        if (!isEdgeVisible(e)) continue;
        var s = e.source;
        var t = e.target;
        var edx = t.x - s.x;
        var edy = t.y - s.y;
        var edist = Math.sqrt(edx * edx + edy * edy) || 0.01;
        var targetLen;
        var strength;
        if (e.type === "tag") {
          var isLeaf = t.count < 2;
          targetLen = isLeaf ? 42 : (64 + Math.min(30, t.count * 2.5));
          strength = (isLeaf ? 0.08 : 0.052) * a;
        } else {
          targetLen = 96;
          strength = 0.022 * Math.min(e.weight, 3) * a;
        }
        var pull = (edist - targetLen) * strength;
        var pfx = (edx / edist) * pull;
        var pfy = (edy / edist) * pull;
        s.vx += pfx;
        s.vy += pfy;
        t.vx -= pfx;
        t.vy -= pfy;
      }

      /* Centering + integration */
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
        var pullCenter = (n.type === "tag" && n.count >= 2 ? 0.018 : 0.012) * a;
        n.vx -= n.x * pullCenter;
        n.vy -= n.y * pullCenter;
        n.vx *= 0.84;
        n.vy *= 0.84;
        /* Clamp max step to keep dragging stable */
        var spd = Math.sqrt(n.vx * n.vx + n.vy * n.vy);
        if (spd > 28) {
          n.vx = (n.vx / spd) * 28;
          n.vy = (n.vy / spd) * 28;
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

    function render() {
      if (!ctx || !state.ready) return;
      var w = state.width;
      var h = state.height;
      ctx.save();
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var focus = activeFocusNode();
      var matches = state.matchedIds;
      var hasFilter = !!(focus || matches);

      /* Draw edges */
      for (var i = 0; i < state.edges.length; i++) {
        var e = state.edges[i];
        if (!isEdgeVisible(e)) continue;
        var p1 = worldToScreen(e.source.x, e.source.y);
        var p2 = worldToScreen(e.target.x, e.target.y);
        if ((p1.x < -40 && p2.x < -40) || (p1.x > w + 40 && p2.x > w + 40) ||
            (p1.y < -40 && p2.y < -40) || (p1.y > h + 40 && p2.y > h + 40)) {
          continue;
        }
        var highlighted = false;
        if (focus) {
          highlighted = (e.source.id === focus.id || e.target.id === focus.id);
        } else if (matches) {
          highlighted = matches.has(e.source.id) && matches.has(e.target.id);
        }

        ctx.beginPath();
        if (e.type === "related") {
          ctx.setLineDash([3, 3]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);

        if (highlighted) {
          ctx.strokeStyle = e.type === "related" ? palette.edgeRelActive : palette.edgeActive;
          ctx.lineWidth = e.type === "related" ? 1.15 : 1.35;
          ctx.globalAlpha = 1;
        } else {
          ctx.strokeStyle = e.type === "related" ? palette.edgeRel : palette.edgeTag;
          ctx.lineWidth = 1;
          ctx.globalAlpha = hasFilter ? 0.14 : 1;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      /* Draw nodes */
      var labelCandidates = [];
      for (var j = 0; j < state.nodes.length; j++) {
        var n = state.nodes[j];
        if (!isNodeVisible(n)) continue;
        var p = worldToScreen(n.x, n.y);
        if (p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) continue;

        var isFocus = focus && focus.id === n.id;
        var isNb = focus && isNeighbor(focus, n.id);
        var isMatch = matches && matches.has(n.id);
        var dimmed = hasFilter && !isFocus && !isNb && !isMatch;
        var r = Math.max(2.6, n.r * Math.min(1.5, Math.max(0.75, Math.pow(state.scale, 0.45))));

        ctx.globalAlpha = dimmed ? 0.16 : 1;

        if (isFocus) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 5.5, 0, Math.PI * 2);
          ctx.strokeStyle = palette.acid;
          ctx.lineWidth = 1.4;
          ctx.globalAlpha = 0.55;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        if (n.type === "tag") {
          ctx.fillStyle = palette.bg;
          ctx.fill();
          ctx.strokeStyle = (isFocus || isNb || isMatch || n.count >= 2)
            ? palette.tagStroke
            : palette.tagLeafStroke;
          ctx.lineWidth = (isFocus || isNb) ? 1.8 : (n.count >= 2 ? 1.4 : 1.0);
          ctx.stroke();
          if (isFocus) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(1.8, r * 0.42), 0, Math.PI * 2);
            ctx.fillStyle = palette.acid;
            ctx.fill();
          }
        } else {
          ctx.fillStyle = (isFocus || isMatch) ? palette.acid : (isNb ? palette.ink : palette.inkDim);
          ctx.fill();
          if (isNb && !isFocus) {
            ctx.strokeStyle = palette.acid;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        }

        /* Collect label candidates with priority */
        var prio = -1;
        if (isFocus) prio = 100;
        else if (isMatch) prio = 85;
        else if (isNb) prio = 75;
        else if (!hasFilter && n.type === "tag" && n.count >= 3) prio = 50 + n.count;
        else if (!hasFilter && n.type === "tag" && n.count >= 2 && state.scale >= 0.72) prio = 35 + n.count;
        else if (!hasFilter && n.type === "article" && state.scale >= 1.25) prio = 20 + n.deg;
        else if (!hasFilter && n.type === "tag" && state.scale >= 1.55) prio = 15;

        if (prio >= 0) {
          labelCandidates.push({ node: n, x: p.x, y: p.y, r: r, prio: prio, isFocus: !!isFocus, isNb: !!(isNb || isMatch) });
        }
      }

      /* Draw non-overlapping mono labels */
      labelCandidates.sort(function (a, b) { return b.prio - a.prio; });
      var narrow = w < 480;
      ctx.font = narrow
        ? '500 10px "JetBrains Mono", ui-monospace, monospace'
        : '500 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      var placed = [];
      for (var c = 0; c < labelCandidates.length; c++) {
        var item = labelCandidates[c];
        var rawTxt = item.node.label;
        var maxChars = item.isFocus
          ? (narrow ? 28 : 44)
          : (item.node.type === "tag" ? (narrow ? 18 : 22) : (narrow ? 20 : 30));
        var txt = rawTxt.length > maxChars ? rawTxt.slice(0, maxChars - 1) + "…" : rawTxt;
        var tw = ctx.measureText(txt).width;
        var lx = item.x + item.r + 6;
        var ly = item.y;
        if (lx + tw + 10 > w) {
          lx = item.x - item.r - tw - 6;
        }
        lx = Math.max(8, Math.min(w - tw - 8, lx));
        ly = Math.max(14, Math.min(h - 14, ly));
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

        if (item.isFocus) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = palette.labelBg;
          ctx.strokeStyle = palette.labelBorder;
          ctx.lineWidth = 1;
          ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
          ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
          ctx.fillStyle = palette.acid;
        } else if (item.isNb) {
          ctx.globalAlpha = 0.96;
          ctx.fillStyle = palette.labelBg;
          ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
          ctx.fillStyle = item.node.type === "tag" ? palette.acid : palette.ink;
        } else {
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = palette.labelBg;
          ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
          ctx.fillStyle = item.node.type === "tag" ? palette.inkDim : palette.inkFaint;
        }
        ctx.fillText(txt, lx, ly);
      }

      ctx.restore();
    }

    function stepLoop() {
      state.rafId = null;
      if (state.paused) return;
      if (!reduceMotion && (state.alpha > 0.003 || state.dragNode)) {
        physicsTick();
        if (!state.dragNode) state.alpha *= 0.986;
        render();
        state.rafId = window.requestAnimationFrame(stepLoop);
      } else {
        render();
      }
    }

    function startLoop() {
      if (state.paused || state.rafId) return;
      if (typeof window.requestAnimationFrame === "function") {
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
      state.alpha = Math.max(state.alpha, val || 0.35);
      startLoop();
    }

    function hitTest(sx, sy) {
      var best = null;
      var bestDist = Infinity;
      for (var i = 0; i < state.nodes.length; i++) {
        var n = state.nodes[i];
        if (!isNodeVisible(n)) continue;
        var p = worldToScreen(n.x, n.y);
        var dx = p.x - sx;
        var dy = p.y - sy;
        var d = Math.sqrt(dx * dx + dy * dy);
        var hitR = Math.max(12, n.r * Math.min(1.5, Math.max(0.8, state.scale)) + 7);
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
        state.selected = null;
        updateHud(state.hovered);
        render();
        return;
      }
      if (node.type === "article") {
        window.location.href = node.url;
        return;
      }
      /* Tag hub: first click locks/highlights neighborhood + shows direct link; second click navigates */
      if (state.selected && state.selected.id === node.id) {
        window.location.href = node.url;
        return;
      }
      state.selected = node;
      updateHud(node);
      render();
    }

    /* Pointer / Mouse events */
    if (canvas) {
      canvas.addEventListener("mousedown", function (e) {
        if (e.button !== 0) return;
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
          updateHud(hit);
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
            updateHud(hit || state.selected);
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

      canvas.addEventListener("mouseleave", function () {
        if (!state.pointerDown && state.hovered) {
          state.hovered = null;
          canvas.classList.remove("is-pointer");
          updateHud(state.selected);
          render();
        }
      });

      canvas.addEventListener("wheel", function (e) {
        e.preventDefault();
        var pt = canvasCoords(e.clientX, e.clientY);
        var delta = -e.deltaY;
        var factor = delta > 0 ? 1.12 : 0.89;
        zoomBy(factor, pt.x, pt.y);
      }, { passive: false });

      /* Touch: single-finger drag node or pan, two-finger pinch zoom */
      canvas.addEventListener("touchstart", function (e) {
        if (!state.ready) return;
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
            updateHud(hit);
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
          var wasTap = state.pointerDown && state.movedDist < 8;
          var dragged = state.dragNode;
          if (dragged) {
            dragged.fx = null;
            dragged.fy = null;
          }
          state.dragNode = null;
          state.isPanning = false;
          state.pointerDown = false;
          state.pinchDist = 0;
          if (wasTap) {
            handleNodeClick(dragged || hitTest(state.downX, state.downY));
          }
        }
      });
    }

    /* Toolbar buttons & search */
    mountEl.querySelectorAll("[data-graph-zoom]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var action = btn.getAttribute("data-graph-zoom");
        if (action === "in") zoomBy(1.25);
        else if (action === "out") zoomBy(0.8);
        else if (action === "fit") fitView();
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
            state.selected = null;
            updateHud(null);
          }
        } else if (key === "related") {
          state.showRelated = !state.showRelated;
          btn.classList.toggle("is-active", state.showRelated);
          btn.setAttribute("aria-pressed", state.showRelated ? "true" : "false");
        }
        updateStats();
        reheat(0.28);
      });
    });

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        var q = searchInput.value.trim().toLowerCase();
        state.query = q;
        if (!q) {
          state.matchedIds = null;
          render();
          return;
        }
        var set = new Set();
        state.nodes.forEach(function (n) {
          var hay = (n.label + " " + (n.tags ? n.tags.join(" ") : "")).toLowerCase();
          if (hay.indexOf(q) !== -1) set.add(n.id);
        });
        state.matchedIds = set;
        render();
      });
      searchInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && state.matchedIds && state.matchedIds.size) {
          var firstId = state.matchedIds.values().next().value;
          var node = state.nodeMap[firstId];
          if (node) {
            state.selected = node;
            state.scale = Math.max(state.scale, 1.15);
            state.tx = state.width * 0.5 - node.x * state.scale;
            state.ty = state.height * 0.5 - node.y * state.scale;
            updateHud(node);
            render();
          }
        }
      });
    }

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
      pause: function () {
        state.paused = true;
        if (state.rafId) {
          if (typeof window.cancelAnimationFrame === "function") {
            window.cancelAnimationFrame(state.rafId);
          }
          state.rafId = null;
        }
      },
      resume: function () {
        state.paused = false;
        resize();
        if (state.ready) {
          fitView();
          reheat(0.18);
        }
      },
      getState: function () {
        return {
          ready: state.ready,
          scale: state.scale,
          tx: state.tx,
          ty: state.ty,
          nodeCount: state.nodes.length,
          edgeCount: state.edges.length,
          hovered: state.hovered ? state.hovered.id : null,
          selected: state.selected ? state.selected.id : null,
        };
      },
      nodes: function () { return state.nodes; },
      worldToScreen: worldToScreen,
      screenToWorld: screenToWorld,
      selectNodeById: function (id) {
        var n = state.nodeMap[id] || null;
        state.selected = n;
        updateHud(n);
        render();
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
