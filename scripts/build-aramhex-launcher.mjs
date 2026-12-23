import { access, mkdir, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { copyWindowsFiles, executable } from "./aramhex-windows-files.mjs";

export async function compileWindows(exe, { test = false } = {}) {
  if (process.platform !== "win32") throw new Error("Windows에서 실행하세요.");
  await mkdir(path.dirname(exe), { recursive: true });
  const csc = path.join(
    process.env.WINDIR ?? "C:\\Windows",
    "Microsoft.NET",
    "Framework64",
    "v4.0.30319",
    "csc.exe",
  );
  await access(csc);
  const dir = path.resolve("launcher/AramHex");
  const sources = (await readdir(dir))
    .filter((name) => name.endsWith(".cs"))
    .map((name) => path.join(dir, name));
  execFileSync(
    csc,
    [
      "/nologo",
      "/langversion:5",
      test ? "/target:exe" : "/target:winexe",
      "/platform:x64",
      "/optimize+",
      "/utf8output",
      "/codepage:65001",
      ...(test ? ["/define:ARAMHEX_TEST"] : []),
      "/reference:System.Net.Http.dll",
      "/reference:System.Web.Extensions.dll",
      "/reference:System.Windows.Forms.dll",
      "/reference:System.Drawing.dll",
      `/out:${exe}`,
      ...sources,
    ],
    { stdio: "inherit" },
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const out = path.resolve(process.argv[2] ?? "dist/aramhex-windows");
  // Compile into an intermediate directory so copying to the package is always from a distinct path.
  const exe = path.resolve("dist/aramhex-compiler", executable);
  await compileWindows(exe);
  await copyWindowsFiles(out, exe);
  console.log(out);
}
