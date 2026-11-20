import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { spawnSync, spawn } from "node:child_process";

const root = fileURLToPath(new URL("../../", import.meta.url));
const port = Number(process.env.GATEWAY_PORT || 18080);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error("Invalid GATEWAY_PORT");
const environment = { ...process.env, GATEWAY_PORT: String(port) };
const compose = ["compose", "--env-file", "config/dev/.env"];
const backendOnly = process.argv.includes("--backend-only");
const checkOnly = process.argv.includes("--check");
const https = process.argv.includes("--https");
if (
  process.argv
    .slice(2)
    .some((arg) => !["--backend-only", "--check", "--https"].includes(arg))
)
  throw Error(
    "Usage: node infra/docker/start-sandbox.mjs [--backend-only|--check] [--https]",
  );
function run(command, args, { capture = false, env = environment } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    encoding: "utf8",
    windowsHide: true,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  if (result.error || result.status !== 0)
    throw Error(
      "Command failed: " +
        command +
        " " +
        args.slice(0, 3).join(" ") +
        ". Check service configuration and SePay login.",
    );
  return capture ? result.stdout : "";
}
function readJson(command, args) {
  return JSON.parse(run(command, args, { capture: true }));
}
const cliScript = resolve(
  root,
  "tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js",
);
const cli = existsSync(cliScript)
  ? { command: process.execPath, prefix: [cliScript] }
  : process.env.SEPAY_CLI
    ? { command: process.env.SEPAY_CLI, prefix: [] }
    : null;

try {
  // Docker consumes the existing service env. Only flags and required-field presence leave the container.
  const inspect =
    "const required=['SEPAY_BANK_CODE','SEPAY_BANK_NAME','SEPAY_ACCOUNT_NUMBER','SEPAY_WEBHOOK_KEY','SEPAY_SANDBOX_API_TOKEN'];console.log(JSON.stringify({mode:process.env.PAYMENT_ADAPTER,accountId:process.env.SEPAY_BANK_ACCOUNT_ID||null,missing:required.filter(k=>!process.env[k])}))";
  const config = readJson("docker", [
    ...compose,
    "run",
    "--rm",
    "--no-deps",
    "-T",
    "payment",
    "node",
    "-e",
    inspect,
  ]);
  if (config.mode !== "sandbox" || config.missing.length)
    throw Error(
      "Payment dev must use PAYMENT_ADAPTER=sandbox and supply " +
        config.missing.join(", ") +
        ". No configuration was changed.",
    );
  let webhook;
  if (!backendOnly) {
    if (!cli)
      throw Error(
        "SePay CLI not found. Use an installed CLI via SEPAY_CLI, or --backend-only and run sepay webhook listen yourself.",
      );
    if (!config.accountId)
      throw Error(
        "Set SEPAY_BANK_ACCOUNT_ID to the sandbox account UUID before starting the listener.",
      );
    const accounts = readJson(cli.command, [
      ...cli.prefix,
      "bank-account",
      "list",
      "--env",
      "sandbox",
      "--json",
    ]);
    const account = accounts.find(
      (item) => item.id === config.accountId && item.active,
    );
    if (!account)
      throw Error(
        "Configured account was not found in the active SePay sandbox account list.",
      );
    const hooks = readJson(cli.command, [
      ...cli.prefix,
      "webhook",
      "list",
      "--active",
      "1",
      "--env",
      "sandbox",
      "--json",
    ]);
    const matches = hooks.filter(
      (item) =>
        item.bank_account_xid === account.id &&
        (https || item.delivery_mode === "listen") &&
        item.authen_type === "Api_Key" &&
        item.is_verify_payment &&
        item.bank_config?.[account.id]?.receive_primary,
    );
    if (matches.length !== 1)
      throw Error(
        "Expected one active API Key, payment-verifying webhook for this account. Use --https for an HTTPS callback, or review SePay configuration.",
      );
    webhook = matches[0];
  }
  if (checkOnly) {
    console.log(
      "Sandbox configuration is ready" +
        (webhook ? " and the account/webhook match." : "."),
    );
    process.exit(0);
  }
  // Stop the old fake adapter stack, preserving every database/broker volume.
  run("docker", ["compose", "--env-file", "config/test/.env", "stop"]);
  run("docker", [...compose, "up", "-d", "--wait"]);
  console.log(
    "SePay sandbox backend: http://localhost:" +
      port +
      "; test data/volumes preserved.",
  );
  if (backendOnly) process.exit(0);
  if (https) {
    const child = spawn(
      process.execPath,
      [resolve(root, "infra/docker/start-https-webhook.mjs")],
      { cwd: root, env: environment, windowsHide: true, stdio: "inherit" },
    );
    process.on("SIGINT", () => child.kill("SIGINT"));
    process.on("SIGTERM", () => child.kill("SIGTERM"));
    const code = await new Promise((accept) => {
      child.on("error", () => accept(1));
      child.on("exit", accept);
    });
    process.exit(code || 0);
  }
  const listener = spawn(
    cli.command,
    [
      ...cli.prefix,
      "webhook",
      "listen",
      "--env",
      "sandbox",
      "--webhook",
      webhook.id,
      "--forward",
      "localhost:" + port + "/webhooks/sepay",
      "--reconnect-max",
      "2",
    ],
    { cwd: root, env: environment, windowsHide: true, stdio: "inherit" },
  );
  listener.on("error", () => {
    console.error("Could not start SePay listener. Backend stays running.");
    process.exitCode = 1;
  });
  listener.on("exit", (code) => {
    process.exitCode = code || 0;
  });
  process.on("SIGINT", () => listener.kill("SIGINT"));
  process.on("SIGTERM", () => listener.kill("SIGTERM"));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
