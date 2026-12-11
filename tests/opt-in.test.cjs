// Run with node --test tests/opt-in.test.cjs. No network access.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = ["translations.js", "capture.js"].map(file =>
  fs.readFileSync(path.join(__dirname, "..", file), "utf8")).join("\n");

function page(results, language = "pt", query = "campaign=demo&source=x&placement=bio") {
  const calls = [], elements = {}, visits = [];
  const get = id => elements[id] ??= {
    dataset: {}, querySelectorAll: () => [], setAttribute() {}, reset() {}, focus() {},
    addEventListener(event, fn) { this[event] = fn; }
  };
  get("#campaign").hidden = true; // Matches the initial HTML.
  const run = vm.createContext({
    location: {href: "https://andre-macho.github.io/?" + query, assign: url => visits.push(url)},
    crypto: require("node:crypto").webcrypto, navigator: {language},
    URL, URLSearchParams, clearTimeout, setTimeout: fn => setTimeout(fn, 5),
    document: {documentElement: {}, querySelector: get, querySelectorAll: () => []},
    fetch: async (url, options) => {
      calls.push({url, options});
      const status = results.shift();
      if (status === "slow") await new Promise(resolve => setTimeout(resolve, 9));
      if (status === "timeout") return new Promise(() => {});
      if (status === "offline") throw Error("offline");
      if (status === "plan") return {status:202,json:async()=>({status:"pending_verification",destination:"https://privacy.com.br/plan6"})};
      if (status === "unsafe") return {status:202,json:async()=>({status:"pending_verification",destination:"https://privacy.com.br@other.example/"})};
      if (status === "verify") return {status:202, json:async()=>({status:"pending_verification",
        verification:{recipient:"@store",reference:"aaaabbbb-aaaa-4aaa-8aaa-aaaabbbbcccc"}})};
      if (status === "redirect") return {status:200,ok:true,json:async()=>({destination:"https://privacy.com.br/@fixture",status:"redirect_only"})};
      if (url.endsWith("radar-link-opt-in") && status === 202) {
        return {status:202,json:async()=>({status:"pending_verification",destination:"https://privacy.com.br/@fixture"})};
      }
      const code = status === "slow" ? 202 : typeof status === "number" ? status : 409;
      return {ok: code < 300, status: code, json: async () => ({
        destination: "https://privacy.com.br/@fixture", status: code === 202 ? "accepted" :
          code === 200 ? "recorded" : status
      })};
    }
  });
  vm.runInContext(source, run);
  get("#x-handle").value = "@visitor";
  get("#authorized").checked = true;
  Object.assign(get('input[name="interest"]:checked'), {value:"promo_6_meses", checked:true});
  return {calls, visits, get, send: async () => {
      get("#opt-in").submit({preventDefault(){}});
      await new Promise(resolve => setTimeout(resolve, 40));
      return get("#contact-status").dataset.i18n;
    }};
}

for (const language of ["pt","en","es"]) {
  test(language + " recovers the same access before sending consent", async () => {
    const p = page(["timeout",202], language);
    assert.equal(await p.send(), "saved");
    assert.equal(p.calls.length,2);
    assert.deepEqual(p.visits,["https://privacy.com.br/@fixture"]);
    assert.match(p.calls[1].url,/radar-link-opt-in$/);
    const params = new URL(p.calls[0].url).searchParams;
    assert.equal(params.get("source"),"x");
    assert.equal(params.get("placement"),"bio");
    assert.deepEqual(JSON.parse(p.calls[1].options.body), {
      campaign:"demo",source:"x",placement:"bio",access:params.get("access"), x_handle:"@visitor", language, interest:"promo_6_meses",
      consent_version:"x-welcome-offers-v1", authorized:true
    });
  });
}
for (const [results, expected] of [
  [[503,503],"saveError"],
  [[202,"conflict"],"contactConflict"], [[202,"access_unavailable"],"accessExpired"],
  [[202,"offline"],"saveError"]
]) {
  test(results.join("/") + " gives " + expected, async () => {
    const p = page(results);
    assert.equal(await p.send(),expected);
    assert.deepEqual(p.visits,[]);
    assert.equal(p.get("#submit").disabled,false);
  });
}
test("revocation before submit dispatch prevents submission",async () => {
  const p = page(["timeout",202]);
  const result = p.send();
  p.get("#authorized").checked = false;
  assert.equal(await result,"reviewContact");
  assert(p.calls.every(c => c.options.body === "{}"));
});

test("displays the private verification reference only on an eligible receipt", async () => {
  const p = page([202,"verify"]);
  assert.equal(await p.send(),"verifyX");
  assert.deepEqual(p.visits,[]);
  assert.match(p.get("#contact-status").textContent,/@store.*RADAR aaaabbbb-aaaa-4aaa-8aaa-aaaabbbbcccc/);
});

test("late POST is retained while the visitor fills out the form",async()=>{
  const p = page(["slow",202],"pt","campaign=%20demo%20&source=X&placement=Bio&utm_medium=social&destination=https://example.org");
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(await p.send(),"saved");
  assert.equal(p.calls.length,2);
  const params=new URL(p.calls[0].url).searchParams;
  assert.equal(params.get("campaign"),"demo");
  assert.equal(params.get("source"),"x");
  assert.equal(params.get("placement"),"bio");
  assert.equal(params.has("destination"),false);
  assert.deepEqual(p.visits,["https://privacy.com.br/@fixture"]);
});
test("ambiguous or missing campaign does not submit",()=>{
  for(const query of ["campaign=one&campaign=two","source=x","campaign=%2Ffoo"]) {
    const p=page([],"pt",query);
    assert.equal(p.calls.length,0);
    assert.equal(p.get("#campaign").hidden,true);
    assert.equal(p.get("#status").dataset.i18n,"badCampaign");
  }
});

for (const failed of ["offline","redirect",503,"slow","timeout"]) {
  test("atomic participation despite capture " + failed, async () => {
    const p = page([failed,"plan"]);
    assert.equal(await p.send(),"saved");
    assert.equal(p.calls.length,2);
    assert.deepEqual(p.visits,["https://privacy.com.br/plan6"]);
    assert.equal(p.get("#continue").href,p.visits[0]);
  });
}
test("no navigation to an untrusted destination", async()=>{
  const p=page(["offline","unsafe"]);
  await p.send();
  assert.deepEqual(p.visits,[]);
});
