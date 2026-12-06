/* QR 코드 생성기 (외부 서비스·라이브러리 없이 브라우저에서 직접 그림)
 * - 바이트 모드, 오류 정정 M, 버전 1~10 (영문 URL 약 210자까지)
 * - App.QR.svg(text, { px }) → <svg> 문자열
 * 입장 주소를 외부 QR 서비스로 보내지 않기 위해 직접 구현했습니다. */
(function () {
  "use strict";
  // 버전별 [블록 구성(데이터 코드워드 수 목록), 블록당 오류 정정 코드워드 수] — 오류 정정 M
  const BLOCKS = [null,
    [[16], 10], [[28], 16], [[44], 26], [[32, 32], 18], [[43, 43], 24],
    [[27, 27, 27, 27], 16], [[31, 31, 31, 31], 18], [[38, 38, 39, 39], 22], [[36, 36, 36, 37, 37], 22], [[43, 43, 43, 43, 44], 26]];
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  const gfMul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; };
  function rsDivisor(deg) {
    const r = new Array(deg).fill(0); r[deg - 1] = 1;
    let root = 1;
    for (let i = 0; i < deg; i++) {
      for (let j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
      root = gfMul(root, 0x02);
    }
    return r;
  }
  function rsRemainder(data, div) {
    const r = div.map(() => 0);
    for (const b of data) {
      const f = b ^ r.shift(); r.push(0);
      div.forEach((c, i) => { r[i] ^= gfMul(c, f); });
    }
    return r;
  }

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text)));
    let ver = 0;
    for (let v = 1; v <= 10; v++) {
      const cap = BLOCKS[v][0].reduce((a, b) => a + b, 0);
      const bits = 4 + (v < 10 ? 8 : 16) + bytes.length * 8;
      if (bits <= cap * 8) { ver = v; break; }
    }
    if (!ver) throw new Error("QR에 담기에는 주소가 너무 깁니다.");
    const [blocks, ecLen] = BLOCKS[ver];
    const cap = blocks.reduce((a, b) => a + b, 0);
    // 비트열: 모드(0100) + 길이 + 데이터 + 종료 + 패딩
    const bb = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bb.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    put(0, Math.min(4, cap * 8 - bb.length));
    while (bb.length % 8) bb.push(0);
    const data = [];
    for (let i = 0; i < bb.length; i += 8) data.push(parseInt(bb.slice(i, i + 8).join(""), 2));
    for (let p = 0; data.length < cap; p++) data.push(p % 2 ? 0x11 : 0xec);
    // 블록 나누기 → 오류 정정 → 교차 배치
    const div = rsDivisor(ecLen);
    let k = 0;
    const bl = blocks.map((n) => { const d = data.slice(k, k + n); k += n; return { d, e: rsRemainder(d, div) }; });
    const out = [];
    const maxD = Math.max(...blocks);
    for (let i = 0; i < maxD; i++) bl.forEach((b) => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < ecLen; i++) bl.forEach((b) => out.push(b.e[i]));
    return { ver, codewords: out };
  }

  function matrix(text) {
    const { ver, codewords } = encode(text);
    const n = 17 + ver * 4;
    const M = Array.from({ length: n }, () => new Array(n).fill(false));
    const F = Array.from({ length: n }, () => new Array(n).fill(false)); // 기능 영역
    const set = (x, y, dark) => { M[y][x] = !!dark; F[y][x] = true; };
    // 타이밍
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    // 위치 찾기 패턴 + 분리대
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    // 정렬 패턴
    const al = ALIGN[ver];
    al.forEach((ay, i) => al.forEach((ax, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    // 형식 정보 자리 예약 (값은 마스크를 정한 뒤 기록)
    const drawFormat = (mask) => {
      const data = (0 << 3) | mask; // 오류 정정 M = 00
      let rem = data;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const bits = ((data << 10) | rem) ^ 0x5412;
      const g = (i) => (bits >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, g(i));
      set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, g(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, g(i));
      set(8, n - 8, true); // 항상 어두운 모듈
    };
    drawFormat(0);
    // 버전 정보 (7 이상)
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const b = (bits >>> i) & 1, a = n - 11 + (i % 3), c = Math.floor(i / 3);
        set(a, c, b); set(c, a, b);
      }
    }
    // 데이터 배치 (지그재그)
    let bi = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - v : v;
        if (!F[y][x] && bi < codewords.length * 8) { M[y][x] = ((codewords[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; }
      }
    }
    // 마스크: 8가지 중 벌점이 가장 낮은 것
    const MASK = [
      (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];
    const applyMask = (m) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && MASK[m](x, y)) M[y][x] = !M[y][x]; };
    const penalty = () => {
      let p = 0;
      const line = (get) => {
        for (let a = 0; a < n; a++) {
          let run = 1;
          for (let b = 1; b <= n; b++) {
            if (b < n && get(a, b) === get(a, b - 1)) run++;
            else { if (run >= 5) p += 3 + run - 5; run = 1; }
          }
          for (let b = 0; b + 11 <= n; b++) {
            const s = Array.from({ length: 11 }, (_, k) => (get(a, b + k) ? 1 : 0)).join("");
            if (s === "10111010000" || s === "00001011101") p += 40;
          }
        }
      };
      line((a, b) => M[a][b]); line((a, b) => M[b][a]);
      let dark = 0;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (M[y][x]) dark++;
        if (x < n - 1 && y < n - 1 && M[y][x] === M[y][x + 1] && M[y][x] === M[y + 1][x] && M[y][x] === M[y + 1][x + 1]) p += 3;
      }
      p += (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1) * 10;
      return p;
    };
    let best = 0, bestP = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m); drawFormat(m);
      const p = penalty();
      if (p < bestP) { bestP = p; best = m; }
      applyMask(m); // 되돌리기 (XOR)
    }
    applyMask(best); drawFormat(best);
    return M;
  }

  function svg(text, opt = {}) {
    const M = matrix(text), n = M.length, q = 4, size = n + q * 2;
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (M[y][x]) d += `M${x + q} ${y + q}h1v1h-1z`;
    const px = opt.px || 240;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="${String(opt.label || "QR 코드").replace(/[<>&"]/g, "")}"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="${opt.color || "#2b1d3a"}"/></svg>`;
  }

  window.App = window.App || {};
  App.QR = { svg, matrix };
})();
