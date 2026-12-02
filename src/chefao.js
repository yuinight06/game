import { state } from './state.js';

// ---------- ajustes (mexe aqui pra mudar a dificuldade) ----------
const BOMBAS = 6;                         // bombas da batalha (não gasta as bombas do jogo)
const CORACOES = 3;                       // vida do Coronel = acertos necessários
const VEL_CORONEL = [70, 130, 210];       // velocidade (px/s) no 1º, 2º e 3º coração
const INTERVALO_PINGO = [2.2, 1.5, 0.9];  // segundos entre cada onda de pingos
const PINGOS_POR_ONDA = [1, 2, 3];        // quantos pingos caem por onda
const AVISO_PINGO = [1.0, 0.85, 0.7];     // segundos entre a sombra aparecer e o pingo cair
const TEMPO_MELADO = 1.0;                 // segundos sem poder atirar quando leva pingo
const VEL_BOMBA = 430;                    // velocidade da bomba (px/s)
const VEL_JOGADOR = 220;                  // velocidade do jogador (px/s)

// ---------- cenário (coordenadas lógicas, a tela escala sozinha) ----------
const W = 360, H = 540;
const CHAO_Y = 486;                        // pés do jogador
const BOSS_Y = 74;                         // altura do Coronel
const RB = 8;                              // raio da bomba
const COLUNAS = [{ x: 84, y: 236, w: 40, h: 96 }, { x: 236, y: 236, w: 40, h: 96 }];
const TINTAS = ['#ff4fa3', '#ffd23f', '#3db8e0', '#3de0c8', '#ff8a3d'];
const TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Coronel Fachada em pixel art (16x16) ----------
const CORONEL = [
  '....kkkkkkkk....',
  '..kcccccccccck..',
  '..kccccyyccccck..'.slice(0, 16),
  '.kkkkkkkkkkkkkk.',
  '..kssssssssssk..',
  '..kskksssskksk..',
  '..kseessssseesk.'.slice(0, 16),
  '..kssssssssssk..',
  '..ksskkkkkkssk..',
  '...kssssssssk...',
  '.kkuuuuuuuuuukk.',
  'kuuuuuUbbUuuuuuk',
  'kuuuuuuUUuuuuuuk',
  'kuuuuuuuuuuuuuuk',
  '.kuuuuuuuuuuuuk.',
  '..kkkkkkkkkkkk..',
];
const CORES = { k: '#0f0a1c', c: '#2a2e3f', y: '#ffd23f', s: '#e0b48a', e: '#ff3355', u: '#3d4256', U: '#5a6180', b: '#ffd23f' };

