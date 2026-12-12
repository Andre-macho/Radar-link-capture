const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = name => fs.readFileSync(require("node:path").join(__dirname, "..", name), "utf8");
const html = read("index.html");
const source = read("translations.js") + "\n" + read("capture.js");

test("Privacy links work without scripts or contact collection", () => {
  assert.doesNotMatch(html, /<(form|input|details|fieldset)\b/);
  assert.doesNotMatch(source, /opt-in|x_handle|localStorage|document.cookie/);
  assert.equal(html.match(/href="https:\/\/privacy\.com\.br\/@Casalatrevido40"/g).length, 4);
  assert.match(html, /<video controls playsinline preload="metadata"/);
});

for (const lang of ["pt", "en", "es"]) {
  test(lang + " renders all labels and reports anonymous clicks even offline", () => {
    const requests = [];
    const element = dataset => ({dataset, setAttribute(){}, querySelectorAll:()=>[],
      addEventListener(name, fn){ this[name] = fn; }});
    const links = Array.from(html.matchAll(/data-plan="([^"]+)"/g), m => element({plan:m[1]}));
    const labels = Array.from(html.matchAll(/data-i18n="([^"]+)"/g), m => element({i18n:m[1]}));
    const document = { documentElement:{}, querySelector:()=>element({}),
      querySelectorAll: selector => selector === "[data-plan]" ? links : labels };
    vm.runInNewContext(source, { document, navigator:{language:lang}, crypto:require("node:crypto").webcrypto,
      Image:class {}, URL, URLSearchParams, location:{href:"https://example.org/?source=x&placement=bio&name=ignored"},
      fetch(url, options) { requests.push([new URL(url), options]); return Promise.reject(Error()); }
    });
    assert.equal(document.documentElement.lang, lang);
    assert.ok(labels.every(label=>label.textContent));
    links.forEach(link=>link.click());
    assert.deepEqual(requests.map(([url])=>url.searchParams.get("access").slice(0,6)),
      ["ca4000","ca4001","ca4003","ca4006","ca4012"]);
    for (const [url, options] of requests) {
      assert.equal(url.pathname, "/functions/v1/radar-link-capture");
      assert.deepEqual([...url.searchParams.keys()], ["campaign","source","placement","access"]);
      assert.equal(options.body, "{}");
      assert.equal(options.credentials, "omit");
      assert.ok(options.keepalive);
    }
  });
}
