import { state } from './state.js';
import { loadCard } from './cards.js';

const $ = (id) => document.getElementById(id);
// celular de verdade: dedo é o ponteiro principal e não tem mouse/hover (notebook com tela touch NÃO conta)
const isTouch = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// ---------- teclado ----------
const norm = (k) => (k.length === 1 ? k.toLowerCase() : k);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('dialog').classList.contains('hidden')) { $('dialog').classList.add('hidden'); state.paused = false; }
  if (e.key === 'Escape' && closeupEl) closeCloseup();
  if (document.activeElement === $('name')) { if (e.key === 'Enter') $('start').click(); return; }
  const k = norm(e.key);
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
  if (['ArrowLeft','ArrowRight','a','d'].includes(k)) state.lastAxis = 'x';
  if (['ArrowUp','ArrowDown','w','s'].includes(k)) state.lastAxis = 'y';
  state.keys.add(k);
  if (!e.repeat) {
    if (k === ' ') { pressJuggle(); pressAction('space'); }                   // espaço: interage a pé, dá GRAU de moto
    else if (k === 'e') pressAction('e');                      // E: interage / desce da moto
    else if (k === 'Enter') pressBomba();                      // ENTER: joga bomba de tinta
  }
});
window.addEventListener('keyup', (e) => state.keys.delete(norm(e.key)));
window.addEventListener('blur', () => { state.keys.clear(); state.btnA = false; });

// ---------- ação (E / ESPAÇO / botões A e B) ----------
let dialogDone = null, dialogLines = [], dialogIdx = 0;
export function pressAction(src = 'e') {
  if (closeupEl) return closeCloseup();
  if (!$('dialog').classList.contains('hidden')) return nextDialog();
  if (!$('card').classList.contains('hidden')) return;
  if (src === 'space' && state.riding) return;     // de moto, espaço/A = grau (o jogo lê a tecla segurada)

    state.action = true;
  state.actionSrc = (src === 'space' && !isTouch) ? 'space' : 'e';   // espaço no PC não manda a galera embora
}

// embaixadinha: ESPAÇO a pé (ou botão BOLA no celular). O jogo só aceita se a bola estiver perto
export function pressJuggle() {
  if (closeupEl || !$('dialog').classList.contains('hidden') || !$('card').classList.contains('hidden')) return;
  if (state.riding) return;
  state.juggle = true;
}
export function setJuggleUI(show) {
  const b = $('btnJ'); if (b) b.classList.toggle('hidden', !(isTouch && show));
}

// bomba de tinta: ENTER. Com diálogo aberto, o Enter só passa a fala
export function pressBomba() {
  if (closeupEl) return;
  if (!$('dialog').classList.contains('hidden')) return nextDialog();
  if (!$('card').classList.contains('hidden')) return;
  if (state.riding) return;
  state.bomba = true;
}

// o jogo avisa quando monta/desce da moto (mostra ou esconde o botão B no celular)
export function setRidingUI(riding) {
  state.riding = riding;
  const b = $('btnB'); if (b) b.classList.toggle('hidden', !(isTouch && riding));
  const bb = $('btnBomba'); if (bb) bb.classList.toggle('hidden', riding);
}

// ---------- close-up da caixa (zoom): fotos, bombas e bilhete ----------
const IMG_W = 1536, IMG_H = 1024;                    // tamanho da imagem caixa_close.png
const CAIXA_ZONAS = [                                // retângulos (em pixels da imagem) de cada item
  { x: 222, y: 255, w: 196, h: 180, tipo: 'foto' },
  { x: 425, y: 285, w: 183, h: 237, tipo: 'foto' },
  { x: 216, y: 440, w: 246, h: 228, tipo: 'foto' },
  { x: 625, y: 330, w: 415, h: 285, tipo: 'bombas' },
  { x: 1055, y: 345, w: 265, h: 305, tipo: 'bilhete' },
];
const BILHETE_TEXTO = 'Se as cores desaparecem, não deixe que as histórias também desapareçam.<br><br>Me encontre na praça.';
let closeupEl = null, closeupDone = null, closeupAt = 0;

