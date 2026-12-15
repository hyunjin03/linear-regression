/* =========================================================
   선형회귀 학습 시각화 — 동작
   모델  h(x) = w₁x + w₀
   비용  cost = ½ Σ (h − y)²          (강의의 MSE = cost × 2/m)
   기울기 ∇cost = (Σ e·x, Σ e),  e = h − y
   학습  (w₁, w₀) ← (w₁, w₀) − α·∇cost

   목차
   1. 설정 · 데이터
   2. 상태
   3. 수학 (cost · 기울기 · 최솟값)
   4. 그래프 범위 자동 조정
   5. 그래프 ① 데이터와 직선
   6. 그래프 ② 비용 함수 등고선
   7. 그래프 ③ 비용 함수 3D
   8. 화면 갱신
   9. 학습 (경사하강법)
   10. 조작 (슬라이더 · 버튼 · 토글)
   11. 이론 정리 패널
   12. 시작
   ========================================================= */
'use strict';

const PLOTLY_URL = 'https://cdn.jsdelivr.net/npm/plotly.js-dist-min@1.58.5/plotly.min.js';

function main(){
  const $ = id => document.getElementById(id);
  const $$ = sel => [...document.querySelectorAll(sel)];

  /* Plotly를 못 불러오면 그래프 자리에 안내만 남기고 나머지는 그대로 동작 */
  const P = window.Plotly || { newPlot(){}, restyle(){}, relayout(){}, Plots: { resize(){} } };
  $$('.plot .plotmsg').forEach(el => el.remove());
  if (!window.Plotly){
    $$('.plot').forEach(el => { el.innerHTML = '<p class="plotmsg">그래프 라이브러리(Plotly)를 불러오지 못했어요.<br>인터넷 연결을 확인한 뒤 새로고침해 주세요.</p>'; });
  }

  /* ---------- 1. 설정 · 데이터 ---------- */
  /* 데이터와 기본 그래프 범위는 원본(metamath1 noviceml)과 같음 */
  const DATA = {
    line: { x: [-0.75, -0.6, -0.51, -0.3, -0.15, 0.15, 0.45, 0.53, 0.85, 0.98],
            y: [ 0.00, -0.4,  0.02,  0.0,  0.33, 0.50, 0.50, 0.83, 0.70, 0.90] },
    sin:  { x: [0, 0.1111, 0.2222, 0.3333, 0.4444, 0.5556, 0.6667, 0.7778, 0.8889, 1],
            y: [-0.0834, 0.6315, 0.5576, 1.1941, -0.0167, -0.5104, -0.7654, -1.2339, -0.8544, -0.1818] }
  };
  const BASE_REG  = { line: { x: [-1, 1], y: [-1, 1] }, sin: { x: [-0.2, 1.2], y: [-1.6, 1.6] } };
  const BASE_COST = { line: { x: [-1, 1], y: [-1, 1] }, sin: { x: [-2.0, -1.0], y: [0, 1] } };

  const TICK_MS = 100;                 // 학습 한 번 갱신 간격 (원본과 같음)
  const ALPHAS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3];   // 학습률 막대 눈금 0~10
  const ALPHA_DEFAULT = 3;             // 0.01 (원본 값)
  const ALPHA_MAX = { line: 0.199, sin: 0.156 };   // 수렴 한계 = 2 / (헤세 행렬의 최대 고윳값)
  const LIMIT = 8;                     // |w₁| 또는 |w₀|가 넘으면 발산으로 보고 멈춤
  const STOP_GRAD = 1e-3;              // 기울기 크기가 이보다 작으면 수렴
  const HISTORY_MAX = 2000;

  /* 색 · 그래프 공통 설정 */
  const C = { bg: '#141a1f', muted: '#95a2ae', soft: '#cdd6de', grid: '#263039', zero: '#3b4853',
              hyp: '#2dd4bf', data: '#f59e0b', cost: '#8b9bff', ok: '#22c55e', err: 'rgba(248,113,113,.8)', dark: '#0b0f12' };
  const SURF = [[0, '#0b2a6b'], [0.12, '#1557a8'], [0.3, '#1f9bbf'], [0.5, '#5cc8a8'], [0.68, '#e8d35a'], [0.85, '#f08a3c'], [1, '#d7303a']];   // cost 낮음 → 높음
  const FONT_FAMILY = '"IBM Plex Sans KR", system-ui, sans-serif';
  const FONT = { color: C.muted, family: FONT_FAMILY, size: 12 };
  const HOVER = { bgcolor: 'rgba(14,20,24,.94)', bordercolor: C.hyp, font: { color: '#e9eef2', family: FONT_FAMILY, size: 12.5 }, align: 'left', namelength: 0 };
  const CFG = { responsive: true, displaylogo: false, displayModeBar: false };

  /* 각 그래프 안의 trace 순서 (restyle 할 때 번호로 씀) */
  const G1 = { line: 0, points: 1, err: 2, best: 3 };
  const G2 = { map: 0, field: 1, path: 2, now: 3, min: 4 };
  const G3 = { surface: 0, path: 1, now: 2, shadow: 3, drop: 4, min: 5, floor: 6 };

  /* 말풍선 문구 */
  const tipWB = '<span style="color:#95a2ae">w₁ %{x:.2f}  ·  w₀ %{y:.2f}</span>';
  const TIP = {
    cost:  '<b>cost %{z:.3f}</b><br>' + tipWB + '<extra></extra>',
    click: '<b>cost %{z:.3f}</b><br>' + tipWB + '<br><span style="color:#2dd4bf">클릭하면 여기서 시작</span><extra></extra>',
    now:   '<b>현재 cost %{z:.3f}</b><br>' + tipWB + '<extra></extra>',
    min:   '<b>최솟값 cost %{customdata:.3f}</b><br><span style="color:#95a2ae">w₁ %{x:.3f}  ·  w₀ %{y:.3f}</span><extra></extra>',
    point: '<b>데이터</b>  x %{x} · y %{y}<br><span style="color:#2dd4bf">예측 h(x) %{customdata[0]:.3f}</span>' +
           '<br><span style="color:#f87171">오차 h − y %{customdata[1]:.3f} · 제곱 %{customdata[2]:.3f}</span><extra></extra>'
  };

  /* ---------- 2. 상태 ---------- */
  let cur = 'line';            // 지금 데이터
  let w = 0, b = 0;            // 지금 직선 (w₁, w₀)
  let eta = ALPHAS[ALPHA_DEFAULT], speed = 1;
  let timer = -1, iter = 0;    // 학습 타이머 · 반복 횟수
  let hist = [], path = [];    // cost 기록 · (w₁, w₀) 경로
  let view = '2d';             // 비용 함수 보기: 등고선 / 3D
  let cr = null, ry = null;    // 비용 함수 범위, 데이터 그래프 범위
  let zTop = 1, zFloor = 0;    // 3D 곡면 최고 높이 · 바닥 지도 높이

  /* ---------- 3. 수학 ---------- */
  function cost(w_, b_){
    const d = DATA[cur]; let c = 0;
    for (let i = 0; i < d.x.length; i++) c += (w_*d.x[i] + b_ - d.y[i])**2;
    return c/2;
  }
  function gradAt(w_, b_){
    const d = DATA[cur]; let dw = 0, db = 0;
    for (let i = 0; i < d.x.length; i++){ const e = w_*d.x[i] + b_ - d.y[i]; dw += e*d.x[i]; db += e; }
    return { dw, db };
  }
  /* 최솟값: 두 편미분 = 0 연립방정식의 해 (최소제곱법) */
  function minimum(){
    const d = DATA[cur], n = d.x.length; let sx = 0, sxx = 0, sy = 0, sxy = 0;
    for (let i = 0; i < n; i++){ sx += d.x[i]; sxx += d.x[i]**2; sy += d.y[i]; sxy += d.x[i]*d.y[i]; }
    const det = sxx*n - sx*sx, mw = (sxy*n - sx*sy)/det, mb = (sxx*sy - sx*sxy)/det;
    return { w: mw, b: mb, c: cost(mw, mb) };
  }
  const linspace = (a, z, n) => Array.from({ length: n }, (_, i) => (i*z + (n - 1 - i)*a)/(n - 1));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fmt = v => String(parseFloat(v.toFixed(3)));

  /* ---------- 4. 그래프 범위 자동 조정 ---------- */
  const sameRange = (p, q) => p && q && p.x[0] === q.x[0] && p.x[1] === q.x[1] && p.y[0] === q.y[0] && p.y[1] === q.y[1];
  const round6 = v => Math.round(v*1e6)/1e6;

  /* 비용 함수: 현재 점과 경로가 다 들어오게 0.5 단위로 넓힘 (정사각형 유지) */
  function costRange(){
    const B = BASE_COST[cur];
    let x0 = B.x[0], x1 = B.x[1], y0 = B.y[0], y1 = B.y[1];
    for (let [px, py] of path.concat([[w, b]])){
      px = clamp(px, -LIMIT, LIMIT); py = clamp(py, -LIMIT, LIMIT);
      x0 = Math.min(x0, px - 0.2); x1 = Math.max(x1, px + 0.2); y0 = Math.min(y0, py - 0.2); y1 = Math.max(y1, py + 0.2);
    }
    if (x0 === B.x[0] && x1 === B.x[1] && y0 === B.y[0] && y1 === B.y[1]) return B;
    x0 = Math.floor(x0*2)/2; x1 = Math.ceil(x1*2)/2; y0 = Math.floor(y0*2)/2; y1 = Math.ceil(y1*2)/2;
    const s = Math.max(x1 - x0, y1 - y0), cx = (x0 + x1)/2, cy = (y0 + y1)/2;
    return { x: [round6(cx - s/2), round6(cx + s/2)], y: [round6(cy - s/2), round6(cy + s/2)] };
  }
  /* 데이터 그래프: 직선이 위아래로 벗어나면 y 범위를 0.5 단위로 넓힘 (최대 ±6) */
  function regRange(){
    const B = BASE_REG[cur], ya = w*B.x[0] + b, yb = w*B.x[1] + b;
    const lo = Math.max(-6, Math.min(B.y[0], Math.floor((Math.min(ya, yb) - 0.1)*2)/2));
    const hi = Math.min(6, Math.max(B.y[1], Math.ceil((Math.max(ya, yb) + 0.1)*2)/2));
    return { x: B.x, y: [lo, hi] };
  }

  const axis2d = (range, title) => ({ range, title: { text: title, font: { size: 12 } }, gridcolor: C.grid, zerolinecolor: C.zero, linecolor: C.grid,
                                      tickfont: { size: 11 }, fixedrange: true, showspikes: false });
  const layout2d = (r, xt, yt) => ({ margin: { l: 44, r: 12, b: 40, t: 6 }, xaxis: axis2d(r.x, xt), yaxis: axis2d(r.y, yt),
                                     paper_bgcolor: C.bg, plot_bgcolor: C.bg, font: FONT, showlegend: false, autosize: true, hovermode: 'closest', hoverlabel: HOVER });

  /* ---------- 5. 그래프 ① 데이터와 직선 ---------- */
  /* 직선 (w₁, w₀)을 그래프 가로 범위보다 조금 길게 */
  function lineXY(lw, lb){
    const r = ry.x, pad = (r[1] - r[0])*0.05, xs = [r[0] - pad, r[1] + pad];
    return { x: xs, y: xs.map(x => lw*x + lb) };
  }
  /* 오차 선: 점 (x, y)에서 직선 위 (x, h(x))까지 */
  function errXY(){
    const d = DATA[cur], X = [], Y = [];
    for (let i = 0; i < d.x.length; i++){ X.push(d.x[i], d.x[i], null); Y.push(d.y[i], w*d.x[i] + b, null); }
    return { x: X, y: Y };
  }
  /* 점마다 [예측 h, 오차 h − y, 오차²] — 말풍선용 */
  const errInfo = () => DATA[cur].x.map((x, i) => { const h = w*x + b, e = h - DATA[cur].y[i]; return [h, e, e*e]; });

  function plotReg(){
    const d = DATA[cur], m = minimum();
    const traces = [];
    traces[G1.line]   = Object.assign({ mode: 'lines', line: { color: C.hyp, width: 3 }, hoverinfo: 'skip' }, lineXY(w, b));
    traces[G1.points] = { x: d.x, y: d.y, mode: 'markers', cliponaxis: false, customdata: errInfo(), hovertemplate: TIP.point,
                          marker: { color: C.data, size: 10, line: { color: C.dark, width: 1.5 } } };
    traces[G1.err]    = Object.assign({ mode: 'lines', line: { color: C.err, width: 1.6, dash: 'dot' }, hoverinfo: 'skip' }, errXY());
    traces[G1.best]   = Object.assign({ mode: 'lines', line: { color: C.ok, width: 2, dash: 'dash' }, hoverinfo: 'skip', visible: $('showBest').checked }, lineXY(m.w, m.b));
    P.newPlot('graph1', traces, layout2d(ry, 'x', 'y'), CFG);
  }

  /* ---------- 6. 그래프 ② 비용 함수 등고선 ---------- */
  function costGrid(){
    const W = linspace(cr.x[0], cr.x[1], 60), B = linspace(cr.y[0], cr.y[1], 60);
    return { W, B, Z: B.map(bb => W.map(ww => cost(ww, bb))) };
  }
  /* 벡터장: 11×11 격자점마다 −∇cost 화살표. 방향은 정확한 값, 길이는 기울기 크기에 따라 칸의 35~85%.
     화살표 하나 = 몸통 + 머리 두 선분, null로 끊어 trace 하나에 담음 */
  function fieldXY(){
    const N = 11, cw = (cr.x[1] - cr.x[0])/N, X = [], Y = [], pts = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++){
      const px = cr.x[0] + (i + 0.5)*cw, py = cr.y[0] + (j + 0.5)*cw, g = gradAt(px, py);
      pts.push({ px, py, gx: -g.dw, gy: -g.db, n: Math.hypot(g.dw, g.db) });
    }
    const max = Math.max(...pts.map(p => p.n)) || 1;
    const COS30 = 0.866, SIN30 = 0.5;
    for (const p of pts){
      if (p.n < 1e-6) continue;
      const len = cw*(0.35 + 0.5*Math.sqrt(p.n/max)), ux = p.gx/p.n, uy = p.gy/p.n;
      const x0 = p.px - ux*len/2, y0 = p.py - uy*len/2, x1 = p.px + ux*len/2, y1 = p.py + uy*len/2;
      const hl = Math.min(len*0.42, cw*0.3), hx = ux*hl, hy = uy*hl;
      X.push(x0, x1, null, x1, x1 - (hx*COS30 - hy*SIN30), null, x1, x1 - (hx*COS30 + hy*SIN30), null);
      Y.push(y0, y1, null, y1, y1 - (hy*COS30 + hx*SIN30), null, y1, y1 - (hy*COS30 - hx*SIN30), null);
    }
    return { x: X, y: Y };
  }
  function plotCost(){
    const g = costGrid(), F = fieldXY(), m = minimum(), on = $('viewCost').checked;
    const L = layout2d(cr, 'w₁ (W)', 'w₀ (b)');
    Object.assign(L.xaxis, { constrain: 'domain' });
    Object.assign(L.yaxis, { constrain: 'domain', scaleanchor: 'x', scaleratio: 1 });   // 가로세로 같은 비율: 화살표가 등고선과 직각
    const traces = [];
    traces[G2.map]   = { z: g.Z, x: g.W, y: g.B, type: 'contour', colorscale: SURF, ncontours: 22, showscale: false,
                         contours: { coloring: 'heatmap' }, line: { width: 0.6, color: 'rgba(0,0,0,.35)' }, hovertemplate: TIP.click };
    traces[G2.field] = { x: F.x, y: F.y, mode: 'lines', hoverinfo: 'skip', line: { color: 'rgba(255,255,255,.3)', width: 1.3 } };
    traces[G2.path]  = { x: path.map(p => p[0]), y: path.map(p => p[1]), mode: 'lines', visible: on, hoverinfo: 'skip', line: { color: C.hyp, width: 3 } };
    traces[G2.now]   = { x: [w], y: [b], mode: 'markers', visible: on, hoverinfo: 'skip', marker: { size: 11, color: C.hyp, line: { color: C.dark, width: 2.5 } } };
    traces[G2.min]   = { x: [m.w], y: [m.b], customdata: [m.c], mode: 'markers', hovertemplate: TIP.min,
                         marker: { size: 12, symbol: 'diamond', color: C.ok, line: { color: C.dark, width: 2 } } };
    P.newPlot('graph2', traces, L, CFG);

    /* 그래프를 누르면 그 (w₁, w₀)에서 시작 */
    const gd = $('graph2');
    if (gd.removeAllListeners) gd.removeAllListeners('plotly_click');
    if (gd.on) gd.on('plotly_click', ev => {
      const pt = ev.points && ev.points[0];
      if (!pt) return;
      moveTo(Math.round(pt.x*500)/500, Math.round(pt.y*500)/500, '선택한 시작점 · Learn을 눌러 보세요');
    });
    if (view === '3d') plot3d();
  }

  /* ---------- 7. 그래프 ③ 비용 함수 3D ---------- */
  /* 곡면 위 경로 · 현재 점 · 바닥 그림자 · 수직선 (학습 중 계속 바뀌는 것들) */
  function moving3d(){
    const on = $('viewCost').checked, lift = zTop*0.035, floor = zFloor + zTop*0.004, cz = cost(w, b);
    const pts = path.length ? path : [[w, b]];   // 빈 배열 trace는 WebGL 장면을 깨뜨릴 수 있어 점 하나라도 넣음
    const px = pts.map(p => p[0]), py = pts.map(p => p[1]);
    const t = {};
    t[G3.path]   = { x: px, y: py, z: pts.map(p => cost(p[0], p[1]) + lift), type: 'scatter3d', mode: 'lines', visible: on, hoverinfo: 'skip', line: { color: C.hyp, width: 8 } };
    t[G3.now]    = { x: [w], y: [b], z: [cz + lift], type: 'scatter3d', mode: 'markers', visible: on, hovertemplate: TIP.now,
                     marker: { size: 4.5, color: C.hyp, line: { color: C.dark, width: 1 } } };
    t[G3.shadow] = { x: px, y: py, z: pts.map(() => floor), type: 'scatter3d', mode: 'lines', visible: on, hoverinfo: 'skip', line: { color: '#ffffff', width: 4 } };
    t[G3.drop]   = { x: [w, w], y: [b, b], z: [floor, cz], type: 'scatter3d', mode: 'lines', visible: on, hoverinfo: 'skip', line: { color: 'rgba(45,212,191,.7)', width: 3, dash: 'dash' } };
    return t;
  }
  /* cost 눈금: 0부터 보기 좋은 간격으로 */
  function zTicks(){
    const raw = zTop/4, mag = 10**Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k*mag).find(v => v >= raw);
    const t = [];
    for (let v = 0; v <= zTop*1.001; v += step) t.push(+v.toFixed(6));
    return t;
  }
  function plot3d(){
    const g = costGrid(), m = minimum();
    zTop = Math.max(...g.Z.map(r => Math.max(...r)));
    zFloor = -zTop*0.12;   // 바닥 지도는 곡면보다 조금 아래에 따로 그림
    const inside = m.w >= cr.x[0] && m.w <= cr.x[1] && m.b >= cr.y[0] && m.b <= cr.y[1];
    const axis3d = (title, range) => ({ title: { text: title, font: { size: 13, color: C.soft } }, range, gridcolor: '#2a3640', zerolinecolor: C.zero, linecolor: C.zero,
                                        backgroundcolor: '#10161b', showbackground: true, color: C.muted, tickfont: { size: 10.5 }, showspikes: false, nticks: 6 });
    const flat = { ambient: 1, diffuse: 0, specular: 0, roughness: 1, fresnel: 0 };
    const noLines = { x: { show: false }, y: { show: false }, z: { show: false } };

    const traces = Object.assign([], moving3d());
    traces[G3.surface] = { z: g.Z, x: g.W, y: g.B, type: 'surface', colorscale: SURF, cmin: 0, cmax: zTop, showscale: false, opacity: 0.94, hovertemplate: TIP.cost,
                           lighting: { ambient: 0.55, diffuse: 0.75, specular: 0.25, roughness: 0.55, fresnel: 0.2 }, lightposition: { x: 1000, y: -2000, z: 3000 },
                           contours: Object.assign({}, noLines, { z: { show: true, color: 'rgba(11,15,18,.45)', width: 1.5, start: 0, end: zTop, size: zTop/14 } }) };
    traces[G3.min]     = { x: [m.w], y: [m.b], z: [m.c + zTop*0.03], customdata: [m.c], type: 'scatter3d', mode: 'markers+text', visible: inside, hovertemplate: TIP.min,
                           text: ['최솟값'], textposition: 'top center', textfont: { color: '#4ade80', size: 13 },
                           marker: { size: 4.5, color: C.ok, symbol: 'diamond', line: { color: C.dark, width: 1 } } };
    traces[G3.floor]   = { z: g.Z.map(r => r.map(() => zFloor)), x: g.W, y: g.B, surfacecolor: g.Z, type: 'surface', colorscale: SURF, cmin: 0, cmax: zTop,
                           showscale: false, hoverinfo: 'skip', lighting: flat, contours: noLines };

    P.newPlot('graph3', traces, {
      margin: { l: 0, r: 0, b: 0, t: 0 }, paper_bgcolor: C.bg, font: FONT, showlegend: false, hoverlabel: HOVER, autosize: true,
      scene: {
        xaxis: axis3d('w₁ (W)', cr.x), yaxis: axis3d('w₀ (b)', cr.y),
        zaxis: Object.assign(axis3d('cost', [zFloor - zTop*0.04, zTop*1.02]), { tickvals: zTicks(), showbackground: false }),
        aspectmode: 'manual', aspectratio: { x: 1, y: 1, z: 0.72 }, dragmode: 'turntable',
        camera: { eye: { x: 1.55, y: -1.5, z: 0.9 }, center: { x: 0, y: 0, z: -0.12 } }
      }
    }, CFG);
  }
  function setView(v){
    view = v;
    $('v2d').setAttribute('aria-pressed', v === '2d');
    $('v3d').setAttribute('aria-pressed', v === '3d');
    $('graph2').hidden = v !== '2d';
    $('graph3').hidden = v !== '3d';
    $('lg3d').hidden = v !== '3d';
    if (v === '3d') plot3d(); else P.Plots.resize('graph2');
  }
  function plotAll(){ cr = costRange(); ry = regRange(); plotReg(); plotCost(); }

  /* ---------- 8. 화면 갱신 ---------- */
  function update(){
    const c = cost(w, b), g = gradAt(w, b), m = DATA[cur].x.length;

    /* 숫자 */
    $('wOut').textContent = fmt(w);
    $('bOut').textContent = fmt(b);
    $('costOut').textContent = c.toFixed(3);
    $('mseOut').textContent = (2*c/m).toFixed(3);
    $('eqOut').innerHTML = '<var>h</var>(<var>x</var>) = ' + fmt(w) + '<var>x</var> ' + (parseFloat(b.toFixed(3)) < 0 ? '− ' + fmt(-b) : '+ ' + fmt(b));
    $('gradOut').textContent = '(' + g.dw.toFixed(3) + ', ' + g.db.toFixed(3) + ')';
    $('gradLen').textContent = '크기 ' + Math.hypot(g.dw, g.db).toFixed(3);
    syncSlider($('sW'), w);
    syncSlider($('sB'), b);
    showNextStep(g);

    /* 데이터 그래프 */
    const nr = regRange();
    if (!sameRange(nr, ry)){ ry = nr; P.relayout('graph1', { 'yaxis.range': ry.y }); }
    const L = lineXY(w, b), E = errXY();
    P.restyle('graph1', { x: [L.x, E.x], y: [L.y, E.y] }, [G1.line, G1.err]);
    P.restyle('graph1', { customdata: [errInfo()] }, [G1.points]);

    /* 비용 함수: 범위가 바뀌면 새로 그리고, 아니면 움직이는 것만 */
    const nc = costRange();
    if (!sameRange(nc, cr)){ cr = nc; plotCost(); return; }
    P.restyle('graph2', { x: [path.map(p => p[0]), [w]], y: [path.map(p => p[1]), [b]] }, [G2.path, G2.now]);
    if (view === '3d'){
      const t = moving3d(), idx = [G3.path, G3.now, G3.shadow, G3.drop];
      P.restyle('graph3', { x: idx.map(i => t[i].x), y: idx.map(i => t[i].y), z: idx.map(i => t[i].z) }, idx);
    }
  }

  /* 다음 한 걸음: 지금 값으로 w ← w − α·∂cost/∂w 를 숫자로 풀어 보여 줌 */
  function showNextStep(g){
    const n = v => v.toFixed(3), sgn = v => v < 0 ? '(' + n(v) + ')' : n(v);
    const row = (v, d) => '<span><span class="v">' + n(v) + '</span> − <span class="a">' + eta + '</span>×<span class="g">' + sgn(d) + '</span></span><span>= <span class="v">' + n(v - eta*d) + '</span></span>';
    $('nextW').innerHTML = row(w, g.dw);
    $('nextB').innerHTML = row(b, g.db);
  }

  /* COST 변화 그래프 (캔버스) */
  function drawSpark(){
    const cv = $('spark'), dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    cv.width = W*dpr; cv.height = H*dpr;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (hist.length < 2){
      g.fillStyle = '#66727e'; g.font = '12px ' + FONT_FAMILY;
      g.fillText('Learn을 누르면 그려져요', 2, H/2 + 4);
      return;
    }
    const max = Math.max(...hist), min = Math.min(...hist), span = (max - min) || 1, n = hist.length;
    const X = i => i/(n - 1)*(W - 6) + 2, Y = v => 4 + (1 - (v - min)/span)*(H - 10);
    const trace = () => { g.beginPath(); hist.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))); };
    const fill = g.createLinearGradient(0, 0, 0, H);
    fill.addColorStop(0, 'rgba(139,155,255,.35)'); fill.addColorStop(1, 'rgba(139,155,255,0)');
    trace(); g.lineTo(X(n - 1), H); g.lineTo(X(0), H); g.closePath(); g.fillStyle = fill; g.fill();
    trace(); g.strokeStyle = C.cost; g.lineWidth = 2; g.stroke();
    g.fillStyle = C.cost; g.beginPath(); g.arc(X(n - 1), Y(hist[n - 1]), 3, 0, Math.PI*2); g.fill();
  }

  function setStatus(kind, text){
    const s = $('status');
    s.className = 'chip' + (kind ? ' ' + kind : '');
    s.textContent = text;
  }
  function resetHistory(){
    iter = 0; hist = []; path = [];
    $('iterOut').textContent = '· 반복 0회';
    drawSpark();
  }
  /* 직선을 (nw, nb)로 옮기고 학습 기록을 지움 — 클릭 · Random · 초기화 공통 */
  function moveTo(nw, nb, message){
    stopLearn();
    w = nw; b = nb;
    resetHistory();
    setStatus('', message);
    update();
  }

  /* ---------- 9. 학습 (경사하강법) ---------- */
  function stopLearn(){
    if (timer !== -1){ clearInterval(timer); timer = -1; }
    $('learn').disabled = false;
  }
  function step(){
    let end = null;
    for (let k = 0; k < speed; k++){
      const { dw, db } = gradAt(w, b);
      if (Math.hypot(dw, db) < STOP_GRAD){ end = 'done'; break; }
      w -= eta*dw; b -= eta*db; iter++;   // 한 걸음: −α·∇cost 방향으로
      hist.push(cost(w, b)); if (hist.length > HISTORY_MAX) hist.splice(1, 1);
      path.push([w, b]);     if (path.length > HISTORY_MAX) path.splice(1, 1);
      if (!isFinite(w) || !isFinite(b) || Math.abs(w) > LIMIT || Math.abs(b) > LIMIT){ end = 'diverged'; break; }
    }
    $('iterOut').textContent = '· 반복 ' + iter + '회';
    update(); drawSpark();
    if (end === 'done'){
      stopLearn();
      const m = minimum();
      setStatus('done', '수렴 완료 · 반복 ' + iter + '회 · ◆ 최솟값과 차이 ' + Math.hypot(w - m.w, b - m.b).toFixed(3));
    } else if (end === 'diverged'){
      stopLearn();
      setStatus('bad', '발산 · α = ' + eta + '이 너무 커요');
    } else {
      setStatus('run', '학습 중 · 반복 ' + iter + '회');
    }
  }
  $('learn').addEventListener('click', () => {
    if (timer !== -1) return;
    if (!hist.length) hist.push(cost(w, b));
    if (!path.length) path.push([w, b]);
    $('learn').disabled = true;
    setStatus('run', '학습 중 · 반복 ' + iter + '회');
    timer = setInterval(step, TICK_MS);
  });
  $('stop').addEventListener('click', () => {
    if (timer === -1) return;
    stopLearn();
    setStatus('', '멈춤 · 반복 ' + iter + '회');
  });

  /* ---------- 10. 조작 ---------- */
  /* w₁ · w₀ 막대 */
  function syncSlider(el, v){
    if (document.activeElement !== el || timer !== -1) el.value = v;
    el.style.setProperty('--p', clamp((v - el.min)/(el.max - el.min)*100, 0, 100) + '%');
  }
  for (const [id, key] of [['sW', 'w'], ['sB', 'b']]){
    $(id).addEventListener('input', e => {
      stopLearn();
      const v = parseFloat(e.target.value);
      if (key === 'w') w = v; else b = v;
      if (iter) resetHistory();
      setStatus('', '직접 조작 중');
      update();
    });
  }

  /* 학습률 막대 */
  function syncAlpha(){
    const el = $('sA'), i = +el.value;
    eta = ALPHAS[i];
    $('aOut').textContent = eta;
    el.style.setProperty('--p', i*10 + '%');
    const hot = eta > ALPHA_MAX[cur];
    $('alphaBox').classList.toggle('hot', hot);
    $('aNote').textContent = hot ? '너무 커요 · 학습하면 발산해요'
                           : eta === 0.01 ? '원본과 같은 값이에요'
                           : eta < 0.01 ? '작을수록 느리지만 안정적이에요' : '클수록 빨라요 · 너무 크면 발산';
  }
  $('sA').addEventListener('input', () => { syncAlpha(); showNextStep(gradAt(w, b)); });

  /* 학습 속도 (Sin 데이터는 α = 0.01에서 느려서 5×로 시작) */
  function setSpeed(k){
    speed = k;
    $$('.speed button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.k === k));
  }
  const defaultSpeed = () => setSpeed(cur === 'sin' ? 5 : 1);
  $$('.speed button').forEach(x => x.addEventListener('click', () => setSpeed(+x.dataset.k)));

  /* 버튼 */
  $('random').addEventListener('click', () => {
    const rand = (lo, hi) => Math.round((lo + Math.random()*(hi - lo))*500)/500;
    moveTo(rand(-2, 2), rand(-1.6, 1.6), '무작위 시작점 · Learn을 눌러 보세요');
  });
  $('reset').addEventListener('click', () => {
    $('sA').value = ALPHA_DEFAULT; syncAlpha(); defaultSpeed();
    moveTo(0, 0, '대기 중');
  });

  /* 데이터 탭 */
  const dataTabs = $$('.tabs button');
  dataTabs.forEach(t => t.addEventListener('click', () => {
    if (t.dataset.set === cur) return;
    stopLearn();
    cur = t.dataset.set;
    dataTabs.forEach(x => x.setAttribute('aria-selected', x === t));
    resetHistory(); setStatus('', '대기 중');
    plotAll(); update(); syncAlpha(); defaultSpeed();
  }));

  /* 토글 · 보기 전환 */
  $('viewCost').addEventListener('change', e => {
    P.restyle('graph2', 'visible', e.target.checked, [G2.path, G2.now]);
    if (view === '3d') P.restyle('graph3', 'visible', e.target.checked, [G3.path, G3.now, G3.shadow, G3.drop]);
  });
  $('showBest').addEventListener('change', e => P.restyle('graph1', 'visible', e.target.checked, [G1.best]));
  $('v2d').addEventListener('click', () => setView('2d'));
  $('v3d').addEventListener('click', () => setView('3d'));

  /* ---------- 11. 이론 정리 패널 ---------- */
  const panes = $$('.pane'), stepTabs = $$('.steps button');
  let page = 0;
  function showPage(i){
    page = clamp(i, 0, panes.length - 1);
    panes.forEach((p, j) => p.classList.toggle('on', j === page));
    stepTabs.forEach((t, j) => { t.setAttribute('aria-selected', j === page); if (j === page) t.classList.add('seen'); });
    $('tPrev').disabled = page === 0;
    $('tNext').disabled = page === panes.length - 1;
    document.querySelector('.dbody').scrollTop = 0;
  }
  stepTabs.forEach((t, j) => t.addEventListener('click', () => showPage(j)));
  $('tPrev').addEventListener('click', () => showPage(page - 1));
  $('tNext').addEventListener('click', () => showPage(page + 1));
  const openTheory  = () => { $('scrim').hidden = false; $('closeTheory').focus(); };
  const closeTheory = () => { $('scrim').hidden = true;  $('openTheory').focus(); };
  $('openTheory').addEventListener('click', openTheory);
  $('closeTheory').addEventListener('click', closeTheory);
  $('scrim').addEventListener('click', e => { if (e.target === $('scrim')) closeTheory(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('scrim').hidden) closeTheory(); });

  /* ---------- 12. 시작 ---------- */
  addEventListener('resize', drawSpark);
  showPage(0);
  syncAlpha();
  plotAll();
  update();
  drawSpark();
}

/* 그래프 라이브러리는 화면을 먼저 그린 뒤 불러옴 (실패해도 페이지는 동작) */
{
  const s = document.createElement('script');
  s.src = PLOTLY_URL;
  s.onload = main;
  s.onerror = main;
  document.head.appendChild(s);
}
