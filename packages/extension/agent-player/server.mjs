/* global process, console */
import http from "node:http";
import { randomBytes } from "node:crypto";
import { mkdirSync, appendFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const port = Number(process.env.AGENT_PORT || 8091);
const origin = process.env.GAME_ORIGIN || "http://127.0.0.1:8081";
const token = randomBytes(24).toString("hex");
const directory = resolve("output/agent-player", new Date().toISOString().replaceAll(/[:.]/g, "-"));
mkdirSync(directory, { recursive: true });
let state = null;
let lastSeen = 0;
let sequence = 0;
let pending = null;
const receipts = new Map();
function record(type, data) {
	appendFileSync(resolve(directory, "events.jsonl"), JSON.stringify({ time: new Date().toISOString(), type, data }) + "\n");
}
http.createServer(async (req, res) => {
	res.setHeader("Content-Type", "application/json; charset=utf-8");
	res.setHeader("Cache-Control", "no-store");
	if (req.headers.origin && req.headers.origin !== origin) {
		res.writeHead(403).end(JSON.stringify({ error: "不允许的来源" }));
		return;
	}
	res.setHeader("Access-Control-Allow-Origin", origin);
	res.setHeader("Access-Control-Allow-Headers", "authorization,content-type");
	res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
	if (req.method === "OPTIONS") return res.writeHead(204).end();
	if (req.headers.authorization !== `Bearer ${token}`) return res.writeHead(401).end(JSON.stringify({ error: "需要连接令牌" }));
	try {
		let body = "";
		for await (const chunk of req) {
			body += chunk;
			if (body.length > 2_000_000) throw new Error("请求过大");
		}
		const data = body ? JSON.parse(body) : {};
		let result;
		if (req.method === "POST" && req.url === "/exchange") {
			lastSeen = Date.now();
			if (JSON.stringify(state) !== JSON.stringify(data.state)) {
				state = data.state;
				record("state", state);
			}
			if (data.receipt) {
				receipts.set(data.receipt.id, data.receipt);
				record("receipt", data.receipt);
				if (pending?.id === data.receipt.id) pending = null;
			}
			result = { command: pending };
		} else if (req.method === "GET" && req.url === "/state") {
			result = { connected: Date.now() - lastSeen < 3000, state };
		} else if (req.method === "POST" && req.url === "/act") {
			if (Date.now() - lastSeen > 3000) throw new Error("游戏客户端未连接");
			if (pending) throw new Error("上一条操作尚未返回，请查询回执");
			if (data.revision !== state?.revision) throw new Error("局面已更新，请重新读取");
			pending = { ...data, id: ++sequence };
			record("command", pending);
			result = { id: sequence };
		} else if (req.method === "GET" && req.url?.startsWith("/receipt/")) {
			result = receipts.get(Number(req.url.split("/").pop())) || { pending: true };
		} else return res.writeHead(404).end(JSON.stringify({ error: "接口不存在" }));
		res.end(JSON.stringify(result));
	} catch (error) {
		res.writeHead(400).end(JSON.stringify({ error: error.message }));
	}
}).listen(port, "127.0.0.1", () => {
	writeFileSync(resolve("output/agent-player/connection.json"), JSON.stringify({ url: `http://127.0.0.1:${port}`, token, directory }));
	console.log(`玩家接口已启动：127.0.0.1:${port}；连接配置：output/agent-player/connection.json`);
});
