#!/usr/bin/env sh
# Plays one sound for a CESP category, e.g.:  play.sh task.complete
#
# Settings (environment variables):
#   CALM_PACK    calm-studio (default) or calm-glass
#   CALM_VOLUME  0.0 to 1.0, default 0.6 (macOS and Linux; Windows plays at system volume)
#
# Never blocks your agent and never fails: the sound plays in the background, and if there is
# no sound for the category or no audio player, the script simply does nothing.

category="${1:-task.complete}"
here="$(cd "$(dirname "$0")" && pwd)"
pack="${CALM_PACK:-calm-studio}"
volume="${CALM_VOLUME:-0.6}"
name="$(printf '%s' "$category" | tr '.' '-')"

packs="$here/packs"                          # installed: play.sh next to packs/
[ -d "$packs" ] || packs="$here/../packs"   # run from the repository: hooks/play.sh

set -- "$packs/$pack/sounds/$name"-*.wav
[ -f "$1" ] || exit 0

# pick one of the variants at random
pick="$(awk -v n="$#" -v pid="$$" 'BEGIN { srand(); srand(int(rand() * 1000000) + pid); print int(rand() * n) + 1 }')"
eval "file=\${$pick}"

# CALM_DRY_RUN=1 prints the chosen file instead of playing it (for tests)
if [ -n "${CALM_DRY_RUN:-}" ]; then
  printf '%s\n' "$file"
  exit 0
fi

play() {
  if command -v afplay >/dev/null 2>&1; then
    afplay -v "$volume" "$file"
  elif command -v pw-play >/dev/null 2>&1; then
    pw-play --volume "$volume" "$file"
  elif command -v paplay >/dev/null 2>&1; then
    paplay --volume "$(awk -v v="$volume" 'BEGIN { printf "%d", v * 65536 }')" "$file"
  elif command -v aplay >/dev/null 2>&1; then
    aplay -q "$file"
  elif command -v powershell.exe >/dev/null 2>&1; then
    # The path goes in as an environment variable, so a ' in a folder name cannot break the command.
    CALM_FILE="$(cygpath -w "$file" 2>/dev/null || printf '%s' "$file")" \
      powershell.exe -NoProfile -NonInteractive -Command '(New-Object Media.SoundPlayer $env:CALM_FILE).PlaySync()'
  fi
}

(play >/dev/null 2>&1 &)
exit 0
