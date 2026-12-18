(function () {
  "use strict";
  var registration = null,
    installEvent = null,
    ready = false,
    waiting = false,
    status = "Preparing offline access",
    detail = "Keep this page open while study materials are prepared.",
    supported = window.isSecureContext && "serviceWorker" in navigator;
  function standalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      navigator.standalone === true
    );
  }

  function markup() {
    const installButton = standalone()
      ? ""
      : `<button class="btn secondary" onclick="BRPWA.install()">Install NurseLyt</button>`;
    return `
      <section
        class="pwa-panel"
        data-ready="${ready}"
        aria-label="Offline access and installation"
      >
        <div>
          <div class="pwa-status-title" role="status">${status}</div>
          <small class="helptext">${detail}</small>
        </div>
        <div class="flex">
          ${installButton}
          <button class="btn ghost" onclick="BRPWA.help()">App help</button>
        </div>
      </section>
    `;
  }

  function refresh() {
    if (typeof page === "undefined" || !["home", "settings"].includes(page)) return;
    const panel = document.querySelector(".pwa-panel");
    if (!panel) {
      document.getElementById("app").insertAdjacentHTML("afterbegin", markup());
      return;
    }
    // Preserve keyboard focus on the controls when a worker status check finishes.
    panel.dataset.ready = String(ready);
    const title = panel.querySelector(".pwa-status-title");
    const message = panel.querySelector(".helptext");
    if (title.textContent !== status) title.textContent = status;
    if (message.textContent !== detail) message.textContent = detail;
    const installButton = panel.querySelector(".btn.secondary");
    if (installButton) installButton.hidden = standalone();
  }

  function set(s, d, r) {
    status = s;
    detail = d;
    ready = r;
    refresh();
  }

  function help() {
    var ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const instructions = ios
      ? "Open this link in Safari. Tap Share, then Add to Home Screen. " +
        "Turn on Open as Web App if offered, then tap Add."
      : "Open this link in Chrome or another supported browser. Open the browser menu " +
        "and choose Install app or Add to Home Screen if available.";
    const update = waiting
      ? `
        <p>
          <b>Update available:</b> finish your examination or save your progress,
          close all NurseLyt windows, then reopen while online. The app will not force a reload.
        </p>
      `
      : "";
    document.getElementById("dialogbody").innerHTML = `
      <h2>Use NurseLyt like an app</h2>
      <p>${instructions}</p>
      <p>
        Wait for “Ready for offline study” before going offline. External reference websites
        still need internet. Your study progress stays on this device. Save a backup in
        Settings before switching devices or clearing browser data.
      </p>
      ${update}
      <div class="flex">
        <button class="btn secondary" onclick="BRPWA.retry()">Check offline access</button>
        <button class="btn" onclick="dlg.close()">Done</button>
      </div>
    `;
    openDialog();
  }
  async function install() {
    if (!installEvent) {
      help();
      return;
    }
    var prompt = installEvent;
    installEvent = null;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch (e) {
      help();
    }
    refresh();
  }
  var checkId = 0;
  function check() {
    var id = ++checkId;
    if (!supported) {
      set(
        "Browser access only",
        "Open the hosted HTTPS link in a supported browser for offline access.",
        false,
      );
      return;
    }
    if (!registration) {
      set(
        "Preparing offline access",
        "Connect to the internet and reload if this message persists.",
        false,
      );
      return;
    }
    waiting = !!registration.waiting;
    if (waiting) {
      set(
        "Update ready",
        "Finish studying, close all NurseLyt windows, then reopen online. No forced reload.",
        ready,
      );
      return;
    }
    var worker = navigator.serviceWorker.controller;
    if (!worker) {
      set(
        "Preparing offline access",
        "Keep NurseLyt open until offline study is ready.",
        false,
      );
      return;
    }
    var channel = new MessageChannel(),
      timer = setTimeout(function () {
        channel.port1.close();
        if (id === checkId)
          set(
            "Offline access not confirmed",
            "Connect to the internet and reload to prepare study materials.",
            false,
          );
      }, 4000);
    channel.port1.onmessage = function (e) {
      clearTimeout(timer);
      channel.port1.close();
      if (id !== checkId) return;
      if (registration.waiting) {
        waiting = true;
        set(
          "Update ready",
          "Finish studying, close all NurseLyt windows, then reopen online.",
          ready,
        );
        return;
      }
      if (e.data && e.data.release !== window.BRAppRelease) {
        set(
          "Update needed",
          "Finish or save your study session, close NurseLyt, then reopen online.",
          false,
        );
        return;
      }
      if (e.data && e.data.ready)
        set(
          "Ready for offline study",
          "Built-in notes and questions are available on this device.",
          true,
        );
      else
        set(
          "Offline access not ready",
          "Connect to the internet and reload to prepare study materials.",
          false,
        );
    };
    try {
      worker.postMessage({ type: "CHECK_OFFLINE" }, [channel.port2]);
    } catch (e) {
      clearTimeout(timer);
      channel.port1.close();
      set(
        "Offline access not confirmed",
        "Use NurseLyt online or reload to try again.",
        false,
      );
    }
  }
  window.BRPWA = {
    markup: markup,
    install: install,
    help: help,
    check: check,
    retry: function () {
      if (registration && navigator.onLine)
        registration.update().then(check, check);
      else check();
    },
  };
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    installEvent = e;
    refresh();
  });
  window.addEventListener("appinstalled", function () {
    installEvent = null;
    refresh();
  });
  if (!supported) {
    check();
    return;
  }
  navigator.serviceWorker.addEventListener("controllerchange", check);
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .then(function (reg) {
      registration = reg;
      check();
      reg.addEventListener("updatefound", function () {
        var worker = reg.installing;
        if (worker)
          worker.addEventListener("statechange", function () {
            if (["installed", "activated", "redundant"].includes(worker.state))
              check();
          });
      });
      navigator.serviceWorker.ready.then(check);
    })
    .catch(function () {
      set(
        "Offline access unavailable",
        "You can still study online. Try reopening in Safari or Chrome.",
        false,
      );
    });
  window.addEventListener("online", window.BRPWA.retry);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") window.BRPWA.retry();
  });
})();