// ---------- fundo: prédio abandonado tomado pela New Concrete ----------
function desenhaFundo(c) {
  const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  R(0, 0, W, H, '#2b2640');
  for (let x = 0; x < W; x += 60) R(x, 0, 2, 430, '#231f35');
  for (let y = 0; y < 430; y += 60) R(0, y, W, 2, '#231f35');

  // mural do Veracidade, coberto de cinza (com as cores aparecendo nas pontas)
  R(26, 22, 308, 180, '#1b1230');
  R(30, 26, 300, 172, '#7c7893');
  [[0, '#8d90a7'], [46, '#9a9db2'], [92, '#8d90a7'], [138, '#9a9db2']].forEach(([dy, col]) => R(48, 28 + dy, 264, 44, col));
  for (let x = 54; x < 310; x += 11) R(x, 72 + ((x * 7) % 24), 3, 8 + ((x * 13) % 18), '#7c7893');
  TINTAS.forEach((col, i) => {
    R(30, 30 + i * 33, 16, 24, '#1b1230'); R(32, 32 + i * 33, 12, 20, col); R(33, 33 + i * 33, 6, 3, '#ffffff');
    R(314, 40 + i * 31, 16, 24, '#1b1230'); R(316, 42 + i * 31, 12, 20, TINTAS[(i + 2) % 5]); R(317, 43 + i * 31, 6, 3, '#ffffff');
  });
  [[120, 120, '#ff4fa3'], [200, 160, '#3de0c8'], [250, 90, '#ffd23f']].forEach(([x, y, col]) => { R(x, y, 18, 8, col); R(x + 3, y - 3, 12, 3, col); });

  // vigas (os andares) e canos
  [[212], [340]].forEach(([y]) => { R(0, y, W, 12, '#1b1735'); R(0, y, W, 2, '#4a4560'); R(0, y + 12, W, 4, '#231f35'); });
  [[6], [344]].forEach(([x]) => { R(x, 0, 10, 430, '#3a3552'); R(x + 2, 0, 3, 430, '#5a5578'); });

  // janela com a noite lá fora, entre as colunas
  R(146, 250, 68, 76, '#1b1230'); R(150, 254, 60, 68, '#241a45'); R(178, 254, 4, 68, '#1b1230'); R(150, 286, 60, 4, '#1b1230');
  [[156, 262], [194, 270], [166, 300], [200, 308]].forEach(([x, y]) => R(x, y, 3, 3, '#ffd23f'));

  // placa da empresa
  R(84, 366, 192, 40, '#1b1230'); R(88, 370, 184, 32, '#4a4560');
  c.font = '10px "Press Start 2P", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#9a9db2'; c.fillText('NEW CONCRETE', W / 2, 387);

  // colunas de concreto (as duas que bloqueiam o tiro reto)
  COLUNAS.forEach((k) => {
    R(k.x - 4, k.y - 8, k.w + 8, 10, '#1b1230'); R(k.x - 2, k.y - 6, k.w + 4, 6, '#8d90a7');
    R(k.x - 2, k.y, k.w + 4, k.h + 2, '#1b1230'); R(k.x, k.y, k.w, k.h, '#6b6785');
    R(k.x, k.y, 6, k.h, '#8a86a3'); R(k.x + k.w - 6, k.y, 6, k.h, '#524e6a');
    R(k.x + 16, k.y + 22, 3, 12, '#3a3552'); R(k.x + 19, k.y + 34, 3, 8, '#3a3552'); R(k.x + 12, k.y + 60, 10, 3, '#3a3552');
    [10, 24, 30].forEach((dx) => R(k.x + dx, k.y, 3, 14 + dx % 11, '#9a9db2'));
    R(k.x - 4, k.y + k.h, k.w + 8, 8, '#1b1230'); R(k.x - 2, k.y + k.h, k.w + 4, 4, '#8d90a7');
  });

  // piso
  R(0, 430, W, H - 430, '#5a566b');
  for (let y = 430, r = 0; y < H; y += 28, r++) {
    R(0, y, W, 3, '#4a4658');
    for (let x = (r % 2) * 40; x < W; x += 80) R(x, y, 3, 28, '#4a4658');
  }
  R(0, 426, W, 6, '#1b1735'); R(0, 432, W, 3, '#6f6a85');
}

let el = null;

