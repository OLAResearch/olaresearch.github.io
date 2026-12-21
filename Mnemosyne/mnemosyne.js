/*
  Mnemosyne project page animations.

    #mnField    Hero: a memory table of letters from many scripts that runs
                through write -> consolidate -> retrieve -> forget.
    #mnNative   Part 1: memory inside a language model. A token rises through
                the layers; at the memory layer its hidden state is scored
                against a learned table of key-value slots, the top matches are
                read, and their values merge back before it moves on.
    #mnPalace   Part 2: a memory palace floor plan. An agent walks the corridor
                into rooms to place, merge, retrieve, revise and let fade the
                memories kept on each spot, in step with the three cards below
                it (clicking a card jumps there).
    .mn-reveal  Sections fade in as they scroll into view.

  Loaded with data-spa-run, so main.js runs it again after an in-site
  navigation. Every loop stops once its canvas leaves the document, runs only
  while it is on screen, and with prefers-reduced-motion the canvases draw one
  still frame instead.
*/
(function () {
  'use strict';

  var page = document.querySelector('.mn-page');
  if (!page) return;
  page.classList.add('mn-js');

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- Shared helpers --------------------------------------------------- */
  var GLYPHS = ['a', 'ß', 'ø', 'λ', 'Ω', 'ж', 'Я', 'Ա', 'ა', 'א', 'ع', 'ق', 'क', 'अ', 'অ',
    'த', 'ത', 'ก', 'ក', 'ཀ', 'ሀ', 'Ꭰ', 'ᐃ', '語', '言', '文', '心', 'あ', 'ア', '한', '말'];
  function glyph() { return GLYPHS[(Math.random() * GLYPHS.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  var pal = {}, palAt = -1;
  function palette(now) {
    if (now - palAt < 0.5 && palAt >= 0) return pal;
    var cs = getComputedStyle(document.documentElement);
    function v(n) { return cs.getPropertyValue(n).trim(); }
    pal = {
      ink: v('--text-primary'), muted: v('--text-secondary'), earth: v('--accent-earth'),
      sage: v('--accent-sage'), line: v('--border-color'), surface: v('--surface-color'), bg: v('--bg-color'),
      serif: v('--font-serif') || 'Georgia, serif'
    };
    palAt = now;
    return pal;
  }

  // Size the backing store to the element and the device pixel ratio.
  function fit(canvas, ctx) {
    var r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    return { w: r.width, h: r.height };
  }

  // Run frame(dt, now) while el is in the document, on screen and the tab visible.
  function animate(el, frame) {
    var visible = false, raf = 0, last = 0;
    var io = new IntersectionObserver(function (es) {
      visible = es[es.length - 1].isIntersecting;
      if (visible) start();
    });
    io.observe(el);
    function start() {
      if (raf || !el.isConnected) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function tick(now) {
      raf = 0;
      if (!el.isConnected) { io.disconnect(); return; }
      if (!visible || document.hidden) return;
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frame(dt, now / 1000);
      raf = requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) start(); });
  }

  // Still frame for reduced motion: redraw on resize and on a theme switch.
  function still(el, draw) {
    function go() { if (el.isConnected) { palAt = -1; draw(); } }
    go();
    if (window.ResizeObserver) new ResizeObserver(go).observe(el);
    new MutationObserver(go).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---- Hero: the memory field ------------------------------------------ */
  (function field() {
    var canvas = document.getElementById('mnField');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var steps = Array.prototype.slice.call(document.querySelectorAll('.mn-cycle [data-phase]'));

    var COLS = 7, ROWS = 5;
    var PHASES = [3.8, 3.0, 4.0, 2.8];           // write, consolidate, retrieve, forget
    var QUERY = { x: 0.1, y: 0.5 };
    var slots = [], links = [], hits = [];
    var phase = 0, pt = 0, spawnClock = 0, pointer = null;

    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        slots.push({
          c: c, r: r,
          tx: 0.3 + (c / (COLS - 1)) * 0.62,
          ty: 0.14 + (r / (ROWS - 1)) * 0.72,
          x: 0, y: 0, a: 0, state: 'empty', g: '', tone: 0, toneT: 0, hl: 0, hit: 0
        });
      }
    }

    function stored() { return slots.filter(function (s) { return s.state === 'stored'; }); }

    function write(s, instant) {
      s.g = glyph();
      s.state = instant ? 'stored' : 'flying';
      s.tone = 0; s.toneT = 0; s.hl = 0;
      if (instant) { s.x = s.tx; s.y = s.ty; s.a = 1; return; }
      var side = Math.random();
      if (side < 0.4) { s.x = -0.05; s.y = Math.random(); }
      else if (side < 0.7) { s.x = Math.random(); s.y = -0.08; }
      else { s.x = Math.random(); s.y = 1.08; }
      s.a = 0;
    }

    function enter(p) {
      phase = p; pt = 0;
      steps.forEach(function (el) { el.classList.toggle('is-active', +el.getAttribute('data-phase') === p); });
      if (p === 1) {                               // consolidate: link neighbours
        links = [];
        var byPos = {};
        stored().forEach(function (s) { byPos[s.c + ',' + s.r] = s; });
        stored().forEach(function (s) {
          [[1, 0], [0, 1]].forEach(function (d) {
            var n = byPos[(s.c + d[0]) + ',' + (s.r + d[1])];
            if (n && Math.random() < 0.42) links.push({ a: s, b: n, t: Math.random() * 0.6 });
          });
        });
      } else if (p === 2) {                        // retrieve: choose the matches
        hits = shuffle(stored()).slice(0, 4);
        hits.forEach(function (s) { s.hit = 0; });
      } else if (p === 3) {                        // forget: old, unused entries fade
        var pool = stored().filter(function (s) { return hits.indexOf(s) < 0; });
        shuffle(pool).slice(0, Math.ceil(pool.length * 0.4)).forEach(function (s) { s.state = 'fading'; });
      } else {
        hits = [];
      }
    }

    function update(dt) {
      pt += dt;
      if (pt > PHASES[phase]) enter((phase + 1) % 4);
      var prog = pt / PHASES[phase];

      if (phase === 0) {
        spawnClock -= dt;
        var empty = slots.filter(function (s) { return s.state === 'empty'; });
        if (spawnClock <= 0 && prog < 0.75 && empty.length > slots.length * 0.25) {
          write(pick(empty), false);
          spawnClock = 0.09 + Math.random() * 0.08;
        }
      }

      slots.forEach(function (s) {
        if (s.state === 'flying') {
          var k = Math.min(1, dt * 3.4);
          s.x += (s.tx - s.x) * k; s.y += (s.ty - s.y) * k;
          s.a = Math.min(1, s.a + dt * 2.5);
          if (Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) < 0.004) { s.x = s.tx; s.y = s.ty; s.state = 'stored'; }
        } else if (s.state === 'fading') {
          s.a -= dt * 0.75; s.y -= dt * 0.03; s.x += dt * 0.012;
          if (s.a <= 0) { s.a = 0; s.state = 'empty'; s.x = s.tx; s.y = s.ty; s.tone = 0; s.toneT = 0; }
        }
        s.toneT += ((s.tone ? 1 : 0) - s.toneT) * Math.min(1, dt * 3);
        var near = 0;
        if (pointer && s.state === 'stored') {
          var dd = Math.hypot(pointer.x - s.tx, pointer.y - s.ty);
          near = clamp(1 - dd / 0.14, 0, 1);
        }
        var target = Math.max(near * 0.8, s.hit);
        s.hl += (target - s.hl) * Math.min(1, dt * 6);
      });

      if (phase === 1) {
        links.forEach(function (l) { if (prog > l.t) { l.a.tone = 2; l.b.tone = 2; } });
      }
      if (phase === 2) {
        var head = 0.26 + ease(prog / 0.7) * 0.7;
        hits.forEach(function (s) { if (s.state === 'stored' && head >= s.tx) s.hit = Math.min(1, s.hit + dt * 4); });
      } else if (phase === 3) {
        hits.forEach(function (s) { s.hit = Math.max(0, s.hit - dt * 1.2); });
      }
      if (phase !== 1 && phase !== 2) links = links.filter(function (l) { return l.a.state === 'stored' && l.b.state === 'stored'; });
    }

    function draw(now) {
      var size = fit(canvas, ctx), W = size.w, H = size.h, P = palette(now);
      var prog = pt / PHASES[phase];
      var cell = Math.min(W * 0.62 / COLS, H * 0.72 / ROWS);
      ctx.clearRect(0, 0, W, H);

      // empty slots
      slots.forEach(function (s) {
        var x = s.tx * W, y = s.ty * H, q = cell * 0.62;
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = P.line; ctx.lineWidth = 1;
        roundRect(ctx, x - q / 2, y - q / 2, q, q, q * 0.22);
        ctx.stroke();
      });

      // consolidation links
      var linkA = phase === 1 ? 1 : phase === 2 ? 0.75 : phase === 3 ? Math.max(0, 0.75 - prog * 1.5) : 0;
      if (linkA > 0) {
        ctx.strokeStyle = P.sage; ctx.lineWidth = 1.4;
        links.forEach(function (l) {
          var grow = phase === 1 ? clamp((prog - l.t) / 0.25, 0, 1) : 1;
          if (grow <= 0) return;
          var ax = l.a.tx * W, ay = l.a.ty * H, bx = l.b.tx * W, by = l.b.ty * H;
          ctx.globalAlpha = linkA * 0.7;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + (bx - ax) * grow, ay + (by - ay) * grow); ctx.stroke();
        });
      }

      // retrieval: read head, beams and query
      var qx = QUERY.x * W, qy = QUERY.y * H;
      var retrA = phase === 2 ? Math.min(1, prog * 5) : phase === 3 ? Math.max(0, 1 - prog * 2) : 0;
      if (retrA > 0) {
        if (phase === 2 && prog < 0.75) {
          var hx = (0.26 + ease(prog / 0.7) * 0.7) * W;
          var grad = ctx.createLinearGradient(hx - 40, 0, hx, 0);
          grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, P.earth);
          ctx.globalAlpha = 0.18 * retrA; ctx.fillStyle = grad;
          ctx.fillRect(hx - 40, H * 0.06, 40, H * 0.88);
          ctx.globalAlpha = 0.8 * retrA; ctx.strokeStyle = P.earth; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(hx, H * 0.06); ctx.lineTo(hx, H * 0.94); ctx.stroke();
        }
        hits.forEach(function (s, i) {
          if (s.hit <= 0.02) return;
          var sx = s.tx * W, sy = s.ty * H, mx = (sx + qx) / 2, my = (sy + qy) / 2 - H * 0.12 * (i % 2 ? 1 : -1);
          ctx.globalAlpha = s.hit * retrA * 0.55; ctx.strokeStyle = P.earth; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, qx, qy); ctx.stroke();
          var f = (now * 0.7 + i * 0.27) % 1, u = 1 - f;     // a pulse flowing to the query
          var px = u * u * sx + 2 * u * f * mx + f * f * qx, py = u * u * sy + 2 * u * f * my + f * f * qy;
          ctx.globalAlpha = s.hit * retrA; ctx.fillStyle = P.earth;
          ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fill();
        });
        var glow = hits.reduce(function (a, s) { return a + s.hit; }, 0) / 4;
        ctx.globalAlpha = retrA * (0.12 + glow * 0.2); ctx.fillStyle = P.earth;
        ctx.beginPath(); ctx.arc(qx, qy, cell * (0.55 + glow * 0.25 + Math.sin(now * 3) * 0.03), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = retrA; ctx.fillStyle = P.earth;
        ctx.beginPath(); ctx.arc(qx, qy, cell * 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = P.surface; ctx.font = 'italic ' + Math.round(cell * 0.36) + 'px ' + P.serif;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('q', qx, qy + 1);
      }

      // stored letters
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = Math.round(cell * 0.4) + 'px ' + P.serif;
      slots.forEach(function (s) {
        if (s.state === 'empty' || s.a <= 0) return;
        var x = s.x * W, y = s.y * H, q = cell * 0.62;
        ctx.globalAlpha = s.a; ctx.fillStyle = P.bg;
        roundRect(ctx, x - q / 2, y - q / 2, q, q, q * 0.22); ctx.fill();
        ctx.strokeStyle = s.toneT > 0.5 ? P.sage : P.line; ctx.lineWidth = 1; ctx.stroke();
        if (s.hl > 0.02) {
          ctx.globalAlpha = s.hl * s.a;
          ctx.fillStyle = P.earth;
          roundRect(ctx, x - q / 2, y - q / 2, q, q, q * 0.22); ctx.globalAlpha = s.hl * s.a * 0.16; ctx.fill();
          ctx.globalAlpha = s.hl * s.a; ctx.strokeStyle = P.earth; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.globalAlpha = s.a;
        ctx.fillStyle = s.hl > 0.5 ? P.earth : s.toneT > 0.5 ? P.sage : P.ink;
        ctx.fillText(s.g, x, y + 1);
      });
      ctx.globalAlpha = 1;
    }

    // Start part-filled so the first frame is not an empty grid.
    shuffle(slots.slice()).slice(0, 12).forEach(function (s) { write(s, true); });

    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      pointer = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    });
    canvas.addEventListener('pointerleave', function () { pointer = null; });

    if (reduced) {
      shuffle(slots.filter(function (s) { return s.state === 'empty'; })).slice(0, 12).forEach(function (s) { write(s, true); });
      enter(1); pt = PHASES[1]; links.forEach(function (l) { l.a.tone = 2; l.b.tone = 2; l.a.toneT = 1; l.b.toneT = 1; });
      phase = 2; hits = shuffle(stored()).slice(0, 4); hits.forEach(function (s) { s.hit = 1; s.hl = 1; });
      pt = PHASES[2] * 0.9;
      steps.forEach(function (el) { el.classList.add('is-active'); });
      still(canvas, function () { draw(0); });
      return;
    }
    enter(0);
    animate(canvas, function (dt, now) { update(dt); draw(now); });
  })();

  /* ---- Part 1: memory inside the model ---------------------------------- */
  (function native() {
    var canvas = document.getElementById('mnNative');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');

    var LAYERS = 6, MEM = 3, COLS = 8, ROWS = 4, K = 3;
    // Timeline of one token, in seconds.
    var T_RISE1 = 1.3, T_QUERY = 0.7, T_READ = 0.9, T_MERGE = 0.4, T_RISE2 = 1.2, T_REST = 0.6;
    var CYCLE = T_RISE1 + T_QUERY + T_READ + T_MERGE + T_RISE2 + T_REST;
    var t = 0, hits = [], slots = [];
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) slots.push({ c: c, r: r, ph: Math.random() * 6.28, hl: 0 });
    function newToken() { hits = shuffle(slots.slice()).slice(0, K); }
    newToken();

    function geo(W, H) {
      var narrow = W < 560;
      var g = {
        sx: W * (narrow ? 0.24 : 0.26), lw: W * (narrow ? 0.3 : 0.24),
        top: H * 0.12, bot: H * 0.88,
        mx0: W * (narrow ? 0.48 : 0.52), mx1: W * 0.95, my0: H * 0.24, my1: H * 0.84
      };
      g.narrow = narrow;
      g.rx = g.sx + g.lw * 0.24;                 // residual stream, right of the labels
      g.step = (g.bot - g.top) / LAYERS;
      g.lh = g.step * 0.6;
      g.layerY = function (i) { return g.bot - (i + 0.5) * g.step; };
      g.cw = (g.mx1 - g.mx0) / COLS; g.ch = (g.my1 - g.my0) / ROWS;
      g.key = Math.min(g.cw * 0.3, g.ch * 0.34);
      g.slot = function (s) { return { x: g.mx0 + (s.c + 0.5) * g.cw, y: g.my0 + (s.r + 0.5) * g.ch }; };
      g.fs = Math.max(10, Math.min(13, W * 0.014));
      return g;
    }

    function draw(now) {
      var size = fit(canvas, ctx), W = size.w, H = size.h, P = palette(now), g = geo(W, H);
      ctx.clearRect(0, 0, W, H);
      var sans = getComputedStyle(document.body).fontFamily || 'sans-serif';
      var memY = g.layerY(MEM), port = { x: g.sx + g.lw / 2, y: memY };
      var rx = g.rx;

      var a1 = T_RISE1, a2 = a1 + T_QUERY, a3 = a2 + T_READ, a4 = a3 + T_MERGE, a5 = a4 + T_RISE2;
      var qA = t < a1 ? 0 : t < a2 ? Math.sin(Math.PI * (t - a1) / T_QUERY) : 0;     // scoring fan
      var hitA = t < a1 + T_QUERY * 0.5 ? 0 : t < a4 ? 1 : Math.max(0, 1 - (t - a4) / 0.8);
      var merge = t >= a3 && t < a4 + 0.5 ? Math.sin(Math.PI * clamp((t - a3) / (T_MERGE + 0.5), 0, 1)) : 0;

      // residual stream
      ctx.globalAlpha = 1; ctx.strokeStyle = P.line; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(rx, H * 0.065); ctx.lineTo(rx, H * 0.935); ctx.stroke();

      // layers
      for (var i = 0; i < LAYERS; i++) {
        var y = g.layerY(i), isMem = i === MEM;
        roundRect(ctx, g.sx - g.lw / 2, y - g.lh / 2, g.lw, g.lh, 6);
        ctx.globalAlpha = 1; ctx.fillStyle = P.surface; ctx.fill();
        if (isMem && merge > 0) { ctx.globalAlpha = merge * 0.25; ctx.fillStyle = P.earth; ctx.fill(); }
        ctx.globalAlpha = isMem ? 1 : 0.5;
        ctx.strokeStyle = isMem ? P.earth : P.muted; ctx.lineWidth = isMem ? 1.6 : 1; ctx.stroke();
        ctx.globalAlpha = isMem ? 1 : 0.7;
        ctx.fillStyle = isMem ? P.earth : P.muted;
        ctx.font = (isMem ? '600 ' : '') + (g.narrow ? g.fs * 0.9 : g.fs) + 'px ' + sans; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(isMem ? (g.narrow ? 'Memory' : 'Memory layer') : (g.narrow ? 'L' : 'Layer ') + (i + 1), g.sx - g.lw / 2 + 10, y + 0.5);
      }

      // memory bank
      ctx.globalAlpha = 1;
      roundRect(ctx, g.mx0 - g.cw * 0.25, g.my0 - g.ch * 0.3, (g.mx1 - g.mx0) + g.cw * 0.5, (g.my1 - g.my0) + g.ch * 0.6, 10);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = P.earth; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.6; ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 1; ctx.fillStyle = P.ink; ctx.font = '600 ' + g.fs + 'px ' + sans; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Learned memory', g.mx0 - g.cw * 0.25, g.my0 - g.ch * 0.3 - g.fs * 1.9);
      ctx.fillStyle = P.muted; ctx.font = g.fs * 0.92 + 'px ' + sans;
      ctx.fillText(g.narrow ? 'key \u2192 value slots' : 'key \u2192 value slots, trained with the model', g.mx0 - g.cw * 0.25, g.my0 - g.ch * 0.3 - g.fs * 0.6);

      // scoring fan: the query is compared with every key
      if (qA > 0.01) {
        ctx.strokeStyle = P.earth; ctx.lineWidth = 0.8;
        slots.forEach(function (s) {
          var p = g.slot(s);
          ctx.globalAlpha = qA * 0.16;
          ctx.beginPath(); ctx.moveTo(port.x, port.y); ctx.lineTo(p.x - g.key, p.y); ctx.stroke();
        });
      }

      // slots
      slots.forEach(function (s) {
        var p = g.slot(s), k = g.key, isHit = hits.indexOf(s) >= 0;
        s.hl = isHit ? hitA : 0;
        var shim = 0.5 + 0.5 * Math.sin(now * 1.3 + s.ph);
        // key
        roundRect(ctx, p.x - k * 1.35, p.y - k / 2, k, k, 3);
        ctx.globalAlpha = 0.12 + shim * 0.12 + s.hl * 0.7; ctx.fillStyle = s.hl > 0.1 ? P.earth : P.muted; ctx.fill();
        ctx.globalAlpha = 0.5 + s.hl * 0.5; ctx.strokeStyle = s.hl > 0.1 ? P.earth : P.muted; ctx.lineWidth = 1; ctx.stroke();
        // value
        var vw = k * 1.5, vh = k * 0.62;
        roundRect(ctx, p.x - k * 0.15, p.y - vh / 2, vw, vh, 2);
        ctx.globalAlpha = 0.25 + s.hl * 0.65; ctx.fillStyle = s.hl > 0.1 ? P.earth : P.sage; ctx.fill();
        if (s.hl > 0.1) {
          ctx.globalAlpha = s.hl * 0.6; ctx.strokeStyle = P.earth; ctx.lineWidth = 1.4;
          roundRect(ctx, p.x - k * 1.7, p.y - k * 0.85, k * 3.4, k * 1.7, 5); ctx.stroke();
        }
      });

      // read: values travel back to the memory layer
      if (t >= a2 && t < a3 + 0.1) {
        var f = ease(clamp((t - a2) / T_READ, 0, 1));
        hits.forEach(function (s, i) {
          var p = g.slot(s), sx = p.x + g.key * 0.6, sy = p.y;
          var mx = (sx + port.x) / 2, my = Math.min(sy, port.y) - g.step * (0.6 + i * 0.25);
          ctx.globalAlpha = 0.35; ctx.strokeStyle = P.earth; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, port.x, port.y); ctx.stroke();
          var u = 1 - f, px = u * u * sx + 2 * u * f * mx + f * f * port.x, py = u * u * sy + 2 * u * f * my + f * f * port.y;
          ctx.globalAlpha = 1; ctx.fillStyle = P.earth;
          roundRect(ctx, px - g.key * 0.75, py - g.key * 0.31, g.key * 1.5, g.key * 0.62, 2); ctx.fill();
        });
      }

      // the token on the residual stream
      var ty, enriched = t >= a3 + T_MERGE * 0.5, tokA = 1;
      if (t < a1) ty = H * 0.92 + (memY - H * 0.92) * ease(t / T_RISE1);
      else if (t < a4) ty = memY;
      else if (t < a5) ty = memY + (H * 0.08 - memY) * ease((t - a4) / T_RISE2);
      else { ty = H * 0.08; tokA = Math.max(0, 1 - (t - a5) / T_REST); }
      if (t < 0.25) tokA = t / 0.25;
      var tw = g.lw * (g.narrow ? 0.34 : 0.3), th = g.lh * 0.62;
      ctx.globalAlpha = tokA;
      roundRect(ctx, rx - tw / 2, ty - th / 2, tw, th, th / 2);
      ctx.fillStyle = P.surface; ctx.fill();
      ctx.strokeStyle = enriched ? P.earth : P.ink; ctx.lineWidth = 1.6; ctx.stroke();
      for (var b = 0; b < 4; b++) {
        var bx = rx - tw * 0.3 + b * tw * 0.2;
        ctx.fillStyle = enriched && b % 2 === 0 ? P.earth : P.ink;
        ctx.globalAlpha = tokA * (enriched && b % 2 === 0 ? 1 : 0.55);
        ctx.fillRect(bx - 1, ty - th * 0.22, 2.2, th * 0.44);
      }

      // stream labels
      ctx.globalAlpha = 0.9; ctx.fillStyle = P.muted; ctx.font = g.fs * 0.92 + 'px ' + sans; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText('output', rx, H * 0.035);
      ctx.fillText('input', rx, H * 0.965);
      ctx.globalAlpha = 1;
    }

    if (reduced) {
      t = T_RISE1 + T_QUERY + T_READ * 0.55;
      still(canvas, function () { draw(0); });
      return;
    }
    animate(canvas, function (dt, now) {
      t += dt;
      if (t >= CYCLE) { t = 0; newToken(); }
      draw(now);
    });
  })();

  /* ---- Part 2: the memory palace ---------------------------------------- */
  (function palace() {
    var canvas = document.getElementById('mnPalace');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var cards = Array.prototype.slice.call(document.querySelectorAll('.mn-stage-card'));
    var caption = document.getElementById('mnPalaceCaption');
    var CAPTIONS = [
      'Write and consolidate: the agent walks into a room and sets a new memory down at an empty spot, then two related memories in one room merge into one.',
      'Retrieve: the agent follows the corridor to the room that holds what it needs and carries a copy back into its context.',
      'Update and forget: the agent revises an outdated memory where it stands, while one that is no longer useful fades from its spot.'
    ];
    var STAGES = [6.2, 5.4, 5.6];

    // Floor plan in unit coordinates: a corridor with four rooms on each side.
    var X0 = 0.2, X1 = 0.97, Y0 = 0.06, Y1 = 0.94, CY0 = 0.42, CY1 = 0.58;
    var RW = (X1 - X0) / 4, HOME = { x: X0 - 0.005, y: 0.5 };
    var rooms = [], loci = [];
    for (var side = 0; side < 2; side++) {
      for (var i = 0; i < 4; i++) {
        var rm = { x0: X0 + i * RW, x1: X0 + (i + 1) * RW, top: side === 0, loci: [] };
        rm.door = (rm.x0 + rm.x1) / 2;
        rm.ly = side === 0 ? (Y0 + CY0) / 2 : (CY1 + Y1) / 2;
        for (var k = 0; k < 3; k++) {
          var L = { room: rm, x: rm.x0 + RW * (0.22 + k * 0.28), y: rm.ly + (k === 1 ? (side === 0 ? -0.08 : 0.08) : 0), obj: null };
          rm.loci.push(L); loci.push(L);
        }
        rooms.push(rm);
      }
    }
    function newObj(tone) { return { shape: (Math.random() * 4) | 0, tone: tone || 0, a: 1, hl: 0, ring: false, dx: 0, dy: 0, flip: 0 }; }
    shuffle(loci.slice()).slice(0, 11).forEach(function (L) { L.obj = newObj(0); });

    var context = [];                                   // copies the agent has brought back
    var stage = 0, st = 0, plan = null, pulses = [];

    function filled() { return loci.filter(function (L) { return L.obj && !L.obj.fading; }); }
    function empty() { return loci.filter(function (L) { return !L.obj && !L.reserved; }); }
    function route(L, back) {
      var d = L.room.door, pts = [HOME, { x: d, y: 0.5 }, { x: d, y: L.room.top ? CY0 - 0.02 : CY1 + 0.02 }, { x: L.x, y: L.y }];
      return back ? pts.slice().reverse() : pts;
    }
    function along(pts, f) {
      var L = [], tot = 0;
      for (var i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i].x - pts[i - 1].x, (pts[i].y - pts[i - 1].y) * 0.5); L.push(l); tot += l; }
      var d = ease(f) * tot;
      for (var j = 0; j < L.length; j++) {
        if (d <= L[j] || j === L.length - 1) {
          var q = L[j] ? Math.min(1, d / L[j]) : 1;
          return { x: pts[j].x + (pts[j + 1].x - pts[j].x) * q, y: pts[j].y + (pts[j + 1].y - pts[j].y) * q };
        }
        d -= L[j];
      }
      return pts[pts.length - 1];
    }

    // The route from its start up to fraction f of its length (same metric as along).
    function upTo(pts, f) {
      var tip = along(pts, f), out = [pts[0]];
      var L = [], tot = 0;
      for (var i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i].x - pts[i - 1].x, (pts[i].y - pts[i - 1].y) * 0.5); L.push(l); tot += l; }
      var d = ease(f) * tot;
      for (var j = 0; j < L.length && d > L[j]; j++) { out.push(pts[j + 1]); d -= L[j]; }
      out.push(tip);
      return out;
    }

    function setStage(n) {
      // Finish anything a jump cut short.
      loci.forEach(function (L) {
        if (L.obj && L.obj.merging) L.obj = null;
        if (L.obj && L.obj.fading) L.obj = null;
        if (L.reserved) { L.reserved = false; L.obj = newObj(1); }
        if (L.obj) { L.obj.dx = L.obj.dy = 0; L.obj.flip = 0; }
      });
      stage = n; st = 0; plan = { done: {}, walks: [] };
      cards.forEach(function (c) { c.classList.toggle('is-active', +c.getAttribute('data-stage') === n); });
      if (caption) caption.textContent = CAPTIONS[n];
      if (n === 0) {
        var e = empty();
        var withObj = e.filter(function (L) { return L.room.loci.some(function (m) { return m.obj; }); });
        plan.write = pick(withObj.length ? withObj : e);
        plan.carry = newObj(1);
        plan.walks.push({ pts: route(plan.write), t0: 0.3, dur: 1.7, carry: plan.carry, until: 2.0 });
        plan.walks.push({ pts: route(plan.write, true), t0: 2.2, dur: 1.4 });
        var rms = rooms.filter(function (rm) { return rm.loci.filter(function (L) { return L.obj && L !== plan.write; }).length >= 2; });
        if (rms.length) {
          var pair = shuffle(pick(rms).loci.filter(function (L) { return L.obj && L !== plan.write; }));
          plan.merge = { keep: pair[0], drop: pair[1] };
        }
      } else if (n === 1) {
        plan.target = pick(filled());
        plan.walks.push({ pts: route(plan.target), t0: 0.6, dur: 1.6 });
        plan.walks.push({ pts: route(plan.target, true), t0: 2.6, dur: 1.6, carry: plan.target.obj, copy: true });
      } else {
        var pool = shuffle(filled());
        plan.forget = pool[0]; plan.revise = pool[1];
        if (plan.revise) {
          plan.walks.push({ pts: route(plan.revise), t0: 0.8, dur: 1.5 });
          plan.walks.push({ pts: route(plan.revise, true), t0: 3.4, dur: 1.4 });
        }
      }
    }
    function once(key, at, fn) { if (st >= at && !plan.done[key]) { plan.done[key] = true; fn(); } }

    function agent() {
      var w = null;
      plan.walks.forEach(function (x) { if (st >= x.t0) w = x; });
      if (!w) return { x: HOME.x, y: HOME.y, carry: null };
      var f = clamp((st - w.t0) / w.dur, 0, 1), p = along(w.pts, f);
      return { x: p.x, y: p.y, carry: w.carry && f < 1 ? w.carry : null };
    }

    function update(dt) {
      st += dt;
      if (st > STAGES[stage]) setStage((stage + 1) % 3);

      if (stage === 0) {
        var W0 = plan.write;
        once('reserve', 0.3, function () { W0.reserved = true; });
        once('place', 2.0, function () { W0.reserved = false; W0.obj = plan.carry; W0.obj.hl = 1; pulses.push({ L: W0, t: 0, tone: 1 }); });
        if (plan.merge) {
          var m = plan.merge;
          once('m0', 3.6, function () { if (m.drop.obj) m.drop.obj.merging = true; });
          if (m.drop.obj && m.drop.obj.merging) {
            var f = clamp((st - 3.6) / 1.0, 0, 1);
            m.drop.obj.dx = (m.keep.x - m.drop.x) * ease(f); m.drop.obj.dy = (m.keep.y - m.drop.y) * ease(f);
            m.drop.obj.a = 1 - f * 0.7;
            if (f >= 1) {
              m.drop.obj = null;
              if (m.keep.obj) { m.keep.obj.ring = true; m.keep.obj.tone = 2; m.keep.obj.hl = 1; }
              pulses.push({ L: m.keep, t: 0, tone: 2 });
            }
          }
        }
      } else if (stage === 1 && plan.target && plan.target.obj) {
        once('glow', 2.2, function () { plan.target.obj.hl = 1; pulses.push({ L: plan.target, t: 0, tone: 1 }); });
        once('ctx', 4.2, function () {
          var o = plan.target.obj;
          context.push({ shape: o.shape, ring: o.ring, a: 0 });
          if (context.length > 3) context.shift();
        });
      } else if (stage === 2) {
        if (plan.forget && plan.forget.obj) once('f', 0.5, function () { plan.forget.obj.fading = true; });
        if (plan.revise && plan.revise.obj) once('u', 2.3, function () { plan.revise.obj.flip = 1; });
      }

      loci.forEach(function (L) {
        var o = L.obj;
        if (!o) return;
        if (o.fading) { o.a -= dt * 0.55; if (o.a <= 0) L.obj = null; }
        if (o.flip > 0) {
          var before = o.flip;
          o.flip = Math.max(0, o.flip - dt * 1.4);
          if (before > 0.5 && o.flip <= 0.5) { o.shape = (o.shape + 1 + ((Math.random() * 3) | 0)) % 4; o.tone = 2; o.hl = 1; pulses.push({ L: L, t: 0, tone: 2 }); }
        }
        o.hl = Math.max(0, o.hl - dt * 0.4);
      });
      context.forEach(function (c) { c.a = Math.min(1, c.a + dt * 2); });
      pulses = pulses.filter(function (p) { p.t += dt * 1.1; return p.t < 1; });
    }

    function shapePath(type, x, y, r) {
      ctx.beginPath();
      if (type === 0) ctx.arc(x, y, r, 0, Math.PI * 2);
      else if (type === 1) { ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); }
      else if (type === 2) { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.95, y + r * 0.75); ctx.lineTo(x - r * 0.95, y + r * 0.75); ctx.closePath(); }
      else { ctx.moveTo(x, y - r * 1.1); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.1); ctx.lineTo(x - r, y); ctx.closePath(); }
    }
    function drawObj(o, x, y, r, P, alpha) {
      var sy = o.flip > 0 ? Math.max(0.06, Math.abs(Math.cos(o.flip * Math.PI))) : 1;
      var col = o.hl > 0.35 || o.tone === 1 ? P.earth : o.tone === 2 ? P.sage : P.ink;
      ctx.save(); ctx.translate(x, y); ctx.scale(1, sy);
      if (o.hl > 0.02) {
        ctx.globalAlpha = alpha * o.hl * 0.25; ctx.fillStyle = P.earth;
        ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2); ctx.fill();
      }
      shapePath(o.shape, 0, 0, r);
      ctx.globalAlpha = alpha * 0.85; ctx.fillStyle = col; ctx.fill();
      if (o.ring) {
        ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    function draw(now) {
      var size = fit(canvas, ctx), W = size.w, H = size.h, P = palette(now);
      function X(u) { return u * W; } function Y(v) { return v * H; }
      ctx.clearRect(0, 0, W, H);
      var r = Math.max(4, Math.min(W * 0.012, H * 0.03));
      var sans = getComputedStyle(document.body).fontFamily || 'sans-serif';
      var doorHalf = RW * 0.16;

      // floor
      ctx.globalAlpha = 1; ctx.fillStyle = P.bg;
      ctx.fillRect(X(X0), Y(Y0), X(X1 - X0), Y(Y1 - Y0));
      ctx.fillStyle = P.surface;
      ctx.fillRect(X(X0), Y(CY0), X(X1 - X0), Y(CY1 - CY0));

      // retrieval route lights up
      if (stage === 1 && plan && plan.target) {
        var grow = clamp(st / 0.9, 0, 1), fade = clamp((STAGES[1] - st) / 0.8, 0, 1);
        var pts = route(plan.target);
        ctx.globalAlpha = 0.9 * fade; ctx.strokeStyle = P.earth; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
        var part = upTo(pts, grow);
        ctx.beginPath(); ctx.moveTo(X(part[0].x), Y(part[0].y));
        for (var i = 1; i < part.length; i++) ctx.lineTo(X(part[i].x), Y(part[i].y));
        ctx.stroke(); ctx.setLineDash([]);
      }

      // walls
      ctx.globalAlpha = 0.75; ctx.strokeStyle = P.muted; ctx.lineWidth = 2; ctx.lineCap = 'round';
      function wall(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke(); }
      wall(X0, Y0, X1, Y0); wall(X0, Y1, X1, Y1); wall(X1, Y0, X1, Y1);
      wall(X0, Y0, X0, 0.45); wall(X0, 0.55, X0, Y1);                      // entrance on the left
      [CY0, CY1].forEach(function (cy) {
        var x = X0;
        rooms.filter(function (rm) { return (cy === CY0) === rm.top; }).forEach(function (rm) {
          wall(x, cy, rm.door - doorHalf, cy); x = rm.door + doorHalf;
        });
        wall(x, cy, X1, cy);
      });
      for (var k = 1; k < 4; k++) { wall(X0 + k * RW, Y0, X0 + k * RW, CY0); wall(X0 + k * RW, CY1, X0 + k * RW, Y1); }
      ctx.lineCap = 'butt';

      // colonnade along the corridor
      ctx.fillStyle = P.muted;
      for (var c = 0; c < 4; c++) {
        [X0 + c * RW + RW * 0.12, X0 + c * RW + RW * 0.88].forEach(function (cx) {
          ctx.globalAlpha = 0.35;
          ctx.beginPath(); ctx.arc(X(cx), Y(CY0 + 0.035), Math.max(1.6, r * 0.32), 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(X(cx), Y(CY1 - 0.035), Math.max(1.6, r * 0.32), 0, Math.PI * 2); ctx.fill();
        });
      }

      // loci: plinths, and the memories on them
      loci.forEach(function (L) {
        ctx.globalAlpha = 0.6; ctx.strokeStyle = P.line; ctx.lineWidth = 1.2; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.arc(X(L.x), Y(L.y), r * 1.9, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        if (L.obj) drawObj(L.obj, X(L.x) + X(L.obj.dx), Y(L.y) + Y(L.obj.dy), r, P, L.obj.a);
      });
      pulses.forEach(function (p) {
        ctx.globalAlpha = (1 - p.t) * 0.8; ctx.strokeStyle = p.tone === 2 ? P.sage : P.earth; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(X(p.L.x), Y(p.L.y), r * (2 + p.t * 2.6), 0, Math.PI * 2); ctx.stroke();
      });

      // context tray outside the entrance
      var tx0 = 0.015, tx1 = X0 - 0.045, ty0 = 0.3, ty1 = 0.7;
      roundRect(ctx, X(tx0), Y(ty0), X(tx1 - tx0), Y(ty1 - ty0), 8);
      ctx.globalAlpha = 1; ctx.fillStyle = P.surface; ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = P.earth; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 1; ctx.fillStyle = P.earth; ctx.font = '600 ' + Math.max(9, Math.min(12, W * 0.012)) + 'px ' + sans;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Context', X((tx0 + tx1) / 2), Y(ty0) - 6);
      context.forEach(function (c, i) {
        drawObj({ shape: c.shape, tone: 1, hl: 0, ring: c.ring, flip: 0 }, X((tx0 + tx1) / 2), Y(ty0 + (i + 0.75) * (ty1 - ty0) / 3.5), r * 0.9, P, c.a);
      });

      // the agent
      var ag = agent(), ax = X(ag.x), ay = Y(ag.y);
      ctx.globalAlpha = 0.18; ctx.fillStyle = P.earth;
      ctx.beginPath(); ctx.arc(ax, ay, r * (2.1 + Math.sin(now * 3) * 0.15), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(ax, ay, r * 1.15, 0, Math.PI * 2); ctx.fill();
      if (ag.carry) drawObj({ shape: ag.carry.shape, tone: 1, hl: 0, ring: ag.carry.ring, flip: 0 }, ax + r * 1.9, ay - r * 1.9, r * 0.8, P, 1);
      ctx.globalAlpha = 1;
    }

    cards.forEach(function (c) {
      function go() { setStage(+c.getAttribute('data-stage')); if (reduced) { st = 2.4; draw(0); } }
      c.addEventListener('click', go);
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });

    if (reduced) {
      setStage(1); st = 2.4;
      if (plan.target && plan.target.obj) plan.target.obj.hl = 1;
      still(canvas, function () { draw(0); });
      return;
    }
    setStage(0);
    animate(canvas, function (dt, now) { update(dt); draw(now); });
  })();

  /* ---- Scroll reveal ---------------------------------------------------- */
  var items = Array.prototype.slice.call(page.querySelectorAll('.mn-reveal'));
  if (reduced || !('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  }
})();