export function openCaixaCloseup(onClose) {
  if (closeupEl) return;
  state.paused = true; closeupDone = onClose || null; closeupAt = Date.now();
  if (!document.getElementById('closeup-css')) {
    const st = document.createElement('style'); st.id = 'closeup-css';
    st.textContent = `
#closeup{position:fixed;inset:0;z-index:1000;background:#0d0818;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .35s}
#closeup.on{opacity:1}
#closeup .cu-wrap{position:relative;width:min(100vw,150vh);aspect-ratio:3/2}
#closeup .cu-img{width:100%;height:100%;display:block;image-rendering:pixelated;user-select:none;-webkit-user-drag:none}
#closeup .cu-z{position:absolute;box-sizing:border-box;cursor:pointer;border:3px dashed transparent;border-radius:8px}
#closeup .cu-z:hover,#closeup .cu-z.sel{border-color:#ffd23f;background:rgba(255,210,63,.08)}
#closeup .cu-zoom{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border:6px solid #efe6c8;box-shadow:0 0 0 4px #1a1a22,0 12px 40px #000;image-rendering:pixelated;background-repeat:no-repeat;pointer-events:none}
#closeup .cu-note{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-1.5deg);width:54%;box-sizing:border-box;padding:4% 5%;background:#efe3c0;border:5px solid #1a1a22;box-shadow:0 12px 40px #000;color:#2a2118;font-family:"Press Start 2P",monospace;font-size:clamp(10px,1.8vw,22px);line-height:1.9;pointer-events:none}
#closeup .cu-tip{position:absolute;transform:translate(-50%,-110%);padding:6px 10px;background:#1a1a22;border:3px solid #efe6c8;color:#fff;font-family:"Press Start 2P",monospace;font-size:clamp(8px,1.2vw,14px);white-space:nowrap;pointer-events:none}
#closeup .cu-zoom,#closeup .cu-note,#closeup .cu-tip{z-index:2}
#closeup .cu-off{display:none}
#closeup .cu-close{position:absolute;top:10px;right:10px;padding:8px 12px;background:#1a1a22;border:3px solid #efe6c8;color:#fff;font-family:"Press Start 2P",monospace;font-size:11px;cursor:pointer}
#closeup .cu-hint{position:absolute;left:0;right:0;bottom:10px;text-align:center;color:#fff;font-family:"Press Start 2P",monospace;font-size:clamp(8px,1.1vw,13px);text-shadow:2px 2px 0 #000;pointer-events:none}`;
    document.head.appendChild(st);
  }
  const root = document.createElement('div'); root.id = 'closeup';
  root.innerHTML = `<div class="cu-wrap"><img class="cu-img" src="assets/props/caixa_close.png" draggable="false">
    <div class="cu-zoom cu-off"></div><div class="cu-note cu-off">${BILHETE_TEXTO}</div><div class="cu-tip cu-off"></div></div>
    <button class="cu-close">FECHAR (E)</button>
    <div class="cu-hint">${isTouch ? 'Toca nas fotos e no bilhete' : 'Passa o mouse nas fotos e no bilhete'}</div>`;
  const wrap = root.querySelector('.cu-wrap'), zoom = root.querySelector('.cu-zoom'), note = root.querySelector('.cu-note'), tip = root.querySelector('.cu-tip');
  let sel = null;
  const hide = () => { zoom.classList.add('cu-off'); note.classList.add('cu-off'); tip.classList.add('cu-off'); if (sel) sel.classList.remove('sel'); sel = null; };
  const show = (z, el) => {
    hide(); sel = el; el.classList.add('sel');
    if (z.tipo === 'foto') {
      const W = Math.min(50, 53 * z.w / z.h);                       // largura em % (a altura nunca passa da tela)
      zoom.style.width = W + '%'; zoom.style.aspectRatio = `${z.w} / ${z.h}`;
      zoom.style.backgroundImage = 'url(assets/props/caixa_close.png)';
      zoom.style.backgroundSize = `${IMG_W / z.w * 100}% ${IMG_H / z.h * 100}%`;
      zoom.style.backgroundPosition = `${z.x / (IMG_W - z.w) * 100}% ${z.y / (IMG_H - z.h) * 100}%`;
      zoom.classList.remove('cu-off');
    } else if (z.tipo === 'bilhete') note.classList.remove('cu-off');
    else { tip.textContent = '8 BOMBAS DE TINTA'; tip.style.left = ((z.x + z.w / 2) / IMG_W * 100) + '%'; tip.style.top = (z.y / IMG_H * 100) + '%'; tip.classList.remove('cu-off'); }
  };
  CAIXA_ZONAS.forEach((z) => {
    const el = document.createElement('div'); el.className = 'cu-z';
    el.style.cssText = `left:${z.x / IMG_W * 100}%;top:${z.y / IMG_H * 100}%;width:${z.w / IMG_W * 100}%;height:${z.h / IMG_H * 100}%`;
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(z, el); });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
    el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { e.stopPropagation(); sel === el ? hide() : show(z, el); } });
    wrap.appendChild(el);
  });
  root.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') hide(); });
  root.querySelector('.cu-close').addEventListener('click', closeCloseup);
  document.body.appendChild(root); closeupEl = root;
  requestAnimationFrame(() => root.classList.add('on'));
}
export function closeCloseup() {
  if (!closeupEl || Date.now() - closeupAt < 500) return;           // evita fechar sem querer no mesmo E
  const el = closeupEl, cb = closeupDone; closeupEl = null; closeupDone = null;
  el.classList.remove('on');
  setTimeout(() => { el.remove(); state.paused = false; if (cb) cb(); }, 350);
}

