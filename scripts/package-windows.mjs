import {
  mkdir,
  mkdtemp,
  rm,
  rename,
  readFile,
  writeFile,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { compileWindows } from "./build-aramhex-launcher.mjs";
import { copyWindowsFiles, executable } from "./aramhex-windows-files.mjs";

const version = JSON.parse(await readFile("package.json", "utf8")).version;
const name = `mayhem-pocket-v${version}-windows-x64`;
const release = path.resolve("release");
await mkdir(release, { recursive: true });
const stage = await mkdtemp(path.join(release, ".aramhex-package-"));
const directory = path.join(stage, name);
const archive = path.join(release, name + ".zip");
const temporaryArchive = path.join(stage, name + ".zip");
try {
  const option = process.argv.indexOf("--compiled-exe");
  const provided = option >= 0 ? process.argv[option + 1] : undefined;
  if (option >= 0 && !provided)
    throw new Error("--compiled-exe 경로가 필요합니다.");
  const exe = provided ? path.resolve(provided) : path.join(stage, executable);
  if (!provided) await compileWindows(exe);
  await copyWindowsFiles(directory, exe);
  if (process.platform === "win32") {
    const quote = (s) => s.replaceAll("'", "''");
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem; $base='${quote(directory)}'; $name='${quote(name)}'; $file=[System.IO.File]::Open('${quote(temporaryArchive)}',[System.IO.FileMode]::CreateNew); try { $zip=[System.IO.Compression.ZipArchive]::new($file,[System.IO.Compression.ZipArchiveMode]::Create,$true,[System.Text.Encoding]::UTF8); try { Get-ChildItem -LiteralPath $base -File -Recurse | ForEach-Object { $relative=$_.FullName.Substring($base.Length+1).Replace([char]92,[char]47); [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$_.FullName,($name+'/'+$relative),[System.IO.Compression.CompressionLevel]::Optimal) } } finally { $zip.Dispose() } } finally { $file.Dispose() }`,
      ],
      { stdio: "inherit" },
    );
  } else {
    // Python's ZIP writer explicitly marks non-ASCII entry names UTF-8.
    execFileSync(
      "python3",
      [
        "-c",
        "import pathlib,sys,zipfile; directory=pathlib.Path(sys.argv[1]); archive=sys.argv[2]; z=zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED); [z.write(p,p.relative_to(directory.parent)) for p in sorted(directory.rglob('*')) if p.is_file()]; z.close()",
        directory,
        temporaryArchive,
      ],
      { stdio: "inherit" },
    );
  }
  const checksum = createHash("sha256")
    .update(await readFile(temporaryArchive))
    .digest("hex");
  await rename(temporaryArchive, archive);
  await writeFile(archive + ".sha256", `${checksum}  ${name}.zip\n`);
  console.log(archive);
} finally {
  await rm(stage, { recursive: true, force: true });
}
