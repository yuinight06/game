import { state } from './state.js';

// ---------- os 3 cards (ordem = ordem no cartaz) ----------
const CARDS = [
  { id: 'omik', tema: 'IDENTIDADE', artista: 'OMIK', src: 'assets/cards/card_mikael_omik.png', cor: '#ff4fa3' },
  { id: 'osxtres', tema: 'COLETIVIDADE', artista: 'OSXTRES', src: 'assets/cards/card_osxtres.png', cor: '#3de0c8' },
  { id: 'veracidade', tema: 'EXPRESSÃO', artista: 'VERACIDADE', src: 'assets/cards/card_veracidade.png', cor: '#ffd23f' },
];
const FRASE = 'Uma cidade sem suas histórias perde suas cores.';
const TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

function css() {
  if (document.getElementById('fim-css')) return;
  const st = document.createElement('style'); st.id = 'fim-css';
  st.textContent = `
#fim{position:fixed;inset:0;z-index:9998;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2vh;padding:12px;background:rgba(13,8,24,.96);font-family:"Press Start 2P",monospace;color:#fff;touch-action:none;user-select:none;overflow:hidden}
#fim h2{margin:0;font-size:clamp(10px,2.2vw,18px);color:#ffd23f;text-align:center;line-height:1.6}
#fim .fx-sub{font-size:clamp(7px,1.3vw,11px);color:#cbb8ff;text-align:center;line-height:1.7}
#fim .fx-poster{display:flex;gap:8px;padding:10px;background:#1b1230;border:4px solid #ffd23f;box-shadow:0 0 30px #ffd23f55}
#fim .fx-slot{position:relative;width:min(26vw,25vh);aspect-ratio:3/4;border:3px dashed #5a4a8a;display:flex;align-items:flex-end;justify-content:center;padding-bottom:6px;box-sizing:border-box;transition:border-color .2s,background .2s}
#fim .fx-slot span{font-size:clamp(6px,1vw,9px);color:#8d7fc0;text-align:center;line-height:1.6}
#fim .fx-slot.alvo{border-color:#3de0c8;background:rgba(61,224,200,.12)}
#fim .fx-slot.cheio{border-style:solid;padding:0}
#fim .fx-tray{display:flex;gap:12px;min-height:calc(min(19vw,18vh) * 4 / 3)}
#fim .fx-card{width:min(19vw,18vh);aspect-ratio:3/4;object-fit:cover;border:3px solid #fff;border-radius:4px;cursor:grab;touch-action:none;-webkit-user-drag:none;box-shadow:0 6px 16px #000a}
#fim .fx-card.voando{position:fixed;z-index:10000;cursor:grabbing;pointer-events:none;transform:rotate(-4deg) scale(1.05)}
#fim .fx-slot .fx-card{width:100%;height:100%;border:none;border-radius:0;cursor:default;box-shadow:none}
#fim .fx-card.erro{animation:fx-treme .35s}
@keyframes fx-treme{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}
#fim .fx-cartaz{max-width:min(92vw,120vh);max-height:58vh;border:4px solid #ffd23f;box-shadow:0 0 40px #ffd23f66;image-rendering:auto;animation:fx-surge .9s ease-out}
@keyframes fx-surge{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:scale(1)}}
#fim .fx-fala{max-width:min(92vw,720px);padding:12px 14px;background:#efe6c8;color:#1a1a22;border:4px solid #1a1a22;font-size:clamp(8px,1.3vw,12px);line-height:1.8}
#fim .fx-frase{font-size:clamp(9px,1.6vw,14px);color:#ff4fa3;text-align:center;line-height:1.8;max-width:92vw}
#fim .fx-bts{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
#fim .fx-bt{font-family:inherit;font-size:clamp(8px,1.2vw,11px);padding:12px 16px;border:3px solid #1a1a22;cursor:pointer;color:#1b1230}
#fim .fx-baixar{background:#ffd23f}#fim .fx-seguir{background:#3de0c8}`;
  document.head.appendChild(st);
}

