const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  providerSetup,
} = require("../dist/modules/providers/sepay-provider.js");
const names = [
  "APP_PROFILE",
  "PAYMENT_ADAPTER",
  "SEPAY_BANK_CODE",
  "SEPAY_BANK_NAME",
  "SEPAY_ACCOUNT_NUMBER",
  "SEPAY_WEBHOOK_KEY",
  "TEST_WEBHOOK_KEY",
];
const original = Object.fromEntries(
  names.map((name) => [name, process.env[name]]),
);
afterEach(() => {
  for (const name of names) {
    if (original[name] === undefined) delete process.env[name];
    else process.env[name] = original[name];
  }
});
function configure(mode) {
  Object.assign(process.env, {
    APP_PROFILE: "test",
    PAYMENT_ADAPTER: mode,
    SEPAY_BANK_CODE: "ICB",
    SEPAY_BANK_NAME: "VietinBank",
    SEPAY_ACCOUNT_NUMBER: "0000000003",
    SEPAY_WEBHOOK_KEY: "unit-only-webhook-key",
    TEST_WEBHOOK_KEY: "unit-only-test-key",
  });
}
test("sandbox QR binds exact account, integer amount and payment code; wrong auth fails closed", () => {
  configure("sandbox");
  const provider = providerSetup();
  const deadline = new Date("2026-12-20T10:00:00Z");
  const instruction = provider.instruction("500000", "BK00001234", deadline);
  const url = new URL(instruction.qrUrl);
  assert.equal(provider.mode, "sandbox");
  assert.equal(url.origin, "https://vietqr.app");
  assert.equal(url.searchParams.get("acc"), "0000000003");
  assert.equal(url.searchParams.get("bank"), "ICB");
  assert.equal(url.searchParams.get("amount"), "500000");
  assert.equal(url.searchParams.get("des"), "BK00001234");
  assert.equal(instruction.deadline, deadline.toISOString());
  assert.equal(provider.authenticates(undefined), false);
  assert.equal(provider.authenticates("Apikey wrong-key"), false);
  assert.equal(provider.authenticates("Apikey unit-only-webhook-key"), true);
});
test("internal test mode keeps QR null and cannot run outside test profile", () => {
  configure("test");
  assert.equal(
    providerSetup().instruction("500000", "BK00001234", new Date()).qrUrl,
    null,
  );
  process.env.APP_PROFILE = "dev";
  assert.throws(() => providerSetup(), /PAYMENT_ADAPTER/);
});
test("sandbox requires webhook credentials rather than accepting empty configuration", () => {
  configure("sandbox");
  delete process.env.SEPAY_WEBHOOK_KEY;
  assert.throws(() => providerSetup(), /SEPAY_WEBHOOK_KEY/);
});

test("an existing payable attempt preserves the instruction shape when the provider is disabled", () => {
  configure("disabled");
  const provider = providerSetup();
  const deadline = new Date("2026-12-20T10:00:00Z");
  assert.equal(provider.authenticates("Apikey unit-only-test-key"), false);
  assert.deepEqual(provider.instruction("500000", "BK00001234", deadline), {
    bankName: "", accountNumber: "", amount: "500000", currency: "VND",
    paymentCode: "BK00001234", deadline: deadline.toISOString(),
    qrUrl: "https://vietqr.app/img?acc=&bank=&amount=500000&des=BK00001234",
  });
});
