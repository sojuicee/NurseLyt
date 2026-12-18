"use strict";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dlg = $("#dlg");
// Fallback for older embedded WebViews without native dialog support.
if (typeof dlg.showModal !== "function") {
  dlg.classList.add("legacy-dialog");
  dlg.showModal = function () {
    this.setAttribute("open", "");
  };
  dlg.close = function () {
    this.removeAttribute("open");
  };
}

function openDialog() {
  const heading = $("#dialogbody h2");
  if (heading) {
    heading.id = "active-dialog-title";
    dlg.setAttribute("aria-labelledby", heading.id);
    dlg.removeAttribute("aria-label");
  }
  dlg.showModal();
}

// Boot checks the external data scripts before loading the interface.
const { bankdata: BASE, notesdata: NOTES, catalogdata: CAT } = window.BOARDREADY_DATA;
const notesById = new Map(NOTES.map((note) => [note.id, note]));
const NPS = ["NP1", "NP2", "NP3", "NP4", "NP5"],
  TITLES = {
    NP1: "Community Health Nursing",
    NP2: "Maternal, Child & Adolescent Nursing",
    NP3: "Surgery, Oxygenation, Fluids, Infection & Cellular Care",
    NP4: "Nutrition, GI, Endocrine, Neurologic & Related Care",
    NP5: "Psychiatric, Critical Care & Emergency Nursing",
    NCLEX: "NCLEX-style practice",
  };
const SOURCES = {
  prc: "https://www.prc.gov.ph/sites/default/files/2025-10%20%20published%20Enhanced%20TOS%20nuse.pdf",
  law: "https://lawphil.net/statutes/repacts/ra2002/ra_9173_2002.html",
  nclex: "https://www.nclex.com/test-plans",
  cat: "https://www.nclex.com/computerized-adaptive-testing.page",
  standard: "https://www.nclex.com/passing-standard.page",
  rn: "https://www.rnpedia.com/practice-exams/philippine-nursing-licensure-exam-pnle/",
};
const KEY = "boardready2027-v1";
const PRESETS = [
  {
    id: "earthy",
    name: "Earthy Terracotta",
    description: "Warm and grounded",
    colors: ["#854124", "#C57B57", "#9C5D41", "#6A7045", "#C6AA8F"],
    sample: {
      bg: "#FBF7F1",
      ink: "#332820",
      main: "#854124",
      panel: "#F5ECE2",
    },
  },
  {
    id: "linen",
    name: "Terracotta & Linen",
    description: "Soft, natural and cozy",
    colors: ["#A7644A", "#D0B69F", "#4F3632", "#8B957D", "#E9E0D7"],
    sample: {
      bg: "#F8F4EE",
      ink: "#4F3632",
      main: "#934F35",
      panel: "#F1E8DD",
    },
  },
  {
    id: "navy",
    name: "Navy & Blush",
    description: "Classic and elegant",
    colors: ["#193541", "#5E0C0E", "#F5D6D1", "#F9F7EB"],
    sample: {
      bg: "#F9F7EB",
      ink: "#193541",
      main: "#5E0C0E",
      panel: "#F8E8E1",
    },
  },
  {
    id: "sage",
    name: "Clinical Sage",
    description: "Calm and professional",
    colors: ["#426F61", "#243B53", "#E3EFEB", "#F7FAF9"],
    sample: {
      bg: "#F7FAF9",
      ink: "#243B53",
      main: "#426F61",
      panel: "#EAF3EF",
    },
  },
  {
    id: "blue",
    name: "Soft Academic Blue",
    description: "Clean and focused",
    colors: ["#4C78A8", "#233B56", "#DFEAF5", "#F7F9FC"],
    sample: {
      bg: "#F7F9FC",
      ink: "#233B56",
      main: "#3D6592",
      panel: "#EAF1F9",
    },
  },
  {
    id: "rose",
    name: "Modern Rose",
    description: "Warm and approachable",
    colors: ["#A75D66", "#394C59", "#F5DFDF", "#FFF9F5"],
    sample: {
      bg: "#FFF9F5",
      ink: "#394C59",
      main: "#944D56",
      panel: "#FBEDED",
    },
  },
  {
    id: "teal",
    name: "Minimal Teal",
    description: "Fresh and lightweight",
    colors: ["#278C89", "#253B40", "#DCF2F0", "#F5F9F9"],
    sample: {
      bg: "#F5F9F9",
      ink: "#253B40",
      main: "#176F6D",
      panel: "#E8F5F4",
    },
  },
];
const presetOf = (id) => PRESETS.find((p) => p.id === id) || PRESETS[0];

let persist = true;
let damagedSave = false;

function load() {
  const storage = window.BRStorage;
  const defaults = { theme: "light", text: "normal", goal: 25, preset: "earthy" };
  persist = storage.available;
  try {
    if (storage.invalid) throw Error("Unreadable progress data");
    const initial = storage.initial || {};
    const snapshot = {
      history: [],
      ...initial,
      preferences: { ...defaults, ...initial.preferences },
    };
    const progress = validProgress(snapshot, true);
    if (Number.isFinite(initial._savedAt)) progress._savedAt = initial._savedAt;
    return progress;
  } catch (error) {
    // Do not let a later auto-save replace the user's only copy of damaged progress.
    damagedSave = true;
    persist = false;
    return validProgress({ history: [], preferences: defaults });
  } finally {
    storage.finishLoad?.(!damagedSave);
  }
}