// openChefao(onVenceu): chama onVenceu() quando o Coronel cai.
// Acabar as bombas só reinicia a batalha (não perde coração).
export function openChefao(onVenceu) {
  if (el) return;
  state.paused = true;

  if (!document.getElementById('cf-css')) {
    const st = document.createElement('style'); st.id = 'cf-css';
    st.textContent = `
#cf{position:fixed;inset:0;z-index:9997;background:#0d0818;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;font-family:"Press Start 2P",monospace}
#cf canvas{height:min(100vh,calc(100vw * ${H} / ${W}));aspect-ratio:${W}/${H};image-rendering:pixelated;touch-action:none;cursor:crosshair;box-shadow:0 0 0 4px #ffd23f}
#cf .cf-b{position:absolute;bottom:22px;width:78px;height:78px;font-size:26px;color:#fff;background:rgba(27,18,48,.8);border:3px solid #ffd23f;border-radius:10px;touch-action:none;user-select:none}
#cf .cf-l{left:18px}#cf .cf-r{right:18px}`;
    document.head.appendChild(st);
  }

  const root = document.createElement('div'); root.id = 'cf'; el = root;
  root.innerHTML = `<canvas width="${W}" height="${H}"></canvas>${TOUCH ? '<button class="cf-b cf-l">◀</button><button class="cf-b cf-r">▶</button>' : ''}`;
  document.body.appendChild(root);
  const cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  const bgc = bg.getContext('2d'); bgc.imageSmoothingEnabled = false;
  desenhaFundo(bgc);
  if (document.fonts && document.fonts.load) document.fonts.load('10px "Press Start 2P"').then(() => { if (el) desenhaFundo(bgc); }).catch(() => {});

  // sprites (se faltar algum, desenha um quadrado no lugar)
  const img = (src) => { const i = new Image(); i.src = src; return i; };
  const imgJog = img(`assets/sprites/${state.sex || 'menino'}.png`), imgBomba = img('assets/props/bomba.png');
  const jogCinza = document.createElement('canvas'); jogCinza.width = 32; jogCinza.height = 44;
  imgJog.onload = () => {                                   // versão cinza do jogador (melado)
    const c = jogCinza.getContext('2d'); c.drawImage(imgJog, 0, 44, 32, 44, 0, 0, 32, 44);
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(141,144,167,.9)'; c.fillRect(0, 0, 32, 44);
  };
  const ok = (i) => i.complete && i.naturalWidth > 0;

  let g, raf = 0, ultimo = 0;
  const teclas = new Set();
  let tEsq = false, tDir = false;

  const novo = () => ({
    px: W / 2, boss: { x: W / 2, dir: 1, rev: 1, stun: 0 }, hits: 0, bombs: BOMBAS, bomb: null, gooey: 0,
    drops: [], splats: [], spawnT: 1.8, msg: '', msgT: 0, flash: 0, mode: 'play', modeT: 0, t: 0,
    aim: null, aiming: false, mouse: false, dica: 5,
  });
  g = novo();
  const fala = (t, s) => { g.msg = t; g.msgT = s; };

  // ---------- física da bomba (também usada pra linha pontilhada) ----------
  const passo = (b, dt) => {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < RB) { b.x = RB; b.vx = Math.abs(b.vx); } else if (b.x > W - RB) { b.x = W - RB; b.vx = -Math.abs(b.vx); }
    if (b.y < RB) { b.y = RB; b.vy = Math.abs(b.vy); }
    for (const k of COLUNAS) {
      const cx = clamp(b.x, k.x, k.x + k.w), cy = clamp(b.y, k.y, k.y + k.h);
      const dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
      if (d2 >= RB * RB) continue;
      if (d2 === 0) { b.vy = -b.vy; b.y += b.vy * dt * 2; continue; }
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = cx + nx * RB; b.y = cy + ny * RB;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
    }
    if (b.y > H + 30) return 'caiu';
    const bx = g.boss.x, cx = clamp(b.x, bx - 28, bx + 28), cy = clamp(b.y, BOSS_Y - 28, BOSS_Y + 28);
    if ((b.x - cx) ** 2 + (b.y - cy) ** 2 < RB * RB) return 'acertou';
    return null;
  };

  const mira = () => {                                      // direção da mira (sempre pra cima, nunca quase horizontal)
    const ox = g.px, oy = CHAO_Y - 70, p = g.aim || { x: ox, y: oy - 100 };
    let a = Math.atan2(-(Math.min(p.y, oy - 10) - oy), p.x - ox);
    a = clamp(a, 0.25, Math.PI - 0.25);
    return { x: ox, y: oy, vx: Math.cos(a) * VEL_BOMBA, vy: -Math.sin(a) * VEL_BOMBA };
  };

  const atira = () => {
    if (g.mode !== 'play' || g.bomb || g.gooey > 0 || g.bombs <= 0 || !g.aim) return;   // melado não atira (e não perde bomba)
    if (g.aim.y > CHAO_Y - 80) return;                                                   // soltou abaixo do jogador: cancela
    g.bomb = { ...mira(), life: 0, giro: 0 }; g.bombs--;
  };

  const spawnPingos = (fase) => {
    const xs = [];
    for (let i = 0; i < PINGOS_POR_ONDA[fase]; i++) {
      let x = i === 0 ? clamp(g.px + (Math.random() * 60 - 30), 28, W - 28) : 28 + Math.random() * (W - 56);
      for (let t = 0; t < 8 && xs.some((o) => Math.abs(o - x) < 44); t++) x = 28 + Math.random() * (W - 56);
      xs.push(x);
      g.drops.push({ x, t: 0, aviso: AVISO_PINGO[fase], queda: 0.28 });
    }
  };

  const reinicia = () => { const dica = g.dica; g = novo(); g.dica = Math.min(dica, 2); fala('BORA DE NOVO!', 1); };

  // ---------- atualização ----------
  const atualiza = (dt) => {
    g.t += dt; g.flash = Math.max(0, g.flash - dt * 2.5); g.msgT = Math.max(0, g.msgT - dt); g.gooey = Math.max(0, g.gooey - dt); g.dica = Math.max(0, g.dica - dt);
    if (g.mode === 'win') { g.modeT += dt; if (g.modeT > 2.4) fecha(); return; }
    if (g.mode === 'lose') { g.modeT -= dt; if (g.modeT <= 0) reinicia(); return; }

    const dir = ((teclas.has('ArrowRight') || teclas.has('d') || teclas.has('D') || tDir) ? 1 : 0) - ((teclas.has('ArrowLeft') || teclas.has('a') || teclas.has('A') || tEsq) ? 1 : 0);
    g.px = clamp(g.px + dir * VEL_JOGADOR * dt, 30, W - 30);

    const fase = Math.min(g.hits, CORACOES - 1), B = g.boss;
    B.stun = Math.max(0, B.stun - dt);
    B.x += B.dir * VEL_CORONEL[fase] * dt;                  // anda de um lado pro outro, como um caranguejo
    if (B.x < 50) { B.x = 50; B.dir = 1; } else if (B.x > W - 50) { B.x = W - 50; B.dir = -1; }
    if (fase === 2) { B.rev -= dt; if (B.rev <= 0) { B.dir = Math.random() < 0.5 ? -1 : 1; B.rev = 0.5 + Math.random() * 0.9; } }   // muda de direção de repente

    g.spawnT -= dt;
    if (g.spawnT <= 0) { g.spawnT = INTERVALO_PINGO[fase]; spawnPingos(fase); }
    g.drops = g.drops.filter((d) => {
      d.t += dt;
      if (d.t < d.aviso + d.queda) return true;
      if (Math.abs(g.px - d.x) < 24) { g.gooey = TEMPO_MELADO; fala('MELADO!', 0.8); }
      g.splats.push({ x: d.x, t: 1.6 });
      return false;
    });
    g.splats.forEach((s) => { s.t -= dt; }); g.splats = g.splats.filter((s) => s.t > 0);

    if (g.bomb) {
      const b = g.bomb; b.life += dt; b.giro += dt * 12;
      const n = Math.ceil(dt / (1 / 120));
      let ev = null;
      for (let i = 0; i < n && !ev; i++) ev = passo(b, dt / n);
      if (ev === 'acertou') {
        g.bomb = null; g.hits++; g.flash = 1; B.stun = 0.7; g.spawnT = Math.max(g.spawnT, 1.2);
        if (g.hits >= CORACOES) { g.mode = 'win'; g.modeT = 0; g.drops = []; fala('CORONEL DERROTADO!', 3); } else fala('ACERTOU!', 0.9);
      } else if (ev === 'caiu' || b.life > 6) g.bomb = null;
    }
    if (g.mode === 'play' && !g.bomb && g.bombs <= 0) { g.mode = 'lose'; g.modeT = 2.2; g.drops = []; fala('ACABARAM AS BOMBAS! BORA DE NOVO!', 2.2); }
  };

  // ---------- desenho ----------
  const texto = (t, x, y, tam, cor, al = 'center') => {
    ctx.font = `${tam}px "Press Start 2P", monospace`; ctx.textAlign = al; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(t, x, y); ctx.fillStyle = cor; ctx.fillText(t, x, y);
  };
  const coracao = (x, y, cheio) => {
    ['.kk.kk.', 'kRRkRRk', 'kRRRRRk', '.kRRRk.', '..kRk..', '...k...'].forEach((ln, r) => [...ln].forEach((ch, c) => {
      if (ch === '.') return; ctx.fillStyle = ch === 'k' ? '#0f0a1c' : cheio ? '#ff4fa3' : '#3a3552'; ctx.fillRect(x + c * 3, y + r * 3, 3, 3);
    }));
  };
  const desenhaCoronel = (x, y, alpha = 1, giro = 0) => {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(giro);
    CORONEL.forEach((ln, r) => [...ln].forEach((ch, c) => { if (ch !== '.') { ctx.fillStyle = CORES[ch]; ctx.fillRect(-32 + c * 4, -32 + r * 4, 4, 4); } }));
    ctx.restore();
  };

  const desenha = () => {
    ctx.drawImage(bg, 0, 0);

    // sombras de aviso dos pingos
    g.drops.forEach((d) => {
      const k = clamp(d.t / d.aviso, 0, 1), pisca = Math.sin(g.t * 24) * 0.5 + 0.5;
      ctx.fillStyle = `rgba(27,18,48,${0.35 + 0.4 * k})`; ctx.beginPath(); ctx.ellipse(d.x, CHAO_Y - 2, 10 + 16 * k, 4 + 6 * k, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = `rgba(255,51,85,${0.4 + 0.5 * pisca})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(d.x, CHAO_Y - 2, 10 + 16 * k, 4 + 6 * k, 0, 0, 7); ctx.stroke();
      if (d.t > d.aviso) {                                  // pingo caindo
        const f = (d.t - d.aviso) / d.queda, y = BOSS_Y + 30 + (CHAO_Y - 8 - BOSS_Y - 30) * f;
        ctx.fillStyle = '#9a9db2'; ctx.fillRect(d.x - 6, y - 10, 12, 16); ctx.fillRect(d.x - 3, y - 16, 6, 6); ctx.fillStyle = '#c8cadb'; ctx.fillRect(d.x - 4, y - 8, 3, 8);
      }
    });
    g.splats.forEach((s) => {
      ctx.globalAlpha = clamp(s.t, 0, 1); ctx.fillStyle = '#9a9db2';
      ctx.beginPath(); ctx.ellipse(s.x, CHAO_Y - 2, 22, 7, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#7c7893'; ctx.fillRect(s.x - 8, CHAO_Y - 4, 16, 3); ctx.globalAlpha = 1;
    });

    // Coronel
    if (g.mode === 'win') {
      const k = clamp(g.modeT / 1.4, 0, 1);
      desenhaCoronel(g.boss.x, BOSS_Y + k * 360, 1 - k * 0.8, k * 4);
    } else if (!(g.boss.stun > 0 && Math.floor(g.t * 20) % 2)) {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(g.boss.x, BOSS_Y + 38, 26, 6, 0, 0, 7); ctx.fill();
      desenhaCoronel(g.boss.x, BOSS_Y + Math.sin(g.t * 6) * 2);
    }

    // linha pontilhada da trajetória
    if (g.mode === 'play' && !g.bomb && g.aim && (g.aiming || g.mouse) && g.gooey <= 0) {
      const s = mira(), sim = { x: s.x, y: s.y, vx: s.vx, vy: s.vy }, dt = 1 / 90;
      let px = sim.x, py = sim.y, acc = 0, total = 0;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 700 && total < 430; i++) {
        if (passo(sim, dt)) break;
        const d = Math.hypot(sim.x - px, sim.y - py); acc += d; total += d; px = sim.x; py = sim.y;
        if (acc >= 16) { acc = 0; ctx.fillRect(Math.round(sim.x) - 2, Math.round(sim.y) - 2, 4, 4); }
      }
    }

    // bomba em voo
    if (g.bomb) {
      ctx.save(); ctx.translate(g.bomb.x, g.bomb.y); ctx.rotate(g.bomb.giro);
      if (ok(imgBomba)) ctx.drawImage(imgBomba, -11, -11, 22, 22); else { ctx.fillStyle = '#ff4fa3'; ctx.fillRect(-RB, -RB, RB * 2, RB * 2); }
      ctx.restore();
    }

    // jogador
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(g.px, CHAO_Y - 1, 20, 6, 0, 0, 7); ctx.fill();
    if (g.gooey > 0 && ok(imgJog)) ctx.drawImage(jogCinza, 0, 0, 32, 44, g.px - 32, CHAO_Y - 88, 64, 88);
    else if (ok(imgJog)) ctx.drawImage(imgJog, 0, 44, 32, 44, g.px - 32, CHAO_Y - 88, 64, 88);
    else { ctx.fillStyle = g.gooey > 0 ? '#9a9db2' : '#3de0c8'; ctx.fillRect(g.px - 16, CHAO_Y - 60, 32, 60); }

    // HUD
    if (ok(imgBomba)) ctx.drawImage(imgBomba, 10, 8, 20, 20); else { ctx.fillStyle = '#ff4fa3'; ctx.fillRect(10, 8, 20, 20); }
    texto(`x${g.bombs}`, 36, 19, 12, '#fff', 'left');
    for (let i = 0; i < CORACOES; i++) coracao(W - 10 - (CORACOES - i) * 26, 8, i < CORACOES - g.hits);

    if (g.dica > 0 && g.mode === 'play') texto('USE AS PAREDES PRA ACERTAR O CORONEL!', W / 2, 508, 8, '#ffd23f');
    if (g.dica > 0 && g.mode === 'play') texto(TOUCH ? 'ARRASTA PRA MIRAR E SOLTA PRA ATIRAR' : 'MIRA COM O MOUSE, SOLTA PRA ATIRAR (A/D ANDA)', W / 2, 524, 7, '#fff');
    if (g.msgT > 0) texto(g.msg, W / 2, 250, g.msg.length > 20 ? 10 : 16, g.mode === 'lose' ? '#ff4fa3' : '#ffd23f');
    if (g.flash > 0) { ctx.fillStyle = `rgba(255,79,163,${0.6 * g.flash})`; ctx.fillRect(0, 0, W, H); }    // tela pisca em rosa
  };

  const loop = (t) => {
    const dt = Math.min(0.05, (t - (ultimo || t)) / 1000); ultimo = t;
    atualiza(dt); desenha();
    raf = requestAnimationFrame(loop);
  };

  // ---------- controles ----------
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); g.aiming = true; g.aim = pos(e); g.mouse = e.pointerType === 'mouse'; });
  cv.addEventListener('pointermove', (e) => { g.aim = pos(e); g.mouse = e.pointerType === 'mouse'; });
  cv.addEventListener('pointerup', (e) => { e.preventDefault(); if (g.aiming) { g.aim = pos(e); atira(); } g.aiming = false; if (e.pointerType !== 'mouse') g.aim = null; });
  cv.addEventListener('pointercancel', () => { g.aiming = false; });
  const seta = (sel, set) => {
    const b = root.querySelector(sel); if (!b) return;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => set(false)));
  };
  seta('.cf-l', (v) => { tEsq = v; }); seta('.cf-r', (v) => { tDir = v; });
  const kd = (e) => { if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(e.key)) { e.preventDefault(); teclas.add(e.key); } };
  const ku = (e) => teclas.delete(e.key);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  const fecha = () => {
    cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    root.remove(); el = null;
    if (onVenceu) onVenceu();
  };

  raf = requestAnimationFrame(loop);
}