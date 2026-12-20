const {test} = require("node:test");
const assert = require("node:assert/strict");
const {once} = require("node:events");

test("Kritik hata bildirimleri ve tekrar sınırı", async t => {
  Object.assign(process.env, {
    VERCEL:"1", VERCEL_ENV:"production", NODE_ENV:"production",
    DATABASE_URL:"postgresql://test@127.0.0.1:1/test", ADMIN_KEY:"test-only",
    EMAIL_USER:"test", EMAIL_PASS:"test", EMAIL_TO:"test",
    TELEGRAM_BOT_TOKEN:"mock", TELEGRAM_CHAT_ID:"mock",
    DISABLE_EXTERNAL_NOTIFICATIONS:"false"
  });
  const messages = [];
  t.mock.method(console, "log", () => {});
  t.mock.method(require("axios"), "post", async (_, body, options) => {
    messages.push(body.text);
    assert.equal(options.timeout, 3000);
    return {data:{ok:true}};
  });
  const app = require("../server");
  const {pool} = require("../config/database");
  t.mock.method(pool, "query", async () => { throw Error("private-detail"); });
  t.mock.method(console, "error", () => {});
  const server = app.listen(0,"127.0.0.1");
  t.after(async () => {server.close(); await pool.end();});
  await once(server,"listening");
  const url = "http://127.0.0.1:" + server.address().port;
  assert.equal((await fetch(url+"/status")).status,403);
  assert.equal(messages.length,0);
  for (const path of ["/health","/health","/","/api/top3","/status"]) {
    const response = await fetch(url+path,{headers:{"x-api-key":"test-only"}});
    assert.equal(response.status,500);
    await response.text();
  }
  assert.equal(messages.length,4);
  assert.ok(messages.every(text => !text.includes("private-detail")));
});

test("Telegram hatası uygulamaya yayılmaz", async t => {
  t.mock.method(console, "error", () => {});
  const id = require.resolve("../services/telegram");
  const original = require.cache[id];
  require.cache[id] = {exports: async () => {throw Error("offline");}};
  delete require.cache[require.resolve("../services/criticalAlert")];
  try { await require("../services/criticalAlert")("Test"); }
  finally { require.cache[id] = original; }
});
