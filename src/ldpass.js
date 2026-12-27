"use strict";
const https = require("https");
const crypto = require("crypto");
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
function ensure(ok) {
  if (!ok) throw Error("INVALID_RESPONSE");
}
function identity(x) {
  ensure(
    typeof x === "string" &&
      /^[1-9][0-9]{0,19}$/.test(x) &&
      BigInt(x) <= 18446744073709551615n,
  );
  return x;
}
function fields(v, keys) {
  ensure(
    v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      Object.keys(v).sort().join(" ") === keys.split(" ").sort().join(" "),
  );
}
function origin(value) {
  const u = new URL(value);
  ensure(u.protocol === "https:" && u.origin === value);
  return value;
}
function request(host, path, options, raw) {
  return new Promise((resolve, reject) => {
    const r = https.request(
      host + path,
      { ...options, rejectUnauthorized: true },
      (res) => {
        const chunks = [];
        let length = 0;
        res.on("error", reject);
        res.on("data", (b) => {
          length += b.length;
          if (length > 524288) res.destroy(Error("SIZE"));
          else chunks.push(b);
        });
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode,
              body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
            });
          } catch {
            reject(Error("INVALID_RESPONSE"));
          }
        });
      },
    );
    const timer = setTimeout(() => r.destroy(Error("TIMEOUT")), 5000);
    r.on("close", () => clearTimeout(timer));
    r.on("error", reject);
    r.end(raw);
  });
}
function client(config, transport = request) {
  const host = origin(config.origin),
    secret = config.key;
  ensure(
    config.enabled === true &&
      typeof secret === "string" &&
      /^\S+$/.test(secret),
  );
  async function call(path, body, key) {
    const method = body ? "POST" : "GET",
      raw = body ? JSON.stringify(body) : "";
    const headers = { Authorization: "Bearer " + secret };
    for (let attempt = 0; ; attempt++) {
      if (body) {
        const ts = String(Math.floor(Date.now() / 1000));
        const hash = crypto.createHash("sha256").update(raw).digest("hex");
        const canonical = [
          "LDPass-OpenAPI-V1",
          method,
          path,
          ts,
          key,
          hash,
        ].join("\n");
        Object.assign(headers, {
          "Content-Type": "application/json",
          "X-LDPass-Timestamp": ts,
          "X-LDPass-Idempotency-Key": key,
          "X-LDPass-Signature":
            "v1=" +
            crypto
              .createHmac("sha256", secret)
              .update(canonical)
              .digest("base64url"),
        });
      }
      let res;
      try {
        res = await transport(
          host,
          path,
          { method, headers: { ...headers } },
          raw,
        );
      } catch {
        if (!attempt) continue;
        throw Error("OFFLINE");
      }
      if (res.status === 200) return res.body;
      if (!attempt && res.status >= 500) continue;
      if (
        !attempt &&
        method === "POST" &&
        res.status === 409 &&
        res.body?.code === "PASS_UNAVAILABLE"
      )
        throw Error("PASS_UNAVAILABLE");
      throw Error(
        res.status === 403 && res.body?.code === "NOT_BOUND"
          ? "NOT_BOUND"
          : "DENIED",
      );
    }
  }
  const base = "/api/internal/game/";
  return {
    async create(body, key) {
      identity(body.xuid);
      const use = !!body.externalOrderId;
      const r = await call(base + (use ? "orders" : "claim-links"), body, key);
      if (!use)
        ensure(
          uuid.test(r.tokenId) && Number.isFinite(Date.parse(r.expiresAt)),
        );
      const url = new URL(use ? r.confirmUrl : r.claimUrl);
      ensure(
        url.origin === host &&
          !url.username &&
          !url.password &&
          !url.search &&
          url.pathname === "/game-operation" &&
          url.hash.startsWith("#" + (use ? r.actionLinkId : r.tokenId) + "."),
      );
      if (use)
        ensure(
          Object.keys(body).every((k) => r[k] === body[k]) &&
            r.status === "PENDING" &&
            uuid.test(r.actionLinkId),
        );
      return r;
    },
    async lookup(intent) {
      const b = intent.body;
      ensure(uuid.test(b.externalOrderId));
      const r = await call(base + "orders/" + b.externalOrderId);
      ensure(
        Object.keys(b).every((k) => r[k] === b[k]) &&
          uuid.test(r.actionLinkId) &&
          uuid.test(r.instanceId) &&
          uuid.test(r.providerId) &&
          Number.isInteger(r.revision) &&
          r.revision >= 1,
      );
      if (intent.link)
        ensure(
          intent.link === r.actionLinkId &&
            intent.instanceId === r.instanceId &&
            intent.providerId === r.providerId,
        );
      if (r.status === "SUCCEEDED" || r.status === "REVERSED")
        ensure(uuid.test(r.redemptionRequestId));
      if (intent.revision)
        ensure(
          r.revision >= intent.revision &&
            (r.revision !== intent.revision || r.status === intent.status),
        );
      return r;
    },
    offer: config.offer,
    async start(x) {
      const v = await call(
        base + "link-challenges",
        { xuid: identity(x) },
        crypto.randomUUID(),
      );
      fields(v, "xuid challengeId confirmUrl expiresAt");
      ensure(
        v.xuid === x &&
          uuid.test(v.challengeId) &&
          Number.isFinite(Date.parse(v.expiresAt)),
      );
      const u = new URL(v.confirmUrl);
      ensure(
        u.origin === host &&
          ["/game-link", "/bind"].includes(u.pathname) &&
          !u.username &&
          !u.password &&
          !u.search &&
          /^#[A-Za-z0-9._-]{32,300}$/.test(u.hash),
      );
      return v;
    },
    async read(x, id) {
      identity(x);
      ensure(uuid.test(id));
      const v = await call(base + "link-challenges/" + id);
      fields(
        v,
        "xuid challengeId expiresAt status" +
          (v.status === "BOUND" ? " bindingId" : ""),
      );
      ensure(
        v.xuid === x &&
          v.challengeId === id &&
          ["PENDING", "BOUND", "REVOKED", "CANCELLED", "EXPIRED"].includes(
            v.status,
          ),
      );
      ensure(
        Number.isFinite(Date.parse(v.expiresAt)) &&
          (v.status !== "BOUND" || uuid.test(v.bindingId)),
      );
      return v;
    },
    async ledger(x, binding, id, page = 0) {
      ensure(
        uuid.test(binding) &&
          uuid.test(id) &&
          Number.isInteger(page) &&
          page >= 0 &&
          page <= 999999,
      );
      const v = await call(
        base +
          "players/" +
          identity(x) +
          "/ledger/" +
          binding +
          "/" +
          id +
          "/" +
          page,
      );
      fields(
        v,
        "xuid bindingId passId page more balanceValue frozenValue entries",
      );
      const decimal = (n) =>
        typeof n === "string" && /^-?\d{1,36}(?:\.\d{1,6})?$/.test(n);
      ensure(
        v.xuid === x &&
          v.bindingId === binding &&
          v.passId === id &&
          v.page === page &&
          typeof v.more === "boolean" &&
          decimal(v.balanceValue) &&
          decimal(v.frozenValue) &&
          Array.isArray(v.entries) &&
          v.entries.length <= 5,
      );
      for (const e of v.entries) {
        fields(e, "at reason change after");
        ensure(
          typeof e.at === "string" &&
            Number.isFinite(Date.parse(e.at)) &&
            [
              "issue",
              "grant",
              "use",
              "top_up",
              "adjustment",
              "refund",
              "sync",
            ].includes(e.reason) &&
            decimal(e.change) &&
            decimal(e.after),
        );
      }
      return v;
    },
    async wallet(x, binding) {
      const template = config.offer?.templateId;
      const path = base + "players/" + identity(x);
      let v;
      if (uuid.test(template)) {
        try {
          v = await call(path + "/offers/" + template);
        } catch (e) {
          if (e.message !== "DENIED") throw e;
        }
      }
      if (v === undefined) v = await call(path + "/passes");
      if (Object.hasOwn(v, "claimable")) {
        fields(v, "xuid bindingId passes claimable");
        ensure(typeof v.claimable === "boolean");
      } else fields(v, "xuid bindingId passes");
      ensure(
        v.xuid === x &&
          uuid.test(v.bindingId) &&
          (!binding || v.bindingId === binding) &&
          Array.isArray(v.passes),
      );
      for (const p of v.passes) {
        fields(
          p,
          "passId title status benefitType balanceValue frozenValue expiresAt",
        );
        ensure(
          uuid.test(p.passId) &&
            typeof p.title === "string" &&
            p.title.length &&
            Array.from(p.title).length <= 128,
        );
        ensure(
          ["amount", "times", "points"].includes(p.benefitType) &&
            [
              "Issued",
              "Added",
              "Active",
              "Frozen",
              "Expired",
              "UsedUp",
              "Archived",
            ].includes(p.status),
        );
        for (const n of [p.balanceValue, p.frozenValue])
          ensure(
            typeof n === "string" && /^-?(0|[1-9]\d*)(\.\d{1,6})?$/.test(n),
          );
        ensure(
          !p.frozenValue.startsWith("-") &&
            (p.expiresAt === null ||
              (typeof p.expiresAt === "string" &&
                Number.isFinite(Date.parse(p.expiresAt)))),
        );
      }
      return v;
    },
  };
}