// ---------- diálogo estilo GBA ----------
export function showDialog(lines, done) {
  console.log('SHOWDIALOG', JSON.stringify(lines)); console.trace();
  dialogLines = (lines || []).filter((l) => typeof l === 'string' && l.trim());
  dialogIdx = 0; dialogDone = done || null;
  if (!dialogLines.length) { $('dialog').classList.add('hidden'); dialogDone = null; if (done) done(); return; }
  state.paused = true; $('dialog').classList.remove('hidden'); typeLine();
}
let typer = null;
function typeLine() {
  const full = dialogLines[dialogIdx]; const el = $('dialog-text'); let i = 0;
  clearInterval(typer); el.textContent = '';
  typer = setInterval(() => { el.textContent = full.slice(0, ++i); if (i >= full.length) clearInterval(typer); }, 22);
}
function nextDialog() {
  const full = dialogLines[dialogIdx];
  if (typeof full !== 'string') {
    clearInterval(typer); $('dialog').classList.add('hidden'); state.paused = false;
    const cb0 = dialogDone; dialogDone = null; if (cb0) cb0(); return;
  }
  if ($('dialog-text').textContent.length < full.length) { clearInterval(typer); $('dialog-text').textContent = full; return; }
  if (++dialogIdx < dialogLines.length) return typeLine();
  $('dialog').classList.add('hidden'); state.paused = false;
  const cb = dialogDone; dialogDone = null; if (cb) cb();
}
$('dialog').addEventListener('pointerdown', (e) => { e.preventDefault(); nextDialog(); });

// ---------- HUD ----------
export function setHint(text) {
  const h = $('hint'); if (!text) return h.classList.add('hidden');
  let t = text;
  if (isTouch) t = state.riding ? text.replace('E:', 'B:').replace('ESPAÇO:', 'A:') : text.replace(/^E:/, 'A:').replace('ESPAÇO:', 'BOLA:');
  h.textContent = t; h.classList.remove('hidden');
}
export function updateHud() {
  $('hud-name').textContent = state.name;
  $('hud-murais').textContent = `CARDS ${state.cards.size}/3`;
  $('hud-gols').textContent = `GOLS ${state.gols || 0}`;
  // bombas de tinta (o elemento é criado aqui, não precisa mexer no index.html)
  let b = $('hud-bombas');
  if (!b) {
    const ref = $('hud-gols');
    b = document.createElement('span'); b.id = 'hud-bombas'; b.className = ref.className;
    ref.parentNode.insertBefore(b, ref.nextSibling);
  }
  b.innerHTML = `<img src="assets/props/bomba_hud.png" style="height:12px;vertical-align:middle;image-rendering:pixelated"> BOMBAS ${state.bombas}`;
}

