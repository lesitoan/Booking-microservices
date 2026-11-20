import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const root = fileURLToPath(new URL("../../", import.meta.url));
const args = process.argv.slice(2);
const urlValue = args.find((arg) => arg.startsWith("https://"));
const callback = new URL(urlValue || "https://invalid.example");
if (
  callback.protocol !== "https:" ||
  !callback.hostname.endsWith(".trycloudflare.com") ||
  callback.pathname !== "/webhooks/sepay" ||
  callback.search ||
  callback.username ||
  callback.password
)
  throw Error(
    "Expected a temporary HTTPS tunnel URL ending in /webhooks/sepay.",
  );
if (
  process.env.PAYMENT_ADAPTER !== "sandbox" ||
  !process.env.SEPAY_WEBHOOK_KEY ||
  !process.env.SEPAY_BANK_ACCOUNT_ID
)
  throw Error(
    "Load Payment dev sandbox configuration; webhook key/account are required.",
  );
const local = resolve(
  root,
  "tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js",
);
const command = existsSync(local) ? process.execPath : process.env.SEPAY_CLI;
const prefix = existsSync(local) ? [local] : [];
if (!command) throw Error("SePay CLI not found.");
function cli(parameters, input) {
  return spawnSync(
    command,
    [...prefix, ...parameters, "--env", "sandbox", "--json", "--no-input"],
    {
      cwd: root,
      input,
      encoding: "utf8",
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
}
function read(parameters) {
  const result = cli(parameters);
  if (result.status !== 0)
    throw Error("Could not read SePay sandbox configuration; check CLI login.");
  return JSON.parse(result.stdout);
}
try {
  const hooks = read(["webhook", "list", "--active", "1"]);
  const candidates = hooks.filter(
    (hook) =>
      hook.bank_account_xid === process.env.SEPAY_BANK_ACCOUNT_ID &&
      hook.authen_type === "Api_Key" &&
      hook.is_verify_payment,
  );
  if (candidates.length !== 1)
    throw Error(
      "Expected one payment-verifying API Key webhook for the configured sandbox account.",
    );
  const hook = candidates[0];
  const flags = [
    "webhook",
    "update",
    hook.id,
    "--url",
    callback.href,
    "--auth-type",
    "apikey",
    "--secret",
    "-",
    "--verify-payment",
  ];
  if (args.includes("--dry-run")) flags.push("--dry-run");
  if (args.includes("--confirm")) flags.push("--yes");
  // Credential goes through stdin only. CLI output is never forwarded: it can contain secrets.
  const result = cli(flags, process.env.SEPAY_WEBHOOK_KEY);
  if (result.status !== 0) {
    console.log(
      JSON.stringify({
        updated: false,
        exitCode: result.status,
        confirmationRequired: /confirm|--yes/i.test(result.stderr || ""),
      }),
    );
    process.exitCode = result.status || 1;
  } else if (args.includes("--dry-run"))
    console.log(
      JSON.stringify({
        dryRun: true,
        sandbox: true,
        name: hook.name,
        callback: callback.href,
        auth: "API Key",
        verifyPayment: true,
      }),
    );
  else {
    const after = read(["webhook", "get", hook.id]);
    const value = after.data || after;
    const verified =
      value.webhook_url === callback.href &&
      value.authen_type === "Api_Key" &&
      value.is_verify_payment;
    console.log(
      JSON.stringify({
        updated: verified,
        sandbox: true,
        name: value.name,
        callback: callback.href,
        auth: "API Key",
        verifyPayment: value.is_verify_payment,
      }),
    );
    if (!verified) process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
