/*
   STAGER method animation: teacher trajectory vs. student trajectory.

   All drawing is done in CSS (see the .traj-* rules in index.html); this script
   only switches the figure's data-phase between 1, 2 and 3 and drives autoplay.
   Autoplay runs only while the figure is on screen and is off entirely for
   visitors who prefer reduced motion.

   The site router (static/js/main.js) swaps pages in with innerHTML and then
   re-runs scripts marked data-spa-run, so this file can execute more than once
   per browser session. Each run binds only to figures not yet initialised, and
   a timer from a page that has been navigated away from stops itself.
*/
(function () {
  var PHASES = 3;
  var DWELL_MS = 8500;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function init(root) {
    if (root.dataset.trajReady) return;
    root.dataset.trajReady = '1';

    var steps = Array.prototype.slice.call(root.querySelectorAll('.traj-step'));
    var playBtn = root.querySelector('.traj-play');
    var phase = 1;
    var playing = !reduceMotion;   // user intent: autoplay on or off
    var visible = false;
    var timer = null;

    root.style.setProperty('--traj-dwell', DWELL_MS + 'ms');

    function setPhase(next) {
      phase = next;
      if (phase === 1) {
        // Phase 3 leaves the teacher path drawn (only faded), so returning to 1
        // would just fade it in. Snap everything to the undrawn state first,
        // with transitions off for one style flush, so phase 1 redraws the line.
        root.classList.add('traj-reset');
        root.setAttribute('data-phase', '0');
        void root.getBoundingClientRect();
        root.classList.remove('traj-reset');
      }
      root.setAttribute('data-phase', String(phase));
      steps.forEach(function (btn) {
        var active = Number(btn.dataset.step) === phase;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        if (active) {
          // Restart the progress bar on the active step.
          btn.classList.add('is-entering');
          void btn.offsetWidth;
          btn.classList.remove('is-entering');
        }
      });
    }

    function stop() {
      if (timer) { clearTimeout(timer); timer = null; }
    }

    function schedule() {
      stop();
      if (!playing || !visible) return;
      timer = setTimeout(function () {
        if (!root.isConnected) { stop(); return; }
        setPhase(phase % PHASES + 1);
        schedule();
      }, DWELL_MS);
    }

    function render() {
      var running = playing && visible;
      root.classList.toggle('is-playing', running);
      if (playBtn) {
        playBtn.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
        playBtn.innerHTML = playing
          ? '<i class="fas fa-pause" aria-hidden="true"></i><span>Pause</span>'
          : '<i class="fas fa-play" aria-hidden="true"></i><span>Play</span>';
      }
    }

    steps.forEach(function (btn) {
      btn.addEventListener('click', function () {
        // Choosing a step by hand hands control to the reader.
        playing = false;
        stop();
        setPhase(Number(btn.dataset.step));
        render();
      });
    });

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        playing = !playing;
        if (playing) setPhase(phase % PHASES + 1);
        render();
        schedule();
      });
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (!root.isConnected) { io.disconnect(); stop(); return; }
        var nowVisible = entries[entries.length - 1].isIntersecting;
        if (nowVisible && !visible && playing) setPhase(phase); // replay drawing on entry
        visible = nowVisible;
        render();
        schedule();
      }, { threshold: 0.35 });
      io.observe(root);
    } else {
      visible = true;
    }

    // Start from an undrawn state, then force a style flush so switching to
    // phase 1 runs the drawing transition. (A forced reflow rather than
    // requestAnimationFrame: frames may be withheld while the router's view
    // transition is swapping the page in.)
    root.setAttribute('data-phase', '0');
    void root.getBoundingClientRect();
    setPhase(1);
    render();
    schedule();
  }

  function initAll() {
    Array.prototype.forEach.call(document.querySelectorAll('.traj-demo'), init);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
