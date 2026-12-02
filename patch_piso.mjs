import fs from 'fs';

const f = 'src/mapdata.json';
const m = JSON.parse(fs.readFileSync(f, 'utf8'));

let n = 0;
for (let y = 26; y <= 29; y++) {
  const r = m.ground[y].split('');
  for (let x = 60; x <= 64; x++) {
    if (r[x] === 'd' || r[x] === 'g') { r[x] = 'p'; n++; }
  }
  m.ground[y] = r.join('');
}

fs.writeFileSync(f, JSON.stringify(m, null, 1));
console.log('tiles trocados:', n);