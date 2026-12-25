// 介面新增了字型子集沒有的字時讓建置失敗，避免畫面混入系統字型。
import { readdirSync, readFileSync } from 'node:fs';
const have = new Set(readFileSync('src/assets/fonts/coverage.txt', 'utf8'));
const miss = new Map();
const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = `${d}/${e.name}`;
  if (e.isDirectory()) return walk(p);
  if (!/\.(tsx?|json)$/.test(e.name) || /mock\.ts|history|reference|surrogate|steady/.test(e.name)) return;
  for (const c of readFileSync(p, 'utf8')) if (c >= ' ' && !have.has(c)) miss.set(c, p);
});
['src', 'public/data'].forEach(walk);
if (miss.size) {
  console.error(`字型子集缺少 ${miss.size} 個字：${[...miss].map(([c, p]) => `${c}（${p}）`).join('、')}\n請執行：../backend/.venv/Scripts/python.exe scripts/build_fonts.py`);
  process.exit(1);
}
console.log('字型涵蓋檢查通過');
