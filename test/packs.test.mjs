// Checks the packs against the rules of CESP v1.0 and the PeonPing registry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const packs = readdirSync(`${root}packs`);
const CORE = ['session.start', 'task.acknowledge', 'task.complete', 'task.error', 'input.required', 'resource.limit'];
const EXTENDED = ['user.spam', 'session.end', 'task.progress'];

test('there are two packs', () => {
  assert.deepEqual(packs.sort(), ['calm-glass', 'calm-studio']);
});

for (const pack of packs) {
  const dir = `${root}packs/${pack}/`;
  const manifest = JSON.parse(readFileSync(`${dir}openpeon.json`, 'utf8'));

  test(`${pack}: manifest has the required and recommended fields`, () => {
    assert.equal(manifest.cesp_version, '1.0');
    assert.equal(manifest.name, pack);
    assert.match(manifest.name, /^[a-z0-9][a-z0-9_-]*$/);
    assert.ok(manifest.display_name.length >= 1 && manifest.display_name.length <= 128);
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    assert.ok(manifest.description.length <= 256, 'description max 256 characters');
    assert.deepEqual(manifest.author, { name: 'Canni', github: 'Canni22' });
    assert.equal(manifest.license, 'CC-BY-4.0');
    assert.ok(manifest.tags.length <= 10);
  });

  test(`${pack}: only CESP categories, every core category covered`, () => {
    for (const c of Object.keys(manifest.categories)) assert.ok(CORE.includes(c) || EXTENDED.includes(c), c);
    for (const c of CORE) assert.ok(manifest.categories[c]?.sounds.length > 0, c);
  });

  test(`${pack}: every sound exists, is a valid WAV under 1 MB and matches its hash`, () => {
    let total = 0;
    for (const { sounds } of Object.values(manifest.categories)) {
      for (const s of sounds) {
        assert.match(s.file, /^sounds\/[a-zA-Z0-9._-]+\.wav$/);
        assert.ok(s.label && s.label.length > 0);
        const bytes = readFileSync(dir + s.file);
        assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', s.file);
        assert.ok(bytes.length < 1024 * 1024, `${s.file} under 1 MB`);
        assert.equal(createHash('sha256').update(bytes).digest('hex'), s.sha256, `${s.file} hash`);
        total += bytes.length;
      }
    }
    for (const f of readdirSync(dir)) total += statSync(dir + f).isFile() ? statSync(dir + f).size : 0;
    assert.ok(total < 50 * 1024 * 1024, 'pack under 50 MB');
  });

  test(`${pack}: no stray files in sounds/`, () => {
    const listed = new Set(Object.values(manifest.categories).flatMap((c) => c.sounds.map((s) => s.file)));
    for (const f of readdirSync(`${dir}sounds`)) assert.ok(listed.has(`sounds/${f}`), f);
  });
}

test('the files on disk match the recipes (deterministic render)', () => {
  execFileSync(process.execPath, [`${root}synth/render.mjs`, '--check'], { stdio: 'pipe' });
});

test('play.sh picks a sound of the right category and stays quiet otherwise', { skip: process.platform === 'win32' && !process.env.SHELL }, () => {
  const run = (args, env = {}) => execFileSync('sh', [`${root}hooks/play.sh`, ...args], { env: { ...process.env, CALM_DRY_RUN: '1', ...env } }).toString().trim();
  assert.match(run(['task.complete']), /packs\/calm-studio\/sounds\/task-complete-[12]\.wav$/);
  assert.match(run(['input.required'], { CALM_PACK: 'calm-glass' }), /packs\/calm-glass\/sounds\/input-required-[12]\.wav$/);
  assert.equal(run(['user.spam']), '');
});

// Mirrors the audio checks of the PeonPing registry (.github/scripts/quality-check.py), so the packs get no warnings.
test('packs pass the registry audio checks without warnings', async () => {
  const { lufs, trailingSilence, peakDb, readWav } = await import('../synth/loudness.mjs');
  for (const pack of packs) {
    const values = [];
    for (const f of readdirSync(`${root}packs/${pack}/sounds`)) {
      const { samples, rate } = readWav(readFileSync(`${root}packs/${pack}/sounds/${f}`));
      const seconds = samples.length / rate;
      assert.ok(seconds >= 0.1 && seconds <= 5, `${pack}/${f}: length ${seconds}`);
      assert.ok(peakDb(samples) < -0.5, `${pack}/${f}: peak`);
      assert.ok(trailingSilence(samples, rate) <= 0.5, `${pack}/${f}: trailing silence`);
      const l = lufs(samples, rate);
      if (l !== null) {
        assert.ok(l >= -35 && l <= -8, `${pack}/${f}: ${l.toFixed(1)} LUFS`);
        values.push(l);
      }
    }
    values.sort((a, b) => a - b);
    assert.ok(values[Math.floor(values.length / 2)] > -26, `${pack}: median loudness`);
    assert.ok(values.at(-1) - values[0] < 15, `${pack}: loudness spread`);
  }
});
