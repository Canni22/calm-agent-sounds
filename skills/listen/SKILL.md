---
name: listen
description: "Plays all sounds of Calm Agent Sounds once. Only the user starts this command."
argument-hint: "[studio or glass]"
disable-model-invocation: true
---

As soon as you have answered, the plugin plays all of its sounds, one after the other. It does that by itself: do not run any command.

Tell the user in the user's language, as a short numbered list, what they will hear in this order: a session starts, your prompt was received, Claude is done, something failed, Claude needs you, a limit was reached, the session ends, a long task is still running.

Then add in one sentence that sound pack, volume and which sounds play can be changed in `/config`. If they hear nothing, point to "No sound?" on https://github.com/Canni22/calm-agent-sounds.
