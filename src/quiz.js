import { state } from './state.js';

// ---------- perguntas ----------
// resposta = índice da certa (0 = a, 1 = b, 2 = c, 3 = d). erro = texto quando erra.
export const QUIZ_OMIK = {
  titulo: 'OMIK',
  card: 'omik',
  perguntas: [
    {
      q: 'De onde é o Omik?',
      opcoes: ['Ceilândia, no Distrito Federal', 'Grajaú, em São Paulo', 'São Bernardo do Campo', 'Salvador'],
      resposta: 0,
      erro: 'Quase! O Omik nasceu e cresceu na Ceilândia, no DF.',
    },
    {
      q: 'Quem é a Onika?',
      opcoes: ['Um robô amarelo', 'A personagem mais conhecida do Omik, uma garotinha', 'Uma frase pintada nos muros', 'O nome de um coletivo'],
      resposta: 1,
      erro: 'Releia a tela 2: a Onika é a personagem que o Omik leva para os muros pelo mundo.',
    },
    {
      q: 'O que o Omik quer dizer ao afirmar que a arte de rua é "democrática"?',
      opcoes: ['Que só artistas famosos podem pintar', 'Que precisa de autorização para existir', 'Que ela está na rua, é de todos, e cada pessoa a interpreta do seu jeito', 'Que todos têm de pintar igual'],
      resposta: 2,
      erro: 'Pense no menino que se viu na Onika: a obra é do público, e cada um a lê do seu jeito.',
    },
  ],
};

export const QUIZ_OSXTRES = {
  titulo: 'OSXTRES',
  card: 'osxtres',
  perguntas: [
    {
      q: 'O que é o Osxtres?',
      opcoes: ['Um coletivo de artes visuais de São Paulo', 'Um cantor de rap do Rio de Janeiro', 'Uma empresa de tinta spray', 'Um robô cinza'],
      resposta: 0,
      erro: 'Quase! O Osxtres é um coletivo de artes visuais de São Paulo.',
    },
    {
      q: 'Qual é a ideia principal do trabalho deles?',
      opcoes: ['Criar sozinho, sem ninguém por perto', 'Criar em conjunto, unindo vários olhares em uma só obra', 'Copiar o estilo de outros artistas', 'Pintar só de noite'],
      resposta: 1,
      erro: 'Releia o card: o lance deles é criar em conjunto, unindo vários olhares em uma só obra.',
    },
    {
      q: 'Por que o trabalho do Osxtres fala de coletividade?',
      opcoes: ['Porque só um artista pode pintar o mural', 'Porque a arte vale mais quando está guardada', 'Porque as histórias do bairro são feitas por muita gente, e o mural só existe com essa soma', 'Porque todo mundo tem que pintar igual'],
      resposta: 2,
      erro: 'Lembre dos moradores que te deram as bombas: o mural só volta com a ajuda de todo mundo.',
    },
  ],
};

export const QUIZ_VERACIDADE = {
  titulo: 'VERACIDADE',
  card: 'veracidade',
  perguntas: [
    {
      q: 'Quem é o Veracidade?',
      opcoes: ['Mauro Neri, artista que desde 2002 deixa pelo menos um desenho por dia pela cidade', 'Um coletivo de artistas que só pinta em dia de festa', 'O dono da New Concrete', 'Um cantor de rap da quebrada'],
      resposta: 0,
      erro: 'Quase! O Veracidade é o Mauro Neri, que desde 2002 deixa pelo menos um desenho por dia pela cidade.',
    },
    {
      q: 'Quais são as marcas do trabalho do Veracidade?',
      opcoes: ['Retratos gigantes de gente famosa', 'Casinhas amarelas flutuando e frases que brincam com "ver a cidade"', 'Só letras enormes em preto e branco', 'Pinturas de animais da floresta'],
      resposta: 1,
      erro: 'Releia o card: o trabalho dele tem casinhas amarelas flutuando e frases que brincam com "ver a cidade".',
    },
    {
      q: 'O que significa a frase "Uma cidade sem suas histórias perde suas cores"?',
      opcoes: ['Que a cidade precisa de mais tinta cinza', 'Que só os prédios novos importam', 'Que, quando a arte e as histórias de um lugar somem, ele perde a identidade', 'Que as cores são só enfeite'],
      resposta: 2,
      erro: 'Pense nos muros cinzas do bairro: sem as pinturas, ninguém lembrava quem pintou o quê.',
    },
  ],
};

// ---------- tela do quiz ----------
let quizEl = null;
const VIDAS = 3;

// coração em pixel art (SVG)
const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const coracao = (cheio) => {
  const cor = cheio ? '#ff4fa3' : '#3a2a66';
  const r = HEART.map((l, y) => [...l].map((c, x) => (c === 'X' ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : '')).join('')).join('');
  return `<svg viewBox="0 0 7 6" width="28" height="24" shape-rendering="crispEdges" fill="${cor}" style="margin-left:6px">${r}</svg>`;
};

