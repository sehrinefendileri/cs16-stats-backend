const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { spawnSync } = require("node:child_process");

const admin = "a".repeat(64);
const cron = "b".repeat(64);
Object.assign(process.env, {
  VERCEL: "1", VERCEL_ENV: "production", NODE_ENV: "production",
  ADMIN_KEY: admin, CRON_SECRET: cron, DISABLE_EXTERNAL_NOTIFICATIONS: "true",
  DATABASE_URL: "postgresql://test@127.0.0.1:1/test"
});
const players = Array.from({length: 5}, (_, i) => ({
  nick: "test" + i, kills: i + 10, damage: 10, deaths: 1, hsPercent: 20, accuracy: 25
}));
require.cache[require.resolve("../services/scraper")] = { exports: async () => players };
const app = require("../server");
const { pool } = require("../config/database");
let server, url, hash, busy = false, fail = false;
const sql = [];
pool.connect = async () => ({
  async query(q, params) {
    sql.push(q.trim().split(/\s+/)[0]);
    if (q.includes("pg_try_advisory")) return {rows: [{locked: !busy}]};
    if (q.includes("FROM system_log")) return {rows: [{last_hash: hash}]};
    if (fail && q.includes("INSERT INTO players")) throw Error("test failure");
    if (q.includes("INSERT INTO system_log")) hash = params[0];
    return {rows: []};
  },
  release() { sql.push("release"); }
});
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = "http://127.0.0.1:" + server.address().port;
});
after(async () => { server.close(); await pool.end(); });
function update(key = cron) {
  return fetch(url + "/cron/update", {method: "POST", headers: {"x-cron-key": key}});
}
test("Yönetici ve Cron anahtarları ayrı", async () => {
  assert.equal((await update(admin)).status, 403);
  assert.equal((await fetch(url + "/force-update", {headers: {"x-api-key": cron}})).status, 403);
  assert.equal((await fetch(url + "/cron/update", {method:"POST"})).status, 403);
  assert.equal(sql.length, 0);
});
test("Kilit doluysa oyunculara yazılmaz", async () => {
  busy = true;
  assert.equal((await update()).status, 409);
  assert.deepEqual(sql.splice(0), ["BEGIN", "SELECT", "ROLLBACK", "release"]);
  busy = false;
});
test("Yazma hatasında işlem geri alınır", async () => {
  fail = true;
  const old = console.error;
  try {
    console.error = () => {};
    assert.equal((await update()).status, 500);
    assert.deepEqual(sql.splice(0).slice(-2), ["ROLLBACK", "release"]);
  } finally { console.error = old; fail = false; }
});
test("Aynı veri iki kez yazılmaz", async () => {
  assert.deepEqual(await (await update()).json(), {status:"updated", playerCount:5});
  assert.equal(sql.splice(0).filter(x => x === "INSERT").length, 6);
  assert.deepEqual(await (await update()).json(), {status:"unchanged"});
  assert.deepEqual(sql.splice(0), ["BEGIN", "SELECT", "SELECT", "COMMIT", "release"]);
});
test("Eski yönetici isteği çalışır", async () => {
  const r = await fetch(url + "/force-update", {headers: {"x-api-key": admin}});
  assert.equal(r.status, 200);
  assert.ok(sql.includes("COMMIT"));
});
test("Yerel ortam uzak veritabanını reddeder", () => {
  for (const host of ["example.invalid/db","127.0.0.1/db?host=example.invalid"]) {
    const r = spawnSync(process.execPath, ["-e", "require('./config/database')"], {
      cwd: require("node:path").resolve(__dirname, ".."),
      env: {...process.env, NODE_ENV:"development", DATABASE_URL:"postgresql://" + host},
      encoding: "utf8"
    });
    assert.match(r.stderr, /GÜVENLİK ENGELİ|DATABASE_URL geçersiz/);
  }
});