// ---------- card do mural ----------
export async function openMural(muralId, onClose) {
  const c = await loadCard(muralId); if (!c) return onClose && onClose();
  state.paused = true;
  $('card-title').textContent = c.title; $('card-artist').textContent = c.artist; $('card-text').textContent = c.text;
  const quiz = $('card-quiz'), opts = $('card-options'), fb = $('card-feedback');
  opts.innerHTML = ''; fb.textContent = '';
  if (c.question && c.options) {
    quiz.classList.remove('hidden'); $('card-question').textContent = c.question;
    c.options.forEach((o, i) => {
      const b = document.createElement('button'); b.textContent = o;
      b.onclick = () => {
        const ok = i === c.answer; b.classList.add(ok ? 'ok' : 'no');
        fb.textContent = ok ? 'Mandou bem! +1 ponto.' : 'Quase! Tenta de novo.';
        if (ok) [...opts.children].forEach((x) => (x.disabled = true));
      };
      opts.appendChild(b);
    });
  } else quiz.classList.add('hidden');
  $('card').classList.remove('hidden');
  $('card-close').onclick = () => { $('card').classList.add('hidden'); state.paused = false; onClose && onClose(); };
}

// ---------- joystick + botões A e B ----------
function setupTouch() {
  if (!isTouch) return;
  $('touch').classList.remove('hidden');
  const stick = $('stick'), knob = $('knob'); let id = null;
  const move = (e) => {
    const r = stick.getBoundingClientRect(); const R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / R, ny = dy / R; state.stick = { x: nx, y: ny };
    state.lastAxis = Math.abs(nx) >= Math.abs(ny) ? 'x' : 'y';
  };
  const end = () => { id = null; knob.style.transform = ''; state.stick = { x: 0, y: 0 }; };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); move(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);

  // A: interage a pé / segura pra dar GRAU de moto
  const A = $('btnA');
  A.addEventListener('pointerdown', (e) => {
    e.preventDefault(); try { A.setPointerCapture(e.pointerId); } catch (_) {}
    state.btnA = true; pressAction('space');
  });
  const upA = () => { state.btnA = false; };
  A.addEventListener('pointerup', upA); A.addEventListener('pointercancel', upA); A.addEventListener('lostpointercapture', upA);

  // B: descer da moto (só aparece de moto)
  const B = $('btnB');
    if (B) B.addEventListener('pointerdown', (e) => { e.preventDefault(); pressAction('e'); });

  // BOMBA: joga bomba de tinta (igual ao ENTER no PC)
  const BB = $('btnBomba');
  if (BB) BB.addEventListener('pointerdown', (e) => { e.preventDefault(); pressBomba(); });

  // BOLA: embaixadinha (só aparece perto da bola)
  const J = $('btnJ');
  if (J) J.addEventListener('pointerdown', (e) => { e.preventDefault(); pressJuggle(); });
}

// ---------- tela inicial ----------
export function setupTitle(onStart) {
  let sex = 'menino';
  document.title = 'Entre Muros';
  const h1 = document.querySelector('#title h1'); if (h1) h1.textContent = 'ENTRE MUROS';
  const saved = JSON.parse(localStorage.getItem('pdq') || '{}');
  if (saved.name) $('name').value = saved.name;
  if (saved.sex) sex = saved.sex;
  const chars = [...document.querySelectorAll('.char')];
  const paint = () => chars.forEach((c) => c.classList.toggle('selected', c.dataset.sex === sex));
  chars.forEach((c) => c.addEventListener('click', () => { sex = c.dataset.sex; paint(); }));
  paint();
  $('start').addEventListener('click', () => {
    const name = $('name').value.trim() || (sex === 'menino' ? 'Mano' : 'Mina');
    state.sex = sex; state.name = name; state.started = true;
    localStorage.setItem('pdq', JSON.stringify({ sex, name }));
    $('title').classList.add('hidden'); $('hud').classList.remove('hidden'); updateHud(); setupTouch();
    onStart();
  });
}