export function openQuiz(quiz, onFim) {
  if (quizEl) return;
  state.paused = true;
  if (!document.getElementById('quiz-css')) {
    const st = document.createElement('style'); st.id = 'quiz-css';
    st.textContent = `
#quiz{position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(13,8,24,.94);font-family:"Press Start 2P",monospace;overflow-y:auto}
#quiz .qz-box{width:min(94vw,640px);margin:auto;padding:18px;background:#1b1230;border:4px solid #ff4fa3;box-shadow:0 0 30px #ff4fa388;color:#fff}
#quiz .qz-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
#quiz .qz-top{color:#ffd23f;font-size:10px}
#quiz .qz-q{font-size:12px;line-height:1.8;margin-bottom:16px}
#quiz .qz-op{display:block;width:100%;margin:8px 0;padding:11px 12px;text-align:left;font-family:inherit;font-size:10px;line-height:1.7;color:#fff;background:#2a1d4a;border:3px solid #3de0c8;cursor:pointer}
#quiz .qz-op:hover:not(:disabled){background:#3a2a66}
#quiz .qz-op.ok{background:#1f7a52;border-color:#7dffb0}
#quiz .qz-op.no{background:#6b1f3a;border-color:#ff4fa3;opacity:.7}
#quiz .qz-op:disabled{cursor:default}
#quiz .qz-fb{min-height:44px;margin:12px 0 4px;font-size:10px;line-height:1.8;color:#ffd23f}
#quiz .qz-next{margin-top:8px;padding:12px 18px;font-family:inherit;font-size:11px;color:#1b1230;background:#3de0c8;border:3px solid #1a1a22;cursor:pointer}`;
    document.head.appendChild(st);
  }

  const root = document.createElement('div'); root.id = 'quiz';
  root.innerHTML = '<div class="qz-box"><div class="qz-head"><div class="qz-top"></div><div class="qz-hearts"></div></div><div class="qz-q"></div><div class="qz-ops"></div><div class="qz-fb"></div><button class="qz-next" style="display:none"></button></div>';
  document.body.appendChild(root); quizEl = root;
  const top = root.querySelector('.qz-top'), hearts = root.querySelector('.qz-hearts'), q = root.querySelector('.qz-q'), ops = root.querySelector('.qz-ops');
  const fb = root.querySelector('.qz-fb'), next = root.querySelector('.qz-next');

  const total = quiz.perguntas.length;
  let idx = 0, acertou = false, perdeu = false, vidas = VIDAS;

  const desenhaVidas = () => { hearts.innerHTML = Array.from({ length: VIDAS }, (_, i) => coracao(i < vidas)).join(''); };
  const mostra = () => {
    const p = quiz.perguntas[idx]; acertou = false; perdeu = false;
    top.textContent = `${quiz.titulo} • PERGUNTA ${idx + 1}/${total}`;
    q.textContent = p.q; fb.textContent = ''; next.style.display = 'none'; ops.innerHTML = '';
    desenhaVidas();
    p.opcoes.forEach((txt, i) => {
      const b = document.createElement('button'); b.className = 'qz-op';
      b.textContent = `${'ABCD'[i]}) ${txt}`;
      b.onclick = () => escolhe(i, b);
      ops.appendChild(b);
    });
  };
  const escolhe = (i, b) => {
    if (acertou || perdeu || b.disabled) return;
    const p = quiz.perguntas[idx];
    b.blur();
    if (i === p.resposta) {
      acertou = true; b.classList.add('ok'); fb.textContent = 'Mandou bem!';
      [...ops.children].forEach((x) => (x.disabled = true));
      next.textContent = idx === total - 1 ? 'FINALIZAR' : 'PRÓXIMA'; next.style.display = 'inline-block';
    } else {
      b.classList.add('no'); b.disabled = true; vidas--; desenhaVidas(); fb.textContent = p.erro;
      if (vidas <= 0) {                                   // zerou os corações: recomeça o quiz do zero
        perdeu = true; [...ops.children].forEach((x) => (x.disabled = true));
        fb.textContent = p.erro + ' Acabaram os corações, bora de novo!';
        next.textContent = 'TENTAR DE NOVO'; next.style.display = 'inline-block';
      }
    }
  };
  const avanca = () => {
    if (perdeu) { vidas = VIDAS; idx = 0; next.blur(); return mostra(); }
    if (!acertou) return;
    next.blur();
    if (++idx < total) return mostra();
    fim();
  };
  const tecla = (e) => {
    if (Date.now() - aberto < 400) return;
    if (['1', '2', '3', '4'].includes(e.key)) { const b = ops.children[+e.key - 1]; if (b) { e.preventDefault(); escolhe(+e.key - 1, b); } }
    else if (['Enter', ' ', 'e', 'E'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); avanca(); }
  };
  const fim = () => {
    window.removeEventListener('keydown', tecla, true);
    root.remove(); quizEl = null;
    if (!state.cards) state.cards = new Set();      // guarda o card conquistado (usado no quebra-cabeça final)
    if (quiz.card) state.cards.add(quiz.card);
    if (onFim) onFim();
  };
  const aberto = Date.now();
  window.addEventListener('keydown', tecla, true);
  next.onclick = avanca;
  mostra();
}