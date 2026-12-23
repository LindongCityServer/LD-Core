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
    async wallet(x, binding) {
      const v = await call(base + "players/" + identity(x) + "/passes");
      fields(v, "xuid bindingId passes");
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

// Only the command origin supplies identity. All forms are targeted to that player.
function bridge(api, journal) {
  const sessions = new Map();
  function leave(p) {
    sessions.delete(p.xuid);
  }
  async function open(p, action = "wallet", ticket = null, page = 0) {
    const x = identity(p.xuid),
      epoch = {};
    sessions.set(x, epoch);
    const active = () => sessions.get(x) === epoch && p.xuid === x;
    function form(text, choices = []) {
      if (!active()) return;
      const buttons = choices.concat([["关闭", () => sessions.delete(x)]]);
      p.sendSimpleForm(
        "临东通 · 游戏权益",
        text,
        buttons.map((b) => b[0]),
        buttons.map(() => ""),
        (_, i) => {
          if (!active()) return;
          if (!Number.isInteger(i) || !buttons[i]) {
            sessions.delete(x);
            return;
          }
          Promise.resolve(buttons[i][1]()).catch(() => {});
        },
      );
    }
    const refresh = ["重新查询", () => open(p)];
    try {
      if (action === "bind") {
        ticket = await api.start(x);
        if (!active()) return;
        action = "pending";
      }
      if (action === "check") {
        const state = await api.read(x, ticket.challengeId);
        if (!active()) return;
        if (state.status === "PENDING") action = "pending";
        else if (state.status === "BOUND") ticket = state;
        else return form("绑定已取消、撤销或过期。", [refresh]);
      }
      if (action === "pending")
        return form(
          "请本人登录网页确认，请勿转发。\n" +
            ticket.confirmUrl +
            "\n有效期至 " +
            ticket.expiresAt,
          [["查询绑定结果", () => open(p, "check", ticket)], refresh],
        );
      const wallet = await api.wallet(x, ticket?.bindingId);
      if (!active()) return;
      const cards = wallet.passes.slice(page * 4, page * 4 + 4);
      const units = { points: "点", times: "次", amount: "额度" };
      const statuses = {
        Issued: "已签发",
        Added: "已添加",
        Active: "有效",
        Frozen: "已冻结",
        Expired: "已过期",
        UsedUp: "已用完",
        Archived: "已归档",
      };
      const lines = cards.map(
        (c) =>
          c.title.replace(/[§\x00-\x1f]/g, " ") +
          " · " +
          statuses[c.status] +
          "\n权益 " +
          c.balanceValue +
          " " +
          units[c.benefitType] +
          "  冻结 " +
          c.frozenValue +
          "\n有效期 " +
          (c.expiresAt || "长期"),
      );
      const buttons = [refresh];
      if (api.offer && journal) {
        const intent = journal.get(x);
        let submitted = false;
        const showLink = (url) =>
          form("仅本人登录临东通网页核对并确认，请勿转发。\n" + url, [refresh]);
        const resume = async (entry) => {
          if (!active()) return;
          try {
            const result = await api.create(entry.body, entry.key);
            if (!active()) return;
            if (entry.body.externalOrderId) {
              journal.save(x, {
                ...entry,
                fresh: false,
                link: result.actionLinkId,
                instanceId: result.instanceId,
                providerId: result.providerId,
              });
              showLink(result.confirmUrl);
            } else showLink(result.claimUrl);
          } catch (e) {
            if (!active()) return;
            if (
              e.message === "PASS_UNAVAILABLE" &&
              !entry.link &&
              entry.fresh
            ) {
              if (entry.body.targetPassId)
                journal.close(x, { ...entry, delivery: "REJECTED" });
              return form("此卡或本次额度不符合服务端开放规则。", [refresh]);
            }
            form("创建结果未知，请查询原单。", [refresh]);
          }
        };
        const begin = (body) => {
          if (submitted || !active() || journal.get(x)) return;
          submitted = true;
          const entry = {
            body: { xuid: x, bindingId: wallet.bindingId, ...body },
            key: crypto.randomUUID(),
          };
          if (body.targetPassId) journal.save(x, entry);
          return resume({ ...entry, fresh: true });
        };
        if (intent) {
          if (intent.body.bindingId !== wallet.bindingId)
            return form("旧绑定存在未结订单，请联系管理员核对。");
          let result;
          try {
            result = await api.lookup(intent);
          } catch {
            if (active())
              form("订单结果未知，未执行游戏动作。", [
                refresh,
                ["重试原单", () => resume(intent)],
              ]);
            return;
          }
          if (!active()) return;
          const entry = {
            ...intent,
            revision: result.revision,
            status: result.status,
            link: result.actionLinkId,
            instanceId: result.instanceId,
            providerId: result.providerId,
          };
          journal.save(x, entry);
          if (result.status === "PENDING")
            return form("等待网页确认 " + result.externalOrderId, [
              refresh,
              ["打开原链接", () => resume(entry)],
            ]);
          if (
            [
              "SUCCEEDED",
              "FAILED",
              "CANCELLED",
              "EXPIRED",
              "REVERSED",
            ].includes(result.status)
          ) {
            journal.close(x, {
              ...entry,
              result,
              delivery:
                result.status === "SUCCEEDED"
                  ? "AWAITING_FULFILLMENT"
                  : "CLOSED",
            });
            return form(
              (result.status === "SUCCEEDED"
                ? "核销成功，待履约。"
                : "订单已结束 " + result.status) +
                " " +
                result.externalOrderId,
              [refresh],
            );
          }
          return form("订单处理中或待复核。", [refresh]);
        }
        if (uuid.test(api.offer.templateId))
          buttons.push([
            "网页领卡",
            () => begin({ templateId: api.offer.templateId }),
          ]);
        if (api.offer.value)
          for (const [n, c] of cards.entries())
            if (c.status === "Active")
              buttons.push([
                "申请核销第 " + (n + 1) + " 张卡 · " + api.offer.value,
                () =>
                  begin({
                    externalOrderId: crypto.randomUUID(),
                    targetPassId: c.passId,
                    requestedValue: api.offer.value,
                  }),
              ]);
      }
      if (page)
        buttons.push(["上一页", () => open(p, "wallet", wallet, page - 1)]);
      if ((page + 1) * 4 < wallet.passes.length)
        buttons.push(["下一页", () => open(p, "wallet", wallet, page + 1)]);
      form(lines.join("\n\n") || "暂无已授权卡券。", buttons);
    } catch (e) {
      if (!active()) return;
      if (e.message === "NOT_BOUND")
        return form("当前游戏账号尚未绑定。", [
          ["申请绑定", () => open(p, "bind")],
        ]);
      form("暂时无法读取临东通，请稍后重试。", [refresh]);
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
      if (!o.player || (args.action && args.action !== "wallet"))
        return out.error("仅限玩家查询本人卡包");
      if (!handler) return out.error("临东通未启用");
      try {
        identity(o.player.xuid);
      } catch {
        return out.error("无法验证玩家身份");
      }
      handler.open(o.player).catch(() => {});
      return out.success("");
    });
    cmd.setup();
  });
}
