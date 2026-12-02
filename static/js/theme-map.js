/*
  Research themes: a field of letters (homepage, #themeMap).

  Several hundred letters from 28 writing systems float on a canvas. For each
  research theme they swarm into a figure that stands for it:

    globe     Multilingual NLP  - a slowly turning globe of letters
    memory    Memory            - a memory table with a read head sweeping it
    tree      Reasoning         - a branching reasoning tree
    venn      Multimodal Learning - three interlocking rings: text, vision, audio
    dialogue  Mental Health     - two speech bubbles in conversation
    heart     Health            - a beating heart crossed by an ECG trace

  The themes play in turn; hovering, focusing or clicking a theme chip picks
  it. The pointer pushes letters aside. Pause stops both the sequence and the
  motion. With prefers-reduced-motion the figures change without movement and
  nothing plays by itself. The panel text lives in the chips' data attributes.
*/
(function () {
  var root = document.getElementById('themeMap');
  if (!root) return;

  var canvas = root.querySelector('.tm-canvas');
  var stage = root.querySelector('.tm-stage');
  var buttons = Array.prototype.slice.call(root.querySelectorAll('.tm-theme'));
  var panel = root.querySelector('.tm-panel');
  var toggle = root.querySelector('.tm-toggle');
  var bar = root.querySelector('.tm-progress');
  if (!canvas || !canvas.getContext || !stage || !buttons.length || !panel) return;

  var ctx = canvas.getContext('2d');
  var DWELL = 6500;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('tm-js');
  root.style.setProperty('--tm-dwell', DWELL + 'ms');

  /* ---- Letters: 28 scripts ---------------------------------------------- */
  var GLYPHS = [
    'a', 'ß', 'ñ', 'ø', 'ğ',            // Latin
    'λ', 'Ω', 'ψ',                      // Greek
    'ж', 'Я', 'ї',                      // Cyrillic
    'Ա', 'ժ',                           // Armenian
    'ა', 'ლ',                           // Georgian
    'א', 'ש',                           // Hebrew
    'ع', 'ب', 'ق',                      // Arabic
    'क', 'अ', 'ज',                      // Devanagari
    'অ', 'ক',                           // Bengali
    'ਗ',                                // Gurmukhi
    'ગ',                                // Gujarati
    'த', 'ழ',                           // Tamil
    'త',                                // Telugu
    'ಕ',                                // Kannada
    'മ',                                // Malayalam
    'අ',                                // Sinhala
    'ก', 'ษ',                           // Thai
    'ກ',                                // Lao
    'ក',                                // Khmer
    'က',                                // Myanmar
    'ཀ',                                // Tibetan
    'ሀ', 'ጸ',                           // Ethiopic
    'Ꭰ', 'Ꮳ',                           // Cherokee
    'ᐃ', 'ᓄ',                           // Canadian Aboriginal Syllabics
    '語', '言', '文', '心',              // Han
    'あ', 'の',                         // Hiragana
    'ア', 'ネ',                         // Katakana
    '한', '말', '글'                     // Hangul
  ];
  function glyph() { return GLYPHS[(Math.random() * GLYPHS.length) | 0]; }

  /* ---- Shapes: each fills n points in units of the figure radius -------- */
  // A point is [x, y, group, depth]; group 0 = ink, 1 = earth accent, 2 = sage.
  function along(paths, n) {
    // Spread n points evenly by length over a set of polylines.
    var lens = paths.map(function (p) {
      var L = 0;
      for (var i = 1; i < p.pts.length; i++) L += Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]);
      return L;
    });
    var total = lens.reduce(function (a, b) { return a + b; }, 0) || 1;
    var out = [];
    paths.forEach(function (p, k) {
      var m = k === paths.length - 1 ? n - out.length : Math.round(n * lens[k] / total);
      for (var j = 0; j < m; j++) {
        var d = (j + 0.5) / m * lens[k], i = 1, seg;
        for (; i < p.pts.length; i++) {
          seg = Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]);
          if (d <= seg || i === p.pts.length - 1) break;
          d -= seg;
        }
        var a = p.pts[i - 1], b = p.pts[i], u = seg ? Math.min(d / seg, 1) : 0;
        out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, p.g || 0, 1]);
      }
    });
    return out;
  }
  function arc(cx, cy, r, a0, a1, steps) {
    var pts = [];
    for (var i = 0; i <= steps; i++) {
      var a = a0 + (a1 - a0) * i / steps;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return pts;
  }
  function bubble(x0, y0, x1, y1, r, tailLeft) {
    var P = Math.PI, pts = [];
    pts = pts.concat(arc(x0 + r, y0 + r, r, P, 1.5 * P, 6));
    pts = pts.concat(arc(x1 - r, y0 + r, r, 1.5 * P, 2 * P, 6));
    pts = pts.concat(arc(x1 - r, y1 - r, r, 0, 0.5 * P, 6));
    if (tailLeft) {
      pts.push([x0 + 0.42, y1], [x0 + 0.12, y1 + 0.2], [x0 + 0.24, y1]);
    } else {
      pts.push([x1 - 0.24, y1], [x1 - 0.12, y1 + 0.2], [x1 - 0.42, y1]);
    }
    pts = pts.concat(arc(x0 + r, y1 - r, r, 0.5 * P, P, 6));
    pts.push(pts[0]);
    return pts;
  }

  var SHAPES = {
    globe: { animated: true, fn: function (n, t) {
      var out = [], rot = t * 0.22, tilt = 0.38, ct = Math.cos(tilt), st = Math.sin(tilt);
      for (var i = 0; i < n; i++) {
        var y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), ph = i * 2.399963 + rot;
        var x = Math.cos(ph) * r, z = Math.sin(ph) * r;
        var y2 = y * ct - z * st, z2 = y * st + z * ct;
        out.push([x * 1.02, -y2 * 1.02, i % 11 === 0 ? 1 : 0, (z2 + 1) / 2]);
      }
      return out;
    } },

    memory: { animated: true, fn: function (n, t) {
      var cols = Math.max(8, Math.round(Math.sqrt(n * 1.9))), rows = Math.ceil(n / cols);
      var scan = Math.floor(t * 3.2) % cols, out = [];
      for (var i = 0; i < n; i++) {
        var c = i % cols, r = Math.floor(i / cols);
        var x = (c / (cols - 1) - 0.5) * 1.75, y = (r / Math.max(rows - 1, 1) - 0.5) * 1.05;
        var g = c === scan ? 1 : ((c * 7 + r * 13) % 17 === 0 ? 2 : 0);
        out.push([x + y * 0.42, y * 0.92, g, 1]);
      }
      return out;
    } },

    tree: { fn: function (n) {
      var paths = [], leaves = [];
      (function grow(x, y, ang, len, depth) {
        var x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
        paths.push({ pts: [[x, y], [x2, y2]], g: depth === 6 ? 1 : 0 });
        if (depth === 6) { leaves.push([x2, y2]); return; }
        grow(x2, y2, ang - 0.42, len * 0.7, depth + 1);
        grow(x2, y2, ang + 0.42, len * 0.7, depth + 1);
      })(0, 0.82, -Math.PI / 2, 0.55, 1);
      var nLeaf = Math.min(leaves.length * 2, Math.floor(n * 0.2));
      var out = along(paths, n - nLeaf);
      for (var i = 0; i < nLeaf; i++) {
        var L = leaves[i % leaves.length];
        out.push([L[0] + (Math.random() - 0.5) * 0.05, L[1] - 0.03 - Math.random() * 0.05, 1, 1]);
      }
      return out;
    } },

    venn: { fn: function (n) {
      var paths = [0, 1, 2].map(function (k) {
        var a = -Math.PI / 2 + k * 2 * Math.PI / 3;
        return { pts: arc(Math.cos(a) * 0.36, Math.sin(a) * 0.36 + 0.06, 0.58, 0, 2 * Math.PI, 72), g: [1, 2, 0][k] };
      });
      return along(paths, n);
    } },

    dialogue: { fn: function (n) {
      var lines = function (x0, y0, widths, g) {
        return widths.map(function (w, i) { return { pts: [[x0, y0 + i * 0.13], [x0 + w, y0 + i * 0.13]], g: g }; });
      };
      var paths = [
        { pts: bubble(-0.98, -0.82, 0.34, -0.12, 0.14, true), g: 1 },
        { pts: bubble(-0.34, 0.12, 0.98, 0.78, 0.14, false), g: 2 }
      ].concat(lines(-0.8, -0.62, [0.96, 0.8, 0.52], 0), lines(-0.16, 0.32, [0.96, 0.66, 0.84], 0));
      return along(paths, n);
    } },

    heart: { animated: true, fn: function (n, t) {
      var ph = (t % 1.15) / 1.15;
      var beat = 1 + 0.07 * Math.exp(-Math.pow((ph - 0.08) / 0.05, 2)) + 0.04 * Math.exp(-Math.pow((ph - 0.28) / 0.06, 2));
      var heart = [];
      for (var i = 0; i <= 90; i++) {
        var a = i / 90 * 2 * Math.PI;
        var x = 16 * Math.pow(Math.sin(a), 3);
        var y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
        heart.push([x / 17 * 0.92 * beat, (-y / 17 * 0.92 - 0.05) * beat]);
      }
      var ecg = [[-1.25, 0.08], [-0.42, 0.08], [-0.32, -0.02], [-0.22, 0.08], [-0.1, 0.08],
        [-0.02, -0.62], [0.08, 0.5], [0.16, 0.08], [0.38, 0.08], [0.5, -0.08], [0.62, 0.08], [1.25, 0.08]];
      return along([{ pts: heart, g: 1 }, { pts: ecg, g: 0 }], n);
    } }
  };

  /* ---- Particles -------------------------------------------------------- */
  var W = 0, H = 0, S = 0, DPR = 1, N = 0, CORE = 0;
  var P = [], perm = [], targets = [], shape = null, shapeT0 = 0;
  var pointer = null, raf = 0, last = 0, clock = 0;
  var colors = { ink: '#6e6b66', earth: '#b39371', sage: '#758273', faint: '#6e6b66' };

  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    var v = function (name, fb) { return (cs.getPropertyValue(name) || '').trim() || fb; };
    colors.ink = v('--text-primary', colors.ink);
    colors.earth = v('--accent-earth', colors.earth);
    colors.sage = v('--accent-sage', colors.sage);
    colors.faint = v('--text-secondary', colors.faint);
  }

  function makeParticle() {
    var a = Math.random() * 2 * Math.PI, r = 1.15 + Math.random() * 0.5;
    return {
      x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0,
      ch: glyph(), size: (Math.random() * 3) | 0,
      k: 0.03 + Math.random() * 0.045,
      phase: Math.random() * 6.283,
      hx: Math.cos(a) * r, hy: Math.sin(a) * r,   // home in the ambient halo
      g: 0, z: 1, tx: 0, ty: 0
    };
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width; H = rect.height; S = Math.min(W, H) * 0.36;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var want = Math.max(260, Math.min(720, Math.round(W * H / 380)));
    if (want !== N) {
      while (P.length < want) P.push(makeParticle());
      P.length = want;
      N = want; CORE = Math.floor(N * 0.8);
      shuffle();
      if (shape) targets = shape.fn(CORE, clock);
    }
    if (reduced && shape) { assign(); P.forEach(function (p) { p.x = p.tx; p.y = p.ty; }); }
    if (!running()) draw();
  }

  function shuffle() {
    perm = [];
    for (var i = 0; i < N; i++) perm.push(i);
    for (var j = N - 1; j > 0; j--) { var r = (Math.random() * (j + 1)) | 0, t = perm[j]; perm[j] = perm[r]; perm[r] = t; }
  }

  function setShape(name) {
    shape = SHAPES[name] || SHAPES.globe;
    shuffle();
    // Fling the letters a little so the change reads as a swarm, not a fade.
    if (!reduced) P.forEach(function (p) { p.vx += (Math.random() - 0.5) * 6; p.vy += (Math.random() - 0.5) * 6; });
    targets = shape.fn(CORE, clock);
    if (reduced) { assign(); P.forEach(function (p) { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; }); draw(); }
  }

  function assign() {
    var cx = W / 2, cy = H / 2;
    for (var i = 0; i < N; i++) {
      var p = P[i], j = perm[i];
      if (j < CORE && targets[j]) {
        var t = targets[j];
        p.tx = cx + t[0] * S; p.ty = cy + t[1] * S; p.g = t[2]; p.z = t[3];
        p.core = true;
      } else {
        var drift = reduced ? 0 : 0.06;
        p.tx = cx + (p.hx + Math.sin(clock * 0.4 + p.phase) * drift) * S * 1.1;
        p.ty = cy + (p.hy + Math.cos(clock * 0.33 + p.phase) * drift) * S * 1.1;
        p.g = 0; p.z = 1; p.core = false;
      }
    }
  }

  function step() {
    if (shape && shape.animated) targets = shape.fn(CORE, clock);
    assign();
    var R = Math.max(60, S * 0.42), R2 = R * R;
    for (var i = 0; i < N; i++) {
      var p = P[i];
      p.vx = (p.vx + (p.tx - p.x) * p.k) * 0.84;
      p.vy = (p.vy + (p.ty - p.y) * p.k) * 0.84;
      if (pointer) {
        var dx = p.x - pointer.x, dy = p.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < R2 && d2 > 0.01) {
          var d = Math.sqrt(d2), f = (1 - d / R) * 2.6;
          p.vx += dx / d * f; p.vy += dy / d * f;
        }
      }
      p.x += p.vx; p.y += p.vy;
      if (Math.random() < 0.0015) p.ch = glyph();
    }
  }

  var SIZES = [9.5, 11.5, 14];
  function draw() {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var scale = Math.max(0.8, Math.min(1.25, W / 520));
    for (var b = 0; b < 3; b++) {
      ctx.font = (SIZES[b] * scale).toFixed(1) + 'px "Noto Sans", system-ui, sans-serif';
      for (var i = 0; i < N; i++) {
        var p = P[i];
        if (p.size !== b) continue;
        if (p.core) {
          ctx.fillStyle = p.g === 1 ? colors.earth : p.g === 2 ? colors.sage : colors.ink;
          ctx.globalAlpha = (p.g ? 0.95 : 0.72) * (0.22 + 0.78 * p.z);
        } else {
          ctx.fillStyle = colors.faint;
          ctx.globalAlpha = 0.22;
        }
        ctx.fillText(p.ch, p.x, p.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---- Loop ------------------------------------------------------------- */
  var inView = false, userPaused = false, hoverPaused = false, started = false;

  function running() { return started && inView && !userPaused && !reduced && !document.hidden; }

  function frame(now) {
    raf = 0;
    if (!running()) return;
    var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now; clock += dt;
    step(); draw();
    raf = requestAnimationFrame(frame);
  }
  function loop() {
    if (running() && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }

  /* ---- Themes and panel ------------------------------------------------- */
  var nameEl = panel.querySelector('.tm-name');
  var qEl = panel.querySelector('.tm-question');
  var dEl = panel.querySelector('.tm-desc');
  var linkEl = panel.querySelector('.tm-link');
  var countEl = panel.querySelector('.tm-count-now');
  var active = -1, timer = null, swapTimer = null;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function setActive(i, fromUser) {
    if (i === active) return;
    var first = active === -1;
    active = i;
    var b = buttons[i];
    buttons.forEach(function (x, k) { x.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    setShape(b.getAttribute('data-shape'));

    panel.setAttribute('aria-live', fromUser ? 'polite' : 'off');
    var fill = function () {
      nameEl.textContent = b.getAttribute('data-name');
      qEl.textContent = b.getAttribute('data-question');
      dEl.textContent = b.getAttribute('data-desc');
      linkEl.setAttribute('href', b.getAttribute('data-href'));
      countEl.textContent = pad(i + 1);
      panel.classList.remove('is-swapping');
    };
    clearTimeout(swapTimer);
    if (first || reduced) fill();
    else { panel.classList.add('is-swapping'); swapTimer = setTimeout(fill, 260); }
  }

  function autoplaying() { return started && inView && !userPaused && !hoverPaused && !reduced && !document.hidden; }

  function schedule() {
    clearTimeout(timer);
    if (bar) {
      bar.classList.remove('is-running');
      void bar.offsetWidth;
      if (autoplaying()) bar.classList.add('is-running');
    }
    loop();
    if (!autoplaying()) return;
    timer = setTimeout(function () { setActive((active + 1) % buttons.length, false); schedule(); }, DWELL);
  }

  buttons.forEach(function (btn, i) {
    btn.addEventListener('click', function () { setActive(i, true); schedule(); });
    btn.addEventListener('focus', function () { setActive(i, true); });
    btn.addEventListener('mouseenter', function () { setActive(i, true); });
    btn.addEventListener('keydown', function (e) {
      var j = null, n = buttons.length;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % n;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + n) % n;
      if (j !== null) { e.preventDefault(); buttons[j].focus(); }
    });
  });

  root.addEventListener('mouseenter', function () { hoverPaused = true; schedule(); });
  root.addEventListener('mouseleave', function () { hoverPaused = false; schedule(); });
  root.addEventListener('focusin', function () { hoverPaused = true; schedule(); });
  root.addEventListener('focusout', function (e) {
    if (!root.contains(e.relatedTarget)) { hoverPaused = false; schedule(); }
  });

  canvas.addEventListener('pointermove', function (e) {
    var r = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  canvas.addEventListener('pointerleave', function () { pointer = null; });

  if (toggle) {
    if (reduced) toggle.hidden = true;
    toggle.addEventListener('click', function () {
      userPaused = !userPaused;
      toggle.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
      toggle.querySelector('i').className = userPaused ? 'fas fa-play' : 'fas fa-pause';
      toggle.querySelector('span').textContent = userPaused ? 'Play' : 'Pause';
      schedule();
    });
  }

  document.addEventListener('visibilitychange', schedule);

  // Follow the site's light/dark switch.
  readColors();
  new MutationObserver(function () { readColors(); if (!running()) draw(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onScheme = function () { readColors(); if (!running()) draw(); };
    if (mq.addEventListener) mq.addEventListener('change', onScheme); else if (mq.addListener) mq.addListener(onScheme);
  }

  /* ---- Start ------------------------------------------------------------ */
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  setActive(0, false);

  function start() {
    if (started) return;
    started = true;
    stage.classList.add('is-revealed');
    if (reduced) { setShape(buttons[active].getAttribute('data-shape')); }
    schedule();
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        inView = en.isIntersecting;
        if (inView) start();
        schedule();
      });
    }, { threshold: 0.25 }).observe(stage);
  } else {
    inView = true;
    start();
  }
})();
