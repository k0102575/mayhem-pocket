import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, readdir, mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import {
  rootFiles,
  executable,
  openCommand,
  updateCommand,
} from "./aramhex-windows-files.mjs";
import { sha256 } from "./aramhex-test-fixture.mjs";
import { pathToFileURL } from "node:url";

function verifyZipNames(bytes, packageName) {
  // Check the central directory rather than trusting an OS-specific filename decoder.
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(
    end >= 0 && end + 22 <= bytes.length,
    "ZIP end of central directory",
  );
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  const names = new Set();
  for (let i = 0; i < count; i++) {
    assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
    const flags = bytes.readUInt16LE(offset + 8);
    const length = bytes.readUInt16LE(offset + 28);
    const extra = bytes.readUInt16LE(offset + 30);
    const comment = bytes.readUInt16LE(offset + 32);
    const raw = bytes.subarray(offset + 46, offset + 46 + length);
    if (raw.some((byte) => byte > 127))
      assert.ok(
        flags & 0x800,
        "Non-ASCII ZIP filenames require UTF-8 encoding flag",
      );
    const name = new TextDecoder("utf-8", { fatal: true }).decode(raw);
    assert.ok(
      name.startsWith(`${packageName}/`) &&
        !name.split("/").includes("..") &&
        !name.includes("\\"),
      `Invalid ZIP entry: ${name}`,
    );
    assert.ok(!names.has(name), `Duplicate ZIP entry: ${name}`);
    names.add(name);
    offset += 46 + length + extra + comment;
  }
  for (const command of [openCommand, updateCommand])
    assert.ok(
      names.has(`${packageName}/${command}`),
      `Missing Korean entry ${command}`,
    );
}

export async function extractVerified(archive, destination) {
  const checksum = (await readFile(archive + ".sha256", "utf8"))
    .trim()
    .match(/^([0-9a-f]{64}) {2}(.+)$/i);
  assert.ok(
    checksum && checksum[2] === path.basename(archive),
    "SHA-256 manifest filename",
  );
  assert.equal(
    sha256(await readFile(archive)),
    checksum[1].toLowerCase(),
    "ZIP SHA-256",
  );
  verifyZipNames(await readFile(archive), path.basename(archive, ".zip"));
  await mkdir(destination, { recursive: true });
  if (process.platform === "win32") {
    const quote = (s) => s.replaceAll("'", "''");
    execFileSync("powershell.exe", [
      "-NoProfile",
      "-Command",
      `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${quote(archive)}', '${quote(destination)}')`,
    ]);
  } else execFileSync("unzip", ["-q", archive, "-d", destination]);
  const packageName = path.basename(archive, ".zip");
  assert.deepEqual(await readdir(destination), [packageName]);
  const root = path.join(destination, packageName);
  assert.deepEqual((await readdir(root)).sort(), [...rootFiles].sort());
  const assets = (await readdir(path.join(root, "assets"))).sort();
  assert.equal(assets.length, 2);
  const html = await readFile(path.join(root, "index.html"), "utf8");
  for (const asset of assets) {
    assert.match(asset, /^app\.[0-9a-f]{16}\.(js|css)$/);
    assert.equal(
      asset.split(".")[1],
      sha256(await readFile(path.join(root, "assets", asset))).slice(0, 16),
    );
    assert.ok(html.includes(`assets/${asset}`));
  }
  assert.ok(
    assets.some((x) => x.endsWith(".js")) &&
      assets.some((x) => x.endsWith(".css")),
  );
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes('src="data/mayhem-data.js"'));
  assert.equal(
    await readFile(path.join(root, openCommand), "ascii"),
    `@echo off\r\nstart "" "%~dp0${executable}" --open-only\r\n`,
  );
  assert.equal(
    await readFile(path.join(root, updateCommand), "ascii"),
    `@echo off\r\nstart "" "%~dp0${executable}"\r\n`,
  );
  const pe = await readFile(path.join(root, executable));
  assert.equal(pe.toString("ascii", 0, 2), "MZ");
  const offset = pe.readUInt32LE(0x3c);
  assert.equal(pe.toString("ascii", offset, offset + 4), "PE\0\0");
  assert.equal(pe.readUInt16LE(offset + 4), 0x8664, "Windows x64 executable");
  assert.equal(pe.readUInt16LE(offset + 24 + 68), 2, "GUI subsystem");
  assert.match(
    await readFile(path.join(root, "THIRD_PARTY_NOTICES.md"), "utf8"),
    /CC BY-NC 4\.0/,
  );
  assert.ok(
    (
      await readFile(path.join(root, "THIRD_PARTY_LICENSES.txt"), "utf8")
    ).includes("react"),
  );
  console.log(
    "ZIP SHA-256, x64 GUI PE, Korean filenames, static assets, commands and licenses verified",
  );
  return root;
}
export async function currentArchive() {
  const version = JSON.parse(await readFile("package.json", "utf8")).version;
  return path.resolve("release", `mayhem-pocket-v${version}-windows-x64.zip`);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mayhem-package-"));
  try {
    await extractVerified(
      process.argv[2] ? path.resolve(process.argv[2]) : await currentArchive(),
      path.join(temp, "한글 공백 검증"),
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
