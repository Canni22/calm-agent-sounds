#!/usr/bin/env node
/*
 * Renders every pack into packs/<pack>/: the WAV files, a CESP v1.0 manifest (openpeon.json, with
 * SHA-256 hashes), the CC BY 4.0 license and a short README.
 *
 * Usage:  npm run render             write files
 *         npm run render -- --check  only verify that the files on disk match the recipes
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RATE, finish, measure, wav } from './engine.mjs';
import { lufs } from './loudness.mjs';
import { CATEGORIES, PACKS, fileName } from './packs.mjs';

const PEAK_CEILING_DB = -1.5; // headroom for inter-sample peaks
const TAIL_FLOOR_DB = -45; // the tail ends once the sound stays below this level
const TAIL_FADE_S = 0.08;

/**
 * Mastering for notification sounds: bring the sound to a target integrated loudness (LUFS),
 * keep the peak below the ceiling, then end the tail where it fades below -45 dBFS with a short fade.
 * Clips under 0.5 s have no reliable integrated loudness; they are measured padded to 0.5 s.
 */
export function master(samples, targetLufs) {
  const measured = lufs(samples.length >= RATE / 2 ? samples : Float32Array.from({ length: RATE / 2 }, (_, i) => samples[i] ?? 0), RATE);
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const gainDb = Math.min(targetLufs - measured, PEAK_CEILING_DB - 20 * Math.log10(peak));
  const g = Math.pow(10, gainDb / 20);
  const out = samples.map((v) => v * g);
  const floor = Math.pow(10, TAIL_FLOOR_DB / 20);
  let end = out.length - 1;
  while (end > 0 && Math.abs(out[end]) < floor) end--;
  const cut = out.slice(0, Math.min(out.length, end + Math.round(TAIL_FADE_S * RATE)));
  const fade = Math.min(cut.length, Math.round(TAIL_FADE_S * RATE));
  for (let i = 0; i < fade; i++) cut[cut.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
  return cut;
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
export const VERSION = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function renderPack(packName) {
  const pack = PACKS[packName];
  const files = {};
  const categories = {};
  for (const [category, def] of Object.entries(CATEGORIES)) {
    categories[category] = { sounds: [] };
    def.variants.forEach((variant, i) => {
      const samples = master(finish(variant.render(pack), { space: pack.space, peakDb: -12 }), def.lufs);
      const bytes = wav(samples);
      const file = `sounds/${fileName(category, i)}`;
      files[file] = { bytes, seconds: measure(samples).seconds };
      categories[category].sounds.push({ file, label: variant.label, sha256: sha256(bytes) });
    });
  }
  const manifest = {
    cesp_version: '1.0',
    name: packName,
    display_name: pack.displayName,
    version: VERSION,
    description: pack.description,
    author: { name: 'Canni', github: 'Canni22' },
    license: 'CC-BY-4.0',
    homepage: 'https://github.com/Canni22/calm-agent-sounds',
    tags: pack.tags,
    categories,
  };
  files['openpeon.json'] = { bytes: Buffer.from(JSON.stringify(manifest, null, 2) + '\n') };
  files['README.md'] = {
    bytes: Buffer.from(`# ${pack.displayName}

${pack.description}

A [CESP v1.0](https://github.com/PeonPing/openpeon) sound pack, part of [Calm Agent Sounds](https://github.com/Canni22/calm-agent-sounds).

Sounds by Canni (Code Labor), licensed under [CC BY 4.0](LICENSE).
`),
  };
  const license = readFileSync(join(root, 'synth', 'LICENSE-SOUNDS.txt'), 'utf8').replaceAll('{{PACK}}', pack.displayName);
  files['LICENSE'] = { bytes: Buffer.from(license) };
  return { manifest, files };
}

function main() {
  const problems = [];
  const rows = [];
  for (const packName of Object.keys(PACKS)) {
    const dir = join(root, 'packs', packName);
    const { files } = renderPack(packName);
    if (!check) {
      mkdirSync(join(dir, 'sounds'), { recursive: true });
      const keep = new Set(Object.keys(files));
      for (const f of readdirSync(join(dir, 'sounds'))) if (!keep.has(`sounds/${f}`)) rmSync(join(dir, 'sounds', f));
    }
    for (const [rel, { bytes, seconds }] of Object.entries(files)) {
      const path = join(dir, rel);
      if (check) {
        if (!existsSync(path) || Buffer.compare(readFileSync(path), Buffer.from(bytes)) !== 0) problems.push(`${packName}/${rel} differs from its recipe`);
      } else {
        writeFileSync(path, bytes);
      }
      if (seconds) rows.push({ pack: packName, file: rel, s: seconds.toFixed(2), kb: (bytes.length / 1024).toFixed(1) });
    }
    if (!check) console.log(`${packName}: openpeon.json sha256 ${sha256(files['openpeon.json'].bytes)}`);
  }
  if (!check) console.table(rows);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(check ? 'All packs match their recipes.' : `Rendered ${rows.length} sounds.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
