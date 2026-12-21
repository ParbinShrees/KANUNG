// Fails when a screen text passed to t("…") has no Nepali entry in src/i18n/ne.ts. Run by `npm run lint`.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx?$/.test(name) && !path.includes(join("i18n", "ne.ts"))) files.push(path);
  }
};
walk(root);

// Keys in ne.ts are written as "English": "नेपाली", one per line.
const known = new Set();
for (const m of readFileSync(join(root, "i18n", "ne.ts"), "utf8").matchAll(/^\s*("(?:[^"\\]|\\.)*")\s*:/gm)) known.add(JSON.parse(m[1]));

const missing = new Map();
// wrong("…") lists a mistake in lib/importSheet.ts; the import page passes it to t().
const call = /\b(?:t|wrong)\(\s*("(?:[^"\\]|\\.)*")/g;
for (const file of files) {
  for (const m of readFileSync(file, "utf8").matchAll(call)) {
    const text = JSON.parse(m[1]);
    if (!known.has(text)) missing.set(text, file.slice(root.length));
  }
}

if (missing.size) {
  console.error(`${missing.size} screen text(s) have no Nepali in src/i18n/ne.ts:`);
  for (const [text, file] of missing) console.error(`  ${JSON.stringify(text)}  (${file})`);
  process.exit(1);
}
console.log(`Nepali word list complete (${known.size} entries).`);
