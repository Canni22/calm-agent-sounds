// Checks the Claude Code plugin: which sound plays when, and that the options work.
// play.sh and windows.ps1 (for Windows without Git Bash) have to follow the same rules.
// The last tests load the plugin into the real Claude Code. A local server plays the model, so no
// account is needed. They are skipped when Claude Code is not installed.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const WINDOWS = process.platform === 'win32';
const root = fileURLToPath(new URL('..', import.meta.url));
const { hooks } = JSON.parse(readFileSync(`${root}hooks/hooks.json`, 'utf8'));
const DEMO = ['session-start', 'task-acknowledge', 'task-complete', 'task-error', 'input-required', 'resource-limit', 'session-end', 'task-progress'];

const base = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'calm-')));
const copy = (name) => {
  for (const part of ['.claude-plugin', 'hooks', 'packs', 'skills']) cpSync(root + part, path.join(base, name, part), { recursive: true });
  return path.join(base, name);
};
const plugin = copy("Canni's sounds"); // a folder name that needs careful quoting
after(() => {
  try {
    rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  } catch {} // Windows may still hold a file for a moment
});

// What a player wrote into its dry-run folder: { 'task.complete': ['0.60 calm-studio/task-complete'] }
const read = (folder) =>
  Object.fromEntries(
    readdirSync(folder).map((event) => [
      event,
      readFileSync(path.join(folder, event), 'utf8')
        .trim()
        .split(/\r?\n/)
        .map((line) => {
          const [, volume, file] = /^(\S+) (.*)$/.exec(line);
          assert.ok(existsSync(file) || WINDOWS, file);
          return line && `${volume} ${file.replace(/^.*[\\/]packs[\\/]([^\\/]+)[\\/]sounds[\\/](.*)-\d\.wav$/, '$1/$2')}`;
        }),
    ]),
  );
let folders = 0;
const newFolder = () => {
  const folder = path.join(base, `sounds-${folders++}`);
  mkdirSync(folder);
  return folder;
};

const players = [
  ['play.sh', 'sh', [path.join(plugin, 'hooks', 'play.sh')]],
  ['windows.ps1', 'powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(plugin, 'hooks', 'windows.ps1'), '-Category']],
];
for (const [name, program, args] of players) {
  const missing = spawnSync(program, name === 'play.sh' ? ['-c', 'exit 0'] : ['-NoProfile', '-Command', 'exit 0']).status !== 0;
  const options = { skip: missing && `${program} is not here`, timeout: 120_000 };
  const data = path.join(base, `data-${name}`);
  mkdirSync(data);

  const play = (event, input = {}, env = {}) => {
    const folder = newFolder();
    const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|CALM)_/.test(k)));
    const r = spawnSync(program, [...args, event], {
      env: { ...clean, CLAUDE_PLUGIN_ROOT: plugin, CLAUDE_PLUGIN_DATA: data, CLAUDE_CODE_ENTRYPOINT: 'cli', CALM_DRY_RUN: folder, ...env },
      input: JSON.stringify(input),
      encoding: 'utf8',
    });
    // Claude Code would add output to the conversation.
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
    return read(folder);
  };

  test(`${name}: every hook has its sound`, options, () => {
    for (const [event, [{ hooks: [hook] }]] of Object.entries(hooks)) {
      const category = hook.command.split(' ').at(-1);
      if (category === 'listen') continue;
      const sound = category === 'turn.failed' ? 'task.error' : category;
      assert.deepEqual(play(category), { [sound]: [`0.60 calm-studio/${sound.replace('.', '-')}`] }, event);
    }
  });

  test(`${name}: pack, volume and choice of sounds come from /config`, options, () => {
    const glass = { CLAUDE_PLUGIN_OPTION_PACK: 'Calm Glass', CLAUDE_PLUGIN_OPTION_VOLUME: '7', LC_ALL: 'de_DE.UTF-8' }; // 0,07
    assert.deepEqual(play('task.complete', {}, glass), { 'task.complete': ['0.07 calm-glass/task-complete'] });
    assert.deepEqual(play('task.complete', {}, { CLAUDE_PLUGIN_OPTION_VOLUME: '100' }), { 'task.complete': ['1.00 calm-studio/task-complete'] });
    assert.deepEqual(play('task.complete', {}, { CLAUDE_PLUGIN_OPTION_VOLUME: '0' }), {});
    const important = { CLAUDE_PLUGIN_OPTION_SOUNDS: 'Important only' };
    for (const event of ['session.start', 'task.acknowledge', 'session.end']) assert.deepEqual(play(event, {}, important), {}, event);
    for (const event of ['task.complete', 'input.required', 'resource.limit']) assert.deepEqual(Object.keys(play(event, {}, important)), [event]);
    assert.deepEqual(Object.keys(play('turn.failed', { error: 'unknown' }, important)), ['task.error']);
  });

  test(`${name}: a limit is not an error, and only your own prompts are acknowledged`, options, () => {
    assert.deepEqual(Object.keys(play('turn.failed', { error: 'rate_limit' })), ['resource.limit']);
    assert.deepEqual(Object.keys(play('turn.failed', { error: 'billing_error' })), ['resource.limit']);
    assert.deepEqual(play('task.acknowledge', { prompt: '<task-notification>\n<task-id>1</task-id>' }), {});
  });

  test(`${name}: silent in scripts and cloud sessions`, options, () => {
    for (const env of [{ CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }, { CLAUDE_CODE_REMOTE: 'true' }]) assert.deepEqual(play('task.complete', {}, env), {});
  });

  test(`${name}: listen plays every sound once, after the answer`, options, () => {
    assert.deepEqual(play('listen', { command_args: 'glass' }), {});
    assert.deepEqual(Object.keys(play('task.acknowledge', { prompt: '/listen glass' })), ['task.acknowledge']);
    assert.deepEqual(play('task.complete'), { demo: DEMO.map((sound) => `0.60 calm-glass/${sound}`) });
    assert.deepEqual(Object.keys(play('task.complete')), ['task.complete']);

    play('listen'); // interrupted before the answer, then a normal prompt
    play('task.acknowledge', { prompt: 'Hello' });
    assert.deepEqual(Object.keys(play('task.complete')), ['task.complete']);
  });
}

