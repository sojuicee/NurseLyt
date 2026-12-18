// Regenerate integrity metadata only after reviewing and formatting the source.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { readMetadata } = require("../tests/release-meta.cjs");

const root = path.resolve(__dirname, "..");
const worker = path.join(root, "sw.js");
const source = fs.readFileSync(worker, "utf8");
const { assets, release } = readMetadata(source);
const updated = {};

for (const name of Object.keys(assets)) {
  assert(name.startsWith("./") && !name.includes(".."), "Invalid asset path");
  const bytes = fs.readFileSync(path.join(root, name));
  updated[name] =
    "sha256-" + crypto.createHash("sha256").update(bytes).digest("base64");
}

const revision = crypto
  .createHash("sha256")
  .update(JSON.stringify(updated))
  .digest("hex")
  .slice(0, 16);
const assetPattern = /\bconst\s+ASSETS\s*=\s*\{[\s\S]*?\}\s*;/;
const revisionPattern = /\bconst\s+REVISION\s*=\s*(["'])([^"']+)\1\s*;/;
assert(assetPattern.test(source), "Missing ASSETS declaration");
assert(revisionPattern.test(source), "Missing REVISION declaration");

const next = source
  .replace(
    assetPattern,
    () => `const ASSETS = ${JSON.stringify(updated, null, 2)};`,
  )
  .replace(revisionPattern, () => `const REVISION = "${revision}";`);
if (next !== source) fs.writeFileSync(worker, next, "utf8");
console.log(
  `Built NurseLyt V${release}: ${Object.keys(updated).length} assets, cache revision ${revision}.`,
);
