import fs from "fs";

// Pastas que eu sugiro (mude aqui se você usar outras)
const esperado = [
  ["public/assets/sprites/villain_sheet.png", 59 * 3, 56 * 5],
  ["public/assets/sprites/drone_sheet.png",   40 * 4, 40 * 3],
  ["public/assets/sprites/jaula_sheet.png",   44 * 4, 45 * 1],
  ["public/assets/props/qg_cinza.png",        203,    192],
  ["public/assets/cards/card_mikael_omik.png", 720,   null],
];

function tamanhoPNG(p) {
  const b = fs.readFileSync(p);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

let erros = 0;
for (const [p, w, h] of esperado) {
  if (!fs.existsSync(p)) {
    console.log("FALTA     ", p);
    erros++;
    continue;
  }
  const [W, H] = tamanhoPNG(p);
  const ok = W === w && (h === null || H === h);
  console.log(ok ? "OK        " : "TAMANHO?  ", p, `${W}x${H}`, ok ? "" : `(esperado ${w}x${h ?? "?"})`);
  if (!ok) erros++;
}

// Procura arquivos soltos no lugar errado
for (const nome of ["villain_sheet.png", "drone_sheet.png", "jaula_sheet.png", "qg_cinza.png", "card_mikael_omik.png"]) {
  const achados = [];
  (function varre(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === ".git" || e.name === "dist") continue;
      const p = d + "/" + e.name;
      if (e.isDirectory()) varre(p);
      else if (e.name === nome) achados.push(p);
    }
  })(".");
  if (achados.length > 1) console.log("DUPLICADO ", nome, "->", achados.join(" | "));
}

console.log(erros ? `\n${erros} problema(s).` : "\nTudo certo.");