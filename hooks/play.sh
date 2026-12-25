#!/usr/bin/env sh
# Plays one sound for a CESP category, e.g.:  play.sh task.complete
# "play.sh demo" plays every category once, one after the other.
#
# Settings (environment variables):
#   CALM_PACK    calm-studio (default) or calm-glass
#   CALM_VOLUME  0.0 to 1.0, default 0.6
# In the Claude Code plugin they come from /config instead.
#
# Never blocks your agent and never fails: the sound plays in the background, and if there is
# no sound for the category or no audio player, the script simply does nothing.

category="${1:-task.complete}"
here="$(cd "$(dirname "$0")" && pwd)"
pack="${CALM_PACK:-calm-studio}"
volume="${CALM_VOLUME:-0.6}"

# Numbers have a point here, even where people write 0,6.
awk() { LC_ALL=C command awk "$@"; }

# True if another Stop hook has just sent Claude back to work, as Dauerbetrieb does. Claude Code notes
# in the transcript what the Stop hooks said, normally at once. When in doubt, the sound plays.
sent_back() {
  transcript="$(printf '%s' "$event" | sed -n 's/.*"transcript_path":"\([^"]*\)".*/\1/p' | sed 's/\\\\/\//g')"
  [ -r "$transcript" ] || return 1
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sleep 0.2
    outcome="$(tail -n 40 "$transcript" 2>/dev/null | awk '
      /"type":"assistant"/ { outcome = "" }
      /"subtype":"stop_hook_summary"/ {
        outcome = "done"
        if (/"hookAdditionalContext":\["/ || (/"hookErrors":\["/ && /"failedHookErrorIndexes":\[\]/)) outcome = "back"
      }
      /"subtype":"turn_duration"/ { outcome = "done" }
      END { print outcome }')"
    [ -z "$outcome" ] || break
  done
  [ "$outcome" = back ]
}

# Started by the Claude Code plugin. windows.ps1 follows the same rules without Git Bash.
if [ -n "${CLAUDE_PLUGIN_ROOT:-}" ]; then
  # Nobody is listening in scripts (claude -p, Agent SDK) and in cloud sessions.
  case "${CLAUDE_CODE_ENTRYPOINT:-}" in sdk-*) exit 0 ;; esac
  [ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && exit 0

  pack="$(printf '%s' "${CLAUDE_PLUGIN_OPTION_PACK:-$pack}" | tr 'A-Z ' 'a-z-')" # "Calm Glass" is calm-glass
  volume="$(awk -v v="${CLAUDE_PLUGIN_OPTION_VOLUME:-60}" 'BEGIN { v /= 100; printf "%.2f", (v < 0 ? 0 : (v > 1 ? 1 : v)) }')"
  event="$([ -t 0 ] || cat)"
  listen="${CLAUDE_PLUGIN_DATA:-}/listen"

  case "$category" in
    listen)
      # /calm-agent-sounds:listen notes the pack here. The sounds follow when Claude has answered.
      case "$event" in
        *'"command_args":"'*[Gg]lass*) pack=calm-glass ;;
        *'"command_args":"'*[Ss]tudio*) pack=calm-studio ;;
      esac
      printf '%s' "$pack" 2>/dev/null >"$listen"
      exit 0
      ;;
    task.acknowledge)
      case "$event" in
        # A background task that reports back also counts as a prompt. You did not send that one.
        *'"prompt":"<task-notification>'*) exit 0 ;;
        *'"prompt":"/'*listen*) ;;
        *) rm -f "$listen" ;;
      esac
      ;;
    task.complete)
      if [ -f "$listen" ]; then
        category=demo
        pack="$(cat "$listen")"
        rm -f "$listen"
      else
        # Agents that still run in the background wake Claude up again. It isn't done yet.
        case "$event" in *'"type":"subagent"'* | *'"type":"workflow"'*) exit 0 ;; esac
        sent_back && exit 0
      fi
      ;;
    turn.failed)
      case "$event" in
        *'"error":"rate_limit"'* | *'"error":"billing_error"'*) category=resource.limit ;;
        *) category=task.error ;;
      esac
      ;;
  esac

  case "${CLAUDE_PLUGIN_OPTION_SOUNDS:-}/$category" in
    Important*/task.complete | Important*/task.error | Important*/input.required | Important*/resource.limit | Important*/demo) ;;
    Important*) exit 0 ;;
  esac
fi

[ "$(awk -v v="$volume" 'BEGIN { print (v > 0) }')" = 1 ] || exit 0

packs="$here/packs"                          # installed: play.sh next to packs/
[ -d "$packs" ] || packs="$here/../packs"   # run from the repository: hooks/play.sh

# prints one of the variants for a category, picked at random, or nothing if there is none
choose() {
  set -- "$packs/$pack/sounds/$(printf '%s' "$1" | tr '.' '-')"-*.wav
  [ -f "$1" ] || return 0
  shift "$(awk -v n="$#" -v pid="$$" 'BEGIN { srand(); srand(int(rand() * 1000000) + pid); print int(rand() * n) }')"
  printf '%s\n' "$1"
}

windows_path() {
  cygpath -w "$1" 2>/dev/null || wslpath -w "$1" 2>/dev/null || printf '%s\n' "$1"
}

# paplay comes before pw-play: it also works with PipeWire, while pw-play waits forever where PipeWire
# only handles video (Ubuntu 22.04). If a player fails, the next one gets its turn.
# paplay's scale is cubic, so it needs the cube root to be as loud as the others.
play() {
  has afplay && afplay -v "$volume" "$1" && return
  has paplay && paplay --volume "$(awk -v v="$volume" 'BEGIN { printf "%d", v ^ (1 / 3) * 65536 }')" "$1" && return
  has pw-play && timeout 10 pw-play --volume "$volume" "$1" && return
  has aplay && aplay -q "$1" && return
  has powershell.exe && powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass \
    -File "$(windows_path "$here/windows.ps1")" -Sound "$(windows_path "$1")" -Volume "$volume"
}

has() { command -v "$1" >/dev/null 2>&1; }

if [ "$category" = demo ]; then
  set -- session.start task.acknowledge task.complete task.error input.required resource.limit session.end task.progress
else
  set -- "$category"
fi

# For tests: CALM_DRY_RUN=1 prints the chosen file instead of playing it. Any other value is a folder
# that gets a file named after the category, with one line per sound: volume and file.
if [ -n "${CALM_DRY_RUN:-}" ]; then
  for c in "$@"; do
    file="$(choose "$c")"
    if [ -z "$file" ]; then
      continue
    elif [ "$CALM_DRY_RUN" = 1 ]; then
      printf '%s\n' "$file"
    else
      printf '%s %s\n' "$volume" "$file" >>"$CALM_DRY_RUN/$category"
    fi
  done
  exit 0
fi

(
  for c in "$@"; do
    file="$(choose "$c")"
    [ -n "$file" ] && play "$file"
    [ $# -eq 1 ] || sleep 1
  done
) </dev/null >/dev/null 2>&1 &
exit 0
