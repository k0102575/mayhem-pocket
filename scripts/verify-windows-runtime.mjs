import assert from "node:assert/strict";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createFixture, sha256 } from "./aramhex-test-fixture.mjs";
import { compileWindows } from "./build-aramhex-launcher.mjs";
import { currentArchive, extractVerified } from "./verify-package.mjs";
import {
  verifyChrome,
  verifyEmptyChrome,
  waitFor,
} from "./verify-aramhex-chrome.mjs";
import { executable } from "./aramhex-windows-files.mjs";

const windows = process.platform === "win32";
const args = process.argv.slice(2);
function value(name) {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args[i + 1];
}
const requireWindows10 = args.includes("--windows10");
const live = args.includes("--live");
const skipChrome = args.includes("--skip-chrome");
assert.ok(
  windows || (value("--dotnet") && value("--assembly")),
  "Windows 또는 .NET 8 검증 빌드 필요",
);
assert.ok(!requireWindows10 || windows, "실제 Windows 10 환경이 필요합니다.");
let environment = {
  platform: process.platform,
  release: os.release(),
  arch: os.arch(),
};
if (windows) {
  const powershell = execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "$os=Get-CimInstance Win32_OperatingSystem; $fx=(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\NET Framework Setup\\NDP\\v4\\Full').Release; [pscustomobject]@{caption=$os.Caption; version=$os.Version; build=[int]$os.BuildNumber; productType=[int]$os.ProductType; frameworkRelease=$fx}|ConvertTo-Json -Compress",
    ],
    { encoding: "utf8" },
  );
  environment = { ...environment, ...JSON.parse(powershell) };
  assert.ok(
    environment.frameworkRelease >= 528040,
    ".NET Framework 4.8 or later",
  );
  if (requireWindows10)
    assert.ok(
      environment.productType === 1 &&
        environment.build >= 10240 &&
        environment.build < 22000 &&
        environment.arch === "x64",
      `Expected Windows 10 x64: ${JSON.stringify(environment)}`,
    );
}
console.log("Verification environment", JSON.stringify(environment));
const temp = await mkdtemp(path.join(os.tmpdir(), "mayhem-stage3-"));
const report = { environment, checks: [], live, chrome: !skipChrome };
const passed = (name) => {
  report.checks.push(name);
  console.log("PASS", name);
};
const reportPath = path.resolve(
  value("--report") ?? "release/aramhex-verification.json",
);
let interrupted;
try {
  const bundle = await extractVerified(
    value("--archive")
      ? path.resolve(value("--archive"))
      : await currentArchive(),
    path.join(temp, "한글 압축 경로"),
  );
  passed("ZIP contents and SHA-256");
  const installed = path.join(
    temp,
    "사용자 문서 폴더",
    "mayhem-pocket",
    "aramhex",
  );
  const fixture = path.join(temp, "합성 검증 입력");
  const latest = await createFixture(fixture);
  const data = path.join(installed, "data/mayhem-data.js");
  const state = path.join(installed, "cache/published.json");
  const published = async () =>
    JSON.parse(
      (await readFile(data, "utf8"))
        .replace(/^window\.MAYHEM_DATA = /, "")
        .replace(/;\n$/, ""),
    );
  const testExe = path.join(temp, "AramHex.Test.exe");
  if (windows) await compileWindows(testExe, { test: true });
  const dotnet = value("--dotnet"),
    assembly = value("--assembly");
  const invocation = (
    extra = [],
    product = false,
    web = bundle,
    root = installed,
  ) => ({
    command: windows
      ? product
        ? path.join(web, executable)
        : testExe
      : dotnet,
    args: [
      ...(windows ? [] : [path.resolve(assembly)]),
      "--root",
      root,
      "--web",
      web,
      "--no-browser",
      ...extra,
    ],
  });
  function run(
    extra = [],
    expected = 0,
    product = false,
    web = bundle,
    root = installed,
  ) {
    const call = invocation(extra, product, web, root);
    const output = spawnSync(call.command, call.args, {
      encoding: "utf8",
      timeout: live && extra.length === 0 ? 600000 : 180000,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    let diagnostic = "";
    if (output.status !== expected) {
      try {
        diagnostic = readFileSync(path.join(root, "cache/update.log"), "utf8").slice(-12000);
      } catch { /* The updater may have failed before creating its log. */ }
    }
    assert.equal(
      output.status,
      expected,
      (output.error?.message ?? output.stdout + output.stderr) + "\n" + diagnostic,
    );
    return output.stdout ?? "";
  }
  const legacy = path.join(
    temp,
    "사용자 문서 폴더",
    "mayhem-pocket",
    "settings.json",
  );
  await mkdir(path.dirname(legacy), { recursive: true });
  const legacyContents = JSON.stringify({
    theme: "dark",
    favorites: [2, 2, -1, "invalid", 1.5],
    recent: [1],
    unused: "do not copy",
  });
  await writeFile(legacy, legacyContents);
  // Packaged executable opens/install files with no data, exits, and does not create a server or data.
  run(["--open-only"], 0, windows);
  await assert.rejects(readFile(data), { code: "ENOENT" });
  const imported = await readFile(
    path.join(installed, "data/preferences.js"),
    "utf8",
  );
  assert.deepEqual(
    JSON.parse(
      imported
        .replace(/^window\.MAYHEM_PREFERENCES = /, "")
        .replace(/;\n$/, ""),
    ),
    { theme: "dark", favorites: [2] },
  );
  assert.deepEqual(
    await readFile(path.join(installed, "index.html")),
    await readFile(path.join(bundle, "index.html")),
  );
  passed(
    "First offline open and process exit, Korean folder, validated legacy preferences",
  );
  if (!skipChrome) {
    await verifyEmptyChrome(installed, path.join(temp, "empty Chrome profile"));
    passed("First offline Chrome launch shows missing-data message");
  }
  const source = ["--fixture", fixture];
  // The fixture shares one content hash across three tables. Only the first URL is needed.
  assert.equal(latest.files["heroes.json"].sha256, latest.files["equipment_heroes.json"].sha256);
  assert.match(run([...source, "--fail-url", "/equipment_heroes.json"]), /데이터 갱신 완료/);
  passed("Shared statistics hash reused without a duplicate download");
  const first = await published();
  assert.equal(first.champions.length, 2);
  assert.equal(first.champions[0].builds.length, 2);
  assert.deepEqual(first.champions[0].builds[0].items, [301, 302, 303]);
  assert.equal(first.champions[0].builds[1].ordered, false);
  assert.ok(
    Object.values(first.augmentCatalog).every((row) =>
      row.tooltip.includes("10 증가"),
    ),
  );
  assert.ok(
    Object.values(first.iconData).every((value) =>
      value.startsWith("data:image/png;base64,"),
    ),
  );
  assert.equal(
    JSON.parse(await readFile(state, "utf8")).sha256,
    sha256(await readFile(data)),
  );
  const firstHash = sha256(await readFile(data));
  assert.match(run(source), /다운로드 1건/);
  assert.equal(sha256(await readFile(data)), firstHash);
  passed(
    `${windows ? "Framework" : ".NET 8"} snapshot conversion and unchanged file reuse`,
  );
  const changed = structuredClone(latest);
  changed.seq += 1;
  const heroPath = path.join(fixture, "cache/heroes.json"),
    bytes = Buffer.concat([await readFile(heroPath), Buffer.from("\n")]);
  await writeFile(heroPath, bytes);
  changed.files["heroes.json"] = { sha256: sha256(bytes), size: bytes.length };
  const latestPath = path.join(fixture, "cache/latest.json");
  await writeFile(latestPath, JSON.stringify(changed));
  assert.match(run(source), /다운로드 3건/);
  const secondHash = sha256(await readFile(data));
  assert.equal((await published()).version.seq, changed.seq);
  passed("Only changed JSON and two version indexes collected");
  const bad = structuredClone(changed);
  bad.seq += 1;
  bad.files["heroes.json"].sha256 = "0".repeat(64);
  await writeFile(latestPath, JSON.stringify(bad));
  assert.match(run(source, 1), /통계 파일 검증 실패/);
  assert.equal(sha256(await readFile(data)), secondHash);
  assert.match(
    run([...source, "--fail-url", "latest.json"], 1),
    /저장된 데이터로 실행/,
  );
  assert.equal(sha256(await readFile(data)), secondHash);
  await writeFile(latestPath, JSON.stringify(changed));
  passed("Network and hash failure preserve previous bytes");

  const call = invocation(source);
  interrupted = spawn(call.command, call.args, {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, MAYHEM_FIXTURE_DELAY_MS: "15000" },
    windowsHide: true,
  });
  let out = "";
  interrupted.stdout.on("data", (chunk) => (out += chunk.toString()));
  await waitFor(
    () => out.includes("최신 통계 버전 확인"),
    "Updater lock acquired",
  );
  assert.match(run(source, 2), /다른 데이터 갱신이 진행 중/);
  run(["--open-only"], 0, windows);
  interrupted.kill();
  await waitFor(
    () => interrupted.exitCode !== null || interrupted.signalCode !== null,
    "Interrupted process exit",
  );
  interrupted = null;
  assert.equal(sha256(await readFile(data)), secondHash);
  assert.match(run(source), /다운로드 1건/);
  await writeFile(state, "{broken");
  assert.match(run(source), /다운로드 2건/);
  assert.equal((await published()).version.seq, changed.seq);
  passed(
    "Concurrent lock, offline open during refresh, forced termination, state recovery",
  );

  // Exercise release-upgrade installation using a distinct extracted copy and a changed index.
  const upgraded = path.join(temp, "새 배포 폴더");
  await cp(bundle, upgraded, { recursive: true });
  const upgradedIndex = Buffer.concat([
    await readFile(path.join(upgraded, "index.html")),
    Buffer.from("\n<!-- upgrade verification -->\n"),
  ]);
  await writeFile(path.join(upgraded, "index.html"), upgradedIndex);
  const beforeUpgrade = sha256(await readFile(data));
  run(["--open-only"], 0, windows, upgraded);
  assert.deepEqual(
    await readFile(path.join(installed, "index.html")),
    upgradedIndex,
  );
  assert.equal(sha256(await readFile(data)), beforeUpgrade);
  assert.equal(await readFile(legacy, "utf8"), legacyContents);
  passed(
    "Offline replacement ZIP installs assets at stable path, cached data and legacy file survive",
  );
  if (!skipChrome) {
    await verifyChrome(installed, path.join(temp, "isolated Chrome profile"));
    passed(
      "Chrome file:// offline rendering, searches, tabs, images, tooltip and preference persistence",
    );
  }
  if (live) {
    const realRoot = path.join(temp, "공개 데이터");
    run([], 0, windows, bundle, realRoot);
    const real = JSON.parse(
      (await readFile(path.join(realRoot, "data/mayhem-data.js"), "utf8"))
        .replace(/^window\.MAYHEM_DATA = /, "")
        .replace(/;\n$/, ""),
    );
    assert.ok(
      real.champions.length > 100 &&
        Object.keys(real.augmentCatalog).length > 100 &&
        Object.keys(real.iconData).length > 100,
    );
    run([], 0, windows, bundle, realRoot);
    const log = await readFile(path.join(realRoot, "cache/update.log"), "utf8");
    assert.match(log, /이미 최신 데이터 사용 중 · 다운로드 1건/);
    passed(
      `${windows ? "Distributed executable" : ".NET 8 updater"} live HTTPS refresh and same-version recheck`,
    );
    if (!skipChrome) {
      await verifyChrome(realRoot, path.join(temp, "real Chrome profile"));
      passed("Actual AramHex public data offline Chrome rendering");
    }
  }
  report.success = true;
} catch (error) {
  report.success = false;
  report.error = error.stack ?? String(error);
  throw error;
} finally {
  if (interrupted) {
    interrupted.kill();
    await waitFor(
      () => interrupted.exitCode !== null || interrupted.signalCode !== null,
      "Interrupted process cleanup",
    );
  }
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
  await rm(temp, {
    recursive: true,
    force: true,
    maxRetries: 8,
    retryDelay: 250,
  });
}
