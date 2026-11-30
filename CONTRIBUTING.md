# Contributing to Calm Agent Sounds

Thanks for helping. Issues and pull requests are welcome.

## What helps most

- Hook setups for more agents and editors (Cursor, Windsurf, Copilot, Gemini CLI)
- Bugs in `play.sh` or `install.sh` on your system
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

## Sounds and licenses

Code is released under MIT, sounds under CC BY 4.0. Only contribute sounds you made yourself, and say how they were made (synthesized, recorded, designed in a DAW).

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
