import { state } from './state.js';

// ---------- ajustes (mexe aqui pra mudar a dificuldade) ----------
const BOMBAS = 3;                      // bombas da batalha (não gasta as bombas do jogo)
const DRONES = 3;                      // drones pra derrubar
const TEMPOS = [1500, 1000, 700];      // tempo na tela de cada drone (ms). O 3º pula de lugar uma vez
const X_PISCA = 500;                   // tempo do X de tinta antes do drone aparecer (ms)
const FW = 40, ESC = 3;                // tamanho do frame do drone e escala na tela

let el = null;

export function openBatalha(onVenceu) {
  if (el) return;
  state.paused = true;
  if (!document.getElementById('bt-css')) {
    const st = document.createElement('style'); st.id = 'bt-css';
    st.textContent = `
#bt{position:fixed;inset:0;z-index:9997;overflow:hidden;background:#1b1230;font-family:"Press Start 2P",monospace;touch-action:none;user-select:none;cursor:crosshair}
#bt .bt-wall{position:absolute;left:0;right:0;top:0;height:58%;background:url(assets/props/muro_cinza.png) center/cover;image-rendering:pixelated}
#bt .bt-floor{position:absolute;left:0;right:0;top:58%;bottom:0;background:linear-gradient(#3a3a4a,#2a2a36)}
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
  root.innerHTML = `<div class="bt-wall"></div><div class="bt-floor"></div>
    <div class="bt-hud"><span class="bt-b"></span><span class="bt-d"></span></div>
    <div class="bt-msg"></div><div class="bt-x">X</div><div class="bt-drone"></div><div class="bt-flash"></div>`;
  document.body.appendChild(root);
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