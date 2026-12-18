/* Read-only inspection of a NurseLyt release. No application code is executed. */
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const root = path.resolve(process.argv[2] || process.cwd());
const baseline = process.argv[3] ? path.resolve(process.argv[3]) : null;
function load(rootPath) {
  const context = { window: {} };
  vm.runInNewContext(
    fs.readFileSync(path.join(rootPath, "data/content.js"), "utf8"),
    context,
    { timeout: 5000 },
  );
  return JSON.parse(JSON.stringify(context.window.BOARDREADY_DATA));
}
const norm = (s) =>
  String(s ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
const errors = [];
const check = (condition, message) => {
  if (!condition) errors.push(message);
};
const digest = (value) =>
  crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const data = load(root);
const { bankdata: bank, notesdata: notes, catalogdata: catalog } = data;
assert(
  Array.isArray(bank) && Array.isArray(notes) && Array.isArray(catalog),
  "Invalid content structure",
);
check(bank.length === 1096, `Question count: ${bank.length}, expected 1096`);
check(notes.length === 635, `Note count: ${notes.length}, expected 635`);
check(catalog.length === 37, `Catalog count: ${catalog.length}, expected 37`);
const ids = new Set();
const keys = new Map();
const stats = {};
const warnings = [];
for (const q of bank) {
  check(
    typeof q.id === "string" && !!q.id && !ids.has(q.id),
    `Invalid or duplicate ID: ${q.id}`,
  );
  ids.add(q.id);
  check(
    ["NP1", "NP2", "NP3", "NP4", "NP5", "NCLEX"].includes(q.np),
    `${q.id}: unexpected subject`,
  );
  check(typeof q.q === "string" && !!norm(q.q), `${q.id}: empty stem`);
  check(
    typeof q.rationale === "string" && !!norm(q.rationale),
    `${q.id}: empty rationale`,
  );
  check(
    Array.isArray(q.options) && q.options.length >= 2,
    `${q.id}: invalid options`,
  );
  if (!Array.isArray(q.options) || q.options.length < 2) continue;
  check(
    q.options.every((o) => typeof o === "string" && !!norm(o)),
    `${q.id}: empty option`,
  );
  check(
    new Set(q.options.map(norm)).size === q.options.length,
    `${q.id}: duplicate options`,
  );
  const validAnswers =
    Array.isArray(q.answers) &&
    q.answers.length > 0 &&
    new Set(q.answers).size === q.answers.length &&
    q.answers.every(
      (a) => Number.isInteger(a) && a >= 0 && a < q.options.length,
    );
  check(validAnswers, `${q.id}: invalid answer index`);
  const key = JSON.stringify([q.np, norm(q.q), q.options.map(norm).sort()]);
  if (keys.has(key))
    errors.push(`${q.id}: exact duplicate of ${keys.get(key)}`);
  keys.set(key, q.id);
  if (q.warning || ["Q0019", "Q0025"].includes(q.id)) warnings.push(q.id);
  if (validAnswers && q.answers.length === 1) {
    const source = q.source || "Unknown";
    const row = (stats[source] ||= {
      singleAnswer: 0,
      uniquelyLongestCorrect: 0,
    });
    row.singleAnswer++;
    const lengths = q.options.map((x) => norm(x).length);
    const max = Math.max(...lengths);
    if (
      lengths[q.answers[0]] === max &&
      lengths.filter((n) => n === max).length === 1
    )
      row.uniquelyLongestCorrect++;
  }
}
const incompleteNotes = notes
  .filter((n) => norm(n.definition).split(/\s+/).filter(Boolean).length <= 1)
  .map((n) => n.id);
if (baseline) {
  const before = load(baseline);
  check(
    JSON.stringify(before) === JSON.stringify(data),
    "Study data changed: review all differences before accepting this interface release",
  );
}
console.log(
  JSON.stringify(
    {
      counts: {
        questions: bank.length,
        topics: notes.length,
        catalog: catalog.length,
      },
      contentFingerprint: digest(data),
      warnings: warnings.length,
      incompleteNoteIds: incompleteNotes,
      cueBiasBySource: stats,
      errors,
    },
    null,
    2,
  ),
);
if (errors.length) process.exitCode = 1;
else
  console.log(
    "PASS structural content lint. This is not clinical or copyright verification.",
  );
