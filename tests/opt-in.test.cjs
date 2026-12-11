// Run with node --test tests/opt-in.test.cjs. No network access.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = ["translations.js", "capture.js"].map(file =>
  fs.readFileSync(path.join(__dirname, "..", file), "utf8")).join("\n");

function page(results, language = "pt") {
  const calls = [], elements = {};
  const get = id => elements[id] ??= {
    dataset: {}, querySelectorAll: () => [], setAttribute() {}, reset() {}, focus() {},
    addEventListener(event, fn) { this[event] = fn; }
  };
  const run = vm.createContext({
    location: {href: "https://andre-macho.github.io/?campaign=demo&source=x&placement=bio"},
    crypto: require("node:crypto").webcrypto, navigator: {language},
    URL, URLSearchParams, clearTimeout, setTimeout: fn => setTimeout(fn, 5),
    document: {documentElement: {}, querySelector: get, querySelectorAll: () => []},
    fetch: async (url, options) => {
      calls.push({url, options});
      const status = results.shift();
      if (status === "timeout") return new Promise(() => {});
      if (status === "offline") throw Error("offline");
      if (status === "verify") return {status:202, json:async()=>({status:"pending_verification",
        verification:{recipient:"@store",reference:"aaaabbbb-aaaa-4aaa-8aaa-aaaabbbbcccc"}})};
      if (status === "redirect") return {status:200,ok:true,json:async()=>({destination:"https://example.org/",status:"redirect_only"})};
      const code = typeof status === "number" ? status : 409;
      return {ok: code < 300, status: code, json: async () => ({
        destination: "https://example.org/", status: code === 202 ? "accepted" :
          code === 200 ? "recorded" : status
      })};
    }
  });
  vm.runInContext(source, run);
  get("#x-handle").value = "@visitor";
  get("#authorized").checked = true;
  Object.assign(get('input[name="interest"]:checked'), {value:"promo_6_meses", checked:true});
  return {calls, get, send: async () => {
      get("#opt-in").submit({preventDefault(){}});
      await new Promise(resolve => setTimeout(resolve, 40));
      return get("#contact-status").dataset.i18n;
    }};
}

for (const language of ["pt","en","es"]) {
  test(language + " recovers the same access before sending consent", async () => {
    const p = page(["timeout",200,202], language);
    assert.equal(await p.send(), "saved");
    assert.equal(p.calls.length,3);
    assert.equal(p.calls[0].url,p.calls[1].url);
    const params = new URL(p.calls[0].url).searchParams;
    assert.equal(params.get("source"),"x");
    assert.equal(params.get("placement"),"bio");
    assert.deepEqual(JSON.parse(p.calls[2].options.body), {
      access:params.get("access"), x_handle:"@visitor", language, interest:"promo_6_meses",
      consent_version:"x-welcome-offers-v1", authorized:true
    });
  });
}
for (const [results, expected] of [
  [["redirect","redirect"],"accessError"], [["offline","timeout"],"accessError"], [[503,503],"accessError"],
  [[202,"conflict"],"contactConflict"], [[202,"access_unavailable"],"accessExpired"],
  [[202,"offline"],"saveError"]
]) {
  test(results.join("/") + " gives " + expected, async () => {
    const p = page(results);
    assert.equal(await p.send(),expected);
    assert.equal(p.get("#submit").disabled,false);
    if (expected === "accessError") assert(p.calls.every(c => !c.options.body));
  });
}
test("revocation while capture is pending prevents submission",async () => {
  const p = page(["timeout",202]);
  const result = p.send();
  p.get("#authorized").checked = false;
  assert.equal(await result,"reviewContact");
  assert(p.calls.every(c => !c.options.body));
});

test("displays the private verification reference only on an eligible receipt", async () => {
  const p = page([202,"verify"]);
  assert.equal(await p.send(),"verifyX");
  assert.match(p.get("#contact-status").textContent,/@store.*RADAR aaaabbbb-aaaa-4aaa-8aaa-aaaabbbbcccc/);
});
