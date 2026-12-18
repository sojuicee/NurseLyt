const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const source = readFileSync(join(__dirname, "..", "js/storage.js"), "utf8");
const KEY = "boardready2027-v1";

// Model IndexedDB's serial transactions and cross-window localStorage events.
// This fixture is not a browser implementation or a real-device test.
function sharedStorage({ idb = true, local = true, locks = false, failWrite = false } = {}) {
  const values = new Map();
  const mirror = new Map();
  const listeners = [];
  let transactions = Promise.resolve();
  let lockQueue = Promise.resolve();
  const database = {
    close() {},
    transaction() {
      let request;
      let k;
      let put;
      const tx = {
        objectStore() {
          return {
            get(key) {
              k = key;
              request = {};
              return request;
            },
            put(raw, key) {
              if (failWrite) throw new Error("Quota exceeded");
              put = [key, raw];
            },
          };
        },
      };
      transactions = transactions.then(async () => {
        await new Promise((resolve) => setImmediate(resolve));
        if (request) {
          request.result = mirror.get(k);
          request.onsuccess?.();
        }
        if (put) mirror.set(...put);
        tx.oncomplete?.();
      });
      return tx;
    },
  };
  const indexedDB = idb
    ? {
        open() {
          const request = { result: database };
          setImmediate(() => request.onsuccess?.());
          return request;
        },
      }
    : undefined;
  const locksAPI = locks
    ? {
        request(_name, fn) {
          const result = lockQueue.then(fn);
          lockQueue = result.catch(() => {});
          return result;
        },
      }
    : undefined;
  async function openWindow() {
    const events = new Map();
    const window = {
      indexedDB,
      addEventListener(type, fn) {
        events.set(type, fn);
      },
    };
    listeners.push(events);
    const localStorage = {
      getItem(key) {
        if (!local) throw Error("localStorage blocked");
        return values.get(key) ?? null;
      },
      setItem(key, value) {
        if (!local) throw Error("localStorage blocked");
        const oldValue = values.get(key) ?? null;
        const newValue = String(value);
        values.set(key, newValue);
        for (const other of listeners) {
          if (other !== events) {
            setImmediate(() =>
              other.get("storage")?.({ key, oldValue, newValue }),
            );
          }
        }
      },
      removeItem(key) {
        values.delete(key);
      },
    };
    vm.runInNewContext(source, {
      window,
      localStorage,
      navigator: { locks: locksAPI },
      URL,
      location: { href: "https://example.test/BoardReady/" },
      setTimeout,
      clearTimeout,
    });
    await window.BRStorage.ready;
    return window.BRStorage;
  }
  const durable = () => JSON.parse(mirror.get(KEY) || values.get(KEY) || "{}");
  return { openWindow, durable, values, mirror };
}

const completed = () => ({
  history: [{ id: "completed", percent: 100 }],
  daily: { day: { answered: 1, right: 1 } },
});
const stale = () => ({ history: [], daily: {}, bookmarks: { Q0001: true } });

for (const settings of [
  { idb: true, local: true, locks: false },
  { idb: true, local: false, locks: false },
  { idb: false, local: true, locks: true },
  { idb: false, local: true, locks: false },
]) {
  test(`BR-01 rejects a sequential stale save ${JSON.stringify(settings)}`, async () => {
    const shared = sharedStorage(settings);
    const a = await shared.openWindow();
    const b = await shared.openWindow();
    a.save(completed());
    await a.flush();
    b.save(stale());
    await b.flush();
    assert.equal(shared.durable().history[0].id, "completed");
    assert.equal(shared.durable().daily.day.answered, 1);
    assert.equal(b.conflicted, true);
  });
}
for (const settings of [
  { idb: true, local: true, locks: false },
  { idb: true, local: false, locks: false },
  { idb: false, local: true, locks: true },
  { idb: true, local: true, locks: true },
]) {
  test(`BR-01 competing saves keep the first commit ${JSON.stringify(settings)}`, async () => {
    const shared = sharedStorage(settings);
    const a = await shared.openWindow();
    const b = await shared.openWindow();
    a.save(completed());
    b.save(stale());
    await Promise.all([a.flush(), b.flush()]);
    assert.equal(shared.durable().history[0].id, "completed");
    assert.equal(b.conflicted, true);
    assert.equal(a.conflicted, false);
  });
}

test("rapid writes within one window remain ordered and reopen correctly", async () => {
  const shared = sharedStorage();
  const a = await shared.openWindow();
  const state = completed();
  a.save(state);
  state.bookmarks = { Q0001: true };
  a.save(state);
  await a.flush();
  const reopened = await shared.openWindow();
  assert.equal(reopened.initial.history[0].percent, 100);
  assert.equal(reopened.initial.bookmarks.Q0001, true);
  assert.equal(a.conflicted, false);
});

test("BR-12 requests persistence and handles denial or unsupported API", async () => {
  for (const [storage, expected] of [
    [{ persist: async () => true }, true],
    [{ persist: async () => false }, false],
    [undefined, false],
  ]) {
    const context = {
      window: {},
      navigator: { storage },
      setTimeout,
      clearTimeout,
    };
    vm.runInNewContext(source, context);
    await context.window.BRStorage.ready;
    assert.equal(await context.window.BRStorage.requestPersistence(), expected);
  }
});

test("a failed IndexedDB write returns a failure and leaves no false mirror", async () => {
  const shared = sharedStorage({ failWrite: true });
  const storage = await shared.openWindow();
  storage.save(completed());
  assert.equal(await storage.flush(), false);
  assert.equal(storage.pending, 0);
  assert.equal(storage.available, false);
  assert.deepEqual(shared.durable(), {});
});

test("a serialization failure does not block subsequent writes", async () => {
  const shared = sharedStorage();
  const storage = await shared.openWindow();
  const circular = completed();
  circular.invalid = circular;
  assert.equal(storage.save(circular), false);
  assert.equal(storage.pending, 0);
  storage.save(completed());
  assert.equal(await storage.flush(), true);
  assert.deepEqual(shared.durable().history, completed().history);
});

test("mirror repairs wait for validation and preserve legacy timestamps", async () => {
  const shared = sharedStorage();
  const old = JSON.stringify(completed());
  shared.mirror.set(KEY, old);
  shared.values.set(KEY, JSON.stringify({ _savedAt: 11, session: { sections: null } }));
  const damaged = await shared.openWindow();
  damaged.finishLoad(false);
  await damaged.flush();
  assert.equal(shared.mirror.get(KEY), old);
  shared.values.delete(KEY);
  const recovered = await shared.openWindow();
  recovered.finishLoad(true);
  assert.equal(shared.values.get(KEY), old);
  shared.mirror.delete(KEY);
  const legacy = await shared.openWindow();
  legacy.finishLoad(true);
  await legacy.flush();
  assert.equal(shared.mirror.get(KEY), old);
});
