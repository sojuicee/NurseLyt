/* Local-first storage with timestamped IndexedDB mirror. */
(function () {
  "use strict";
  var key = "boardready2027-v1",
    db = null,
    last = 0,
    localOK = false,
    queue = Promise.resolve(),
    initialized = false;
  function parse(raw) {
    try {
      var x = JSON.parse(raw || "null");
      return x && typeof x === "object" && !Array.isArray(x) ? x : null;
    } catch (e) {
      return null;
    }
  }

  function stamp(x) {
    return x && Number.isFinite(x._savedAt) ? x._savedAt : 0;
  }

  function openDB() {
    return new Promise(function (resolve) {
      var done = false,
        req,
        t = setTimeout(function () {
          done = true;
          resolve(null);
        }, 1800);
      function finish(v) {
        if (done) {
          if (v) v.close();
          return;
        }
        done = true;
        clearTimeout(t);
        resolve(v);
      }
      try {
        req = window.indexedDB.open(
          "BoardReady-progress:" + new URL("./", location.href).pathname,
          1,
        );
        req.onupgradeneeded = function () {
          if (!req.result.objectStoreNames.contains("snapshots"))
            req.result.createObjectStore("snapshots");
        };
        req.onsuccess = function () {
          finish(req.result);
        };
        req.onerror = req.onblocked = function () {
          finish(null);
        };
      } catch (e) {
        finish(null);
      }
    });
  }

  function readDB() {
    return new Promise(function (resolve) {
      if (!db) {
        resolve(null);
        return;
      }
      var done = false,
        t = setTimeout(function () {
          done = true;
          resolve(null);
        }, 1500);
      function finish(x) {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve(x);
      }
      try {
        var r = db
          .transaction("snapshots", "readonly")
          .objectStore("snapshots")
          .get(key);
        r.onsuccess = function () {
          finish(r.result);
        };
        r.onerror = function () {
          finish(null);
        };
      } catch (e) {
        finish(null);
      }
    });
  }

  function writeDB(raw, revision) {
    return new Promise(function (resolve) {
      if (!db) {
        resolve(false);
        return;
      }
      try {
        var tx = db.transaction("snapshots", "readwrite");
        var written = false;
        tx.oncomplete = function () {
          resolve(written);
        };
        tx.onabort = tx.onerror = function () {
          resolve(false);
        };
        var store = tx.objectStore("snapshots"),
          r = store.get(key);
        r.onsuccess = function () {
          if (r.result && revision <= stamp(parse(r.result))) return;
          try {
            store.put(raw, key);
            written = true;
          } catch (error) {
            resolve(false);
          }
        };
      } catch (e) {
        resolve(false);
      }
    });
  }

  function writeLocal(raw) {
    try {
      localStorage.setItem(key, raw);
      return true;
    } catch (error) {
      return false;
    }
  }

  function localStamp() {
    try {
      return stamp(parse(localStorage.getItem(key)));
    } catch (error) {
      return 0;
    }
  }

  function conflict() {
    if (api.conflicted) return;
    api.conflicted = true;
    api.available = false;
    if (api.onConflict) api.onConflict();
  }

  function nextStamp() {
    return Math.max(Date.now(), last + 1);
  }
  // Compare and write within one IndexedDB transaction. No stale snapshot may
  // acquire a fresh timestamp merely because it was saved later.
  function commitDB(snapshot) {
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction("snapshots", "readwrite");
        const store = tx.objectStore("snapshots");
        const request = store.get(key);
        let raw = null;
        let rejected = false;
        request.onsuccess = function () {
          if (
            api.conflicted ||
            Math.max(stamp(parse(request.result)), localStamp()) > last
          ) {
            rejected = true;
            return;
          }
          try {
            snapshot._savedAt = nextStamp();
            raw = JSON.stringify(snapshot);
            store.put(raw, key);
          } catch (error) {
            raw = null;
            resolve(false);
          }
        };
        tx.oncomplete = function () {
          if (rejected) {
            conflict();
            resolve(false);
            return;
          }
          if (!raw) {
            resolve(false);
            return;
          }
          last = snapshot._savedAt;
          // Never mirror over a newer local snapshot from another context.
          if (localStamp() > last) {
            conflict();
            resolve(false);
            return;
          }
          writeLocal(raw);
          resolve(true);
        };
        tx.onabort = tx.onerror = function () {
          resolve(false);
        };
      } catch (error) {
        resolve(false);
      }
    });
  }

  function commitLocal(snapshot) {
    if (api.conflicted || localStamp() > last) {
      conflict();
      return false;
    }
    snapshot._savedAt = nextStamp();
    if (!writeLocal(JSON.stringify(snapshot))) return false;
    last = snapshot._savedAt;
    return true;
  }

  function locksAPI() {
    try {
      return typeof navigator !== "undefined" && navigator.locks?.request
        ? navigator.locks
        : null;
    } catch (error) {
      return null;
    }
  }
  let repair = null;
  var api = {
    initial: {},
    available: false,
    invalid: false,
    conflicted: false,
    pending: 0,
    onConflict: null,
    finishLoad: function (valid) {
      const action = repair;
      repair = null;
      if (valid && action && !api.conflicted) action();
    },
    flush: function () {
      return queue;
    },
    save: function (state, callback) {
      if (api.conflicted || localStamp() > last) {
        conflict();
        return false;
      }
      let snapshot;
      try {
        snapshot = JSON.parse(JSON.stringify(state));
      } catch (error) {
        api.available = false;
        if (callback) callback(false);
        return false;
      }
      const locks = locksAPI();
      if (!db && !locks) {
        api.available = commitLocal(snapshot);
        if (api.available) state._savedAt = last;
        return api.available;
      }
      const commit = () => {
        if (api.conflicted) return false;
        return db ? commitDB(snapshot) : commitLocal(snapshot);
      };
      api.pending++;
      queue = queue
        .then(() => (locks ? locks.request(key + "-write", commit) : commit()))
        .then(
          function (ok) {
            api.pending--;
            api.available = ok && !api.conflicted;
            if (ok) state._savedAt = last;
            if (callback) callback(api.available);
            return api.available;
          },
          function () {
            api.pending--;
            api.available = false;
            if (callback) callback(false);
            return false;
          },
        );
      return api.available;
    },
    requestPersistence: async function () {
      try {
        if (typeof navigator === "undefined" || !navigator.storage?.persist)
          return false;
        if (
          navigator.storage.persisted &&
          (await navigator.storage.persisted())
        )
          return true;
        return await navigator.storage.persist();
      } catch (error) {
        return false;
      }
    },
  };
  if (typeof window.addEventListener === "function") {
    window.addEventListener("storage", function (event) {
      if (
        initialized &&
        event.key === key &&
        stamp(parse(event.newValue)) > last
      )
        conflict();
    });
  }
  api.ready = (async function () {
    var localRaw = null;
    try {
      localRaw = localStorage.getItem(key);
      localStorage.setItem(key + "-probe", "1");
      localStorage.removeItem(key + "-probe");
      localOK = true;
    } catch (error) {
      localOK = false;
    }
    db = await openDB();
    if (db)
      db.onversionchange = function () {
        db.close();
        db = null;
      };
    var mirrorRaw = await readDB();
    // Re-read after asynchronous startup to avoid loading an older local copy.
    try {
      localRaw = localStorage.getItem(key);
    } catch (error) {
      localOK = false;
    }
    var local = parse(localRaw);
    var mirror = mirrorRaw === localRaw ? local : parse(mirrorRaw);
    api.invalid = !local && !mirror && (localRaw != null || mirrorRaw != null);
    api.initial = stamp(mirror) > stamp(local) ? mirror : local || mirror || {};
    last = stamp(api.initial);
    // A newer JSON object can still be an invalid exam. Wait for application validation
    // before allowing it to replace the other copy, and keep its original timestamp.
    if (mirror && mirror !== local && api.initial === mirror && localOK) {
      repair = function () {
        try {
          if (localStorage.getItem(key) === localRaw) localOK = writeLocal(mirrorRaw);
        } catch (error) {
          localOK = false;
        }
        api.available = localOK || !!db;
      };
    } else if (db && local && (!mirror || last > stamp(mirror))) {
      const revision = last;
      repair = function () {
        queue = writeDB(localRaw, revision);
      };
    }
    api.available = localOK || !!db;
    initialized = true;
    if (localStamp() > last) conflict();
  })();
  window.BRStorage = api;
})();
