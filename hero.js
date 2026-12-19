// Particle wave behind the hero: a sheet of dots that rolls like a water surface.
//
// How it works, in short:
//   1. Decide whether this device should run the effect at all, and how many points to draw.
//   2. After the page has finished loading, download three.js from a CDN (only now, only here).
//   3. Lay the points out as a flat grid and look at it from slightly above. The graphics card
//      moves every point up and down (in the "vertex shader" below), so JavaScript only updates
//      a few numbers each frame: the time and the age of each ripple.
//   4. Moving the mouse drops a ripple on the surface where the cursor points.
//   5. Pause whenever another section is showing, the hero is scrolled out of view or the tab is hidden.
(function () {
  var hero = document.querySelector('.hero');
  var canvas = document.querySelector('.hero-canvas');
  if (!hero || !canvas) return;

  // ---- 1. Should we run, and how hard? ------------------------------------------------------
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.150.1/build/three.min.js';
  // The browser refuses the file if its contents ever differ from this fingerprint.
  var THREE_SRI = 'sha384-eWPGgBROV7OvRpuavxpzaTSoHT/gkcVjZ94JzXW7WDFZB9qEb4Q9k+8bfx/c1rTM';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  var lowMemory = navigator.deviceMemory && navigator.deviceMemory < 4;

  if (saveData) return;            // visitor asked to save data: keep the plain hero
  if (phone && lowMemory) return;  // weak phone: skip the effect completely
  if (!supportsWebGL()) return;    // very old browser: plain hero

  // Phones get far fewer points, a lower resolution, 30 frames per second and no cursor ripple.
  // cols x rows = number of points.
  var settings = phone
    ? { cols: 90, rows: 100, pixelRatio: 1, size: 3.2, fps: 30, interactive: false }
    : { cols: 300, rows: 200, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), size: 2.4, fps: 60, interactive: true };

  // Things to play with:
  var SPEED = 1;             // how fast the water rolls (0.5 = half speed)
  var WAVE_HEIGHT = 1;       // how tall the waves are
  var CAMERA_HEIGHT = 1.7;   // how far above the water we are
  var NEAR = 1.5, FAR = 17;  // where the grid starts and ends, measured from the camera
  var INTRO_SECONDS = 1.5;   // how long the fly-in takes when the page opens
  var RIPPLE_SECONDS = 2;    // how long one ripple lasts
  var RIPPLES = 8;           // how many ripples can be alive at once

  function supportsWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }

  // ---- 2. Load three.js only after everything else on the page ----------------------------
  function whenIdle(fn) {
    if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout: 500 });
    else setTimeout(fn, 300);
  }

  function loadThree(done) {
    if (window.THREE) return done();
    var s = document.createElement('script');
    s.src = THREE_URL;
    s.integrity = THREE_SRI;
    s.crossOrigin = 'anonymous';
    s.onload = done;
    s.onerror = function () { /* CDN unreachable: the hero just stays plain */ };
    document.head.appendChild(s);
  }

  function begin() {
    if (document.readyState === 'complete') whenIdle(function () { loadThree(init); });
    else window.addEventListener('load', function () { whenIdle(function () { loadThree(init); }); });
  }

  // Someone who opens a link to another section doesn't need three.js yet: wait until the
  // Introduction is really on screen. A hidden section never counts as "intersecting".
  if ('IntersectionObserver' in window) {
    var waiting = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      waiting.disconnect();
      begin();
    });
    waiting.observe(hero);
  } else begin();

  // ---- 3. The wave ---------------------------------------------------------------------------
  function init() {
    var THREE = window.THREE;

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(settings.pixelRatio);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, CAMERA_HEIGHT, 0);   // the water lies at height 0, stretching away along -z

    // Each point gets:
    //   position: its place in the grid. x runs -1..1 (left to right); the shader stretches it to fit
    //             the screen. z is the real distance. y is 0, because the shader makes the waves.
    //   aStart:   a random spot it flies in from when the page opens
    //   aRandom:  four random numbers used for size, colour and timing, so no two points match
    var cols = settings.cols, rows = settings.rows, n = cols * rows;
    var position = new Float32Array(n * 3);
    var startPos = new Float32Array(n * 3);
    var random = new Float32Array(n * 4);

    for (var i = 0; i < n; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      // Nudging each point a little off the grid avoids a stiff, mesh-like look.
      position[i * 3] = ((col + 0.5 + (Math.random() - 0.5) * 0.6) / cols) * 2 - 1;
      position[i * 3 + 1] = 0;
      position[i * 3 + 2] = -(NEAR + (row + 0.5 + (Math.random() - 0.5) * 0.6) / rows * (FAR - NEAR));

      startPos[i * 3] = (Math.random() - 0.5) * 14;
      startPos[i * 3 + 1] = Math.random() * 6 - 1;
      startPos[i * 3 + 2] = -2 - Math.random() * 10;

      for (var r = 0; r < 4; r++) random[i * 4 + r] = Math.random();
    }

    var geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aStart', new THREE.BufferAttribute(startPos, 3));
    geometry.setAttribute('aRandom', new THREE.BufferAttribute(random, 4));

    // One entry per ripple: x, z = where it started, age in seconds. An old age means "finished".
    var ripples = [];
    for (var q = 0; q < RIPPLES; q++) ripples.push(new THREE.Vector3(0, 0, 99));

    var uniforms = {
      uTime: { value: reduceMotion ? 4 : 0 },
      uIntro: { value: reduceMotion ? 1 : 0 },      // 0 = scattered, 1 = formed
      uHalfWidth: { value: 8 },                     // half the width of the grid, set in resize()
      uTextRight: { value: -2 },                    // right edge of the hero text on screen (-1..1)
      uTextTop: { value: -2 },                      // narrow screens: top edge of the text (-2 = not used)
      uRipples: { value: ripples },
      uLight: { value: 0 },                         // 0 = dark theme, 1 = light theme
      uPixelRatio: { value: settings.pixelRatio },
      uSize: { value: settings.size }
    };

    var material = new THREE.ShaderMaterial({
      uniforms: uniforms,
      defines: {
        RIPPLES: RIPPLES,
        RIPPLE_SECONDS: RIPPLE_SECONDS.toFixed(2),
        WAVE_HEIGHT: WAVE_HEIGHT.toFixed(2),
        FAR: FAR.toFixed(2)
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: [
        'attribute vec3 aStart;',
        'attribute vec4 aRandom;',
        'uniform float uTime, uIntro, uHalfWidth, uTextRight, uTextTop, uLight, uPixelRatio, uSize;',
        'uniform vec3 uRipples[RIPPLES];',
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        '  float t = uTime;',
        '  vec3 p = vec3(position.x * uHalfWidth, 0.0, position.z);',
        // The water: four sine waves with different directions, lengths and speeds, added together.
        // Because they never line up the same way twice, the surface does not look repetitive.
        '  float wave = 0.15 * sin(p.x * 0.70 + p.z * 0.45 + t * 0.55)',
        '             + 0.10 * sin(p.x * -0.55 + p.z * 1.10 + t * 0.70)',
        '             + 0.05 * sin(p.x * 1.70 + p.z * 1.30 - t * 0.85)',
        '             + 0.03 * sin(p.x * -2.60 + p.z * 2.10 + t * 1.10);',
        '  p.y = wave * WAVE_HEIGHT;',
        // Ripples: each one is a ring that grows with age and fades to nothing.
        '  float ripple = 0.0;',
        '  for (int i = 0; i < RIPPLES; i++) {',
        '    float age = uRipples[i].z;',
        '    float life = clamp(1.0 - age / RIPPLE_SECONDS, 0.0, 1.0);',
        '    float off = distance(p.xz, uRipples[i].xy) - age * 1.5;',     // distance from the ring
        '    ripple += cos(off * 7.0) * exp(-off * off * 9.0) * life * life * smoothstep(0.0, 0.15, age);',
        '  }',
        '  ripple = clamp(ripple, -1.5, 1.5);',
        '  p.y += ripple * 0.2;',
        // Fly in from the random start position. Each point arrives at a slightly different time.
        '  float k = clamp(uIntro * 1.6 - aRandom.w * 0.6, 0.0, 1.0);',
        '  k = k * k * (3.0 - 2.0 * k);',
        '  p = mix(aStart, p, k);',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        // Further away = smaller and dimmer, until the surface disappears into the dark.
        '  float dist = max(-mv.z, 0.1);',
        '  gl_PointSize = uSize * mix(0.8, 1.5, aRandom.z) * uPixelRatio * clamp(7.0 / dist, 0.75, 2.5);',
        '  float depth = 1.0 - smoothstep(4.0, FAR, dist);',
        // Keep clear of the hero text: fade out to the left of its right edge.
        '  vec2 screen = gl_Position.xy / max(gl_Position.w, 0.1);',
        '  float clear = smoothstep(uTextRight - 0.15, uTextRight + 0.35, screen.x);',
        // Under the text, near the bottom edge, the water may run across the full width.
        '  clear = max(clear, 0.6 * (1.0 - smoothstep(-0.95, -0.62, screen.y)));',
        // On narrow screens the text sits in front of the water, so dim everything below its top edge.
        '  clear *= mix(0.3, 1.0, smoothstep(uTextTop - 0.1, uTextTop + 0.1, screen.y));',
        // Grey to white points, with about 1 in 40 lavender ones that twinkle. Crests are brighter.
        '  float lavender = step(0.975, aRandom.y);',
        '  float crest = smoothstep(-0.2, 0.25, wave);',
        '  float grey = mix(0.5, 1.0, aRandom.x) * mix(0.5, 1.5, crest) + max(ripple, 0.0) * 1.2;',
        '  vColor = mix(vec3(grey), vec3(0.67, 0.53, 1.0), lavender);',
        // Light theme: the same idea upside down. Crests are the darkest, and the lavender is deeper.
        '  vec3 ink = mix(vec3(mix(0.55, 0.05, clamp(grey * 0.8, 0.0, 1.0))), vec3(0.42, 0.25, 0.85), lavender);',
        '  vColor = mix(vColor, ink, uLight);',
        '  float sparkle = 0.75 + 0.25 * sin(t * 2.0 + aRandom.x * 20.0);',
        '  vAlpha = mix(0.9, 1.0, lavender) * sparkle * depth * clear * k;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uLight;',
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        // Turn each square point into a soft round dot.
        '  float d = length(gl_PointCoord - 0.5);',
        '  if (d > 0.5) discard;',
        '  float a = smoothstep(0.5, 0.05, d) * vAlpha;',
        // Dark theme: light is added to the black page. Light theme: ink is painted over the white page.
        '  gl_FragColor = uLight > 0.5 ? vec4(vColor, a) : vec4(vColor * a, 1.0);',
        '}'
      ].join('\n')
    });

    var points = new THREE.Points(geometry, material);
    // The shader moves the points away from where three.js thinks they are, so never skip drawing them.
    points.frustumCulled = false;
    scene.add(points);

    // Match the page's theme. script.js sends "themechange" whenever the theme button is used.
    function applyTheme() {
      var root = document.documentElement;
      var light = root.getAttribute('data-theme') === 'light';
      uniforms.uLight.value = light ? 1 : 0;
      // On black, overlapping points add up and glow. On white that would be invisible (white can't
      // get any brighter), so there the dots are drawn normally, in dark colours.
      material.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      renderer.setClearColor(getComputedStyle(root).getPropertyValue('--paper').trim(), 1);
    }
    applyTheme();
    document.addEventListener('themechange', function () {
      applyTheme();
      if (!running) draw();   // paused or reduced motion: redraw the still frame in the new colours
    });

    // Size the canvas to the hero, and aim the camera.
    var terminal = hero.querySelector('.terminal');
    function resize() {
      var w = hero.clientWidth, h = hero.clientHeight;
      if (!w || !h) return;   // another section is showing, so there is nothing to measure
      renderer.setSize(w, h, false);
      camera.aspect = w / h;

      // Where does the text end, on a scale of -1 (left edge) to 1 (right edge)?
      var heroBox = hero.getBoundingClientRect();
      var textBox = terminal ? terminal.getBoundingClientRect() : null;
      var textRight = textBox ? ((textBox.right - heroBox.left) / w) * 2 - 1 : -2;
      var wide = textRight < 0.5;   // is there room beside the text?
      uniforms.uTextRight.value = wide ? textRight : -2;
      uniforms.uTextTop.value = wide ? -2 : 1 - ((textBox.top - heroBox.top) / h) * 2;

      // Height of the horizon on screen (-1 bottom, 1 top). Wide: just above the middle, so the water
      // fills the lower half. Narrow: just off the top, so the water shows above the text.
      var horizon = wide ? 0.35 : 1.15;
      var tanHalf = Math.tan((camera.fov / 2) * Math.PI / 180);
      camera.rotation.x = -Math.atan(horizon * tanHalf);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      // Make the grid wide enough to reach past both sides of the screen where it is still visible.
      uniforms.uHalfWidth.value = FAR * 0.8 * tanHalf * camera.aspect;
      if (!running) draw();
    }

    // ---- 4. Ripples: drop one where the cursor points ---------------------------------------
    var raycaster = new THREE.Raycaster();
    var water = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    var pointer = new THREE.Vector2(), hit = new THREE.Vector3();
    var nextRipple = 0, lastRippleAt = -1;

    if (settings.interactive && !reduceMotion) {
      window.addEventListener('pointermove', function (e) {
        // At most one every RIPPLE_SECONDS / RIPPLES, so a ripple is never replaced before it fades.
        if (!running || elapsed - lastRippleAt < RIPPLE_SECONDS / RIPPLES) return;
        var box = canvas.getBoundingClientRect();
        if (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left) return;   // only over the hero
        pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -(((e.clientY - box.top) / box.height) * 2 - 1));
        // Shoot a straight line from the camera through the cursor and see where it meets the water.
        raycaster.setFromCamera(pointer, camera);
        if (!raycaster.ray.intersectPlane(water, hit) || hit.z < -FAR) return;   // pointing above the water
        ripples[nextRipple].set(hit.x, hit.z, 0);
        nextRipple = (nextRipple + 1) % RIPPLES;
        lastRippleAt = elapsed;
      }, { passive: true });
    }

    // ---- 5. Animation loop, paused when nobody can see it -----------------------------------
    var running = false, visible = true, rafId = 0, prev = 0, elapsed = 0, intro = uniforms.uIntro.value;
    var frameGap = 1000 / settings.fps;

    function draw() { renderer.render(scene, camera); }

    function frame(now) {
      rafId = requestAnimationFrame(frame);
      if (now - prev < frameGap - 1) return;                   // caps phones at 30 fps
      var dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      elapsed += dt;

      uniforms.uTime.value = elapsed * SPEED;
      intro = Math.min(1, intro + dt / INTRO_SECONDS);         // 0 to 1 over INTRO_SECONDS
      uniforms.uIntro.value = intro;
      for (var i = 0; i < RIPPLES; i++) ripples[i].z += dt;    // every ripple gets older

      draw();
    }

    function start() {
      if (running || reduceMotion) return;
      running = true;
      prev = performance.now();
      rafId = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(rafId);
    }
    function update() { (visible && !document.hidden) ? start() : stop(); }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        // script.js hides this section while another one is showing. That counts as "not visible",
        // so the wave stops, and continues from the same moment when the visitor comes back.
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) resize();   // the window may have changed size in the meantime
        update();
      }).observe(hero);
    }
    document.addEventListener('visibilitychange', update);
    window.addEventListener('resize', resize);

    resize();                          // also draws the first frame: with reduced motion, the only one
    update();
    canvas.classList.add('is-ready');  // fades the canvas in (see styles.css)
  }
})();
