// prisma/schema.prisma-аас MongoDB индексийн жагсаалт үүсгэнэ → src/lib/db-indexes.generated.ts
// Ажиллуулах: node scripts/gen-db-indexes.mjs (schema өөрчлөгдөх бүрт)
import fs from 'node:fs';
const src = fs.readFileSync('prisma/schema.prisma', 'utf8');
const out = [];
for (const m of src.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
  const [, model, body] = m;
  const coll = body.match(/@@map\("([^"]+)"\)/)?.[1] || model;
  const mapOf = {};
  for (const line of body.split('\n')) {
    const f = line.match(/^\s+(\w+)\s+\S+.*@map\("([^"]+)"\)/);
    if (f) mapOf[f[1]] = f[2];
  }
  const col = (n) => mapOf[n] || n;
  for (const line of body.split('\n')) {
    const f = line.match(/^\s+(\w+)\s+([\w?\[\]]+).*\s@unique\b/);
    // Сонголттой (?) талбарт олон null байж болох тул unique-ийг шаардахгүй (хурдасгах индекс л)
    if (f && !line.includes('@id')) out.push({ coll, key: { [col(f[1])]: 1 }, unique: !f[2].endsWith('?') });
  }
  for (const im of body.matchAll(/@@(index|unique)\(\[([^\]]+)\]/g)) {
    const key = {};
    for (const part of im[2].split(',').map((s) => s.trim()).filter(Boolean)) {
      const name = part.match(/^(\w+)/)[1];
      key[col(name)] = /sort:\s*Desc/.test(part) ? -1 : 1;
    }
    out.push({ coll, key, unique: im[1] === 'unique' });
  }
}
const body = `// Автоматаар үүсгэсэн — scripts/gen-db-indexes.mjs. Гараар бүү засаарай.\nexport type DbIndexSpec = { coll: string; key: Record<string, 1 | -1>; unique?: boolean };\nexport const SCHEMA_INDEXES: DbIndexSpec[] = ${JSON.stringify(out, null, 0)};\n`;
fs.writeFileSync('src/lib/db-indexes.generated.ts', body);
console.log(out.length, 'index');