test('every hook starts both players with the same event', () => {
  for (const [event, [{ hooks: [hook] }]] of Object.entries(hooks)) {
    const category = hook.command.split(' ').at(-1);
    // sh stops after the first line. PowerShell doesn't know "exec" and goes on to the second.
    assert.equal(hook.command, `exec sh "\${CLAUDE_PLUGIN_ROOT}/hooks/play.sh" ${category}\n& "\${CLAUDE_PLUGIN_ROOT}/hooks/play.cmd" ${category}`);
    // Only SessionEnd waits: Claude Code ends without waiting for hooks in the background.
    assert.equal(hook.async, event === 'SessionEnd' ? undefined : true, event);
  }
});

// ---- The real Claude Code ----

const quote = (a) => (WINDOWS && /[\s"]/.test(a) ? `"${a}"` : a);
const installed = spawnSync('claude', ['--version'], { shell: WINDOWS }).status === 0;
const real = { skip: !installed && 'Claude Code is not installed', timeout: 180_000 };

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => (raw += d));
  req.on('end', async () => {
    if (!req.url.startsWith('/v1/messages')) return res.writeHead(404).end('{}');
    await sleep(WINDOWS ? 5000 : 500); // a real model takes a moment, too
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    send('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: JSON.parse(raw).model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'ok' } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
    send('message_stop', {});
    res.end();
  });
});
before(() => new Promise((ok) => server.listen(0, '127.0.0.1', ok)));
after(() => {
  server.close();
  server.closeAllConnections?.();
});

async function claude(prompt, { from = audible, options = {}, expected = [] } = {}) {
  const folder = newFolder();
  const config = path.join(folder, '..', `config-${path.basename(folder)}`);
  mkdirSync(config);
  writeFileSync(path.join(config, 'settings.json'), JSON.stringify({ pluginConfigs: { 'calm-agent-sounds@inline': { options } } }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|CALM|ANTHROPIC)/i.test(k)));
  Object.assign(env, {
    HOME: base,
    USERPROFILE: base,
    CLAUDE_CONFIG_DIR: config,
    CALM_DRY_RUN: folder,
    ANTHROPIC_API_KEY: 'not-a-real-key',
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DISABLE_AUTOUPDATER: '1',
    IS_SANDBOX: '1',
  });
  const p = spawn('claude', ['-p', prompt, '--plugin-dir', from].map(quote), { cwd: base, env, shell: WINDOWS, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  await new Promise((ok) => p.on('close', ok));
  for (let i = 0; i < 200 && !expected.every((event) => existsSync(path.join(folder, event))); i++) await sleep(100);
  await sleep(WINDOWS ? 3000 : 300); // whatever should not be there would arrive by now
  return { out: out.trim(), sounds: read(folder) };
}

// `claude -p` is a script, and scripts stay silent. This copy plays anyway, and Claude Code waits for
// its hooks: a script would end before the ones in the background are through.
const audible = copy("Canni's sounds, audible");
for (const [file, from, to] of [
  ['hooks/play.sh', 'in sdk-*)', 'in never)'],
  ['hooks/windows.ps1', "-like 'sdk-*'", "-eq 'never'"],
  ['hooks/hooks.json', /,\s*"async": true/g, ''],
]) {
  const old = readFileSync(path.join(audible, file), 'utf8');
  const text = old.replace(from, to);
  assert.notEqual(text, old, file);
  writeFileSync(path.join(audible, file), text);
}

test('Claude Code plays the sounds of a session', real, async () => {
  const expected = ['session.start', 'task.acknowledge', 'task.complete', 'session.end'];
  const r = await claude('Hello', { expected, options: { pack: 'Calm Glass', volume: 30 } });
  assert.deepEqual(r.sounds, Object.fromEntries(expected.sort().map((event) => [event, [`0.30 calm-glass/${event.replace('.', '-')}`]])), r.out);
});

test('/calm-agent-sounds:listen plays every sound', real, async () => {
  const r = await claude('/calm-agent-sounds:listen glass', { expected: ['demo', 'session.end'] });
  assert.deepEqual(r.sounds.demo, DEMO.map((sound) => `0.60 calm-glass/${sound}`), r.out);
  assert.deepEqual(Object.keys(r.sounds), ['demo', 'session.end', 'session.start', 'task.acknowledge']);
});

test('the plugin is silent in a script', real, async () => {
  const r = await claude('Hello', { from: plugin });
  assert.equal(r.out, 'ok');
  assert.deepEqual(r.sounds, {});
});
