import { state } from './state.js';

// ---------- ajustes (mexe aqui pra mudar a dificuldade) ----------
const BOMBAS = 3;                      // bombas da batalha (não gasta as bombas do jogo)
const DRONES = 3;                      // drones pra derrubar
const TEMPOS = [1500, 1000, 700];      // tempo na tela de cada drone (ms). O 3º pula de lugar uma vez
const X_PISCA = 500;                   // tempo do X de tinta antes do drone aparecer (ms)
const FW = 40, ESC = 5;                // tamanho do frame do drone e escala na tela

// ---------- fundo da batalha: cena pixel art desenhada em código (160x90, escalada sem borrar) ----------
const BG_W = 160, BG_H = 90;
function desenharFundo(ctx) {
  let seed = 7;
  const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const TINTAS = ['#ff4fa3', '#ffd23f', '#3db8e0', '#3de0c8', '#ff8a3d'];
  const WALL_T = 26, WALL_B = 62;                     // topo e pé do muro

  // céu de fim de tarde (faixas)
  ['#2a1850', '#3d1f66', '#5b2a7a', '#7d3476', '#a8416f', '#cf5a66', '#e07a5f'].forEach((c, i) => R(0, i * 4, BG_W, 4, c));

  // prédios ao fundo, com janelas acesas
  for (let x = -4; x < BG_W;) {
    const w = ri(9, 17), h = ri(7, 15), top = WALL_T - h;
    R(x, top, w, h, '#231640');
    R(x, top, w, 1, '#33215a');
    for (let wy = top + 3; wy < WALL_T - 2; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 4) if (rnd() < 0.35) R(wx, wy, 2, 2, rnd() < 0.7 ? '#ffd23f' : '#ff8a3d');
    x += w + ri(0, 2);
  }

  // muro de tijolo/concreto
  R(0, WALL_T, BG_W, WALL_B - WALL_T, '#8c8fa6');
  for (let y = WALL_T, row = 0; y < WALL_B; y += 6, row++) {
    R(0, y + 5, BG_W, 1, '#7a7d93');
    for (let x = (row % 2) * 6; x < BG_W; x += 12) R(x, y, 1, 5, '#7a7d93');
  }
  for (let i = 0; i < 260; i++) R(ri(0, BG_W - 1), ri(WALL_T, WALL_B - 1), 1, 1, rnd() < 0.5 ? '#9a9db2' : '#7f8299');

  // grafite colorido nas pontas do muro (o cinza ainda não chegou lá)
  const peca = (x, y, w, h, c) => {                    // blob com contorno, brilho e pingo
    R(x - 1, y + 1, w + 2, h - 2, '#1b1230'); R(x + 1, y - 1, w - 2, h + 2, '#1b1230');
    R(x, y, w, h, c); R(x + 1, y + 1, Math.max(1, w - 4), 1, '#ffffff'); 
    if (rnd() < 0.6) R(x + ri(1, w - 2), y + h + 1, 1, ri(2, 5), c);
  };
  [[0, 15], [143, 160]].forEach(([xa, xb]) => {
    for (let y = WALL_T + 2; y < WALL_B - 6; y += 7) {
      const w = ri(9, 14), x = xa === 0 ? ri(0, 4) : xb - w - ri(0, 4);
      peca(x, y, w, ri(6, 8), TINTAS[ri(0, TINTAS.length - 1)]);
      if (rnd() < 0.7) peca(xa === 0 ? x + ri(5, 7) : x - ri(5, 7), y + ri(1, 3), ri(5, 7), ri(4, 6), TINTAS[ri(0, TINTAS.length - 1)]);
    }
  });

  // rolo de tinta cinza passando por cima (deixa as pontas coloridas e uns buracos)
  const COBRE = '#9a9db2', COBRE2 = '#a5a8bb';
  const faixas = [[WALL_T + 1, 11], [WALL_T + 11, 12], [WALL_T + 22, 12], [WALL_T + 30, 8]];
  faixas.forEach(([y, h], i) => {
    const x0 = 17 + ri(0, 4), x1 = BG_W - 17 - ri(0, 4);
    R(x0, y, x1 - x0, h, i % 2 ? COBRE : COBRE2);
    R(x0 - 1, y + 2, 1, h - 4, i % 2 ? COBRE : COBRE2); R(x1, y + 2, 1, h - 4, i % 2 ? COBRE : COBRE2);
    for (let x = x0 + 2; x < x1 - 1; x += ri(3, 6)) { const d = ri(2, 6); R(x, y + h, 1, d, '#8d90a7'); }    // pingos escorrendo
  });
  const FANT = ['#b79fc9', '#cdc39c', '#9cbdd1', '#9ccdc4', '#d1ab94'];   // cor aparecendo por baixo da tinta cinza
  for (let i = 0; i < 11; i++) {
    const w = ri(10, 24), h = ri(6, 12), x = ri(22, 138 - w), y = ri(WALL_T + 3, WALL_B - h - 4), cc = FANT[ri(0, FANT.length - 1)];
    R(x + 2, y, w - 4, h, cc); R(x, y + 2, w, h - 4, cc);
  }
  [[44, 40, '#ff4fa3'], [96, 50, '#3de0c8'], [118, 34, '#ffd23f']].forEach(([hx, hy, hc]) => { R(hx, hy, 8, 4, hc); R(hx + 1, hy - 1, 6, 1, hc); R(hx + 1, hy + 4, 5, 1, hc); });   // buraquinhos onde a cor aparece
  // marcas de tijolo de novo por cima do cinza (pra não ficar chapado)
  for (let y = WALL_T, row = 0; y < WALL_B; y += 6, row++) {
    for (let x = 18; x < BG_W - 18; x++) if (rnd() < 0.55) R(x, y + 5, 1, 1, '#868aa1');
    for (let x = (row % 2) * 6 + 18; x < BG_W - 18; x += 12) R(x, y, 1, 4, '#868aa1');
  }

  // topo e pé do muro
  R(0, WALL_T - 2, BG_W, 2, '#5f6178'); R(0, WALL_T, BG_W, 1, '#6d6f88');
  R(0, WALL_B - 2, BG_W, 2, '#6b6d84'); R(0, WALL_B, BG_W, 2, '#4d4e63');

  // varal com roupas
  const sag = (x) => Math.round(7 + 3 * Math.sin((x / BG_W) * Math.PI));
  for (let x = 0; x < BG_W; x++) R(x, sag(x), 1, 1, '#e9dcff');
  for (let x = 8; x < BG_W - 6; x += ri(12, 17)) {
    const y = sag(x) + 1, c = [...TINTAS, '#f4efff'][ri(0, 5)], w = ri(4, 6), h = ri(5, 8);
    R(x, y, w, h, c); R(x, y + h - 1, w, 1, '#1b1230'); R(x, y - 1, 1, 2, '#e9dcff'); R(x + w - 1, y - 1, 1, 2, '#e9dcff');
  }

  // rua / calçada
  for (let y = WALL_B + 2; y < BG_H; y++) {
    const t = (y - WALL_B - 2) / (BG_H - WALL_B - 2);
    R(0, y, BG_W, 1, t < 0.25 ? '#44445a' : t < 0.55 ? '#3b3b4c' : t < 0.8 ? '#33333f' : '#2a2a36');
  }
  [[WALL_B + 8], [WALL_B + 15], [WALL_B + 24]].forEach(([y], r) => {
    R(0, y, BG_W, 1, '#2a2a36');
    const gap = 16 + r * 6;
    for (let x = (r % 2) * (gap / 2); x < BG_W; x += gap) R(x, y + 1, 1, r === 2 ? 8 : 6, '#2a2a36');
  });
  for (let i = 0; i < 60; i++) R(ri(0, BG_W - 1), ri(WALL_B + 3, BG_H - 1), 1, 1, '#4b4b60');
  R(100, 78, 12, 2, '#4a5578'); R(102, 77, 8, 1, '#4a5578'); R(103, 78, 4, 1, '#6d7bb0');        // poça
  // sombra do muro no chão
  R(0, WALL_B + 2, BG_W, 2, '#2a2a36');

  // respingos de tinta no chão
  [[28, 72, '#ff4fa3'], [46, 82, '#3de0c8'], [122, 70, '#ffd23f'], [138, 80, '#ff4fa3'], [84, 85, '#3db8e0']].forEach(([x, y, c]) => {
    R(x, y, 5, 2, c); R(x + 1, y - 1, 3, 1, c); R(x + 1, y + 2, 3, 1, c); R(x - 2, y, 1, 1, c); R(x + 6, y + 1, 1, 1, c);
  });
  // lata de tinta cinza tombada (a New Concrete deixou pra trás)
  R(10, 68, 9, 7, '#6f7288'); R(10, 68, 9, 1, '#9a9db2'); R(10, 74, 9, 1, '#4d4e63'); R(12, 70, 5, 3, '#b8bbcc');
  R(19, 71, 9, 3, '#9a9db2'); R(26, 72, 4, 2, '#9a9db2');
}

