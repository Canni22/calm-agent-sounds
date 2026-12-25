<a href="https://canni22.github.io/calm-agent-sounds/"><img src=".github/social-preview.png" alt="Calm Agent Sounds: quiet notification sounds for coding agents, by Canni at Code Labor"></a>

# Calm Agent Sounds

Quiet notification sounds for Claude Code, Codex and other coding agents.
Know when your agent is done or needs you, without being startled.

**[Listen to both packs →](https://canni22.github.io/calm-agent-sounds/)**

In Claude Code, one line installs the plugin:

```
/plugin install calm-agent-sounds --marketplace Canni22/calm-agent-sounds
```

Sounds: CC BY 4.0 · Scripts: MIT · [CESP v1.0](https://github.com/PeonPing/openpeon) packs · works with [peon-ping](https://github.com/PeonPing/peon-ping)

## Packs

| Pack | Sound | Without the plugin |
|---|---|---|
| **Calm Studio** (default) | marimba, felt and kalimba in a warm room | `CALM_PACK=calm-studio` |
| **Calm Glass** | glass, celesta and bell in an airy room | `CALM_PACK=calm-glass` |

In the plugin, choose the pack in `/config`. Each pack has two variants per event, so repeated events don't sound mechanical.

| Event | Means | Claude Code hook |
|---|---|---|
| `session.start` | A session starts | `SessionStart` |
| `task.acknowledge` | Your prompt was received | `UserPromptSubmit` |
| `task.complete` | The agent is done | `Stop` |
| `task.error` | Something failed | `StopFailure` (plugin) |
| `input.required` | The agent needs you: a permission or a question | `Notification` |
| `resource.limit` | A limit was hit: context, rate or credits | `PreCompact`, `StopFailure` (plugin) |
| `session.end` | The session ends | `SessionEnd` |
| `task.progress` | A long task is still running | via peon-ping |

## Install

### Claude Code

```
/plugin install calm-agent-sounds --marketplace Canni22/calm-agent-sounds
```

It works right away, on macOS, Windows and Linux. You need Claude Code 2.1.275 or later (`claude update`).

- **Hear every sound:** `/calm-agent-sounds:listen`. Add `studio` or `glass` for a certain pack.
- **Change pack, volume or which sounds play:** open `/config` and type `calm`. "Important only" keeps the sounds for
  done, needs you, error and limit.
- **Done means done:** there is no sound while agents are still working in the background, or when another hook sends
  Claude back to work, as [Dauerbetrieb](https://github.com/Canni22/dauerbetrieb) does.

The plugin only plays sounds. It sends nothing and changes none of your settings. In scripts (`claude -p`) and in cloud
sessions it stays silent.

**New version?** Type `/plugin`, open Marketplaces, choose `calm-agent-sounds` and then Update marketplace.

Did you add the hooks to your `settings.json` before there was a plugin? Take them out, or every sound plays twice.

**No sound?** It plays on the computer where Claude Code runs, so there is none over SSH or in a container.
On Linux you need `paplay` (PulseAudio or PipeWire), `pw-play` (PipeWire) or `aplay` (ALSA, always at full volume).

### Without the plugin

```sh
git clone https://github.com/Canni22/calm-agent-sounds
sh calm-agent-sounds/install.sh
```

This copies the packs and a small player script to `~/.calm-agent-sounds` and plays a test sound.
It changes no settings file. On Windows, run it in Git Bash.

For Claude Code, merge the `env` and `hooks` from [`hooks/claude-code.json`](hooks/claude-code.json) into
`~/.claude/settings.json` (or a project's `.claude/settings.json`). Set `CALM_PACK` and `CALM_VOLUME` (0.0 to 1.0) in `env`.

### Codex

Run `install.sh` as above, then add to `~/.codex/config.toml`, with your home folder in the path:

```toml
notify = ["sh", "/home/you/.calm-agent-sounds/play.sh", "task.complete"]
```

### peon-ping (Cursor, Copilot, Windsurf and more)

After `install.sh`:

```sh
peon packs install-local ~/.calm-agent-sounds/packs/calm-studio
```

### Anything else

The player takes a CESP event name, so any script can use it:

```sh
npm run build && ~/.calm-agent-sounds/play.sh task.complete || ~/.calm-agent-sounds/play.sh task.error
```

## Why calm

- **No voices, no jokes.** Short instrumental cues you can hear a hundred times a day.
- **Clear priorities.** `input.required` is the clearest sound, `task.progress` is barely there.
- **One key.** All sounds share a key (D major pentatonic), so they never clash with each other.
- **Never in the way.** The player runs in the background and never fails your agent: if a sound or an audio player is missing, it does nothing.

## How the sounds are made

Every sound is synthesized in code: no samples, no recordings, no AI audio models.
The recipes live in [`synth/packs.mjs`](synth/packs.mjs). Rendering is deterministic and writes the WAV files,
the CESP manifests with SHA-256 hashes, and the license files. Each event is mastered to a loudness target
(ITU-R BS.1770, from -17 LUFS for `input.required` down to -26 LUFS for `task.progress`), and the tests check the
audio rules of the PeonPing registry.

```sh
npm run render   # writes packs/
npm test         # CESP checks, hashes, that the files match the recipes, and the plugin in the real Claude Code
npm run dev      # listening page at http://localhost:4322
```

Sound design: [Canni](https://github.com/Canni22).

## License

- **Sounds** (`packs/`): [CC BY 4.0](packs/calm-studio/LICENSE). Free for any use, including commercial, as long as you give credit:

  > "Calm Studio" from Calm Agent Sounds by Canni (Code Labor), https://github.com/Canni22/calm-agent-sounds, CC BY 4.0

- **Scripts and code**: [MIT](LICENSE)

---

<sub>Made by [Canni](https://github.com/Canni22), design engineer at
[Code Labor](https://code-labor.com/?utm_source=github&utm_medium=repo&utm_campaign=calm-agent-sounds):
AI solutions, apps & software, built secure, ready to use.
Building with AI agents? [Talk to us](https://code-labor.com/?utm_source=github&utm_medium=repo&utm_campaign=calm-agent-sounds#kontakt).</sub>
