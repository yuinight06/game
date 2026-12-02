import Phaser from 'phaser';
import map from './mapdata.json';
import { state, getMove, consumeAction } from './state.js';
import { showDialog, setHint, updateHud, openMural, setRidingUI, setJuggleUI, openCaixaCloseup } from './ui.js';
import { openQuiz, QUIZ_OMIK, QUIZ_OSXTRES, QUIZ_VERACIDADE } from './quiz.js';
import { openBatalha } from './batalha.js';
import { openChefao } from './chefao.js';
import { openQuebraCabeca } from './final.js';

const T = map.T;
const ROAD = new Set(['#', '-', '|', 'b', 'o']);          // moto só anda aqui
const TILE_KEY = { '#':'asfalto', '-':'asfalto_faixa_h', '|':'asfalto_faixa', c:'calcada', p:'piso_rachado', g:'grama', d:'terra', b:'bueiro', o:'poca', s:'escada' };
const WALK = 92, RIDE = 215, DOG_SPEED = 150, DOG_RETURN = 85;
const JUG = { PER: 0.7, JANELA: 0.62, LIMITE: 1.12 };   // embaixadinha: tempo de cada toque (s) e janela de acerto
const DRONE = { raio: 90, vPatrulha: 55, vPersegue: 88, vVolta: 70, pausa: 0.7, acerto: 46 };   // raio do campo (px), velocidades e área que a bomba acerta

// ---- limpa postes: nada colado em ponto de ônibus e luz nunca em cima de fio ----
(function limpaPostes() {
  const FIO_W = 96, FIO_H = 44, M = 24;
  const pontos = map.pontos || [{ ...map.ponto }];
  const livre = (nx, py) => { const ch = (map.ground[py] || '')[nx]; return !!ch && 'cpd'.includes(ch); };
  // 1) tira fio perto de ponto de ônibus (mesma calçada, até 4 tiles)
  map.fios = map.fios.filter((f) => !pontos.some((p) => Math.abs(f.y * T + FIO_H - p.y * T) < 20 && Math.abs(p.x - (f.x + 1.5)) <= 4));
  // 2) poste de luz nunca perto de ponto (2 tiles) nem em cima de fio
  const pertoPonto = (nx, py) => pontos.some((p) => p.y - 1 === py && Math.abs(p.x - nx) <= 2);
  const fioDe = (cx, base) => map.fios.find((f) => Math.abs(f.y * T + FIO_H - base) < 20 && cx > f.x * T - M && cx < f.x * T + FIO_W + M);
  const orig = map.postes;
  map.postes = orig.map(([x, y]) => {
    const base = (y + 1) * T, f = fioDe(x * T + T / 2, base);
    if (pertoPonto(x, y)) return null;
    if (!f) return [x, y];
    for (const nx of [f.x + 4, f.x - 2]) {
      if (livre(nx, y) && !pertoPonto(nx, y) && !fioDe(nx * T + T / 2, base) && !orig.some(([ox, oy]) => oy === y && ox !== x && Math.abs(ox - nx) < 3)) return [nx, y];
    }
    return null;
  }).filter(Boolean);
})();

// ---- separa poste de luz do poste de fios (nunca um em cima do outro) ----
(function separaPostes() {
  const FIO_W = 96, FIO_H = 44, M = 24;
  const livre = (nx, py) => { const ch = (map.ground[py] || '')[nx]; return !!ch && 'cpd'.includes(ch); };
  const fioDe = (cx, base) => map.fios.find((f) => Math.abs(f.y * T + FIO_H - base) < 20 && cx > f.x * T - M && cx < f.x * T + FIO_W + M);
  const orig = map.postes;
  map.postes = orig.map(([x, y]) => {
    const base = (y + 1) * T, f = fioDe(x * T + T / 2, base);
    if (!f) return [x, y];
    for (const nx of [f.x + 4, f.x - 2]) {
      if (livre(nx, y) && !fioDe(nx * T + T / 2, base) && !orig.some(([ox, oy]) => oy === y && ox !== x && Math.abs(ox - nx) < 3)) return [nx, y];
    }
    return null;
  }).filter(Boolean);
})();

// ---- DIA: brilho dos pontos de ônibus ----
const DIA = {
  glowAlpha: 0,          // brilho das luzes dos pontos (0 = sem brilho, só troca o sprite)
};

const TOUCH = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// ---- FASE 2: posição da placa (em tiles) ----
const FASE2 = { x: 58, y: 30 };



// ---- DONA MARIA: lugar (no centro da praça) e falas ----
const DONA_MARIA = { x: 512, y: 524 };   // em PIXELS: centro da roda da praça (pé dela)
const PRACA = { x: 352, y: 400 };        // canto de cima/esquerda da praça (px). Imagem 320x224 = 10x7 tiles
const MARIA_FALAS = [
  'Dona Maria:\nÔ, meu jovem! Então foi você que achou a caixa... Fui eu que deixei ali. Tava esperando alguém aparecer faz tempo.',
  'Dona Maria:\nOlha esses muros. Já foram os mais coloridos da quebrada. Cada desenho contava quem a gente é, de onde veio e o que não aceita ficar calado.',
  'Dona Maria:\nAí chegou a New Concrete falando em "modernizar" o bairro. Pra eles, grafite é sujeira. Mandaram passar tinta cinza em tudo, e quando a cor some, a história vai embora junto. Hoje tem moleque aqui que nem sabe quem pintou o quê.',
  'Dona Maria:\nMas nem tudo se perdeu, não. Três artistas deixaram aqui obras que valem ouro: o osxtres, o Mikael Omik e o Veracidade.',
  'Dona Maria:\nO Mikael Omik tem o papel de representar a identidade e pertencimento dentro da arte da periferia.',
  'Dona Maria:\nO osxtres apresentam um rico trabalho de produções ligada à coletividade, às relações humanas e às memórias compartilhadas.',
  'Dona Maria:\nE o Veracidade batalha pela liberdade de expressão e resistência cultural pelos muros do bairro.',
  'Dona Maria:\nAntes de taparem tudo, deixei cards sobre cada artista e escondi os três. É a memória desses artistas guardada. Juntos, eles formam uma coisa maior, mas isso eu deixo pra você descobrir.',
  'Dona Maria:\nSua missão é achar os três murais, conhecer a história de cada artista e mostrar que entendeu o recado deles. Mas fica ligado: Coronel Fachada espalhou os capangas dele pela quebrada, e eles vão tentar te atrapalhar.',
  'Dona Maria:\nSegue as setas de tinta que eu deixei pelo caminho. Elas levam até o primeiro mural.',
];
// o que ela repete depende de quantos cards o jogador já tem
const MARIA_REPETE = [
  ['Dona Maria:\nSegue as setas de tinta que eu deixei pelo caminho. Elas levam até o primeiro mural.'],
  ['Dona Maria:\nO Omik já tá contigo! Agora vai atrás do mural do Osxtres.'],
  ['Dona Maria:\nFalta só o Veracidade. O mural dele tá no prédio antigo atrás do campo de futebol, o QG da New Concrete. Cuidado com o Coronel!'],
];
// volta com os 3 cards (Fase 3, parte 2)
const MARIA_FINAL = [
  'Dona Maria:\nEu sabia que era você. Ô, meu jovem... você trouxe as três.',
  'Dona Maria:\nCada card guarda uma voz: identidade, coletividade e expressão. Separados, são histórias. Juntos, formam algo maior.',
  'Dona Maria:\nAgora junta tudo. Vai, encaixa cada um no lugar.',
];
const MARIA_DEPOIS = ['Dona Maria:\nOlha as cores voltando pra quebrada... Essas histórias agora são tuas também.'];

// grafite que aparece no muro quando ele ganha cor
const ARTE = {
  omik:       { fundo: ['#ffd23f', '#ff8a3d'], tinta: ['#ff4fa3', '#3db8e0', '#ffffff'], nome: 'OMIK', corNome: '#ff4fa3' },
  osxtres:    { fundo: ['#3de0c8', '#3db8e0'], tinta: ['#ff4fa3', '#ffd23f', '#1b1230'], nome: 'OSXTRES', corNome: '#ffd23f' },
  veracidade: { fundo: ['#9ad8ff', '#ff8a3d'], tinta: ['#ffd23f', '#ff4fa3', '#ffffff'], nome: 'VER A CIDADE', corNome: '#ffd23f' },
};

// ---- CAIXA + SETAS (começo do jogo) ----
const CAIXA = { x: 3, y: 33 };           // tile da caixa, logo abaixo do start (3,32)
const CAIXA_FALAS = [
  'Tem uma caixa abandonada aqui no meio da rua...',
  'Dentro tem uma foto de três murais, todos cobertos de cinza.',
  'E um bilhete:\n"Se as cores desaparecem, não deixe que as histórias também desapareçam. Me encontre na praça."',
  'Tinha também 8 BOMBAS DE TINTA na caixa! Tu pegou todas.',
  'Apareceram setas brancas de tinta no chão. Segue elas até a praça.',
];
const MARIA_SEM_CAIXA = ['Dona Maria:\nOlha só, tem uma caixa lá no começo da rua. Vai lá, abre ela e volta aqui.'];

// moto: folha normal 52x48 / folha do grau 62x45 (mesmo centro e mesmo chão)
const MOTO_W = 52, MOTO_H = 48, GRAU_W = 52, GRAU_H = 52;

