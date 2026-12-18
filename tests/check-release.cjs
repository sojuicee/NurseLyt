/* Read-only preflight. Run before committing or deploying. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const vm = require("node:vm");
const { readMetadata } = require("./release-meta.cjs");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file));
const required = [
  "index.html",
  "css/styles.css",
  "data/content.js",
  "data/topics.js",
  "js/search.js",
  "js/storage.js",
  "js/boot.js",
  "js/app.js",
  "js/pwa.js",
  "manifest.webmanifest",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/maskable-512.png",
];

try {
  const { release, assets, revision } = readMetadata(read("sw.js").toString());
  assert(fs.existsSync(path.join(root, ".nojekyll")), "Missing .nojekyll");
  for (const file of required) {
    assert(
      fs.existsSync(path.join(root, file)),
      `Missing required file: ${file}`,
    );
    const hash =
      "sha256-" +
      crypto.createHash("sha256").update(read(file)).digest("base64");
    assert.equal(
      assets["./" + file],
      hash,
      `Release hash mismatch: ${file}. Review the changed file and rebuild ` +
        "or restore the original package.",
    );
  }
  assert.equal(
    Object.keys(assets).length,
    required.length,
    "Unexpected cache list",
  );
  assert.equal(
    revision,
    crypto
      .createHash("sha256")
      .update(JSON.stringify(assets))
      .digest("hex")
      .slice(0, 16),
    "Cache revision mismatch: run npm run build",
  );
  const html = read("index.html").toString();
  const app = read("js/app.js").toString();
  assert(read("README.md").toString().startsWith("# NurseLyt v" + release), "README version");
  assert(html.includes("V" + release), "Footer version mismatch");
  const appRelease = app.match(
    /window\s*\.\s*BRAppRelease\s*=\s*(["'])([^"']+)\1/,
  );
  assert(appRelease && appRelease[2] === release, "App version mismatch");
  assert.equal(JSON.parse(read("package.json")).version, release);
  const boot = read("js/boot.js").toString();
  const expected = boot.match(/BRAppRelease\s*!==\s*["']([^"']+)["']/);
  assert.equal(expected?.[1], release, "Boot version mismatch");
  for (const file of [
    "data/content.js",
    "js/storage.js",
    "js/boot.js",
    "js/search.js",
    "data/topics.js",
    "css/styles.css",
    "manifest.webmanifest",
  ]) {
    assert(html.includes("./" + file), "Missing HTML dependency: " + file);
  }
  for (const file of ["js/app.js", "js/pwa.js"]) {
    assert(boot.includes("./" + file), "Missing boot dependency: " + file);
  }
  for (const file of required
    .filter((f) => f.endsWith(".js"))
    .concat("sw.js")) {
    execFileSync(process.execPath, ["--check", path.join(root, file)], {
      stdio: "pipe",
    });
  }
  const manifest = JSON.parse(read("manifest.webmanifest"));
  for (const key of ["scope", "start_url", "id"])
    assert.equal(manifest[key], "./");
  for (const icon of manifest.icons)
    assert(
      fs.existsSync(path.join(root, icon.src)),
      `Missing icon ${icon.src}`,
    );
  const ctx = { window: {} };
  vm.runInNewContext(read("data/content.js").toString(), ctx);
  const data = ctx.window.BOARDREADY_DATA;
  vm.runInNewContext(read("data/topics.js").toString(), ctx);
  const topics = ctx.window.NURSELYT_TOPICS;
  assert.equal(topics.length, 626);
  assert.equal(topics.filter((t) => t.inTracker).length, 479);
  assert.equal(new Set(topics.map((t) => t.id)).size, topics.length);
  const linked = topics.flatMap((t) => t.noteIds);
  assert.deepEqual(
    [...linked].sort(),
    Array.from(data.notesdata, (n) => n.id).sort(),
  );
  assert.equal(topics.filter((t) => !t.noteIds.length).length, 1);
  assert(
    topics.some(
      (t) => !t.noteIds.length && t.title === "Acute Phase Management",
    ),
  );
  assert(
    data.notesdata.some(
      (n) =>
        n.id === "NP4:31" &&
        n.topic === "Diverticulitis: Acute Phase Management",
    ),
  );
  for (const topic of topics) {
    assert.match(topic.id, /^T[0-9]+$/);
    assert(topic.np.length && topic.np.every((s) => /^NP[1-5]$/.test(s)));
  }
  assert.equal(data.bankdata.length, 1096);
  assert.equal(data.notesdata.length, 635);
  assert.equal(data.catalogdata.length, 37);
  assert.equal(new Set(data.bankdata.map((q) => q.id)).size, 1096);
  console.log(
    `PASS NurseLyt V${release}: ${required.length} required assets, integrity, script syntax, ` +
      "manifest, 1,096 questions, 626 topics, 635 notes and 37 online sets.",
  );
} catch (error) {
  console.error(
    "STOP: " + error.message + "\nDo not push until this check passes.",
  );
  process.exitCode = 1;
}