const norm = (s) =>
  String(s ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
const questionKey = (q) =>
  JSON.stringify([q.np, norm(q.q), q.options.map(norm).sort()]);
const auditWarnings = {
  Q0025:
    "Hand hygiene guidance depends on setting and outbreak status. CDC prefers alcohol-based " +
    "hand sanitizer in most clinical situations, including routine C. difficile care, " +
    "unless hands are visibly soiled; follow local policy.",
  Q0019:
    "The stem does not distinguish ongoing exposure from a single exposure. Prophylaxis " +
    "depends on risk and local guidance; verify with current DOH protocols.",
};
for (const q of BASE)
  if (auditWarnings[q.id])
    q.warning = [q.warning, auditWarnings[q.id]].filter(Boolean).join(" ");
const map = new Map(),
  unique = new Map(),
  aliases = new Map();
function registerQuestion(q, key = questionKey(q)) {
  map.set(q.id, q);
  if (!unique.has(key)) unique.set(key, q);
  aliases.set(q.id, unique.get(key).id);
}
let state = load();
let BANK;

function rebuildBank() {
  map.clear();
  unique.clear();
  aliases.clear();
  for (const q of BASE) registerQuestion(q);
  for (const q of state.imports) registerQuestion(q);
  BANK = [...unique.values()];
}

rebuildBank();
// Earlier attempts stored option indices. Resolve their original text and key
// from the notes that supplied the old choices, without adding them to BANK.
const previousQuestions = new Map(
  Object.entries(window.BOARDREADY_DATA?.previousQuestions || {}),
);
for (const [id, noteIds] of Object.entries(
  window.BOARDREADY_DATA?.previousRecallNotes || {},
)) {
  const notes = noteIds.map((noteId) => notesById.get(noteId));
  previousQuestions.set(id, {
    q: `Which description matches ${notes[0].topic}?`,
    options: notes.map((note) => note.definition),
    answers: [0],
    rationale: notes[0].definition,
  });
}

function questionForItem(item) {
  const current = map.get(item.id);
  if (item.revision || !previousQuestions.has(item.id)) return current;
  return { ...current, ...previousQuestions.get(item.id) };
}

function updateUnanswered(session) {
  for (const section of session?.sections || []) {
    for (const item of section.items) {
      if (
        !item.revision &&
        !item.locked &&
        !item.selected.length &&
        previousQuestions.has(item.id)
      ) {
        item.revision = map.get(item.id).revision;
      }
    }
  }
}

function excludeFlaggedFromSession(session) {
  for (const section of session?.sections || []) {
    for (const item of section.items) {
      if (map.get(item.id)?.warning) item.unscored = true;
    }
  }
}
const searchQuery = (text) => norm(text).replace(/['’]/g, "");
// A restored question can reuse an ID with different text. Cache by object.
const searchIndex = new WeakMap();
function searchText(item) {
  if (!searchIndex.has(item)) {
    const fields = [item.q, item.topic, item.rationale, item.context, ...item.options];
    searchIndex.set(item, searchQuery(fields.join(" ")));
  }
  return searchIndex.get(item);
}
const formatCount = (n) => n.toLocaleString("en-US");
const canonical = (id) => aliases.get(id) || id;
for (const field of ["bookmarks", "missed"]) {
  const clean = {};
  for (const [id, val] of Object.entries(state[field] || {})) {
    if (val) {
      const k = canonical(id);
      clean[k] =
        field === "missed" ? Math.max(clean[k] || 0, Number(val) || 1) : true;
    }
  }
  state[field] = clean;
}
// Maintain lifetime answer statistics, separate from the 25-attempt history.
function recordItem(it) {
  if (it.unscored || !it.selected || !it.selected.length || !map.has(it.id))
    return;
  const id = canonical(it.id),
    st = state.itemStats[id] || { attempts: 0, right: 0, lastCorrect: false };
  st.attempts++;
  st.lastCorrect = correct(it);
  if (st.lastCorrect) st.right++;
  state.itemStats[id] = st;
  if (!migrating) updateSchedule(id, it, st.lastCorrect);
  return st.lastCorrect;
}
let migrating = false;

function prepareProgress() {
  updateUnanswered(state.session);
  excludeFlaggedFromSession(state.session);
  if (state.statsMigrated) return;
  migrating = true;
  for (const record of [...state.history].reverse()) {
    for (const section of record.sections) {
      for (const item of section.items) recordItem(item);
    }
  }
  migrating = false;
  state.statsMigrated = true;
}

prepareProgress();
const difficultyOf = (q) =>
  q.difficulty ||
  (q.kind === "concept recall"
    ? "easy"
    : q.kind === "NGN case" || q.answers.length > 1
      ? "medium"
      : "unrated");
const openBank = (kind = "all", np = "all") => {
  view = { q: "", np, kind, p: 0, difficulty: "all" };
  go("bank");
};
function sourceInfo(q) {
  if (!q.referenceUrl || !/^https:\/\//i.test(q.referenceUrl)) return "";
  return `
    <span class="source refline">
      Suggested reading: ${link(q.reference || "Reference", q.referenceUrl)}
    </span>
  `;
}

function progressSummary() {
  const subjects = Object.fromEntries(
    Object.keys(TITLES).map((np) => [np, { np, total: 0, seen: 0, right: 0 }]),
  );
  for (const q of BANK) {
    const row = subjects[q.np];
    if (!row) continue;
    row.total++;
    const stats = state.itemStats[q.id];
    if (stats?.attempts > 0) {
      row.seen++;
      if (stats.lastCorrect) row.right++;
    }
  }
  return Object.values(subjects).map((row) => ({
    ...row,
    accuracy: pct(row.right, row.seen),
  }));
}
let page = "home",
  timer = null,
  view = { q: "", np: "all", kind: "all", p: 0, difficulty: "all" },
  notesview = { q: "", np: "all", p: 0 },
  catsearch = "";
function showStorageConflict() {
  clearInterval(timer);
  if (typeof document.createElement !== "function" || $("#storage-conflict"))
    return;
  if (dlg.open) dlg.close();
  const panel = document.createElement("dialog");
  panel.id = "storage-conflict";
  panel.setAttribute("aria-labelledby", "storage-conflict-title");
  panel.innerHTML = `
    <h2 id="storage-conflict-title">Progress updated in another window</h2>
    <p>
      To protect your newer saved progress, saving is paused in this window.
      Reload to continue with the latest saved progress.
    </p>
    <p>
      Any changes made only in this window may not have been saved. You can download a
      separate copy before reloading. Restoring that copy later would replace your saved progress.
    </p>
    <div class="flex">
      ${btn("Reload NurseLyt", "location.reload()")}
      <button
        class="btn secondary"
        onclick="downloadJSON('NurseLyt-unsaved-copy.json', state)"
      >
        Download unsaved copy
      </button>
    </div>
  `;
  document.body.appendChild(panel);
  panel.addEventListener("cancel", (event) => event.preventDefault());
  if (typeof panel.showModal === "function") panel.showModal();
  else {
    panel.setAttribute("open", "");
    panel.classList.add("legacy-dialog");
    for (const element of [app, $("header"), $(".mobile-bottom-nav")]) {
      if (element) element.inert = true;
    }
  }
}

function save() {
  if (damagedSave) return;
  try {
    persist = window.BRStorage.save(state, (ok) => {
      persist = ok;
      updateSaveNotice();
    });
  } catch (error) {
    persist = false;
  }
  if (window.BRStorage?.conflicted) showStorageConflict();
  updateSaveNotice();
}

async function saveAndExit() {
  save();
  await window.BRStorage.flush();
  if (!window.BRStorage.conflicted && page === "exam") go("home");
}

function updateSaveNotice() {
  const indicator = $("#save-state");
  if (indicator) {
    indicator.textContent = window.BRStorage?.pending
      ? "Saving changes…"
      : persist
        ? "Changes saved on this device."
        : "Progress may not be saved.";
  }
  const notice = $("#save-notice");
  if (
    persist ||
    !["home", "history", "exam", "settings", "result"].includes(page)
  ) {
    notice?.remove();
  } else if (!notice) {
    app.insertAdjacentHTML(
      "afterbegin",
      damagedSave
        ? `
          <div id="save-notice" class="notice" role="alert">
            <b>Saved progress could not be read.</b>
            Saving is paused to protect the original data.
            Restore a valid backup in Settings to resume saving.
          </div>
        `
        : `
          <div id="save-notice" class="notice" role="status">
            <b>Progress may not be saved:</b>
            Keep NurseLyt open to retain your current session.
            Back up your progress in Settings if this viewer supports downloads.
          </div>
        `,
    );
  }
}

function esc(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pct(n, d) {
  return d ? Math.round((n / d) * 1000) / 10 : 0;
}

function btn(label, action, classes = "") {
  return `
    <button type="button" class="btn ${classes}" onclick="${esc(action)}">
      ${esc(label)}
    </button>
  `;
}

function link(label, url) {
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

function footer() {
  return `
    <div class="footer">
      Independent study tool · Not affiliated with PRC or NCSBN.
      For study only, not clinical guidance.
      ${btn("About & references", "go('about')", "ghost smallbtn")}
    </div>
  `;
}

function paint(html) {
  paintRevision++;
  document.body.dataset.page = page;
  app.innerHTML =
    (window.BRPWA && ["home", "settings"].includes(page)
      ? window.BRPWA.markup()
      : "") +
    html +
    footer();
  updateSaveNotice();
  document.querySelectorAll("nav button").forEach((b) => {
    const active =
      b.dataset.page === page ||
      (b.dataset.page === "review" &&
        ["notes", "catalog", "topics", "topic"].includes(page)) ||
      (b.dataset.page === "practice" &&
        ["pnle", "nclex", "mock", "exam", "result"].includes(page));
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
}

function toast(text) {
  let el = $("#toast");
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.add("hidden"), 2600);
}
// Reset after DOM replacement, not before. Invalidate deferred work on every paint.
let paintRevision = 0;
function scrollAfterRender(y = 0, target = null) {
  const revision = paintRevision;
  const scroll = () => {
    if (revision !== paintRevision) return;
    if (target && target.isConnected) {
      const h = document.querySelector("header");
      const inset =
        getComputedStyle(h).position === "sticky"
          ? h.getBoundingClientRect().height
          : 0;
      window.scrollTo(
        0,
        Math.max(
          0,
          window.scrollY + target.getBoundingClientRect().top - inset - 12,
        ),
      );
    } else window.scrollTo(0, Math.max(0, y));
  };
  scroll();
  requestAnimationFrame(() => {
    if (revision === paintRevision) scroll();
  });
}

function focusPage() {
  // Blur old controls and focus the new page without Safari scrolling it into view.
  if (document.activeElement && document.activeElement !== document.body)
    document.activeElement.blur();
  try {
    app.focus({ preventScroll: true });
  } catch (e) {
    app.focus();
  }
}

function go(p) {
  clearInterval(timer);
  page = p;
  (
    ({
      home,
      practice,
      settings,
      about,
      review,
      pnle,
      nclex,
      mock,
      bank,
      history,
      notes,
      topics: topicsPage,
      topic: topicPage,
      catalog,
      exam,
      result,
    })[p] || home
  )();
  focusPage();
  scrollAfterRender();
}

function rulePN() {
  return `
    <div class="rule">
      <b>Official PNLE rating requirement</b><br>
      General average of at least 75%, with no subject rating below 60%. If the average is
      at least 75% but a subject is below 60%, only the deficient subject(s) must be retaken,
      with at least 75% in each retake. Our raw-score simulation is not the PRC's official
      rating process.
      ${link("RA 9173, Sec. 15", SOURCES.law)} · ${link("Enhanced 2025 TOS", SOURCES.prc)}
    </div>
  `;
}

function ruleNC() {
  return `
    <div class="rule">
      <b>Official NCLEX format</b><br>
      85–150 items, five hours, computer-adaptive scoring against a nursing ability standard;
      no fixed passing percentage. The real NCLEX includes 15 unscored pretest items and three
      six-item clinical judgment case studies. This is fixed-length practice with simplified
      scoring, not calibrated CAT or an official readiness prediction.
      ${link("2026 test plans", SOURCES.nclex)} · ${link("CAT", SOURCES.cat)} ·
      ${link("Passing standard", SOURCES.standard)}
    </div>
  `;
}

function tile(tag, title, description, label, action, level = 2) {
  return `
    <article class="tile">
      <span class="tag">${esc(tag)}</span>
      <h${level}>${esc(title)}</h${level}>
      <p>${esc(description)}</p>
      ${btn(label, action)}
    </article>
  `;
}

function dayKey(d = new Date()) {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function relativeDay(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return dayKey(d);
}

function dayStats() {
  return state.daily[dayKey()] || { answered: 0, right: 0 };
}

function streak() {
  let n = 0,
    offset = dayStats().answered > 0 ? 0 : -1;
  while (state.daily[relativeDay(offset)]?.answered > 0 && n < 3660) {
    n++;
    offset--;
  }
  return n;
}

function updateSchedule(id, it, isRight) {
  const prev = state.reviewPlan[id] || { level: 0 };
  const level = !isRight
    ? 0
    : it.confidence === "unsure" || it.confidence === "guessed"
      ? 1
      : Math.min(4, Math.max(2, Number(prev.level || 0) + 1));
  const days = [1, 3, 7, 14, 30][level];
  const due = new Date();
  due.setDate(due.getDate() + days);
  state.reviewPlan[id] = { level, due: dayKey(due), last: dayKey() };
}

function safeQuestions() {
  return BANK.filter((q) => !q.warning);
}

function dueQuestions(pool = safeQuestions()) {
  const today = dayKey();
  return pool
    .filter((q) => state.reviewPlan[q.id]?.due <= today)
    .sort((a, b) =>
      state.reviewPlan[a.id].due.localeCompare(state.reviewPlan[b.id].due),
    );
}

function weakest(summary = progressSummary()) {
  return summary
    .filter((x) => x.seen >= 5)
    .sort((a, b) => a.accuracy - b.accuracy || b.seen - a.seen)[0];
}

function smartPool() {
  const safe = safeQuestions();
  const due = dueQuestions(safe);
  const weak = weakest();
  const missed = shuffle(safe.filter((q) => state.missed[q.id]));
  const unseen = shuffle(safe.filter((q) => !state.itemStats[q.id]?.attempts));
  const weakUnseen = weak ? unseen.filter((q) => q.np === weak.np) : [];
  return [
    ...new Set([...due, ...missed, ...weakUnseen, ...unseen, ...shuffle(safe)]),
  ];
}

function startSmart(type = "smart") {
  const pool =
    type === "due"
      ? dueQuestions()
      : type === "quick"
        ? shuffle(
            safeQuestions().filter((q) => !state.itemStats[q.id]?.attempts),
          )
        : smartPool();
  if (type === "due" && !pool.length) {
    toast("No scheduled reviews are due today.");
    return;
  }
  const chosen = pool.length ? pool : shuffle(safeQuestions());
  if (!chosen.length) {
    toast("No practice questions available.");
    return;
  }
  setup(
    type,
    "NP1",
    chosen.map((q) => q.id),
  );
}

function applyPreferences() {
  const pref = state.preferences;
  pref.preset = presetOf(pref.preset).id;
  document.documentElement.dataset.preset = pref.preset;
  document.documentElement.dataset.theme = ["light", "dark", "system"].includes(
    pref.theme,
  )
    ? pref.theme
    : "system";
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta)
    themeMeta.content = getComputedStyle(document.documentElement)
      .getPropertyValue("--paper")
      .trim();
  document.documentElement.style.setProperty(
    "--text-scale",
    pref.text === "large" ? "1.16" : pref.text === "extra" ? "1.3" : "1",
  );
}

function setPref(k, v) {
  if (k === "goal") {
    v = Number(v);
    if (![10, 25, 50, 75, 100].includes(v)) return;
  } else if (k === "theme") {
    if (!["system", "light", "dark"].includes(v)) return;
  } else if (k === "text") {
    if (!["normal", "large", "extra"].includes(v)) return;
  } else if (k === "preset") {
    v = presetOf(v).id;
  } else return;
  state.preferences[k] = v;
  applyPreferences();
  save();
  if (page === "settings" && k === "preset") {
    const radio = document.querySelector(
      'input[name="colorpreset"][value="' + v + '"]',
    );
    if (radio) radio.checked = true;
    const status = $("#presetstatus");
    if (status)
      status.textContent =
        "Selected: " +
        presetOf(v).name +
        (persist ? "" : " (this session only)");
  }
}

function resetAppearance() {
  Object.assign(state.preferences, { theme: "light", text: "normal" });
  setPref("preset", "earthy");
  const a = $("#appearancemode"),
    t = $("#appearancetext");
  if (a) a.value = "light";
  if (t) t.value = "normal";
}

function presetChoice(preset, selected) {
  const { bg, ink, main, panel } = preset.sample;
  const style = `--sample-bg:${bg};--sample-ink:${ink};` +
    `--sample-main:${main};--sample-panel:${panel}`;
  const swatches = preset.colors.map((color) => `<span style="background:${color}"></span>`);
  return `
    <label class="preset-choice">
      <input
        type="radio"
        name="colorpreset"
        value="${preset.id}"
        ${preset.id === selected ? "checked" : ""}
        onchange="setPref('preset', this.value)"
      >
      <span class="preset-inner">
        <span class="preset-sample" aria-hidden="true" style="${style}">
          <span class="preset-sample-head">
            <span class="preset-sample-mark">+</span>NurseLyt
          </span>
          <span class="preset-sample-content">
            <i></i>
            <i></i>
            <b></b>
          </span>
        </span>
        <span class="preset-swatches" aria-hidden="true">${swatches.join("")}</span>
        <span class="preset-label">
          ${preset.name}
          <span class="preset-selected" aria-hidden="true">✓</span>
        </span>
        <span class="preset-description">${preset.description}</span>
      </span>
    </label>
  `;
}

function presetMarkup() {
  const current = presetOf(state.preferences.preset);
  return `
    <fieldset class="presetfieldset">
      <legend>Color presets</legend>
      <p class="helptext">
        Choose a color style you like. Your selection applies immediately and works with
        any appearance mode. The cards show light-mode previews.
      </p>
      <div class="presetgrid">
        ${PRESETS.map((preset) => presetChoice(preset, current.id)).join("")}
      </div>
      <div class="preset-footer">
        <p id="presetstatus" class="helptext" role="status">
          Selected: ${current.name}${persist ? "" : " (this session only)"}
        </p>
        <button type="button" class="btn secondary" onclick="resetAppearance()">
          Reset appearance
        </button>
      </div>
    </fieldset>
    <div class="appearance-preview" aria-hidden="true">
      <div>
        <small>Live preview</small>
        <b>Ready to study?</b><br>
        <span class="tag">Study notes</span>
      </div>
      <span class="btn">Start practice</span>
    </div>
  `;
}

function confidenceMarkup(item) {
  const choices = ["confident", "unsure", "guessed"].map((value) => `
    <button
      class="btn secondary"
      aria-pressed="${item.confidence === value}"
      onclick="setConfidence('${value}')"
    >
      ${value[0].toUpperCase() + value.slice(1)}
    </button>
  `);
  return `
    <div class="confidence">
      <b>How sure are you? <small>(Optional)</small></b>
      <div class="flex" style="margin-top: 8px">${choices.join("")}</div>
      <small>Helps choose when to review this question again.</small>
    </div>
  `;
}

function setConfidence(c) {
  if (timeExpired()) return;
  const { it } = get();
  if (!it.locked) {
    it.confidence = c;
    save();
    refreshQuestion();
  }
}

function goalMarkup() {
  const d = dayStats(),
    goal = state.preferences.goal;
  const message = d.answered >= goal
    ? "Daily goal reached. Well done!"
    : `${goal - d.answered} more to reach your goal`;
  return `
    <div class="goalrow">
      <b>Today's study goal</b>
      <small>${d.answered} / ${goal} questions</small>
    </div>
    <div
      class="progress"
      role="progressbar"
      aria-label="Daily study goal"
      aria-valuemin="0"
      aria-valuemax="${goal}"
      aria-valuenow="${Math.min(goal, d.answered)}"
    >
      <i style="width: ${Math.min(100, pct(d.answered, goal))}%"></i>
    </div>
    <small>${message}</small>
  `;
}

function dashboardProgress() {
  const today = dayStats();
  const days = Array.from({ length: 7 }, (_, i) => relativeDay(i - 6));
  const max = Math.max(1, ...days.map((key) => state.daily[key]?.answered || 0));
  let answered = 0;
  let right = 0;
  const columns = days.map((date) => {
    const count = state.daily[date]?.answered || 0;
    answered += count;
    right += state.daily[date]?.right || 0;
    return `
      <div class="daycol">
        <small>${count}</small>
        <div class="daybar"><i style="height: ${pct(count, max)}%"></i></div>
        <small>${date.slice(5)}</small>
      </div>
    `;
  });
  const dailyScore = today.answered
    ? pct(today.right, today.answered) + "% correct today"
    : "No answers recorded today";
  return `
    <div class="card section">
      <h2>Study activity</h2>
      ${goalMarkup()}
      <div class="weekly">${columns.join("")}</div>
      <div class="between">
        <small>${streak()} day study streak</small>
        <small>${dailyScore}</small>
      </div>
      <div class="between">
        <small>Last 7 days: ${answered} answered</small>
        <small>${answered ? pct(right, answered) + "% correct" : "No weekly scores yet"}</small>
      </div>
      <p class="helptext">
        Counts answered, scored questions in completed sessions since this update.
        Older scores remain in attempt history.
      </p>
    </div>
  `;
}

function stat(value, label) {
  return `
    <div class="stat">
      <b>${esc(value)}</b>
      <span>${label}</span>
    </div>
  `;
}

function home() {
  const summary = progressSummary(),
    weak = weakest(summary),
    due = dueQuestions().length,
    last = state.history[0],
    answered = summary.reduce((sum, row) => sum + row.seen, 0);
  const suggestion = weak
    ? `
      <p>
        <b>Suggested focus: ${esc(weak.np)} · ${esc(TITLES[weak.np])}</b><br>
        <small>
          ${weak.accuracy}% correct on latest answers (${weak.seen} questions answered).
        </small>
      </p>
    `
    : `<p class="muted">Complete practice questions to get study recommendations.</p>`;
  const start = state.session
    ? btn("Continue saved session", "go('exam')")
    : btn("Start smart practice", "startSmart()");
  const actions = [
    tile(
      "STUDY", "Study notes", "Read explanations and review nursing concepts by subject.",
      "Open study notes", "go('review')", 3,
    ),
    tile(
      "PRACTICE", "Quick practice", "Answer a short set of questions with explanations.",
      "Start quick practice", "startSmart('quick')", 3,
    ),
    tile(
      "EXAMS", "Mock boards & exams", "Choose PNLE, NCLEX or a focused mock board.",
      "Choose an exam", "go('practice')", 3,
    ),
    tile(
      "QUESTIONS", "Question library",
      "Search topics, find unanswered questions or review bookmarks.",
      "Browse questions", "openBank()", 3,
    ),
  ];
  paint(`
    <section class="hero">
      <div>
        <div class="eyebrow">Nursing board preparation</div>
        <h1>Study with purpose.</h1>
        <p>
          Review nursing concepts, practice questions and prepare for PNLE, NCLEX and
          mock boards at your own pace.
        </p>
        <div class="flex">
          ${start}
          ${btn("Choose practice mode", "go('practice')", "secondary")}
        </div>
      </div>
      <aside>
        ${goalMarkup()}
        <div class="between" style="margin-top: 15px">
          <small>${streak()} day study streak</small>
          <small>${due} due for review</small>
        </div>
        ${due ? btn("Review due questions", "startSmart('due')", "secondary") : ""}
      </aside>
    </section>
    <div class="stats">
      ${stat(formatCount(BANK.length), "Practice questions")}
      ${stat(formatCount(NOTES.length), "Study notes")}
      ${stat(last?.total ? last.percent + "%" : "—", "Last practice score")}
    </div>
    <h2 class="section">What would you like to do?</h2>
    <div class="homeactions">${actions.join("")}</div>
    <div class="card section">
      <h2>Continue learning</h2>
      <p>${formatCount(answered)} of ${formatCount(BANK.length)} questions answered.</p>
      <div class="progress"><i style="width: ${pct(answered, BANK.length)}%"></i></div>
      ${suggestion}
      <div class="flex">
        ${btn("Practice unanswered", "openBank('unanswered')")}
        ${btn("Review missed", "openBank('missed')", "secondary")}
        ${btn("View progress", "go('history')", "secondary")}
      </div>
    </div>
    <p class="source section">
      Practice materials are not released official board questions. Some uploaded notes and
      source answer keys may be dated or imperfect.
    </p>
  `);
}

function practice() {
  const saved = state.session
    ? `
      <div class="rule">
        <b>Saved session: ${esc(state.session.title)}</b>
        <div class="flex">${btn("Continue session", "go('exam')")}</div>
      </div>
    `
    : "";
  const activities = [
    tile(
      "PERSONALIZED", "Smart practice",
      "Reviews due questions, missed answers and topics that need attention.",
      "Start smart practice", "startSmart()",
    ),
    tile(
      "SHORT SESSION", "Quick practice", "A short, untimed practice session by default.",
      "Start quick practice", "startSmart('quick')",
    ),
    tile(
      "REVIEW", "Scheduled review",
      `${dueQuestions().length} questions are due today. Review previously answered questions.`,
      "Review due questions", "startSmart('due')",
    ),
    tile(
      "PNLE", "PNLE practice", "Full 500-question or individual nursing practice subject.",
      "Choose PNLE", "go('pnle')",
    ),
    tile(
      "NCLEX", "NCLEX-RN practice", "Fixed-length 85- or 150-item exam-style practice.",
      "Choose NCLEX", "go('nclex')",
    ),
    tile(
      "MOCK", "Mock boards", "Full board-style or focused subject practice.",
      "Choose mock board", "go('mock')",
    ),
    tile(
      "QUESTIONS", "Custom practice", "Choose questions by subject, difficulty and type.",
      "Browse questions", "openBank()",
    ),
    tile(
      "MISTAKES", "Review missed", "Find questions you answered incorrectly.",
      "Review mistakes", "openBank('missed')",
    ),
    tile(
      "SAVED", "Bookmarks", "Revisit your saved questions.",
      "View bookmarks", "openBank('bookmarked')",
    ),
  ];
  paint(`
    <h1>Practice</h1>
    <p class="muted">Choose a study activity or a board-style examination.</p>
    ${saved}
    <div class="grid">${activities.join("")}</div>
  `);
}
const BACKUP_KEY = KEY + "-backup-at";
function backupTimestamp() {
  try {
    const value = Number(localStorage.getItem(BACKUP_KEY));
    return Number.isFinite(value) && value > 0 && value <= Date.now()
      ? value
      : 0;
  } catch (error) {
    return 0;
  }
}

function backupStatus() {
  const timestamp = backupTimestamp();
  const days = timestamp ? Math.floor((Date.now() - timestamp) / 86400000) : 0;
  const label = timestamp
    ? new Date(timestamp).toLocaleDateString()
    : "Not recorded";
  const remind = state.history.length && (!timestamp || days >= 7);
  const age = timestamp ? ` (${days} day${days === 1 ? "" : "s"} ago)` : "";
  const reminder = remind
    ? `<p class="helptext">Keep a recent backup in case your device clears saved progress.</p>`
    : "";
  return `
    <p class="helptext"><b>Last backup requested:</b> ${esc(label)}${age}.</p>
    ${reminder}
  `;
}

function optionsMarkup(options, selected) {
  return options.map(([value, label]) => {
    const active = String(value) === String(selected) ? "selected" : "";
    return `<option value="${esc(value)}" ${active}>${esc(label)}</option>`;
  }).join("");
}

function settings() {
  const { theme, text, goal } = state.preferences;
  const modes = [["system", "Match device"], ["light", "Light"], ["dark", "Dark"]];
  const sizes = [["normal", "Normal"], ["large", "Large"], ["extra", "Extra large"]];
  const goals = [10, 25, 50, 75, 100].map((count) => [count, `${count} questions`]);
  const saveMessage = persist
    ? "Progress is saved on this device. Keep a backup for safekeeping."
    : "Automatic saving is unavailable or still being checked. Keep a backup.";
  paint(`
    <h1>Settings</h1>
    <p class="muted">Make NurseLyt comfortable for your study routine.</p>
    <div class="settingsgrid">
      <section class="card appearance-card">
        <h2>Appearance</h2>
        <p class="helptext">Make the reviewer comfortable for your eyes.</p>
        <div class="appearance-controls">
          <label class="settingrow">
            Mode
            <select
              id="appearancemode"
              aria-label="Appearance mode"
              onchange="setPref('theme', this.value)"
            >
              ${optionsMarkup(modes, theme)}
            </select>
          </label>
          <label class="settingrow">
            Text size
            <select
              id="appearancetext"
              aria-label="Text size"
              onchange="setPref('text', this.value)"
            >
              ${optionsMarkup(sizes, text)}
            </select>
          </label>
        </div>
        ${presetMarkup()}
      </section>
      <div class="settings-columns">
        <div class="settings-column">
          <section class="card">
            <h2>Study goal</h2>
            <label class="settingrow">
              Questions per day
              <select aria-label="Daily study goal" onchange="setPref('goal', this.value)">
                ${optionsMarkup(goals, goal)}
              </select>
            </label>
            <p class="helptext">
              Your goal counts answered questions in completed sessions.
            </p>
          </section>
          <section class="card reset-card">
            <h2>Reset study progress</h2>
            <p>
              Start fresh by clearing your study history, bookmarks and saved session.
              Your study materials and appearance stay the same.
            </p>
            ${btn("Reset all progress", "resetProgressDialog()", "reset-entry")}
          </section>
        </div>
        <div class="settings-column">
          <section class="card">
            <h2>Progress backup</h2>
            <p>
              Save a backup before changing devices or clearing browser data.
              Restoring a backup replaces current progress.
            </p>
            <div id="backup-status">${backupStatus()}</div>
            <div class="flex">
              ${btn("Download backup", "exportProgress()")}
              ${btn("Restore backup", "restoreDialog()", "secondary")}
            </div>
            <p class="helptext">${saveMessage}</p>
          </section>
          <section class="card">
            <h2>About NurseLyt</h2>
            <p>Version details, study guidance and references.</p>
            ${btn("About & references", "go('about')", "secondary")}
            <details>
              <summary>Advanced question bank tools</summary>
              <p class="helptext">
                Optional tools for managing authorized question banks.
                No additional files are needed to study.
              </p>
              <div class="flex">
                ${btn("Import questions", "importDialog()", "secondary")}
                ${btn("Export questions", "exportBank()", "secondary")}
              </div>
            </details>
          </section>
        </div>
      </div>
    </div>
  `);
}

function about() {
  const references = [
    link("Open RN Nursing Fundamentals", "https://www.ncbi.nlm.nih.gov/books/NBK610815/"),
    link("CDC Infection Control", "https://www.cdc.gov/infection-control/hcp/core-practices/"),
    link("AHRQ Teach-back", "https://www.ahrq.gov/patient-safety/reports/engage/teachback.html"),
    link("NCSBN NCLEX test plans", SOURCES.nclex),
    link("Philippine Nursing Act", SOURCES.law),
  ];
  paint(`
    <h1>About NurseLyt</h1>
    <div class="card">
      <h2>Version ${window.BRAppRelease}</h2>
      <p>NurseLyt is an independent nursing reviewer for PNLE, NCLEX and mock board preparation.</p>
      <p>
        Search ${topicData().topics.length} topics across ${NOTES.length} study notes and practice
        with ${formatCount(BASE.length)} built-in questions. Each topic collects its notes
        from all relevant subjects. Difficulty labels are estimates.
      </p>
      <div class="notice">
        Practice materials are not released official board questions. Some uploaded notes and
        source answer keys may be dated or imperfect. New and existing content has not undergone
        independent nursing-educator review. Verify clinical information against authoritative
        sources. Questions with known concerns are flagged and excluded from all new
        scored practice.
      </div>
      <h3>Suggested references</h3>
      <p>${references.join(" · ")}</p>
      <h3>How progress works</h3>
      <p>
        Smart practice selects due and missed questions, then questions from your weakest
        subject and unanswered questions. Review intervals are simple rules (1, 3, 7, 14 or
        30 days), not clinically validated predictions. Timing continues when a timed exam
        is closed. Device storage and external links depend on your viewer.
      </p>
      <h3>Compatibility</h3>
      <p>
        Open the hosted reviewer in Safari or Chrome. After offline preparation completes,
        built-in materials work without internet. Keep a progress backup in case this device
        clears browser storage.
      </p>
    </div>
  `);
}

function resetProgressDialog() {
  $("#dialogbody").innerHTML = `
    <h2>Reset all study progress?</h2>
    <p>
      This deletes your exam history, saved exam, bookmarks, missed questions,
      completed study notes, study activity, streaks and scheduled reviews on this device.
    </p>
    <p>
      Your question bank, imported questions, color preset, text size and daily goal
      will stay unchanged.
    </p>
    <p><b>This cannot be undone without a backup.</b></p>
    <div class="flex">
      ${btn("Cancel", "dlg.close()", "secondary")}
      ${btn("Download backup", "exportProgress()", "secondary")}
    </div>
    <label class="reset-confirm">
      <input
        id="resetconfirm"
        type="checkbox"
        onchange="$('#resetcommit').disabled = !this.checked"
      >
      I understand that my study progress will be deleted.
    </label>
    <button
      type="button"
      class="btn danger"
      id="resetcommit"
      disabled
      onclick="resetStudyProgress()"
    >
      Reset all progress
    </button>
  `;
  openDialog();
}

async function resetStudyProgress() {
  if (!$("#resetconfirm") || !$("#resetconfirm").checked) return;
  clearInterval(timer);
  timer = null;
  Object.assign(state, {
    session: null,
    history: [],
    bookmarks: {},
    mastered: {},
    missed: {},
    itemStats: {},
    statsMigrated: true,
    daily: {},
    reviewPlan: {},
  });
  save();
  dlg.close();
  settings();
  await window.BRStorage.flush();
  if (window.BRStorage.conflicted) return;
  toast(
    persist
      ? "All study progress has been reset."
      : "Progress reset for this session only. Permanent storage is unavailable.",
  );
}

function restoreDialog() {
  $("#dialogbody").innerHTML = `
    <h2>Restore progress</h2>
    <p>
      Choose a NurseLyt progress backup. Restoring replaces current progress, bookmarks,
      imported questions and any saved session.
    </p>
    <input
      class="restorearea"
      id="restorefile"
      type="file"
      aria-label="Progress backup"
      accept=".json,application/json"
    >
    <div class="flex">
      ${btn("Restore", "restoreProgress()")}
      ${btn("Cancel", "dlg.close()", "secondary")}
    </div>
    <p id="restorestatus" role="status" class="source"></p>
  `;
  openDialog();
}

function validQuestion(question) {
  if (!question) return false;
  const { np, q, options, answers, rationale } = question;
  const hasText = (value) => typeof value === "string" && value.trim().length > 0;
  return (
    (NPS.includes(np) || np === "NCLEX") &&
    hasText(q) &&
    hasText(rationale) &&
    Array.isArray(options) &&
    options.length >= 2 &&
    options.length <= 10 &&
    options.every(hasText) &&
    new Set(options.map(norm)).size === options.length &&
    Array.isArray(answers) &&
    answers.length > 0 &&
    new Set(answers).size === answers.length &&
    answers.every((index) => Number.isInteger(index) && index >= 0 && index < options.length)
  );
}

function validProgress(x, local = false) {
  if (
    !x ||
    typeof x !== "object" ||
    Array.isArray(x) ||
    !Array.isArray(x.history) ||
    x.history.length > 25 ||
    (x.imports != null && !Array.isArray(x.imports))
  )
    throw Error("This is not a supported NurseLyt progress backup.");
  const imports = Array.isArray(x.imports) ? x.imports : [];
  const ids = new Map(BASE.map((q) => [q.id, q]));
  for (const q of imports) {
    if (
      !q ||
      typeof q.id !== "string" ||
      !/^IMP[0-9_]+$/.test(q.id) ||
      ids.has(q.id) ||
      !validQuestion(q) ||
      typeof q.warning !== "string" ||
      !q.warning.trim() ||
      ["topic", "context", "referenceUrl", "reference", "difficulty", "kind", "source"].some(
        (key) => q[key] != null && typeof q[key] !== "string",
      )
    )
      throw Error("Invalid imported question in backup.");
    ids.set(q.id, q);
  }
  const validItem = (it) => {
    const q = ids.get(it?.id);
    return (
      q &&
      (it.revision === undefined || it.revision === q.revision) &&
      Array.isArray(it.order) &&
      it.order.length === q.options.length &&
      new Set(it.order).size === it.order.length &&
      it.order.every(
        (a) => Number.isInteger(a) && a >= 0 && a < q.options.length,
      ) &&
      Array.isArray(it.selected) &&
      new Set(it.selected).size === it.selected.length &&
      it.selected.every(
        (a) => Number.isInteger(a) && a >= 0 && a < q.options.length,
      )
    );
  };
  const validSections = (sections, legacy = false) =>
    Array.isArray(sections) &&
    sections.length > 0 &&
    sections.length <= 5 &&
    sections.every(
      (sec) =>
        sec &&
        Array.isArray(sec.items) &&
        sec.items.length > 0 &&
        (legacy || typeof sec.name === "string") &&
        sec.items.length <= Math.max(10000, ids.size) &&
        sec.items.every(validItem),
    );
  const validScore = (score) =>
    Number.isSafeInteger(score.total) &&
    Number.isSafeInteger(score.right) &&
    score.right >= 0 &&
    score.right <= score.total &&
    Number.isFinite(score.percent) &&
    score.percent >= 0 &&
    score.percent <= 100;
  const attemptIds = new Set();
  for (const record of x.history) {
    // Early local history can have item lists without report metadata.
    const legacy = local && record?.id == null;
    if (legacy && validSections(record?.sections, true)) {
      const scores = ["right", "total", "percent"];
      if (scores.every((key) => record[key] == null || Number.isFinite(record[key]))) continue;
    }
    if (
      !record ||
      !(typeof record.id === "string" || Number.isSafeInteger(record.id)) ||
      !/^\d+$/.test(String(record.id)) ||
      attemptIds.has(String(record.id)) ||
      !validSections(record.sections) ||
      typeof record.title !== "string" ||
      (record.date != null && !Number.isFinite(new Date(record.date).getTime())) ||
      !validScore(record) ||
      !record.sections.every(validScore)
    ) {
      throw Error("The backup contains an unsupported attempt.");
    }
    attemptIds.add(String(record.id));
  }
  if (
    x.session &&
    (!validSections(x.session.sections) ||
      !Number.isInteger(x.session.sec) ||
      !x.session.sections[x.session.sec] ||
      !Number.isInteger(x.session.pos) ||
      !x.session.sections[x.session.sec].items[x.session.pos] ||
      !["instant", "end"].includes(x.session.mode) ||
      typeof x.session.title !== "string" ||
      (x.session.started != null && !Number.isFinite(x.session.started)) ||
      (x.session.break && x.session.sec + 1 >= x.session.sections.length) ||
      (x.session.timed &&
        x.session.sections
          .slice(x.session.sec + 1)
          .some(
            (sec) =>
              !Number.isFinite(sec.minutes) ||
              sec.minutes <= 0 ||
              (sec.deadline != null && !Number.isFinite(sec.deadline)),
          )) ||
      (x.session.timed &&
        !Number.isFinite(x.session.sections[x.session.sec].deadline) &&
        !x.session.break))
  )
    throw Error("The saved examination is not valid.");
  const cleanMap = (value, fn) => {
    const out = Object.create(null);
    if (value && typeof value === "object" && !Array.isArray(value))
      for (const [k, v] of Object.entries(value))
        if (ids.has(k) && fn(v)) out[k] = v;
    return out;
  };
  const prefs = x.preferences || {};
  const daily = Object.create(null);
  for (const [k, v] of Object.entries(x.daily || {}))
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(k) &&
      v &&
      Number.isInteger(v.answered) &&
      v.answered >= 0 &&
      Number.isInteger(v.right) &&
      v.right >= 0 &&
      v.right <= v.answered
    )
      daily[k] = { answered: v.answered, right: v.right };
  return {
    session: x.session || null,
    history: x.history.map((record) =>
      record.id == null ? record : { ...record, id: String(record.id) },
    ),
    imports,
    bookmarks: cleanMap(x.bookmarks, (v) => v === true),
    missed: cleanMap(x.missed, (v) => Number.isFinite(v) && v > 0),
    mastered: Object.fromEntries(
      Object.entries(x.mastered || {}).filter(
        ([k, v]) => notesById.has(k) && v === true,
      ),
    ),
    itemStats: cleanMap(
      x.itemStats,
      (v) =>
        v &&
        Number.isInteger(v.attempts) &&
        v.attempts > 0 &&
        Number.isInteger(v.right) &&
        v.right >= 0 &&
        v.right <= v.attempts &&
        typeof v.lastCorrect === "boolean",
    ),
    statsMigrated: !!x.statsMigrated,
    preferences: {
      preset: presetOf(prefs.preset).id,
      theme: ["system", "light", "dark"].includes(prefs.theme)
        ? prefs.theme
        : "system",
      text: ["normal", "large", "extra"].includes(prefs.text)
        ? prefs.text
        : "normal",
      goal: [10, 25, 50, 75, 100].includes(prefs.goal) ? prefs.goal : 25,
    },
    daily,
    reviewPlan: cleanMap(
      x.reviewPlan,
      (v) =>
        v &&
        Number.isInteger(v.level) &&
        v.level >= 0 &&
        v.level <= 4 &&
        typeof v.due === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(v.due),
    ),
  };
}

function applyBackup(restored) {
  state = restored;
  damagedSave = false;
  rebuildBank();
  prepareProgress();
  applyPreferences();
  save();
}

function readTextFile(file) {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

async function restoreProgress() {
  const f = $("#restorefile").files[0],
    status = $("#restorestatus");
  if (!f) {
    status.textContent = "Choose a backup file.";
    return;
  }
  if (f.size > 20 * 1024 * 1024) {
    status.textContent = "Backup must be smaller than 20 MB.";
    return;
  }
  try {
    const raw = await readTextFile(f);
    if (
      !dlg.hasAttribute("open") ||
      !status.isConnected ||
      $("#restorefile").files[0] !== f
    )
      return;
    const restored = validProgress(JSON.parse(raw));
    if (!confirm("Replace your current study progress with this backup?"))
      return;
    applyBackup(restored);
    dlg.close();
    go("home");
    await window.BRStorage.flush();
    if (window.BRStorage.conflicted) return;
    toast(
      persist
        ? "Progress restored."
        : "Progress restored for this session only.",
    );
  } catch (e) {
    status.textContent = e.message || "Unable to restore this backup.";
  }
}

function review() {
  const totals = progressSummary();
  const subjects = NPS.map((np) => {
    const notes = NOTES.filter((note) => note.np === np).length;
    const questions = totals.find((row) => row.np === np).total;
    return tile(
      np, TITLES[np], `${notes} notes · ${questions} practice questions`,
      "Review subject", `reviewSubject('${np}')`,
    );
  });
  const extras = [
    tile(
      "ONLINE", "More practice exams",
      "37 online practice sets with answers. Opens RNpedia in a new tab.",
      "Browse all sets", "go('catalog')",
    ),
    tile(
      "REVIEW", "All study notes", "Browse individual notes and mark your progress.",
      "View all notes", "go('notes')",
    ),
    tile(
      "DRILL", "All practice questions", "Filter by subject or question type.",
      "Open test bank", "go('bank')",
    ),
  ];
  paint(`
    <div class="eyebrow">Study center</div>
    <h1>Study notes</h1>
    <div class="library-entry">
      <div>
        <h2>Topic library</h2>
        <p>Find a topic by name, abbreviation or keyword.</p>
      </div>
      ${btn("Browse topics", "go('topics')")}
    </div>
    <div class="grid">
      ${subjects.join("")}
      ${extras.join("")}
    </div>
    <div class="section">${rulePN()}</div>
  `);
}

function reviewSubject(n) {
  notesview = { q: "", np: n, p: 0 };
  go("notes");
}

function pnle() {
  const subjects = NPS.map((np) =>
    tile(np, TITLES[np], "100 items · 120 minutes", "Configure", `setup('subject','${np}')`, 3),
  );
  paint(`
    <div class="eyebrow">Philippine Nurse Licensure Examination</div>
    <h1>PNLE practice</h1>
    <p class="muted">
      Five 100-item subjects. A full practice attempt has five separately timed 120-minute
      blocks. Based on the current subject structure; not an exact official item distribution.
    </p>
    ${rulePN()}
    <div class="card between">
      <div>
        <h2>Full 500-item simulation</h2>
        <p>NP I → NP V · 100 items each · 10 hours of test time, with a break between sections.</p>
      </div>
      ${btn("Configure exam", "setup('full')")}
    </div>
    <h2 class="section">Single-subject exam</h2>
    <div class="grid">${subjects.join("")}</div>
  `);
}

function mock() {
  const count = sourcePool("CHN 2026 mock PDF").length;
  const exams = [
    tile(
      `DEDICATED · ${count} ITEMS`, "Community Health Nursing mock",
      `${count} questions on community health. Flagged items are excluded from scoring.`,
      "Configure", "setup('exact')",
    ),
    tile(
      "FULL · 500 ITEMS", "Comprehensive mock",
      "Randomized questions across all five nursing practice subjects.",
      "Configure", "setup('mockfull')",
    ),
    tile(
      "CUSTOM", "Focused mock", "Choose NP I–V and the desired number of items.",
      "Configure", "setup('custom')",
    ),
  ];
  paint(`
    <div class="eyebrow">Exam rehearsal</div>
    <h1>Mock board</h1>
    <p class="muted">Select a dedicated exam or a randomized practice simulation.</p>
    <div class="grid">${exams.join("")}</div>
    ${rulePN()}
  `);
}

function nclex() {
  const exams = [
    tile(
      "RN · 85 ITEMS", "Minimum-length practice",
      "85 questions, including 18 clinical judgment case questions and 15 simulated " +
        "unscored questions.",
      "Configure", "setup('rn85')",
    ),
    tile(
      "RN · 150 ITEMS", "Maximum-length practice",
      "150 questions, five-hour timer and no backtracking in exam mode.",
      "Configure", "setup('rn150')",
    ),
    tile(
      "RN · REFERENCE REVIEW", "Ethics and management of care",
      "These source questions are flagged for review and are not scored. Read the questions " +
        "and their warnings in the library.",
      "Review questions", "openBank('ethics-source','NCLEX')",
    ),
    tile(
      "PN · EXAM GUIDE", "NCLEX-PN",
      "For practical and vocational nursing. Official test plan; no practice exam in this version.",
      "View official plan", "window.open(SOURCES.nclex,'_blank','noopener')",
    ),
  ];
  paint(`
    <div class="eyebrow">National Council Licensure Examination</div>
    <h1>NCLEX practice</h1>
    <p class="muted">
      Practice clinical judgment and entry-level registered nursing. PNLE and NCLEX share
      nursing concepts, but have different blueprints and scoring.
    </p>
    ${ruleNC()}
    <div class="grid">${exams.join("")}</div>
    <div class="notice">
      These practice exams cover shared nursing concepts and simplified clinical judgment
      cases. They do not reproduce official NCLEX adaptive scoring or every question format.
    </div>
  `);
}

function eligible(n) {
  return BANK.filter(
    (q) => q.np === n && !q.warning && q.source !== "CHN 2026 mock PDF",
  );
}

function weighted(pool, n) {
  let core = shuffle(pool.filter((q) => q.kind !== "concept recall")),
    rec = shuffle(pool.filter((q) => q.kind === "concept recall"));
  return shuffle([...core, ...rec].slice(0, n));
}

function makeItem(q) {
  let order = q.options.map((_, i) => i);
  // Built-in options were audited for positional references. Imported questions
  // stay in the reference library until reviewed; explicit fixedOrder is honored.
  if (!q.fixedOrder) order = shuffle(order);
  return {
    id: q.id,
    ...(q.revision && { revision: q.revision }),
    order,
    selected: [],
    locked: false,
    flag: false,
    unscored: false,
  };
}

function sourcePool(source) {
  return BANK.filter((q) => q.source === source && !q.warning);
}

const DRILLS = ["drill", "smart", "quick", "due"];

function subjectOptions(selected) {
  return optionsMarkup(NPS.map((np) => [np, np + " · " + TITLES[np]]), selected);
}

function setupChoice(name, value, label, checked) {
  const selected = checked ? "checked" : "";
  return `
    <label class="choice">
      <input type="radio" name="${name}" value="${value}" ${selected}>${label}
    </label>
  `;
}

function setupOptions(type, max) {
  const variable = type === "custom" || DRILLS.includes(type);
  if (!variable && type !== "exact" && type !== "rnsource") return "";
  const count = Math.min(type === "quick" ? 10 : state.preferences.goal, max);
  const subject = type === "custom"
    ? `
      <label>
        Subject
        <select id="setnp" onchange="updateCustomLimit()">
          ${subjectOptions("NP1")}
        </select>
      </label>
    `
    : "";
  const quantity = variable
    ? `
      <p>
        <label>
          Items
          <input id="setnum" type="number" min="1" max="${max}" value="${count}">
        </label>
      </p>
    `
    : "";
  return `
    <p id="setup-count" class="helptext">
      ${formatCount(max)} questions available for scored practice.
    </p>
    ${subject}
    ${quantity}
  `;
}

function setup(type, np = "NP1", ids = null) {
  if (ids)
    ids = [...new Set(ids)].filter((id) => map.has(id) && !map.get(id).warning);
  if (ids && !ids.length) {
    toast(
      "No questions are available for scored practice. " +
        "Flagged questions can be reviewed in the library.",
    );
    return;
  }
  if (type === "rnsource" && !sourcePool("NCLEX-RN PDF").length) {
    openBank("ethics-source", "NCLEX");
    return;
  }
  if (type === "exact" && !sourcePool("CHN 2026 mock PDF").length) {
    toast("This mock is unavailable while its questions are under review.");
    return;
  }
  if (state.session) {
    if (
      !confirm(
        "You have a saved session. Starting a new one will replace it. Continue?",
      )
    )
      return;
  }
  let titles = {
    full: "PNLE full simulation",
    mockfull: "Comprehensive mock board",
    subject: `${np} practice exam`,
    exact: "Community Health Nursing mock",
    custom: "Custom subject mock",
    rn85: "NCLEX-RN 85-item practice",
    rn150: "NCLEX-RN 150-item practice",
    rnsource: "NCLEX-RN ethics and management review",
    drill: "Practice questions",
    smart: "Smart practice",
    quick: "Quick practice",
    due: "Review due questions",
  };
  const isDrill = DRILLS.includes(type);
  const max = ids?.length ?? (
    type === "exact" ? sourcePool("CHN 2026 mock PDF").length :
    type === "rnsource" ? sourcePool("NCLEX-RN PDF").length :
    type === "custom" ? eligible(np).length : 0
  );
  const title = titles[type] || "Practice";
  const disclaimer = type.startsWith("rn")
    ? "NCLEX practice does not produce an official pass/fail decision."
    : "Full exam results apply the 75% / 60% practice thresholds only.";
  $("#dialogbody").innerHTML = `
    <div class="eyebrow">Exam setup</div>
    <h2>${esc(title)}</h2>
    <p class="muted">Choose how you want to practice.</p>
    ${setupOptions(type, max)}
    <fieldset>
      <legend>When should answers be revealed?</legend>
      ${setupChoice("feedback", "end", "After the exam", !isDrill)}
      ${setupChoice("feedback", "instant", "After each question", isDrill)}
    </fieldset>
    <fieldset>
      <legend>Timer</legend>
      ${setupChoice("timing", "timed", "Timed practice", !isDrill)}
      ${setupChoice("timing", "none", "No time limit", isDrill)}
    </fieldset>
    <p class="source">${disclaimer} Practice scores are for study only.</p>
    <div class="flex">
      ${btn("Start attempt", "startConfigured()")}
      ${btn("Cancel", "dlg.close()", "secondary")}
    </div>
  `;
  setup.config = { type, np, ids, title };
  openDialog();
}

function updateCustomLimit() {
  const max = eligible($("#setnp").value).length;
  const input = $("#setnum");
  input.max = max;
  input.value = clampNum(input.value, max);
  $("#setup-count").textContent =
    `${formatCount(max)} questions available for scored practice.`;
}

function startConfigured() {
  if (!setup.config) return;
  let { type, np, ids, title } = setup.config;
  let mode = $("input[name=feedback]:checked").value,
    timed = $("input[name=timing]:checked").value === "timed";
  let sections = [];
  const add = (n, qs, min) =>
    sections.push({
      name: n,
      items: qs.filter((q) => q && !q.warning).map(makeItem),
      minutes: min,
      deadline: null,
      finished: false,
    });
  if (["full", "mockfull"].includes(type))
    NPS.forEach((n) => add(n, weighted(eligible(n), 100), 120));
  else if (type === "subject") add(np, weighted(eligible(np), 100), 120);
  else if (type === "exact") {
    const pool = sourcePool("CHN 2026 mock PDF");
    add("NP1", shuffle(pool), Math.ceil(pool.length * 1.2));
  } else if (type === "custom") {
    np = $("#setnp").value;
    const pool = eligible(np);
    const count = clampNum($("#setnum").value, pool.length);
    add(np, weighted(pool, count), Math.ceil(count * 1.2));
    title = `${np} custom mock`;
  } else if (DRILLS.includes(type)) {
    let pool = (ids || [])
        .map((id) => map.get(id))
        .filter((q) => q && !q.warning),
      n = clampNum($("#setnum").value, pool.length);
    add(
      "Practice",
      (type === "smart" || type === "due" ? pool : shuffle(pool)).slice(0, n),
      Math.ceil(n * 1.2),
    );
  } else if (type === "rnsource") {
    add("NCLEX", shuffle(sourcePool("NCLEX-RN PDF")), 20);
  } else {
    let n = type === "rn85" ? 85 : 150;
    let caseQs = BANK.filter((q) => q.kind === "NGN case" && !q.warning);
    let pool = BANK.filter(
      (q) =>
        !q.warning &&
        q.kind !== "concept recall" &&
        q.kind !== "NGN case" &&
        ((["NP2", "NP3", "NP4", "NP5"].includes(q.np) &&
          !/Philippin|Republic Act|RA \d|DOH|barangay|PNLE|Maglaya/i.test(
            q.q + " " + q.rationale + " " + q.options.join(" "),
          )) ||
          (q.np === "NCLEX" && /^V1[34]Q/.test(q.id)) ||
          q.source === "NCLEX-RN PDF"),
    );
    const stand = shuffle(pool).slice(0, n - 18);
    const cases = new Map();
    for (const question of caseQs) {
      if (!cases.has(question.topic)) cases.set(question.topic, []);
      cases.get(question.topic).push(question);
    }
    const groups = shuffle([...cases.values()]).filter((group) => group.length === 6);
    if (groups.length < 3 || stand.length < n - 18) {
      toast("Not enough eligible items for this exam.");
      return;
    }
    let all = [],
      parts = [...stand];
    for (let i = 0; i < 3; i++) {
      let k = Math.floor(parts.length / (4 - i));
      all.push(...parts.splice(0, k), ...groups[i]);
    }
    all.push(...parts);
    add("NCLEX", all, 300);
    let eligibleUn = shuffle(
      sections[0].items.filter((x) => map.get(x.id).kind !== "NGN case"),
    ).slice(0, 15);
    eligibleUn.forEach((x) => (x.unscored = true));
  }
  if (!sections.length || sections.some((s) => !s.items.length)) {
    toast("No items match this selection.");
    return;
  }
  setup.config = null;
  state.session = {
    title,
    type,
    mode,
    timed,
    sec: 0,
    pos: 0,
    sections,
    started: Date.now(),
  };
  activateSection();
  dlg.close();
  go("exam");
}

function clampNum(v, max) {
  return Math.min(max, Math.max(1, Math.floor(Number(v) || 1)));
}

function activateSection() {
  let s = state.session,
    sec = s.sections[s.sec];
  if (s.timed && !sec.deadline) sec.deadline = Date.now() + sec.minutes * 60000;
  save();
}

function get() {
  let s = state.session,
    sec = s.sections[s.sec],
    it = sec.items[s.pos],
    q = questionForItem(it);
  return { s, sec, it, q };
}

function isStrict(s) {
  return ["rn85", "rn150"].includes(s.type) && s.mode === "end";
}

function same(a, b) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function correct(it) {
  return same(it.selected, questionForItem(it).answers);
}

function refreshQuestion(showFeedback = false) {
  const y = window.scrollY;
  const active = document.activeElement,
    action = active && active.getAttribute("onclick");
  const keyboard = active && active.matches && active.matches(":focus-visible");
  renderQuestion();
  if (keyboard && action) {
    const button = [...$("#question").querySelectorAll("button[onclick]")].find(
      (b) => b.getAttribute("onclick") === action && !b.disabled,
    );
    if (button)
      try {
        button.focus({ preventScroll: true });
      } catch (e) {
        button.focus();
      }
  }
  const feedbackEl = showFeedback ? $(".examgrid .rationale") : null;
  scrollAfterRender(y, feedbackEl);
}

function paletteLabel(item, index) {
  const status = item.selected.length ? "answered" : "unanswered";
  return `Question ${index + 1}, ${status}${item.flag ? ", flagged" : ""}`;
}

function paletteButton(item, index, current, strict) {
  const classes = [
    item.selected.length ? "done" : "",
    item.flag ? "flag" : "",
    current ? "current" : "",
  ];
  return `
    <button
      class="${classes.join(" ")}"
      ${strict ? "disabled" : ""}
      onclick="jump(${index})"
      aria-label="${paletteLabel(item, index)}"
      ${current ? 'aria-current="step"' : ""}
    >
      ${index + 1}
    </button>
  `;
}

function exam() {
  if (!state.session) {
    go("home");
    return;
  }
  let s = state.session;
  if (s.break) {
    showBreak();
    return;
  }
  excludeFlaggedFromSession(s);
  const { sec, q } = get();
  if (!q) {
    toast("Question unavailable.");
    go("home");
    return;
  }
  const strict = isStrict(s);
  const buttons = sec.items.map((item, i) => paletteButton(item, i, s.pos === i, strict));
  const title = TITLES[sec.name] ? " · " + esc(TITLES[sec.name]) : "";
  const guide = strict
    ? "Forward-only · answered items are locked."
    : "Olive = answered · outline = flagged.";
  const timing = s.timed
    ? "Timer continues while you are away or the page is closed."
    : "No time limit.";
  paint(`
    <div class="examhead">
      <div class="between">
        <div>
          <div class="eyebrow">
            ${esc(s.title)} · Section ${s.sec + 1}/${s.sections.length}
          </div>
          <h1 class="exam-title">${esc(sec.name)}${title}</h1>
        </div>
        <span id="clock" class="timer" aria-live="off">${s.timed ? "--:--" : "Untimed"}</span>
      </div>
      <div class="between">
        <small>Question <span id="position"></span> of ${sec.items.length}</small>
        <small id="answered"></small>
      </div>
      <div class="progress"><i id="completion"></i></div>
    </div>
    <div class="examgrid">
      <section class="card" id="question" aria-labelledby="question-stem"></section>
      <aside class="card questionnav">
        <details ${!strict && window.innerWidth > 900 ? "open" : ""}>
          <summary>Question list</summary>
          <p class="source">${guide}</p>
          <div class="palette">${buttons.join("")}</div>
        </details>
        <div class="flex" style="margin-top: 16px">
          ${btn("Submit section", "finishAsk()", "secondary")}
          ${btn("Save & exit", "saveAndExit()", "ghost")}
        </div>
        <p class="source" style="margin-top: 12px">
          ${timing} <span id="save-state" role="status"></span>
        </p>
      </aside>
    </div>
  `);
  renderQuestion();
  clearInterval(timer);
  if (s.timed) {
    timer = setInterval(tick, 1000);
    tick();
  }
}

// Keep the section controls, countdown and question list mounted during practice.
function renderQuestion() {
  const { s, sec, it, q } = get();
  const revealed = s.mode === "instant" && it.locked;
  const strict = isStrict(s);
  const answered = sec.items.reduce((total, item) => total + (item.selected.length ? 1 : 0), 0);
  paintRevision++;
  $("#position").textContent = s.pos + 1;
  $("#answered").textContent = `${answered} answered`;
  $("#completion").style.width = pct(answered, sec.items.length) + "%";
  const palette = $(".palette");
  const previous = palette.querySelector(".current");
  previous?.classList.remove("current");
  previous?.removeAttribute("aria-current");
  const button = palette.children[s.pos];
  button.classList.add("current");
  button.classList.toggle("done", it.selected.length > 0);
  button.classList.toggle("flag", !!it.flag);
  button.setAttribute("aria-label", paletteLabel(it, s.pos));
  button.setAttribute("aria-current", "step");
  const showConfidence = s.mode === "instant" && !it.locked && it.selected.length;
  const choices = it.order.map((option, i) => optionButton(q, it, option, i, revealed));
  const label = q.kind === "concept recall" ? "Concept recall"
    : q.answers.length > 1 ? "Select all that apply"
    : q.kind === "NGN case" ? "Clinical judgment"
    : "Single best answer";
  const situation = q.context
    ? `<div class="case"><b>Situation</b><br>${esc(q.context)}</div>`
    : "";
  const warning = q.warning
    ? `<div class="notice" role="note"><b>Not scored:</b> ${esc(studentWarning(q.warning))}</div>`
    : "";
  const bookmarked = state.bookmarks[canonical(q.id)];
  $("#question").innerHTML = `
    <div class="between">
      <span class="tag">${label}</span>
      <div class="flex">
        ${btn(it.flag ? "Flagged" : "Flag", "flag()", "ghost")}
        ${btn(bookmarked ? "Saved" : "Bookmark", "bookmarkCurrent()", "ghost")}
      </div>
    </div>
    ${situation}
    ${warning}
    <div class="stem" id="question-stem">${esc(q.q)}</div>
    <div role="group" aria-labelledby="question-stem">
      ${choices.join("")}
    </div>
    ${showConfidence ? confidenceMarkup(it) : ""}
    ${revealed ? feedback(q, it) : ""}
    ${questionControls(s, sec, it, strict, revealed)}
  `;
}

function optionButton(question, item, option, index, revealed) {
  const selected = item.selected.includes(option);
  const classes = ["option"];
  if (selected) classes.push("selected");
  if (revealed) {
    if (question.answers.includes(option)) classes.push("correct");
    else if (selected) classes.push("wrong");
  }
  return `
    <button
      class="${classes.join(" ")}"
      aria-pressed="${selected}"
      ${item.locked ? "disabled" : ""}
      onclick="choose(${option})"
    >
      <span class="letter">${String.fromCharCode(65 + index)}</span>
      <span>${esc(question.options[option])}</span>
    </button>
  `;
}

function questionControls(session, section, item, strict, revealed) {
  const previous = strict
    ? `<span class="source">No backtracking in NCLEX exam mode.</span>`
    : `
      <button class="btn secondary" onclick="move(-1)" ${session.pos === 0 ? "disabled" : ""}>
        Previous
      </button>
    `;
  const check = session.mode === "instant" && !item.locked;
  const disabled = (check || strict) && !item.selected.length;
  const last = session.pos === section.items.length - 1;
  const message = revealed ? "Review the explanation above."
    : session.mode === "end" ? "Answer feedback hidden until completion."
    : "Answer feedback available after submission.";
  return `
    <div class="footnav">
      ${previous}
      <button
        class="btn"
        onclick="${check ? "checkAnswer()" : "next()"}"
        ${disabled ? "disabled" : ""}
      >
        ${check ? "Check answer" : last ? "Finish section" : "Next question"}
      </button>
    </div>
    <p class="source" style="margin-top: 12px">${message}</p>
  `;
}

function studentWarning(w) {
  return String(w || "")
    .replace(/Source item may use/g, "This question may use")
    .replace(/Source wording may be/g, "This question may be")
    .replace(
      /Source key, not independently validated\./g,
      "This answer has not been independently validated.",
    )
    .replace(
      /source answer is retained only for comparison/g,
      "the listed answer is for comparison only",
    )
    .replace(
      /User-imported answer key; not independently validated\./g,
      "This answer has not been independently validated.",
    );
}

function feedback(q, it, right = correct(it)) {
  const referenceOnly = !!q.warning && !!it.unscored;
  const color = referenceOnly ? "" : right ? "righttext" : "wrongtext";
  const verdict = referenceOnly ? "Reference only · not scored" : right ? "Correct" : "Incorrect";
  const answer = q.answers.map((index) => q.options[index]).join(" · ");
  const label = q.warning ? "Source answer (under review):" : "Answer:";
  return `
    <div class="rationale">
      <b class="${color}">${verdict}</b>
      <p><b>${label}</b> ${esc(answer)}</p>
      <p>${esc(q.rationale)}</p>
      ${q.warning ? `<div class="notice">${esc(studentWarning(q.warning))}</div>` : ""}
      <span class="source">Study feedback</span>
      ${sourceInfo(q)}
    </div>
  `;
}

function timeExpired() {
  const s = state.session;
  if (!s || page !== "exam" || s.break) return true;
  if (!s.timed || Date.now() < s.sections[s.sec].deadline) return false;
  toast("Time expired. Section submitted.");
  finishSection();
  return true;
}

function tick() {
  if (timeExpired()) return;
  const { sec } = get();
  let rem = Math.max(0, Math.ceil((sec.deadline - Date.now()) / 1000));
  let c = $("#clock");
  if (c)
    c.textContent = [
      Math.floor(rem / 3600),
      Math.floor(rem / 60) % 60,
      rem % 60,
    ]
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
}

function choose(o) {
  if (timeExpired()) return;
  let { it, q } = get();
  if (it.locked) return;
  if (q.answers.length > 1) {
    it.selected = it.selected.includes(o)
      ? it.selected.filter((x) => x !== o)
      : [...it.selected, o];
  } else it.selected = [o];
  save();
  refreshQuestion();
}

function checkAnswer() {
  if (timeExpired()) return;
  let { it } = get();
  if (!it.selected.length) return;
  it.locked = true;
  save();
  refreshQuestion(true);
}

function flag() {
  if (timeExpired()) return;
  let { it } = get();
  it.flag = !it.flag;
  save();
  refreshQuestion();
}

function bookmarkCurrent() {
  if (timeExpired()) return;
  let { q } = get();
  toggleBookmark(q.id);
  refreshQuestion();
}

function toggleBookmark(id) {
  id = canonical(id);
  if (state.bookmarks[id]) delete state.bookmarks[id];
  else state.bookmarks[id] = true;
  save();
}

function showQuestion(index) {
  state.session.pos = index;
  save();
  renderQuestion();
  focusPage();
  scrollAfterRender();
}

function move(d) {
  jump(state.session.pos + d);
}

function jump(i) {
  if (timeExpired()) return;
  const { s, sec } = get();
  if (isStrict(s) || !Number.isInteger(i) || !sec.items[i]) return;
  showQuestion(i);
}

function next() {
  if (timeExpired()) return;
  const { s, sec, it } = get();
  if (isStrict(s) && !it.selected.length) return;
  if (s.pos === sec.items.length - 1) {
    finishAsk();
    return;
  }
  if (isStrict(s)) it.locked = true;
  showQuestion(s.pos + 1);
}

function finishAsk() {
  if (timeExpired()) return;
  const { sec } = get();
  const unanswered = sec.items.filter((x) => !x.selected.length).length;
  if (
    confirm(
      `Submit ${sec.name}? ${unanswered} unanswered item(s) will be marked incorrect. ` +
        "You cannot return to this section.",
    )
  )
    finishSection();
}

function finishSection() {
  let { s, sec } = get();
  clearInterval(timer);
  sec.finished = true;
  sec.items.forEach((x) => (x.locked = true));
  if (s.sec < s.sections.length - 1) {
    s.break = true;
    save();
    showBreak();
    focusPage();
    scrollAfterRender();
  } else complete();
}

function showBreak() {
  clearInterval(timer);
  let s = state.session;
  paint(`
    <div class="card" style="max-width: 720px; margin: 30px auto">
      <div class="eyebrow">Section complete</div>
      <h1>${esc(s.sections[s.sec].name)} submitted</h1>
      <p>
        Take a break. Your answers save automatically, and the next section timer will begin
        when you start it. Answers are not revealed during full exam mode.
      </p>
      ${btn("Start next section", "startNext()")}
      ${btn("Save & exit", "saveAndExit()", "secondary")}
    </div>
  `);
}

function startNext() {
  let s = state.session;
  s.sec++;
  s.pos = 0;
  s.break = false;
  activateSection();
  exam();
  focusPage();
  scrollAfterRender();
}

function scoreSection(section, daily) {
  let total = 0;
  let right = 0;
  for (const item of section.items) {
    if (item.unscored) continue;
    total++;
    if (!item.selected.length) continue;
    daily.answered++;
    const id = canonical(item.id);
    if (recordItem(item)) {
      right++;
      daily.right++;
      delete state.missed[id];
    } else {
      state.missed[id] = (state.missed[id] || 0) + 1;
    }
  }
  return { name: section.name, right, total, percent: pct(right, total), items: section.items };
}

function complete() {
  const s = state.session;
  excludeFlaggedFromSession(s);
  const date = dayKey();
  const daily = state.daily[date] || { answered: 0, right: 0 };
  const sections = s.sections.map((section) => scoreSection(section, daily));
  const right = sections.reduce((sum, section) => sum + section.right, 0);
  const total = sections.reduce((sum, section) => sum + section.total, 0);
  state.daily[date] = daily;
  let record = {
    id: String(Date.now()),
    title: s.title,
    type: s.type,
    date: new Date().toISOString(),
    right,
    total,
    percent: pct(right, total),
    sections,
    elapsed: Math.round((Date.now() - s.started) / 1000),
  };
  state.history.unshift(record);
  state.history = state.history.slice(0, 25);
  state.session = null;
  save();
  if (window.BRStorage?.requestPersistence && !window.BRStorage.conflicted) {
    // Request once per device where the browser supports it. Denial is normal.
    try {
      if (!localStorage.getItem(KEY + "-persist-requested")) {
        localStorage.setItem(KEY + "-persist-requested", "1");
        window.BRStorage.requestPersistence();
      }
    } catch (error) {
      window.BRStorage.requestPersistence();
    }
  }
  result.id = record.id;
  go("result");
}

function sectionBreakdown(section) {
  // Earlier versions could store unvalidated section scores in local history.
  const percent = Number.isFinite(section.percent) ? section.percent : 0;
  const label = section.total === 0 ? "Not scored" : percent + "%";
  return `
    <div class="listrow">
      <div>
        <strong>${esc(section.name)}</strong>
        <small>${esc(section.right)}/${esc(section.total)} · ${label}</small>
      </div>
      <div style="width: 45%">
        <div class="progress"><i style="width: ${percent}%"></i></div>
      </div>
    </div>
  `;
}

function result() {
  let r = state.history.find((x) => x.id === result.id) || state.history[0];
  if (!r) {
    go("history");
    return;
  }
  let full = ["full", "mockfull"].includes(r.type),
    pn =
      full || r.type === "subject" || r.type === "exact" || r.type === "custom",
    pass = full && r.percent >= 75 && r.sections.every((x) => x.percent >= 60);
  const verdict = full
    ? (pass ? "Practice thresholds met" : "Practice thresholds not met")
    : (pn ? "Practice score" : "Practice result only");
  const explanation = full
    ? "75% average and each subject at least 60%."
    : pn
      ? "Single-subject score is not an official pass decision."
      : "No official NCLEX pass prediction or CAT ability estimate.";
  paint(`
    <div class="eyebrow">Attempt report</div>
    <h1>${esc(r.title)}</h1>
    <div class="grid">
      <div class="card">
        <div class="resultnum">${r.total ? esc(r.percent) + "%" : "No score"}</div>
        <p>${esc(r.right)} / ${esc(r.total)} scored items</p>
      </div>
      <div class="card">
        <h2 class="compact-heading">${verdict}</h2>
        <p>${explanation}</p>
      </div>
      <div class="card">
        <h2 class="compact-heading">Review next</h2>
        <p>${r.total - r.right} incorrect or blank scored items.</p>
        ${btn("Retry missed items", "retry(result.record.id)", "secondary")}
      </div>
    </div>
    <div class="card section">
      <h2>Section breakdown</h2>
      ${r.sections.map(sectionBreakdown).join("")}
    </div>
    <div class="section between">
      <h2>Answer review</h2>
      <div class="flex">
        <select
          id="resultfilter"
          aria-label="Filter answers"
          onchange="result.offset = 0; renderResultItems()"
        >
          <option value="all">All items</option>
          <option value="wrong">Incorrect / unanswered</option>
          <option value="flag">Flagged</option>
          <option value="unscored">Unscored</option>
        </select>
        ${btn("Print current page", "print()", "secondary")}
      </div>
    </div>
    <div id="resultitems"></div>
    <div class="result-actions">
      <div class="pagebuttons" id="resultpages"></div>
      ${btn("Back to progress", "go('history')", "secondary")}
    </div>
  `);
  result.record = r;
  result.items = r.sections.flatMap((section) => section.items).map((item, index) => ({
    item,
    number: index + 1,
    right: correct(item),
  }));
  result.offset = 0;
  renderResultItems();
}

const PAGE_SIZE = 25;

function pageButtons(index, count, action) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  return `
    <button
      class="btn secondary"
      ${index === 0 ? "disabled" : ""}
      onclick="${action}(-1)"
    >
      Previous
    </button>
    <span>Page ${index + 1} / ${pages}</span>
    <button
      class="btn secondary"
      ${index + 1 >= pages ? "disabled" : ""}
      onclick="${action}(1)"
    >
      Next
    </button>
  `;
}

function reviewItem({ item, number, right }) {
  const question = questionForItem(item);
  const label = item.unscored ? "Unscored" : right ? "Correct" : "Incorrect";
  const answer = item.selected.map((index) => question.options[index]).join(" · ");
  return `
    <details class="reviewitem">
      <summary>
        <span class="${right ? "righttext" : "wrongtext"}">${label}</span>
        · ${number}. ${esc(question.q)}
      </summary>
      ${question.context ? `<div class="case">${esc(question.context)}</div>` : ""}
      <p><b>Your answer:</b> ${esc(answer || "Unanswered")}</p>
      ${feedback(question, item, right)}
      <p class="source">${item.unscored ? "Not included in score." : ""}</p>
    </details>
  `;
}

function turnResults(step) {
  result.offset += step;
  renderResultItems();
  scrollAfterRender(0, $("#resultitems"));
}

function renderResultItems() {
  const filter = $("#resultfilter").value;
  const matches = result.items.filter(({ item, right }) =>
    filter === "all" ||
    (filter === "wrong" && !right && !item.unscored) ||
    (filter === "flag" && item.flag) ||
    (filter === "unscored" && item.unscored),
  );
  const lastPage = Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1);
  result.offset = Math.max(0, Math.min(result.offset, lastPage));
  const start = result.offset * PAGE_SIZE;
  $("#resultpages").innerHTML = pageButtons(result.offset, matches.length, "turnResults");
  $("#resultitems").innerHTML =
    matches.slice(start, start + PAGE_SIZE).map(reviewItem).join("") ||
    "<p>No matching questions.</p>";
}

function retry(id) {
  let r = state.history.find((x) => x.id === id);
  let ids = r.sections
    .flatMap((x) => x.items)
    .filter((x) => !x.unscored && !correct(x))
    .map((x) => x.id);
  if (ids.length) setup("drill", "NP1", ids);
  else toast("No missed items in this attempt.");
}

const BANK_FILTERS = {
  np: [
    ["all", "All subjects"],
    ...[...NPS, "NCLEX"].map((n) => [
      n,
      n === "NCLEX" ? "NCLEX-RN" : n + " · " + TITLES[n],
    ]),
  ],
  kind: [
    ["all", "All items"],
    ["unanswered", "Not yet answered"],
    ["new", "Recently added"],
    ["calculation", "Calculation exercises"],
    ["NGN case", "Clinical judgment cases"],
    ["SATA", "Select all that apply"],
    ["bookmarked", "Bookmarked"],
    ["missed", "Previously missed"],
    ["written", "Clinical and written questions"],
    ["concept recall", "Concept review"],
    ["ethics-source", "NCLEX ethics source review"],
  ],
  difficulty: [
    ["all", "All levels"],
    ["easy", "Easy"],
    ["medium", "Medium"],
    ["hard", "Hard"],
    ["unrated", "Unrated"],
  ],
};

function bank() {
  paint(`
    <div class="eyebrow">Practice library</div>
    <h1>Practice questions</h1>
    <p class="muted">
      ${formatCount(BANK.length)} practice questions with answers and explanations.
      Find a topic or practice the questions you select.
    </p>
    <div class="toolbar">
      <input
        id="banksearch"
        aria-label="Search practice questions"
        type="search"
        placeholder="Search questions, answers or topics"
        value="${esc(view.q)}"
        oninput="filterBank('q', this.value)"
      >
      <select
        id="banknp"
        aria-label="Nursing subject"
        onchange="filterBank('np', this.value)"
      ></select>
      <select
        id="bankkind"
        aria-label="Question filter"
        onchange="filterBank('kind', this.value)"
      ></select>
      <select
        id="bankdifficulty"
        aria-label="Estimated level"
        onchange="filterBank('difficulty', this.value)"
      ></select>
      ${btn("Clear filters", "clearBankFilters()", "secondary")}
    </div>
    <p class="source">
      Levels are estimates, not validated difficulty ratings.
      Flagged questions are available for reference only.
    </p>
    <div class="between">
      <div>
        <b id="bankcount" role="status"></b>
        <p id="bankeligible" class="source"></p>
      </div>
      <div class="flex">
        <button class="btn" id="bankstart" onclick="drillFiltered()">Start practice</button>
      </div>
    </div>
    <div id="banklist"></div>
    <div class="pagebuttons" id="bankpages"></div>
  `);
  renderBank();
}

function filterBank(key, value) {
  view[key] = value;
  view.p = 0;
  renderBank();
}

function matchesKind(x, kind) {
  return (
    kind === "all" ||
    (kind === "unanswered" && !state.itemStats[x.id]?.attempts) ||
    (kind === "new" && /^V1[34]Q/.test(x.id)) ||
    (kind === "SATA" && x.answers.length > 1) ||
    (kind === "bookmarked" && state.bookmarks[x.id]) ||
    (kind === "missed" && state.missed[x.id]) ||
    (kind === "written" && x.kind !== "concept recall") ||
    (kind === "ethics-source" && x.source === "NCLEX-RN PDF") ||
    x.kind === kind
  );
}

function filtered(filters = view) {
  const q = searchQuery(filters.q);
  return BANK.filter(
    (x) =>
      (filters.np === "all" || x.np === filters.np) &&
      (!filters.difficulty ||
        filters.difficulty === "all" ||
        difficultyOf(x) === filters.difficulty) &&
      matchesKind(x, filters.kind) &&
      (!q || searchText(x).includes(q)),
  );
}

// Each menu counts matches for the other two filters, including overlapping kinds.
function bankResults(filters) {
  const query = searchQuery(filters.q);
  const counts = Object.fromEntries(
    Object.entries(BANK_FILTERS).map(([key, options]) => [
      key,
      Object.fromEntries(options.map(([value]) => [value, 0])),
    ]),
  );
  const matches = [];
  let eligible = 0;
  for (const question of BANK) {
    if (query && !searchText(question).includes(query)) continue;
    const level = difficultyOf(question);
    const subjectMatch = filters.np === "all" || filters.np === question.np;
    const levelMatch = filters.difficulty === "all" || filters.difficulty === level;
    const kindMatch = matchesKind(question, filters.kind);
    if (levelMatch && kindMatch) {
      counts.np.all++;
      counts.np[question.np]++;
    }
    if (subjectMatch && kindMatch) {
      counts.difficulty.all++;
      if (level !== "all" && Object.hasOwn(counts.difficulty, level)) {
        counts.difficulty[level]++;
      }
    }
    if (subjectMatch && levelMatch) {
      for (const [kind] of BANK_FILTERS.kind) {
        if (matchesKind(question, kind)) counts.kind[kind]++;
      }
      if (kindMatch) {
        matches.push(question);
        if (!question.warning) eligible++;
      }
    }
  }
  return { matches, counts, eligible };
}

function refreshBankCounts({ counts, matches, eligible }) {
  for (const [key, options] of Object.entries(BANK_FILTERS)) {
    const select = $("#bank" + key);
    select.innerHTML = options.map(([value, label]) => {
      const count = counts[key][value];
      const selected = view[key] === value;
      return `
        <option
          value="${esc(value)}"
          ${selected ? "selected" : ""}
          ${!count && !selected ? "disabled" : ""}
        >
          ${esc(label)} (${formatCount(count)})
        </option>
      `;
    }).join("");
  }
  $("#bankcount").textContent = formatCount(matches.length) + " matching questions";
  $("#bankeligible").textContent = `${formatCount(eligible)} available for scored practice`;
  $("#bankstart").disabled = !eligible;
}

function clearBankFilters() {
  view = { q: "", np: "all", kind: "all", p: 0, difficulty: "all" };
  $("#banksearch").value = "";
  renderBank();
}

function bankCard(question) {
  const choices = question.options.map((text, index) => {
    if (!question.answers.includes(index)) return `<li>${esc(text)}</li>`;
    const label = question.warning ? "source key, under review" : "correct";
    return `<li><b>${esc(text)} (${label})</b></li>`;
  });
  const warning = question.warning
    ? `<div class="notice">${esc(studentWarning(question.warning))}</div>`
    : "";
  return `
    <details>
      <summary>${esc(question.np)} · ${esc(question.q)}</summary>
      <span class="tag">${esc(difficultyOf(question))}</span>
      ${warning ? `<span class="tag">Reference only · not scored</span>` : ""}
      ${question.context ? `<div class="case">${esc(question.context)}</div>` : ""}
      <ol type="A">${choices.join("")}</ol>
      <p><b>Rationale:</b> ${esc(question.rationale)}</p>
      ${sourceInfo(question)}
      ${warning}
      <div class="between">
        <span class="source">${esc(TITLES[question.np] || question.np)}</span>
        <button
          class="btn secondary"
          data-question="${esc(question.id)}"
          onclick="toggleBookmark(this.dataset.question); renderBank()"
        >
          ${state.bookmarks[canonical(question.id)] ? "Bookmarked" : "Bookmark"}
        </button>
      </div>
    </details>
  `;
}

function turnBank(step) {
  view.p += step;
  renderBank();
  scrollTo(0, 0);
}

function renderBank() {
  const results = bankResults(view);
  const { matches } = results;
  view.p = Math.min(view.p, Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1));
  const start = view.p * PAGE_SIZE;
  refreshBankCounts(results);
  $("#banklist").innerHTML =
    matches.slice(start, start + PAGE_SIZE).map(bankCard).join("") ||
    "<p>No matching questions. Try a different search or clear the filters.</p>";
  $("#bankpages").innerHTML = pageButtons(view.p, matches.length, "turnBank");
}

function drillFiltered() {
  let ids = filtered()
    .filter((q) => !q.warning)
    .map((q) => q.id);
  if (ids.length) setup("drill", "NP1", ids);
  else toast("No matching questions.");
}

// Keep shared titles linked to the underlying notes and their existing mastery IDs.
const TOPICS_PER_PAGE = 24;
const defaultTopics = () => ({
  id: null,
  np: "all",
  q: "",
  status: "all",
  letter: "all",
  page: 0,
});
let topicview = defaultTopics();
let topicCache;
function topicData() {
  if (topicCache) return topicCache;
  const byId = new Map(),
    ofNote = new Map();
  const topics = window.NURSELYT_TOPICS.map((topic) => {
    const t = { ...topic, normalized: NurseSearch.normalize(topic.title) };
    t.noteIds.forEach((id) => ofNote.set(id, t));
    byId.set(t.id, t);
    return t;
  });
  // The abbreviated tracker heading is a cross-reference, not a new note.
  for (const t of topics) {
    if (
      !t.noteIds.length &&
      t.title === "Acute Phase Management" &&
      ofNote.has("NP4:31")
    ) {
      t.noteIds = ["NP4:31"];
      t.target = ofNote.get("NP4:31").id;
    }
    t.sections = [
      ...new Set(
        t.noteIds.map((id) => notesById.get(id)?.section).filter(Boolean),
      ),
    ];
  }
  topicCache = {
    topics,
    byId,
    ofNote,
    letters: [...new Set(topics.map((t) => t.title[0].toUpperCase()))].sort(),
  };
  return topicCache;
}

const LIBRARY_ICONS = {
  search: `
    <circle cx="10.5" cy="10.5" r="7.25" />
    <path d="m16 16 5 5" />
  `,
  arrow: `<path d="m9 6 6 6-6 6" />`,
  book: `<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />`,
  check: `
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12 3 3 5-6" />
  `,
  clear: `<path d="m6 6 12 12M6 18 18 6" />`,
};

function libraryIcon(name) {
  return `
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      ${LIBRARY_ICONS[name]}
    </svg>
  `;
}

function topicFilter(key, label, values) {
  return `
    <select
      id="topics-${key}"
      aria-label="${label}"
      onchange="filterTopics('${key}', this.value)"
    >
      ${optionsMarkup(values, topicview[key])}
    </select>
  `;
}

function filterTopics(key, value) {
  topicview[key] = value;
  topicview.page = 0;
  renderTopics();
}

function topicsPage() {
  const { letters } = topicData();
  NurseSearch.prepare(NOTES);
  const done = NOTES.filter((note) => state.mastered[note.id]).length;
  const subjects = [["all", "All subjects"], ...NPS.map((np) => [np, np])];
  const collections = [
    ["all", "All topics"],
    ["tracker", "PNLE tracker"],
    ["todo", "To review"],
    ["done", "Mastered"],
  ];
  const initials = [["all", "All letters"], ...letters.map((letter) => [letter, letter])];
  paint(`
    <section class="library" aria-labelledby="library-title">
      <div class="library-heading">
        <div>
          <div class="eyebrow">${libraryIcon("book")} Study notes</div>
          <h1 id="library-title">Topic library</h1>
        </div>
        <div class="library-progress">
          <span>
            ${libraryIcon("check")}
            <strong>${done} of ${NOTES.length}</strong> notes mastered
          </span>
          <progress
            aria-label="Mastered study notes"
            value="${done}"
            max="${NOTES.length}"
          ></progress>
        </div>
      </div>
      <div class="library-tools" role="search" aria-label="Filter topics">
        <div class="library-search">
          ${libraryIcon("search")}
          <input
            id="topicsearch"
            type="search"
            maxlength="100"
            autocomplete="off"
            aria-label="Search topics or abbreviations"
            placeholder="Search topics or keywords"
            value="${esc(topicview.q)}"
            oninput="filterTopics('q', this.value)"
            onkeydown="if (event.key === 'Enter') this.blur()"
          >
          <button id="reset-query" aria-label="Clear search" onclick="clearTopicSearch()">
            ${libraryIcon("clear")}
          </button>
        </div>
        ${topicFilter("np", "Subject", subjects)}
        ${topicFilter("status", "Collection or mastery", collections)}
      </div>
      <div class="library-count">
        <strong role="status" aria-live="polite" id="topiccount"></strong>
        <button id="clear-topics" onclick="clearTopicFilters()">Clear filters</button>
        ${topicFilter("letter", "First letter", initials)}
      </div>
      <div id="topiclist"></div>
      <div id="topicpages" class="library-paging"></div>
    </section>
  `);
  renderTopics();
}

function clearTopicSearch() {
  $("#topicsearch").value = "";
  filterTopics("q", "");
  $("#topicsearch").focus();
}

function clearTopicFilters() {
  topicview = defaultTopics();
  $("#topicsearch").value = "";
  for (const key of ["np", "status", "letter"]) $("#topics-" + key).value = "all";
  renderTopics();
  $("#topicsearch").focus();
}

function topicDone(t) {
  return t.noteIds.length > 0 && t.noteIds.every((id) => state.mastered[id]);
}

function matchingTopics(filters) {
  const { topics, ofNote } = topicData();
  const query = filters.q.trim();
  const needle = NurseSearch.normalize(query);
  let list = topics;
  if (query) {
    if (!needle) return [];
    const matches = new Set();
    // Exact titles lead, even when related terms match more often in another note.
    for (const t of topics) if (t.normalized === needle) matches.add(t);
    for (const i of NurseSearch.rank(query, NOTES)) {
      const t = ofNote.get(NOTES[i].id);
      if (t) matches.add(t);
    }
    if (needle.length >= 3) {
      for (const t of topics) if (t.normalized.includes(needle)) matches.add(t);
    } else {
      for (const t of topics)
        if (t.normalized.startsWith(needle)) matches.add(t);
    }
    list = [...matches];
  }
  return list.filter(
    (t) =>
      (filters.np === "all" || t.np.includes(filters.np)) &&
      (filters.letter === "all" ||
        t.title[0].toUpperCase() === filters.letter) &&
      (filters.status === "all" ||
        (filters.status === "tracker"
          ? t.inTracker
          : topicDone(t) === (filters.status === "done"))),
  );
}

function sectionLabel(name) {
  if (!name) return "Study notes";
  return name
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\bpalmer\b/gi, "PALMER");
}

function topicCard(t) {
  const total = t.noteIds.length;
  const mastered = t.noteIds.filter((id) => state.mastered[id]).length;
  const done = total > 0 && mastered === total;
  const label = t.target
    ? "See " + topicData().byId.get(t.target).title
    : total > 1
      ? `${total} study notes${mastered && !done ? " · " + mastered + " mastered" : ""}`
      : sectionLabel(t.sections[0]);
  const badges = t.np
    .map(
      (np) => `<span class="subject-badge" data-subject="${np}">${np}</span>`,
    )
    .join("");
  const badge = done
    ? `<span class="topic-complete">${libraryIcon("check")} Mastered</span>`
    : "";
  return `
    <button class="topiccard" data-topic="${t.id}" onclick="openTopic(this.dataset.topic)">
      <span class="subject-tags">${badges}</span>
      <span class="topic-copy">
        <strong>${esc(t.title)}</strong>
        <small>${esc(label)}</small>
        ${badge}
      </span>
      ${libraryIcon("arrow")}
    </button>
  `;
}

function renderTopics() {
  const list = matchingTopics(topicview);
  const pages = Math.max(1, Math.ceil(list.length / TOPICS_PER_PAGE));
  topicview.page = Math.max(0, Math.min(topicview.page, pages - 1));
  const offset = topicview.page * TOPICS_PER_PAGE;
  $("#topiccount").textContent =
    `${list.length} topic${list.length === 1 ? "" : "s"}`;
  $("#reset-query").hidden = !topicview.q;
  $("#clear-topics").hidden =
    !topicview.q &&
    ["np", "status", "letter"].every((k) => topicview[k] === "all");
  $("#topiclist").innerHTML =
    list
      .slice(offset, offset + TOPICS_PER_PAGE)
      .map(topicCard)
      .join("") ||
    `
      <div class="topic-empty">
        ${libraryIcon("search")}
        <h2>No matching topics</h2>
        <p>Try a different keyword or clear the filters.</p>
      </div>
    `;
  $("#topicpages").innerHTML = pages === 1
    ? ""
    : `
      <button
        class="btn secondary"
        onclick="turnTopics(-1)"
        ${topicview.page === 0 ? "disabled" : ""}
      >
        Previous
      </button>
      <span>${topicview.page + 1} / ${pages}</span>
      <button
        class="btn secondary"
        onclick="turnTopics(1)"
        ${topicview.page === pages - 1 ? "disabled" : ""}
      >
        Next
      </button>
    `;
}

function turnTopics(step) {
  topicview.page += step;
  renderTopics();
  $("#topiclist button")?.focus({ preventScroll: true });
  scrollAfterRender();
}

function openTopic(id) {
  topicview.id = id;
  topicview.scroll = window.scrollY;
  go("topic");
}

function returnToTopics() {
  const { id, scroll } = topicview;
  go("topics");
  const target = document.querySelector(`[data-topic="${id}"]`);
  if (target) {
    target.focus({ preventScroll: true });
    scrollAfterRender(scroll);
  } else scrollAfterRender();
}

function topicDrill(t) {
  const title = topicData().byId.get(t.target || t.id).title;
  const needle = searchQuery(title);
  if (BANK.some((question) => !question.warning && searchText(question).includes(needle))) {
    return btn("Practice this topic", `practiceTopic('${t.id}')`);
  }
  return t.np
    .map((np) => btn("Practice " + np, `openBank('all','${np}')`, "secondary"))
    .join("");
}

function practiceTopic(id) {
  const t = topicData().byId.get(id);
  view = {
    q: topicData().byId.get(t.target || id).title,
    kind: "all",
    np: "all",
    difficulty: "all",
    p: 0,
  };
  go("bank");
}

function masteryControl(note, reader) {
  return `
    <label${reader ? ' class="master-control"' : ""}>
      <input
        type="checkbox"
        data-note="${esc(note.id)}"
        ${state.mastered[note.id] ? "checked" : ""}
        onchange="markNote(this)"
      >
      Mark mastered
    </label>
  `;
}

function markNote(input) {
  state.mastered[input.dataset.note] = input.checked;
  save();
  if (page === "notes") {
    const badge = input.closest("details").querySelector(".mastery-mark");
    badge.textContent = input.checked ? "✓ " : "";
    updateNoteCount();
  }
}

function noteBody(note, reader) {
  return `
    ${noteDefinition(note)}
    <ul>
      ${note.bullets.map((bullet) => `<li>${esc(bullet)}</li>`).join("")}
    </ul>
    ${masteryControl(note, reader)}
  `;
}

function topicPage() {
  const entry = topicData().byId.get(topicview.id);
  if (!entry) return go("topics");
  const topic = topicData().byId.get(entry.target || entry.id);
  const notes = topic.noteIds.map((id) => notesById.get(id)).filter(Boolean);
  const cards = notes.map((note) => `
    <section class="card">
      <h2>
        <span class="subject-badge" data-subject="${note.np}">${note.np}</span>
        ${esc(sectionLabel(note.section))}
      </h2>
      ${noteBody(note, true)}
    </section>
  `);
  paint(`
    <article class="topic-reader">
      <button class="library-back" onclick="returnToTopics()">
        ${libraryIcon("arrow")} Back to topics
      </button>
      <h1>${esc(topic.title)}</h1>
      ${cards.join("")}
      <div class="flex">
        ${topicDrill(topic)}
        ${btn("Back to topics", "returnToTopics()", "secondary")}
      </div>
    </article>
  `);
}

function notes() {
  NurseSearch.prepare(NOTES);
  paint(`
    <div class="eyebrow">Study notes</div>
    <h1>All study notes</h1>
    <p>${btn("Browse topic library", "go('topics')", "secondary")}</p>
    <p class="muted">
      Explore ${NOTES.length} nursing notes, review key concepts, and mark topics
      you have mastered. For study, not clinical guidance.
    </p>
    <div class="toolbar">
      <input
        type="search"
        aria-label="Search study notes"
        placeholder="Search topic or note text"
        value="${esc(notesview.q)}"
        oninput="notesview.q = this.value; notesview.p = 0; renderNotes()"
      >
      <select
        aria-label="Nursing subject"
        onchange="notesview.np = this.value; notesview.p = 0; renderNotes()"
      >
        <option value="all">All subjects</option>
        ${subjectOptions(notesview.np)}
      </select>
      ${btn("Subject question drills", "openBank('all', notesview.np)", "secondary")}
    </div>
    <div id="notecount" role="status"></div>
    <div id="notelist"></div>
    <div class="pagebuttons" id="notepages"></div>
  `);
  renderNotes();
}

function noteDefinition(n) {
  return String(n.definition || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length > 1
    ? `<p><b>${esc(n.definition)}</b></p>`
    : "";
}

function turnNotes(step) {
  notesview.p += step;
  renderNotes();
  scrollTo(0, 0);
}

function updateNoteCount() {
  const mastered = notesList.filter((note) => state.mastered[note.id]).length;
  $("#notecount").textContent = `${notesList.length} notes · ${mastered} mastered`;
}

let notesList = [];

function renderNotes() {
  const ranked = notesview.q.trim()
    ? NurseSearch.rank(notesview.q, NOTES).map((i) => NOTES[i])
    : NOTES;
  notesList = notesview.np === "all" ? ranked : ranked.filter((note) => note.np === notesview.np);
  const lastPage = Math.max(0, Math.ceil(notesList.length / PAGE_SIZE) - 1);
  notesview.p = Math.min(notesview.p, lastPage);
  const start = notesview.p * PAGE_SIZE;
  updateNoteCount();
  const rows = notesList.slice(start, start + PAGE_SIZE).map((note) => `
    <details>
      <summary>
        <span class="mastery-mark">${state.mastered[note.id] ? "✓ " : ""}</span>${esc(note.np)}
        · ${esc(note.topic)} <span class="source">${esc(note.section)}</span>
      </summary>
      ${noteBody(note, false)}
    </details>
  `);
  $("#notelist").innerHTML = rows.join("") || "<p>No matching notes.</p>";
  $("#notepages").innerHTML = pageButtons(notesview.p, notesList.length, "turnNotes");
}

function catalog() {
  paint(`
    <div class="eyebrow">Online practice</div>
    <h1>RNpedia practice exams</h1>
    <p class="muted">
      Explore 37 additional practice exams on RNpedia. These open in a new tab and
      results are not saved in NurseLyt.
    </p>
    <div class="notice">
      Some online practice exams use older PNLE subject labels. A few links may be unavailable.
    </div>
    <div class="toolbar">
      <input
        type="search"
        aria-label="Search online practice sets"
        placeholder="Search the 37 sets"
        value="${esc(catsearch)}"
        oninput="catsearch = this.value; renderCatalog()"
      >
      ${link("Visit RNpedia", SOURCES.rn)}
    </div>
    <div id="cataloglist"></div>
  `);
  renderCatalog();
}

function catalogEntry(entry) {
  return `
    <div class="listrow">
      <div>
        <strong>${esc(entry.title)}</strong>
        <small>${entry.count} items listed</small>
      </div>
      <a class="btn secondary" href="${esc(entry.url)}" target="_blank" rel="noopener noreferrer">
        Open exam ↗
      </a>
    </div>
  `;
}

function renderCatalog() {
  const query = catsearch.toLowerCase();
  const groups = new Map();
  for (const entry of CAT) {
    if (!(entry.group + " " + entry.title).toLowerCase().includes(query)) continue;
    if (!groups.has(entry.group)) groups.set(entry.group, []);
    groups.get(entry.group).push(entry);
  }
  const sections = [...groups].map(([group, entries]) => {
    const count = entries.reduce((sum, entry) => sum + entry.count, 0);
    return `
      <section class="card section">
        <div class="between">
          <h2 class="compact-heading">${esc(group)}</h2>
          <span class="tag">${count} items</span>
        </div>
        ${entries.map(catalogEntry).join("")}
      </section>
    `;
  });
  $("#cataloglist").innerHTML = sections.join("") || "<p>No matching sets.</p>";
}

function subjectProgress(row) {
  const label = row.seen ? row.accuracy + "% latest correct" : "No scores yet";
  return `
    <div class="card">
      <b>${esc(row.np)}</b>
      <p>${row.seen}/${row.total} answered · ${label}</p>
      <div class="progress"><i style="width: ${pct(row.seen, row.total)}%"></i></div>
      ${btn("Practice unanswered", `openBank('unanswered','${row.np}')`, "secondary")}
    </div>
  `;
}

function attemptRow(record, index) {
  const date = record.date == null ? "Date unavailable" : new Date(record.date).toLocaleString();
  const score = record.total ? record.percent + "%" : "No score";
  return `
    <div class="listrow">
      <div>
        <strong>${esc(record.title)} · ${esc(score)}</strong>
        <small>${date} · ${esc(record.right)}/${esc(record.total)}</small>
      </div>
      ${btn("Review", `result.id = state.history[${index}].id; go('result')`, "secondary")}
    </div>
  `;
}

function history() {
  const summary = progressSummary();
  const weak = weakest(summary);
  const focus = weak
    ? `
      <div class="rule">
        <b>Focus next: ${esc(weak.np)}</b> · ${weak.accuracy}% (${weak.right}/${weak.seen})
        ${btn("Practice subject", `openBank('all','${weak.np}')`, "secondary")}
      </div>
    `
    : `
      <p class="source">
        Answer at least five questions in a subject to receive a focus suggestion.
      </p>
    `;
  const session = state.session
    ? `
      <div class="card section">
        <h2 class="compact-heading">In-progress session</h2>
        <p>${esc(state.session.title)}</p>
        ${btn("Resume", "go('exam')")}
      </div>
    `
    : "";
  const attempts = state.history.map(attemptRow).join("") ||
    `<p class="muted">Complete a practice session to see your results.</p>`;
  paint(`
    <div class="eyebrow">Your learning</div>
    <h1>Progress</h1>
    ${dashboardProgress()}
    <div id="backup-status">${backupStatus()}</div>
    <div class="stats">
      ${stat(state.history.length, "Saved attempts (last 25)")}
      ${stat(Object.values(state.mastered).filter(Boolean).length, "Mastered topics")}
      ${stat(Object.keys(state.missed).length, "Items to revisit")}
    </div>
    <div class="flex">
      ${btn("Retry missed", "openBank('missed')")}
      ${btn("Bookmarks", "openBank('bookmarked')", "secondary")}
      ${btn("Back up progress", "go('settings')", "secondary")}
      ${btn("Practice unanswered", "openBank('unanswered')", "secondary")}
    </div>
    ${session}
    <div class="card section">
      <h2>Subject performance</h2>
      <p class="muted">
        Latest scored answer per question in completed attempts. Subjects with at least five
        answered items qualify for the weakest-subject suggestion. Older history is limited
        to available saved attempts.
      </p>
      ${focus}
      <div class="subjectstats">${summary.map(subjectProgress).join("")}</div>
    </div>
    <div class="card section">
      <h2>Attempt history</h2>
      ${attempts}
    </div>
  `);
}

function downloadJSON(name, payload) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportBank() {
  downloadJSON(`NurseLyt_V${window.BRAppRelease}_QuestionBank.json`, BANK);
}

function exportProgress() {
  downloadJSON(`NurseLyt_V${window.BRAppRelease}_Progress.json`, state);
  try {
    localStorage.setItem(BACKUP_KEY, String(Date.now()));
  } catch (error) {
    toast("Backup requested. This browser could not save the backup date.");
  }
  const status = $("#backup-status");
  if (status) status.innerHTML = backupStatus();
}

function importDialog() {
  $("#dialogbody").innerHTML = `
    <div class="eyebrow">Question bank</div>
    <h2>Import practice questions</h2>
    <p>
      Import an authorized JSON question bank. Exact question duplicates are skipped, even if
      the choices are in a different order. Imported items are available in the question library
      for reference and are excluded from scored practice until reviewed.
    </p>
    <p class="source">
      Required fields: np, q, options, answers (zero-based indices), rationale.
      Optional: topic, context.
    </p>
    <label for="importfile">JSON file</label>
    <input id="importfile" type="file" accept=".json,application/json">
    <div class="flex" style="margin-top: 12px">
      ${btn("Import", "readImport()")}
      ${btn("Cancel", "dlg.close()", "secondary")}
    </div>
    <p id="importstatus" role="status" class="source" style="margin-top: 12px"></p>
  `;
  openDialog();
}

async function readImport() {
  const file = $("#importfile").files[0],
    status = $("#importstatus");
  if (!file) {
    status.textContent = "Choose a JSON file.";
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    status.textContent = "Choose a file under 20 MB.";
    return;
  }
  try {
    const raw = await readTextFile(file);
    if (
      !dlg.hasAttribute("open") ||
      !status.isConnected ||
      $("#importfile").files[0] !== file
    )
      return;
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || !arr.length || arr.length > 10000)
      throw Error("Expected a JSON array of 1–10,000 questions.");
    const added = new Map();
    let duplicates = 0;
    for (const [i, x] of arr.entries()) {
      if (!validQuestion(x))
        throw Error(`Invalid question at item ${i + 1}. Nothing was imported.`);
      const key = questionKey(x);
      if (unique.has(key) || added.has(key)) {
        duplicates++;
        continue;
      }
      let id = `IMP${Date.now()}_${i}`;
      while (map.has(id)) id += "_";
      added.set(key, {
        id,
        np: x.np,
        q: x.q,
        options: x.options,
        answers: x.answers,
        rationale: x.rationale,
        context: String(x.context || ""),
        topic: String(x.topic || x.np),
        source: "User imported",
        kind: "imported",
        warning: "User-imported answer key; not independently validated.",
      });
    }
    if (!added.size) {
      status.textContent = `No new questions. ${formatCount(duplicates)} duplicates skipped.`;
      return;
    }
    if (!Array.isArray(state.imports)) state.imports = [];
    for (const [key, x] of added) {
      state.imports.push(x);
      BANK.push(x);
      registerQuestion(x, key);
    }
    save();
    dlg.close();
    openBank();
    await window.BRStorage.flush();
    if (window.BRStorage.conflicted) return;
    toast(
      `${formatCount(added.size)} added · ${formatCount(duplicates)} duplicates skipped` +
        (persist ? "." : " · storage unavailable."),
    );
  } catch (e) {
    status.textContent = e.message || "Unable to import this file.";
  }
}

const header = $("header");
applyPreferences();
const syncHeader = () =>
  document.documentElement.style.setProperty(
    "--header-height",
    `${header.offsetHeight}px`,
  );
if (typeof ResizeObserver !== "undefined")
  new ResizeObserver(syncHeader).observe(header);
else window.addEventListener("resize", syncHeader);
syncHeader();
go("home");
if (window.BRStorage) {
  window.BRStorage.onConflict = showStorageConflict;
  if (window.BRStorage.conflicted) showStorageConflict();
  window.addEventListener("beforeunload", (event) => {
    if (window.BRStorage.pending) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
}

window.BRAppRelease = "2.0.2";
