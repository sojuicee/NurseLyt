// Relevance checks for the NurseLyt smart search. Runs fully offline.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const context = { window: {}, globalThis: {} };
context.globalThis = context;
vm.runInNewContext(
  fs.readFileSync(path.join(root, "data/content.js"), "utf8"),
  context,
);
vm.runInNewContext(
  fs.readFileSync(path.join(root, "js/search.js"), "utf8"),
  context,
);
const NOTES = context.window.BOARDREADY_DATA.notesdata;
const S = context.window.NurseSearch;

// Returns the topic titles of the top results for a query.
const top = (q, n = 5) =>
  S.rank(q, NOTES)
    .slice(0, n)
    .map((i) => NOTES[i].topic);

test("empty or punctuation-only query returns nothing", () => {
  assert.equal(S.rank("", NOTES).length, 0);
  assert.equal(S.rank("  ?! ", NOTES).length, 0);
});

test("medical abbreviations find the full topic", () => {
  assert.ok(
    top("TB").some((t) => /tubercul/i.test(t)),
    "TB",
  );
  assert.ok(
    top("DKA").some((t) => /ketoacidosis/i.test(t)),
    "DKA",
  );
  assert.ok(
    top("MI").some((t) => /infarction|coronary/i.test(t)),
    "MI",
  );
});

test("lay terms and synonyms find clinical topics", () => {
  assert.ok(
    top("heart attack").some((t) => /infarction|coronary/i.test(t)),
    "heart attack",
  );
  assert.ok(
    top("high blood pressure").some((t) => /hypertension/i.test(t)),
    "high blood pressure",
  );
  assert.ok(
    top("kidney failure").some((t) => /kidney|renal/i.test(t)),
    "kidney failure",
  );
  assert.ok(
    top("blood sugar").some((t) => /glyc|glucose|diabet/i.test(t)),
    "blood sugar",
  );
});

test("spelling mistakes are tolerated", () => {
  assert.ok(
    top("diabetis").some((t) => /diabet/i.test(t)),
    "diabetis",
  );
  assert.ok(
    top("hypertenson").some((t) => /hypertension/i.test(t)),
    "hypertenson",
  );
});

test("multi-keyword queries rank notes covering more concepts first", () => {
  const first = NOTES[S.rank("insulin hypoglycemia", NOTES)[0]];
  assert.ok(
    /insulin|hypoglyc|diabet/i.test(
      first.topic + first.definition + first.bullets.join(" "),
    ),
  );
});

test("related keywords reach notes through their content, not just titles", () => {
  assert.ok(S.rank("pregnancy", NOTES).length > 0, "pregnancy");
  assert.ok(
    top("pregnancy", 10).some((t) =>
      /pregnan|prenatal|maternal|postpartum|labor/i.test(t),
    ),
  );
});

test("concepts report the understood medical meaning", () => {
  assert.ok(S.concepts("TB").includes("tuberculosis"));
  assert.ok(S.concepts("heart attack").includes("myocardial infarction"));
});

test("exact terms and dotted abbreviations lead the ranked results", () => {
  assert.equal(top("H.T.N.")[0], "Hypertension");
  assert.equal(top("high blood pressure")[0], "Hypertension");
  assert.equal(top("D.K.A.")[0], "Diabetic Ketoacidosis (DKA)");
  assert.deepEqual(top("D.K.A."), top("DKA"));
});

test("opposite electrolyte terms do not expand into one another", () => {
  const notes = [
    "Hyponatremia",
    "Hypernatremia",
    "Hypokalemia",
    "Hyperkalemia",
  ].map((topic) => ({ topic }));
  for (const [i, n] of notes.entries())
    assert.deepEqual(Array.from(S.rank(n.topic, notes)), [i]);
});

test("cache changes with the note source and results cannot mutate the cached rank", () => {
  const found = S.rank("TB", NOTES);
  const first = found[0];
  found.shift();
  assert.equal(S.rank("TB", NOTES)[0], first);
  assert.equal(S.rank("TB", [{ topic: "Sample" }]).length, 0);
});
