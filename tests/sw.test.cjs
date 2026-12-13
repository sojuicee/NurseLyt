const fs = require("fs"),
  vm = require("vm"),
  assert = require("assert/strict"),
  crypto = require("crypto"),
  path = require("path");
const { readMetadata, withTestRelease } = require("./release-meta.cjs");
const root = path.resolve(__dirname, ".."),
  scope = "https://example.invalid/BoardReady/",
  script = fs.readFileSync(root + "/sw.js", "utf8"),
  release = readMetadata(script).release;
const stores = new Map();
let online = true,
  claimed = 0,
  fetches = 0,
  missing = null,
  corrupt = null;
function response(r) {
  if (!online) throw Error("offline");
  const file = new URL(r.url).pathname.slice("/BoardReady/".length);
  if (file === missing) throw Error("missing");
  const raw = fs.readFileSync(path.join(root, file));
  const bytes = file === corrupt ? Buffer.from("incorrect file") : raw;
  assert.equal(
    r.integrity,
    "sha256-" + crypto.createHash("sha256").update(bytes).digest("base64"),
    "integrity mismatch",
  );
  return new Response(bytes);
}
const caches = {
  keys: async () => [...stores.keys()],
  delete: async (k) => stores.delete(k),
  open: async (key) => {
    if (!stores.has(key)) stores.set(key, new Map());
    const m = stores.get(key);
    return {
      addAll: async (rs) => {
        for (const r of rs) m.set(r.url, response(r));
      },
      keys: async () => [...m.keys()].map((url) => new Request(url)),
      match: async (u) => m.get(typeof u === "string" ? u : u.url)?.clone(),
      put: async (u, r) => m.set(u, r),
    };
  },
};
function worker(src) {
  const events = {};
  vm.runInNewContext(src, {
    URL,
    Request,
    caches,
    fetch: async (r) => {
      fetches++;
      return response(r);
    },
    self: {
      registration: { scope },
      location: { origin: "https://example.invalid" },
      clients: { claim: async () => claimed++ },
      addEventListener: (n, f) => (events[n] = f),
    },
  });
  return events;
}
async function event(e, kind, props = {}) {
  let work;
  e[kind]({
    ...props,
    waitUntil: (p) => (work = p),
    respondWith: (p) => (work = p),
  });
  return work;
}
const req = (url) => ({
  url,
  method: "GET",
  mode: url === scope ? "navigate" : "cors",
});
async function ready(e) {
  let result;
  await event(e, "message", {
    data: { type: "CHECK_OFFLINE" },
    ports: [{ postMessage: (x) => (result = x) }],
  });
  return result;
}
(async () => {
  const a = worker(script);
  await event(a, "install");
  await event(a, "activate");
  assert.equal(stores.size, 1);
  assert.equal(claimed, 1);
  assert((await ready(a)).ready);
  assert.equal((await ready(a)).release, release);
  online = false;
  assert(
    (await (await event(a, "fetch", { request: req(scope) })).text()).includes(
      "BoardReady",
    ),
  );
  assert(
    (
      await (
        await event(a, "fetch", { request: req(scope + "data/content.js") })
      ).text()
    ).includes("BOARDREADY_DATA"),
  );
  assert.equal(fetches, 0);
  const deepLink = { ...req(scope), url: scope + "index.html?from=home" };
  assert.match(
    await (await event(a, "fetch", { request: deepLink })).text(),
    /BoardReady/,
  );
  for (const request of [
    req(scope + "other.js"),
    { ...req(scope), method: "POST" },
    req(scope + "js/app.js?unverified"),
  ]) {
    assert.equal(await event(a, "fetch", { request }), undefined);
  }
  assert.equal(
    await event(a, "fetch", { request: req("https://external.invalid/") }),
    undefined,
  );
  console.log("PASS simulated offline shell, data, readiness, external bypass");
  online = true;
  const b = worker(withTestRelease(script, "next-test"));
  missing = "js/boot.js";
  await assert.rejects(event(b, "install"));
  assert.equal(stores.size, 1);
  assert((await ready(a)).ready);
  missing = null;
  corrupt = "js/app.js";
  await assert.rejects(event(b, "install"));
  assert.equal(stores.size, 1);
  corrupt = null;
  await event(b, "install");
  assert.equal(stores.size, 2);
  await event(b, "activate");
  assert.equal(stores.size, 1);
  assert([...stores.keys()][0].includes("next-test"));
  console.log(
    "PASS simulated missing and mismatched asset rejection, old cache retention, version activation",
  );
  const store = [...stores.values()][0];
  store.delete(scope + "data/content.js");
  store.set(scope + "other.js", new Response("unrelated"));
  assert(!(await ready(b)).ready);
  corrupt = "data/content.js";
  await assert.rejects(
    event(b, "fetch", { request: req(scope + "data/content.js") }),
  );
  assert(!(await ready(b)).ready);
  corrupt = null;
  await event(b, "fetch", { request: req(scope + "data/content.js") });
  assert((await ready(b)).ready);
  console.log(
    "PASS simulated missing cache detection and integrity-checked repair",
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
