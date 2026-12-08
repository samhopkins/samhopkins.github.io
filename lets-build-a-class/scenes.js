/* scenes.js — "Let's Build a Class": animated pixel-art lecture hall, exposed as window.Scenes.
   Classic script, no assets. Everything is integer fillRect on a 256x120 canvas, stepped at ~8 fps. */
(function () {
  'use strict';
  var W = 256, H = 120, g = null;
  var C = {
    ink: '#2a1f3d', board: '#2c5f51', chalk: '#f7f3e3', white: '#fffaf0', pad: '#ffe680', lilac: '#cdbcff',
    pink: '#ff6f9c', sun: '#ffc93c', mint: '#6fdcaa', sky: '#8ecbff', red: '#ef4b4b', wood: '#b0703a',
    wood2: '#7d4a22', tan: '#d99a6c', coral: '#ff8a5c', wall: '#b9c0fb', wall2: '#a0a9f0',
    floor: '#8270b8', floor2: '#6f5ea6', pant: '#4a4380'
  };
  var SKIN = ['#ffe0c2', '#f5c9a0', '#d99a6c', '#a86a45', '#8b5a3c'];
  var HAIR = ['#3a2a4d', '#3a2a4d', '#5a3520', '#5a3520', '#8a4a24', '#ffc93c', '#c9482b', '#ff6f9c', '#8ecbff', '#f7f3e3'];
  var SHIRT = [C.pink, C.sun, C.sky, C.red, C.white, C.lilac, C.board];
  var ROWY = [27, 46, 65];            // head-top y of each bench row, back to front
  var FLOOR = 92;

  // ---- deterministic randomness ----
  function rng(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(n, rnd) {
    var a = [], i, j, t;
    for (i = 0; i < n; i++) a[i] = i;
    for (i = n - 1; i > 0; i--) { j = rnd() * (i + 1) | 0; t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // ---- primitives ----
  function r(x, y, w, h, c) { if (w > 0 && h > 0) { g.fillStyle = c; g.fillRect(x, y, w, h); } }
  function ob(x, y, w, h, c) { r(x, y, w, h, C.ink); r(x + 1, y + 1, w - 2, h - 2, c); }           // outlined box
  function rb(x, y, w, h, c) { r(x + 1, y, w - 2, h, C.ink); r(x, y + 1, w, h - 2, C.ink); r(x + 1, y + 1, w - 2, h - 2, c); }
  function rr(x, y, w, h, c) {                                                                      // rounder box
    r(x + 2, y, w - 4, h, C.ink); r(x + 1, y + 1, w - 2, h - 2, C.ink); r(x, y + 2, w, h - 4, C.ink);
    r(x + 2, y + 1, w - 4, h - 2, c); r(x + 1, y + 2, w - 2, h - 4, c);
  }
  function ln(x0, y0, x1, y1, c) {                                                                  // 1px stepped line
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy, e2;
    g.fillStyle = c;
    for (;;) {
      g.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }

  // ---- 3x5 bitmap font, a few glyphs wider (rows concatenated; glyph width = length / 5) ----
  var FONT = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', G: '011100101101011', H: '101101111101101',
    I: '111010010010111', L: '100100100100111', M: '1000111011101011000110001', N: '10011101101110011001',
    O: '010101101101010', P: '110101110100100', Q: '01101001100110100101', S: '011100010001110',
    T: '111010010010010', U: '101101101101111', W: '1000110001101011010101010', X: '101101010101101',
    Z: '1111100010001000100011111', z: '00001111001001001111', '0': '111101101101111', '1': '010110010010111',
    '?': '110001010000010', '!': '11101', '>': '100010001010100', ' ': '0000000000'
  };
  function text(x, y, s, c) {
    var i, k, gl, w;
    g.fillStyle = c;
    for (i = 0; i < s.length; i++) {
      gl = FONT[s[i]] || ''; w = gl.length / 5;
      for (k = 0; k < gl.length; k++) if (gl[k] === '1') g.fillRect(x + k % w, y + (k / w | 0), 1, 1);
      x += w + 1;
    }
  }
  function tw(s) { var i, w = 0; for (i = 0; i < s.length; i++) w += (FONT[s[i]] || '').length / 5 + 1; return w - 1; }
  function otext(x, y, s, c, o) {                                    // text with a 1px outline (ink by default)
    for (var i = 0; i < 9; i++) if (i !== 4) text(x + i % 3 - 1, y + (i / 3 | 0) - 1, s, o || C.ink);
    text(x, y, s, c);
  }

  // ---- cast ----
  function person(rnd) {
    return {
      skin: SKIN[rnd() * 5 | 0], hair: HAIR[rnd() * HAIR.length | 0], style: rnd() * 9 | 0,
      shirt: SHIRT[rnd() * SHIRT.length | 0], hat: SHIRT[rnd() * SHIRT.length | 0], acc: rnd() * 7 | 0, ph: rnd() * 97 | 0
    };
  }
  var CAST = (function () { var rnd = rng(101), a = [], i; for (i = 0; i < 36; i++) a.push(person(rnd)); return a; })();
  var TAS = (function () {           // TAS[0] is the head TA (also drawn by Scenes.face)
    var rnd = rng(404), a = [
      { skin: SKIN[1], hair: HAIR[0], style: 3, acc: 0, ph: 5 },
      { skin: SKIN[3], hair: '#5a3520', style: 5, acc: 3, ph: 20 }
    ], i;
    for (i = 0; i < 4; i++) a.push(person(rnd));
    return a;
  })();

  // hair that sticks out behind the head: drawn before body and head
  function backHair(x, y, k, low) {
    var h = k.hair, s = k.style;
    if (s === 2 && !low) rb(x - 1, y + 2, 13, 11, h);                                   // long
    if (s === 3) { rb(x - 2, y - 1, 5, 5, h); rb(x + 8, y - 1, 5, 5, h); }              // buns
    if (s === 4) rb(x + 3, y - 3, 5, 5, h);                                             // top knot
    if (s === 5) rr(x - 2, y - 3, 15, 12, h);                                           // big curls
    if (s === 7) rb(x + 3, y - 3, 5, 5, C.white);                                       // beanie pompom
    if (s === 8) { rb(x - 3, y + 4, 4, 8, h); rb(x + 10, y + 4, 4, 8, h); }             // pigtails
  }
  // 11x10 chibi head. e: 'o' open, '.' blink, '-' closed, '>' angry.  m: s D O o -
  function head(x, y, k, e, m, look) {
    var h = k.hair, s = k.style, I = C.ink, a = x + 3 + (look || 0), b = a + 4, c = s === 7 ? k.hat : h;
    rr(x, y, 11, 10, k.skin);
    r(x + 2, y + 1, 7, 1, c); r(x + 1, y + 2, 9, 2, c);
    if (s === 0 || s === 3) r(x + 5, y + 3, 1, 1, k.skin);
    if (s === 1 || s === 4) { r(x + 1, y + 4, 3, 1, h); r(x + 1, y + 5, 1, 1, h); }
    if (s === 2 || s === 5 || s === 8) { r(x + 1, y + 4, 1, 2, h); r(x + 9, y + 4, 1, 2, h); }
    if (s === 6) r(x + 1, y + 4, 9, 1, h);
    if (s === 7) { r(x + 1, y + 3, 9, 1, C.white); r(x + 1, y + 4, 1, 1, h); r(x + 9, y + 4, 1, 1, h); }
    if (k.acc === 1 && s !== 7) { c = h === C.pink ? C.sun : C.pink; r(x + 1, y, 2, 2, c); r(x + 4, y, 2, 2, c); r(x + 3, y, 1, 2, I); }
    if (e === '-') { r(a - 1, y + 6, 2, 1, I); r(b, y + 6, 2, 1, I); }
    else if (e === '.') { r(a, y + 6, 1, 1, I); r(b, y + 6, 1, 1, I); }
    else {
      r(a, y + 5, 1, 2, I); r(b, y + 5, 1, 2, I);
      if (e === '>') { r(a - 1, y + 4, 1, 1, I); r(b + 1, y + 4, 1, 1, I); }
      else if (k.acc === 0) {                            // glasses: sky lenses either side of each eye, ink bridge
        r(a - 1, y + 5, 1, 2, C.sky); r(a + 1, y + 5, 1, 2, C.sky); r(b - 1, y + 5, 1, 2, C.sky); r(b + 1, y + 5, 1, 2, C.sky);
        r(a + 2, y + 5, 1, 1, I);
      }
    }
    c = e === '>' ? C.red : C.pink; r(a - 1, y + 7, 1, 1, c); r(b + 1, y + 7, 1, 1, c);
    if (m === 's') { r(x + 4, y + 7, 1, 1, I); r(x + 5, y + 8, 1, 1, I); r(x + 6, y + 7, 1, 1, I); }
    else if (m === 'D') { r(x + 4, y + 7, 3, 1, I); r(x + 5, y + 8, 1, 1, C.red); }
    else if (m === 'O') { r(x + 4, y + 7, 3, 2, I); r(x + 5, y + 8, 1, 1, C.red); }
    else if (m === 'o') r(x + 5, y + 7, 1, 2, I);
    else if (m === '-') r(x + 4, y + 7, 3, 1, I);
  }
  // seated student bust; dy = desk-top y (the desk is drawn afterwards and hides the body's bottom)
  function kid(cx, y, k, e, m, dy) {
    var x = cx - 5;
    backHair(x, y, k);
    r(x + 1, y + 9, 9, dy - y - 9, C.ink); r(x + 2, y + 10, 7, dy - y - 10, k.shirt);
    head(x, y, k, e, m, 0);
  }
  function sleeper(cx, dy, k, b) {                       // head down on the desk, drawn over the desk top
    var x = cx - 5, y = dy - 8 + b;
    rb(x - 3, dy - 2, 17, 4, k.shirt);
    backHair(x, y, k, 1);
    head(x, y, k, '-', k.ph % 2 ? 'o' : '', 0);
  }
  function raisedHand(cx, y, k, f, fist) {
    ob(cx + 5, y - 2 + fist * 3, 3, 13 - fist * 3, k.skin); r(cx + 6, y + 7, 1, 3, k.shirt);
    rb(cx + 4 + (fist ? 0 : (f >> 1) & 1), y - 6 + fist * 4, 5, 5, k.skin);
  }
  function picket(cx, y, txt, k) {
    var w = tw(txt) + 4, x = cx - (w >> 1);
    r(cx + 6, y - 2, 1, 12, C.ink); rb(cx + 5, y + 6, 3, 3, k.skin);
    ob(x, y - 10, w, 9, C.white); text(x + 2, y - 8, txt, txt === 'BOO!' ? C.red : C.ink);
  }
  function sparkle(x, y, a) {                            // generic four-point sparkle; a = 1 small, 2 full, 3 glinting
    r(x - 2, y, 5, 1, C.coral); r(x, y - 2, 1, 5, C.coral);
    if (a > 1) { r(x - 3, y, 7, 1, C.coral); r(x, y - 3, 1, 7, C.coral); r(x - 1, y - 1, 3, 3, C.coral); }
    if (a > 2) {
      r(x - 4, y, 9, 1, C.coral); r(x, y, 1, 1, C.white);
      r(x - 2, y - 2, 1, 1, C.coral); r(x + 2, y - 2, 1, 1, C.coral); r(x - 2, y + 2, 1, 1, C.coral); r(x + 2, y + 2, 1, 1, C.coral);
    }
  }
  function laptop(cx, dy, t) {                           // back of an open lid, seen from the lectern
    r(cx - 8, dy + 1, 17, 2, C.ink); r(cx - 7, dy + 1, 15, 1, C.lilac); ob(cx - 7, dy - 7, 15, 9, C.pant);
    sparkle(cx, dy - 3, [1, 2, 3, 2][(t >> 1) & 3]);
  }

  // ---- staff: full-body TA, 22px tall. o: e m look wave step carry sign clip ----
  function ta(cx, y, k, o) {
    var x = cx - 5, I = C.ink, st = o.step, B = st === undefined ? 0 : st & 1, l = st === 0 ? 1 : 0, q = st === 2 ? 1 : 0, yy = y + B;
    r(cx - 6, y + 21, 13, 1, C.floor2); r(cx - 5, y + 22, 11, 1, C.floor2);
    backHair(x, yy, k);
    ob(x + 1, yy + 17, 5, 5 - B - l, C.pant); ob(x + 5, yy + 17, 5, 5 - B - q, C.pant);
    r(x + 1, yy + 9, 9, 9, I); r(x + 2, yy + 10, 7, 7, C.mint);
    r(x + 6, yy + 11, 2, 2, C.white);                                                   // badge
    ob(x - 1, yy + 10, 3, 7, C.mint); r(x, yy + 14, 1, 2, k.skin);
    if (o.wave || o.sign) {                                                             // right arm up
      ob(x + 9, yy + 10, 4, 3, C.mint); ob(x + 11, yy + 4, 3, 8, k.skin); r(x + 12, yy + 9, 1, 3, C.mint);
      if (o.wave) rb(x + 10 + (o.wave - 1), yy, 5, 5, k.skin);
    } else { ob(x + 9, yy + 10, 3, 7, C.mint); r(x + 10, yy + 14, 1, 2, k.skin); }
    if (o.clip) {                                                                       // clipboard
      ob(x - 4, yy + 11, 6, 7, C.white); r(x - 2, yy + 13, 2, 1, C.lilac); r(x - 2, yy + 15, 2, 1, C.lilac); r(x - 2, yy + 11, 2, 1, C.sun);
    }
    if (o.carry !== undefined) {                                                        // cardboard box of desk stuff
      ob(x + 1 + o.carry % 3 * 2, yy + 9, 4, 4, [C.white, C.pink, C.sun, C.sky][o.carry % 4]);
      ob(x - 1, yy + 12, 13, 6, C.wood); r(x, yy + 13, 11, 1, C.tan); r(cx, yy + 14, 1, 3, C.tan);
    }
    head(x, yy, k, o.e || 'o', o.m || 's', o.look);
    if (o.sign) {
      r(x + 12, yy - 4, 1, 9, I); rb(x + 11, yy + 3, 3, 3, k.skin);
      ob(cx - 9, yy - 19, 20, 15, C.white); text(cx - 4, yy - 17, 'WE', C.red); text(cx - 7, yy - 11, 'QUIT', C.ink);
    }
  }
  function stack(x, by, w, h) {                          // pile of ungraded paper, in slightly shifted bundles
    for (var y = by, i = 0, o; y - 4 > by - h; y -= 4, i++) {
      o = x + [0, 1, -1, 0, -1][i % 5]; ob(o, y - 5, w, 5, C.white); r(o + 1, y - 3, w - 2, 1, C.lilac);
    }
  }
  function plant(x, sad) {                               // potted plant; wilts when nobody is awake to water it
    var y = FLOOR + 7, c = sad ? C.tan : C.mint;
    if (sad) { r(x + 4, y + 2, 1, 6, C.wood2); rb(x - 3, y + 4, 5, 5, c); rb(x + 7, y + 5, 5, 4, c); rb(x + 2, y, 6, 4, c); }
    else {
      rb(x - 3, y + 1, 6, 8, c); rb(x + 6, y + 2, 6, 7, c); rb(x + 1, y - 4, 7, 13, c);
      r(x + 4, y - 1, 1, 8, C.board); r(x - 1, y + 4, 1, 3, C.board); r(x + 9, y + 5, 1, 2, C.board);
    }
    ob(x, y + 9, 9, 8, C.wood); ob(x - 1, y + 8, 11, 3, C.tan); r(x, y + 17, 9, 1, C.floor2);
  }
  function duck(x, y) {                                  // the class debugging duck
    rb(x + 3, y, 5, 5, C.sun); rb(x, y + 3, 9, 5, C.sun); r(x + 4, y + 3, 3, 2, C.sun);
    r(x + 5, y + 2, 1, 1, C.ink); ob(x + 7, y + 1, 3, 3, C.coral); r(x + 2, y + 5, 3, 1, C.pad);
  }
  function paper(x, y) { ob(x, y, 7, 8, C.white); r(x + 2, y + 2, 3, 1, C.lilac); r(x + 2, y + 4, 3, 1, C.lilac); r(x + 2, y + 2, 1, 1, C.coral); }
  function psets(x, y, paperOut) {                       // the drop box, 27x18
    r(x + 1, y + 18, 27, 1, C.floor2);
    if (paperOut) { ob(x + 9, y - 4, 9, 7, C.white); r(x + 11, y - 2, 5, 1, C.lilac); }
    ob(x, y + 3, 27, 15, C.sun); ob(x - 1, y, 29, 5, C.pad); r(x + 6, y + 2, 15, 1, C.ink);
    r(x + 3, y + 8, 21, 7, C.white); text(x + 4, y + 9, 'PSETS', C.ink);
  }
  function cobweb(px, py, f) {                           // fan in the corner between box and floor, plus a spider
    var w = C.white, d = (f >> 3) & 1;
    ln(px, py, px, py - 15, w); ln(px, py, px + 6, py - 14, w); ln(px, py, px + 11, py - 11, w);          // spokes
    ln(px, py, px + 15, py - 6, w); ln(px, py, px + 16, py, w);
    ln(px, py - 6, px + 4, py - 4, w); ln(px + 4, py - 4, px + 6, py, w);
    ln(px, py - 11, px + 4, py - 10, w); ln(px + 4, py - 10, px + 8, py - 8, w);
    ln(px + 8, py - 8, px + 10, py - 4, w); ln(px + 10, py - 4, px + 11, py, w);
    r(px + 8, py - 16, 1, 5 + d, w);
    r(px + 7, py - 11 + d, 3, 2, C.ink); r(px + 6, py - 10 + d, 5, 1, C.ink);
    r(px + 6, py - 12 + d, 1, 1, C.ink); r(px + 10, py - 12 + d, 1, 1, C.ink);
  }
  var RING = [[6, 0], [5, 3], [3, 5], [0, 6], [-3, 5], [-5, 3], [-6, 0], [-5, -3], [-3, -5], [0, -6], [3, -5], [5, -3]];
  var TWIG = (function () { var rnd = rng(5), a = [], i; for (i = 0; i < 10; i++) a.push([rnd() * 12 | 0, 3 + (rnd() * 6 | 0)]); return a; })();
  function tumbleweed(x, y, f) {                         // scribble of chords in a ring, rotated one notch per frame
    var i, a, b;
    r(x - 5, FLOOR + 24, 11, 1, C.floor2);
    for (i = 0; i < 10; i++) {
      a = RING[(TWIG[i][0] + f) % 12]; b = RING[(TWIG[i][0] + TWIG[i][1] + f) % 12];
      ln(x + a[0], y + a[1], x + b[0], y + b[1], i % 3 ? C.tan : C.wood);
    }
    for (i = 0; i < 12; i++) {
      a = RING[(i + f) % 12]; b = RING[(i + f + 1) % 12]; ln(x + a[0], y + a[1], x + b[0], y + b[1], C.wood2);
      if (i % 4 === 0) ln(x + a[0], y + a[1], x + (a[0] * 4 / 3 | 0), y + (a[1] * 4 / 3 | 0), C.wood2);   // stray twigs
    }
    r(x - 11 - (f & 1) * 3, FLOOR + 22 - (f & 1) * 2, 2, 1, C.lilac); r(x - 16, FLOOR + 23, 1, 1, C.lilac);   // dust
  }

  // ---- back wall: sort poster, big-O chart, banner, BFS board, clock, door ----
  var SORT = (function () {          // precomputed bubble-sort steps over three shuffles: [bars, compared index | -1 | 9=done]
    var rnd = rng(7), out = [], n, a, i, j, t, sw;
    for (n = 0; n < 3; n++) {
      a = shuffle(7, rnd).map(function (v) { return v + 1; });
      out.push([a.slice(), -1], [a.slice(), -1]);
      for (i = 0; i < 6; i++) {
        sw = 0;
        for (j = 0; j < 6 - i; j++) {
          out.push([a.slice(), j]);
          if (a[j] > a[j + 1]) { t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; sw = 1; out.push([a.slice(), j]); }
        }
        if (!sw) break;
      }
      for (i = 0; i < 6; i++) out.push([a.slice(), 9]);
    }
    return out;
  })();
  var TREE = [[148, 7], [140, 13], [156, 13], [136, 19], [144, 19], [152, 19], [160, 19]];
  var D8 = [[0, -4], [3, -3], [4, 0], [3, 3], [0, 4], [-3, 3], [-4, 0], [-3, -3]];
  function wall(f) {
    var i, s, v, n, step;
    r(0, 0, W, 46, C.wall); r(0, 0, W, 2, C.wall2);
    ob(8, 4, 33, 19, C.white);                                                          // bubble sort
    s = SORT[(f / 3 | 0) % SORT.length];
    for (i = 0; i < 7; i++) {
      v = s[0][i] * 2;
      r(11 + i * 4, 21 - v, 3, v, s[1] === 9 ? C.mint : (i === s[1] || i === s[1] + 1) ? C.pink : C.sky);
    }
    ob(50, 6, 23, 17, C.white); r(53, 8, 1, 12, C.ink); r(53, 19, 17, 1, C.ink);        // growth curves
    ln(54, 18, 57, 14, C.mint); ln(57, 14, 69, 12, C.mint); ln(54, 18, 68, 10, C.sky);
    ln(54, 18, 62, 16, C.red); ln(62, 16, 66, 8, C.red);
    r(88, 2, 1, 5, C.ink); r(115, 2, 1, 5, C.ink); ob(84, 7, 36, 9, C.sun); text(87, 9, 'ALGO 101', C.ink);
    ob(131, 3, 35, 21, C.board);                                                        // BFS walk on a binary tree
    for (i = 0; i < 3; i++) for (n = 1; n < 3; n++) ln(TREE[i][0], TREE[i][1], TREE[2 * i + n][0], TREE[2 * i + n][1], C.chalk);
    step = (f / 5 | 0) % 9;
    for (i = 0; i < 7; i++) {
      r(TREE[i][0] - 1, TREE[i][1] - 1, 3, 3, i < step ? C.pink : C.chalk);
      if (i === step) { r(TREE[i][0] - 2, TREE[i][1] - 1, 5, 3, C.sun); r(TREE[i][0] - 1, TREE[i][1] - 2, 3, 5, C.sun); }
    }
    r(182, 5, 9, 13, C.ink); r(181, 6, 11, 11, C.ink); r(180, 7, 13, 9, C.ink);         // clock
    r(182, 6, 9, 11, C.white); r(181, 7, 11, 9, C.white);
    r(186, 7, 1, 1, C.ink); r(186, 15, 1, 1, C.ink); r(182, 11, 1, 1, C.ink); r(190, 11, 1, 1, C.ink);
    ln(186, 11, 184, 9, C.ink); s = D8[(f >> 3) & 7]; ln(186, 11, 186 + s[0], 11 + s[1], C.red);
    ob(218, 12, 24, 34, C.wood); ob(222, 16, 16, 9, C.sky); r(224, 18, 3, 1, C.white); ob(220, 29, 4, 4, C.sun);   // door
    ob(219, 2, 22, 9, C.mint); text(223, 4, 'EXIT', C.ink);
  }
  function desk(row) {
    var y = ROWY[row] + 15, h = row < 2 ? 19 : FLOOR - y, x;
    r(0, y, W, 1, C.ink); r(0, y + 1, W, 2, C.tan); r(0, y + 3, W, h - 3, C.wood); r(0, y + 3, W, 1, C.wood2);
    for (x = row * 14 + 6; x < W; x += 40) r(x, y + 4, 1, h - 4, C.wood2);
  }
  function floor() {
    var x;
    r(0, FLOOR, W, H - FLOOR, C.floor); r(0, FLOOR, W, 1, C.ink); r(0, FLOOR + 13, W, 1, C.floor2);
    for (x = 10; x < W; x += 32) { r(x, FLOOR + 1, 1, 12, C.floor2); r(x + 16, FLOOR + 14, 1, 14, C.floor2); }
  }

  // ---- scenes ----
  function num(v, def, max) { v = +v; return isFinite(v) ? Math.max(0, Math.min(max, v)) : def; }
  var SLOGANS = ['NO CLAUDE', 'HUMANS', 'TA>CLAUDE', 'BOO!'];
  var HEAP = [[1, -6], [8, -8], [15, -7], [21, -5], [4, -12], [12, -14], [18, -11], [9, -19]];
  var SPILL = [[-9, 8], [-13, 12], [29, 7], [33, 12], [-6, 14], [26, 14]];

  function build(name, d) {
    d = d || {};
    var rnd = rng(77), ordFill = shuffle(36, rnd), ordB = shuffle(36, rnd), ordHand = shuffle(36, rnd);
    var n = 36, mood = 0, riot = false, share = 0, load = 0, seats = [], here = [], i, s, sg = 0;
    if (name === 'nopsets') { n = 27; mood = 1; }
    else if (name === 'claude') mood = 3;
    else if (name === 'taquit') n = 32;
    else if (name === 'end') {
      n = Math.round([0.12, 0.3, 0.45, 0.65, 0.85, 1][Math.round(num(d.engage, 3, 5))] * 36);
      riot = !!d.riot; share = (5 - num(d.morale, 3, 5)) / 7;
      load = num(d.oh, 6, 15) === 0 ? 3 : num(d.oh, 6, 15) <= 3 ? 2 : num(d.used, 0, 15) > 0 ? 1 : 0;
    }
    for (i = 0; i < 36; i++) {
      s = { k: CAST[i], on: ordFill[i] < n, mood: riot ? 2 : mood, ph: CAST[i].ph, rank: ordB[i] };
      if (riot && s.on && (i % 12 + (i / 12 | 0)) % 3 === 1) { s.sign = SLOGANS[((i % 12 / 3 | 0) + (i / 12 | 0) * 2) % 4]; sg++; }
      if (s.on) here.push(s);
      seats.push(s);
    }
    here.sort(function (a, b) { return a.rank - b.rank; });           // a fixed random order of whoever showed up
    if (riot && !sg) here[0].sign = SLOGANS[0];
    for (i = 0; i < here.length; i++) {
      if (name === 'end' && !riot && i < Math.round(share * here.length)) here[i].mood = 1;
      if (name === 'taquit') here[i].q = i < 12;
    }

    return function (f) {
      var row, i, s, k, cx, y, dy, t, e, m, hy, ov = [], hand = -1, x, hi, T0 = TAS[0], T1 = TAS[1], BX = 150, BY = 98;
      wall(f);
      if (name === 'start' && f % 40 >= 6 && f % 40 < 26) hand = ordHand[(f / 40 | 0) % 36];
      for (row = 0; row < 3; row++) {
        y = ROWY[row]; dy = y + 15;
        for (i = 0; i < 12; i++) {                                   // awake students, behind the desk
          s = seats[row * 12 + i]; if (!s.on || s.mood === 1) continue;
          cx = 12 + i * 20 + (row & 1) * 10; k = s.k; t = f + s.ph;
          e = t % 43 === 0 ? '.' : 'o'; m = k.ph % 4 ? 's' : 'D'; hy = 0;
          if (s.mood === 2) { hy = t % 4 < 2 ? -2 : 0; e = '>'; m = 'O'; }
          else if (s.mood === 3) m = '';
          else if (name === 'taquit') { m = s.q ? '-' : 'o'; if (s.q) ov.push(['?', cx - 1, y - 7 - (t % 8 < 4 ? 1 : 0)]); }
          else if (k.ph % 3 === 0 && t % 24 < 2) hy = 1;             // tiny nod
          kid(cx, y + hy, k, e, m, dy);
          if (row * 12 + i === hand) raisedHand(cx, y, k, f, 0);
          if (s.mood === 2 && !s.sign && k.ph % 2) raisedHand(cx, y + hy, k, f, 1);
          if (s.sign) picket(cx, y + hy, s.sign, k);
        }
        desk(row);
        for (i = 0; i < 12; i++) {                                   // things on the desk
          s = seats[row * 12 + i]; if (!s.on) continue;
          cx = 12 + i * 20 + (row & 1) * 10; t = f + s.ph;
          if (s.mood === 1) { sleeper(cx, dy, s.k, t % 16 < 8 ? 0 : 1); ov.push(['z', cx, dy - 8, s.ph]); }
          else if (s.mood === 3) laptop(cx, dy, f + i * 2 + row * 3);
          else if (s.mood === 0) r(cx - 3, dy + 1, 7, 2, s.ph % 3 ? C.white : C.pad);   // notebook or legal pad
        }
      }
      for (i = 0; i < ov.length; i++) {                              // floating Z's and ?'s
        s = ov[i];
        if (s[0] === '?') otext(s[1], s[2], '?', C.sun);
        else {                                                       // "z Z" trail, revealed one letter at a time
          t = (f + s[3] * 5) % 28 >> 2;
          if (t > 0 && t < 4) otext(s[1] + 3, s[2] - 7, 'z', C.white);
          if (t > 1 && t < 4) otext(s[1] + 8, s[2] - 12 - (t & 1), 'Z', C.white);
        }
      }
      floor(); plant(8, name === 'nopsets');
      if (name === 'nopsets') {
        psets(BX, BY, false); cobweb(BX + 27, BY + 17, f);
        tumbleweed((f * 4 + 20) % 300 - 20, FLOOR + 17 - [0, 2, 3, 2][f & 3], f);
      } else if (name === 'claude') {
        for (i = 0; i < 8; i++) paper(BX + HEAP[i][0], BY + HEAP[i][1] - (i === 7 && f % 8 < 2 ? 2 : 0));
        psets(BX, BY, false);
        for (i = 0; i < 6; i++) paper(BX + SPILL[i][0], BY + SPILL[i][1]);
        for (i = 0; i < 3; i++) { t = (f + i * 6) % 18; if (t < 13) otext(BX - 14 + i * 21, BY - 4 - t - (i & 1) * 6, '100', C.red, C.white); }
        ta(92, 94, T0, { look: 1, m: 'o' }); ta(116, 94, T1, { look: 1, m: '-' });
        if (f % 12 < 6) r(124, 96, 1, 2, C.sky);
      } else if (name === 'taquit') {
        for (i = 4; i >= 0; i--) {
          x = ((f * 3 + 170 - i * 27) % 324 + 324) % 324 - 34;
          ta(x, 95, TAS[i], i ? { look: 1, m: '-', step: (f + i) & 3, carry: i } : { look: 1, e: '>', m: '-', step: f & 3, sign: 1 });
        }
      } else {                                                       // start + end
        psets(BX, BY, true); duck(BX + 32, BY + 10);
        e = (f + 9) % 37 === 0 ? '.' : 'o'; k = { e: (f + 23) % 41 === 0 ? '.' : 'o', clip: 1 };
        if (name === 'start' || (!load && !riot)) {
          hi = f % 48 >= 8 && f % 48 < 28;
          ta(78, 94, T0, { e: e, m: 'D', wave: hi ? 1 + ((f >> 1) & 1) : 0 }); ta(104, 94, T1, k);
          if (hi && name === 'start') { rb(57, 84, 15, 9, C.white); r(69, 92, 2, 2, C.ink); r(69, 92, 1, 1, C.white); text(60, 86, 'HI!', C.ink); }
        } else {
          m = load > 1 || riot ? (load > 2 ? 'o' : '-') : 's';
          if (load === 3) { ob(117, 90, 3, 10, C.mint); rb(116 + ((f >> 1) & 1), 86, 5, 5, T1.skin); }   // a hand waving for help
          k.m = m; ta(78, 94, T0, { e: e, m: m }); ta(110, 94, T1, k);
          if (load === 1) stack(90, 117, 10, 5);
          if (load === 2) { stack(87, 117, 11, 17); stack(119, 117, 11, 13); stack(60, 117, 10, 9); }
          if (load === 3) {                                          // buried: only hair and eyes show
            stack(58, 117, 11, 20); stack(84, 117, 12, 25); stack(116, 117, 11, 22); stack(126, 117, 10, 12);
            stack(71, 119, 13, 17); stack(103, 119, 13, 17);
          }
          if ((load > 1 || riot) && f % 10 < 5) { r(85, 95, 1, 2, C.sky); r(117, 96, 1, 2, C.sky); }
        }
      }
    };
  }

  // ---- public API ----
  var STILL = { start: 14, nopsets: 30, claude: 2, taquit: 4, end: 14 };   // first frame of each loop; also the reduced-motion still
  function play(canvas, name, data) {
    if (canvas._scene) canvas._scene.stop();
    if (!STILL.hasOwnProperty(name)) name = 'start';
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d'), draw = build(name, data), raf = 0, t0 = -1, last = 0, dead = false;
    function paint(f) { g = ctx; draw(STILL[name] + f); }
    function tick(t) {
      if (dead) return;
      if (t0 < 0) t0 = t;
      var f = Math.floor((t - t0) / 125);                // ~8 fps stepped frames
      if (f !== last) { last = f; paint(f); }
      raf = requestAnimationFrame(tick);
    }
    var handle = {
      stop: function () { dead = true; if (raf) cancelAnimationFrame(raf); raf = 0; if (canvas._scene === handle) canvas._scene = null; }
    };
    canvas._scene = handle;
    paint(0);
    if (!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) raf = requestAnimationFrame(tick);
    return handle;
  }
  function face(canvas) {
    canvas.width = 16; canvas.height = 16;
    g = canvas.getContext('2d');
    r(0, 0, 16, 16, C.lilac);
    backHair(2, 2, TAS[0]);
    r(1, 11, 13, 5, C.ink); r(2, 12, 11, 4, C.mint); r(9, 13, 2, 2, C.white);
    head(2, 2, TAS[0], 'o', 's', 0);
  }
  window.Scenes = { play: play, face: face, W: W, H: H };
})();
