// Requires the .NET 8 test build and the stage-one captured public snapshot.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const [
  dotnet,
  assembly,
  fixtureArg = "dist/aramhex",
  webArg = "dist/aramhex-web",
] = process.argv.slice(2);
assert.ok(
  dotnet && assembly,
  "Usage: node scripts/verify-aramhex-updater.mjs <dotnet> <assembly> [fixture] [web]",
);
const fixture = path.resolve(fixtureArg);
const web = path.resolve(webArg);
const temp = await mkdtemp(path.join(os.tmpdir(), "mayhem-aramhex-check-"));
const root = path.join(temp, "install");
const modified = path.join(temp, "fixture");
const changedCache = path.join(modified, "cache");
const data = path.join(root, "data/mayhem-data.js");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const run = (args = [], expected = 0, source = fixture) => {
  const result = spawnSync(
    dotnet,
    [
      path.resolve(assembly),
      "--root",
      root,
      "--web",
      web,
      "--fixture",
      source,
      "--no-browser",
      ...args,
    ],
    { encoding: "utf8", timeout: 120_000 },
  );
  assert.equal(
    result.status,
    expected,
    result.error?.message ?? result.stdout + result.stderr,
  );
  return result.stdout.trim();
};
const readSnapshot = async () =>
  JSON.parse(
    (await readFile(data, "utf8"))
      .replace(/^window\.MAYHEM_DATA = /, "")
      .replace(/;\n$/, ""),
  );
const original = JSON.parse(
  await readFile(path.join(fixture, "cache/latest.json"), "utf8"),
);

console.log(run());
const initial = await readSnapshot();
assert.equal(
  initial.champions.length,
  Object.keys(
    JSON.parse(await readFile(path.join(fixture, "cache/heroes.json"), "utf8")),
  ).length,
);
assert.ok(
  Object.values(initial.iconData).every((value) =>
    value.startsWith("data:image/png;base64,"),
  ),
);
const builds = JSON.parse(
  await readFile(path.join(fixture, "cache/core_builds.json"), "utf8"),
);
for (const champion of initial.champions) {
  const expected = (builds[champion.id] ?? []).slice(0, 3);
  assert.deepEqual(
    champion.builds.map((b) => b.items),
    expected.map((b) => b.items.map(Number)),
  );
  assert.deepEqual(
    champion.builds.map((b) => b.ordered),
    expected.map((b) => b.ordered),
  );
}
const audit = JSON.parse(
  await readFile(path.join(root, "cache/augment-audit.json"), "utf8"),
);
assert.ok(audit[3048].text.includes("+30"));
assert.ok(audit[1214].text.includes("50%"));
assert.ok(audit[1097].text.includes("20~80"));
assert.ok(audit[1018].text.includes("최대 체력의 4%"));
assert.ok(
  Object.values(audit).every(
    (row) => !/@[^@]+@|\{\{[^{}]+\}\}/.test(row.text + row.tooltip),
  ),
);
const firstHash = hash(await readFile(data));
assert.match(run(), /다운로드 1건/);
assert.equal(hash(await readFile(data)), firstHash);
console.log("Same snapshot: only latest.json; data byte-identical");

// Synthetic manifest edit uses the captured real JSON with harmless appended whitespace.
// This tests hash-based cache behavior without fabricating any displayed statistics.
await mkdir(changedCache, { recursive: true });
for (const name of await readdir(path.join(fixture, "cache"))) {
  if (["latest.json", "heroes.json"].includes(name)) continue;
  await symlink(
    path.join(fixture, "cache", name),
    path.join(changedCache, name),
  );
}
await symlink(path.join(fixture, "data"), path.join(modified, "data"));
const heroes = Buffer.concat([
  await readFile(path.join(fixture, "cache/heroes.json")),
  Buffer.from("\n"),
]);
const changed = structuredClone(original);
changed.seq += 1;
changed.files["heroes.json"] = { sha256: hash(heroes), size: heroes.length };
await writeFile(
  path.join(changedCache, "latest.json"),
  JSON.stringify(changed),
);
await writeFile(path.join(changedCache, "heroes.json"), heroes);
assert.match(run([], 0, modified), /다운로드 3건/);
assert.equal((await readSnapshot()).version.seq, changed.seq);
const secondHash = hash(await readFile(data));
console.log("Changed file: latest, heroes and Data Dragon version index only");

changed.seq += 1;
changed.files["heroes.json"] = { sha256: "0".repeat(64), size: heroes.length };
await writeFile(
  path.join(changedCache, "latest.json"),
  JSON.stringify(changed),
);
assert.match(run([], 1, modified), /통계 파일 검증 실패/);
assert.equal(hash(await readFile(data)), secondHash);
assert.match(run(["--fail-url", "latest.json"], 1), /저장된 데이터로 실행/);
assert.equal(hash(await readFile(data)), secondHash);
console.log(
  "Failed hash and network request: previous snapshot preserved byte-for-byte",
);

// An interruption after publishing JS but before bookkeeping must be recoverable.
await writeFile(path.join(root, "cache/published.json"), "{broken");
console.log(run([], 0, fixture));
assert.equal((await readSnapshot()).version.seq, original.seq);
const beforeCancel = hash(await readFile(data));
const child = spawn(
  dotnet,
  [
    path.resolve(assembly),
    "--root",
    root,
    "--web",
    web,
    "--fixture",
    fixture,
    "--no-browser",
  ],
  {
    stdio: ["ignore", "pipe", "ignore"],
    env: { ...process.env, MAYHEM_FIXTURE_DELAY_MS: "5000" },
  },
);
await new Promise((resolve, reject) => {
  const timer = setTimeout(
    () => reject(new Error("Updater did not enter refresh")),
    30000,
  );
  child.stdout.on("data", (chunk) => {
    if (chunk.toString().includes("최신 통계 버전 확인")) {
      clearTimeout(timer);
      resolve();
    }
  });
  child.once("exit", () => {
    clearTimeout(timer);
    reject(new Error("Updater exited ahead of lock check"));
  });
});
assert.match(run([], 2, fixture), /다른 데이터 갱신이 진행 중/);
assert.match(run(["--open-only", "--fail-url", "latest.json"], 0, fixture), /저장된 화면 열기/);
child.kill();
await new Promise((resolve) => child.once("exit", resolve));
assert.equal(hash(await readFile(data)), beforeCancel);
assert.match(run(), /다운로드 1건/);
console.log(
  "Concurrent execution rejected; interrupted update left data intact and lock recovered",
);
console.log("Corrupt bookkeeping recovered; original public snapshot restored");
console.log("Fixture verification passed; isolated root: " + root);
