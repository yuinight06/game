import Phaser from 'phaser';
import map from './mapdata.json';
import { state, getMove, consumeAction } from './state.js';
import { showDialog, setHint, updateHud, openMural, setRidingUI, setJuggleUI, openCaixaCloseup } from './ui.js';
import { openQuiz, QUIZ_OMIK, QUIZ_OSXTRES, QUIZ_VERACIDADE } from './quiz.js';
import { openBatalha } from './batalha.js';
import { openChefao } from './chefao.js';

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

const TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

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
const MARIA_REPETE = ['Dona Maria:\nSegue as setas de tinta que eu deixei pelo caminho. Elas levam até o primeiro mural.'];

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
const MOTO_W = 52, MOTO_H = 48, GRAU_W = 62, GRAU_H = 45;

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
    ['mesa','banco','mangueira','poste','pneu','lixeira']
      .forEach((n) => this.load.image('praca_' + n, `assets/props/praca_${n}.png`));
    this.load.spritesheet('bau', 'assets/sprites/bau_sheet.png', { frameWidth: 50, frameHeight: 50 });
    ['poste_apagado','moto_parada','bola'].forEach((n) => this.load.image(n, `assets/sprites/${n}.png`));
    ['menino','menina'].forEach((n) => this.load.spritesheet(n, `assets/sprites/${n}.png`, { frameWidth: 32, frameHeight: 44 }));
    ['menino_moto','menina_moto'].forEach((n) => this.load.spritesheet(n, `assets/sprites/${n}.png`, { frameWidth: MOTO_W, frameHeight: MOTO_H }));
    ['menino_grau','menina_grau'].forEach((n) => this.load.spritesheet(n, `assets/sprites/${n}.png`, { frameWidth: GRAU_W, frameHeight: GRAU_H }));
    ['menino','menina'].forEach((n) => this.load.spritesheet(n + '_throw', `assets/sprites/${n}_throw.png`, { frameWidth: 32, frameHeight: 44 }));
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
    showDialog([
      `Fala, ${state.name}! Chegou na quebrada. Aqui cada muro conta uma história.`,
      'Anda com as SETAS ou WASD. No celular, usa o joystick.',
      'Tem uma MOTO parada na rua. Chega perto e aperta E (ou o botão A) pra montar. Ela só anda na rua.',
      'De moto, segura ESPAÇO (ou o botão A) pra dar GRAU! Pra descer, aperta E (ou o botão B). Aí dá pra explorar as vielas.',
      'Na quadra tem uma BOLA: é só encostar pra chutar. Cuidado: se tu passar de moto, o cachorro vem atrás!',
      'Tem uma CAIXA na tua frente. Chega perto e aperta E pra abrir.',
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

  // ------------------------------------------------- FASE 3: prédio antigo da New Concrete (em cima da quadra)
  // Desenhado no código (sem imagem). Porta no meio, embaixo: E pra entrar e enfrentar o Coronel.
  buildPredio() {
    const X = 35 * T, W = 7 * T, H = 3 * T, cx = X + W / 2;        // 224x96, centrado em cima da quadra
    const g = this.add.graphics().setDepth(H);
    const R = (x, y, w, h, c) => g.fillStyle(c, 1).fillRect(X + x, y, w, h);
    const ESCURO = 0x1b1230, CONC = 0x8d90a7, CONC2 = 0x7c7893, VIGA = 0x6b6785, CLARO = 0x9a9db2;

    R(0, 0, W, H, ESCURO);                                          // contorno
    R(2, 2, W - 4, H - 2, CONC);                                    // parede de concreto
    for (let y = 8, r = 0; y < H - 2; y += 6, r++) {                // tijolos
      R(2, y, W - 4, 1, CONC2);
      for (let x = 2 + (r % 2) * 8; x < W - 2; x += 16) R(x, y, 1, Math.min(5, H - 2 - y), CONC2);
    }
    R(0, 0, W, 8, 0x4a4560); R(0, 0, W, 2, 0x6d6f88);               // topo
    for (let x = 8; x < W - 8; x += 11) R(x, 8, 2, 6 + ((x * 7) % 14), CLARO);   // tinta cinza escorrendo
    R(2, 30, W - 4, 3, VIGA); R(2, 54, W - 4, 3, VIGA);             // vigas dos andares

    // janelas: 0 = escura/quebrada, 1 = luz acesa, 2 = tapada com tábua
    const jan = (x, y, tipo) => {
      R(x - 1, y - 1, 22, 16, ESCURO);
      R(x, y, 20, 14, tipo === 2 ? CONC2 : 0x241a45);
      if (tipo === 0) R(x + 2, y + 2, 3, 1, 0x5a5578);
      if (tipo === 1) { R(x + 2, y + 2, 16, 10, 0xffd23f); R(x + 9, y + 2, 2, 10, ESCURO); }
      if (tipo === 2) { R(x, y + 4, 20, 2, 0x4a4560); R(x, y + 9, 20, 2, 0x4a4560); }
    };
    const xs = [22, 62, 102, 142, 182];
    [0, 2, null, 0, 1].forEach((t, i) => { if (t !== null) jan(xs[i], 11, t); });   // andar de cima (o "!" fica no meio)
    [2, 0, 1, 2, 0].forEach((t, i) => jan(xs[i], 36, t));                          // andar do meio
    [20, 48, 160, 184].forEach((x, i) => jan(x, 64, [0, 2, 2, 0][i]));             // térreo, dos lados da porta

    // placa e porta
    R(72, 58, 80, 13, ESCURO); R(74, 60, 76, 9, 0x4a4560);
    this.add.text(cx, 64.5, 'NEW CONCRETE', { fontFamily: '"Press Start 2P", monospace', fontSize: '6px', color: '#9a9db2' })
      .setOrigin(0.5).setResolution(2).setDepth(H + 1);
    R(98, 70, 28, 26, ESCURO); R(100, 72, 24, 24, 0x0d0818); R(104, 76, 16, 20, 0x241a45);
    R(94, 94, 36, 2, VIGA);

    // grafite colorido aparecendo nas pontas (a cor ainda não foi toda apagada)
    [[4, 12, 0xff4fa3], [6, 36, 0x3de0c8], [4, 62, 0xffd23f], [210, 16, 0x3db8e0], [208, 40, 0xff8a3d], [210, 66, 0xff4fa3]].forEach(([x, y, c]) => {
      R(x - 1, y, 12, 10, ESCURO); R(x, y + 1, 10, 8, c); R(x + 1, y + 2, 4, 1, 0xffffff);
    });
    R(0, H - 2, W, 2, ESCURO);

    this.block(X, 0, W, H);                                         // ninguém atravessa o prédio

    // "!" em cima da porta e área de interação (entra na lista dos murais, então o resto do fluxo já funciona)
    const mark = this.add.text(cx, 24, '!', { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#ffd23f', stroke: '#000', strokeThickness: 4 })
      .setOrigin(0.5, 1).setResolution(2).setDepth(20000);
    this.tweens.add({ targets: mark, y: mark.y - 6, yoyo: true, repeat: -1, duration: 500 });
    this.murais.push({ id: 'mural-3', mark, rect: new Phaser.Geom.Rectangle(cx - 40, H - 10, 80, 60) });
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
    if (!this.caixaAberta) return showDialog(MARIA_SEM_CAIXA);
    const primeira = !this.mariaConheceu;
    this.mariaConheceu = true;
    showDialog(primeira ? MARIA_FALAS : MARIA_REPETE, primeira ? () => this.sumirSetas() : null);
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
    map.postes.forEach(([x, y]) => mark(x, y, 1, 1));
    mark(Math.floor(DONA_MARIA.x / T), Math.floor((DONA_MARIA.y - 4) / T), 1, 1);   // Dona Maria: cachorro desvia
    this.buses.forEach((b) => mark(Math.floor(b.px / T) - 1, Math.floor((b.pb - 16) / T), 3, 1));
  }
  // caminho mais barato (rua custa 1, calçada 2, resto 4): o cachorro prefere a rua
  findPath(sx, sy, gx, gy) {
    const { W, H } = map, N = W * H;
    const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    if (!inb(sx, sy) || !inb(gx, gy)) return null;
    const start = sy * W + sx, goal = gy * W + gx;
    const dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const cost = (i) => { const ch = map.ground[(i / W) | 0][i % W]; return ROAD.has(ch) ? 1 : ch === 'c' ? 2 : 4; };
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
  roadScore(x, y) { return [[-8, 0], [8, 0], [-8, -8], [8, -8]].filter(([dx, dy]) => this.roadAt(x + dx, y + dy)).length; }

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
      { x: b.x + 2, y: b.y, tint: null, vel: 1, cool: 0, sit: 2, chase: false },          // preto (só fica sentado)
      { x: b.x + 3, y: b.y, tint: null, vel: 1, cool: 0, sit: 3, chase: false },          // preto e branco (só fica sentado)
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

    if (this.riding) {                                    // moto só na rua (mas deixa sair se estiver travada na beira)
      const here = this.roadScore(p.x, p.y);
      const okMove = (nx, ny) => { const s = this.roadScore(nx, ny); return s === 4 || (here < 4 && s > here); };
      if (vx && !okMove(p.x + vx * dt, p.y)) vx = 0;
      if (vy && !okMove(p.x, p.y + vy * dt)) vy = 0;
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
  splash(x, y) {
    const g = this.add.graphics().setDepth(-4);
    const cor = Phaser.Math.RND.pick([0xff1f8f, 0xff4fa3, 0xffd23f, 0x3de0c8]);
    g.fillStyle(cor, 1).fillRect(x - 8, y - 6, 16, 12);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * Math.random() * 28, s = Phaser.Math.Between(2, 3) * 2;
      g.fillRect(Math.round((x + Math.cos(a) * r) / 2) * 2, Math.round((y + Math.sin(a) * r * 0.7) / 2) * 2, s, s);
    }
    this.cameras.main.shake(90, 0.002);
    this.events.emit('bomba-explodiu', x, y);      // os robôs vão ouvir isso na Fase 1
    this.tweens.add({ targets: g, alpha: 0, delay: 6000, duration: 1500, onComplete: () => g.destroy() });
  }

  iniciarChefao(m) {
    state.paused = true;
    showDialog(['Coronel Fachada:\nEntão você eliminou os meus aliados... Agora vai ter que passar por cima de mim para ganhar!'], () => openChefao(() => {
      showDialog(['Coronel Fachada:\nNão... as paredes... tinham que ficar todas iguais!', 'Os capangas desaparecem. O caminho até o mural está livre.'], () => { this.chefaoVencido = true; this.openMural(m); });
    }));
  }

  openMural(m) {
    // fase 3 (mural-3, Veracidade): primeiro o Coronel, depois o mural
    if (m.id === 'mural-3' && !this.chefaoVencido) { this.iniciarChefao(m); return; }
    const abrir = (cb) => (m.id === 'mural-3' ? this.mostrarCardOmik(cb, 'assets/cards/card_veracidade.png') : openMural(m.id, cb));
    abrir(() => {
      state.paused = false;
      state.found.add(m.id); m.mark.destroy(); updateHud();
      if (state.found.size === state.totalMurais) {
        showDialog([`Aí, ${state.name}! Tu achou os 3 murais da quebrada.`, 'Cada muro conta uma história, e agora tu sabe três delas. 🎉']);
      }
    });
  }
}