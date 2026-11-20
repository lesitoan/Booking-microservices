import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const root = fileURLToPath(new URL("../../", import.meta.url));
const gatewayPort = Number(process.env.GATEWAY_PORT || 18080);
const proxyPort = Number(process.env.SANDBOX_PROXY_PORT || 3334);
for (const port of [gatewayPort, proxyPort])
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error("Invalid port");
const windowsPath = "C:/Program Files (x86)/cloudflared/cloudflared.exe";
const cloudflared =
  process.env.CLOUDFLARED ||
  (process.platform === "win32" && existsSync(windowsPath)
    ? windowsPath
    : "cloudflared");
const systemKeys = [
  "PATH",
  "PATHEXT",
  "SYSTEMROOT",
  "WINDIR",
  "TEMP",
  "TMP",
  "TMPDIR",
  "HOME",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "LANG",
  "LC_ALL",
  "TZ",
];
const tunnelEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) =>
    systemKeys.includes(key.toUpperCase()),
  ),
);
let tunnel;
const proxy = http.createServer((request, response) => {
  if (request.method !== "POST" || request.url !== "/webhooks/sepay") {
    response
      .writeHead(404, { "Content-Type": "application/json" })
      .end('{"error":"Not found"}');
    return;
  }
  const upstream = http.request(
    {
      hostname: "127.0.0.1",
      port: gatewayPort,
      path: "/webhooks/sepay",
      method: "POST",
      headers: { ...request.headers, host: "127.0.0.1:" + gatewayPort },
      timeout: 10000,
    },
    (received) => {
      console.log("Sandbox webhook HTTP " + received.statusCode);
      response.writeHead(received.statusCode, received.headers);
      received.pipe(response);
    },
  );
  upstream.on("timeout", () => upstream.destroy());
  upstream.on("error", () => {
    if (!response.headersSent)
      response.writeHead(503, { "Content-Type": "application/json" });
    response.end('{"success":false}');
  });
  request.on("aborted", () => upstream.destroy());
  request.pipe(upstream);
});
function close() {
  tunnel?.kill();
  proxy.close();
}
process.on("SIGINT", () => {
  close();
  process.exit(0);
});
process.on("SIGTERM", () => {
  close();
  process.exit(0);
});
try {
  await new Promise((accept, reject) => {
    proxy.once("error", reject);
    proxy.listen(proxyPort, "127.0.0.1", accept);
  });
  tunnel = spawn(
    cloudflared,
    ["tunnel", "--url", "http://127.0.0.1:" + proxyPort, "--no-autoupdate"],
    {
      cwd: root,
      env: tunnelEnv,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const publicUrl = await new Promise((accept, reject) => {
    let buffer = "";
    const timeout = setTimeout(
      () => reject(Error("HTTPS tunnel was not ready within 45 seconds.")),
      45000,
    );
    function inspect(chunk) {
      buffer = (buffer + chunk.toString()).slice(-8000);
      const match = buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (match) {
        clearTimeout(timeout);
        accept(match[0]);
      }
    }
    tunnel.stdout.on("data", inspect);
    tunnel.stderr.on("data", inspect);
    tunnel.once("error", () => {
      clearTimeout(timeout);
      reject(Error("cloudflared is not installed or cannot start."));
    });
    tunnel.once("exit", (code) => {
      clearTimeout(timeout);
      reject(Error("HTTPS tunnel stopped with code " + code));
    });
  });
  const callback = publicUrl + "/webhooks/sepay";
  const configure = spawnSync(
    process.execPath,
    [
      "--env-file=apps/payment/.env.dev",
      resolve(root, "infra/docker/sandbox-webhook.mjs"),
      callback,
    ],
    {
      cwd: root,
      env: process.env,
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  if (configure.status !== 0)
    throw Error(
      "Could not configure sandbox webhook. " +
        (configure.stdout || configure.stderr).trim(),
    );
  const result = JSON.parse(configure.stdout.trim());
  if (!result.updated) throw Error("Sandbox webhook readback did not match.");
  console.log("Sandbox webhook HTTPS ready: " + callback);
  console.log(
    "Only POST /webhooks/sepay is exposed; API Key authentication stays enabled. Keep this terminal open.",
  );
  tunnel.once("exit", () => {
    proxy.close();
    process.exitCode = 1;
  });
} catch (error) {
  console.error(error.message);
  close();
  process.exitCode = 1;
}
