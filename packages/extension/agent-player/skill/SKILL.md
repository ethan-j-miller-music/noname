---
name: noname-agent-player
description: Play a Noname player seat through the local structured-data bridge in this repository, without screenshots or built-in AI takeover.
---

Run commands from the repository root. Read `docs/agent-player-api.md` for startup, attachment and protocol details. The bridge runs only on loopback and writes its connection token to ignored `output/agent-player/connection.json`. Do not print or commit the token.

Use `pnpm agent:dev` or run `start-agent.cmd` on Windows to start the game and the local lobby together. For a human-hosted match, join the host's room at `ws://127.0.0.1:8082` in a separate browser profile and attach the bridge to the agent's page.

On first navigation, check for the GPL JavaScript confirmation if loading stalls. After accepting the license, handle it with `page.acceptDialog()` in ego-browser, then handle the in-page update notice. For repeat autoplay alerts on older checkouts, see the pre-navigation workaround in the startup documentation.

Use `node packages/extension/agent-player/client.mjs state` to inspect the full visible observation, or `brief` to omit repeated descriptions. Obtain card and skill rules from the full state before making an unfamiliar choice.

Choose actions yourself. The client is an executor, not a policy or an LLM. Do not call `ai.basic`, enable auto play, modify cards/health, inspect opponent hands or hidden identities, or replace the game's outcome. Opponent hand counts are public; their card identities are not.

Useful commands:

```sh
node packages/extension/agent-player/client.mjs play CARD_ID TARGET_PLAYER_ID
node packages/extension/agent-player/client.mjs recast CARD_ID
node packages/extension/agent-player/client.mjs control ok
node packages/extension/agent-player/client.mjs control cancel
node packages/extension/agent-player/client.mjs control 结束回合
node packages/extension/agent-player/client.mjs control SKILL_NAME
node packages/extension/agent-player/client.mjs select card:CARD_ID
node packages/extension/agent-player/client.mjs select target:PLAYER_ID
node packages/extension/agent-player/client.mjs select button:BUTTON_ID
```

`play` selects one card, optionally the specified target, then confirms only if `ok` is exposed. For conversions, multiple cards/targets, or special dialogs, use `select` one step at a time and inspect the resulting candidates. A `selected: true` action toggles selection off. Candidate sets change after each selection. Never invent action IDs.

Recast from an unselected action phase using `recast CARD_ID`, or choose `control _recasting` first, then select and confirm the card. Ordinary card selection hides the recast skill until the selection is cleared.

The raw `act REVISION ACTION_ID` command returns a command ID. Query `receipt COMMAND_ID` to check execution. `play` and `recast` return `submitted` when confirmation is sent or the original choice advances, and `needs_choice` when the returned state requires another selection. Both include successful `receipts`. Continue from the returned state without replaying successful steps. After a timeout, resolve the pending receipt before resending.

For `running`, wait and re-read; a game animation or an opponent turn is not a player decision. For `choice`, act only on returned candidates. For `over`, read `outcome.win`, stop gameplay, and report the result. If a choice cannot be expressed, preserve the observation and report the gap instead of silently delegating to the built-in AI.

Completed matches cover two-player identity mode against a built-in opponent and a human host on the local lobby. Other modes and custom dialogs may have interaction gaps.
