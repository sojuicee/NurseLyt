/* Local-first storage with timestamped IndexedDB mirror. */
(function () {
  "use strict";
  var key = "boardready2027-v1",
    db = null,
    last = 0,
    localOK = false;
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
          if (revision < stamp(parse(r.result))) return;
          store.put(raw, key);
          written = true;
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
  var api = {
    initial: {},
    available: false,
    save: function (state, callback) {
      last = Math.max(Date.now(), last + 1, stamp(state) + 1);
      state._savedAt = last;
      var raw = JSON.stringify(state),
        written = writeLocal(raw),
        revision = last;
      api.available = written;
      if (db) {
        // IndexedDB orders read/write transactions on the same object store.
        writeDB(raw, revision).then(function (ok) {
          if (revision !== last) return;
          api.available = written || ok;
          if (callback) callback(api.available);
        });
      }
      return written;
    },
  };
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
    var local = parse(localRaw);
    var mirror = mirrorRaw === localRaw ? local : parse(mirrorRaw);
    api.initial = stamp(mirror) > stamp(local) ? mirror : local || mirror || {};
    last = stamp(api.initial);
    // Repair only a missing or older copy, preserving the original save time.
    if (mirror && mirror !== local && api.initial === mirror && localOK) {
      try {
        if (localStorage.getItem(key) === localRaw) localOK = writeLocal(mirrorRaw);
      } catch (error) {
        localOK = false;
      }
    } else if (db && local && (!mirror || last > stamp(mirror))) {
      const revision = last;
      writeDB(localRaw, revision).then(function (ok) {
        if (last === revision) api.available = localOK || ok;
      });
    }
    api.available = localOK || !!db;
  })();
  window.BRStorage = api;
})();
