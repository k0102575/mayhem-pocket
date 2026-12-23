import { readFile, readdir, writeFile, mkdir, cp } from "node:fs/promises";
import path from "node:path";

export const executable = "Mayhem Pocket Update.exe";
export const updateCommand = "데이터 갱신.cmd";
export const openCommand = "실행.cmd";
export const rootFiles = [
  executable,
  "index.html",
  updateCommand,
  openCommand,
  "README.md",
  "THIRD_PARTY_NOTICES.md",
  "THIRD_PARTY_LICENSES.txt",
  "assets",
];

export async function copyWindowsFiles(out, exe, web = "dist/aramhex-web") {
  await mkdir(out, { recursive: true });
  await cp(exe, path.join(out, executable));
  await cp(path.join(web, "index.html"), path.join(out, "index.html"));
  await cp(path.join(web, "assets"), path.join(out, "assets"), {
    recursive: true,
  });
  await cp("docs/aramhex-notices.md", path.join(out, "THIRD_PARTY_NOTICES.md"));
  await cp("docs/aramhex-windows.md", path.join(out, "README.md"));
  // Keep the batch files ASCII so double-clicking works in Korean Windows code pages.
  await writeFile(
    path.join(out, openCommand),
    `@echo off\r\nstart "" "%~dp0${executable}" --open-only\r\n`,
  );
  await writeFile(
    path.join(out, updateCommand),
    `@echo off\r\nstart "" "%~dp0${executable}"\r\n`,
  );
  // Include all installed runtime dependency notices (including transitive ones).
  const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
  const notices = [];
  for (const [dir, metadata] of Object.entries(lock.packages ?? {}).sort(
    ([a], [b]) => a.localeCompare(b),
  )) {
    if (!dir.includes("node_modules/") || metadata.dev) continue;
    let pkg;
    try {
      pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
    } catch (error) {
      if (metadata.optional && error.code === "ENOENT") continue;
      throw error;
    }
    notices.push(
      `=== ${pkg.name} ${pkg.version} (${pkg.license ?? "라이선스 정보 미제공"}) ===`,
    );
    for (const file of (await readdir(dir, { withFileTypes: true })).filter(
      (f) => f.isFile() && /^(licen[sc]e|copying|notice)([.-]|$)/i.test(f.name),
    )) {
      notices.push(await readFile(path.join(dir, file.name), "utf8"));
    }
  }
  await writeFile(
    path.join(out, "THIRD_PARTY_LICENSES.txt"),
    notices.join("\n\n"),
  );
}
