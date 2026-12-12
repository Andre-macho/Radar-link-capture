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

for (const telegram of ["", "https://t.me.example.org/fake", "https://t.me/example_channel", "https://t.me/+ExampleInvite"])
for (const lang of ["pt", "en", "es"]) {
  test(lang + " " + telegram + " renders all labels and reports anonymous clicks even offline", () => {
    const requests = [];
    const element = dataset => ({dataset, setAttribute(){}, querySelectorAll:()=>[],
      addEventListener(name, fn){ this[name] = fn; }});
    const links = Array.from(html.matchAll(/data-plan="([^"]+)"/g), m => element({plan:m[1]}));
    const bar = links.at(-1);
    bar.hidden = true;
    const enabled = telegram.startsWith("https://t.me/");
    const labels = Array.from(html.matchAll(/data-i18n="([^"]+)"/g), m => element({i18n:m[1]}));
    const document = { documentElement:{}, querySelector:id=>id === "#telegram" ? bar : element({}),
      querySelectorAll: selector => selector === "[data-plan]" ? links : labels };
    vm.runInNewContext(source.replace(/telegram: "[^"]*",/, 'telegram: "' + telegram + '",'), { document, navigator:{language:lang}, crypto:require("node:crypto").webcrypto,
      Image:class {}, URL, URLSearchParams, location:{href:"https://example.org/?source=x&placement=bio&name=ignored"},
      fetch(url, options) { requests.push([new URL(url), options]); return Promise.reject(Error()); }
    });
    assert.equal(document.documentElement.lang, lang);
    assert.ok(labels.every(label=>label.textContent));
    assert.equal(bar.hidden, !enabled);
    assert.equal(bar.href, enabled ? telegram : undefined);
    if (!enabled) assert.equal(bar.click, undefined);
    links.filter(link=>!link.hidden).forEach(link=>link.click());
    assert.deepEqual(requests.map(([url])=>url.searchParams.get("access").slice(0,6)),
      ["ca4000","ca4001","ca4003","ca4006","ca4012", ...(enabled ? ["ca4020"] : [])]);
    for (const [url, options] of requests) {
      assert.equal(url.pathname, "/functions/v1/radar-link-capture");
      assert.deepEqual([...url.searchParams.keys()], ["campaign","source","placement","access"]);
      assert.equal(options.body, "{}");
      assert.equal(options.credentials, "omit");
      assert.ok(options.keepalive);
    }
  });
}
