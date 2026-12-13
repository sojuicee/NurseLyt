const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const script = (file) =>
  new vm.Script(readFileSync(join(__dirname, "..", file), "utf8"), {
    filename: file,
  });
const data = script("data/content.js");
const app = script("js/app.js");

function reviewer(initial = {}) {
  const element = {
    dataset: {},
    style: { setProperty() {} },
    focus() {},
    showModal() {},
  };
  const context = vm.createContext({
    window: {
      BRStorage: { initial, available: true, save: () => true },
      addEventListener() {},
      scrollTo() {},
    },
    document: {
      body: element,
      documentElement: element,
      querySelector: (name) =>
        ["#app", "header", "#dlg"].includes(name) ? element : null,
      querySelectorAll: () => [],
    },
    requestAnimationFrame() {},
    clearInterval() {},
  });
  data.runInContext(context);
  app.runInContext(context);
  return (code) => vm.runInContext(code, context);
}

test("search defers indexing and handles restored questions with reused IDs", () => {
  const run = reviewer();
  assert.equal(run("searchIndex.has(BANK[0])"), false);
  assert.equal(run("filtered().length"), 1096);
  assert.equal(run("searchIndex.has(BANK[0])"), false);
  run(`const imported = {
    id: "IMP1_1", np: "NP1", q: "Old title", options: ["One", "Two"],
    answers: [0], rationale: "Example", warning: "Unverified"
  };
  applyBackup(validProgress({ history: [], imports: [imported] }));
  view.q = " OLD   TITLE ";`);
  assert.equal(run("filtered()[0].id"), "IMP1_1");
  run(`applyBackup(validProgress({
    history: [], imports: [{...imported, q: "New title"}]
  }))`);
  assert.equal(run("filtered().length"), 0);
  assert.equal(run('view.q = "new title"; filtered()[0].id'), "IMP1_1");
});

test("history migration records the latest scored answer once", () => {
  const item = { id: "Q0001", selected: [0], order: [0, 1, 2, 3] };
  const run = reviewer({
    history: [
      { sections: [{ items: [item, { ...item, unscored: true }] }] },
      { sections: [{ items: [{ ...item, selected: [1] }] }] },
    ],
  });
  assert.equal(run("state.itemStats.Q0001.attempts"), 2);
  assert.equal(run("state.itemStats.Q0001.right"), 1);
  assert.equal(run("progressSummary()[0].accuracy"), 100);
  assert.equal(run("Object.keys(state.reviewPlan).length"), 0);
});

test("new drills use distinct choices without copied definitions or labels", () => {
  const run = reviewer();
  const revised = run("BANK.filter(q => q.revision === 2)");
  const recall = revised.filter((q) => q.kind === "concept recall");
  assert.equal(revised.length, 257);
  assert.equal(recall.length, 247);
  const definitions = new Set(run("NOTES.map(n => n.definition)"));
  const keys = [0, 0, 0, 0];
  for (const question of revised) {
    const { id, q, options, answers, rationale } = question;
    assert.equal(new Set(options).size, 4, id);
    assert.equal(answers.length, 1, id);
    assert.ok(options[answers[0]], id);
    assert.doesNotMatch(q, /^Which description matches/i, id);
    for (const option of options) {
      assert.ok(!definitions.has(option), id);
      assert.ok(!q.toLowerCase().includes(option.toLowerCase()), id);
      assert.notEqual(option, rationale, id);
    }
    if (question.kind === "concept recall") keys[answers[0]]++;
  }
  assert.ok(Math.max(...keys) - Math.min(...keys) <= 1);
  const conn = recall.find((q) => q.id === "Q0634");
  assert.equal(conn.options[conn.answers[0]], "High aldosterone and low renin");
  assert.ok(conn.options.every((option) => !/conn/i.test(option)));
  for (const query of ["Conn’s", "Conn's", "Conns"]) {
    assert.ok(run(`view.q = ${JSON.stringify(query)}; filtered().some(q => q.id === "Q0634")`));
  }
});

