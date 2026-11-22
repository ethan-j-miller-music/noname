#!/usr/bin/env node

import { createServer } from "./server/createServer";

function readPort(): number {
	const portArgIndex = process.argv.findIndex(arg => arg === "--port" || arg === "-p");
	const rawPort = portArgIndex === -1 ? process.env.PORT : process.argv[portArgIndex + 1];
	const port = Number(rawPort ?? 8082);

	if (!Number.isInteger(port) || port < 0 || port > 65535) {
		throw new Error(`Invalid port: ${rawPort}`);
	}

	return port;
}

const port = readPort();
const hostArgIndex = process.argv.indexOf("--host");
const host = hostArgIndex === -1 ? undefined : process.argv[hostArgIndex + 1];
if (hostArgIndex !== -1 && (!host || host.startsWith("-"))) {
	throw new Error("--host 需要指定监听地址");
}
const server = createServer({ port, host });

const stop = async () => {
	await server.stop();
	process.exit(0);
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

async function main() {
	await server.start();
	console.log(host ? `联机大厅已启动：ws://${host.includes(":") ? `[${host}]` : host}:${port}` : `Server listening on port ${port}`);
}

main().catch(error => {
	console.error(error);
	process.exit(1);
});
