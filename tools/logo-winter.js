// 겨울 로고 그리기 (dc#182). tools/logo-winter.mjs가 브라우저에 넣어 씀: window.buildWinter(게임 로고 dataURL) → PNG dataURL
//   게임 로고(img/logo.webp 780×408)를 1734×907로 키운 판 위에서 색을 조금 바꾸고(보석 초록·빨강, 방패 얼음빛), 도트 그림을 덧그림
//   덧그림: 글자 윗면 눈 + 고드름, D 위 산타 모자, 해골 위 작은 산타 모자, 눈사람, 눈송이, 바닥 선물 상자·지팡이 사탕·호랑가시
//   좌표는 1734×907 기준 (할로윈 로고 tools/logo-halloween.js와 같은 자리)
(function () {
  const P = 6; // 덧그림 한 칸 크기

  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) {
      const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) return [l * 255, l * 255, l * 255];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
  }
  const inR = (x, y, r) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3];
  const hueN = (h) => (h > 300 ? h - 360 : h);

  // 보석 초록·빨강, 방패 얼음빛, 글자 자리 찾기 (눈을 얹을 곳)
  function recolor(ctx, W, H) {
    const img = ctx.getImageData(0, 0, W, H), D = img.data;
    const mask = new Uint8Array(W * H);
    const gems = [
      { r: [655, 90, 755, 175], h: 125 }, { r: [570, 200, 645, 265], h: 125 }, { r: [1095, 155, 1175, 225], h: 125 },
      { r: [460, 775, 535, 845], h: 125 }, { r: [840, 15, 910, 80], h: 125 }, { r: [835, 150, 905, 215], h: 125 },
    ];
    const notLetters = [[735, 140, 1015, 228], [1062, 655, 1335, 870], [495, 648, 815, 885], [940, 665, 1050, 830], [795, 735, 1110, 890]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4; if (D[k + 3] < 8) continue;
      const r = D[k], g = D[k + 1], b = D[k + 2];
      const [h, s, l] = rgb2hsl(r, g, b), hn = hueN(h);
      let out = null;
      const gem = gems.find(G => inR(x, y, G.r));
      if (gem && hn < 15 && hn > -40 && s > 0.35) out = hsl2rgb(gem.h, s, l);
      else if (inR(x, y, [1470, 415, 1734, 775]) && h > 190 && h < 250 && s > 0.2) out = hsl2rgb(h - 8, s * 0.9, Math.min(0.85, l * 1.18));
      else if (x >= 265 && x < 1510 && y >= 200 && y < 725 && !notLetters.some(R => inR(x, y, R)) && hn > -25 && hn < 50 && s > 0.45 && r > 100) {
        mask[y * W + x] = 1;
        out = hsl2rgb(hn * 0.6 - 4, Math.min(1, s * 1.05), l * 0.97); // 조금 더 진한 크리스마스 빨강
      }
      if (out) { D[k] = out[0]; D[k + 1] = out[1]; D[k + 2] = out[2]; }
    }
    ctx.putImageData(img, 0, 0);
    return mask;
  }

  // 작은 해상도 판에 그린 뒤 도트처럼 키워 붙임 (외곽선 자동)
  function layer(main, W, H, draw, opts = {}) {
    const w = Math.ceil(W / P), h = Math.ceil(H / P);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.save(); x.scale(1 / P, 1 / P); draw(x); x.restore();
    const img = x.getImageData(0, 0, w, h), D = img.data, A = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { A[i] = D[i * 4 + 3] >= 110 ? 1 : 0; D[i * 4 + 3] = A[i] ? 255 : 0; }
    if (opts.outline !== false) {
      const oc = opts.outline || [16, 20, 40];
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        const i = yy * w + xx; if (A[i]) continue;
        const n = (xx > 0 && A[i - 1]) || (xx < w - 1 && A[i + 1]) || (yy > 0 && A[i - w]) || (yy < h - 1 && A[i + w]);
        if (n) { D[i * 4] = oc[0]; D[i * 4 + 1] = oc[1]; D[i * 4 + 2] = oc[2]; D[i * 4 + 3] = 255; }
      }
    }
    x.putImageData(img, 0, 0);
    main.save(); main.imageSmoothingEnabled = false;
    if (opts.behind) main.globalCompositeOperation = 'destination-over';
    main.drawImage(c, 0, 0, w * P, h * P); main.restore();
  }

  const poly = (x, pts, fill) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill(); };
  const ell = (x, cx, cy, rx, ry, fill, rot = 0) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); };

  // 산타 모자: 챙(흰 털) 가운데 (cx, cy), 폭 w, 끝이 dir 쪽(-1 왼쪽, 1 오른쪽)으로 처짐
  function santaHat(x, cx, cy, w, dir = -1, rot = 0) {
    x.save(); x.translate(cx, cy); x.rotate(rot); const s = w / 200; x.scale(s, s);
    // 빨간 고깔 (끝이 옆으로 처짐)
    poly(x, [[-88, 0], [88, 0], [70, -70], [30, -132], [-20 * -dir, -150], [dir * 92, -118], [dir * 112, -78], [dir * 98, -66], [dir * 70, -98], [dir * 24, -104], [-60, -62]].map(([a, b]) => [a, b]), '#d4202c');
    // 그늘
    poly(x, [[40, 0], [88, 0], [70, -70], [30, -132], [44, -70]], '#9e1420');
    poly(x, [[-70, -40], [-40, -96], [-10, -118], [-36, -80]], '#f2434e');
    // 흰 털 띠
    x.beginPath(); x.roundRect(-104, -16, 208, 40, 20); x.fillStyle = '#f4f8ff'; x.fill();
    x.beginPath(); x.roundRect(-104, 6, 208, 18, 9); x.fillStyle = '#c9daf2'; x.fill();
    // 방울
    ell(x, dir * 112, -72, 26, 26, '#f4f8ff'); ell(x, dir * 118, -64, 16, 14, '#c9daf2');
    x.restore();
  }

  function snowflake(x, cx, cy, r, col = '#eaf6ff') {
    x.save(); x.translate(cx, cy); x.strokeStyle = col; x.lineWidth = r > 60 ? P * 2 : P; x.lineCap = 'square';
    for (let i = 0; i < 6; i++) {
      x.save(); x.rotate((i * Math.PI) / 3);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r); x.stroke();
      x.beginPath(); x.moveTo(0, -r * 0.55); x.lineTo(r * 0.28, -r * 0.8); x.moveTo(0, -r * 0.55); x.lineTo(-r * 0.28, -r * 0.8); x.stroke();
      x.restore();
    }
    x.restore();
  }

  function snowman(x, cx, cy, s) {
    x.save(); x.translate(cx, cy); x.scale(s, s);
    ell(x, 0, 52, 44, 40, '#eef5ff'); ell(x, 12, 58, 30, 30, '#cfe0f5');
    ell(x, 0, 0, 32, 30, '#f6faff'); ell(x, 9, 5, 20, 20, '#d9e7f8');
    // 목도리
    poly(x, [[-30, 18], [30, 18], [30, 30], [-30, 30]], '#2f9e4a'); poly(x, [[14, 24], [28, 24], [32, 56], [18, 56]], '#2f9e4a');
    x.fillStyle = '#d4202c'; x.fillRect(-30, 22, 60, 4); x.fillRect(18, 38, 14, 4);
    // 얼굴
    x.fillStyle = '#16202e'; x.fillRect(-14, -10, 8, 8); x.fillRect(8, -10, 8, 8);
    poly(x, [[-2, 0], [6, 0], [30, 8], [6, 8]], '#ff8a1c');
    ell(x, -20, 6, 6, 3, '#ffb6c8'); ell(x, 22, 6, 6, 3, '#ffb6c8');
    x.fillStyle = '#16202e'; x.fillRect(-2, 44, 6, 6); x.fillRect(-2, 62, 6, 6);
    // 나뭇가지 팔
    x.strokeStyle = '#6b4424'; x.lineWidth = 6;
    x.beginPath(); x.moveTo(-36, 40); x.lineTo(-70, 18); x.moveTo(-58, 26); x.lineTo(-66, 10); x.stroke();
    x.beginPath(); x.moveTo(36, 40); x.lineTo(70, 22); x.moveTo(58, 29); x.lineTo(70, 34); x.stroke();
    x.restore();
    santaHat(x, cx, cy - 24 * s, 76 * s, 1, 0.15);
  }

  function gift(x, cx, cy, w, h, box, rib) {
    poly(x, [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]], box);
    poly(x, [[cx + w * 0.2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx + w * 0.2, cy + h / 2]], 'rgba(0,0,0,0.18)');
    poly(x, [[cx - w / 2 - 4, cy - h / 2 - 12], [cx + w / 2 + 4, cy - h / 2 - 12], [cx + w / 2 + 4, cy - h / 2 + 6], [cx - w / 2 - 4, cy - h / 2 + 6]], box);
    x.fillStyle = rib; x.fillRect(cx - w * 0.09, cy - h / 2 - 12, w * 0.18, h + 12); x.fillRect(cx - w / 2, cy - h * 0.08, w, h * 0.16);
    ell(x, cx - w * 0.2, cy - h / 2 - 22, w * 0.2, 12, rib, 0.4); ell(x, cx + w * 0.2, cy - h / 2 - 22, w * 0.2, 12, rib, -0.4);
  }

  function cane(x, cx, cy, len, rot) {
    x.save(); x.translate(cx, cy); x.rotate(rot); x.lineCap = 'butt';
    const path = () => { x.beginPath(); x.moveTo(0, len / 2); x.lineTo(0, -len / 2 + 14); x.arc(-14, -len / 2 + 14, 14, 0, Math.PI, true); };
    x.lineWidth = 12; x.strokeStyle = '#fbfbff'; path(); x.stroke();
    x.setLineDash([9, 9]); x.strokeStyle = '#d4202c'; path(); x.stroke(); x.setLineDash([]);
    x.restore();
  }

  function holly(x, cx, cy, s, rot = 0) {
    x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(s, s);
    const leaf = (a) => { x.save(); x.rotate(a); poly(x, [[0, 0], [10, -10], [22, -8], [30, -18], [42, -12], [50, -20], [58, -6], [48, 0], [56, 8], [42, 10], [34, 18], [22, 10], [10, 12]], '#2c8a3e');
      x.strokeStyle = '#1b5c28'; x.lineWidth = 3; x.beginPath(); x.moveTo(4, 0); x.lineTo(52, -4); x.stroke(); x.restore(); };
    leaf(-2.6); leaf(-0.5);
    ell(x, -4, 6, 10, 10, '#e02634'); ell(x, 10, 10, 10, 10, '#c41a28'); ell(x, 2, -6, 10, 10, '#f03a46');
    x.fillStyle = '#ffd0d4'; x.fillRect(-2, -10, 4, 4);
    x.restore();
  }

  // 글자 윗면에 눈 + 가끔 고드름
  function snow(main, W, H, mask) {
    const w = Math.ceil(W / P), h = Math.ceil(H / P), cell = new Uint8Array(w * h);
    for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
      let n = 0, t = 0;
      for (let yy = cy * P; yy < Math.min(H, cy * P + P); yy++) for (let xx = cx * P; xx < Math.min(W, cx * P + P); xx++) { t++; n += mask[yy * W + xx]; }
      cell[cy * w + cx] = n * 2 >= t ? 1 : 0;
    }
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const img = x.createImageData(w, h), D = img.data;
    const set = (cx, cy, col) => { if (cy < 0 || cy >= h) return; const i = (cy * w + cx) * 4; D[i] = col[0]; D[i + 1] = col[1]; D[i + 2] = col[2]; D[i + 3] = 255; };
    const HI = [255, 255, 255], MID = [226, 238, 255], LO = [168, 196, 232], ICE = [190, 230, 255], ICED = [120, 170, 220];
    const bands = [[Math.floor(200 / P), Math.floor(330 / P)], [Math.floor(445 / P), Math.floor(560 / P)]];
    let lump = 0;
    for (const [y0, y1] of bands) {
      for (let cx = 0; cx < w; cx++) {
        let top = -1;
        for (let cy = y0; cy < y1; cy++) if (cell[cy * w + cx] && !cell[(cy - 1) * w + cx]) { top = cy; break; }
        if (top < 0) continue;
        const isTop = (xx) => xx >= 0 && xx < w && [-1, 0, 1].some(d => cell[(top + d) * w + xx] && !cell[(top + d - 1) * w + xx]);
        const inner = isTop(cx - 1) && isTop(cx + 1);
        if (!inner) { set(cx, top - 1, HI); set(cx, top, MID); continue; }
        // 눈더미: 위로 1~2칸 솟고 아래로 2칸
        if (rnd() < 0.25) lump = 1 + Math.floor(rnd() * 2); else if (rnd() < 0.4) lump = Math.max(0, lump - 1);
        for (let i = lump + 1; i >= 1; i--) set(cx, top - i, HI);
        set(cx, top, HI); set(cx, top + 1, MID); set(cx, top + 2, LO);
      }
      // 고드름: 글자 아랫면에서 아래로
      for (let cx = 1; cx < w - 1; cx++) {
        let bot = -1;
        for (let cy = y1 + 10; cy > y0; cy--) if (cell[cy * w + cx] && !cell[(cy + 1) * w + cx] && cell[cy * w + cx - 1] && cell[cy * w + cx + 1]) { bot = cy; break; }
        if (bot < 0 || rnd() > 0.09) continue;
        const len = 2 + Math.floor(rnd() * 3);
        for (let i = 1; i <= len; i++) set(cx, bot + i, i === len ? ICED : ICE);
        cx += 3;
      }
    }
    x.putImageData(img, 0, 0);
    main.save(); main.imageSmoothingEnabled = false; main.drawImage(c, 0, 0, w * P, h * P); main.restore();
  }

  window.buildWinter = async function (dataUrl) {
    const im = new Image(); im.src = dataUrl; await im.decode();
    const W = 1734, H = 907;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, 0, 0, W, H);
    const mask = recolor(ctx, W, H);
    snow(ctx, W, H, mask);
    // 뒤: 큰 눈송이
    layer(ctx, W, H, (x) => {
      snowflake(x, 1590, 175, 84, '#d8ecff'); snowflake(x, 1080, 64, 44); snowflake(x, 1320, 120, 38); snowflake(x, 740, 44, 36);
      snowflake(x, 1690, 330, 34); snowflake(x, 60, 470, 36); snowflake(x, 1460, 52, 30);
    }, { behind: true, outline: false });
    // 앞: 모자·눈사람·선물·사탕·호랑가시
    layer(ctx, W, H, (x) => santaHat(x, 392, 214, 250, -1, -0.12));        // D 위
    layer(ctx, W, H, (x) => santaHat(x, 1172, 290, 120, 1, 0.18));        // 해골 위
    layer(ctx, W, H, (x) => snowman(x, 592, 92, 1.05));
    layer(ctx, W, H, (x) => {
      gift(x, 452, 832, 82, 62, '#d4202c', '#ffd23f');
      gift(x, 1405, 812, 96, 72, '#2f9e4a', '#e02634');
      gift(x, 1665, 826, 64, 50, '#3a6ad4', '#f4f8ff');
      gift(x, 300, 862, 56, 42, '#2f9e4a', '#ffd23f');
    });
    layer(ctx, W, H, (x) => {
      cane(x, 870, 800, 74, -0.4); cane(x, 1050, 836, 66, 0.5); cane(x, 1146, 866, 60, -0.7);
      holly(x, 1520, 440, 1.3, 0.2); holly(x, 975, 862, 0.9, 0);
    });
    return c.toDataURL('image/png');
  };
})();