let el = null;

// openBatalha(onVenceu)                    -> fundo antigo (muro cinza)
// openBatalha(onVenceu, { fundo: 'praca' }) -> fundo novo (só a fase 2 usa)
export function openBatalha(onVenceu, opts = {}) {
  if (el) return;
  const fundoNovo = opts.fundo === 'praca';
  state.paused = true;
  if (!document.getElementById('bt-css')) {
    const st = document.createElement('style'); st.id = 'bt-css';
    st.textContent = `
#bt{position:fixed;inset:0;z-index:9997;overflow:hidden;background:#1b1230;font-family:"Press Start 2P",monospace;touch-action:none;user-select:none;cursor:crosshair}
#bt .bt-wall{position:absolute;left:0;right:0;top:0;height:58%;background:url(assets/props/muro_cinza.png) center/cover;image-rendering:pixelated}
#bt .bt-floor{position:absolute;left:0;right:0;top:58%;bottom:0;background:linear-gradient(#3a3a4a,#2a2a36)}
#bt .bt-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;image-rendering:pixelated;image-rendering:crisp-edges}
#bt .bt-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(13,8,24,.6) 100%);pointer-events:none}
#bt .bt-hud{position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;padding:12px 16px;font-size:12px;color:#fff;text-shadow:2px 2px 0 #000;pointer-events:none}
#bt .bt-msg{position:absolute;left:0;right:0;bottom:8%;text-align:center;font-size:clamp(12px,2.4vw,22px);color:#ffd23f;text-shadow:3px 3px 0 #000;pointer-events:none;min-height:30px}
#bt .bt-x{position:absolute;transform:translate(-50%,-50%);font-size:56px;color:#ff4fa3;text-shadow:3px 3px 0 #000;display:none;pointer-events:none;animation:btpisca .16s steps(2) infinite}
@keyframes btpisca{50%{opacity:.15}}
#bt .bt-drone{position:absolute;width:${FW * ESC}px;height:${FW * ESC}px;transform:translate(-50%,-50%);background:url(assets/sprites/drone_sheet.png) 0 0/${FW * ESC * 4}px ${FW * ESC * 3}px no-repeat;image-rendering:pixelated;display:none;pointer-events:none}
#bt .bt-drone.cai{transition:transform .5s ease-in,opacity .5s;transform:translate(-50%,40%) rotate(200deg);opacity:0;filter:drop-shadow(0 0 8px #ff4fa3) saturate(3)}
#bt .bt-flash{position:absolute;inset:0;background:#ff4fa3;opacity:0;pointer-events:none;transition:opacity .35s}
#bt .bt-splash{position:absolute;width:20px;height:20px;border-radius:50%;background:#3de0c8;transform:translate(-50%,-50%) scale(1);opacity:.9;pointer-events:none;transition:transform .35s,opacity .35s}`;
    document.head.appendChild(st);
  }

  const root = document.createElement('div'); root.id = 'bt'; el = root;
  root.innerHTML = (fundoNovo ? `<canvas class="bt-bg" width="${BG_W}" height="${BG_H}"></canvas><div class="bt-vig"></div>` : `<div class="bt-wall"></div><div class="bt-floor"></div>`) + `
    <div class="bt-hud"><span class="bt-b"></span><span class="bt-d"></span></div>
    <div class="bt-msg"></div><div class="bt-x">X</div><div class="bt-drone"></div><div class="bt-flash"></div>`;
  document.body.appendChild(root);
  if (fundoNovo) desenharFundo(root.querySelector('.bt-bg').getContext('2d'));
  const q = (s) => root.querySelector(s);
  const hudB = q('.bt-b'), hudD = q('.bt-d'), msgEl = q('.bt-msg'), xm = q('.bt-x'), drone = q('.bt-drone'), flash = q('.bt-flash');

  let bombas = BOMBAS, derrubados = 0, fase = 'espera', timers = [], tick = 0;
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const limpa = () => { timers.forEach(clearTimeout); timers = []; };
  const frame = (n) => { drone.style.backgroundPosition = `${-(n % 4) * FW * ESC}px ${-Math.floor(n / 4) * FW * ESC}px`; };
  const anim = setInterval(() => { if (fase === 'drone') frame(6 + (tick++ % 2)); }, 180);   // alerta 6-7
  const msg = (t) => { msgEl.textContent = t; };
  const hud = () => {
    hudB.innerHTML = `<img src="assets/props/bomba_hud.png" style="height:14px;vertical-align:middle;image-rendering:pixelated"> BOMBAS ${bombas}`;
    hudD.textContent = `DRONES ${derrubados}/${DRONES}`;
  };
  const sorteia = () => ({ x: 15 + Math.random() * 70, y: 25 + Math.random() * 45 });
  const poe = (e, p) => { e.style.left = p.x + '%'; e.style.top = p.y + '%'; };

  const rodada = () => {
    fase = 'x'; msg('');
    const p = sorteia();
    drone.style.display = 'none'; drone.classList.remove('cai'); drone.style.opacity = ''; drone.style.filter = '';
    poe(xm, p); xm.style.display = 'block';
    later(() => {
      xm.style.display = 'none'; poe(drone, p); frame(6); drone.style.display = 'block'; fase = 'drone';
      const tempo = TEMPOS[Math.min(derrubados, TEMPOS.length - 1)];
      if (derrubados === 2) later(() => { if (fase === 'drone') poe(drone, sorteia()); }, tempo / 2);   // o 3º pula de lugar
      later(() => { if (fase === 'drone') errou('SUMIU!'); }, tempo);
    }, X_PISCA);
  };

  const acertou = () => {
    fase = 'fim'; limpa(); derrubados++; hud();
    drone.classList.add('cai'); msg('ACERTOU!');
    flash.style.opacity = '.55'; later(() => { flash.style.opacity = '0'; }, 160);
    if (derrubados >= DRONES) later(() => { msg('VIGILANTES DERRUBADOS!'); later(fecha, 1300); }, 700);
    else later(rodada, 1100);
  };
  const errou = (txt) => {
    fase = 'fim'; limpa(); bombas--; hud(); msg(txt);
    drone.style.display = 'none'; xm.style.display = 'none';
    if (bombas < DRONES - derrubados) {                       // não dá mais pra derrubar todos: recomeça a batalha
      later(() => { msg('ACABARAM AS BOMBAS! BORA DE NOVO!'); }, 700);
      later(() => { bombas = BOMBAS; derrubados = 0; hud(); rodada(); }, 2300);
    } else later(rodada, 1000);
  };
  const fecha = () => {
    limpa(); clearInterval(anim); root.remove(); el = null;
    if (onVenceu) onVenceu();
  };

  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (fase !== 'drone') return;                              // clique antes do drone aparecer não conta
    const s = document.createElement('div'); s.className = 'bt-splash';
    s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; root.appendChild(s);
    requestAnimationFrame(() => { s.style.transform = 'translate(-50%,-50%) scale(3)'; s.style.opacity = '0'; });
    setTimeout(() => s.remove(), 400);
    const r = drone.getBoundingClientRect(), m = 10;
    const dentro = e.clientX >= r.left - m && e.clientX <= r.right + m && e.clientY >= r.top - m && e.clientY <= r.bottom + m;
    if (dentro) acertou(); else errou('ERROU!');
  });

  hud(); msg('CLICA NO DRONE!');
  later(rodada, 900);
}