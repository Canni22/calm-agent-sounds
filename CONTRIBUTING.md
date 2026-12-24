# Contributing to Calm Agent Sounds

Thanks for helping. Issues and pull requests are welcome.

## What helps most

- Hook setups for more agents and editors (Cursor, Windsurf, Copilot, Gemini CLI)
- Bugs in the plugin, `play.sh` or `install.sh` on your system
- Ideas for a new calm pack (open a **Pack request**)

## Working on it

```sh
npm test         # all checks
npm run render   # re-render the sounds after changing a recipe
npm run dev      # local demo page
```

The packs are rendered from the recipes in `synth/packs.mjs`. Change a recipe, run `npm run render`, and commit the recipe together with the changed files in `packs/`. `npm test` checks the CESP rules, the hashes and that the files match the recipes.

- Keep it calm: no voices, no jokes, nothing that startles.
- `play.sh` must stay POSIX `sh`, run in the background and never fail the agent.
- `windows.ps1` follows the same rules for the plugin on Windows without Git Bash. Change both, the tests compare them.

To try the plugin from your copy, start `claude --plugin-dir .`. If Claude Code is installed, `npm test` loads the plugin into it as well. A local server plays the model, so this needs no account. People only get a changed plugin once `version` in `.claude-plugin/plugin.json` goes up.

## Sounds and licenses

Code is released under MIT, sounds under CC BY 4.0. Only contribute sounds you made yourself, and say how they were made (synthesized, recorded, designed in a DAW).

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
