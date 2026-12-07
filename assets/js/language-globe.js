/* Metaphrase — interactive language globe (CTA section)
   Hover (or tap) a country to raise it and see the languages spoken there.
   The 3D library and map only download when the section is close to the screen. */
(function () {
  'use strict';

  var wrap = document.getElementById('language-globe');
  if (!wrap) return;

  var LIB = '/assets/js/vendor/globe.gl.min.js';
  var DATA = '/assets/data/countries.geojson';
  var LANGS = '/assets/js/globe-languages.js';

  var canvasHost = wrap.querySelector('.lg-canvas');
  var tip = wrap.querySelector('.lg-tooltip');
  var tipName = tip.querySelector('.lg-tooltip-name');
  var tipLangs = tip.querySelector('.lg-tooltip-langs');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var started = false;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function webglOK() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  function start() {
    if (started) return;
    started = true;
    if (!webglOK()) { wrap.classList.add('lg-unsupported'); return; }

    Promise.all([
      loadScript(LIB),
      loadScript(LANGS),
      fetch(DATA).then(function (r) { return r.json(); })
    ]).then(function (res) { build(res[2]); })
      .catch(function () { wrap.classList.add('lg-unsupported'); });
  }

  function build(geo) {
    var langs = window.MP_GLOBE_LANGS || {};
    var small = window.MP_GLOBE_SMALL || [];
    var hovered = null;
    var pointer = { x: 0, y: 0 };

    var COL = {
      cap: 'rgba(40, 58, 96, 0.92)',
      capHover: '#4b7be0',
      side: 'rgba(59, 130, 246, 0.28)',
      sideHover: 'rgba(96, 150, 255, 0.75)',
      stroke: 'rgba(96, 150, 255, 0.75)',
      point: '#60a5fa',
      pointHover: '#bcd4ff'
    };

    function info(d) {
      if (!d) return null;
      if (Array.isArray(d)) return { name: d[0], langs: d[1] };
      var row = langs[d.properties.name];
      return row ? { name: row[0], langs: row[1] } : { name: d.properties.name, langs: '' };
    }

    var globe = new Globe(canvasHost, { rendererConfig: { antialias: true, alpha: true }, animateIn: !reduceMotion })
      .backgroundColor('rgba(0,0,0,0)')
      .showGraticules(false)
      .showAtmosphere(true)
      .atmosphereColor('#3b82f6')
      .atmosphereAltitude(0.18)
      .polygonsData(geo.features)
      .polygonCapColor(function (d) { return d === hovered ? COL.capHover : COL.cap; })
      .polygonSideColor(function (d) { return d === hovered ? COL.sideHover : COL.side; })
      .polygonStrokeColor(function () { return COL.stroke; })
      .polygonAltitude(function (d) { return d === hovered ? 0.06 : 0.012; })
      .polygonsTransitionDuration(280)
      .polygonLabel(function () { return ''; })
      .pointsData(small)
      .pointLat(function (d) { return d[2]; })
      .pointLng(function (d) { return d[3]; })
      .pointColor(function (d) { return d === hovered ? COL.pointHover : COL.point; })
      .pointAltitude(function (d) { return d === hovered ? 0.05 : 0.018; })
      .pointRadius(0.42)
      .pointResolution(12)
      .pointsMerge(false)
      .pointsTransitionDuration(280)
      .pointLabel(function () { return ''; })
      .onPolygonHover(onHover)
      .onPointHover(onHover)
      .onPolygonClick(onTap)
      .onPointClick(onTap)
      .onGlobeClick(function () { setHover(null); });

    // Mouse: follow hover. Finger/pen: a tap selects, hover events are ignored
    var lastPointer = 'mouse';
    function onHover(d) { if (lastPointer === 'mouse') setHover(d); }
    function onTap(d) {
      setHover(d);
      if (lastPointer !== 'mouse' && d) {
        clearTimeout(tapTimer);
        tapTimer = setTimeout(function () { setHover(null); }, 4000);
      }
    }

    // Ocean colour: deep navy sphere
    var mat = globe.globeMaterial();
    mat.color.set('#0f1a31');
    if (mat.emissive) { mat.emissive.set('#0b1630'); mat.emissiveIntensity = 0.55; }
    mat.shininess = 6;

    globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    var controls = globe.controls();
    controls.autoRotate = !reduceMotion;
    controls.autoRotateSpeed = 0.55;
    controls.enableZoom = false;           // keep page scrolling smooth; use the +/− buttons
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;

    // Phones/tablets: let a finger scroll the page instead of getting "stuck" on the globe.
    // The globe keeps spinning on its own and a tap still shows a country's languages.
    var touchOnly = window.matchMedia('(hover: none)').matches;
    var tapTimer = null;
    if (touchOnly) {
      controls.enableRotate = false;
      globe.renderer().domElement.style.touchAction = 'pan-y';
    }

    // Start centred on the UK / Middle East / South Asia
    globe.pointOfView({ lat: 30, lng: 45, altitude: 1.75 }, 0);

    function setHover(d) {
      if (d === hovered) return;
      hovered = d || null;
      globe
        .polygonCapColor(globe.polygonCapColor())
        .polygonSideColor(globe.polygonSideColor())
        .polygonAltitude(globe.polygonAltitude())
        .pointColor(globe.pointColor())
        .pointAltitude(globe.pointAltitude());
      canvasHost.style.cursor = hovered ? 'pointer' : 'grab';
      controls.autoRotate = !hovered && !reduceMotion;

      var i = info(hovered);
      if (i) {
        tipName.textContent = i.name;
        tipLangs.textContent = i.langs;
        tipLangs.style.display = i.langs ? '' : 'none';
        tip.classList.add('is-visible');
        placeTip();
      } else {
        tip.classList.remove('is-visible');
      }
    }

    function placeTip() {
      var w = wrap.clientWidth, h = wrap.clientHeight;
      var tw = tip.offsetWidth, th = tip.offsetHeight;
      var x = pointer.x + 18, y = pointer.y - th / 2;
      if (x + tw > w - 8) x = pointer.x - tw - 18;
      y = Math.max(8, Math.min(h - th - 8, y));
      tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    }

    // Capture phase, so the pointer type is known before the globe reacts
    function track(e) {
      lastPointer = e.pointerType || 'mouse';
      var r = wrap.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
    }
    wrap.addEventListener('pointermove', function (e) { track(e); if (hovered) placeTip(); }, true);
    wrap.addEventListener('pointerdown', track, true);
    wrap.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse') setHover(null);
    });

    // Zoom buttons
    function zoom(f) {
      var pov = globe.pointOfView();
      globe.pointOfView({ lat: pov.lat, lng: pov.lng, altitude: Math.max(1.1, Math.min(3.4, pov.altitude * f)) }, 400);
    }
    var zin = wrap.querySelector('[data-lg-zoom="in"]');
    var zout = wrap.querySelector('[data-lg-zoom="out"]');
    if (zin) zin.addEventListener('click', function () { zoom(0.78); });
    if (zout) zout.addEventListener('click', function () { zoom(1.28); });

    // Size to the container
    // Always size from the globe's own box — never let it fall back to full-window size
    function resize() {
      var w = canvasHost.clientWidth || wrap.clientWidth || 400;
      var h = canvasHost.clientHeight || wrap.clientHeight || w;
      w = Math.min(w, 640); h = Math.min(h, 640);
      globe.width(w).height(h);
    }
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvasHost);
    else window.addEventListener('resize', resize);

    // Pause rendering while the section is off screen (saves battery)
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) globe.resumeAnimation(); else globe.pauseAnimation();
        });
      }).observe(wrap);
    }

    wrap.classList.add('is-ready');
  }

  // Lazy-load when the section approaches the viewport
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); }
    }, { rootMargin: '400px 0px' });
    io.observe(wrap);
  } else {
    window.addEventListener('load', start);
  }
})();
