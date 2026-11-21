---
name: noname-agent-player
description: Play a Noname player seat through the local structured-data bridge in this repository, without screenshots or built-in AI takeover.
---

Run commands from the repository root. Read `docs/agent-player-api.md` for startup, attachment and protocol details. The bridge runs only on loopback and writes its connection token to ignored `output/agent-player/connection.json`. Do not print or commit the token.

Use `node packages/extension/agent-player/client.mjs state` to inspect the full visible observation, or `brief` to omit repeated descriptions. Obtain card and skill rules from the full state before making an unfamiliar choice.

Choose actions yourself. The client is an executor, not a policy or an LLM. Do not call `ai.basic`, enable auto play, modify cards/health, inspect opponent hands or hidden identities, or replace the game's outcome. Opponent hand counts are public; their card identities are not.

Useful commands:

```sh
node packages/extension/agent-player/client.mjs play CARD_ID TARGET_PLAYER_ID
node packages/extension/agent-player/client.mjs control ok
node packages/extension/agent-player/client.mjs control cancel
node packages/extension/agent-player/client.mjs control 结束回合
node packages/extension/agent-player/client.mjs control SKILL_NAME
node packages/extension/agent-player/client.mjs select card:CARD_ID
node packages/extension/agent-player/client.mjs select target:PLAYER_ID
node packages/extension/agent-player/client.mjs select button:BUTTON_ID
```

`play` selects one card, optionally the specified target, then confirms only if `ok` is exposed. For conversions, multiple cards/targets, or special dialogs, use `select` one step at a time and inspect the resulting candidates. A `selected: true` action toggles selection off. Candidate sets change after each selection. Never invent action IDs.

The raw `act REVISION ACTION_ID` command returns a command ID; query `receipt COMMAND_ID` before deciding whether it succeeded. Convenience commands wait for the receipt and a new actionable state. If a convenience command reports that confirmation is unavailable, earlier selections may already have succeeded: read state and continue, rather than replaying the whole command. A timeout is not permission to resend an action of unknown status.

For `running`, wait and re-read; a game animation or an opponent turn is not a player decision. For `choice`, act only on returned candidates. For `over`, read `outcome.win`, stop gameplay, and report the result. If a choice cannot be expressed, preserve the observation and report the gap instead of silently delegating to the built-in AI.

The completed smoke game covers two-player standard identity mode, including character selection, normal/equipment/trick cards, duel responses, Jianxiong and Zhangba conversion. LAN multiplayer and other modes remain unverified. Keep that boundary explicit in reports.
