// Generate art with the OpenAI Images API (gpt-image-2). Usage: node scripts/art/generate.mjs <promptsModule> <outDir> [key ...]
// Reads OPENAI_API_KEY from the environment (never printed). Skips files that already exist (no re-generation).
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const [mod, outDir, ...only] = process.argv.slice(2);
const { PROMPTS } = await import(resolve(mod));
const key = process.env.OPENAI_API_KEY;
if (!key) { console.error('OPENAI_API_KEY is not set'); process.exit(1); }
await mkdir(outDir, { recursive: true });
const names = Object.keys(PROMPTS).filter((k) => !only.length || only.includes(k));
let next = 0;
async function worker() {
  while (next < names.length) {
    const name = names[next++];
    const file = `${outDir}/${name}.png`;
    if (existsSync(file)) { console.log('skip', name); continue; }
    const p = PROMPTS[name];
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch('https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model: 'gpt-image-2', prompt: p.text, size: p.size, quality: 'medium', n: 1 }),
          signal: AbortSignal.timeout(300000),
        });
        const j = await res.json();
        if (!res.ok) throw new Error(`HTTP ${res.status} ${j.error?.message?.slice(0, 120) || ''}`);
        await writeFile(file, Buffer.from(j.data[0].b64_json, 'base64'));
        console.log('ok', name);
        break;
      } catch (e) { console.log('fail', name, attempt + 1, e.message); await new Promise((r) => setTimeout(r, 4000)); }
    }
  }
}
await Promise.all([worker(), worker(), worker()]);
console.log('done');
