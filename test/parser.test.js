const { test } = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const scrape = require("../services/scraper");

test("Örnek sıralama tablosu internet bağlantısı olmadan okunur", async t => {
  t.mock.method(axios, "get", async () => ({data:
    '<table class="CSS_Table_Example"><tr><th>#</th><th>Nick</th><th>Öldürme</th>' +
    '<th>HS</th><th>Ölüm</th><th>K/D</th><th>İsabet</th><th>Zarar</th></tr>' +
    '<tr><td>1</td><td>Test</td><td>10</td><td>(20%)</td><td>3</td><td>3.33</td>' +
    '<td>(25%)</td><td>990</td></tr></table>'
  }));
  assert.deepEqual(await scrape(0), [
    { nick:"Test", kills:10, hsPercent:20, deaths:3, accuracy:25, damage:990 }
  ]);
});
