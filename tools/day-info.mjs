// node tools/day-info.mjs d.b2.05 [...] — краткая карточка дня из дорожной карты
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync('C:/Users/Hp/alterna level/roadmap/roadmap.json', 'utf8'));
const all = []; (function w(o) { if (o && typeof o === 'object') { if (typeof o.id === 'string' && /^d\.b2\.\d\d$/.test(o.id) && o.lessons) all.push(o); for (const k in o) w(o[k]); } })(r);
for (const id of process.argv.slice(2)) {
  const t = all.find((x) => x.id === id); if (!t) { console.log(id, '—'); continue; }
  const { lessons, sample, ...rest } = t;
  console.log(JSON.stringify({ ...rest, lessons: lessons.map((l) => ({ part: l.part, blocks: l.blocks.map((b) => b.key), ex: l.exercises.map((e) => e.type) })), sample: sample ? JSON.stringify(sample).slice(0, 1500) : null }));
}