export class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  // ---------------------------------------------------------------- preload
  preload() {
    ['asfalto','asfalto_faixa','asfalto_faixa_h','calcada','piso_rachado','grama','terra','bueiro','poca','escada']
      .forEach((n) => this.load.image('t_' + n, `assets/tiles/${n}.png`));
    ['casa_azul','casa_amarela','casa_rosa','casa_verde','casa_tijolo','muro_verde','muro_rosa','muro_amarelo','quadra','bar_ze','padaria','ponto_aceso','ponto_apagado','varal','fio','caixa_dagua']
      .forEach((n) => this.load.image(n, `assets/props/${n}.png`));
    this.load.image('praca', 'assets/props/praca.png');
    ['caixa','seta_cima','seta_baixo','seta_esq','seta_dir','bomba']
      .forEach((n) => this.load.image(n, `assets/props/${n}.png`));
    this.load.image('muro_cinza', 'assets/props/muro_cinza.png');
    this.load.image('qg_cinza', 'assets/props/qg_cinza.png');
    ['mesa','banco','mangueira','poste','pneu','lixeira']
      .forEach((n) => this.load.image('praca_' + n, `assets/props/praca_${n}.png`));
    this.load.spritesheet('bau', 'assets/sprites/bau_sheet.png', { frameWidth: 50, frameHeight: 50 });
    ['poste_apagado','moto_parada','bola'].forEach((n) => this.load.image(n, `assets/sprites/${n}.png`));
    ['menino','menina'].forEach((n) => this.load.spritesheet(n, `assets/sprites/${n}.png`, { frameWidth: 32, frameHeight: 44 }));
    ['menino_moto','menina_moto'].forEach((n) => this.load.spritesheet(n, `assets/sprites/${n}.png`, { frameWidth: MOTO_W, frameHeight: MOTO_H }));
    ['menino_grau','menina_grau'].forEach((n) => this.load.spritesheet(n, `assets/sprites/${n}.png`, { frameWidth: GRAU_W, frameHeight: GRAU_H }));
    ['menino','menina'].forEach((n) => this.load.spritesheet(n + '_throw', `assets/sprites/${n}_throw.png`, { frameWidth: 52, frameHeight: 48 }));
    this.load.spritesheet('cachorro', 'assets/sprites/cachorro.png', { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet('cachorro_sentado', 'assets/sprites/cachorro_sentado.png', { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet('dona_maria', 'assets/sprites/dona_maria.png', { frameWidth: 32, frameHeight: 44 });
    this.load.spritesheet('drone', 'assets/sprites/drone_sheet.png', { frameWidth: 40, frameHeight: 40 });
    this.load.spritesheet('jaula', 'assets/sprites/jaula_sheet.png', { frameWidth: 44, frameHeight: 45 });
  }

  // ----------------------------------------------------------------- create
  create() {
    const W = map.W * T, H = map.H * T;
    this.physics.world.setBounds(0, 0, W, H);
    this.cameras.main.setBounds(0, 0, W, H);
    this.cameras.main.setBackgroundColor('#0d0818');
    this.solids = this.physics.add.staticGroup();

    this.buildGround(W, H);
    this.buildWorld();
    this.buildFase1();
    this.buildFase2Muro();
    this.buildPredio();
    this.buildPracaDeco();
    this.buildNav();
    this.buildAnims();
    this.buildPlayer();
    this.buildMoto();
    this.buildBall();
    this.buildGoals();
    this.buildDog();
    this.buildDonaMaria();
    this.buildCaixa();
    this.buildSetas();
    this.buildBrilho();
    this.buildBusLight();
    this.buildDrone();
    this.buildMinimapa();
    this.buildBarreiras();
    this.liberaBarreira(2);
    this.liberaBarreira(3);
    window.cena = this;   // SÓ PRA TESTE (pode apagar depois)

    this.physics.add.collider(this.player, this.solids);
    this.dogs.forEach((d) => this.physics.add.collider(d.sprite, this.solids));
    this.physics.add.overlap(this.player, this.ball, () => this.kick());

    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);
    this.cameras.main.roundPixels = true;
    this.scene.pause();                          // espera a tela inicial
    this.game.events.once('start-game', () => this.startGame());
  }

  startGame() {
    this.scene.resume();
    this.player.setTexture(state.sex);
    this.setPlayerBody(false);
    this.nameLabel.setText(state.name);
    this.setIdle();
    updateHud();
    const pc = !TOUCH;
    showDialog([
      `Fala, ${state.name}! Chegou na quebrada. Aqui cada muro conta uma história.`,
      pc ? 'Anda com as SETAS ou WASD.' : 'Anda com o joystick.',
      pc ? 'Tem uma MOTO parada na rua. Chega perto e aperta E pra montar. Ela só anda na rua.'
         : 'Tem uma MOTO parada na rua. Chega perto e aperta o botão A pra montar. Ela só anda na rua.',
      pc ? 'De moto, segura ESPAÇO pra dar GRAU! Pra descer, aperta E. Aí dá pra explorar as vielas.'
         : 'De moto, segura o botão A pra dar GRAU! Pra descer, aperta o botão B. Aí dá pra explorar as vielas.',
      'Na quadra tem uma BOLA: é só encostar pra chutar. Cuidado: se tu passar de moto, o cachorro vem atrás!',
      pc ? 'Tem uma CAIXA na tua frente. Chega perto e aperta E pra abrir.'
         : 'Tem uma CAIXA na tua frente. Chega perto e aperta o botão A pra abrir.',
      'Teu objetivo: achar os 3 MURAIS nas vielas sem saída e descobrir a história de cada artista.',
    ]);
  }

  // ----------------------------------------------------------------- mundo
  buildGround(W, H) {
    const tex = this.textures.createCanvas('ground', W, H); const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    map.ground.forEach((row, y) => [...row].forEach((ch, x) => {
      ctx.drawImage(this.textures.get('t_' + TILE_KEY[ch]).getSourceImage(), x * T, y * T);
    }));
    tex.refresh();
    this.add.image(0, 0, 'ground').setOrigin(0).setDepth(-10);
    this.add.image(map.quadra.x * T, map.quadra.y * T, 'quadra').setOrigin(0).setDepth(-9);
    this.add.image(PRACA.x, PRACA.y, 'praca').setOrigin(0).setDepth(-9);
    this.court = new Phaser.Geom.Rectangle(map.quadra.x * T + 8, map.quadra.y * T + 8, map.quadra.w * T - 16, map.quadra.h * T - 16);
  }

  block(x, y, w, h) {
    const z = this.add.zone(x + w / 2, y + h / 2, w, h);
    this.physics.world.enable(z, Phaser.Physics.Arcade.STATIC_BODY);
    this.solids.add(z); return z;
  }

  buildWorld() {
    map.houses.forEach((h) => {
      this.add.image(h.x * T, h.y * T, h.k).setOrigin(0).setDepth((h.y + 4) * T);
      this.block(h.x * T, h.y * T, 3 * T, 4 * T);
      if (h.tank) this.add.image(h.x * T + 52, h.y * T + 4, 'caixa_dagua').setOrigin(0.5, 1).setDepth((h.y + 4) * T + 1);
    });
    this.murais = map.murais.map((m) => {
      this.add.image(m.x * T, m.y * T, m.k).setOrigin(0).setDepth((m.y + 2) * T);
      this.block(m.x * T, m.y * T, 2 * T, 2 * T);
      const mark = this.add.text(m.x * T + T, m.y * T + 6, '!', { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#ffd23f', stroke: '#000', strokeThickness: 4 })
        .setOrigin(0.5, 1).setResolution(2).setDepth(20000);
      this.tweens.add({ targets: mark, y: mark.y - 6, yoyo: true, repeat: -1, duration: 500 });
      return { id: m.id, mark, rect: new Phaser.Geom.Rectangle(m.x * T - 22, m.y * T - 22, 2 * T + 44, 2 * T + 44) };
    });
    map.postes.forEach(([x, y]) => {
      const cx = x * T + T / 2, by = (y + 1) * T;
      this.add.image(cx, by, 'poste_apagado').setOrigin(0.5, 1).setDepth(by);
      this.block(cx - 6, by - 8, 12, 8);
    });
    // pontos de ônibus (vários). Se o mapa for antigo, cai no ponto único.
    const pontos = map.pontos || [{ ...map.ponto, modo: 'pisca' }];
    this.buses = pontos.map((p) => {
      const px = p.x * T + T / 2, pb = p.y * T, modo = p.modo || 'pisca';
      const img = this.add.image(px, pb, modo === 'apagado' ? 'ponto_apagado' : 'ponto_aceso').setOrigin(0.5, 1).setDepth(pb);
      this.block(px - 30, pb - 16, 60, 14);
      return { img, px, pb, modo, glow: null };
    });
    map.varais.forEach((v) => this.add.image(v.x * T, v.y * T, 'varal').setOrigin(0).setDepth(9000));
    map.fios.forEach((f) => this.add.image(f.x * T, f.y * T, 'fio').setOrigin(0).setDepth(f.y * T + 44));
  }

  // ------------------------------------------------- FASE 2 (terreno vazio no fim da rua)
  // Placa 'FASE 2 EM BREVE' desenhada aqui no código (sem imagem). Mexe em FASE2 pra mudar lugar/texto.
  buildFase2() {
    const px = FASE2.x * T + T / 2, by = FASE2.y * T + T;         // pé da placa
    const g = this.add.graphics().setDepth(by);
    g.fillStyle(0x000000, 0.25).fillEllipse(px, by - 1, 44, 8);   // sombra
    g.fillStyle(0x4a3322, 1).fillRect(px - 14, by - 20, 4, 20).fillRect(px + 10, by - 20, 4, 20);   // pés de madeira
    g.fillStyle(0x1a1a22, 1).fillRect(px - 36, by - 58, 72, 40);  // borda
    g.fillStyle(0xefe6c8, 1).fillRect(px - 34, by - 56, 68, 36);  // tábua
    g.fillStyle(0xff4fa3, 1).fillRect(px - 34, by - 56, 68, 4);   // faixa de tinta
    const txt = (y, s, size, cor) => this.add.text(px, by - y, s, { fontFamily: '"Press Start 2P", monospace', fontSize: size, color: cor })
      .setOrigin(0.5).setResolution(2).setDepth(by + 1);
    txt(43, 'FASE 2', '8px', '#1a1a22');
    txt(30, 'EM BREVE', '6px', '#1a1a22');
    this.block(px - 36, by - 8, 72, 8);                            // ninguém atravessa a placa
  }

  // ------------------------------------------------- FASE 1 (muro cinza + baú na frente)
  buildFase1() {
    const f = map.fase1, m = f.muro;
    const mx = m.x * T, my = m.y * T, mw = m.w * T, mh = m.h * T;
    this.muroCinza = this.add.image(mx, my, 'muro_cinza').setOrigin(0).setDepth(my + mh);
    this.block(mx, my, mw, mh);
    const bx = f.caixa.x * T, by = f.caixa.y * T + T - 4;       // baú na frente, centrado no muro
    this.bau = this.add.sprite(bx, by, 'bau', 0).setOrigin(0.5, 1).setScale(0.7).setDepth(by);
    this.bauBlock = this.block(bx - 10, by - 8, 20, 8);
  }

  // ------------------------------------------------- FASE 2: muro cinza + baú na praça
  buildFase2Muro() {
    const f = map.fase2, m = f.muro;
    const mx = m.x * T, my = m.y * T, mw = m.w * T, mh = m.h * T;
    this.muroCinza2 = this.add.image(mx, my, 'muro_cinza').setOrigin(0).setDepth(my + mh);
    this.block(mx, my, mw, mh);
    const bx = f.caixa.x * T, by = f.caixa.y * T + T - 4;
    this.bau2 = this.add.sprite(bx, by, 'bau', 0).setOrigin(0.5, 1).setScale(0.7).setDepth(by);
    this.bau2Block = this.block(bx - 10, by - 8, 20, 8);
  }

  // ------------------------------------------------- FASE 3: QG da New Concrete (imagem qg_cinza.png, em cima da quadra)
  buildPredio() {
    const QG_ESCALA = 0.82;                                         // 1 = tamanho original (203x192). Mexe aqui pra aumentar/diminuir
    const q = map.quadra;
    const cx = (q.x + q.w / 2) * T, base = q.y * T;                 // atrás da quadra, pé do prédio colado no topo dela
    const w = 203 * QG_ESCALA, h = 192 * QG_ESCALA;
    this.qgImg = this.add.image(cx, base, 'qg_cinza').setOrigin(0.5, 1).setScale(QG_ESCALA).setDepth(base);
    this.block(cx - w / 2, base - h, w, h);                         // ninguém atravessa o prédio
    this.qgArea = { x: Math.floor((cx - w / 2) / T), y: Math.floor((base - h) / T), w: Math.ceil(w / T), h: Math.ceil(h / T) };

    // "!" em cima do portão e área de interação (na frente do portão)
    const mark = this.add.text(cx, base - h * 0.32, '!', { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#ffd23f', stroke: '#000', strokeThickness: 4 })
      .setOrigin(0.5, 1).setResolution(2).setDepth(20000);
    this.tweens.add({ targets: mark, y: mark.y - 6, yoyo: true, repeat: -1, duration: 500 });
    this.murais.push({ id: 'mural-3', mark, rect: new Phaser.Geom.Rectangle(cx - 44, base - 12, 88, 52) });
  }

  // ------------------------------------------------- MURO GANHA COR (fases 1, 2 e 3)
  // gera a versão colorida do muro cinza (ou do QG) desenhando o grafite do artista por cima
  pintaMuro(artista) {
    const dst = 'muro_cor_' + artista;
    if (this.textures.exists(dst)) return dst;
    const a = ARTE[artista], src = this.textures.get('muro_cinza').getSourceImage();
    const w = src.width, h = src.height;
    const tex = this.textures.createCanvas(dst, w, h), c = tex.getContext();
    c.imageSmoothingEnabled = false;
    c.drawImage(src, 0, 0);
    const x0 = 6, y0 = 7, x1 = w - 6, y1 = h - 6;
    const gr = c.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, a.fundo[0]); gr.addColorStop(1, a.fundo[1]);
    c.fillStyle = gr; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    let s = artista.length * 977 + 13;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 46; i++) {                                  // respingos
      const bs = 2 + Math.floor(r() * 3) * 2;
      c.fillStyle = a.tinta[i % a.tinta.length];
      c.fillRect(Math.round(x0 + r() * (x1 - x0 - bs)), Math.round(y0 + r() * (y1 - y0 - bs)), bs, bs);
    }
    for (let x = x0 + 3; x < x1 - 4; x += 9) {                      // escorridos
      c.fillStyle = a.tinta[(x / 9 | 0) % a.tinta.length];
      c.fillRect(x, y0, 3, 4 + Math.floor(r() * 10));
    }
    const R = (x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(x, y, ww, hh); };
    const mx = w / 2;
    if (artista === 'omik') {                                       // menininha (Onika)
      R(mx - 11, 11, 22, 8, '#1b1230'); R(mx - 14, 9, 8, 8, '#1b1230'); R(mx + 6, 9, 8, 8, '#1b1230');
      R(mx - 9, 16, 18, 16, '#1b1230'); R(mx - 8, 17, 16, 14, '#8a5a3c');
      R(mx - 5, 21, 3, 4, '#1b1230'); R(mx + 2, 21, 3, 4, '#1b1230'); R(mx - 2, 27, 4, 2, '#ff4fa3');
    } else if (artista === 'osxtres') {                             // três círculos juntos (coletividade)
      [[-12, '#ff4fa3'], [0, '#ffd23f'], [12, '#1b1230']].forEach(([dx, col]) => {
        c.fillStyle = col; c.beginPath(); c.arc(mx + dx, 21, 9, 0, Math.PI * 2); c.fill();
      });
    } else {                                                        // casinhas amarelas flutuando
      [[-40, 14], [-6, 10], [28, 16]].forEach(([dx, y]) => {
        R(mx + dx, y + 6, 14, 10, '#1b1230'); R(mx + dx + 1, y + 7, 12, 8, '#ffd23f');
        c.fillStyle = '#1b1230'; c.beginPath(); c.moveTo(mx + dx - 2, y + 7); c.lineTo(mx + dx + 7, y - 1); c.lineTo(mx + dx + 16, y + 7); c.fill();
        R(mx + dx + 5, y + 10, 4, 5, '#1b1230');
      });
    }
    c.font = `${a.nome.length > 8 ? 8 : 10}px "Press Start 2P", monospace`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 4; c.strokeStyle = '#1b1230'; c.strokeText(a.nome, mx, h - 17);
    c.fillStyle = a.corNome; c.fillText(a.nome, mx, h - 17);
    tex.refresh();
    return dst;
  }
  // QG da New Concrete tomado pela arte: respingos na fachada e a placa vira "ARTE VIVA"
  pintaQG() {
    const dst = 'qg_cor';
    if (this.textures.exists(dst)) return dst;
    const src = this.textures.get('qg_cinza').getSourceImage(), w = src.width, h = src.height;
    const tex = this.textures.createCanvas(dst, w, h), c = tex.getContext();
    c.imageSmoothingEnabled = false;
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-atop';                     // só pinta onde já tem prédio
    let s = 4242;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const cores = ['#ff4fa3', '#ffd23f', '#3de0c8', '#3db8e0', '#ff8a3d'];
    c.globalAlpha = 0.75;
    for (let i = 0; i < 70; i++) {
      const bs = 3 + Math.floor(r() * 4) * 2;
      c.fillStyle = cores[i % cores.length];
      c.fillRect(Math.round(r() * (w - bs)), Math.round(95 + r() * (h - 100)), bs, bs);
    }
    for (let x = 8; x < w - 8; x += 11) { c.fillStyle = cores[(x / 11 | 0) % cores.length]; c.fillRect(x, 120, 4, 6 + Math.floor(r() * 18)); }
    c.globalAlpha = 1;
    c.fillStyle = '#1b1230'; c.fillRect(66, 97, 72, 22);
    c.fillStyle = '#ff4fa3'; c.fillRect(68, 99, 68, 18);
    c.font = '7px "Press Start 2P", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffffff'; c.fillText('ARTE VIVA', 102, 109);
    tex.refresh();
    return dst;
  }
  // troca o cinza pela versão colorida com um fade e tinta espirrando
  colorir(img, key) {
    if (!img || img.texture.key === key) return;
    const novo = this.add.image(img.x, img.y, key).setOrigin(img.originX, img.originY).setScale(img.scaleX, img.scaleY).setDepth(img.depth + 0.5).setAlpha(0);
    this.tweens.add({ targets: novo, alpha: 1, duration: 900, onComplete: () => { img.setTexture(key); novo.destroy(); } });
    const b = img.getBounds();
    for (let i = 0; i < 6; i++) this.time.delayedCall(i * 120, () => this.splash(b.x + Math.random() * b.width, b.bottom - 4 + Math.random() * 10, true));
  }
  // fase concluída: muro ganha cor, HUD atualiza, mostra o card conquistado
  concluirFase(n, aoFim) {
    state.fases.add(n);
    this.liberaBarreira(n + 1);
    const alvo = { 1: [this.muroCinza, 'omik'], 2: [this.muroCinza2, 'osxtres'], 3: [this.qgImg, 'veracidade'] }[n];
    this.colorir(alvo[0], n === 3 ? this.pintaQG() : this.pintaMuro(alvo[1]));
    this.cameras.main.flash(300, 255, 79, 163);
    updateHud();
    const card = { 1: 'Card 01: IDENTIDADE', 2: 'Card 02: COLETIVIDADE', 3: 'Card 03: EXPRESSÃO' }[n];
    this.time.delayedCall(1000, () => showDialog([`O muro cinza ganhou cor de novo!\nTu conquistou o ${card}.`, ...(n < 3 ? [`A barreira da FASE ${n + 1} foi liberada!`] : [])], aoFim));
  }

  // ------------------------------------------------- FASE 2: decoração da praça (favela raiz)
  // [chave, x do centro (px), y do pé (px), largura da colisão, altura da colisão]
  buildPracaDeco() {
    const itens = [
      ['praca_mangueira', 1872, 736, 52, 16],
      ['praca_pneu',      1850, 776, 24, 10],
      ['praca_banco',     2146, 690, 60, 10],
      ['praca_mesa',      2120, 768, 80, 22],
      ['praca_lixeira',   2150, 822, 18, 8],
    ];
    itens.forEach(([k, x, y, bw, bh]) => {
      this.add.image(x, y, k).setOrigin(0.5, 1).setDepth(y);
      this.block(x - bw / 2, y - bh, bw, bh);
    });
  }

  // ------------------------------------------------- DONA MARIA (NPC, no centro da praça)
  buildDonaMaria() {
    const { x, y } = DONA_MARIA;
    this.maria = this.add.sprite(x, y, 'dona_maria', 0).setOrigin(0.5, 1).setDepth(y);
    this.block(x - 7, y - 8, 14, 8);
    this.mariaConheceu = false;
  }
  // E perto dela: sem abrir a caixa ela manda ir lá; primeira vez conta a história toda; depois só repete a dica
  falarDonaMaria() {
    if (this.finalFeito) return showDialog(MARIA_DEPOIS);
    if (state.fases.has(3)) {                                       // voltou com os 3 cards: quebra-cabeça e cartaz
      this.sumirSetas();
      return showDialog(MARIA_FINAL, () => openQuebraCabeca(() => this.fimDeJogo()));
    }
    if (!this.caixaAberta) return showDialog(MARIA_SEM_CAIXA);  
    const primeira = !this.mariaConheceu;
    this.mariaConheceu = true;
    showDialog(primeira ? MARIA_FALAS : MARIA_REPETE[Math.min(state.fases.size, 2)], () => this.setasProximaFase());
  }
  // cartaz montado: a quebrada toda recupera as cores
  fimDeJogo() {
    this.finalFeito = true; state.paused = false;
    this.colorir(this.muroCinza, this.pintaMuro('omik'));
    this.colorir(this.muroCinza2, this.pintaMuro('osxtres'));
    this.colorir(this.qgImg, this.pintaQG());
    this.cameras.main.flash(600, 255, 210, 63);
    const p = this.player;
    for (let i = 0; i < 14; i++) this.time.delayedCall(i * 90, () => this.splash(p.x + (Math.random() - 0.5) * 260, p.y + (Math.random() - 0.5) * 160, true));
    this.time.delayedCall(900, () => showDialog([
      '"Uma cidade sem suas histórias perde suas cores."',
      `Valeu, ${state.name}! Tu devolveu as cores pra Vila Spray. Pode continuar explorando a quebrada.`,
    ]));
  }

  // ------------------------------------------------- CAIXA do começo (E abre: bilhete + 8 bombas)
  buildCaixa() {
    const px = CAIXA.x * T + T / 2, by = CAIXA.y * T + T - 4;
    this.caixa = this.add.image(px, by, 'caixa').setOrigin(0.5, 1).setDepth(by);
    this.caixaBlock = this.block(px - 12, by - 8, 24, 8);
    this.caixaAberta = false;
  }
  abrirCaixa() {
    showDialog(CAIXA_FALAS, () => this.zoomCaixa());
  }
  // transição: zoom na caixa + escurece, abre o close; ao fechar o close entrega as bombas e mostra as setas
  zoomCaixa() {
    state.paused = true;
    const cam = this.cameras.main;
    cam.zoomTo(2.4, 600, 'Sine.easeIn');
    cam.fadeOut(600, 13, 8, 24);
    cam.once('camerafadeoutcomplete', () => {
      openCaixaCloseup(() => this.fimCaixa());
      // só limpa o zoom e o escurecido depois que o close já cobriu a tela (senão dá um flash)
      this.time.delayedCall(450, () => { cam.resetFX(); cam.setZoom(1); });
    });
  }
  fimCaixa() {
    this.caixaAberta = true;
    state.bombas = 8; updateHud();
    this.solids.remove(this.caixaBlock, true, true);     // tira a colisão
    this.caixa.destroy();
    this.mostrarSetas();
  }

  // ------------------------------------------------- SETAS até a Dona Maria
  buildSetas() {
    this.setas = [];
    const pts = [];
    const yH = 33 * T + T / 2;                                    // faixa de baixo da rua
    for (let x = 4.5 * T; x <= 14.5 * T; x += 2 * T) pts.push([x, yH, 'seta_dir']);
    for (let y = 33.5 * T; y >= 17.5 * T; y -= 2 * T) pts.push([16 * T, y, 'seta_cima']);   // sobe pela escada da padaria até a praça
    pts.forEach(([x, y, k]) => this.setas.push(this.add.image(x, y, k).setDepth(-5).setVisible(false)));
  }
  mostrarSetas() {
    this.setas.forEach((s, i) => {
      s.setVisible(true).setAlpha(0);
      this.tweens.add({
        targets: s, alpha: 1, duration: 300, delay: i * 80,
        onComplete: () => this.tweens.add({ targets: s, alpha: 0.55, duration: 650, yoyo: true, repeat: -1 }),
      });
    });
  }
  // setas pelo caminho mais curto de (sx,sy) até (gx,gy), em tiles. Uma seta a cada 2 tiles.
  setasAte(sx, sy, gx, gy) {
    this.sumirSetas();
    const path = this.findPath(sx, sy, gx, gy, true);
    if (!path || path.length < 2) return;
    const tiles = [sy * map.W + sx, ...path];
    const xy = (i) => [i % map.W, (i / map.W) | 0];
    for (let i = 1; i < tiles.length - 1; i += 2) {
      const [x, y] = xy(tiles[i]), [nx, ny] = xy(tiles[Math.min(i + 2, tiles.length - 1)]);
      const dx = nx - x, dy = ny - y;
      const k = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'seta_dir' : 'seta_esq') : (dy > 0 ? 'seta_baixo' : 'seta_cima');
      this.setas.push(this.add.image(x * T + T / 2, y * T + T / 2, k).setDepth(-5).setVisible(false));
    }
    this.mostrarSetas();
  }
  // setas até a próxima fase que ainda não foi feita (1, depois 2, depois 3)
  setasProximaFase() {
    const n = !state.fases.has(1) ? 1 : !state.fases.has(2) ? 2 : !state.fases.has(3) ? 3 : 0;
    if (!n) return;
    const q = map.quadra;
    const alvo = { 1: [map.fase1.caixa.x, map.fase1.caixa.y], 2: [map.fase2.caixa.x, map.fase2.caixa.y], 3: [q.x + q.w / 2, q.y] }[n].map(Math.floor);
    const p = this.player;
    console.log('SETAS: indo pra fase', n, 'de', Math.floor(p.x / T), Math.floor((p.y - 4) / T), 'até', alvo[0], alvo[1]);
    this.setasAte(Math.floor(p.x / T), Math.floor((p.y - 4) / T), alvo[0], alvo[1]);
  }
  sumirSetas() {
    this.setas.forEach((s, i) => {
      this.tweens.killTweensOf(s);
      this.tweens.add({ targets: s, alpha: 0, duration: 400, delay: i * 40, onComplete: () => s.destroy() });
    });
    this.setas = [];
  }

  // ------------------------------------------- navegação do cachorro (ruas)
  buildNav() {
    const { W, H } = map;
    this.navBlock = new Uint8Array(W * H);
    const mark = (x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < W && y < H) this.navBlock[y * W + x] = 1;
    };
    map.houses.forEach((h) => mark(h.x, h.y, 3, 4));
    map.murais.forEach((m) => mark(m.x, m.y, 2, 2));
    mark(map.fase1.muro.x, map.fase1.muro.y, map.fase1.muro.w, map.fase1.muro.h);
    mark(map.fase2.muro.x, map.fase2.muro.y, map.fase2.muro.w, map.fase2.muro.h);
    if (this.qgArea) mark(this.qgArea.x, this.qgArea.y, this.qgArea.w, this.qgArea.h);
    map.postes.forEach(([x, y]) => mark(x, y, 1, 1));
    mark(Math.floor(DONA_MARIA.x / T), Math.floor((DONA_MARIA.y - 4) / T), 1, 1);   // Dona Maria: cachorro desvia
    this.buses.forEach((b) => mark(Math.floor(b.px / T) - 1, Math.floor((b.pb - 16) / T), 3, 1));
  }
  // caminho mais barato (rua custa 1, calçada 2, resto 4): o cachorro prefere a rua
  // setas = true: caminho pras setas (rua e calçada custam igual, terra/grama um pouco mais)
  findPath(sx, sy, gx, gy, setas = false) {
    const { W, H } = map, N = W * H;
    const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    if (!inb(sx, sy) || !inb(gx, gy)) return null;
    const start = sy * W + sx, goal = gy * W + gx;
    const dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const cost = (i) => {
      const ch = map.ground[(i / W) | 0][i % W];
      if (setas) return ROAD.has(ch) || ch === 'c' || ch === 's' ? 1 : 1.6;
      return ROAD.has(ch) ? 1 : ch === 'c' ? 2 : 4;
    };
    const open = [start]; dist[start] = 0;
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (dist[open[k]] < dist[open[bi]]) bi = k;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (done[cur]) continue;
      done[cur] = 1;
      if (cur === goal) break;
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!inb(nx, ny)) continue;
        const ni = ny * W + nx;
        if (done[ni] || (this.navBlock[ni] && ni !== goal)) continue;
        const nd = dist[cur] + cost(ni);
        if (nd < dist[ni]) { dist[ni] = nd; prev[ni] = cur; open.push(ni); }
      }
    }
    if (!done[goal]) return null;
    const path = [];
    for (let i = goal; i !== -1; i = prev[i]) path.push(i);
    path.reverse(); path.shift();                       // tira o tile onde ele já está
    return path;
  }

  // ------------------------------------------------------------- animações
  buildAnims() {
    const a = (key, tex, frames, rate) => this.anims.create({ key, frames: frames.map((f) => ({ key: tex, frame: f })), frameRate: rate, repeat: -1 });
    ['menino', 'menina'].forEach((t) => {
      a(`${t}-down`, t, [1, 0, 2, 0], 8); a(`${t}-up`, t, [4, 3, 5, 3], 8); a(`${t}-side`, t, [7, 6, 8, 6], 8);
      a(`${t}_moto-side`, `${t}_moto`, [0, 1, 2, 1], 12); a(`${t}_moto-down`, `${t}_moto`, [3, 4, 5, 4], 12); a(`${t}_moto-up`, `${t}_moto`, [6, 7, 8, 7], 12);
    });
    a('dog-down', 'cachorro', [0, 1, 2, 1], 11); a('dog-up', 'cachorro', [3, 4, 5, 4], 11); a('dog-side', 'cachorro', [6, 7, 8, 7], 11);
  }

  // ---------------------------------------------------------------- jogador
  buildPlayer() {
    this.player = this.physics.add.sprite(map.start.x * T + T / 2, map.start.y * T + T - 4, 'menino', 0).setOrigin(0.5, 1);
    this.player.setCollideWorldBounds(true);
    this.facing = 'down'; this.riding = false; this.sideDir = 'right'; this.wheelie = 0;
    this.nameLabel = this.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '8px', color: '#fff', stroke: '#000', strokeThickness: 3 })
      .setOrigin(0.5, 1).setResolution(2).setDepth(20000);
  }
  // corpo de colisão sempre centrado embaixo do sprite (serve pra qualquer tamanho de frame)
  setPlayerBody(riding) {
    const b = this.player.body, [bw, bh] = riding ? [20, 10] : [12, 8];
    b.setSize(bw, bh); b.setOffset((this.player.width - bw) / 2, this.player.height - bh);
  }
  ensureMotoTex() {
    const key = `${state.sex}_moto`;
    if (this.player.texture.key !== key) { this.player.anims.stop(); this.player.setTexture(key, 0); this.setPlayerBody(true); }
  }
  setIdle() {
    const kind = this.facing === 'left' || this.facing === 'right' ? 'side' : this.facing;
    // a folha a pé é (frente, costas, lado); a de moto é (lado, frente, costas)
    if (this.riding) this.ensureMotoTex();
    const row = this.riding ? { side: 0, down: 1, up: 2 }[kind] : { down: 0, up: 1, side: 2 }[kind];
    this.player.anims.stop(); this.player.setFrame(row * 3);
    this.player.setFlipX(this.facing === 'left');
  }

  // -------------------------------------------------------------------- moto
  buildMoto() {
    this.moto = this.add.image(map.moto.x * T + T / 2, map.moto.y * T + T - 2, 'moto_parada').setOrigin(0.5, 1);
  }
  mountOrDismount() {
    this.wheelie = 0;
    if (!this.riding) {
      this.riding = true; this.moto.setVisible(false);
      this.player.setPosition(this.moto.x, this.moto.y);
      this.motoUltimo = this.roadScore(this.moto.x, this.moto.y) === 4 ? { x: this.moto.x, y: this.moto.y } : null;
      this.player.setTexture(`${state.sex}_moto`); this.setPlayerBody(true); this.setIdle();
    } else {
      this.riding = false;
      this.moto.setPosition(this.player.x, this.player.y).setVisible(true);
      const horiz = this.facing === 'left' || this.facing === 'right';
      this.player.setPosition(this.player.x + (horiz ? 0 : 22), this.player.y + (horiz ? 22 : 0));
      this.player.setTexture(state.sex); this.setPlayerBody(false); this.setIdle();
    }
    setRidingUI(this.riding);
    // desceu: quem estava atrás vai embora. Montou: quem estiver perto vem atrás de novo
    this.dogs.forEach((d) => {
      const dist = Phaser.Math.Distance.Between(d.sprite.x, d.sprite.y, this.player.x, this.player.y);
      if (d.chase && this.riding && dist < 170) { d.state = 'chase'; d.t = 0; d.path = null; d.repath = 0; }
      else if (!this.riding && d.state === 'chase') { d.state = 'return'; d.t = 0; d.path = null; d.repath = 0; }
    });
  }
  roadAt(x, y) {
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    return ROAD.has((map.ground[ty] || '')[tx]);
  }
  // quantos dos 4 cantos da moto estão no asfalto (4 = totalmente na rua)
  roadScore(x, y) { return [[-8, -2], [8, -2], [-8, -8], [8, -8]].filter(([dx, dy]) => this.roadAt(x + dx, y + dy)).length; }

  // -------------------------------------------------------------------- bola
  buildBall() {
    const b = { x: map.quadra.x + map.quadra.w / 2, y: map.quadra.y + map.quadra.h / 2 };   // centro exato da quadra
    this.ball = this.physics.add.sprite(b.x * T, b.y * T, 'bola').setCircle(5, 0, 0);
    this.ball.setBounce(0.85).setCollideWorldBounds(true);
    this.ball.body.setBoundsRectangle(new Phaser.Geom.Rectangle(this.court.x - 16, this.court.y, this.court.width + 32, this.court.height));
    this.ball.body.useDamping = true; this.ball.setDrag(0.3, 0.3);
    this.lastKick = 0;
  }
  kick() {
    if (this.time.now - this.lastKick < 120) return;
    this.lastKick = this.time.now;
    const p = this.player, v = Math.hypot(p.body.velocity.x, p.body.velocity.y);
    const ang = Phaser.Math.Angle.Between(p.x, p.y - 4, this.ball.x, this.ball.y);
    const sp = Math.max(150, v * 1.7 + 80);
    this.ball.setVelocity(Math.cos(ang) * sp, Math.sin(ang) * sp);
  }
    // ---------------------------------------------------------------- traves e gol
  buildGoals() {
    const q = map.quadra, qx = q.x * T, qy = q.y * T;
    const g = this.add.graphics().setDepth(-8);
    const CREME = 0xefe6c8, REDE = 0x2a2a36, MALHA = 0x5a5a70, BORDA = 0x1a1a22;
    const gol = (x0, x1, boca, backEsq) => {
      g.fillStyle(REDE, 1).fillRect(qx + x0, qy + 80, x1 - x0, 32);
      g.fillStyle(MALHA, 1);
      for (let x = x0; x < x1; x += 4) g.fillRect(qx + x, qy + 80, 1, 32);
      for (let y = 80; y < 112; y += 4) g.fillRect(qx + x0, qy + y, x1 - x0, 1);
      g.fillStyle(CREME, 1);
      g.fillRect(qx + x0, qy + 80, x1 - x0, 2); g.fillRect(qx + x0, qy + 110, x1 - x0, 2);
      g.fillRect(backEsq ? qx + x0 : qx + x1 - 2, qy + 80, 2, 32);
      [79, 109].forEach((y) => {
        g.fillStyle(BORDA, 1).fillRect(qx + boca - 2, qy + y - 1, 5, 6);
        g.fillStyle(CREME, 1).fillRect(qx + boca - 1, qy + y, 3, 4);
      });
    };
    gol(-8, 12, 12, true);        // gol da esquerda
    gol(274, 296, 274, false);    // gol da direita

    // paredes invisíveis: só deixam a bola e o jogador entrarem pela boca do gol
    this.goalWalls = this.physics.add.staticGroup();
    [[-8, 8, 20, 74], [-8, 110, 20, 74], [274, 8, 22, 74], [274, 110, 22, 74]].forEach(([x, y, w, h]) => {
      const z = this.add.zone(qx + x + w / 2, qy + y + h / 2, w, h);
      this.physics.world.enable(z, Phaser.Physics.Arcade.STATIC_BODY);
      this.goalWalls.add(z);
    });
    this.physics.add.collider(this.ball, this.goalWalls);
    this.physics.add.collider(this.player, this.goalWalls);
    this.goalLock = false;
  }
  checkGoal() {
    if (this.goalLock || this.juggling) return;
    const q = map.quadra, qx = q.x * T, qy = q.y * T, b = this.ball;
    const naBoca = b.y > qy + 82 && b.y < qy + 110;
    if (naBoca && (b.x < qx + 6 || b.x > qx + q.w * T - 6)) this.goal();
  }
  goal() {
    this.goalLock = true;
    state.gols = (state.gols || 0) + 1; updateHud();
    this.cameras.main.shake(180, 0.004);
    const t = this.add.text(this.ball.x, this.ball.y - 20, 'GOL!', { fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold', color: '#ffd23f', stroke: '#000', strokeThickness: 4 })
      .setOrigin(0.5).setResolution(2).setDepth(20000);
    this.tweens.add({ targets: t, y: t.y - 22, alpha: 0, duration: 1200, onComplete: () => t.destroy() });
    this.time.delayedCall(1400, () => {            // bola volta pro centro
      this.ball.setPosition((map.quadra.x + map.quadra.w / 2) * T, (map.quadra.y + map.quadra.h / 2) * T).setVelocity(0, 0);
      this.goalLock = false;
    });
  }
  // ---------------------------------------------------------------- embaixadinha (ritmo)
  updateJuggle(dt) {
    const p = this.player, b = this.ball;
    const pedido = state.juggle; state.juggle = false;
    if (!this.juggling) {
      const perto = !this.riding && !state.paused && Phaser.Math.Distance.Between(p.x, p.y - 6, b.x, b.y) < 44;
      if (perto !== this.nearBall) { this.nearBall = perto; setJuggleUI(perto); }
      if (pedido && perto && !this.goalLock) this.startJuggle();
      return;
    }
    const { PER, JANELA, LIMITE } = JUG;
    this.jugPh += dt / PER;                                   // 0 = bola subiu, 1 = bola nos pés
    const naJanela = this.jugPh >= JANELA && this.jugPh <= LIMITE;
    if (pedido) {
      if (naJanela) { this.jugN++; this.jugPh = 0; this.jugText.setText(`${this.jugN}`); }   // acertou: bola sobe de novo
      else return this.stopJuggle(true);                       // apertou cedo demais: caiu
    } else if (this.jugPh > LIMITE) return this.stopJuggle(true);   // passou do tempo: caiu
    const x = Math.min(this.jugPh, 1), h = 4 * x * (1 - x);   // 0 -> 1 -> 0
    b.setPosition(p.x, p.y - 4 - h * 30).setScale(1 + h * 0.25).setDepth(p.y + 1);
    this.jugShadow.setPosition(p.x, p.y - 1).setScale(1 - h * 0.4).setDepth(p.y)
      .setFillStyle(naJanela ? 0xffd23f : 0x000000, naJanela ? 0.85 : 0.35);
    if (!(p.body.velocity.x || p.body.velocity.y)) p.setFrame([1, 0, 2, 0][Math.floor(this.time.now / 125) % 4]);
    this.jugText.setPosition(p.x, p.y - 56);
  }
  startJuggle() {
    this.juggling = true; this.jugPh = 0; this.jugN = 1;
    this.ball.setVelocity(0, 0); this.ball.body.enable = false;
    this.jugShadow = this.add.ellipse(0, 0, 9, 4, 0x000000, 0.35);
    this.jugText = this.add.text(0, 0, '1', { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#ffd23f', stroke: '#000', strokeThickness: 4 })
      .setOrigin(0.5, 1).setResolution(2).setDepth(20000);
    this.nearBall = true; setJuggleUI(true);
  }
  stopJuggle(caiu) {
    if (!this.juggling) return;
    this.juggling = false;
    const p = this.player, b = this.ball, n = this.jugN;
    const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[this.facing] || [0, 1];
    b.setScale(1); b.body.enable = true;
    b.body.reset(p.x + d[0] * 16, p.y - 4 + d[1] * 12);         // bola cai na frente dele
    b.setVelocity(d[0] * 40, d[1] * 40);
    this.jugShadow.destroy(); this.jugText.destroy();
    this.nearBall = false; setJuggleUI(false);
    const t = this.add.text(p.x, p.y - 56, caiu ? `CAIU! ${n} TOQUES` : `${n} TOQUES`, { fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: caiu ? '#ff4fa3' : '#3de0c8', stroke: '#000', strokeThickness: 4 })
      .setOrigin(0.5, 1).setResolution(2).setDepth(20000);
    this.tweens.add({ targets: t, y: t.y - 16, alpha: 0, duration: 1200, onComplete: () => t.destroy() });
  }

  // ---------------------------------------------------------------- cachorros
  buildDog() {
    // 1º cachorro: posição do mapa. Os outros: mexe aqui pra mudar lugar/cor/velocidade
    const b = { x: map.dog.x, y: map.dog.y };
    const lista = [
      { x: b.x, y: b.y, tint: 0x8f6a52, vel: 1, cool: 0, sit: 0, chase: true },        // marrom chocolate
      { x: b.x + 1, y: b.y, tint: 0xd9b38c, vel: 0.9, cool: 0.8, sit: 1, chase: true },   // caramelo
    ];
    this.dogs = lista.map((c) => {
      const home = new Phaser.Math.Vector2(c.x * T + T / 2, c.y * T + T - 2);
      const sprite = this.physics.add.sprite(home.x, home.y, 'cachorro', 6).setOrigin(0.5, 1);
      sprite.body.setSize(14, 8).setOffset(9, 24);
      return { sprite, home, tint: c.tint, sit: c.sit, chase: c.chase, vel: c.vel, state: 'home', t: 0, cool: c.cool, lastBark: 0, path: null, repath: 0 };
    });
  }
  dogFace(d, vx, vy) {
    const s = d.sprite;
    if (d.tint) s.setTint(d.tint); else s.clearTint();
    if (Math.abs(vx) > Math.abs(vy)) { s.setFlipX(vx > 0); s.anims.play('dog-side', true); }
    else { s.setFlipX(false); s.anims.play(vy > 0 ? 'dog-down' : 'dog-up', true); }
  }
  bark(d) {
    const s = d.sprite;
    const t = this.add.text(s.x, s.y - 30, Phaser.Math.RND.pick(['AU!', 'AU AU!', 'AUU!']), { fontFamily: 'monospace', fontSize: '8px', color: '#ffd23f', stroke: '#000', strokeThickness: 3 })
      .setOrigin(0.5).setResolution(2).setDepth(20000);
    this.tweens.add({ targets: t, y: t.y - 14, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }
  dogTile(d) { return [Math.floor(d.sprite.x / T), Math.floor((d.sprite.y - 4) / T)]; }
  wp(i) { return { x: (i % map.W) * T + T / 2, y: ((i / map.W) | 0) * T + T - 4 }; }
  dogGo(d, tx, ty, speed) {
    const s = d.sprite, ang = Math.atan2(ty - s.y, tx - s.x);
    const vx = Math.cos(ang) * speed, vy = Math.sin(ang) * speed;
    s.setVelocity(vx, vy); this.dogFace(d, vx, vy);
  }
  // segue o caminho tile a tile. Devolve false quando acabou.
  dogFollow(d, speed) {
    const s = d.sprite;
    while (d.path && d.path.length) {
      const w = this.wp(d.path[0]);
      if (Math.hypot(w.x - s.x, w.y - s.y) < 6) { d.path.shift(); continue; }
      this.dogGo(d, w.x, w.y, speed); return true;
    }
    return false;
  }
  updateDog(d, dt) {
    const s = d.sprite, p = this.player;
    const dist = Phaser.Math.Distance.Between(s.x, s.y, p.x, p.y);
    d.cool -= dt;
    if (d.state === 'home') {
      s.setVelocity(0); s.anims.stop(); s.clearTint(); s.setFlipX(false); s.setTexture('cachorro_sentado', d.sit);
      if (d.chase && this.riding && d.cool <= 0 && dist < 170 && Math.hypot(p.body.velocity.x, p.body.velocity.y) > 120) {
        d.state = 'chase'; d.t = 0; d.path = null; d.repath = 0;
      }
    } else if (d.state === 'chase') {
      d.t += dt; d.repath -= dt;
      if (d.repath <= 0) {                                 // refaz o caminho até o jogador
        const [dx, dy] = this.dogTile(d);
        d.path = this.findPath(dx, dy, Math.floor(p.x / T), Math.floor((p.y - 4) / T));
        d.repath = 0.4;
      }
      if (dist < 48 || !this.dogFollow(d, DOG_SPEED * d.vel)) this.dogGo(d, p.x, p.y, DOG_SPEED * d.vel);   // perto: vai direto
      if (this.time.now - d.lastBark > 650) { d.lastBark = this.time.now; this.bark(d); }
      if (dist > 330 || d.t > 9 || (!this.riding && dist < 40)) {
        d.state = 'return'; d.t = 0; d.path = null; d.repath = 0;
      }
    } else {                                               // volta pro lugar dele PELA RUA
      d.t += dt; d.repath -= dt;
      const dd = Math.hypot(d.home.x - s.x, d.home.y - s.y);
      if (dd < 5 || d.t > 40) { s.setPosition(d.home.x, d.home.y); d.state = 'home'; d.cool = 5; d.path = null; return; }
      if (!d.path || d.repath <= 0) {
        const [dx, dy] = this.dogTile(d);
        d.path = this.findPath(dx, dy, Math.floor(d.home.x / T), Math.floor((d.home.y - 4) / T));
        d.repath = 1.5;
      }
      if (!this.dogFollow(d, DOG_RETURN)) this.dogGo(d, d.home.x, d.home.y, DOG_RETURN);
    }
    s.setDepth(s.y);
  }

  buildBrilho() {
    const gt = this.textures.createCanvas('brilho', 64, 64), gc = gt.getContext();
    const g2 = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
    g2.addColorStop(0, 'rgba(255,225,150,1)'); g2.addColorStop(1, 'rgba(255,160,60,0)');
    gc.fillStyle = g2; gc.fillRect(0, 0, 64, 64); gt.refresh();
  }

  // ------------------------------------------------ luz dos pontos (mau contato)
  buildBusLight() {
    this.buses.forEach((b) => {
      b.glow = this.add.image(b.px, b.pb - 30, 'brilho').setScale(1.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(30002).setAlpha(0);
      const set = (on) => { b.img.setTexture(on ? 'ponto_aceso' : 'ponto_apagado'); b.glow.setAlpha(on ? DIA.glowAlpha : 0); };
      if (b.modo === 'apagado') return set(false);
      if (b.modo === 'aceso') return set(true);
      const run = () => {
        const steps = []; const n = Phaser.Math.Between(3, 6);
        for (let i = 0; i < n; i++) { steps.push([false, Phaser.Math.Between(50, 130)]); steps.push([true, Phaser.Math.Between(40, 110)]); }
        steps.push([true, Phaser.Math.Between(1500, 3600)]);              // fica acesa um tempo
        if (Math.random() < 0.4) { steps.push([false, Phaser.Math.Between(90, 220)]); steps.push([true, Phaser.Math.Between(500, 1400)]); }
        const go = (i) => { if (i >= steps.length) return run(); set(steps[i][0]); this.time.delayedCall(steps[i][1], () => go(i + 1)); };
        go(0);
      };
      set(true);
      this.time.delayedCall(Phaser.Math.Between(0, 2500), run);          // cada ponto pisca no seu tempo
    });
  }

  // ------------------------------------------------- DRONE PATROLHA (fase 1)
  buildDrone() {
    const f = map.fase1;
    const an = (key, frames, rate, repeat = -1) => this.anims.create({ key, frames: frames.map((fr) => ({ key: 'drone', frame: fr })), frameRate: rate, repeat });
    an('drone-parado', [0, 1], 4); an('drone-move', [2, 3, 4, 5], 8); an('drone-alerta', [6, 7], 10);
    an('drone-persegue', [8, 9], 10); an('drone-garra', [10, 11], 8);
    this.drones = [];
    const novo = (cfg) => {
      const guarda = cfg.tipo === 'guarda';
      const d = {
        ...cfg, x: cfg.x0, y: cfg.y0, dir: 1, estado: guarda ? 'guarda' : 'patrulha', t: 0, vivo: true,
        sombra: this.add.ellipse(0, 0, 18, 7, 0x000000, 0.3).setDepth(-3),
        spr: this.add.sprite(cfg.x0, cfg.y0, 'drone', 0).setDepth(25000),
        campo: this.add.graphics().setDepth(-3),
        alerta: this.add.text(0, 0, '!', { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#ff3355', stroke: '#000', strokeThickness: 4 })
          .setOrigin(0.5, 1).setResolution(2).setDepth(25001).setVisible(false),
      };
      d.spr.anims.play(guarda ? 'drone-parado' : 'drone-move');
      this.drones.push(d);
    };
    const p = f.patrulha;
    novo({ fase: 1, entrada: f.entrada, tipo: 'patrulha', x0: p.x * T + T / 2, y0: p.y1 * T + T / 2, y1: p.y1 * T + T / 2, y2: p.y2 * T + T / 2 });
    f.guardas.forEach((g) => novo({ fase: 1, entrada: f.entrada, tipo: 'guarda', x0: g.x * T, y0: g.y * T }));

    this.capturado = false;                                   // trava o jogador (captura e baú abrindo)
    this.events.on('bomba-explodiu', (ex, ey) => this.bombaNosDrones(ex, ey));
  }
  resetDrone(d) {
    d.x = d.x0; d.t = 0;
    if (d.tipo === 'patrulha') { d.y = d.y2; d.dir = -1; d.estado = 'patrulha'; d.spr.anims.play('drone-move', true); }
    else { d.y = d.y0; d.estado = 'guarda'; d.spr.anims.play('drone-parado', true); }
  }
  updateDrone(dt) {
    if (!this.drones) return;
    const p = this.player, px = p.x, py = p.y - 4;
    this.drones.forEach((d) => {
      if (!d.vivo) return;
      if (d.estado !== 'captura' && !this.capturado && !state.paused) {
        const dist = Phaser.Math.Distance.Between(d.x, d.y, px, py);
        const ir = (tx, ty, v) => { const a = Math.atan2(ty - d.y, tx - d.x); d.x += Math.cos(a) * v * dt; d.y += Math.sin(a) * v * dt; };
        const set = (estado, anim) => { d.estado = estado; d.t = 0; d.spr.anims.play(anim, true); };
        const guarda = d.tipo === 'guarda';
        d.t += dt;
        if (['patrulha', 'pausa', 'volta', 'guarda'].includes(d.estado) && dist < DRONE.raio) set('alerta', 'drone-alerta');
        else if (d.estado === 'patrulha') {
          d.y += d.dir * DRONE.vPatrulha * dt;
          if (d.y >= d.y2 || d.y <= d.y1) { d.y = Phaser.Math.Clamp(d.y, d.y1, d.y2); d.dir *= -1; set('pausa', 'drone-parado'); }
        } else if (d.estado === 'pausa') {
          if (d.t > DRONE.pausa) set('patrulha', 'drone-move');
        } else if (d.estado === 'alerta') {
          if (d.t > 0.5) set('persegue', 'drone-persegue');
        } else if (d.estado === 'persegue') {
          ir(px, py, DRONE.vPersegue);
          if (dist < 20) this.capturar(d);
          else if (dist > DRONE.raio * 1.7) set('volta', 'drone-move');
        } else if (d.estado === 'volta') {
          const ty = guarda ? d.y0 : Phaser.Math.Clamp(d.y, d.y1, d.y2);
          ir(d.x0, ty, DRONE.vVolta);
          if (Math.hypot(d.x0 - d.x, ty - d.y) < 4) {
            d.x = d.x0; if (guarda) d.y = d.y0;
            set(guarda ? 'guarda' : 'patrulha', guarda ? 'drone-parado' : 'drone-move');
          }
        }
      }
      if (d.vivo) this.desenhaDrone(d);
    });
  }
  // bomba de tinta explodiu: derruba o drone que estiver perto do ponto
  bombaNosDrones(ex, ey) {
    (this.drones || []).forEach((d) => {
      if (!d.vivo || d.estado === 'captura') return;
      if (Phaser.Math.Distance.Between(ex, ey, d.x, d.y) <= DRONE.acerto) this.derrubarDrone(d);
    });
  }
  derrubarDrone(d) {
    d.vivo = false;
    d.campo.destroy(); d.alerta.destroy(); d.sombra.destroy();
    d.spr.anims.stop(); d.spr.setTint(0xff4fa3);
    this.cameras.main.shake(120, 0.003);
    this.tweens.add({
      targets: d.spr, y: d.y, angle: 200, duration: 350, ease: 'Quad.easeIn',
      onComplete: () => this.tweens.add({ targets: d.spr, alpha: 0, delay: 500, duration: 500, onComplete: () => d.spr.destroy() }),
    });
  }
  desenhaDrone(d) {
    const quente = d.estado === 'alerta' || d.estado === 'persegue' || d.estado === 'captura';
    const cor = quente ? 0xff3355 : 0xffd23f;
    const pisca = Math.sin(this.time.now / (quente ? 70 : 280)) * 0.5 + 0.5;
    d.campo.clear();
    d.campo.fillStyle(cor, 0.1 + 0.12 * pisca).fillCircle(d.x, d.y, DRONE.raio);
    d.campo.lineStyle(2, cor, 0.55 + 0.3 * pisca).strokeCircle(d.x, d.y, DRONE.raio);
    const voo = d.y - 18 + Math.sin(this.time.now / 200) * 2;
    d.spr.setPosition(d.x, voo);
    d.sombra.setPosition(d.x, d.y);
    d.alerta.setPosition(d.x, voo - 22).setVisible(d.estado === 'alerta' || d.estado === 'persegue');
  }
  // jaula fecha, tela escurece, jogador volta pro início da fase 1 e os drones voltam pro posto
  capturar(d) {
    d.estado = 'captura'; d.spr.anims.play('drone-garra', true);
    const p = this.player, cam = this.cameras.main;
    state.paused = true; this.capturado = true; p.setVelocity(0, 0);
    const j = this.add.sprite(p.x, p.y + 2, 'jaula', 0).setOrigin(0.5, 1).setDepth(p.y + 2);
    [150, 300, 450].forEach((ms, i) => this.time.delayedCall(ms, () => j.setFrame(i + 1)));
    this.time.delayedCall(1100, () => {
      cam.fadeOut(300, 13, 8, 24);
      cam.once('camerafadeoutcomplete', () => {
        const e = d.entrada;
        p.setPosition(e.x * T + T / 2, e.y * T + T - 4); p.setVelocity(0, 0);
        cam.centerOn(p.x, p.y);
        j.destroy();
        this.drones.forEach((r) => { if (r.vivo) this.resetDrone(r); });
        this.capturado = false; state.paused = false;
        cam.fadeIn(300, 13, 8, 24);
      });
    });
  }

  // ------------------------------------------------- BAÚ da fase 1 (E abre: treme, abre, brilha, mostra o card do Omik)
  abrirBau() {
    this.bauAberto = true; state.paused = true; this.capturado = true;    // congela jogador e drones
    const b = this.bau, cam = this.cameras.main;
    if (!this.anims.exists('bau-abre')) {
      this.anims.create({ key: 'bau-abre', frames: [0, 1, 0, 1, 0, 1, 2, 3].map((f) => ({ key: 'bau', frame: f })), frameRate: 6, repeat: 0 });
      this.anims.create({ key: 'bau-brilha', frames: [2, 3].map((f) => ({ key: 'bau', frame: f })), frameRate: 3, repeat: -1 });
    }
    const luz = this.add.image(b.x, b.y - 14, 'brilho').setScale(0.2).setBlendMode(Phaser.BlendModes.ADD).setDepth(b.y + 1).setAlpha(0);
    cam.shake(700, 0.002);
    b.anims.play('bau-abre');
    b.once('animationcomplete', () => {
      b.anims.play('bau-brilha');
      cam.flash(250, 255, 235, 160);
      this.tweens.add({ targets: luz, alpha: 0.9, scale: 1.6, duration: 500 });
      this.time.delayedCall(900, () => this.mostrarCardOmik(() => {
        this.tweens.add({ targets: luz, alpha: 0.35, duration: 400 });
        this.capturado = false; state.paused = false;
        this.concluirFase(1, () => this.setasProximaFase());
      }));
    });
  }
  // card do Omik em tela cheia (E, Enter, ESPAÇO, ESC ou botão fecham)
  mostrarCardOmik(aoFechar, src = 'assets/cards/card_mikael_omik.png') {
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;overflow-y:auto;padding:16px 0;background:rgba(13,8,24,.9);';
    const img = new Image();
    img.src = src;
    img.style.cssText = 'margin-top:auto;width:min(92vw,720px);border:4px solid #ff4fa3;border-radius:8px;box-shadow:0 0 30px #ff4fa388;';
    const bt = document.createElement('button');
    bt.textContent = 'CONTINUAR';
    bt.style.cssText = "margin:14px 0 auto;font-family:'Press Start 2P',monospace;font-size:12px;padding:12px 18px;background:#3de0c8;color:#1b1230;border:3px solid #1a1a22;cursor:pointer;";
    ov.append(img, bt); document.body.appendChild(ov);
    const tecla = (e) => { if (['e', 'E', 'Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); fechar(); } };
    const quiz = src.includes('osxtres') ? QUIZ_OSXTRES : src.includes('veracidade') ? QUIZ_VERACIDADE : QUIZ_OMIK;
    const fechar = () => { window.removeEventListener('keydown', tecla); ov.remove(); openQuiz(quiz, aoFechar); };
    this.time.delayedCall(500, () => window.addEventListener('keydown', tecla));
    bt.addEventListener('click', fechar);
  }

  // ------------------------------------------------- FASE 2: dica + batalha de reflexo, depois abre o baú
  iniciarBatalha() {
    this.bau2Aberto = true; state.paused = true; this.capturado = true;
    showDialog(['Os Vigilantes chegaram! Seja rápido!'], () => openBatalha(() => { this.bau2Aberto = false; this.abrirBau2(); }, { fundo: 'praca' }));
  }

  // ------------------------------------------------- BAÚ da fase 2 (card do Osxtres)

  abrirBau2() {
    this.bau2Aberto = true; state.paused = true; this.capturado = true;
    const b = this.bau2, cam = this.cameras.main;
    if (!this.anims.exists('bau-abre')) {
      this.anims.create({ key: 'bau-abre', frames: [0, 1, 0, 1, 0, 1, 2, 3].map((f) => ({ key: 'bau', frame: f })), frameRate: 6, repeat: 0 });
      this.anims.create({ key: 'bau-brilha', frames: [2, 3].map((f) => ({ key: 'bau', frame: f })), frameRate: 3, repeat: -1 });
    }
    const luz = this.add.image(b.x, b.y - 14, 'brilho').setScale(0.2).setBlendMode(Phaser.BlendModes.ADD).setDepth(b.y + 1).setAlpha(0);
    cam.shake(700, 0.002);
    b.anims.play('bau-abre');
    b.once('animationcomplete', () => {
      b.anims.play('bau-brilha');
      cam.flash(250, 255, 235, 160);
      this.tweens.add({ targets: luz, alpha: 0.9, scale: 1.6, duration: 500 });
      this.time.delayedCall(900, () => this.mostrarCardOmik(() => {
        this.tweens.add({ targets: luz, alpha: 0.35, duration: 400 });
        this.capturado = false; state.paused = false;
        this.concluirFase(2, () => this.setasProximaFase());
      }, 'assets/cards/card_osxtres.png'));
    });
  }

  // ------------------------------------------------------------------ update
  update(_, delta) {
    const dt = delta / 1000, p = this.player, mv = (this.throwing || this.capturado) ? { x: 0, y: 0 } : getMove();
    if (this.juggling && (this.riding || state.paused)) this.stopJuggle(false);
    const speed = this.riding ? RIDE : WALK;
    let vx = mv.x * speed, vy = mv.y * speed;

    // GRAU: segura ESPAÇO (ou botão A no celular) de moto
    const heldGrau = this.riding && !state.paused && (state.keys.has(' ') || state.btnA);
    this.wheelie = Phaser.Math.Clamp(this.wheelie + (heldGrau ? 4 : -5) * dt, 0, 1);

    if (this.riding) {                                    // moto só na rua, no mapa todo
      let here = this.roadScore(p.x, p.y);
      if (here === 4) this.motoUltimo = { x: p.x, y: p.y };   // último ponto 100% na rua
      else if (this.motoUltimo) { p.body.reset(this.motoUltimo.x, this.motoUltimo.y); here = 4; }   // escapou (empurrão/passo grande): volta pra rua
      const olha = (v) => Math.sign(v) * Math.max(Math.abs(v * dt), 6);   // olha pelo menos 6px à frente
      const okMove = (nx, ny, lado) => { const s = this.roadScore(nx, ny); return s === 4 || (here < 4 && (s > here || (lado && s === here))); };
      if (vx && !okMove(p.x + olha(vx), p.y, true)) vx = 0;
      if (vy && !okMove(p.x, p.y + olha(vy), false)) vy = 0;
    }
    p.setVelocity(vx, vy);

    if (mv.x || mv.y) this.facing = mv.x ? (mv.x > 0 ? 'right' : 'left') : (mv.y > 0 ? 'down' : 'up');
    if (mv.x) this.sideDir = mv.x > 0 ? 'right' : 'left';

    const vertical = this.facing === 'up' || this.facing === 'down';

    if (this.riding && this.wheelie > 0.02) {
      if (vertical) {
        // grau pra cima/baixo: usa a moto de costas/frente e estica (fake de top-down)
        this.ensureMotoTex();
        const row = this.facing === 'up' ? 2 : 1;      // folha da moto: lado, frente, costas
        p.anims.stop(); p.setFrame(row * 3 + 1); p.setFlipX(false);
        const w = this.wheelie;
        p.setScale(1 + 0.06 * w, 1 + 0.22 * w);
      } else {
        // grau de lado (o que já existia)
        p.setScale(1);
        const f = this.wheelie < 0.34 ? 0 : this.wheelie < 0.67 ? 1 : 2;
        const key = `${state.sex}_grau`;
        if (p.texture.key !== key) { p.anims.stop(); p.setTexture(key, f); this.setPlayerBody(true); }
        p.setFrame(f); p.setFlipX(this.sideDir === 'left');
      }
    } else {
      p.setScale(1);
      if (this.riding) this.ensureMotoTex();
      if (mv.x || mv.y) {
        const kind = mv.x ? 'side' : this.facing;
        p.setFlipX(this.facing === 'left');
        if (vx || vy) p.anims.play(`${this.riding ? state.sex + '_moto' : state.sex}-${kind}`, true); else this.setIdle();
      } else this.setIdle();
    }

    // pose de arremesso (sobrepõe a animação normal enquanto joga)
    if (this.throwing) {
      const row = { down: 0, up: 1, left: 2, right: 2 }[this.facing];
      const key = state.sex + '_throw';
      if (p.texture.key !== key) p.setTexture(key);
      p.anims.stop(); p.setFrame(row * 3 + this.throwStep); p.setFlipX(this.facing === 'left');
    }

    // dica de interação + ação (E / A / B)
    let hint = null, target = null;
    if (this.riding) hint = 'E: descer • ESPAÇO: grau';
    else {
      if (Phaser.Math.Distance.Between(p.x, p.y, this.moto.x, this.moto.y) < 38) { hint = 'E: montar na moto'; target = 'moto'; }
      if (!this.caixaAberta && Phaser.Math.Distance.Between(p.x, p.y, this.caixa.x, this.caixa.y - 6) < 44) { hint = 'E: abrir a caixa'; target = 'caixa'; }
      if (Phaser.Math.Distance.Between(p.x, p.y, this.maria.x, this.maria.y - 4) < 44) { hint = 'E: falar com a Dona Maria'; target = 'maria'; }
      if (!this.bauAberto && Phaser.Math.Distance.Between(p.x, p.y, this.bau.x, this.bau.y - 8) < 46) { hint = 'E: abrir o baú'; target = 'bau'; }
      if (!this.bau2Aberto && Phaser.Math.Distance.Between(p.x, p.y, this.bau2.x, this.bau2.y - 8) < 46) { hint = 'E: abrir o baú'; target = 'bau2'; }
      if (this.bau3 && !this.bau3Aberto && Phaser.Math.Distance.Between(p.x, p.y, this.bau3.x, this.bau3.y - 8) < 46) { hint = 'E: abrir o baú'; target = 'bau3'; }
      const m = this.murais.find((m) => Phaser.Geom.Rectangle.Contains(m.rect, p.x, p.y - 4));
      if (m) { hint = m.id === 'mural-3' ? 'E: entrar no prédio' : 'E: ver o mural'; target = m; }
    }
    if (this.juggling) hint = 'ESPAÇO: toca quando a sombra brilhar';
    else if (!hint && !this.riding && this.nearBall) hint = 'ESPAÇO: embaixadinha';
    setHint(state.paused ? null : hint);
    if (consumeAction() && !state.paused && !this.juggling) {
      if (this.riding) this.mountOrDismount();
      else if (target === 'moto') this.mountOrDismount();
      else if (target === 'caixa') this.abrirCaixa();
      else if (target === 'maria') this.falarDonaMaria();
      else if (target === 'bau') this.abrirBau();
      else if (target === 'bau2') this.iniciarBatalha();
      else if (target === 'bau3') this.abrirBau3();
      else if (target) this.openMural(target);
    }

    // ENTER: joga bomba de tinta
    const quer = state.bomba; state.bomba = false;
    if (quer && !state.paused && !this.riding && !this.juggling && !this.throwing) this.jogarBomba();

    // bola: para quando fica bem lenta
    const bv = this.ball.body.velocity; if (Math.hypot(bv.x, bv.y) < 6) this.ball.setVelocity(0);
    this.ball.setDepth(this.ball.y);
    this.checkGoal();
    this.updateJuggle(dt);

    this.dogs.forEach((d) => this.updateDog(d, dt));
    this.updateDrone(dt);
    p.setDepth(p.y); this.nameLabel.setPosition(p.x, p.y - (this.riding ? 50 + 12 * this.wheelie : 46)).setVisible(true);
    this.moto.setDepth(this.moto.y);
    this.updateMinimapa();
  }

  // ------------------------------------------------- BARREIRAS (fase 2 só depois da 1, fase 3 só depois da 2)
  buildBarreiras() {
    this.barreiras = {};
    const q = map.quadra, cx = (q.x + q.w / 2) * T, base = q.y * T;
    [
      { fase: 2, x: this.bau2.x - 48, y: this.bau2.y - 56, w: 96, h: 96 },     // cobre o baú da fase 2
      { fase: 3, x: cx - 44, y: base - 12, w: 88, h: 52 },                      // cobre o portão do QG
    ].forEach((b) => {
      const g = this.add.graphics().setDepth(b.y + b.h);
      g.fillStyle(0x1a1a22, 1).fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle(0x6b4a2e, 1).fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
      g.fillStyle(0x4a3322, 1);
      for (let px = b.x + 12; px < b.x + b.w - 4; px += 12) g.fillRect(px, b.y + 2, 2, b.h - 4);
      [b.y + 4, b.y + b.h - 12].forEach((ty) => {                                // fita de obra
        for (let i = 0, px = b.x + 2; px < b.x + b.w - 2; i++, px += 8) {
          g.fillStyle(i % 2 ? 0x1a1a22 : 0xffd23f, 1).fillRect(px, ty, Math.min(8, b.x + b.w - 2 - px), 8);
        }
      });
      const t = this.add.text(b.x + b.w / 2, b.y + b.h / 2, `BLOQUEADO\nTERMINE A\nFASE ${b.fase - 1}`, { fontFamily: '"Press Start 2P", monospace', fontSize: '6px', color: '#ffffff', stroke: '#000', strokeThickness: 3, align: 'center', lineSpacing: 4 })
        .setOrigin(0.5).setResolution(2).setDepth(b.y + b.h + 1);
      this.barreiras[b.fase] = { ...b, g, t, z: this.block(b.x, b.y, b.w, b.h) };
    });
  }
  liberaBarreira(fase) {
    const b = this.barreiras && this.barreiras[fase]; if (!b) return;
    delete this.barreiras[fase];
    this.solids.remove(b.z, true, true);                                         // tira a colisão
    for (let i = 0; i < 5; i++) this.time.delayedCall(i * 100, () => this.splash(b.x + Math.random() * b.w, b.y + b.h - Math.random() * 20, true));
    this.tweens.add({ targets: [b.g, b.t], alpha: 0, duration: 800, onComplete: () => { b.g.destroy(); b.t.destroy(); } });
  }

  // ------------------------------------------------- MINIMAPA (canto superior direito, clica pra ampliar)
  buildMinimapa() {
    const S = 4;                                              // pixels por tile no desenho
    const cw = map.W * S, ch = map.H * S;
    const base = document.createElement('canvas'); base.width = cw; base.height = ch;
    const b = base.getContext('2d');
    const COR = { '#': '#44445a', '-': '#44445a', '|': '#44445a', b: '#3a3a4c', o: '#4a5578', c: '#9a9db2', p: '#8a8da0', g: '#4f9a4f', d: '#8a6a46', s: '#c8cadb' };
    map.ground.forEach((row, y) => [...row].forEach((chr, x) => { b.fillStyle = COR[chr] || '#222'; b.fillRect(x * S, y * S, S, S); }));
    b.fillStyle = '#3d8a5a'; b.fillRect(map.quadra.x * S, map.quadra.y * S, map.quadra.w * S, map.quadra.h * S);
    b.fillStyle = '#c9b27a'; b.fillRect((PRACA.x / T) * S, (PRACA.y / T) * S, 10 * S, 7 * S);
    b.fillStyle = '#7a4a4a'; map.houses.forEach((h) => b.fillRect(h.x * S, h.y * S, 3 * S, 4 * S));

    if (!document.getElementById('mini-css')) {
      const st = document.createElement('style'); st.id = 'mini-css';
      st.textContent = `
#minimapa{position:fixed;top:max(8px,env(safe-area-inset-top));right:8px;z-index:15;border:3px solid #ffd23f;background:#0d0818;box-shadow:3px 3px 0 #000;cursor:pointer;touch-action:none;user-select:none}
#minimapa canvas{display:block;width:min(220px,40vw);image-rendering:pixelated}
#minimapa .ml{position:absolute;transform:translateX(-50%);font-family:"Press Start 2P",monospace;font-size:7px;line-height:1;white-space:nowrap;pointer-events:none;text-shadow:1px 1px 0 #000,-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000}
#minimapa.grande .ml{font-size:13px}
#minimapa.grande{top:50%;right:50%;transform:translate(50%,-50%);box-shadow:0 0 0 9999px rgba(13,8,24,.75)}
#minimapa.grande canvas{width:min(92vw,calc(88vh * ${map.W} / ${map.H}))}`;
      document.head.appendChild(st);
    }
    const box = document.createElement('div'); box.id = 'minimapa';
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    box.appendChild(cv); document.body.appendChild(box);
    const f1 = map.fase1.muro, f2 = map.fase2.muro, q = this.qgArea;
    const etiqueta = (txt, cx, topo, fase) => {
      const el = document.createElement('div'); el.className = 'ml'; el.textContent = txt;
      el.style.left = (cx / map.W * 100) + '%'; el.style.top = (topo / map.H * 100) + '%';
      el.style.color = fase ? '#ffd23f' : '#ffffff'; box.appendChild(el);
      return { el, fase };
    };
    this.miniLabels = [
      etiqueta('FASE 1', f1.x + f1.w / 2, f1.y + f1.h + 0.3, 1),
      etiqueta('FASE 2', f2.x + f2.w / 2, f2.y + f2.h + 0.3, 2),
      etiqueta('FASE 3', q.x + q.w / 2, q.y + q.h + 0.3, 3),
      etiqueta('PRAÇA', PRACA.x / T + 5, PRACA.y / T + 7.3, 0),
    ];
    box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); box.classList.toggle('grande'); });
    this.mini = { ctx: cv.getContext('2d'), base, S };
  }
  updateMinimapa() {
    const m = this.mini; if (!m) return;
    const { ctx, base, S } = m, p = this.player;
    ctx.drawImage(base, 0, 0);
    const marca = (x, y, w, h, feito) => {
      ctx.fillStyle = '#1b1230'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = feito ? '#3de0c8' : '#ffd23f'; ctx.fillRect(x, y, w, h);
    };
    const f1 = map.fase1.muro, f2 = map.fase2.muro, q = this.qgArea;
    marca(f1.x * S, f1.y * S, f1.w * S, f1.h * S, state.fases.has(1));
    marca(f2.x * S, f2.y * S, f2.w * S, f2.h * S, state.fases.has(2));
    if (q) marca(q.x * S, q.y * S, q.w * S, q.h * S, state.fases.has(3));
    (this.miniLabels || []).forEach((l) => { if (l.fase) l.el.style.color = state.fases.has(l.fase) ? '#3de0c8' : '#ffd23f'; });
    ctx.fillStyle = '#ff8a3d'; ctx.fillRect((DONA_MARIA.x / T) * S - 3, (DONA_MARIA.y / T) * S - 3, 6, 6);   // Dona Maria
    const pisca = Math.floor(this.time.now / 250) % 2;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc((p.x / T) * S, (p.y / T) * S, 7, 0, 7); ctx.fill();
    ctx.fillStyle = pisca ? '#ff4fa3' : '#ff1f8f'; ctx.beginPath(); ctx.arc((p.x / T) * S, (p.y / T) * S, 5, 0, 7); ctx.fill();
  }

  // ------------------------------------------------- BOMBA DE TINTA (ENTER)
  jogarBomba() {
    if (state.bombas <= 0) {
      const t = this.add.text(this.player.x, this.player.y - 56, 'SEM BOMBAS', { fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#ff4fa3', stroke: '#000', strokeThickness: 4 })
        .setOrigin(0.5, 1).setResolution(2).setDepth(20000);
      this.tweens.add({ targets: t, y: t.y - 14, alpha: 0, duration: 900, onComplete: () => t.destroy() });
      return;
    }
    state.bombas--; updateHud();
    this.throwing = true; this.throwStep = 0;
    const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[this.facing];
    this.time.delayedCall(140, () => { this.throwStep = 1; this.lancarBomba(d); });
    this.time.delayedCall(320, () => { this.throwStep = 2; });
    this.time.delayedCall(520, () => { this.throwing = false; this.player.setTexture(state.sex); this.setIdle(); });
  }
  lancarBomba(d) {
    const p = this.player;
    const sx = p.x + d[0] * 10, sy = p.y - 24;
    // aterrissa a até 150px na direção, mas nunca dentro de casa/poste/muro
    const solido = (x, y) => this.solids.getChildren().some((z) => z.getBounds().contains(x, y));
    let dist = 150;
    while (dist > 24 && solido(p.x + d[0] * dist, p.y - 4 + d[1] * dist)) dist -= 8;
    const ex = p.x + d[0] * dist, ey = p.y - 4 + d[1] * dist;
    const b = this.add.image(sx, sy, 'bomba').setScale(0.5).setDepth(20000);
    const o = { t: 0 };
    this.tweens.add({
      targets: o, t: 1, duration: 450,
      onUpdate: () => {
        b.x = sx + (ex - sx) * o.t;
        b.y = sy + (ey - sy) * o.t - 4 * 28 * o.t * (1 - o.t);   // arco
        b.angle = o.t * 540;
      },
      onComplete: () => { b.destroy(); this.splash(ex, ey); },
    });
  }
  // mancha de tinta no chão (some depois de uns segundos)
  splash(x, y, enfeite = false) {
    const g = this.add.graphics().setDepth(enfeite ? y + 1 : -4);
    const cor = Phaser.Math.RND.pick([0xff1f8f, 0xff4fa3, 0xffd23f, 0x3de0c8]);
    g.fillStyle(cor, 1).fillRect(x - 8, y - 6, 16, 12);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * Math.random() * 28, s = Phaser.Math.Between(2, 3) * 2;
      g.fillRect(Math.round((x + Math.cos(a) * r) / 2) * 2, Math.round((y + Math.sin(a) * r * 0.7) / 2) * 2, s, s);
    }
    if (!enfeite) {
      this.cameras.main.shake(90, 0.002);
      this.events.emit('bomba-explodiu', x, y);    // os robôs vão ouvir isso na Fase 1
    }
    this.tweens.add({ targets: g, alpha: 0, delay: 6000, duration: 1500, onComplete: () => g.destroy() });
  }

  // ------------------------------------------------- FASE 3: baú que surge na frente do prédio depois do Coronel
  surgeBau3(m) {
    m.mark.destroy();
    this.murais = this.murais.filter((x) => x !== m);              // não entra mais no prédio
    const q = map.quadra, cx = (q.x + q.w / 2) * T, base = q.y * T;
    const bx = cx + 60, by = base + 16;                            // encostado na parede, ao lado do portão
    this.bau3 = this.add.sprite(bx, by - 50, 'bau', 0).setOrigin(0.5, 1).setScale(0.7).setDepth(by).setAlpha(0);
    this.bau3Aberto = false;
    this.tweens.add({
      targets: this.bau3, y: by, alpha: 1, duration: 700, ease: 'Bounce.easeOut',
      onComplete: () => { this.cameras.main.shake(150, 0.003); this.bau3Block = this.block(bx - 10, by - 8, 20, 8); },
    });
    for (let i = 0; i < 5; i++) this.time.delayedCall(i * 100, () => this.splash(bx + (Math.random() - 0.5) * 50, by - Math.random() * 10, true));
  }
  // E no baú: treme, abre, brilha, mostra o card do Veracidade + quiz, colore o QG e manda voltar pra Dona Maria
  abrirBau3() {
    this.bau3Aberto = true; state.paused = true; this.capturado = true;
    const b = this.bau3, cam = this.cameras.main;
    if (!this.anims.exists('bau-abre')) {
      this.anims.create({ key: 'bau-abre', frames: [0, 1, 0, 1, 0, 1, 2, 3].map((f) => ({ key: 'bau', frame: f })), frameRate: 6, repeat: 0 });
      this.anims.create({ key: 'bau-brilha', frames: [2, 3].map((f) => ({ key: 'bau', frame: f })), frameRate: 3, repeat: -1 });
    }
    const luz = this.add.image(b.x, b.y - 14, 'brilho').setScale(0.2).setBlendMode(Phaser.BlendModes.ADD).setDepth(b.y + 1).setAlpha(0);
    cam.shake(700, 0.002);
    b.anims.play('bau-abre');
    b.once('animationcomplete', () => {
      b.anims.play('bau-brilha');
      cam.flash(250, 255, 235, 160);
      this.tweens.add({ targets: luz, alpha: 0.9, scale: 1.6, duration: 500 });
      this.time.delayedCall(900, () => this.mostrarCardOmik(() => {
        this.tweens.add({ targets: luz, alpha: 0.35, duration: 400 });
        this.capturado = false; state.paused = false;
        this.concluirFase(3, () => {
          showDialog(['Volte até a praça. Dona Maria está te esperando.'], () => {
            const p = this.player;
            this.setasAte(Math.floor(p.x / T), Math.floor((p.y - 4) / T), Math.floor(DONA_MARIA.x / T), Math.floor(DONA_MARIA.y / T) + 1);
          });
        });
      }, 'assets/cards/card_veracidade.png'));
    });
  }

  iniciarChefao(m) {
    state.paused = true;
    openChefao(() => {
      if (this.chefaoVencido) return;
      this.chefaoVencido = true;
      (this.drones || []).forEach((d) => { if (d.vivo && d.estado !== 'captura') this.derrubarDrone(d); });   // os capangas somem
      showDialog(['Coronel Fachada:\nNão... as paredes... tinham que ficar todas iguais!', 'Os capangas desaparecem. Olha só, apareceu um baú na frente do prédio!'], () => this.surgeBau3(m));
    });
  }

  // Fase 3 terminada: card + quiz feitos. Muro colore e as setas levam de volta pra Dona Maria
  fimFase3(m) {
    state.paused = false;
    m.mark.destroy();
    this.murais = this.murais.filter((x) => x !== m);              // não entra mais no prédio
    this.concluirFase(3, () => {
      showDialog(['Volte até a praça. Dona Maria está te esperando.'], () => {
        const p = this.player;
        this.setasAte(Math.floor(p.x / T), Math.floor((p.y - 4) / T), Math.floor(DONA_MARIA.x / T), Math.floor(DONA_MARIA.y / T) + 1);
      });
    });
  }

  openMural(m) {
    // fase 3 (mural-3, Veracidade): primeiro o Coronel, depois o mural (card + quiz)
    if (m.id === 'mural-3') {
      if (!this.chefaoVencido) return this.iniciarChefao(m);
      return this.mostrarCardOmik(() => this.fimFase3(m), 'assets/cards/card_veracidade.png');
    }
    openMural(m.id, () => {
      state.paused = false;
      state.found.add(m.id); m.mark.destroy(); updateHud();
      if (state.found.size === state.totalMurais) {
        showDialog([`Aí, ${state.name}! Tu achou os 3 murais da quebrada.`, 'Cada muro conta uma história, e agora tu sabe três delas. 🎉']);
      }
    });
  }
}