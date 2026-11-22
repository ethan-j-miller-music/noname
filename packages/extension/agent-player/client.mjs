/* global process, console, fetch, setTimeout */
import { readFileSync } from "node:fs";
const connection = JSON.parse(readFileSync("output/agent-player/connection.json", "utf8"));
const headers = { Authorization: `Bearer ${connection.token}`, "Content-Type": "application/json" };
const [command = "state", revision, action] = process.argv.slice(2);
async function request(path, data) {
	const response = await fetch(connection.url + path, { method: data ? "POST" : "GET", headers, ...(data ? { body: JSON.stringify(data) } : {}) });
	const result = await response.json();
	if (!response.ok) throw new Error(result.error);
	return result;
}
async function submit(state, selectedAction) {
	const { id } = await request("/act", { revision: state.revision, action: selectedAction });
	for (let i = 0; i < 100; i++) {
		await new Promise(resolve => setTimeout(resolve, 100));
		const receipt = await request(`/receipt/${id}`);
		if (receipt.pending) continue;
		if (!receipt.ok) throw new Error(receipt.error);
		return receipt;
	}
	throw new Error("回执超时；请先查询回执，勿重发");
}
async function settled() {
	let state;
	for (let i = 0; i < 150; i++) {
		await new Promise(resolve => setTimeout(resolve, 100));
		state = (await request("/state")).state;
		if (state.status === "over" || (state.choice && [...state.choice.cards, ...state.choice.buttons, ...state.choice.targets, ...state.choice.controls].length)) break;
	}
	return state;
}
const compact = (key, value) => (["description", "log"].includes(key) ? undefined : value);
if (command === "control" || command === "select") {
	const { state } = await request("/state");
	const candidate = command === "control" ? state.choice?.controls.find(c => c.value === revision) : [...state.choice.cards, ...state.choice.targets, ...state.choice.buttons].find(c => c.action === revision);
	if (!candidate) throw new Error("指定操作当前不可用");
	await submit(state, candidate.action);
	console.log(JSON.stringify(await settled(), compact));
	process.exit(0);
}
async function play(state, cardId, targetId) {
	const candidate = state?.choice?.cards.find(c => c.id === cardId && !c.selected);
	if (!candidate) throw new Error("此牌不可选");
	const choiceId = state.choice.id;
	const receipts = [await submit(state, candidate.action)];
	state = (await request("/state")).state;
	if (state.choice?.id === choiceId && !state.choice.cards.some(card => card.id === cardId && card.selected)) {
		return { status: "needs_choice", reason: "card_not_selected", receipts, state };
	}
	if (state.choice?.id === choiceId && targetId) {
		const target = state.choice.targets.find(t => t.player === targetId);
		if (!target) return { status: "needs_choice", reason: "target_unavailable", receipts, state };
		if (!target.selected) receipts.push(await submit(state, target.action));
		state = (await request("/state")).state;
	}
	// 自动确认可能已经推进到另一项选择，不能代替调用方确认新事件。
	if (state.choice?.id !== choiceId) return { status: "submitted", receipts, state: await settled() };
	const confirm = state.choice?.controls.find(c => c.value === "ok");
	if (!confirm) return { status: "needs_choice", reason: "confirmation_unavailable", receipts, state };
	receipts.push(await submit(state, confirm.action));
	return { status: "submitted", receipts, state: await settled() };
}
if (command === "play" || command === "recast") {
	let { state } = await request("/state");
	const receipts = [];
	if (command === "recast" && state?.choice?.skill !== "_recasting") {
		const control = state?.choice?.controls.find(c => c.value === "_recasting");
		if (!control) throw new Error("当前不能进入重铸选择；如已选中牌，请先取消选牌");
		receipts.push(await submit(state, control.action));
		state = (await request("/state")).state;
		if (state?.choice?.skill !== "_recasting" || !state.choice.cards.some(card => card.id === revision && !card.selected)) {
			console.log(JSON.stringify({ status: "needs_choice", reason: "recast_card_unavailable", receipts, state }, compact));
			process.exit(0);
		}
	}
	const result = await play(state, revision, command === "play" ? action : undefined);
	result.receipts.unshift(...receipts);
	console.log(JSON.stringify(result, compact));
	process.exit(0);
}
const path = command === "act" ? "/act" : command === "receipt" ? `/receipt/${revision}` : "/state";
const response = await fetch(connection.url + path, { method: command === "act" ? "POST" : "GET", headers, ...(command === "act" ? { body: JSON.stringify({ revision, action }) } : {}) });
const data = await response.json();
console.log(JSON.stringify(data, command === "brief" ? (key, value) => (["description", "log"].includes(key) ? undefined : value) : null, command === "brief" ? undefined : 2));
if (!response.ok) process.exitCode = 1;
