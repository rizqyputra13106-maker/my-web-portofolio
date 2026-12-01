/* =====================================================================
   space.js  -  Animasi galaksi luar angkasa untuk portofolio
   ---------------------------------------------------------------------
   Otomatis dipasang di elemen:  .hero-orbital  (beranda)
                                 .skl-page      (halaman Skill)
   Isi animasi:
     - langit berbintang (berkelip, parallax mengikuti mouse)
     - nebula berwarna + galaksi spiral yang berputar pelan
     - matahari + 6 planet mengorbit (ada bumi + bulan, planet bercincin)
     - sabuk asteroid (batu-batu kecil ikut mengorbit)
     - batu besar melayang pelan
     - bintang jatuh + komet
     - UFO lucu yang lewat sesekali
   Tidak perlu library apa pun. Hormati "prefers-reduced-motion".
   ===================================================================== */
(function () {
  "use strict";

  var TARGETS = [".hero-orbital", ".skl-page"];
  var TAU = Math.PI * 2;
  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- helper kecil ---------- */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[(Math.random() * list.length) | 0]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function makeShape(n) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU;
      var k = rand(0.65, 1.15);
      pts.push([Math.cos(ang) * k, Math.sin(ang) * k]);
    }
    return pts;
  }

  function drawPoly(ctx, shape, size) {
    ctx.beginPath();
    ctx.moveTo(shape[0][0] * size, shape[0][1] * size);
    for (var i = 1; i < shape.length; i++) {
      ctx.lineTo(shape[i][0] * size, shape[i][1] * size);
    }
    ctx.closePath();
  }

  /* ---------- sprite galaksi spiral (dibuat sekali) ---------- */
  function makeGalaxySprite(size) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var g = c.getContext("2d");
    var m = size / 2;

    var core = g.createRadialGradient(m, m, 0, m, m, size * 0.3);
    core.addColorStop(0, "rgba(255,244,225,0.95)");
    core.addColorStop(0.25, "rgba(210,180,255,0.4)");
    core.addColorStop(1, "rgba(110,90,255,0)");
    g.fillStyle = core;
    g.fillRect(0, 0, size, size);

    for (var i = 0; i < 2200; i++) {
      var t = Math.pow(Math.random(), 0.7);
      var ang = t * 5.4 + (i % 2) * Math.PI + (Math.random() - 0.5) * (0.9 - t * 0.4);
      var r = t * m * 0.92;
      var x = m + Math.cos(ang) * r;
      var y = m + Math.sin(ang) * r;
      var a = (rand(0.25, 0.9) * (1 - t * 0.5)).toFixed(2);
      var rgb = t < 0.3 ? "255,232,205" : t < 0.65 ? "220,175,255" : "150,175,255";
      g.fillStyle = "rgba(" + rgb + "," + a + ")";
      g.beginPath();
      g.arc(x, y, rand(0.4, 1.3), 0, TAU);
      g.fill();
    }
    return c;
  }

  var galaxySprite = null;

  /* =====================================================================
     Satu instance animasi per elemen target
     ===================================================================== */
  function Space(host) {
    var canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:absolute;left:0;top:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block;";
    host.insertBefore(canvas, host.firstChild);
    host.classList.add("space-on");

    var ctx = canvas.getContext("2d");
    var w = 0, h = 0, dpr = 1, cx = 0, cy = 0, R = 0, s = 1, e = 0.4;
    var tilt = -0.18, cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    var t = 0, mx = 0, my = 0, px = 0, py = 0;
    var bg, stars = [], belt = [], drifters = [], streaks = [];
    var ufo = null, ufoTimer = rand(6, 12);
    var shootTimer = rand(1, 3), cometTimer = rand(8, 14);
    var P = { x: 0, y: 0 };

    var planets = [
      { a: 0.26, r: 4,    c0: "#e6e0d6", c1: "#8b8479", T: 16 },
      { a: 0.38, r: 6.5,  c0: "#ffe2b8", c1: "#c98a45", T: 26 },
      { a: 0.52, r: 8,    c0: "#9fd8ff", c1: "#1f62c4", T: 38, atm: true, moon: true },
      { a: 0.66, r: 6,    c0: "#ffa98a", c1: "#b23c1c", T: 50 },
      { a: 0.92, r: 15,   c0: "#f2d9b0", c1: "#b0803c", T: 110, bands: true },
      { a: 1.08, r: 12,   c0: "#f7e3ae", c1: "#b8903f", T: 150, ring: true }
    ];
    planets.forEach(function (p) { p.th = rand(0, TAU); });

    /* posisi di orbit (elips miring) -> hasil ke P */
    function orbitPos(a, th) {
      var ox = Math.cos(th) * a * R;
      var oy = Math.sin(th) * a * R * e;
      P.x = cx + ox * cosT - oy * sinT;
      P.y = cy + ox * sinT + oy * cosT;
    }

    /* ---------- bangun ulang saat ukuran berubah ---------- */
    function build() {
      w = host.clientWidth;
      h = host.clientHeight;
      if (!w || !h) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cx = w / 2;
      cy = h / 2;
      R = Math.min(w * 0.42, h * 0.95);
      s = clamp(R / 400, 0.65, 1.3);
      e = clamp((h / w) * 0.7, 0.36, 0.7);

      buildBackground();
      buildStars();
      buildBelt();
      buildDrifters();
      draw();
    }

    function buildBackground() {
      bg = document.createElement("canvas");
      bg.width = w;
      bg.height = h;
      var b = bg.getContext("2d");

      var base = b.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0, "#05030f");
      base.addColorStop(0.55, "#0a0924");
      base.addColorStop(1, "#140a30");
      b.fillStyle = base;
      b.fillRect(0, 0, w, h);

      var big = Math.max(w, h);
      var blobs = [
        [0.18, 0.30, 0.55, "120,60,200", 0.30],
        [0.82, 0.72, 0.50, "30,120,220", 0.24],
        [0.62, 0.15, 0.40, "230,70,170", 0.16],
        [0.12, 0.88, 0.35, "40,200,180", 0.12]
      ];
      blobs.forEach(function (o) {
        var gx = o[0] * w, gy = o[1] * h, gr = o[2] * big;
        var g = b.createRadialGradient(gx, gy, 0, gx, gy, gr);
        g.addColorStop(0, "rgba(" + o[3] + "," + o[4] + ")");
        g.addColorStop(1, "rgba(" + o[3] + ",0)");
        b.fillStyle = g;
        b.fillRect(0, 0, w, h);
      });
    }

    function buildStars() {
      var n = clamp(Math.round((w * h) / 3200), 60, 420);
      var cols = ["#ffffff", "#cfe3ff", "#ffe9c7", "#e6d6ff"];
      stars = [];
      for (var i = 0; i < n; i++) {
        stars.push({
          x: rand(0, w), y: rand(0, h),
          r: rand(0.35, 1.5),
          d: rand(0.2, 1),
          p: rand(0, TAU),
          f: rand(0.6, 2.4),
          col: pick(cols)
        });
      }
    }

    function buildBelt() {
      var n = clamp(Math.round(w / 6), 60, 170);
      var cols = ["#9a8f84", "#7c746b", "#b5a898", "#6b655e"];
      belt = [];
      for (var i = 0; i < n; i++) {
        belt.push({
          th: rand(0, TAU),
          a: rand(0.765, 0.835),
          size: rand(0.9, 2.6),
          rot: rand(0, TAU),
          spin: rand(-1.5, 1.5),
          shape: makeShape(6),
          col: pick(cols)
        });
      }
    }

    function buildDrifters() {
      drifters = [];
      for (var i = 0; i < 3; i++) {
        var craters = [];
        for (var k = 0; k < 3; k++) {
          craters.push([rand(-0.5, 0.5), rand(-0.5, 0.5), rand(0.12, 0.25)]);
        }
        drifters.push({
          x: rand(0, w), y: rand(0, h),
          vx: rand(8, 22) * (Math.random() < 0.5 ? -1 : 1),
          vy: rand(-6, 6),
          size: rand(7, 15),
          rot: rand(0, TAU),
          spin: rand(-0.5, 0.5),
          shape: makeShape(9),
          craters: craters
        });
      }
    }

    /* ---------- pembuat bintang jatuh / komet / UFO ---------- */
    function spawnShooting() {
      var a = rand(0.3, 0.65);
      streaks.push({
        type: "shoot",
        x: rand(w * 0.3, w * 1.05), y: rand(-20, h * 0.35),
        dx: -Math.cos(a), dy: Math.sin(a),
        speed: rand(550, 850), tail: rand(110, 200),
        life: 0, max: rand(0.7, 1.2)
      });
    }

    function spawnComet() {
      var a = rand(0.3, 0.5);
      var speed = rand(70, 110);
      streaks.push({
        type: "comet",
        x: rand(-0.1 * w, 0.25 * w), y: rand(-30, h * 0.3),
        dx: Math.cos(a), dy: Math.sin(a),
        speed: speed, tail: rand(170, 240),
        life: 0, max: (w * 1.3) / (Math.cos(a) * speed)
      });
    }

    function spawnUfo() {
      var dir = Math.random() < 0.5 ? 1 : -1;
      ufo = {
        x: dir > 0 ? -50 : w + 50,
        y: rand(h * 0.12, h * 0.4),
        dir: dir, speed: rand(70, 110), t: 0
      };
    }

    /* ---------- update ---------- */
    function update(dt) {
      t += dt;
      px += (mx - px) * Math.min(1, dt * 3);
      py += (my - py) * Math.min(1, dt * 3);

      planets.forEach(function (p) { p.th += (TAU / p.T) * dt; });
      belt.forEach(function (r) {
        r.th += (TAU / (80 * Math.pow(r.a / 0.8, 1.5))) * dt;
        r.rot += r.spin * dt;
      });

      drifters.forEach(function (d) {
        d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.spin * dt;
        var m = d.size * 2;
        if (d.x < -m) d.x = w + m; else if (d.x > w + m) d.x = -m;
        if (d.y < -m) d.y = h + m; else if (d.y > h + m) d.y = -m;
      });

      shootTimer -= dt;
      if (shootTimer <= 0) { spawnShooting(); shootTimer = rand(2, 5); }
      cometTimer -= dt;
      if (cometTimer <= 0) { spawnComet(); cometTimer = rand(14, 26); }
      streaks = streaks.filter(function (k) {
        k.x += k.dx * k.speed * dt;
        k.y += k.dy * k.speed * dt;
        k.life += dt;
        return k.life < k.max;
      });

      if (ufo) {
        ufo.t += dt;
        ufo.x += ufo.dir * ufo.speed * dt;
        if (ufo.x < -80 || ufo.x > w + 80) { ufo = null; ufoTimer = rand(18, 32); }
      } else {
        ufoTimer -= dt;
        if (ufoTimer <= 0) spawnUfo();
      }
    }

    /* ---------- gambar ---------- */
    function drawStars() {
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        var tw = 0.55 + 0.45 * Math.sin(t * st.f + st.p);
        var x = (((st.x - t * st.d * 4 + px * st.d * 18) % w) + w) % w;
        var y = st.y + py * st.d * 12;
        ctx.globalAlpha = tw * (0.4 + st.d * 0.6);
        ctx.fillStyle = st.col;
        if (st.r < 0.9) {
          ctx.fillRect(x, y, st.r * 1.6, st.r * 1.6);
        } else {
          ctx.beginPath();
          ctx.arc(x, y, st.r, 0, TAU);
          ctx.fill();
        }
        if (st.r > 1.15) { /* kilau bintang besar */
          var L = st.r * 5 * tw;
          ctx.strokeStyle = st.col;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(x - L, y); ctx.lineTo(x + L, y);
          ctx.moveTo(x, y - L); ctx.lineTo(x, y + L);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawGalaxy() {
      if (!galaxySprite) return;
      var small = w < 600;
      var gs = Math.min(w, h) * (small ? 0.5 : 0.62);
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.translate(w * (small ? 0.8 : 0.84) + px * 8, h * (small ? 0.2 : 0.26) + py * 6);
      ctx.rotate(-0.5);
      ctx.scale(1, 0.5);
      ctx.rotate(t * 0.06);
      ctx.drawImage(galaxySprite, -gs / 2, -gs / 2, gs, gs);
      ctx.restore();
    }

    function drawSun() {
      var pulse = 1 + 0.04 * Math.sin(t * 1.5);
      var gr = 95 * s * pulse;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
      g.addColorStop(0, "rgba(255,230,160,0.85)");
      g.addColorStop(0.15, "rgba(255,170,70,0.45)");
      g.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, gr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath();
      ctx.arc(cx, cy, 12 * s * pulse, 0, TAU);
      ctx.fill();
    }

    function drawOrbits() {
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.lineWidth = 1;
      planets.forEach(function (p) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, p.a * R, p.a * R * e, tilt, 0, TAU);
        ctx.stroke();
      });
    }

    function drawBelt() {
      for (var i = 0; i < belt.length; i++) {
        var r = belt[i];
        orbitPos(r.a, r.th);
        ctx.save();
        ctx.translate(P.x, P.y);
        ctx.rotate(r.rot);
        drawPoly(ctx, r.shape, r.size * s);
        ctx.fillStyle = r.col;
        ctx.fill();
        ctx.restore();
      }
    }

    function drawPlanet(p, x, y) {
      var rad = p.r * s;
      var dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
      var lx = x - (dx / d) * rad * 0.45; /* titik terang menghadap matahari */
      var ly = y - (dy / d) * rad * 0.45;

      if (p.ring) { /* cincin: setengah belakang */
        ctx.strokeStyle = "rgba(235,210,155,0.7)";
        ctx.lineWidth = rad * 0.45;
        ctx.beginPath();
        ctx.ellipse(x, y, rad * 2.1, rad * 0.6, -0.4, Math.PI, TAU);
        ctx.stroke();
      }

      var g = ctx.createRadialGradient(lx, ly, rad * 0.1, x, y, rad * 1.05);
      g.addColorStop(0, p.c0);
      g.addColorStop(1, p.c1);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();

      if (p.bands) { /* garis awan planet gas */
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, TAU);
        ctx.clip();
        ctx.fillStyle = "rgba(120,70,20,0.2)";
        for (var k = -2; k <= 2; k++) {
          ctx.fillRect(x - rad, y + k * rad * 0.35 - rad * 0.08, rad * 2, rad * 0.16);
        }
        ctx.restore();
      }

      var sh = ctx.createRadialGradient(lx, ly, rad * 0.2, lx, ly, rad * 1.9);
      sh.addColorStop(0, "rgba(0,0,12,0)");
      sh.addColorStop(0.55, "rgba(0,0,12,0.15)");
      sh.addColorStop(1, "rgba(0,0,12,0.8)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();

      if (p.atm) { /* lapisan atmosfer bumi */
        ctx.strokeStyle = "rgba(140,200,255,0.4)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, rad + 1, 0, TAU);
        ctx.stroke();
      }

      if (p.ring) { /* cincin: setengah depan */
        ctx.strokeStyle = "rgba(235,210,155,0.75)";
        ctx.lineWidth = rad * 0.45;
        ctx.beginPath();
        ctx.ellipse(x, y, rad * 2.1, rad * 0.6, -0.4, 0, Math.PI);
        ctx.stroke();
      }

      if (p.moon) { /* bulan kecil mengorbit bumi */
        var ma = t * 2.2;
        var mxp = x + Math.cos(ma) * rad * 2.3;
        var myp = y + Math.sin(ma) * rad * 1.1;
        ctx.fillStyle = "#d9d9d9";
        ctx.beginPath();
        ctx.arc(mxp, myp, 2.2 * s, 0, TAU);
        ctx.fill();
      }
    }

    function drawPlanets() {
      for (var i = 0; i < planets.length; i++) {
        orbitPos(planets[i].a, planets[i].th);
        drawPlanet(planets[i], P.x, P.y);
      }
    }

    function drawDrifters() {
      drifters.forEach(function (d) {
        var size = d.size * s;
        ctx.save();
        ctx.translate(d.x + px * 14, d.y + py * 10);
        ctx.rotate(d.rot);
        drawPoly(ctx, d.shape, size);
        ctx.fillStyle = "#7d746b";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        d.craters.forEach(function (c) {
          ctx.beginPath();
          ctx.arc(c[0] * size, c[1] * size, c[2] * size, 0, TAU);
          ctx.fill();
        });
        ctx.restore();
      });
    }

    function drawStreaks() {
      ctx.lineCap = "round";
      streaks.forEach(function (k) {
        var q = clamp(k.life / k.max, 0, 1);
        var alpha = Math.sin(q * Math.PI);
        var tx = k.x - k.dx * k.tail, ty = k.y - k.dy * k.tail;
        var g;
        if (k.type === "shoot") {
          g = ctx.createLinearGradient(k.x, k.y, tx, ty);
          g.addColorStop(0, "rgba(255,255,255," + alpha.toFixed(2) + ")");
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(tx, ty); ctx.stroke();
        } else { /* komet: ekor biru + ekor debu merah muda */
          g = ctx.createLinearGradient(k.x, k.y, tx, ty);
          g.addColorStop(0, "rgba(170,215,255," + (0.6 * alpha).toFixed(2) + ")");
          g.addColorStop(1, "rgba(170,215,255,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(tx, ty); ctx.stroke();

          var tx2 = k.x - (k.dx - 0.12 * k.dy) * k.tail * 0.7;
          var ty2 = k.y - (k.dy + 0.12 * k.dx) * k.tail * 0.7;
          g = ctx.createLinearGradient(k.x, k.y, tx2, ty2);
          g.addColorStop(0, "rgba(255,170,220," + (0.35 * alpha).toFixed(2) + ")");
          g.addColorStop(1, "rgba(255,170,220,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(tx2, ty2); ctx.stroke();

          var hg = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, 10);
          hg.addColorStop(0, "rgba(255,255,255," + alpha.toFixed(2) + ")");
          hg.addColorStop(1, "rgba(150,200,255,0)");
          ctx.fillStyle = hg;
          ctx.beginPath(); ctx.arc(k.x, k.y, 10, 0, TAU); ctx.fill();
        }
      });
    }

    function drawUfo() {
      if (!ufo) return;
      var u = 13 * s;
      var bob = Math.sin(ufo.t * 2) * 6;
      ctx.save();
      ctx.translate(ufo.x, ufo.y + bob);
      ctx.rotate(Math.sin(ufo.t * 2) * 0.08);

      ctx.fillStyle = "rgba(140,230,255,0.5)"; /* kubah kaca */
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.2, u * 0.5, u * 0.5, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = "#9dff9d"; /* alien mungil */
      ctx.beginPath();
      ctx.arc(0, -u * 0.3, u * 0.14, 0, TAU);
      ctx.fill();

      var g = ctx.createLinearGradient(-u * 1.2, 0, u * 1.2, 0);
      g.addColorStop(0, "#8a8fa8");
      g.addColorStop(0.5, "#e8ebf5");
      g.addColorStop(1, "#8a8fa8");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, u * 1.2, u * 0.38, 0, 0, TAU);
      ctx.fill();

      var cols = ["#ff6b6b", "#ffe66b", "#6bffb0"];
      for (var i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(ufo.t * 6 + i * 2);
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.arc((i - 1) * u * 0.7, u * 0.08, u * 0.09, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function draw() {
      if (!bg) return;
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0, w, h);
      drawStars();
      drawGalaxy();
      drawSun();
      drawOrbits();
      drawBelt();
      drawPlanets();
      drawDrifters();
      drawStreaks();
      drawUfo();
    }

    /* ---------- loop animasi ---------- */
    var raf = 0, last = 0, running = false, visible = true;

    function frame(now) {
      raf = 0;
      if (!running) return;
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (reduceMotion || running || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    /* ---------- event ---------- */
    host.addEventListener("mousemove", function (ev) {
      var rc = host.getBoundingClientRect();
      mx = (ev.clientX - rc.left) / rc.width - 0.5;
      my = (ev.clientY - rc.top) / rc.height - 0.5;
    });
    host.addEventListener("mouseleave", function () { mx = 0; my = 0; });

    document.addEventListener("visibilitychange", function () {
      document.hidden ? stop() : start();
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        visible ? start() : stop();
      }).observe(host);
    }

    var lw = 0, lh = 0;
    function onResize() {
      if (Math.abs(host.clientWidth - lw) < 2 && Math.abs(host.clientHeight - lh) < 2) return;
      lw = host.clientWidth;
      lh = host.clientHeight;
      build();
    }
    if ("ResizeObserver" in window) {
      new ResizeObserver(onResize).observe(host);
    } else {
      window.addEventListener("resize", onResize);
    }

    if (reduceMotion) t = 3; /* bingkai diam yang tetap cantik */
    onResize();
    start();
  }

  function init() {
    galaxySprite = makeGalaxySprite(360);
    TARGETS.forEach(function (sel) {
      document.querySelectorAll(sel).forEach(function (host) {
        if (!host.__space) host.__space = new Space(host);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();