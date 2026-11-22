/* global process, console */
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const children = [];
const loader = ["--import", pathToFileURL(resolve(root, "node_modules/tsx/dist/loader.mjs")).href];
let stopping = false;
function launch(args, cwd = root) {
	const child = spawn(process.execPath, args, { cwd, stdio: "inherit", windowsHide: true });
	children.push(child);
	child.on("error", error => {
		console.error(error);
		stop(1);
	});
	child.on("exit", (code, signal) => {
		if (stopping) return;
		console.error(`服务意外退出：${args.join(" ")}（${signal ?? code}）`);
		stop(code || 1);
	});
}
function stop(code = 0) {
	stopping = true;
	for (const child of children) child.kill();
	process.exit(code);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
launch([...loader, "packages/fs/src/entry.ts", "--debug", "--dirname=./apps/core"]);
launch(["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--strictPort"], resolve(root, "apps/core"));
launch(["packages/extension/agent-player/server.mjs"]);
if (!process.argv.includes("--no-lobby")) {
	launch([...loader, "packages/server/src/cli.ts", "--host", "127.0.0.1"]);
}