// ---------- quebra-cabeça: arrasta cada card pro terço certo do cartaz ----------
// onFim() é chamado quando o jogador fecha a tela do cartaz
export function openQuebraCabeca(onFim) {
  if (document.getElementById('fim')) return;
  state.paused = true;
  css();
  const root = document.createElement('div'); root.id = 'fim';
  root.innerHTML = `<h2>MONTE O CARTAZ</h2>
    <div class="fx-sub">${TOUCH ? 'Arrasta' : 'Arrasta com o mouse'} cada card pro lugar certo</div>
    <div class="fx-poster">${CARDS.map((c, i) => `<div class="fx-slot" data-id="${c.id}"><span>0${i + 1}<br>${c.tema}</span></div>`).join('')}</div>
    <div class="fx-tray"></div>`;
  document.body.appendChild(root);
  const tray = root.querySelector('.fx-tray'), slots = [...root.querySelectorAll('.fx-slot')];

  // cards embaralhados na bandeja (nunca na ordem certa)
  let ordem = [...CARDS];
  do ordem.sort(() => Math.random() - 0.5); while (ordem.every((c, i) => c === CARDS[i]));
  let colocados = 0;
  ordem.forEach((c) => {
    const img = new Image(); img.src = c.src; img.className = 'fx-card'; img.draggable = false; img.alt = c.artista;
    tray.appendChild(img);
    arrastavel(img, c);
  });

  function slotEm(x, y) { return slots.find((s) => { const r = s.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); }

  function arrastavel(img, card) {
    let id = null, ox = 0, oy = 0, lugar = null;
    img.addEventListener('pointerdown', (e) => {
      if (img.parentElement.classList.contains('fx-slot')) return;
      e.preventDefault(); id = e.pointerId;
      const r = img.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top;
      lugar = document.createElement('div'); lugar.style.cssText = `width:${r.width}px;height:${r.height}px`;
      tray.insertBefore(lugar, img);                               // segura o espaço na bandeja
      img.style.width = r.width + 'px'; img.classList.add('voando');
      move(e);
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', solta); window.addEventListener('pointercancel', solta);
    });
    function move(e) {
      if (e.pointerId !== id) return;
      img.style.left = (e.clientX - ox) + 'px'; img.style.top = (e.clientY - oy) + 'px';
      const s = slotEm(e.clientX, e.clientY);
      slots.forEach((x) => x.classList.toggle('alvo', x === s && !x.classList.contains('cheio')));
    }
    function solta(e) {
      if (e.pointerId !== id) return;
      id = null;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', solta); window.removeEventListener('pointercancel', solta);
      slots.forEach((x) => x.classList.remove('alvo'));
      img.classList.remove('voando'); img.style.left = img.style.top = img.style.width = '';
      const s = slotEm(e.clientX, e.clientY);
      if (s && !s.classList.contains('cheio') && s.dataset.id === card.id) {
        lugar.remove(); s.innerHTML = ''; s.appendChild(img); s.classList.add('cheio'); s.style.borderColor = card.cor;
        if (++colocados === CARDS.length) setTimeout(() => mostraCartaz(root, onFim), 600);
      } else {
        tray.insertBefore(img, lugar); lugar.remove();
        if (s) { img.classList.remove('erro'); void img.offsetWidth; img.classList.add('erro'); }   // lugar errado: treme e volta
      }
    }
  }
}

// ---------- cartaz final (gerado num canvas pra poder baixar) ----------
const carrega = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

async function geraCartaz() {
  if (document.fonts && document.fonts.load) { try { await document.fonts.load('40px "Press Start 2P"'); } catch (_) { /* segue sem */ } }
  const imgs = await Promise.all(CARDS.map((c) => carrega(c.src)));
  const CW = 600, CH = 800, M = 40, TOP = 230, BAIXO = 200;
  const W = CW * 3 + M * 4, H = TOP + CH + BAIXO;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#1b1230'; c.fillRect(0, 0, W, H);
  const tintas = ['#ff4fa3', '#ffd23f', '#3de0c8', '#3db8e0', '#ff8a3d'];
  for (let i = 0; i < 260; i++) {                                    // respingos de spray no fundo
    c.globalAlpha = 0.25 + Math.random() * 0.4; c.fillStyle = tintas[i % 5];
    const s = 4 + Math.floor(Math.random() * 4) * 4; c.fillRect(Math.random() * W, Math.random() * H, s, s);
  }
  c.globalAlpha = 1;
  const texto = (t, x, y, tam, cor) => {
    c.font = `${tam}px "Press Start 2P", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = tam / 3; c.strokeStyle = '#0d0818'; c.strokeText(t, x, y); c.fillStyle = cor; c.fillText(t, x, y);
  };
  texto('ENTRE MUROS', W / 2, 95, 72, '#ffd23f');
  texto('IDENTIDADE  •  COLETIVIDADE  •  EXPRESSÃO', W / 2, 180, 24, '#ffffff');
  CARDS.forEach((card, i) => {
    const x = M + i * (CW + M);
    c.fillStyle = card.cor; c.fillRect(x - 10, TOP - 10, CW + 20, CH + 20);
    if (imgs[i]) c.drawImage(imgs[i], x, TOP, CW, CH);
    else { c.fillStyle = '#3a2a66'; c.fillRect(x, TOP, CW, CH); texto(card.artista, x + CW / 2, TOP + CH / 2, 36, '#fff'); }
  });
  texto(FRASE, W / 2, TOP + CH + 80, 28, '#ff4fa3');
  texto('OMIK  •  OSXTRES  •  VERACIDADE', W / 2, TOP + CH + 145, 20, '#cbb8ff');
  return cv;
}

async function mostraCartaz(root, onFim) {
  root.innerHTML = '<h2>MONTANDO O CARTAZ...</h2>';
  const cv = await geraCartaz();
  const url = cv.toDataURL('image/png');
  root.style.touchAction = 'auto';
  root.innerHTML = `<h2>O CARTAZ SE REVELOU!</h2>
    <img class="fx-cartaz" alt="Cartaz Entre Muros" src="${url}">
    <div class="fx-fala">Dona Maria: É isso. Um cartaz feito de três vozes. Agora essas histórias são suas também.</div>
    <div class="fx-frase">"${FRASE}"</div>
    <div class="fx-bts"><button class="fx-bt fx-baixar">BAIXAR CARTAZ (GRÁTIS, PRA IMPRIMIR)</button><button class="fx-bt fx-seguir">CONTINUAR</button></div>`;
  root.querySelector('.fx-baixar').addEventListener('click', () => {
    cv.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'cartaz-entre-muros.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  });
  root.querySelector('.fx-seguir').addEventListener('click', () => {
    root.remove(); state.paused = false;
    if (onFim) onFim();
  });
}