// Only trusted integrations can create orders. Opening the wallet only reconciles existing ones.
async function recover(api, journal, x, binding) {
  const intent = journal?.get(x);
  if (!intent) return "";
  if (intent.body.bindingId !== binding)
    return "旧绑定有未结订单，请联系管理员。";
  const result = await api.lookup(intent);
  const entry = {
    ...intent,
    revision: result.revision,
    status: result.status,
    link: result.actionLinkId,
    instanceId: result.instanceId,
    providerId: result.providerId,
  };
  journal.save(x, entry);
  if (
    !["SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED", "REVERSED"].includes(
      result.status,
    )
  )
    return "有一笔订单待确认或复核。";
  const ok = result.status === "SUCCEEDED";
  journal.close(x, {
    ...entry,
    result,
    delivery: ok ? "AWAITING_FULFILLMENT" : "CLOSED",
  });
  return ok ? "核销成功，待履约。" : "订单已结束。";
}
function display(p, data) {
  const name = p.realName || p.name;
  ensure(typeof name === "string" && name.length);
  const raw = encodeURIComponent(
    JSON.stringify({ name, kind: "passHub", data }),
  );
  const id = crypto.randomBytes(10).toString("hex"),
    n = Math.ceil(raw.length / 1000);
  ensure(n <= 256);
  for (let i = 0; i < n; i++)
    ensure(
      mc.runcmdEx(
        "scriptevent ldcore:view " +
          id +
          ":" +
          i +
          ":" +
          n +
          ":" +
          raw.slice(i * 1000, i * 1000 + 1000),
      )?.success,
    );
}
function bridge(api, journal, send = display) {
  const sessions = new Map();
  function leave(p) {
    sessions.delete(p.xuid);
  }
  async function open(p, action = "wallet") {
    const x = identity(p.xuid),
      old = sessions.get(x);
    const match =
      /^(bind|claim|check|card|page)_([a-f0-9]{16})(?:_(\d{1,6}))?$/.exec(
        action,
      );
    if (action !== "wallet" && (!match || !old || old.token !== match[2]))
      return;
    if (action !== "wallet" && old.until < Date.now()) return open(p);
    const state = { until: Date.now() + 300000 },
      active = () => sessions.get(x) === state && p.xuid === x;
    sessions.set(x, state);
    function show(data) {
      if (!active()) return;
      state.token = crypto.randomBytes(8).toString("hex");
      send(p, { ...data, token: state.token });
    }
    try {
      const op = match?.[1],
        index = Number(match?.[3]);
      let binding = old?.binding;
      if (op === "bind") {
        ensure(old.unbound);
        const t = await api.start(x);
        if (!active()) return;
        state.challenge = t.challengeId;
        p.tell("请本人登录临东通确认绑定，勿转发链接。\n" + t.confirmUrl);
        return show({
          check: true,
          message: "绑定链接已私发到聊天栏。请在网页确认后检查绑定。",
        });
      }
      if (op === "check") {
        const t = await api.read(x, old.challenge);
        if (t.status === "PENDING") {
          state.challenge = old.challenge;
          return show({
            check: true,
            message: "等待网页确认。请使用聊天栏中的绑定链接。",
          });
        }
        if (t.status !== "BOUND") throw Error("NOT_BOUND");
        binding = t.bindingId;
      }
      if (!active()) return;
      const w = await api.wallet(x, action === "wallet" ? undefined : binding);
      if (!active()) return;
      state.binding = w.bindingId;
      state.ids = w.passes.map((c) => c.passId);
      const selected =
        op === "card" ? old.ids[index] : op === "page" ? old.selected : null;
      if (op === "card" || op === "page")
        ensure(selected && state.ids.includes(selected));
      const current = selected ? state.ids.indexOf(selected) : 0;
      const page = op === "page" ? index : 0;
      state.selected = state.ids[current];
      const claim = uuid.test(api.offer?.templateId) && w.claimable === true;
      state.claim = claim && op !== "claim";
      let message = "";
      if (op === "claim") {
        ensure(old.claim && claim && binding === w.bindingId);
        const r = await api.create(
          { xuid: x, bindingId: w.bindingId, templateId: api.offer.templateId },
          crypto.randomUUID(),
        );
        if (!active()) return;
        p.tell("请本人登录临东通确认领卡，勿转发链接。\n" + r.claimUrl);
        message = "领卡链接已私发到聊天栏。网页确认后刷新卡包。";
      } else if (action === "wallet" && journal?.get(x)) {
        try {
          message = await recover(api, journal, x, w.bindingId);
        } catch {
          message = "未能核对旧订单，请稍后刷新。";
        }
      }
      if (!active()) return;
      const cards = w.passes.map(
        ({
          title,
          status,
          balanceValue,
          frozenValue,
          benefitType,
          expiresAt,
        }) => ({
          title: title.replace(/[§\x00-\x1f]/g, " "),
          status,
          balanceValue,
          frozenValue,
          benefitType,
          expiresAt,
        }),
      );
      let history;
      if (state.selected) {
        try {
          const r = await api.ledger(x, w.bindingId, state.selected, page);
          history = { entries: r.entries, more: r.more, page };
          Object.assign(cards[current], {
            balanceValue: r.balanceValue,
            frozenValue: r.frozenValue,
          });
        } catch (e) {
          if (e.message === "NOT_BOUND") throw e;
          history = { error: true };
        }
      }
      show({ cards, current, history, claim: state.claim, message });
    } catch (e) {
      state.unbound = e.message === "NOT_BOUND";
      show({
        unbound: state.unbound,
        message: state.unbound
          ? "请先绑定临东通账号。"
          : e.message === "PASS_UNAVAILABLE"
            ? "当前无法领取，请检查卡包或领卡条件。"
            : "临东通暂时不可用，请稍后刷新。",
      });
    }
  }
  return { leave, open };
}
function diskJournal(dir) {
  const fs = require("fs"),
    path = require("path");
  fs.mkdirSync(dir, { recursive: true });
  function file(x) {
    return path.join(dir, identity(x) + ".json");
  }
  function write(dest, value) {
    const tmp = dest + "." + crypto.randomUUID();
    const fd = fs.openSync(tmp, "wx", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(value));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, dest);
  }
  return {
    get(x) {
      return fs.existsSync(file(x))
        ? JSON.parse(fs.readFileSync(file(x), "utf8"))
        : null;
    },
    save(x, e) {
      write(file(x), e);
    },
    close(x, e) {
      ensure(uuid.test(e.body.externalOrderId));
      const receipt = path.join(
        dir,
        "order-" + e.body.externalOrderId + ".json",
      );
      if (!fs.existsSync(receipt)) write(receipt, e);
      fs.unlinkSync(file(x));
    },
  };
}
module.exports = { client, bridge, diskJournal };
if (typeof mc !== "undefined") {
  const fs = require("fs");
  let handler;
  try {
    handler = bridge(
      client(
        JSON.parse(fs.readFileSync("mods/LDPassBridge/private.json", "utf8")),
      ),
      diskJournal("mods/LDPassBridge/state"),
    );
  } catch {}
  mc.listen("onLeft", (p) => handler?.leave(p));
  mc.listen("onServerStarted", () => {
    const cmd = mc.newCommand("ldpass", "临东通卡包", PermType.Any);
    cmd.optional("action", ParamType.String);
    cmd.overload([]);
    cmd.overload(["action"]);
    cmd.setCallback((_, o, out, args) => {
      if (
        !o.player ||
        o.player.isSimulatedPlayer?.() ||
        (args.action &&
          !/^(wallet|(bind|claim|check|card|page)_[a-f0-9]{16}(_\d{1,6})?)$/.test(
            args.action,
          ))
      )
        return out.error("仅限玩家查询本人卡包");
      if (!handler) return out.error("临东通未启用");
      try {
        identity(o.player.xuid);
      } catch {
        return out.error("无法验证玩家身份");
      }
      handler
        .open(o.player, args.action)
        .catch(() => o.player.tell("无法打开卡包，请重试。"));
      return out.success("");
    });
    cmd.setup();
  });
}