test("a restored drill preserves old answers and updates unanswered questions", () => {
  const run = reviewer();
  run(`const old = {
      id: "Q0634", order: [2, 3, 1, 0], selected: [0], locked: true, flag: true
    };
    const pending = {...old, id: "Q0635", locked: false, selected: []};
    const session = {title: "Review", type: "drill", mode: "instant",
      sec: 0, pos: 0, sections: [{name: "Practice", items: [old, pending]}]};
    applyBackup(validProgress({history: [], session, bookmarks: {Q0634: true}}));`);
  assert.ok(run("correct(old) && get().it.flag && state.bookmarks.Q0634"));
  assert.match(run("get().q.options[0]"), /^Conn's disease:/);
  assert.equal(run("pending.revision"), 2);
  assert.deepEqual(Array.from(run("pending.order")), [2, 3, 1, 0]);
  run(`const fresh = makeItem(map.get(old.id));
    fresh.selected = [questionForItem(fresh).answers[0]];`);
  assert.equal(run("fresh.revision"), 2);
  assert.ok(run("correct(fresh) && questionForItem(fresh).q !== get().q.q"));
  assert.throws(
    () => run("pending.revision = 99; validProgress({history: [], session})"),
    /not valid/,
  );
});

test("restore validates section scores and break position before replacing progress", () => {
  const run = reviewer({ bookmarks: { Q0001: true } });
  run(`const items = [makeItem(BANK[0])];
    const section = { name: "NP1", items, total: 1, right: 0, percent: 0 };
    const record = { id: 123, title: "Drill", total: 1, right: 0,
      percent: 0, sections: [section] };`);
  assert.equal(run("validProgress({history:[record]}).history[0].id"), "123");
  assert.throws(
    () => run('section.percent = "bad"; validProgress({history:[record]})'),
    /unsupported attempt/,
  );
  assert.throws(
    () => run(`validProgress({history: [], session: {
      title: "Exam", mode: "end", sections: [section], pos: 0, sec: 0, break: true
    }})`),
    /not valid/,
  );
  assert.equal(run("state.bookmarks.Q0001"), true);
  const markup = run('sectionBreakdown({name: "NP1", right: "<b>", total: 1, percent: "bad"})');
  assert.match(markup, /&lt;b&gt;\/1 · 0%/);
  assert.doesNotMatch(markup, /bad|<b>/);
});

test("appearance reset saves once and retains the daily goal", () => {
  const run = reviewer({
    preferences: { preset: "sage", text: "large", theme: "dark", goal: 50 },
  });
  run(`let writes = 0;
    window.BRStorage.save = () => { writes++; return true; };
    resetAppearance();`);
  assert.equal(run("writes"), 1);
  assert.equal(run("state.preferences.goal"), 50);
  assert.equal(run("state.preferences.text"), "normal");
  assert.equal(run("state.preferences.theme"), "light");
  assert.equal(run("state.preferences.preset"), "earthy");
});

test("the last NCLEX response stays editable on cancel and rejects late changes", () => {
  const run = reviewer();
  run(`const item = makeItem(BANK[0]);
    item.selected = [1];
    const section = { name: "NCLEX", items: [item], deadline: Date.now() + 60000 };
    state.session = { type: "rn85", mode: "end", timed: true,
      sec: 0, pos: 0, sections: [section] };
    page = "exam";
    let submitted = 0;
    const confirm = () => false;
    toast = () => {};
    finishSection = () => { submitted++; };
    next();`);
  assert.equal(run("item.locked"), false);
  assert.equal(run("submitted"), 0);
  run("section.deadline = Date.now() - 1; choose(0)");
  assert.equal(run("submitted"), 1);
  assert.equal(run("item.selected[0]"), 1);
});

test("storage starts even if both browser storage APIs are denied", async () => {
  const context = vm.createContext({ window: {}, setTimeout, clearTimeout });
  Object.defineProperty(context.window, "indexedDB", {
    get() {
      throw new Error("Storage blocked");
    },
  });
  script("js/storage.js").runInContext(context);
  const storage = context.window.BRStorage;
  await storage.ready;
  assert.equal(storage.available, false);
  assert.equal(storage.save({ history: [] }), false);
});
