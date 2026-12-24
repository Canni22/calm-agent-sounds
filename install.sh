#!/usr/bin/env sh
# Copies the packs and the player script to ~/.calm-agent-sounds (or $CALM_HOME),
# plays a short test sound and shows how to connect your agent.
# It changes no settings file: you add the hooks yourself (see below).
set -eu

src="$(cd "$(dirname "$0")" && pwd)"
dest="${CALM_HOME:-$HOME/.calm-agent-sounds}"

mkdir -p "$dest"
cp -R "$src/packs" "$dest/"
cp "$src/hooks/play.sh" "$src/hooks/windows.ps1" "$dest/"
chmod +x "$dest/play.sh"

"$dest/play.sh" session.start

cat <<EOT

Calm Agent Sounds is installed in $dest

Claude Code: the plugin is easier. In Claude Code, type
  /plugin install calm-agent-sounds --marketplace Canni22/calm-agent-sounds
Without the plugin, merge the "env" and "hooks" from
  $src/hooks/claude-code.json
into ~/.claude/settings.json (or a project's .claude/settings.json).

Codex: add this line to ~/.codex/config.toml
  notify = ["sh", "$dest/play.sh", "task.complete"]

peon-ping (Cursor, Copilot, Windsurf and more):
  peon packs install-local $dest/packs/calm-studio

Try a sound:  $dest/play.sh input.required
Other pack:   set CALM_PACK=calm-glass
EOT
