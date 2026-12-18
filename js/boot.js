/* Start only after the required study data and storage adapter are available. */
(function () {
  "use strict";
  function loadScript(path) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = path;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function fail() {
    if (window.BRStartFailure) window.BRStartFailure();
  }
  if (
    !window.NURSELYT_TOPICS?.length ||
    !window.NurseSearch?.rank ||
    !window.BOARDREADY_DATA ||
    !window.BRStorage ||
    !window.BRStorage.ready
  ) {
    fail();
    return;
  }
  Promise.resolve(window.BRStorage.ready)
    .then(function () {
      return loadScript("./js/app.js");
    })
    .then(function () {
      if (window.BRAppRelease !== "2.0.2")
        throw Error("Incomplete application startup");
      return loadScript("./js/pwa.js")
        .then(function () {
          if (!window.BRPWA) throw Error("Offline support not loaded");
        })
        .catch(function () {
          var el = document.createElement("div");
          el.className = "notice";
          el.setAttribute("role", "status");
          el.textContent =
            "Offline access could not be prepared. You can study online. " +
            "Reopen NurseLyt when connected to retry.";
          document.body.insertBefore(el, document.getElementById("app"));
        });
    })
    .catch(fail);
})();
