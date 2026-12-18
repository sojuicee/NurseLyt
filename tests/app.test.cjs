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
    insertAdjacentHTML() {},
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
    assert.ok(
      run(
        `view.q = ${JSON.stringify(query)}; filtered().some(q => q.id === "Q0634")`,
      ),
    );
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
    () => run("validProgress({ history: [record, record] })"),
    /unsupported attempt/,
  );
  assert.throws(
    () => run('section.percent = "bad"; validProgress({history:[record]})'),
    /unsupported attempt/,
  );
  assert.throws(
    () =>
      run(`validProgress({history: [], session: {
      title: "Exam", mode: "end", sections: [section], pos: 0, sec: 0, break: true
    }})`),
    /not valid/,
  );
  assert.equal(run("state.bookmarks.Q0001"), true);
  const markup = run(
    'sectionBreakdown({name: "NP1", right: "<b>", total: 1, percent: "bad"})',
  );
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

test("new exam pools exclude warnings and retain expected exam lengths", () => {
  const run = reviewer();
  run(`go = () => {}; toast = () => {}; dlg.close = () => {};
    document.querySelector = (selector) => {
      if (selector === 'input[name=feedback]:checked') return {value:'end'};
      if (selector === 'input[name=timing]:checked') return {value:'none'};
      if (selector === '#setnp') return {value:'NP1'};
      if (selector === '#setnum') return {value:'25'};
      return null;
    };`);
  for (const [type, count] of Object.entries({
    full: 500,
    mockfull: 500,
    subject: 100,
    exact: 80,
    custom: 25,
    rn85: 85,
    rn150: 150,
    rnsource: 0,
    drill: 25,
    smart: 25,
    quick: 25,
    due: 25,
  })) {
    run(
      `state.session = null;
      setup.config = {
        type: ${JSON.stringify(type)},
        np: "NP1",
        title: "Test",
        ids: BANK.slice(0, 100).map(q => q.id),
      };
      startConfigured();`,
    );
    assert.equal(
      run("state.session?.sections.flatMap(s=>s.items).length || 0"),
      count,
      type,
    );
    assert.ok(
      run(
        `!state.session || state.session.sections.every(section =>
          section.items.every(item => !map.get(item.id).warning)
        )`,
      ),
      type,
    );
    if (type === "rn85" || type === "rn150") {
      assert.equal(
        run("state.session.sections[0].items.filter(i=>i.unscored).length"),
        15,
      );
      assert.equal(
        run(
          'state.session.sections[0].items.filter(i=>map.get(i.id).kind === "NGN case").length',
        ),
        18,
      );
    }
  }
});

test("flagged items in saved sessions become unscored without changing historical records", () => {
  const run = reviewer();
  run(`const flagged = BANK.find(q=>q.warning); const item = makeItem(flagged);
    const record = {sections:[{items:[{...item}]}], total:1, right:1, percent:100};
    state.history = [record]; state.session = {sections:[{items:[item]}]};
    excludeFlaggedFromSession(state.session);`);
  assert.equal(run("item.unscored"), true);
  assert.equal(run("record.sections[0].items[0].unscored"), false);
  assert.equal(run("record.percent"), 100);
  assert.match(run("feedback(flagged,item)"), /Reference only/);
});

test("all built-in answer choices can shuffle and explicit fixedOrder is respected", () => {
  const run = reviewer();
  // Deterministic shuffle ensures this regression does not fail by chance.
  run("Math.random = () => 0");
  assert.equal(
    run(
      "BANK.filter(q=>!q.fixedOrder && makeItem(q).order.every((v,i)=>v===i)).length",
    ),
    0,
  );
  assert.ok(
    run("makeItem({...BANK[0],fixedOrder:true}).order.every((v,i)=>v===i)"),
  );
});

test("filter counts, reference-only ethics items and incomplete notes", () => {
  const run = reviewer();
  assert.equal(run('filtered({...view,difficulty:"hard"}).length'), 0);
  assert.equal(
    run('filtered({...view,kind:"ethics-source",np:"NCLEX"}).length'),
    10,
  );
  assert.equal(
    run(
      'filtered({...view,kind:"ethics-source",np:"NCLEX"}).filter(q=>!q.warning).length',
    ),
    0,
  );
  assert.equal(run("NOTES.filter(n=>!noteDefinition(n)).length"), 31);
  assert.equal(run('noteDefinition({definition:""})'), "");
  assert.equal(run('noteDefinition({definition:"Pain."})'), "");
  assert.match(run('noteDefinition({definition:"Two words"})'), /Two words/);
  assert.equal(
    run("paletteLabel({selected:[0],flag:true},0)"),
    "Question 1, answered, flagged",
  );
});

test("bank counts match independent filter results, including overlapping kinds", () => {
  const run = reviewer({ bookmarks: { Q0001: true }, missed: { Q0001: 2 } });
  for (const selection of [
    {},
    { kind: "missed", np: "NP1" },
    { kind: "ethics-source", np: "NCLEX" },
    { q: "blood", difficulty: "medium" },
    { difficulty: "hard" },
  ]) {
    run(`view = { ...view, np: "all", kind: "all", difficulty: "all", q: "",
      ...${JSON.stringify(selection)} };`);
    const { matches, counts, eligible } = run("bankResults(view)");
    const expected = run("filtered()");
    assert.deepEqual(matches, expected);
    assert.equal(eligible, expected.filter((question) => !question.warning).length);
    for (const [key, choices] of Object.entries(counts)) {
      for (const [value, count] of Object.entries(choices)) {
        const filter = JSON.stringify({ [key]: value });
        assert.equal(count, run(`filtered({ ...view, ...${filter} }).length`), key + " " + value);
      }
    }
  }
});

test("restored imports must stay reference-only and have distinct choices", () => {
  const run = reviewer();
  run(`const question = {
    id: "IMP12_0", np: "NP2", q: "New?", options: ["Yes", "No"],
    answers: [1], rationale: "Reason", warning: "Unreviewed"
  };
  const restore = changes => validProgress({
    history: [], imports: [{ ...question, ...changes }]
  });`);
  assert.equal(run("restore({}).imports.length"), 1);
  assert.throws(() => run('restore({ warning: "  " })'), /Invalid imported/);
  assert.throws(() => run('restore({ options: ["Yes", " yes "] })'), /Invalid imported/);
});

test("invalid local progress pauses saves until a valid restore", () => {
  const run = reviewer({ session: { sections: null } });
  run("let writes = 0; window.BRStorage.save = () => ++writes; save()");
  assert.equal(run("damagedSave"), true);
  assert.equal(run("writes"), 0);
  run("applyBackup(validProgress({ history: [] }))");
  assert.equal(run("damagedSave"), false);
  assert.equal(run("writes"), 1);
});

test("scoring handles wrong, blank and unscored items independently", () => {
  const run = reviewer();
  run(`const choices = BANK.filter(q => !q.warning && q.answers.length === 1).slice(0, 4);
    const items = choices.map(makeItem);
    items[0].selected = choices[0].answers;
    items[1].selected = [(choices[1].answers[0] + 1) % choices[1].options.length];
    items[3].selected = choices[3].answers;
    items[3].unscored = true;
    const daily = { answered: 0, right: 0 };
    const resultRow = scoreSection({ items, name: "Practice" }, daily);`);
  assert.equal(run("resultRow.total"), 3);
  assert.equal(run("resultRow.right"), 1);
  assert.equal(run("daily.answered"), 2);
  assert.equal(run("daily.right"), 1);
  assert.equal(run("state.missed[items[1].id]"), 1);
  assert.equal(run("Object.keys(state.itemStats).length"), 2);
});
