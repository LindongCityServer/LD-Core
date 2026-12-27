const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const code = fs.readFileSync("dist/mods/LDPassBridge/index.js", "utf8");
assert.equal(
  code,
  fs.readFileSync("src/ldpass.js", "utf8").replace(/\r\n/g, "\n"),
);
const hooks = {};
let callback;
const cmd = {
  optional() {},
  overload() {},
  setCallback(cb) {
    callback = cb;
  },
  setup() {},
};
const mc = {
  listen: (name, fn) => (hooks[name] = fn),
  newCommand(name) {
    assert.equal(name, "ldpass");
    return cmd;
  },
};
const mod = { exports: {} };
vm.runInNewContext(code, {
  mc,
  module: mod,
  require: (name) =>
    name === "fs"
      ? {
          readFileSync() {
            throw Error("disabled");
          },
        }
      : require(name),
  PermType: { Any: 0 },
  ParamType: { String: 1 },
});
hooks.onServerStarted();
const out = {
  error: (t) => t,
  success() {
    throw Error();
  },
};
assert.match(callback(null, {}, out, {}), /仅限玩家/);
assert.match(
  callback(null, { player: {} }, out, { action: "wallet" }),
  /未启用/,
);
assert.match(
  callback(null, { player: {} }, out, { action: "1234" }),
  /仅限玩家/,
);
const { bridge } = mod.exports;
async function run() {
  const xuid = "9007199254740993";
  let form,
    starts = 0,
    bound = false,
    claims = 0;
  const privateMessages = [];
  const p = { xuid, tell: (t) => privateMessages.push(t) };
  const ui = bridge(
    {
      offer: { templateId: "11111111-1111-4111-8111-111111111111" },
      async wallet(x, binding) {
        assert.equal(x, xuid);
        if (!bound) throw Error("NOT_BOUND");
        assert.equal(binding, "bound");
        return { bindingId: "bound", claimable: true, passes: [] };
      },
      async start(x) {
        assert.equal(x, xuid);
        starts++;
        return {
          challengeId: "a",
          confirmUrl: "https://example.invalid/game-link#secret",
        };
      },
      async read(x, id) {
        assert.equal(x, xuid);
        assert.equal(id, "a");
        bound = true;
        return { status: "BOUND", bindingId: "bound" };
      },
      async create(body) {
        assert.equal(body.bindingId, "bound");
        assert(!body.externalOrderId);
        claims++;
        return { claimUrl: "https://example.invalid/game-operation#secret" };
      },
    },
    null,
    (_, v) => {
      form = v;
      assert(!JSON.stringify(v).includes("secret"));
    },
  );
  await ui.open(p);
  assert(form.unbound);
  const bind = "bind_" + form.token;
  await Promise.all([ui.open(p, bind), ui.open(p, bind)]);
  assert.equal(starts, 1);
  assert(form.check);
  await ui.open(p, "check_" + form.token);
  assert(form.claim);
  assert.equal(form.cards.length, 0);
  const action = "claim_" + form.token;
  await ui.open({ xuid: "12345" }, action);
  assert.equal(claims, 0);
  await Promise.all([ui.open(p, action), ui.open(p, action)]);
  assert.equal(claims, 1);
  assert.equal(privateMessages.length, 2);
  assert.match(privateMessages[0], /game-link/);
  assert.match(privateMessages[1], /game-operation/);
  console.log(
    "PASS default-off, private links, binding, claim replay and identity isolation",
  );

  let pending = { body: { xuid, bindingId: "bound" } };
  const receipts = [];
  const recovery = bridge(
    {
      async wallet() {
        return { bindingId: "bound", passes: [] };
      },
      async lookup(intent) {
        assert.equal(intent, pending);
        return { revision: 2, status: "SUCCEEDED" };
      },
    },
    {
      get: (x) => x === xuid && pending,
      save: (_, entry) => (pending = entry),
      close(x, receipt) {
        assert.equal(x, xuid);
        receipts.push(receipt);
        pending = null;
      },
    },
    (_, v) => (form = v),
  );
  await recovery.open(p);
  assert.match(form.message, /待履约/);
  await recovery.open(p);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].delivery, "AWAITING_FULFILLMENT");
  console.log("PASS existing order recovery and repeated wallet opens");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
