/*!
 * galaxy.js — latar galaksi layar penuh + animasi "masuk galaksi baru" saat pindah halaman.
 * Pasang di <head> base.html (bukan di bawah body):
 *   <script src="{{ url_for('static', filename='js/galaxy.js') }}"></script>
 *
 * Mau ubah tampilan? Cukup edit CONFIG di bawah, atau (tanpa mengubah file ini)
 * taruh sebelum tag script-nya:
 *   <script>window.GALAXY_CONFIG = { theme: "candy", faces: false };</script>
 */
(function () {
  "use strict";

  /* ================= PENGATURAN ================= */
  var CONFIG = {
    theme: "pastel",   // "pastel" | "candy" | "mono"
    colors: Array  ,      // isi array hex untuk palet sendiri, mis. ["#2892bf","#4c9400","#7dd3fc","#003ea3"]
    faces: false,       // wajah lucu di planet & matahari (false = polos)
    density: 4,        // jumlah bintang: 0.5 (sedikit) - 2 (banyak)
    parallax: true,    // objek ikut bergeser halus mengikuti mouse & scroll
    transition: true,  // animasi pindah halaman
    warpMs: 550,       // lama animasi keluar galaksi
    arriveMs: 550      // lama animasi tiba di galaksi baru
  };
  if (window.GALAXY_CONFIG) {
    for (var key in window.GALAXY_CONFIG) CONFIG[key] = window.GALAXY_CONFIG[key];
  }

  var THEMES = {
    pastel: {
      ink: "#4a4766",
      colors: ["#a78bfa", "#f9a8d4", "#7dd3fc", "#6ee7b7", "#fdba74", "#fde68a"],
      sun: "#fbbf24", sky: "#bae6fd", blush: "#fda4af",
      rock: ["#d8d0c8", "#cbc1b6", "#e4ddd3"]
    },
    candy: {
      ink: "#3b2f63",
      colors: ["#8b5cf6", "#ec4899", "#06b6d4", "#10b981", "#f97316", "#eab308"],
      sun: "#f59e0b", sky: "#7dd3fc", blush: "#fb7185",
      rock: ["#d8d0c8", "#cbc1b6", "#e4ddd3"]
    },
    mono: {
      ink: "#1a1a1a",
      colors: ["#222222", "#666666", "#999999", "#bbbbbb", "#444444", "#888888"],
      sun: "#333333", sky: "#dddddd", blush: "#cccccc",
      rock: ["#cccccc", "#bbbbbb", "#dddddd"]
    }
  };
  var T = {};
  var base = THEMES[CONFIG.theme] || THEMES.pastel;
  for (var tk in base) T[tk] = base[tk];
  if (CONFIG.colors && CONFIG.colors.length >= 4) T.colors = CONFIG.colors;

  var TAU = Math.PI * 2;
  var STORE_KEY = "galaxy-warp";
  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) CONFIG.transition = false;

  /* ============ Alat bantu warna & acak ============ */
  function hex2rgb(h) {
    h = h.replace("#", "");
    if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(h, a) { var c = hex2rgb(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function shade(h, amt) { // amt -1 (gelap) .. 1 (terang)
    var c = hex2rgb(h), t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return "rgb(" + c.map(function (v) { return Math.round(v + (t - v) * p); }).join(",") + ")";
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function col(i) { return T.colors[i % T.colors.length]; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* ============ CSS (disuntik dari JS) ============ */
  var arriving = false;
  try { arriving = sessionStorage.getItem(STORE_KEY) === "1"; sessionStorage.removeItem(STORE_KEY); } catch (e) {}
  if (arriving && CONFIG.transition) {
    root.classList.add("galaxy-arrive");
    // pengaman: kalau ada yang gagal, halaman tetap muncul
    setTimeout(function () { root.classList.remove("galaxy-arrive"); }, 3000);
  }

  var css =
    "html{background:#fff}" +
    "body{background:transparent!important}" +
    "#galaxy-canvas{position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;display:block}" +
    // bagian-bagian yang tadinya putih pekat dibuat transparan supaya galaksi terlihat
    ".hero-orbital,.skl-page{background:transparent!important}" +
    ".hero-orbital{min-height:calc(100vh - 80px)}" +
    ".about-box{background:rgba(255,255,255,.88)!important;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}" +
    "@media(max-width:700px){" +
    ".hero-orbital{--r:270px!important;height:620px!important;min-height:0!important;zoom:var(--hz,.55)}" +
    ".hero-title{top:40px!important}" +
    ".hero-title h1{font-size:4.2rem!important}" +
    ".hero-title p{font-size:1.8rem!important}" +
    ".orbit-badge{padding:12px 28px!important;font-size:1.5rem!important}" +
    ".hero-orbital .profile-img{max-height:380px!important}" +
    "}" +
    "nav{background:rgba(255,255,255,.7);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}" +
    // portal pindah halaman
    "#galaxy-portal{position:fixed;inset:0;z-index:99999;pointer-events:none;opacity:0;overflow:hidden;" +
      "clip-path:circle(0 at 50% 50%);visibility:visible;" +
      "background:radial-gradient(circle at 50% 50%,#fff 0%," + rgba(col(0), .22) + " 28%," + rgba(col(2), .26) + "52%," + rgba(col(1), .24) + "76%,#fff 100%)}" +
    "#galaxy-portal::before{content:'';position:absolute;inset:-50%;border-radius:50%;" +
      "background:conic-gradient(" + rgba(col(0), .3) + "," + rgba(col(2), .3) + "," + rgba(col(1), .3) + "," + rgba(col(3), .3) + "," + rgba(col(0), .3) + ");" +
      "animation:galaxy-swirl 2.2s linear infinite}" +
    "@keyframes galaxy-swirl{to{transform:rotate(360deg)}}" +
    "html.galaxy-arrive body{visibility:hidden}";
  var styleEl = document.createElement("style");
  styleEl.id = "galaxy-style";
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ============ State ============ */
  var cv, ctx, portal;
  var W = 0, H = 0, U = 0, SMALL = false, dpr = 1;
  var stars = [], nebula = [], belt = [], orbits = [], planets = [], comets = [], flyers = [];
  var ox = 0, oy = 0, px = 0, py = 0, tx = 0, ty = 0;
  var warp = 0, warpTarget = 0, time = 0, last = 0, raf = 0;
  var nextComet = 3, nextMeteor = 1.5, nextFlyer = 5;
  var leaving = false;

  /* ============ Pembuatan objek (sekali saja) ============ */
  function initObjects() {
    var n = Math.max(60, Math.min(240, Math.round((innerWidth * innerHeight) / 9000 * CONFIG.density)));
    var i;
    for (i = 0; i < n; i++) {
      stars.push({
        x: Math.random(), y: Math.random(), r: rand(.5, 1.7), d: rand(.2, 1),
        ph: rand(0, TAU), sp: rand(.8, 2.4),
        c: Math.random() < .55 ? T.ink : pick(T.colors), sparkle: Math.random() < .14
      });
    }
    nebula = [
      { x: .15, y: .2, r: .45, c: col(0), ph: 0 },
      { x: .85, y: .3, r: .4, c: col(2), ph: 1.7 },
      { x: .6, y: .85, r: .5, c: col(1), ph: 3.1 },
      { x: .2, y: .8, r: .35, c: col(3), ph: 4.6 }
    ];
    // tata surya mini (a = jari-jari orbit, r = ukuran planet; keduanya relatif terhadap ukuran layar)
    orbits = [
      { a: .17, r: .014, c: col(2), kind: "plain", rc: col(2) },
      { a: .26, r: .022, c: col(4), kind: "bands", rc: col(4) },
      { a: .40, r: .026, c: col(1), kind: "ring", rc: col(5) },
      { a: .54, r: .018, c: col(3), kind: "crater", rc: col(3) }
    ];
    orbits.forEach(function (o) { o.ang = rand(0, TAU); o.sp = .018 * Math.pow(o.a, -1.5); o.ph = rand(0, TAU); });
    // sabuk asteroid (batu-batuan) di antara orbit 2 dan 3
    for (i = 0; i < 90; i++) {
      var a = rand(.3, .345), shape = [];
      for (var j = 0; j < 7; j++) shape.push(rand(.7, 1.2));
      belt.push({
        a: a, ang: rand(0, TAU), sp: .018 * Math.pow(a, -1.5), s: rand(.003, .008),
        rot: rand(0, TAU), rs: rand(-1.5, 1.5), shape: shape, c: pick(T.rock)
      });
    }
    // planet-planet dekoratif
    planets = [
      { x: .1, y: .22, r: .07, c: col(0), rc: col(1), kind: "ring", d: .6, ph: rand(0, TAU) },
      { x: .9, y: .14, r: .055, c: col(1), rc: col(1), kind: "bands", d: .5, ph: rand(0, TAU) },
      { x: .07, y: .82, r: .05, c: col(2), rc: col(2), kind: "crater", d: .7, ph: rand(0, TAU) },
      { x: .4, y: .07, r: .028, c: col(3), rc: col(3), kind: "plain", d: .4, ph: rand(0, TAU) }
    ];
  }

  /* ============ Ukuran layar ============ */
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    U = Math.max(Math.min(W, H), 520);
    SMALL = false;
    root.style.setProperty("--hz", Math.min(1, (W - 28) / 660).toFixed(3));
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce) render(0);
  }

  /* ============ Gambar: bagian kecil ============ */
  function sparkle(x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.quadraticCurveTo(x, y, x + s, y);
    ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y);
    ctx.quadraticCurveTo(x, y, x, y - s);
    ctx.fill();
  }

  function face(x, y, r, t, ph) {
    if (!CONFIG.faces || r < 14) return;
    var blink = ((t + ph * 3) % 5) < .14 ? .12 : 1;
    var er = Math.max(1.6, r * .075);
    [-1, 1].forEach(function (s) {
      ctx.fillStyle = T.ink;
      ctx.beginPath(); ctx.ellipse(x + s * r * .3, y - r * .05, er, er * blink, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(T.blush, .55);
      ctx.beginPath(); ctx.arc(x + s * r * .52, y + r * .2, r * .13, 0, TAU); ctx.fill();
    });
    ctx.strokeStyle = T.ink; ctx.lineWidth = Math.max(1.2, r * .035); ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y + r * .12, r * .14, .15 * Math.PI, .85 * Math.PI); ctx.stroke();
  }

  function ring(x, y, r, rc, front) {
    ctx.save();
    ctx.lineWidth = r * .16;
    ctx.strokeStyle = rgba(rc, .8);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.9, r * .55, -.35, front ? 0 : Math.PI, front ? Math.PI : TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawMoon(m) {
    ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fillStyle = "#f4f1ec"; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(T.ink, .35); ctx.stroke();
    ctx.fillStyle = rgba(T.ink, .12);
    ctx.beginPath(); ctx.arc(m.x + m.r * .3, m.y + m.r * .2, m.r * .25, 0, TAU); ctx.fill();
  }

  // satu planet: bola bergradasi + detail (pita, kawah, cincin, bulan) + wajah
  function body(x, y, r, p, t) {
    var moon = null, c = p.c;
    if (p.kind === "crater") {
      var ma = t * .7 + p.ph, mrx = r * 2.3, mry = r * .8;
      moon = { x: x + Math.cos(ma) * mrx, y: y + Math.sin(ma) * mry, r: r * .26, back: Math.sin(ma) < 0 };
      ctx.strokeStyle = rgba(T.ink, .13); ctx.lineWidth = 1; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.ellipse(x, y, mrx, mry, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (moon.back) drawMoon(moon);
    }
    if (p.kind === "ring") ring(x, y, r, p.rc, false);

    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    var g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
    g.addColorStop(0, shade(c, .55)); g.addColorStop(.6, c); g.addColorStop(1, shade(c, -.12));
    ctx.fillStyle = g; ctx.fill();
    ctx.clip();
    if (p.kind === "bands") {
      ctx.translate(x, y); ctx.rotate(-.25);
      ctx.fillStyle = rgba(shade(c, -.25), .35);
      [-.55, -.2, .2, .55].forEach(function (b) { ctx.fillRect(-r, r * b - r * .07, r * 2, r * .14); });
    } else if (p.kind === "crater") {
      [[.3, .35, .18], [-.35, -.1, .13], [.1, -.5, .1]].forEach(function (k) {
        ctx.fillStyle = rgba(shade(c, -.3), .35);
        ctx.beginPath(); ctx.arc(x + k[0] * r, y + k[1] * r, k[2] * r, 0, TAU); ctx.fill();
      });
    }
    ctx.restore();

    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(T.ink, .35);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();

    if (p.kind === "ring") ring(x, y, r, p.rc, true);
    face(x, y, r, time, p.ph);
    if (moon && !moon.back) drawMoon(moon);
  }

  function drawRock(rk, k, flat) {
    var lx = Math.cos(rk.ang) * rk.a * k, ly = Math.sin(rk.ang) * rk.a * k * flat, s = rk.s * U;
    ctx.save();
    ctx.translate(lx, ly); ctx.rotate(rk.rot);
    ctx.beginPath();
    for (var i = 0; i < rk.shape.length; i++) {
      var a = i / rk.shape.length * TAU;
      var X = Math.cos(a) * s * rk.shape[i], Y = Math.sin(a) * s * rk.shape[i];
      if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
    }
    ctx.closePath();
    ctx.fillStyle = rk.c; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(T.ink, .35); ctx.stroke();
    ctx.restore();
  }

  function drawSun(t) {
    var r = U * .05 * (SMALL ? .9 : 1);
    var glow = ctx.createRadialGradient(0, 0, r * .8, 0, 0, r * 3);
    glow.addColorStop(0, rgba(T.sun, .35)); glow.addColorStop(1, rgba(T.sun, 0));
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, r * 3, 0, TAU); ctx.fill();
    ctx.save();
    ctx.rotate(t * .25);
    ctx.strokeStyle = rgba(T.sun, .8); ctx.lineWidth = Math.max(2, r * .09); ctx.lineCap = "round";
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * TAU, len = i % 2 ? r * 1.4 : r * 1.55;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.22, Math.sin(a) * r * 1.22); ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len); ctx.stroke();
    }
    ctx.restore();
    var g = ctx.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r);
    g.addColorStop(0, shade(T.sun, .6)); g.addColorStop(1, T.sun);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(T.ink, .35); ctx.stroke();
    face(0, 0, r, t, 1);
  }

  /* ============ Gambar: lapisan besar ============ */
  function drawNebula(t) {
    nebula.forEach(function (n) {
      var x = n.x * W + Math.sin(t * .05 + n.ph) * 40 + ox * .3;
      var y = n.y * H + Math.cos(t * .04 + n.ph) * 30 + oy * .3;
      var r = n.r * Math.max(W, H) * .5;
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(n.c, .17)); g.addColorStop(1, rgba(n.c, 0));
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }

  function drawStars(t) {
    var cx = W / 2, cy = H / 2;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = ((s.x * W + ox * s.d) % W + W) % W;
      var y = ((s.y * H + oy * s.d) % H + H) % H;
      var tw = .55 + .45 * Math.sin(t * s.sp + s.ph);
      if (warp > .02) { // mode warp: bintang memanjang keluar dari tengah
        var dx = x - cx, dy = y - cy, L = warp * (.5 + s.d) * .9;
        ctx.strokeStyle = rgba(s.c, .3 + .5 * warp);
        ctx.lineWidth = s.r * (1 + warp); ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * L, y + dy * L); ctx.stroke();
      } else if (s.sparkle) {
        ctx.fillStyle = rgba(s.c, .9 * tw);
        sparkle(x, y, s.r * 3.5 * (.6 + .4 * tw));
      } else {
        ctx.fillStyle = rgba(s.c, (s.c === T.ink ? .45 : .85) * tw);
        ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
      }
    }
  }

  function drawSystem(t) {
    var k = U * 1.5, flat = .36;
    var cx = W * (SMALL ? .5 : .76) + ox * .35, cy = H * (SMALL ? .8 : .7) + oy * .35;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-.32);
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(T.ink, .14); ctx.setLineDash([4, 9]);
    orbits.forEach(function (o) {
      ctx.beginPath(); ctx.ellipse(0, 0, o.a * k, o.a * k * flat, 0, 0, TAU); ctx.stroke();
    });
    ctx.setLineDash([]);
    var nRock = Math.round(belt.length * (SMALL ? .55 : 1));
    for (var pass = 0; pass < 2; pass++) { // pass 0 = sisi belakang matahari, pass 1 = sisi depan
      if (pass === 1) drawSun(t);
      for (var i = 0; i < nRock; i++) {
        if ((Math.sin(belt[i].ang) < 0) === (pass === 0)) drawRock(belt[i], k, flat);
      }
      for (var j = 0; j < orbits.length; j++) {
        var o = orbits[j];
        if ((Math.sin(o.ang) < 0) === (pass === 0)) {
          body(Math.cos(o.ang) * o.a * k, Math.sin(o.ang) * o.a * k * flat, o.r * U * (SMALL ? .9 : 1), o, t);
        }
      }
    }
    ctx.restore();
  }

  function drawPlanets(t) {
    var s = SMALL ? .7 : 1;
    planets.forEach(function (p) {
      var x = p.x * W + Math.sin(t * .4 + p.ph) * 8 + ox * p.d;
      var y = p.y * H + Math.cos(t * .5 + p.ph) * 10 + oy * p.d;
      body(x, y, p.r * U * s, p, t);
    });
  }

  function drawComets() {
    comets.forEach(function (c) {
      var sp = Math.hypot(c.vx, c.vy), ux = c.vx / sp, uy = c.vy / sp;
      var g = ctx.createLinearGradient(c.x, c.y, c.x - ux * c.len, c.y - uy * c.len);
      g.addColorStop(0, rgba(c.c, .9)); g.addColorStop(1, rgba(c.c, 0));
      ctx.strokeStyle = g; ctx.lineWidth = c.r * 2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x - ux * c.len, c.y - uy * c.len); ctx.stroke();
      if (!c.m) { ctx.fillStyle = rgba(c.c, .25); ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 2.4, 0, TAU); ctx.fill(); }
      ctx.fillStyle = c.c; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * .45, 0, TAU); ctx.fill();
    });
  }

  function drawRocket(t) {
    var f = 11 + Math.sin(t * 40) * 4;
    ctx.fillStyle = rgba("#fb923c", .9);
    ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(-18 - f, 0); ctx.lineTo(-18, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba("#fde047", .9);
    ctx.beginPath(); ctx.moveTo(-18, -2); ctx.lineTo(-18 - f * .6, 0); ctx.lineTo(-18, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = col(1);
    [-1, 1].forEach(function (s) {
      ctx.beginPath(); ctx.moveTo(-6, s * 8); ctx.lineTo(-18, s * 16); ctx.lineTo(-18, s * 6); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(T.ink, .35); ctx.stroke();
    });
    ctx.beginPath(); ctx.moveTo(24, 0); ctx.quadraticCurveTo(10, -11, -18, -8); ctx.lineTo(-18, 8); ctx.quadraticCurveTo(10, 11, 24, 0);
    ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(T.ink, .4); ctx.stroke();
    ctx.beginPath(); ctx.arc(6, 0, 4, 0, TAU); ctx.fillStyle = T.sky; ctx.fill(); ctx.stroke();
  }

  function drawUfo(t, ph) {
    ctx.rotate(Math.sin(t * 2 + ph) * .08);
    ctx.fillStyle = col(3); ctx.beginPath(); ctx.arc(0, -8, 4, 0, TAU); ctx.fill(); // alien kecil
    ctx.fillStyle = T.ink; ctx.beginPath(); ctx.arc(-1.5, -8.5, .9, 0, TAU); ctx.arc(1.5, -8.5, .9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -4, 10, Math.PI, 0); ctx.fillStyle = rgba(T.sky, .6); ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(T.ink, .4); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 8, 0, 0, TAU); ctx.fillStyle = col(0); ctx.fill(); ctx.stroke();
    for (var i = -1; i <= 1; i++) {
      ctx.fillStyle = (Math.floor(t * 3) + i) % 2 ? "#fde047" : "#fff";
      ctx.beginPath(); ctx.arc(i * 12, 1.5, 2.2, 0, TAU); ctx.fill();
    }
  }

  function drawFlyers(t) {
    flyers.forEach(function (f) {
      var vy = Math.cos(f.t * 1.3 + f.ph) * 1.3 * 20;
      ctx.save();
      ctx.translate(f.x, f.y);
      var sc = SMALL ? .8 : 1.1; ctx.scale(sc, sc);
      if (f.kind === "rocket") {
        ctx.scale(f.dir, 1); ctx.rotate(Math.atan2(vy, f.sp));
        drawRocket(t);
      } else {
        drawUfo(t, f.ph);
      }
      ctx.restore();
    });
  }

  /* ============ Update & render ============ */
  function spawnComet(meteor) {
    var a = rand(2.5, 2.85), fromTop = Math.random() < .7;
    var sp = meteor ? rand(750, 1000) : rand(220, 320);
    comets.push({
      x: fromTop ? rand(W * .3, W * 1.1) : W + 40, y: fromTop ? -40 : rand(0, H * .5),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      len: meteor ? 150 : 230, r: meteor ? 1.6 : 4.2, c: pick(T.colors), m: meteor
    });
  }
  function spawnFlyer() {
    var dir = Math.random() < .5 ? 1 : -1, y = rand(H * .12, H * .85);
    flyers.push({ kind: Math.random() < .5 ? "rocket" : "ufo", dir: dir, x: dir > 0 ? -80 : W + 80, y: y, y0: y, sp: rand(50, 80), ph: rand(0, TAU), t: 0 });
  }

  function update(dt) {
    if (CONFIG.parallax) { px += (tx - px) * Math.min(1, dt * 3); py += (ty - py) * Math.min(1, dt * 3); }
    ox = px * -16;
    oy = py * -12 - (window.pageYOffset || 0) * .06;
    warp += (warpTarget - warp) * Math.min(1, dt * (warpTarget > warp ? 4.5 : 3.2));
    if (Math.abs(warp - warpTarget) < .004) warp = warpTarget;

    stars.forEach(function (s) { s.x -= .002 * s.d * dt; if (s.x < 0) s.x += 1; });
    orbits.forEach(function (o) { o.ang += o.sp * dt; });
    belt.forEach(function (r) { r.ang += r.sp * dt; r.rot += r.rs * dt; });

    if (warp < .3) {
      nextComet -= dt; nextMeteor -= dt; nextFlyer -= dt;
      if (nextComet <= 0) { spawnComet(false); nextComet = rand(7, 13); }
      if (nextMeteor <= 0) { spawnComet(true); nextMeteor = rand(2.5, 6); }
      if (nextFlyer <= 0) { spawnFlyer(); nextFlyer = rand(14, 26); }
    }
    comets.forEach(function (c) { c.x += c.vx * dt; c.y += c.vy * dt; });
    comets = comets.filter(function (c) { return c.x > -300 && c.y < H + 300; });
    flyers.forEach(function (f) { f.t += dt; f.x += f.dir * f.sp * dt; f.y = f.y0 + Math.sin(f.t * 1.3 + f.ph) * 20; });
    flyers = flyers.filter(function (f) { return f.x > -140 && f.x < W + 140; });
  }

  function warped(fn) { // objek besar ikut "tersedot" saat warp
    ctx.save();
    if (warp > .001) {
      var z = 1 + warp * .5;
      ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
      ctx.globalAlpha = 1 - warp * .75;
    }
    fn();
    ctx.restore();
  }

  function render(t) {
    ctx.clearRect(0, 0, W, H);
    time = t;
    warped(function () { drawNebula(t); });
    drawStars(t);
    warped(function () { drawSystem(t); drawPlanets(t); drawComets(); drawFlyers(t); });
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    update(dt);
    render(time + dt);
  }
  function start() { if (!raf && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  /* ============ Animasi pindah halaman ============ */
  function pageParts() { return Array.prototype.slice.call(document.querySelectorAll("nav, main, footer")); }

  function leave(url, x, y) {
    if (leaving) return;
    leaving = true;
    try { sessionStorage.setItem(STORE_KEY, "1"); } catch (e) {}
    var R = Math.hypot(W, H) + 40;
    portal.animate(
      [{ opacity: 1, clipPath: "circle(0px at " + x + "px " + y + "px)" },
       { opacity: 1, clipPath: "circle(" + R + "px at " + x + "px " + y + "px)" }],
      { duration: CONFIG.warpMs, easing: "cubic-bezier(.6,0,.3,1)", fill: "forwards" }
    );
    pageParts().forEach(function (el) {
      el.style.transformOrigin = "50% 40%";
      el.animate(
        [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.25)", opacity: 0 }],
        { duration: CONFIG.warpMs, easing: "ease-in", fill: "forwards" }
      );
    });
    warpTarget = 1;
    setTimeout(function () { location.href = url; }, CONFIG.warpMs);
  }

  function onClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    if ((a.target && a.target !== "_self") || a.hasAttribute("download") || a.hasAttribute("data-no-warp")) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.origin !== location.origin) return;                                   // link luar / mailto
    if (u.pathname === location.pathname && u.search === location.search) return; // anchor di halaman yang sama
    e.preventDefault();
    var x = e.clientX || W / 2, y = e.clientY || H / 2;
    leave(u.href, x, y);
  }

  function arrive() {
    // halaman baru: tutup dulu dengan portal, lalu portal mengecil ke tengah (seperti keluar dari lubang cacing)
    portal.style.opacity = "1";
    portal.style.clipPath = "circle(" + (Math.hypot(W, H) + 40) + "px at 50% 50%)";
    root.classList.remove("galaxy-arrive");
    warp = 1; warpTarget = 0;
    var anim = portal.animate(
      [{ clipPath: "circle(" + (Math.hypot(W, H) + 40) + "px at 50% 50%)" }, { clipPath: "circle(0px at 50% 50%)" }],
      { duration: CONFIG.arriveMs, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" }
    );
    anim.onfinish = function () { anim.cancel(); portal.style.opacity = ""; portal.style.clipPath = ""; };
    var m = document.querySelector("main");
    if (m) m.animate([{ transform: "scale(.9)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }],
      { duration: CONFIG.arriveMs, easing: "cubic-bezier(.2,.7,.2,1)" });
  }

  /* ============ Mulai ============ */
  function init() {
    cv = document.createElement("canvas");
    cv.id = "galaxy-canvas";
    cv.setAttribute("aria-hidden", "true");
    document.body.insertBefore(cv, document.body.firstChild);
    ctx = cv.getContext("2d");

    initObjects();
    resize();

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", function (e) {
      if (!CONFIG.parallax) return;
      tx = (e.clientX / W - .5) * 2; ty = (e.clientY / H - .5) * 2;
    }, { passive: true });
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });

    if (CONFIG.transition) {
      portal = document.createElement("div");
      portal.id = "galaxy-portal";
      document.body.appendChild(portal);
      document.addEventListener("click", onClick);
      window.addEventListener("pageshow", function (e) { // tombol Back (bfcache): reset keadaan
        if (!e.persisted) return;
        leaving = false; warp = warpTarget = 0;
        portal.getAnimations().forEach(function (a) { a.cancel(); });
        pageParts().forEach(function (el) { el.getAnimations().forEach(function (a) { a.cancel(); }); });
      });
      if (arriving) arrive();
    }

    if (reduce) render(0); else start();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();