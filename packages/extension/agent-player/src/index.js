import { game, lib, ui, get, _status } from "noname";

/** 将玩家可见的选择转成数据，通过原有交互处理器提交操作。不会启用托管。 */
export function connect({ url, token }) {
	if (globalThis.nonameAgentPlayer) throw new Error("玩家接口已经连接");
	let revision = 0;
	const session = crypto.randomUUID();
	let fingerprint = "";
	let receipt = null;
	let stopped = false;
	let outcome = null;
	let lastCommand = 0;
	let actions = new Map();
	const ids = new WeakMap();
	let nextId = 0;
	const id = object => {
		if (!ids.has(object)) ids.set(object, `n${++nextId}`);
		return ids.get(object);
	};
	const text = value => (typeof value === "string" ? value.replace(/<[^>]*>/g, "") : "");
	const playerLabel = player => (player.name ? get.translation(player) : "未选将");
	const card = c => ({ id: id(c), name: c.name, label: get.translation(c), suit: c.suit, number: c.number, nature: c.nature, description: text(lib.translate[c.name + "_info"]) });
	const finished = result => {
		outcome = { win: result ?? null };
	};
	lib.onover.push(finished);
	function observe() {
		actions = new Map();
		const event = _status.event;
		const me = game.me;
		const waiting = !!(_status.paused && event?.isMine?.() && !outcome && !_status.over);
		const add = (kind, node, detail = {}) => {
			const key = `${kind}:${id(node)}`;
			actions.set(key, { kind, node });
			return { action: key, ...detail };
		};
		const selected = node => node.classList.contains("selected");
		const selectable = node => node.classList.contains("selectable") || selected(node);
		const visible = node => node?.isConnected && !node.classList.contains("hidden") && !node.classList.contains("removing") && !node.classList.contains("disabled");
		const cards =
			waiting && me
				? me
						.getCards("hejs")
						.filter(selectable)
						.map(c => add("card", c, { ...card(c), selected: selected(c) }))
				: [];
		const targets = waiting ? [...game.players, ...game.dead].filter(selectable).map(p => add("target", p, { player: id(p), label: playerLabel(p), selected: selected(p) })) : [];
		// 背面牌的 link 仍可能指向真实卡牌，标签只采用玩家界面已显示的文字。
		const buttons = waiting ? (event.dialog?.buttons || []).filter(selectable).map(b => add("button", b, { label: b.innerText || "背面牌", selected: selected(b) })) : [];
		const controls = [];
		if (waiting) {
			for (const group of [ui.confirm, ui.skills, ui.skills2, ui.skills3, ...(ui.controls || [])]) {
				if (!visible(group)) continue;
				for (const node of group.children) {
					if (!visible(node) || controls.some(c => c.action.endsWith(`:${id(node)}`))) continue;
					if (node.link !== undefined) controls.push(add("control", node, { label: node.innerText, value: node.link }));
				}
			}
		}
		const state = {
			status: outcome || _status.over ? "over" : waiting ? "choice" : "running",
			outcome,
			auto: !!_status.auto,
			phase: _status.currentPhase ? id(_status.currentPhase) : null,
			round: game.roundNumber,
			me: me ? id(me) : null,
			players: [...game.players, ...game.dead].map(p => ({
				id: id(p),
				name: p.name,
				label: playerLabel(p),
				hp: p.hp,
				maxHp: p.maxHp,
				handCount: p.countCards("h"),
				dead: p.isDead(),
				identity: p === me || p.identityShown || p === game.zhu ? p.identity : "unknown",
				equipment: p.getCards("e").map(card),
				judges: p.getCards("j").map(card),
				skills: p
					.getSkills()
					.filter(s => !lib.skill[s]?.charlotte)
					.map(s => ({ name: s, label: get.translation(s), description: text(lib.translate[s + "_info"]) })),
			})),
			hand: me ? me.getCards("h").map(card) : [],
			choice: waiting ? { event: event.name, type: event.type, skill: event.skill, prompt: event.skillDialog?.innerText || (typeof event.dialog === "string" ? text(event.dialog) : event.dialog?.innerText || text(event.prompt)), cards, targets, buttons, controls } : null,
			log: ui.arenalog
				? Array.from(ui.arenalog.children)
						.slice(0, 15)
						.map(n => n.innerText)
				: [],
		};
		if (state.choice) state.choice.id = id(event);
		if (state.choice && ![...cards, ...targets, ...buttons, ...controls].length) {
			state.choice = null;
			state.status = "running";
		}
		const serialized = JSON.stringify(state);
		if (serialized !== fingerprint) {
			fingerprint = serialized;
			revision++;
		}
		return { revision: `${session}:${revision}`, ...state };
	}
	function act(command) {
		const state = observe();
		if (command.revision !== state.revision) throw new Error("选择已变化，请重新读取");
		if (state.status !== "choice" || state.auto) throw new Error("当前不是玩家选择状态");
		const entry = actions.get(command.action);
		if (!entry) throw new Error("操作不在当前候选列表中");
		// 使用真实交互处理器，保留技能自定义交互和引擎校验。
		_status.clicked = false;
		ui.click[entry.kind].call(entry.node);
		_status.clicked = false;
	}
	async function tick() {
		if (stopped) return;
		try {
			const response = await fetch(`${url}/exchange`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ state: observe(), receipt }) });
			if (!response.ok) throw new Error(`接口返回 ${response.status}`);
			receipt = null;
			const { command } = await response.json();
			if (command && command.id > lastCommand) {
				lastCommand = command.id;
				try {
					act(command);
					receipt = { id: command.id, ok: true };
				} catch (error) {
					receipt = { id: command.id, ok: false, error: error.message };
				}
			}
		} catch (error) {
			console.warn("玩家接口通信失败", error.message);
		}
		setTimeout(tick, 200);
	}
	globalThis.nonameAgentPlayer = {
		observe,
		disconnect() {
			stopped = true;
			lib.onover.remove(finished);
			delete globalThis.nonameAgentPlayer;
		},
	};
	void tick();
	return "玩家数据接口已连接";
}
