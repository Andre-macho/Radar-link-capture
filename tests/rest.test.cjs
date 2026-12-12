const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const read = file => require("node:fs").readFileSync(require("node:path").join(__dirname, "..", file), "utf8");
const source = read("translations.js") + "\n" + read("capture.js");
const key = "sb_publishable_test";
const url = "https://example.supabase.co";
const jwt = role => "header." + Buffer.from(JSON.stringify({role})).toString("base64url") + ".signature";

function page(anonKey = key, supabaseUrl = url, storage, fail = false) {
  const posts = [];
  const links = [...read("index.html").matchAll(/data-plan="([^"]+)"/g)].map(m => ({
    dataset:{plan:m[1]}, addEventListener(type, fn){ this[type] = fn; }
  }));
  const element = {querySelectorAll:()=>[], addEventListener(){}, setAttribute(){}};
  const context = vm.createContext({
    URL, URLSearchParams, atob, crypto:require("node:crypto").webcrypto, sessionStorage:storage,
    navigator:{language:"pt"}, Image:class {},
    location:{href:"https://example.org/?utm_source=x&utm_medium=bio&utm_campaign=summer&utm_content=video&utm_term=deal&email=ignored"},
    document:{documentElement:{}, referrer:"https://example.net/private?user=ignored",
      querySelector:selector=>selector==="#telegram"?links.at(-1):element,
      querySelectorAll:selector=>selector==="[data-plan]"?links:[]},
    fetch(endpoint, options) {
      if (endpoint.includes("/rest/v1/")) {
        posts.push({endpoint, options, event:JSON.parse(options.body)});
        if (fail) throw Error("blocked");
        return Promise.reject(Error("offline"));
      }
      return new Promise(()=>{});
    }
  });
  vm.runInContext(source + "\nObject.assign(config," + JSON.stringify({anonKey,supabaseUrl}) + ")",context);
  return {posts, links, lang:lang=>vm.runInContext("setLanguage("+JSON.stringify(lang)+")",context)};
}

test("every click includes current language, attribution and a session ID without awaiting fetch",()=>{
  const {posts,links,lang} = page();
  links.slice(0,4).forEach(link=>link.click());
  lang("en"); links[0].click();
  lang("es"); links[0].click();
  assert.deepEqual(posts.map(p=>p.event.language),["PT","PT","PT","PT","EN","ES"]);
  assert.deepEqual(posts.slice(0,4).map(p=>p.event.plan),links.slice(0,4).map(l=>l.dataset.plan));
  assert.equal(new Set(posts.map(p=>p.event.session_id)).size,1);
  const {endpoint,options,event} = posts[0];
  assert.equal(endpoint,url+"/rest/v1/radar_storefront_clicks");
  assert.equal(options.method,"POST");
  assert.equal(options.headers.apikey,key);
  assert.equal(options.headers.Authorization,undefined);
  assert.equal(options.headers.Prefer,"return=minimal");
  assert.ok(options.keepalive);
  assert.equal(event.clicked_at,new Date(event.clicked_at).toISOString());
  assert.match(event.session_id,/^[0-9a-f-]{36}$/);
  assert.equal(event.referrer,"https://example.net");
  assert.doesNotMatch(options.body,/ignored|private/);
  assert.deepEqual([event.utm_source,event.utm_medium,event.utm_campaign,event.utm_content,event.utm_term],
    ["x","bio","summer","video","deal"]);
});

test("legacy anon JWT, session across reloads and blocked requests",()=>{
  const storage={getItem(){return this.id},setItem(_,id){this.id=id}};
  for(let i=0;i<2;i++){
    const {posts,links}=page(jwt("anon"),url,storage,true);
    assert.doesNotThrow(()=>links[0].click());
    assert.equal(posts[0].options.headers.Authorization,"Bearer "+jwt("anon"));
    assert.equal(posts[0].event.session_id,storage.id);
  }
});

test("missing or invalid settings skip REST",()=>{
  for(const [k,u] of [["",url],[key,""],[key,"bad"],[key,"https://example.supabase.co.evil.test"],["sb_secret_example",url],[jwt("service_role"),url]]){
    const {links,posts}=page(k,u);
    links[0].click();
    assert.equal(posts.length,0);
  }
});
