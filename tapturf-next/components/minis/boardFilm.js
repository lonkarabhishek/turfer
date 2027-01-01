/**
 * TapTurf Minis for the scoreboard sports, football first (the site owner, 28 Dec 2026: "Can we make minis for other
 * sports too pls", "Change the characters accordingly / For cricket they are cricket balls", "Football first"). The
 * players are footballs, drawn in the family of his cricket Mini (components/minis/film.js, which is kept as it was):
 * the same ink, eyes, brows, blush, mouths, boots and mitts, and in place of the cap a team headband with the team's
 * letter. A turf pitch at night under floodlights. Scenes: title, goal, card, period, result, outro, each drawn at any
 * time t, so a video can be made in parts and any moment previewed. Only what the scoreboard saved is said.
 *
 * Fonts as film.js: Sans, Bold, Narrow and Sport (public/minis/), loaded before drawing.
 */
/* eslint-disable */
'use strict';

function studio(ctx, makeCanvas, first) {
 let match = first;
 const W = 720, H = 1280, pi = Math.PI, tau = pi * 2, cos = Math.cos, sin = Math.sin;
 const ink = '#081837', lime = '#d3ff48', paper = '#fffbea';
 const blue = { c1: '#76edff', c2: '#2e9cfb', c3: '#1460eb', c4: '#123aaf', c5: '#171e70', cap: '#2053dc', logo: 'A', accent: '#e6fd68' };
 const red = { c1: '#ffe282', c2: '#ff9738', c3: '#fe5723', c4: '#ca301c', c5: '#851431', cap: '#dc3219', logo: 'B', accent: '#ffef94' };
 let c = ctx, t = 0;
 const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n)), mix = (a, b, x) => a + x * (b - a), u = (a, b) => clamp((t - a) / (b - a)), S = x => x * x * (3 - 2 * x), s = (a, b) => S(u(a, b)), out = x => 1 - (1 - x) ** 3;
 function pop(a, d = .42) { let q = u(a, a + d); return q == 1 ? 1 : Math.max(0, 1 - Math.exp(-5.1 * q) * cos(q * 8.4)) }
 function seeded(n) { return () => ((n = Math.imul(1664525, n) + 1013904223 | 0) >>> 0) / 4294967296 }
 const save = () => c.save(), end = () => c.restore(), tr = (x, y) => c.translate(x, y), rt = a => c.rotate(a), sz = (x, y = x) => c.scale(x, y);
 function frame(x, y, k = 1, a = 0) { save(); tr(x, y); rt(a); sz(k) }
 function alpha(a) { c.globalAlpha *= clamp(a) }
 function fill(f, b = '', w = 1, p) { if (f) { c.fillStyle = f; p ? c.fill(p) : c.fill() } if (b) { c.strokeStyle = b; c.lineWidth = w; p ? c.stroke(p) : c.stroke() } }
 function path(d, f, b, w) { fill(f, b, w, new Path2D(d)) }
 function oval(x, y, rx, ry, f, b, w) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, tau); fill(f, b, w) }
 function dot(x, y, r, f, b, w) { oval(x, y, r, r, f, b, w) }
 function box(x, y, w, h, f) { c.fillStyle = f; c.fillRect(x, y, w, h) }
 function rr(x, y, w, h, r, f, b, z) { r = Math.min(w / 2, h / 2, r); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); fill(f, b, z) }
 function line(x, y, X, Y, f, w) { c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); fill(null, f, w) }
 function poly(arr, f, b, w) { c.beginPath(); c.moveTo(arr[0], arr[1]); for (let i = 2; i < arr.length; i += 2) c.lineTo(arr[i], arr[i + 1]); c.closePath(); fill(f, b, w) }
 function grad(g, stops) { stops.forEach((q, i) => typeof q === 'string' ? g.addColorStop(i / (stops.length - 1), q) : g.addColorStop(...q)); return g }
 function v(y, Y, ...cl) { return grad(c.createLinearGradient(0, y, 0, Y), cl) }
 function h(x, X, ...cl) { return grad(c.createLinearGradient(x, 0, X, 0), cl) }
 function rad(x, y, r, ...cl) { return grad(c.createRadialGradient(x, y, 0, x, y, r), cl) }
 function glow(x, y, r, col) { dot(x, y, r, rad(x, y, r, col, col.slice(0, 7) + '00')) }
 function text(str, x, y, size, color, face = 'Sans', align = 'center', width = 1e4, border = null, lw = 3) {
   c.font = '700 ' + size + 'px ' + face + ', sans-serif'; c.textAlign = align; c.textBaseline = 'alphabetic';
   if (border) { c.strokeStyle = border; c.lineWidth = lw; c.strokeText(str, x, y, width) }
   c.fillStyle = color; c.fillText(str, x, y, width)
 }
 function star(x, y, r, col, a = 0) { frame(x, y, r, a); path('M0 -1 Q.1 -.1 .83 0 Q.12 .1 0 1 Q-.1 .1 -.83 0 Q-.1 -.1 0 -1', col); end() }
 function shadow(x, y, rx, a = 1) { save(); tr(x, y); sz(rx, rx * .205); alpha(a); dot(0, 0, 1, rad(0, 0, 1, '#08223ac9', '#08223a77', '#08223a00')); end() }
 function setup() { c.lineCap = 'round'; c.lineJoin = 'round' }
 const P = side => side === 'b' ? red : blue;

 // ── The ground: a turf at night under floodlights, drawn once ──
 function scenery() {
   const rand = seeded(5113);
   box(0, 0, W, H, v(0, 640, '#091339', '#18346a', '#3d4a86', '#6a5a91'));
   for (let i = 0; i < 70; i++) dot(rand() * W, rand() * 360, rand() * 1.5 + .5, '#deffff9a');
   // The city behind the far stand
   for (let x = -40; x < W;) { const wd = 34 + rand() * 70, y = 420 + rand() * 70; box(x, y, wd, 200, '#1d2a5c'); for (let j = 0; j < wd - 14; j += 14) for (let i = 0; i < 7; i++) if (rand() < .4) box(x + 6 + j, y + 10 + i * 16, 6, 8, '#ffe9a066'); x += wd + 4 }
   // The far stand and its crowd
   box(0, 500, W, 70, v(500, 570, '#24305f', '#141b3d'));
   for (let i = 0; i < 260; i++) { const x = rand() * W, y = 506 + rand() * 56; dot(x, y, 2.6 + rand() * 1.6, ['#ff9738', '#2e9cfb', '#fffbea', '#d3ff48', '#ff5a7a'][i % 5] + 'cc') }
   // Floodlights
   for (const x of [70, 650]) {
     line(x, 600, x, 150, '#0b1433', 9);
     rr(x - 46, 120, 92, 40, 8, '#0b1433');
     for (let i = 0; i < 4; i++) dot(x - 33 + i * 22, 140, 8, '#fffdf0');
     glow(x, 140, 300, '#fff6c855')
   }
   // The pitch in perspective: stripes, then the lines
   const top = 570;
   poly([-120, H, 840, H, 640, top, 80, top], v(top, H, '#2f8a4e', '#3fa660', '#2f9a55'));
   for (let i = 0; i < 9; i++) {
     const y0 = mix(top, H, (i / 9) ** 1.6), y1 = mix(top, H, ((i + 1) / 9) ** 1.6);
     if (i % 2) { const w0 = mix(560, 960, (y0 - top) / (H - top)), w1 = mix(560, 960, (y1 - top) / (H - top)); poly([360 - w0 / 2, y0, 360 + w0 / 2, y0, 360 + w1 / 2, y1, 360 - w1 / 2, y1], '#ffffff12') }
   }
   c.lineWidth = 5; c.strokeStyle = '#ffffffd9';
   poly([84, top + 4, 636, top + 4, 760, H + 10, -40, H + 10], null, '#ffffffd9', 5);
   // The box in front of the goal
   poly([230, top + 4, 490, top + 4, 520, 700, 200, 700], null, '#ffffffcc', 4);
   oval(360, 1080, 190, 60, null, '#ffffff99', 4);
   glow(360, 640, 520, '#7fa8ff22')
 }
 // A padel court at night: glass walls on a metal frame, the blue court, the net across the middle.
 function courtScenery() {
   const rand = seeded(8821);
   box(0, 0, W, H, v(0, 640, '#091339', '#18346a', '#3d4a86', '#6a5a91'));
   for (let i = 0; i < 70; i++) dot(rand() * W, rand() * 360, rand() * 1.5 + .5, '#deffff9a');
   for (const x of [70, 650]) { line(x, 560, x, 150, '#0b1433', 9); rr(x - 46, 120, 92, 40, 8, '#0b1433'); for (let i = 0; i < 4; i++) dot(x - 33 + i * 22, 140, 8, '#fffdf0'); glow(x, 140, 300, '#fff6c855') }
   // The back glass and its frame
   box(130, 430, 460, 150, '#bfe6ff26'); for (let i = 0; i <= 4; i++) line(130 + i * 115, 430, 130 + i * 115, 580, '#0b1433', 6); line(130, 430, 590, 430, '#0b1433', 6);
   // The court
   const top = 580;
   poly([-60, H, 780, H, 590, top, 130, top], v(top, H, '#1f5fc4', '#2b74e0', '#2569d1'));
   // The side glass in perspective
   poly([130, top, 130, 430, -60, 760, -60, H], '#bfe6ff1f'); poly([590, top, 590, 430, 780, 760, 780, H], '#bfe6ff1f');
   line(130, 430, -60, 760, '#0b1433', 6); line(590, 430, 780, 760, '#0b1433', 6);
   c.lineWidth = 5;
   poly([130, top, 590, top, 780, H + 10, -60, H + 10], null, '#ffffffd9', 5);
   line(360, top, 360, H, '#ffffffb0', 4);
   const sv = (y) => { const k = (y - top) / (H - top); return [mix(130, -60, k), mix(590, 780, k)] };
   for (const y of [650, 1110]) { const [a, b] = sv(y); line(a, y, b, y, '#ffffffb0', 4) }
   // The net
   const [na, nb] = sv(840); rr(na - 8, 770, 12, 74, 4, '#0b1433'); rr(nb - 4, 770, 12, 74, 4, '#0b1433');
   box(na, 780, nb - na, 60, '#08183755'); for (let x = na; x < nb; x += 16) line(x, 780, x, 840, '#ffffff33', 1.5); for (let y = 780; y <= 840; y += 12) line(na, y, nb, y, '#ffffff33', 1.5);
   rr(na, 774, nb - na, 10, 4, paper);
   glow(360, 760, 520, '#7fa8ff22')
 }

 // The other racquet sports' courts: tennis (a hard court), pickleball (the kitchen by a low net), badminton (an
 // indoor hall, a high net) and table tennis (a table in a hall). Padel keeps courtScenery, with its glass.
 function otherCourt(sport) {
   const rand = seeded(6203), top = 580, indoor = sport === 'badminton' || sport === 'table-tennis';
   if (indoor) {
     box(0, 0, W, H, v(0, 700, '#141a3a', '#242d5c', '#34407a'));
     for (let i = 0; i < 6; i++) { const x = 40 + i * 120; rr(x, 180, 90, 46, 6, ['#ff9738', '#2e9cfb', '#d3ff48', '#ff5a7a', '#76edff', '#ffe282'][i] + '55') }
     for (const x of [120, 360, 600]) { glow(x, 90, 240, '#fff6c844'); rr(x - 60, 80, 120, 14, 6, '#fffdf0cc') }
     box(0, 500, W, 80, '#1b2146');
   } else {
     box(0, 0, W, H, v(0, 640, '#091339', '#18346a', '#3d4a86', '#6a5a91'));
     for (let i = 0; i < 70; i++) dot(rand() * W, rand() * 360, rand() * 1.5 + .5, '#deffff9a');
     for (const x of [70, 650]) { line(x, 560, x, 150, '#0b1433', 9); rr(x - 46, 120, 92, 40, 8, '#0b1433'); for (let i = 0; i < 4; i++) dot(x - 33 + i * 22, 140, 8, '#fffdf0'); glow(x, 140, 300, '#fff6c855') }
     box(0, 470, W, 110, '#1d2a5c'); for (let i = 0; i < 24; i++) box(i * 32, 470, 20, 110, '#ffffff0a')
   }
   const sv = (y) => { const k = (y - top) / (H - top); return [mix(150, -40, k), mix(570, 760, k)] };
   if (sport === 'table-tennis') {
     box(0, top, W, H - top, v(top, H, '#8a4b2e', '#a45f3a', '#7a3f26'));
     // The table, seen from one end, and its net.
     const ty0 = 700, ty1 = 1080, tx = (y) => { const k = (y - ty0) / (ty1 - ty0); return [mix(230, 90, k), mix(490, 630, k)] };
     const [a0, b0] = tx(ty0), [a1, b1] = tx(ty1);
     for (const x of [a1 + 30, b1 - 30]) box(x - 7, ty1, 14, 110, '#0b1433');
     poly([a0, ty0, b0, ty0, b1, ty1, a1, ty1], v(ty0, ty1, '#1d5bbf', '#2467d4'), '#ffffff', 5);
     line(360, ty0, 360, ty1, '#ffffffcc', 3);
     box(a1, ty1, b1 - a1, 16, '#123e86');
     const [na, nb] = tx(880); box(na - 6, 846, nb - na + 12, 34, '#0816377a'); for (let x = na; x < nb; x += 10) line(x, 846, x, 880, '#ffffff40', 1.2); rr(na - 6, 842, nb - na + 12, 6, 2, paper);
     return
   }
   const surface = { tennis: ['#2f6fd0', '#3c8f5a'], pickleball: ['#2a64c8', '#2f9a6b'], badminton: ['#2f8a5a', '#8a4b2e'] }[sport] || ['#2f6fd0', '#3c8f5a'];
   box(0, top, W, H - top, surface[1]);
   poly([-40, H, 760, H, 570, top, 150, top], v(top, H, surface[0], surface[0]));
   poly([150, top, 570, top, 760, H + 10, -40, H + 10], null, '#ffffffd9', 5);
   line(360, top, 360, H, '#ffffffa0', 3);
   const lines = sport === 'pickleball' ? [780, 900] : sport === 'badminton' ? [640, 760, 920, 1180] : [660, 1110];
   for (const y of lines) { const [a, b] = sv(y); line(a, y, b, y, '#ffffffb0', 4) }
   if (sport === 'pickleball') { const [a, b] = sv(780), [c2, d] = sv(900); poly([a, 780, b, 780, d, 900, c2, 900], '#ffffff14') }
   // The net: high for badminton, low for the others.
   const high = sport === 'badminton', ny = 840, nh = high ? 150 : 64;
   const [na, nb] = sv(ny); rr(na - 8, ny - nh - 10, 12, nh + 14, 4, '#0b1433'); rr(nb - 4, ny - nh - 10, 12, nh + 14, 4, '#0b1433');
   box(na, ny - nh, nb - na, nh, '#08183755'); for (let x = na; x < nb; x += 16) line(x, ny - nh, x, ny, '#ffffff33', 1.5); for (let y = ny - nh; y <= ny; y += 12) line(na, y, nb, y, '#ffffff33', 1.5);
   rr(na, ny - nh - 6, nb - na, 10, 4, paper);
   glow(360, 760, 520, '#7fa8ff22')
 }

 // ── The players: a football in a team headband ──
 function boot(x, y, p, side, a = 0) {
   frame(x, y, 1, a); sz(side, 1);
   path('M-31 8 L-29 -1 Q-28 -20 -10 -21 L8 -18 C16 -9 40 -14 40 6 Q42 17 29 18 L-22 18 Q-33 18 -31 8Z', v(-20, 21, p.c2, p.c4, ink), ink, 4);
   rr(-31, 5, 72, 15, 7, paper, ink, 3.5);
   for (let i = 0; i < 4; i++) dot(-20 + i * 17, 22, 3.2, ink);
   end()
 }
 function mitten(x, y, k = 1, a = 0, flip = 1, col) {
   frame(x, y, k, a); sz(flip, 1);
   rr(-18, 9, 35, 22, 7, col ? col.c4 : '#c4d4ea', ink, 3);
   path('M-18 11 C-30 0 -27 -19 -16 -22 Q-10 -28 -4 -23 Q4 -30 10 -23 C21 -24 23 -15 19 -4 C26 -13 35 -2 27 8 Q20 24 3 21 Q-12 20 -18 11Z', col ? v(-24, 23, col.c1, col.c2, col.c4) : v(-24, 23, '#ffffff', '#f4f8ff', '#9aadcf'), ink, 3.4);
   end()
 }
 function pent(x, y, r, a, f) {
   c.beginPath();
   for (let i = 0; i < 5; i++) { const q = a + i * tau / 5 - pi / 2; i ? c.lineTo(x + r * cos(q), y + r * sin(q)) : c.moveTo(x + r * cos(q), y + r * sin(q)) }
   c.closePath(); fill(f)
 }
 // The ball's own panels, turned by spin (a kicked ball rolls; a player's body barely does).
 function panels(spin) {
   save(); c.beginPath(); c.arc(0, 0, 101, 0, tau); c.clip(); rt(spin);
   const spots = [[0, -82, 27], [-78, -34, 23], [78, -34, 23], [-62, 70, 22], [62, 70, 22], [0, 118, 26], [-112, 34, 20], [112, 34, 20]];
   for (const [x, y, r] of spots) { pent(x, y, r, Math.atan2(y, x), '#17223f'); for (let i = 0; i < 5; i++) { const q = Math.atan2(y, x) + i * tau / 5 - pi / 2; line(x + r * cos(q), y + r * sin(q), x + (r + 22) * cos(q), y + (r + 22) * sin(q), '#9fb0c6', 2.4) } }
   end()
 }
 function band(p) {
   path('M-101 -40 Q0 -78 101 -40 L97 -16 Q0 -54 -97 -16Z', v(-70, -16, p.c2, p.c3, p.c4), ink, 4);
   path('M-92 -36 Q0 -70 92 -36', null, '#ffffff66', 3);
   path('M96 -30 Q128 -46 136 -18 Q122 -24 112 -12Z', p.c3, ink, 3);
   path('M96 -22 Q132 -14 128 14 Q116 2 104 0Z', p.c4, ink, 3);
   frame(0, -50, 1, 0); rr(-22, -17, 44, 34, 9, p.accent, ink, 3); text(p.logo, 0, 11, 28, ink, 'Bold'); end()
 }
 function face(p, o) {
   const { look = 0, up = 0, blink = 0, face: f = 'focus' } = o;
   save(); tr(look * 13, up * -8 + 14);
   const happy = f === 'joy', shock = f === 'shock', sad = f === 'oops';
   for (const side of [-1, 1]) {
     const blinked = blink > .82, b = 33 * side;
     oval(50 * side, 24, 14, 7, p === blue ? '#fe99a6a6' : '#e53d37b3');
     if (happy || blinked) { frame(b, 6, 1); path('M-13 3 Q0 -15 13 3', null, ink, 7); end() }
     else {
       const k = shock ? 1.22 : 1;
       oval(b, 3, 18 * k, 23 * k, '#fffef9', ink, 3.3);
       const a = b + look * 6, y = 4 - up * 8;
       oval(a, y, shock ? 6 : 11, shock ? 8 : 16, ink);
       dot(a - 3.3, y - 6, shock ? 2 : 4, '#fff');
       if (!shock) dot(a + 4, y + 5, 1.8, '#80cefd')
     }
     if (!happy) { frame(b, -22 + (shock ? -11 : 0), 1, side * (sad ? .36 : shock ? -.03 : -.38)); line(-15, 0, 16, 0, ink, 7); end() }
   }
   if (shock) oval(0, 42, 12, 15, '#3a1731', ink, 3);
   else if (happy) { path('M-25 35 Q-1 41 25 34 C20 72 -20 73 -25 35Z', '#591939', ink, 4); path('M-14 55 Q0 43 14 55 Q2 65 -14 55Z', '#ff8389'); path('M-21 37 Q-1 41 21 36 L18 42 Q0 46 -19 42Z', paper) }
   else if (sad) path('M-11 46 Q0 39 11 46', null, ink, 5.5);
   else path('M-12 40 Q3 48 17 34', null, ink, 5);
   end()
 }
 function baller(x, y, k, p, o = {}) {
   const { lean = 0, squash = 0, hop = 0, walk = 0, cheer = 0, kick = 0, keeper = false, spin = 0 } = o;
   shadow(x, y + 1, 151 * k, clamp(.98 - hop / 240, .2, 1));
   frame(x, y - hop * k, k); rt(lean * .35);
   boot(-46 - walk * 18, -16 - Math.max(walk * 20, 0), p, -1, -.06 - walk * .3);
   frame(46 + kick * 40, -16 - kick * 70, 1, kick * -.9); boot(0, 0, p, 1, .06 + walk * .3); end();
   tr(0, -114 + 90 * squash); rt(lean * .65); sz(1 + squash * .62, 1 - squash);
   dot(0, 0, 103, rad(-33, -54, 168, '#ffffff', '#f3f6fa', '#d4dce7', '#a3b0c2', '#7c8aa1'), ink, 4);
   panels(spin);
   dot(0, 0, 103, null, ink, 4);
   path('M-75 55 Q-9 118 65 60 Q-3 137 -75 55Z', '#07163b1c');
   face(p, o);
   band(p);
   for (const side of [-1, 1]) mitten(side * (109 + 4 * cheer), 44 - cheer * 116, .84, side * (.46 + cheer * .49), side, keeper ? p : null);
   end()
 }
 // A padel ball, felt with its white seam.
 function felt(spin) {
   save(); c.beginPath(); c.arc(0, 0, 101, 0, tau); c.clip(); rt(spin);
   for (const q of [-1, 1]) { save(); sz(q, 1); path('M60 -95 C-5 -45 -5 45 60 95', null, '#fffdf2', 12); path('M60 -95 C-5 -45 -5 45 60 95', null, '#d9e7a8', 3); end() }
   end()
 }
 function racket(x, y, k, a, p) {
   frame(x, y, k, a);
   rr(-8, -10, 16, 60, 6, '#19274b', ink, 3);
   for (let i = 0; i < 5; i++) line(-7, -2 + i * 10, 7, 2 + i * 10, '#7894af', 2);
   oval(0, -62, 44, 54, v(-116, -8, p.c2, p.c3, p.c4), ink, 4);
   oval(0, -62, 36, 46, null, '#ffffff66', 2.5);
   for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j < 7) dot(i * 12, -62 + j * 14, 3.4, '#0816376e');
   end()
 }
 // Each sport's ball as the body: padel's and tennis's felt, pickleball's holes, the ping-pong ball's shine, and
 // the shuttlecock's cork with its feathers behind as a crown (its band is the team headband, as a real shuttle's is).
 const BODY = {
   padel: ['#fbffb0', '#ecf96a', '#d3ea3a', '#a8c41f', '#7e9614'],
   tennis: ['#fbffa0', '#eeff4d', '#d8f02a', '#aacb14', '#7f9c0c'],
   pickleball: ['#fff7a8', '#ffe85a', '#f5cf2a', '#d7a916', '#a98010'],
   'table-tennis': ['#ffffff', '#fbfbf7', '#eceee6', '#c9cec6', '#9aa19a'],
   badminton: ['#ffffff', '#fffaf0', '#f1e6cf', '#d9c6a0', '#a8916a'],
 };
 function surface(sport, spin) {
   if (sport === 'padel' || sport === 'tennis') return felt(spin);
   save(); c.beginPath(); c.arc(0, 0, 101, 0, tau); c.clip(); rt(spin);
   if (sport === 'pickleball') { for (let i = 0; i < 26; i++) { const q = i * 2.4, r = 30 + (i % 3) * 24; dot(r * cos(q), r * sin(q) - 10, 9, '#9a6f0c66', '#7a580a55', 2) } }
   else if (sport === 'table-tennis') { oval(-44, -52, 30, 18, '#ffffffcc'); star(58, 58, 14, '#ff9738', .2) }
   else { for (let i = -3; i <= 3; i++) line(i * 26, -101, i * 30, -70, '#d9c6a0', 3) }
   end()
 }
 function feathers() {
   for (let i = -4; i <= 4; i++) { save(); rt(i * .16); path('M-12 -82 L-20 -196 Q0 -208 20 -196 L12 -82Z', v(-206, -82, '#ffffff', '#f4f6fb', '#d9dfe9'), ink, 3); line(0, -90, 0, -194, '#c8d0dc', 2); end() }
 }
 function racketFor(sport, p) {
   if (sport === 'padel') return racket(0, -10, .95, 0, p);
   if (sport === 'tennis') { rr(-7, -10, 14, 78, 6, '#19274b', ink, 3); oval(0, -74, 40, 58, null, p.c3, 7); oval(0, -74, 40, 58, null, ink, 2); save(); c.beginPath(); c.ellipse(0, -74, 36, 54, 0, 0, tau); c.clip(); for (let i = -4; i <= 4; i++) { line(i * 9, -130, i * 9, -18, '#ffffffb0', 1.6); line(-40, -74 + i * 12, 40, -74 + i * 12, '#ffffffb0', 1.6) } end(); return }
   if (sport === 'badminton') { rr(-6, -10, 12, 46, 5, '#19274b', ink, 3); line(0, -10, 0, -70, '#c8d0dc', 4); oval(0, -104, 26, 34, null, p.c3, 5); save(); c.beginPath(); c.ellipse(0, -104, 23, 31, 0, 0, tau); c.clip(); for (let i = -3; i <= 3; i++) { line(i * 7, -140, i * 7, -70, '#ffffffb0', 1.3); line(-26, -104 + i * 9, 26, -104 + i * 9, '#ffffffb0', 1.3) } end(); return }
   if (sport === 'pickleball') { rr(-8, -10, 16, 52, 6, '#19274b', ink, 3); rr(-38, -112, 76, 96, 30, v(-112, -16, p.c2, p.c3, p.c4), ink, 4); rr(-30, -104, 60, 80, 24, null, '#ffffff55', 2.5); return }
   // Table tennis: a round bat, red rubber on wood.
   rr(-8, -10, 16, 46, 6, '#c98a4a', ink, 3); dot(0, -50, 38, v(-88, -12, '#ff6b5e', '#d8342a'), ink, 4); dot(0, -50, 30, null, '#ffffff44', 2)
 }
 function smallBall(sport, x, y, r) {
   if (sport === 'padel' || sport === 'tennis') return feltBall(x, y, r);
   frame(x, y, r / 20);
   if (sport === 'badminton') { poly([-12, -4, 12, -4, 22, -34, -22, -34], '#ffffffee', ink, 1.6); dot(0, 2, 9, '#fffaf0', ink, 1.6); end(); return }
   dot(0, 0, 20, sport === 'pickleball' ? rad(-7, -9, 30, '#fff7a8', '#ffe85a', '#d7a916') : rad(-7, -9, 30, '#ffffff', '#f2f2ee', '#c9cec6'), ink, 1.8);
   if (sport === 'pickleball') for (const [a, b] of [[-7, -5], [6, -7], [0, 6], [-9, 7], [9, 5]]) dot(a, b, 3, '#9a6f0c88');
   end()
 }
 function paddler(x, y, k, p, o = {}) {
   const { lean = 0, hop = 0, walk = 0, cheer = 0, swing = 0, spin = 0 } = o;
   shadow(x, y + 1, 151 * k, clamp(.98 - hop / 240, .2, 1));
   frame(x, y - hop * k, k); rt(lean * .35);
   for (const side of [-1, 1]) boot(side * 46 + walk * side * 18, -16 - Math.max(-walk * side * 20, 0), p, side, .06 * side + walk * .3);
   tr(0, -114); rt(lean * .65);
   const sp = match.sport in BODY ? match.sport : 'padel';
   if (sp === 'badminton') feathers();
   dot(0, 0, 103, rad(-33, -54, 168, ...BODY[sp]), ink, 4);
   surface(sp, spin);
   dot(0, 0, 103, null, ink, 4);
   path('M-75 55 Q-9 118 65 60 Q-3 137 -75 55Z', '#4a5a0f22');
   face(p, o);
   band(p);
   // The racket hand swings across; the other hand is free.
   const sw = swing * 1.9 - .5;
   frame(118 - cheer * 10, 30 - cheer * 120, 1, sw); racketFor(sp, p); mitten(0, 0, .84, .4, 1); end();
   mitten(-(109 + 4 * cheer), 44 - cheer * 116, .84, -(.46 + cheer * .49), -1);
   end()
 }
 function feltBall(x, y, r) {
   frame(x, y, r / 20);
   dot(0, 0, 20, rad(-7, -9, 30, '#fbffb0', '#e3f24a', '#a8c41f'), ink, 1.8);
   path('M8 -18 C-3 -8 -3 8 8 18', null, '#fffdf2', 2.5); path('M-8 -18 C3 -8 3 8 -8 18', null, '#fffdf2', 2.5);
   end()
 }
 function player(x, y, k, p, o) { match.sport === 'football' || !match.sport ? baller(x, y, k, p, o) : paddler(x, y, k, p, o) }
 function kickBall(x, y, r, spin = 0) {
   frame(x, y, r / 20, spin);
   dot(0, 0, 20, rad(-7, -9, 30, '#ffffff', '#e3e9f1', '#9aa7b8'), ink, 1.8);
   pent(0, 0, 7, 0, '#17223f');
   for (let i = 0; i < 5; i++) { const q = i * tau / 5 - pi / 2; pent(15 * cos(q), 15 * sin(q), 5, q, '#17223f') }
   end()
 }
 function goalFrame(x, y, k, bulge = 0, side = 0) {
   frame(x, y, k);
   for (let i = 0; i <= 10; i++) { const gx = -150 + i * 30; line(gx, -110, gx + (gx > 0 ? 18 : -18) * .3 + side * bulge * 30 * (1 - Math.abs(gx) / 150), -16 + bulge * 18, '#ffffff66', 2) }
   for (let j = 0; j <= 5; j++) { const gy = -110 + j * 19; path(`M-150 ${gy} Q${side * bulge * 60} ${gy + bulge * 26} 150 ${gy}`, null, '#ffffff66', 2) }
   rr(-160, -122, 14, 122, 5, paper, ink, 3); rr(146, -122, 14, 122, 5, paper, ink, 3); rr(-160, -128, 320, 14, 6, paper, ink, 3);
   end()
 }

 // ── The furniture of a Mini, as film.js has it ──
 const grounds = [];
 { const layer = makeCanvas(W, H); c = layer.getContext('2d'); setup(); const sp = first.sport || 'football'; sp === 'football' ? scenery() : sp === 'padel' ? courtScenery() : otherCourt(sp); grounds.push(layer) }
 c = ctx; setup();
 const bg = () => c.drawImage(grounds[0], 0, 0, W, H);
 function camera(x, y, zoom = 1, a = 0) { save(); tr(360, 640); rt(a); sz(zoom); tr(-x, -y) }
 function hdr() {
   box(0, 0, 720, 122, v(0, 122, '#0207218a', '#03062700'));
   frame(33, 40, 1); text('TapTurf', 0, 36, 38, paper, 'Bold', 'left'); frame(161, 0, 1); c.transform(1, 0, -.18, 1, 0, 0);
   rr(0, 4, 98, 36, 7, lime); text('MINIS', 49, 32, 29, ink, 'Narrow'); end(); end();
   text(match.sportLine || '', 687, 55, 19, paper, 'Sans', 'right', 321);
   if (match.sample) { frame(687, 70, 1); rr(-118, 0, 118, 32, 8, '#ffd24a', ink, 2.5); text('SAMPLE', -59, 24, 21, ink, 'Sport'); end() }
 }
 function foot(rest) { text([match.kindLine, rest].filter(Boolean).join('   /   '), 360, 1252, 17, '#ecf8ffdc', 'Sans', 'center', 600) }
 // The score strip: both teams, the score and when.
 function bug(sc, when) {
   frame(360, 1158, 1);
   rr(-323, -50, 646, 109, 25, '#071429', '#8fbad752', 2);
   rr(-311, -39, 92, 87, 17, v(-40, 52, '#308cff', '#1640cc')); text('A', -265, 22, 48, paper, 'Sport');
   rr(219, -39, 92, 87, 17, v(-40, 52, '#ff8a3d', '#d0331b')); text('B', 265, 22, 48, paper, 'Sport');
   text(match.home, -207, 10, 22, paper, 'Sans', 'left', 128); text(match.away, 207, 10, 22, paper, 'Sans', 'right', 128);
   text(`${sc.a} - ${sc.b}`, 0, 22, 54, paper, 'Narrow', 'center', 120);
   if (when) text(when, 0, 46, 20, lime, 'Sans', 'center', 160);
   end();
   foot('ANIMATED FROM THE SCOREBOARD')
 }
 // The racquet strip: games in this set in the middle, sets under them.
 function setBug(m) {
   frame(360, 1158, 1);
   rr(-323, -50, 646, 109, 25, '#071429', '#8fbad752', 2);
   rr(-311, -39, 92, 87, 17, v(-40, 52, '#308cff', '#1640cc')); text('A', -265, 22, 48, paper, 'Sport');
   rr(219, -39, 92, 87, 17, v(-40, 52, '#ff8a3d', '#d0331b')); text('B', 265, 22, 48, paper, 'Sport');
   text(match.home, -207, 10, 22, paper, 'Sans', 'left', 128); text(match.away, 207, 10, 22, paper, 'Sans', 'right', 128);
   text(`${m.after.a} - ${m.after.b}`, 0, 18, 50, paper, 'Narrow', 'center', 120);
   const unit = m.unit || 'SET';
   text(`${unit} ${m.set}  ·  ${unit}S ${m.sets.a}-${m.sets.b}`, 0, 46, 18, lime, 'Sans', 'center', 220);
   end();
   foot('ANIMATED FROM THE SCOREBOARD')
 }
 function bigWord(word, col, at, y = 330, size = 190) {
   const q = pop(at, .5); if (q <= 0) return;
   frame(360, y, q, -.06);
   text(word, 0, 12, size, ink, 'Sport', 'center', 640, ink, 18);
   text(word, 0, 0, size, col, 'Sport', 'center', 640, ink, 8); end()
 }
 function burst(x, y, q, r = 200) {
   if (q <= 0 || q >= 1) return;
   const rand = seeded(7312); frame(x, y); alpha(1 - q * q);
   for (let i = 0; i < 18; i++) { save(); rt(i * tau / 18 + q * .07); const z = (r * (.42 + rand() * .62)) * out(q); poly([-7, z * .82, 0, z * 1.32, 8, z * .82, 0, z * .38], i % 2 ? lime : paper); end() }
   star(0, 0, (1 - q) * r * .55, paper, .15); end()
 }
 function confetti(at) {
   if (t < at) return; const rand = seeded(991);
   for (let i = 0; i < 70; i++) { const x = rand() * W, sp = 180 + rand() * 260, y = -40 + ((t - at) * sp + rand() * 900) % 1340; frame(x, y, 1, t * 3 + i); rr(-6, -3, 12, 6, 2, [lime, paper, '#ff9738', '#2e9cfb', '#ff5a7a'][i % 5]); end() }
 }
 function transition(at) {
   if (Math.abs(t - at) > .115) return;
   const x = mix(-400, 1180, u(at - .115, at + .115));
   frame(x, 640, 1, .18); box(-158, -800, 316, 1600, ink); box(-126, -800, 225, 1600, lime); box(127, -800, 17, 1600, paper); end()
 }
 function ribbon(str, y, col = lime, size = 34) {
   const q = s(0, .3); frame(360, y + (1 - q) * 40, 1, -.03); alpha(q); c.transform(1, 0, -.16, 1, 0, 0);
   rr(-300, -34, 600, 62, 10, col, ink, 4); text(str, 0, 11, size, ink, 'Sport', 'center', 572); end()
 }

 // ── The scenes ──
 function title(m) {
   bg(); const a = pop(.15), b = pop(.35);
   if (a > 0) player(200, 1000, .95 * a, blue, { look: .5, lean: .05, blink: sin(t * 3) });
   if (b > 0) player(520, 1000, .95 * b, red, { look: -.5, lean: -.05 });
   frame(360, 300 + (1 - s(0, .4)) * 30, 1, -.04); alpha(s(0, .3));
   text(m.sportName.toUpperCase(), 0, -120, 34, lime, 'Sport', 'center', 600);
   text(match.home.toUpperCase(), 0, -30, 74, paper, 'Sport', 'center', 620, ink, 8);
   text('V', 0, 40, 44, lime, 'Sport');
   text(match.away.toUpperCase(), 0, 120, 74, paper, 'Sport', 'center', 620, ink, 8);
   end();
   if (m.title) text(m.title, 360, 520, 24, '#ffffffcc', 'Sans', 'center', 600);
   foot('')
 }
 function goal(m) {
   bg();
   const left = m.aim < 0, p = P(m.side), keeperP = P(m.side === 'a' ? 'b' : 'a');
   const kickAt = 1.0, inAt = 1.55, cut = 2.35;
   if (t < cut) {
     camera(360, mix(760, 700, s(0, inAt)), mix(1, 1.08, s(0, inAt)));
     const bulge = s(inAt, inAt + .2) * (1 - s(inAt + .4, inAt + 1));
     goalFrame(360, 700, 1.1, bulge, left ? -1 : 1);
     // The keeper dives the other way.
     const dive = s(kickAt + .05, inAt + .1);
     baller(360 + (left ? 1 : -1) * 150 * dive, 700 - 20 * sin(pi * dive), .45, keeperP, { keeper: true, lean: (left ? 1 : -1) * dive * 1.2, face: t > inAt ? 'shock' : 'focus', look: left ? -1 : 1 });
     // The ball: rests, is kicked, flies into the net.
     const fly = s(kickAt, inAt), bx = t < kickAt ? 330 : mix(330, 360 + (left ? -110 : 110), fly), by = t < kickAt ? 1000 : mix(1000, 640, fly) - 140 * sin(pi * fly);
     kickBall(bx, by, mix(26, 13, fly), t * 14);
     // The striker runs in and kicks.
     const run = s(0, kickAt);
     baller(mix(140, 270, run), mix(1120, 1040, run), .82, p, { walk: sin(t * 16) * (1 - u(kickAt - .1, kickAt)), kick: pop(kickAt - .12, .25) * (1 - s(kickAt + .3, kickAt + .6)), lean: .2 * run, look: .4, up: .5 });
     end();
     burst(360 + (left ? -110 : 110), 600, u(inAt, inAt + .6), 120);
     bigWord('GOAL!', lime, inAt + .05, 330);
   } else {
     // The scorer's celebration, close.
     box(0, 0, W, H, v(0, H, '#14295f', '#3a3c86', '#7a4c93'));
     for (let j = 0; j < 30; j++) { save(); tr(360, 760); rt(j * tau / 30 + t * .2); poly([-6, 1200, 0, 240, 6, 1200], j % 2 ? '#bdffeb40' : '#ffffff30'); end() }
     const hop = 40 * Math.abs(sin((t - cut) * 7));
     baller(360, 990, 1.25, p, { face: 'joy', cheer: 1, hop });
     confetti(cut);
     ribbon(m.line.toUpperCase() + (m.when ? '  ' + m.when : ''), 330, lime, 34)
   }
   bug(t < inAt + .1 ? m.before : m.after, m.when)
 }
 function card(m) {
   bg(); box(0, 0, W, H, '#0816374d');
   const p = P(m.side), yellow = m.color === 'yellow';
   baller(360, 1030, 1.05, p, { face: 'oops', look: .3, up: -.2, lean: -.04 });
   const q = pop(.25, .5);
   frame(500, 520 - (1 - q) * 200, q, .18 + .05 * sin(t * 4));
   rr(-80, -120, 160, 230, 18, yellow ? v(-120, 110, '#fff27a', '#ffd21f') : v(-120, 110, '#ff6b6b', '#d81f2a'), ink, 6);
   path('M-60 -95 L-20 -95', null, '#ffffff99', 6); end();
   ribbon(m.line.toUpperCase() + (m.when ? '  ' + m.when : ''), 330, yellow ? '#ffd24a' : '#ff6b6b', 32);
   bug(m.after, m.when)
 }
 function period(m) {
   bg(); box(0, 0, W, H, '#08163766');
   baller(220, 1040, .8, blue, { look: .4, blink: sin(t * 2.4) });
   baller(500, 1040, .8, red, { look: -.4 });
   frame(360, 400, pop(.1, .45), -.04);
   text(m.line.toUpperCase(), 0, 0, 96, paper, 'Sport', 'center', 640, ink, 8);
   text(`${m.after.a}  -  ${m.after.b}`, 0, 120, 110, lime, 'Narrow', 'center', 400, ink, 6); end();
   foot('')
 }
 function result(m) {
   bg(); box(0, 0, W, H, '#0816374d');
   const w = m.winner;
   if (w) { player(360, 1060, 1.15, P(w), { face: 'joy', cheer: 1, hop: 30 * Math.abs(sin(t * 6)) }); confetti(.4) }
   else { player(220, 1050, .85, blue, { face: 'joy', cheer: .6 }); player(500, 1050, .85, red, { face: 'joy', cheer: .6 }) }
   frame(360, 330, pop(.1, .5), -.04);
   text(m.kicker || 'FULL TIME', 0, -110, 46, lime, 'Sport', 'center', 600);
   text(m.final || `${m.after.a}  -  ${m.after.b}`, 0, 40, m.final ? 110 : 150, paper, 'Narrow', 'center', 600, ink, 8);
   end();
   text(match.home + '   v   ' + match.away, 360, 470, 30, '#ffffffdd', 'Sans', 'center', 640);
   if (m.resultText) ribbon(m.resultText.toUpperCase(), 600, lime, 30);
   foot('')
 }
 // One game: a short rally, the winner's shot past the other side. A break of serve gets its word.
 function rally(m) {
   bg();
   const w = m.side, near = blue, far = red;
   const hits = [.12, .55, .98], winAt = 1.0, endAt = 1.35;
   // The ball between the near side (team a) and the far side (team b); the last shot is the winner's.
   const nearXY = [360 + 60 * sin(t * 3), 1000], farXY = [360 - 50 * sin(t * 2.4), 640];
   let bx, by, r;
   const seg = (a, b, from, to, peak) => { const q = s(a, b); bx = mix(from[0], to[0], q); by = mix(from[1], to[1], q) - peak * sin(pi * q); r = mix(from === nearXY ? 22 : 13, to === nearXY ? 22 : 13, q) };
   const starter = w === 'a' ? farXY : nearXY, other = starter === nearXY ? farXY : nearXY;
   if (t < hits[1]) seg(hits[0], hits[1], other, starter, 160);
   else if (t < hits[2]) seg(hits[1], hits[2], starter, other, 160);
   else { const q = s(winAt, endAt), from = w === 'a' ? nearXY : farXY, dir = w === 'a' ? -1 : 1; bx = mix(from[0], from[0] + 180 * (m.aim || 1), q); by = mix(from[1], from[1] + dir * 480, q) - 90 * sin(pi * q); r = mix(w === 'a' ? 22 : 13, w === 'a' ? 10 : 26, q) }
   const swingAt = (side) => Math.max(...hits.map((h, i) => ((i % 2 === 0) === (side === (w === 'a' ? 'b' : 'a')) ? 0 : pop(h - .1, .25) * (1 - s(h + .15, h + .35)))));
   const lostFace = t > endAt - .1 ? 'shock' : 'focus';
   paddler(farXY[0], farXY[1], .5, far, { swing: swingAt('b'), face: w === 'b' && t > endAt ? 'joy' : w === 'a' ? lostFace : 'focus', look: .2 });
   smallBall(match.sport, bx, by, r);
   paddler(nearXY[0], nearXY[1], .92, near, { swing: swingAt('a'), face: w === 'a' && t > endAt ? 'joy' : w === 'b' ? lostFace : 'focus', look: -.2, up: .4 });
   if (m.brk) bigWord('BREAK!', lime, endAt, 330, 170);
   else if (t > endAt) ribbon(m.line.toUpperCase(), 330, lime, 30);
   setBug(t < endAt ? { ...m, after: m.before } : m)
 }
 // The run of a game: quick exchanges while the strip climbs through the scores the board saved, point by point.
 function run(m) {
   bg();
   const seq = m.seq || [], i = Math.min(seq.length - 1, Math.floor(u(.2, (m.len || 2.6) - .3) * seq.length)), now = seq[Math.max(0, i)] || m.after;
   const q = (t * 2.2) % 1, toFar = Math.floor(t * 2.2) % 2 === 0;
   const nearXY = [360 + 70 * sin(t * 5), 1000], farXY = [360 - 60 * sin(t * 4), 640], a = toFar ? nearXY : farXY, b = toFar ? farXY : nearXY;
   paddler(farXY[0], farXY[1], .5, red, { swing: toFar ? 0 : pop(.0, .2), look: .2 });
   smallBall(match.sport, mix(a[0], b[0], q), mix(a[1], b[1], q) - 150 * sin(pi * q), mix(toFar ? 22 : 13, toFar ? 13 : 22, q));
   paddler(nearXY[0], nearXY[1], .92, blue, { swing: toFar ? pop(.0, .2) : 0, look: -.2, up: .4 });
   frame(360, 300, pop(.05, .4), -.04); text(`${m.unit || 'GAME'} ${m.set}`, 0, 0, 110, paper, 'Sport', 'center', 600, ink, 8); end();
   setBug({ ...m, after: now })
 }
 // A set won: the winners' celebration, the set's games.
 function setWon(m) {
   box(0, 0, W, H, v(0, H, '#14295f', '#3a3c86', '#7a4c93'));
   for (let j = 0; j < 30; j++) { save(); tr(360, 760); rt(j * tau / 30 + t * .2); poly([-6, 1200, 0, 240, 6, 1200], j % 2 ? '#bdffeb40' : '#ffffff30'); end() }
   paddler(360, 1000, 1.2, P(m.side), { face: 'joy', cheer: 1, hop: 36 * Math.abs(sin(t * 7)) });
   confetti(.2);
   frame(360, 300, pop(.1, .5), -.05); text(`${m.unit || 'SET'} ${m.set}`, 0, 0, 150, lime, 'Sport', 'center', 600, ink, 10); end();
   ribbon(m.line.toUpperCase(), 470, paper, 30);
   setBug(m)
 }
 function outro() {
   box(0, 0, W, H, v(0, H, '#081837', '#14295f'));
   frame(360, 560, pop(.05, .5)); text('TapTurf', 0, 0, 110, paper, 'Bold'); frame(0, 40, 1); c.transform(1, 0, -.18, 1, 0, 0); rr(-80, 0, 160, 54, 10, lime); text('MINIS', 0, 42, 44, ink, 'Narrow'); end(); end();
   text('Score your own match on TapTurf', 360, 800, 32, paper, 'Sans', 'center', 620);
   text('Animated from the live scoreboard', 360, 850, 26, '#aec5df', 'Sans', 'center', 620);
   if (match.sample) text('A sample match, made up to show how it looks', 360, 900, 22, '#ffd24a', 'Sans', 'center', 620)
 }
 const scenes = { title, goal, card, period, result, outro, rally, setWon, run };
 function step(kind, time, m, o = {}) {
   match = { ...match, ...m.match };
   save(); setup(); t = time;
   scenes[kind](kind === 'run' ? { ...m, len: o.len } : m);
   if (kind !== 'outro') hdr();
   if (o.wipeIn) transition(0);
   if (o.wipeOut) transition(o.len || 0);
   end()
 }
 return { step };
}

export { studio as boardStudio };
