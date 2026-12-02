/* =====================================================================
   space.js  -  Galaksi layar penuh + transisi "warp" antar halaman
   ---------------------------------------------------------------------
   1) Latar galaksi (canvas fixed, menutupi seluruh layar, di belakang
      semua konten). Latar tetap PUTIH; bintang, nebula, planet, sabuk
      asteroid, galaksi spiral, bintang jatuh, komet & UFO digambar di atasnya.
      Sistem planet otomatis "menempel" di tengah hero (.hero-orbital)
      atau orbit halaman Skill (.skl-orbit), ikut ter-scroll.
   2) Klik link ke halaman lain -> efek melompat ke galaksi baru (warp),
      lalu di halaman tujuan efeknya mereda (tiba di galaksi baru).

   Pengaturan cepat ada di bagian "PENGATURAN" di bawah.
   ===================================================================== */
(function () {
  "use strict";

  /* ============================ PENGATURAN ============================ */
  var LATAR_GELAP = false;   // false = latar putih (default) | true = latar gelap
  var WARP_GELAP  = true;    // true = terowongan warp gelap-ungu | false = warp terang
  var WARP_AKTIF  = true;    // false = matikan transisi antar halaman
  /* =================================================================== */

  var TAU = Math.PI * 2;
  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[(Math.random() * list.length) | 0]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- palet warna (terang vs gelap) ---------- */
  var PAL = LATAR_GELAP ? {
    base: ["#05030f", "#0a0924", "#140a30"],
    blobs: [[0.18, 0.30, 0.55, "120,60,200", 0.30], [0.82, 0.72, 0.50, "30,120,220", 0.24],
            [0.62, 0.15, 0.40, "230,70,170", 0.16], [0.12, 0.88, 0.35, "40,200,180", 0.12]],
    stars: ["#ffffff", "#cfe3ff", "#ffe9c7", "#e6d6ff"], starMul: 1,
    orbit: "rgba(255,255,255,0.07)", shade: 0.8, shadeRGB: "0,0,12",
    shoot: "255,255,255", comet1: "170,215,255", comet2: "255,170,220", cometHead: "150,200,255",
    sun: ["rgba(255,230,160,0.85)", "rgba(255,170,70,0.45)", "rgba(255,120,40,0)"], sunCore: "#ffe9a8",
    galCore: ["255,244,225", "210,180,255"], galArms: ["255,232,205", "220,175,255", "150,175,255"], galAlpha: 0.55,
    ufoLine: null
  } : {
    base: ["#ffffff", "#fcfbff", "#f4f1ff"],
    blobs: [[0.18, 0.30, 0.55, "150,110,255", 0.16], [0.82, 0.72, 0.50, "70,160,255", 0.13],
            [0.62, 0.15, 0.40, "255,110,190", 0.10], [0.12, 0.88, 0.35, "60,200,170", 0.08]],
    stars: ["#1c1c3c", "#3b2f7a", "#27508f", "#7a2f6b"], starMul: 0.75,
    orbit: "rgba(30,30,80,0.12)", shade: 0.55, shadeRGB: "20,20,50",
    shoot: "40,40,110", comet1: "70,130,255", comet2: "255,110,190", cometHead: "70,130,255",
    sun: ["rgba(255,205,100,0.75)", "rgba(255,160,60,0.4)", "rgba(255,140,40,0)"], sunCore: "#ffc94d",
    galCore: ["255,190,110", "170,110,255"], galArms: ["255,170,90", "170,110,255", "80,130,255"], galAlpha: 0.6,
    ufoLine: "rgba(30,30,80,0.55)"
  };

  function makeShape(n) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU, k = rand(0.65, 1.15);
      pts.push([Math.cos(ang) * k, Math.sin(ang) * k]);
    }
    return pts;
  }
  function drawPoly(ctx, shape, size) {
    ctx.beginPath();
    ctx.moveTo(shape[0][0] * size, shape[0][1] * size);
    for (var i = 1; i < shape.length; i++) ctx.lineTo(shape[i][0] * size, shape[i][1] * size);
    ctx.closePath();
  }

  /* ---------- sprite galaksi spiral (dibuat sekali) ---------- */
  function makeGalaxySprite(size) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var g = c.getContext("2d"), m = size / 2;
    var core = g.createRadialGradient(m, m, 0, m, m, size * 0.3);
    core.addColorStop(0, "rgba(" + PAL.galCore[0] + ",0.9)");
    core.addColorStop(0.25, "rgba(" + PAL.galCore[1] + ",0.4)");
    core.addColorStop(1, "rgba(" + PAL.galCore[1] + ",0)");
    g.fillStyle = core;
    g.fillRect(0, 0, size, size);
    for (var i = 0; i < 2200; i++) {
      var t = Math.pow(Math.random(), 0.7);
      var ang = t * 5.4 + (i % 2) * Math.PI + (Math.random() - 0.5) * (0.9 - t * 0.4);
      var r = t * m * 0.92;
      var a = (rand(0.25, 0.9) * (1 - t * 0.5)).toFixed(2);
      var rgb = t < 0.3 ? PAL.galArms[0] : t < 0.65 ? PAL.galArms[1] : PAL.galArms[2];
      g.fillStyle = "rgba(" + rgb + "," + a + ")";
      g.beginPath();
      g.arc(m + Math.cos(ang) * r, m + Math.sin(ang) * r, rand(0.4, 1.3), 0, TAU);
      g.fill();
    }
    return c;
  }

  /* =====================================================================
     LATAR GALAKSI (satu canvas fixed untuk seluruh halaman)
     ===================================================================== */
  function Space() {
    var canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block;";
    document.body.insertBefore(canvas, document.body.firstChild);

    var ctx = canvas.getContext("2d");
    var galaxy = makeGalaxySprite(360);
    var anchor = document.querySelector(".hero-orbital") || document.querySelector(".skl-orbit");
    var w = 0, h = 0, cx = 0, cy = 0, R = 0, s = 1, e = 0.4, calm = 1;
    var tilt = -0.18, cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    var t = 0, mx = 0, my = 0, px = 0, py = 0;
    var bg, stars = [], belt = [], drifters = [], streaks = [];
    var ufo = null, ufoTimer = rand(6, 12), shootTimer = rand(1, 3), cometTimer = rand(8, 14);
    var P = { x: 0, y: 0 };

    var planets = [
      { a: 0.26, r: 4,   c0: "#e6e0d6", c1: "#8b8479", T: 16 },
      { a: 0.38, r: 6.5, c0: "#ffe2b8", c1: "#c98a45", T: 26 },
      { a: 0.52, r: 8,   c0: "#9fd8ff", c1: "#1f62c4", T: 38, atm: true, moon: true },
      { a: 0.66, r: 6,   c0: "#ffa98a", c1: "#b23c1c", T: 50 },
      { a: 0.92, r: 15,  c0: "#f2d9b0", c1: "#b0803c", T: 110, bands: true },
      { a: 1.08, r: 12,  c0: "#f7e3ae", c1: "#b8903f", T: 150, ring: true }
    ];
    planets.forEach(function (p) { p.th = rand(0, TAU); });

    function orbitPos(a, th) {
      var ox = Math.cos(th) * a * R, oy = Math.sin(th) * a * R * e;
      P.x = cx + ox * cosT - oy * sinT;
      P.y = cy + ox * sinT + oy * cosT;
    }

    /* ---------- isi awal (sekali) ---------- */
    function populate() {
      var n = clamp(Math.round((w * h) / 3800), 70, 380);
      for (var i = 0; i < n; i++) {
        stars.push({ x: Math.random(), y: Math.random(), r: rand(0.35, 1.5), d: rand(0.2, 1),
                     p: rand(0, TAU), f: rand(0.6, 2.4), col: pick(PAL.stars) });
      }
      var nb = clamp(Math.round(w / 6), 60, 170);
      var rc = ["#9a8f84", "#7c746b", "#b5a898", "#6b655e"];
      for (i = 0; i < nb; i++) {
        belt.push({ th: rand(0, TAU), a: rand(0.765, 0.835), size: rand(0.9, 2.6),
                    rot: rand(0, TAU), spin: rand(-1.5, 1.5), shape: makeShape(6), col: pick(rc) });
      }
      for (i = 0; i < 3; i++) {
        var craters = [];
        for (var k = 0; k < 3; k++) craters.push([rand(-0.5, 0.5), rand(-0.5, 0.5), rand(0.12, 0.25)]);
        drifters.push({ x: rand(0, w), y: rand(0, h),
                        vx: rand(8, 22) * (Math.random() < 0.5 ? -1 : 1), vy: rand(-6, 6),
                        size: rand(7, 15), rot: rand(0, TAU), spin: rand(-0.5, 0.5),
                        shape: makeShape(9), craters: craters });
      }
    }

    /* ---------- ukuran / latar (tiap resize) ---------- */
    function layout() {
      w = window.innerWidth;
      h = window.innerHeight;
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      R = Math.min(w * 0.42, h * 0.95);
      s = clamp(R / 400, 0.65, 1.3);
      e = clamp((h / w) * 0.7, 0.36, 0.7);

      bg = document.createElement("canvas");
      bg.width = w; bg.height = h;
      var b = bg.getContext("2d");
      var base = b.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0, PAL.base[0]);
      base.addColorStop(0.55, PAL.base[1]);
      base.addColorStop(1, PAL.base[2]);
      b.fillStyle = base;
      b.fillRect(0, 0, w, h);
      var big = Math.max(w, h);
      PAL.blobs.forEach(function (o) {
        var gx = o[0] * w, gy = o[1] * h;
        var g = b.createRadialGradient(gx, gy, 0, gx, gy, o[2] * big);
        g.addColorStop(0, "rgba(" + o[3] + "," + o[4] + ")");
        g.addColorStop(1, "rgba(" + o[3] + ",0)");
        b.fillStyle = g;
        b.fillRect(0, 0, w, h);
      });
      draw();
    }

    /* pusat sistem planet mengikuti hero / orbit skill */
    function updateCenter() {
      if (anchor) {
        var r = anchor.getBoundingClientRect();
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
        calm = 1;
      } else { /* halaman lain: sistem planet dibuat samar supaya teks tetap terbaca */
        cx = w / 2; cy = h / 2; calm = 0.3;
      }
    }

    /* ---------- pembuat objek acak ---------- */
    function spawnShooting() {
      var a = rand(0.3, 0.65);
      streaks.push({ type: "shoot", x: rand(w * 0.3, w * 1.05), y: rand(-20, h * 0.35),
                     dx: -Math.cos(a), dy: Math.sin(a), speed: rand(550, 850),
                     tail: rand(110, 200), life: 0, max: rand(0.7, 1.2) });
    }
    function spawnComet() {
      var a = rand(0.3, 0.5), speed = rand(70, 110);
      streaks.push({ type: "comet", x: rand(-0.1 * w, 0.25 * w), y: rand(-30, h * 0.3),
                     dx: Math.cos(a), dy: Math.sin(a), speed: speed, tail: rand(170, 240),
                     life: 0, max: (w * 1.3) / (Math.cos(a) * speed) });
    }
    function spawnUfo() {
      var dir = Math.random() < 0.5 ? 1 : -1;
      ufo = { x: dir > 0 ? -50 : w + 50, y: rand(h * 0.12, h * 0.4), dir: dir, speed: rand(70, 110), t: 0 };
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
        k.x += k.dx * k.speed * dt; k.y += k.dy * k.speed * dt; k.life += dt;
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
        var x = (((st.x * w - t * st.d * 4 + px * st.d * 18) % w) + w) % w;
        var y = st.y * h + py * st.d * 12;
        ctx.globalAlpha = tw * (0.4 + st.d * 0.6) * PAL.starMul;
        ctx.fillStyle = st.col;
        if (st.r < 0.9) {
          ctx.fillRect(x, y, st.r * 1.6, st.r * 1.6);
        } else {
          ctx.beginPath(); ctx.arc(x, y, st.r, 0, TAU); ctx.fill();
        }
        if (st.r > 1.15) {
          var L = st.r * 5 * tw;
          ctx.strokeStyle = st.col; ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(x - L, y); ctx.lineTo(x + L, y);
          ctx.moveTo(x, y - L); ctx.lineTo(x, y + L);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawGalaxy() {
      var small = w < 600;
      var gs = Math.min(w, h) * (small ? 0.5 : 0.62);
      ctx.save();
      ctx.globalAlpha = PAL.galAlpha;
      ctx.translate(w * (small ? 0.8 : 0.84) + px * 8, h * (small ? 0.2 : 0.26) + py * 6);
      ctx.rotate(-0.5);
      ctx.scale(1, 0.5);
      ctx.rotate(t * 0.06);
      ctx.drawImage(galaxy, -gs / 2, -gs / 2, gs, gs);
      ctx.restore();
    }

    function drawSun() {
      var pulse = 1 + 0.04 * Math.sin(t * 1.5), gr = 95 * s * pulse;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
      g.addColorStop(0, PAL.sun[0]); g.addColorStop(0.15, PAL.sun[1]); g.addColorStop(1, PAL.sun[2]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, gr, 0, TAU); ctx.fill();
      ctx.fillStyle = PAL.sunCore;
      ctx.beginPath(); ctx.arc(cx, cy, 12 * s * pulse, 0, TAU); ctx.fill();
    }

    function drawOrbits() {
      ctx.strokeStyle = PAL.orbit; ctx.lineWidth = 1;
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
        ctx.translate(P.x, P.y); ctx.rotate(r.rot);
        drawPoly(ctx, r.shape, r.size * s);
        ctx.fillStyle = r.col; ctx.fill();
        ctx.restore();
      }
    }

    function drawPlanet(p, x, y) {
      var rad = p.r * s;
      var dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
      var lx = x - (dx / d) * rad * 0.45, ly = y - (dy / d) * rad * 0.45;

      if (p.ring) {
        ctx.strokeStyle = "rgba(220,190,130,0.8)"; ctx.lineWidth = rad * 0.45;
        ctx.beginPath(); ctx.ellipse(x, y, rad * 2.1, rad * 0.6, -0.4, Math.PI, TAU); ctx.stroke();
      }
      var g = ctx.createRadialGradient(lx, ly, rad * 0.1, x, y, rad * 1.05);
      g.addColorStop(0, p.c0); g.addColorStop(1, p.c1);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();

      if (p.bands) {
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.clip();
        ctx.fillStyle = "rgba(120,70,20,0.2)";
        for (var k = -2; k <= 2; k++) ctx.fillRect(x - rad, y + k * rad * 0.35 - rad * 0.08, rad * 2, rad * 0.16);
        ctx.restore();
      }
      var sh = ctx.createRadialGradient(lx, ly, rad * 0.2, lx, ly, rad * 1.9);
      sh.addColorStop(0, "rgba(" + PAL.shadeRGB + ",0)");
      sh.addColorStop(0.55, "rgba(" + PAL.shadeRGB + ",0.15)");
      sh.addColorStop(1, "rgba(" + PAL.shadeRGB + "," + PAL.shade + ")");
      ctx.fillStyle = sh;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();

      if (p.atm) {
        ctx.strokeStyle = "rgba(120,180,255,0.45)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, rad + 1, 0, TAU); ctx.stroke();
      }
      if (p.ring) {
        ctx.strokeStyle = "rgba(225,195,135,0.85)"; ctx.lineWidth = rad * 0.45;
        ctx.beginPath(); ctx.ellipse(x, y, rad * 2.1, rad * 0.6, -0.4, 0, Math.PI); ctx.stroke();
      }
      if (p.moon) {
        var ma = t * 2.2;
        ctx.fillStyle = "#c4c4c4";
        ctx.beginPath();
        ctx.arc(x + Math.cos(ma) * rad * 2.3, y + Math.sin(ma) * rad * 1.1, 2.2 * s, 0, TAU);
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
        ctx.fillStyle = "#7d746b"; ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        d.craters.forEach(function (c) {
          ctx.beginPath(); ctx.arc(c[0] * size, c[1] * size, c[2] * size, 0, TAU); ctx.fill();
        });
        ctx.restore();
      });
    }

    function drawStreaks() {
      ctx.lineCap = "round";
      streaks.forEach(function (k) {
        var alpha = Math.sin(clamp(k.life / k.max, 0, 1) * Math.PI);
        var tx = k.x - k.dx * k.tail, ty = k.y - k.dy * k.tail, g;
        if (k.type === "shoot") {
          g = ctx.createLinearGradient(k.x, k.y, tx, ty);
          g.addColorStop(0, "rgba(" + PAL.shoot + "," + alpha.toFixed(2) + ")");
          g.addColorStop(1, "rgba(" + PAL.shoot + ",0)");
          ctx.strokeStyle = g; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(tx, ty); ctx.stroke();
        } else {
          g = ctx.createLinearGradient(k.x, k.y, tx, ty);
          g.addColorStop(0, "rgba(" + PAL.comet1 + "," + (0.6 * alpha).toFixed(2) + ")");
          g.addColorStop(1, "rgba(" + PAL.comet1 + ",0)");
          ctx.strokeStyle = g; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(tx, ty); ctx.stroke();

          var tx2 = k.x - (k.dx - 0.12 * k.dy) * k.tail * 0.7;
          var ty2 = k.y - (k.dy + 0.12 * k.dx) * k.tail * 0.7;
          g = ctx.createLinearGradient(k.x, k.y, tx2, ty2);
          g.addColorStop(0, "rgba(" + PAL.comet2 + "," + (0.35 * alpha).toFixed(2) + ")");
          g.addColorStop(1, "rgba(" + PAL.comet2 + ",0)");
          ctx.strokeStyle = g; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(tx2, ty2); ctx.stroke();

          var hg = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, 10);
          hg.addColorStop(0, "rgba(" + PAL.shoot + "," + alpha.toFixed(2) + ")");
          hg.addColorStop(1, "rgba(" + PAL.cometHead + ",0)");
          ctx.fillStyle = hg;
          ctx.beginPath(); ctx.arc(k.x, k.y, 10, 0, TAU); ctx.fill();
        }
      });
    }

    function drawUfo() {
      if (!ufo) return;
      var u = 13 * s, bob = Math.sin(ufo.t * 2) * 6;
      ctx.save();
      ctx.translate(ufo.x, ufo.y + bob);
      ctx.rotate(Math.sin(ufo.t * 2) * 0.08);

      ctx.fillStyle = "rgba(120,220,255,0.55)";
      ctx.beginPath(); ctx.ellipse(0, -u * 0.2, u * 0.5, u * 0.5, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = "#7be87b";
      ctx.beginPath(); ctx.arc(0, -u * 0.3, u * 0.14, 0, TAU); ctx.fill();

      var g = ctx.createLinearGradient(-u * 1.2, 0, u * 1.2, 0);
      g.addColorStop(0, "#8a8fa8"); g.addColorStop(0.5, "#e8ebf5"); g.addColorStop(1, "#8a8fa8");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, u * 1.2, u * 0.38, 0, 0, TAU); ctx.fill();
      if (PAL.ufoLine) { ctx.strokeStyle = PAL.ufoLine; ctx.lineWidth = 1; ctx.stroke(); }

      var cols = ["#ff6b6b", "#ffc83d", "#34d399"];
      for (var i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(ufo.t * 6 + i * 2);
        ctx.fillStyle = cols[i];
        ctx.beginPath(); ctx.arc((i - 1) * u * 0.7, u * 0.08, u * 0.09, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function draw() {
      if (!bg) return;
      updateCenter();
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0, w, h);
      drawStars();
      drawGalaxy();
      ctx.globalAlpha = calm;
      drawSun();
      drawOrbits();
      drawBelt();
      drawPlanets();
      ctx.globalAlpha = 1;
      drawDrifters();
      drawStreaks();
      drawUfo();
    }

    /* ---------- loop ---------- */
    var raf = 0, last = 0, running = false;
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
      if (reduceMotion || running || document.hidden) return;
      running = true; last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    window.addEventListener("mousemove", function (ev) {
      mx = ev.clientX / window.innerWidth - 0.5;
      my = ev.clientY / window.innerHeight - 0.5;
    });
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
    window.addEventListener("resize", layout);
    window.addEventListener("scroll", function () { if (!running) draw(); }, { passive: true });

    w = window.innerWidth; h = window.innerHeight;
    populate();
    if (reduceMotion) t = 3;
    layout();
    start();
  }

  /* =====================================================================
     TRANSISI WARP antar halaman ("masuk ke galaksi baru")
     ===================================================================== */
  var warping = false;

  function runWarp(mode, ox, oy, done) {
    var W = window.innerWidth, H = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var cv = document.createElement("canvas");
    cv.className = "warp-cv";
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483000;" +
      "visibility:visible;pointer-events:" + (mode === "go" ? "auto" : "none") + ";";
    document.documentElement.appendChild(cv);
    var g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    var maxR = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy)) * 1.05;
    var dur = mode === "go" ? 750 : 900;
    var cols = WARP_GELAP
      ? ["#ffffff", "#bcd4ff", "#e0c8ff", "#ffc8ef", "#9ff3ff"]
      : ["#3b2f7a", "#27508f", "#7a2f6b", "#1c1c3c", "#2a8f86"];
    var bgRGB = WARP_GELAP ? "6,4,20" : "255,255,255";

    function newPart(first) {
      return { a: rand(0, TAU), r: first ? rand(0, maxR * 0.5) : rand(0, maxR * 0.08),
               sp: rand(0.5, 1.5), col: pick(cols), w: rand(0.8, 2) };
    }
    var N = W < 600 ? 150 : 260, parts = [];
    for (var i = 0; i < N; i++) parts.push(newPart(true));

    var t0 = performance.now(), last = t0, finished = false;

    function finish() {
      if (finished) return;
      finished = true;
      if (mode === "arrive") cv.remove();
      if (done) done();
    }

    function render(now) {
      if (finished) return;
      var k = clamp((now - t0) / dur, 0, 1);
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      var ease = mode === "go" ? k * k : (1 - k) * (1 - k);
      var bgA = mode === "go" ? clamp(k / 0.4, 0, 1) : 1 - clamp((k - 0.3) / 0.7, 0, 1);

      g.clearRect(0, 0, W, H);
      g.fillStyle = "rgba(" + bgRGB + "," + bgA.toFixed(3) + ")";
      g.fillRect(0, 0, W, H);

      var gr = g.createRadialGradient(ox, oy, 0, ox, oy, maxR * (0.15 + 0.6 * ease));
      var ga = (WARP_GELAP ? 0.55 : 0.25) * bgA;
      gr.addColorStop(0, "rgba(150,120,255," + ga.toFixed(3) + ")");
      gr.addColorStop(1, "rgba(150,120,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);

      g.lineCap = "round";
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        p.r += p.sp * (40 + 2600 * ease) * dt;
        if (p.r > maxR) { p.r = rand(0, maxR * 0.08); p.a = rand(0, TAU); }
        var len = 6 + ease * maxR * 0.3 * p.sp;
        var r0 = Math.max(0, p.r - len), ca = Math.cos(p.a), sa = Math.sin(p.a);
        g.globalAlpha = clamp(bgA * (0.35 + 0.65 * ease) * (p.r / (maxR * 0.25)), 0, 1);
        g.strokeStyle = p.col;
        g.lineWidth = p.w * (1 + (p.r / maxR) * 2.2);
        g.beginPath();
        g.moveTo(ox + ca * r0, oy + sa * r0);
        g.lineTo(ox + ca * p.r, oy + sa * p.r);
        g.stroke();
      }
      g.globalAlpha = 1;

      var fa = mode === "go" ? clamp((k - 0.78) / 0.22, 0, 1) : 1 - clamp(k / 0.25, 0, 1);
      if (fa > 0) {
        g.fillStyle = "rgba(255,255,255," + fa.toFixed(3) + ")";
        g.fillRect(0, 0, W, H);
      }

      if (k < 1) requestAnimationFrame(render); else finish();
    }

    render(t0);                                   /* bingkai pertama langsung digambar */
    requestAnimationFrame(render);
    setTimeout(finish, dur + 400);                /* jaga-jaga jika tab di latar belakang */
  }

  function initWarp() {
    if (!WARP_AKTIF || reduceMotion) return;

    /* tiba di halaman baru */
    var datang = false;
    try { datang = sessionStorage.getItem("warp") === "1"; sessionStorage.removeItem("warp"); } catch (x) {}
    if (datang) {
      runWarp("arrive", window.innerWidth / 2, window.innerHeight / 2);
      document.documentElement.classList.remove("warp-masuk");
    }

    /* berangkat: tangkap klik pada link internal */
    document.addEventListener("click", function (ev) {
      if (warping || ev.defaultPrevented || ev.button !== 0 ||
          ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      var a = ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!a) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download")) return;
      if (a.protocol !== "http:" && a.protocol !== "https:") return;
      if (a.origin !== window.location.origin) return;
      if (a.pathname === window.location.pathname && a.search === window.location.search) return;

      ev.preventDefault();
      warping = true;
      var rc = a.getBoundingClientRect(), href = a.href;
      try { sessionStorage.setItem("warp", "1"); } catch (x) {}
      runWarp("go", rc.left + rc.width / 2, rc.top + rc.height / 2, function () {
        window.location.href = href;
      });
    });

    /* tombol Back/Forward (halaman dipulihkan dari cache) */
    window.addEventListener("pageshow", function (ev) {
      if (!ev.persisted) return;
      warping = false;
      document.querySelectorAll(".warp-cv").forEach(function (c) { c.remove(); });
      document.documentElement.classList.remove("warp-masuk");
      try { sessionStorage.removeItem("warp"); } catch (x) {}
    });
  }

  function init() {
    new Space();
    initWarp();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();