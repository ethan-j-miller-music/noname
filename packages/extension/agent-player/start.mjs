/* global process, console */
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const children = [];
function launch(args, cwd = root) {
	const child = spawn(process.execPath, args, { cwd, stdio: "inherit", windowsHide: true });
	children.push(child);
	child.on("error", error => {
		console.error(error);
		stop(1);
	});
	child.on("exit", code => {
		if (code) stop(code);
	});
}
function stop(code = 0) {
	for (const child of children) child.kill();
	process.exit(code);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
launch(["--import", pathToFileURL(resolve(root, "node_modules/tsx/dist/loader.mjs")).href, "packages/fs/src/entry.ts", "--debug", "--dirname=./apps/core"]);
launch(["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--strictPort"], resolve(root, "apps/core"));
launch(["packages/extension/agent-player/server.mjs"]);
