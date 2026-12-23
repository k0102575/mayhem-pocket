import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function waitFor(check, label, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await pause(150);
  }
  throw new Error(`${label} 제한 시간 초과`);
}
export async function findChrome() {
  const windows = [
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((root) => path.join(root, "Google/Chrome/Application/chrome.exe"));
  const candidates = [
    process.env.CHROME_PATH,
    ...(process.platform === "win32"
      ? windows
      : [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/usr/bin/google-chrome",
        ]),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {}
  }
  throw new Error(
    "Chrome 설치 경로를 찾을 수 없습니다. CHROME_PATH를 지정하세요.",
  );
}
async function startChrome(profile, url) {
  await mkdir(profile, { recursive: true });
  await rm(path.join(profile, "DevToolsActivePort"), { force: true });
  const child = spawn(
    await findChrome(),
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--window-size=1440,1000",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let stderr = "";
  child.stderr.on("data", (chunk) => (stderr += chunk.toString()));
  let socket;
  try {
    const endpoint = await waitFor(
      async () => {
        if (child.exitCode !== null)
          throw new Error(
            `Chrome exited ${child.exitCode}: ${stderr.slice(-1000)}`,
          );
        try {
          const [port] = (
            await readFile(path.join(profile, "DevToolsActivePort"), "utf8")
          )
            .trim()
            .split(/\r?\n/);
          return `http://127.0.0.1:${port}`;
        } catch {
          return null;
        }
      },
      "Chrome DevTools",
      90000,
    );
    const target = await waitFor(async () => {
      try {
        return (
          await (
            await fetch(`${endpoint}/json/list`, {
              signal: AbortSignal.timeout(2000),
            })
          ).json()
        ).find((target) => target.type === "page");
      } catch {
        return null;
      }
    }, "Chrome page");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("DevTools WebSocket timeout")),
        10000,
      );
      socket.addEventListener(
        "open",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      socket.addEventListener(
        "error",
        () => {
          clearTimeout(timer);
          reject(new Error("DevTools WebSocket error"));
        },
        { once: true },
      );
    });
    let serial = 0;
    const pending = new Map(),
      requests = [],
      errors = [];
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const p = pending.get(message.id);
        if (p) {
          pending.delete(message.id);
          clearTimeout(p.timer);
          message.error
            ? p.reject(new Error(JSON.stringify(message.error)))
            : p.resolve(message.result);
        }
      } else if (message.method === "Network.requestWillBeSent")
        requests.push(message.params.request.url);
      else if (message.method === "Runtime.exceptionThrown")
        errors.push(
          message.params.exceptionDetails.text +
            " " +
            (message.params.exceptionDetails.exception?.description ?? ""),
        );
    });
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++serial;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`DevTools timeout: ${method}`));
        }, 30000);
        pending.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails)
        throw Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await send("Page.enable");
    await send("Network.enable");
    await send("Runtime.enable");
    await send("Network.setBlockedURLs", { urls: ["http://*", "https://*"] });
    await send("Network.emulateNetworkConditions", {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    });
    await send("Page.navigate", { url });
    const close = async () => {
      try {
        await send("Browser.close");
      } catch {}
      socket.close();
      try {
        await waitFor(
          () => child.exitCode !== null || child.signalCode !== null,
          "Chrome 종료",
          10000,
        );
      } catch {
        child.kill();
        await waitFor(
          () => child.exitCode !== null || child.signalCode !== null,
          "Chrome 강제 종료",
          10000,
        );
      }
    };
    return {
      send,
      evaluate,
      wait: (expression) =>
        waitFor(() => evaluate(expression), expression, 90000),
      requests,
      errors,
      close,
    };
  } catch (error) {
    if (socket) socket.close();
    child.kill();
    throw error;
  }
}
const button = (text) =>
  `[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(text)}))`;
const selectChampion = (name) =>
  `[...document.querySelectorAll('.champion-row')].find(b=>b.textContent.includes(${JSON.stringify(name)})).click()`;
const input = (label, value) =>
  `(()=>{const el=document.querySelector('[aria-label="'+${JSON.stringify(label)}+'"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`;
export async function verifyEmptyChrome(root, profile) {
  const chrome = await startChrome(
    profile,
    pathToFileURL(path.join(root, "index.html")).href,
  );
  try {
    await chrome.wait(
      "document.body.innerText.includes('저장된 데이터가 없습니다.')",
    );
    assert.equal(await chrome.evaluate("navigator.onLine"), false);
    assert.deepEqual(chrome.errors, []);
    assert.deepEqual(
      chrome.requests.filter((url) => /^https?:/i.test(url)),
      [],
    );
    console.log("Chrome first offline launch: missing-data message verified");
  } finally {
    await chrome.close();
  }
}

export async function verifyChrome(root, profile, opts = {}) {
  const url = pathToFileURL(path.join(root, "index.html")).href;
  const snapshot = JSON.parse(
    (await readFile(path.join(root, "data/mayhem-data.js"), "utf8"))
      .replace(/^window\.MAYHEM_DATA = /, "")
      .replace(/;\n$/, ""),
  );
  const first = snapshot.champions.find(
    (c) => c.builds.length > 0 && c.augments.length >= 15 && c.items.length > 0,
  );
  assert.ok(first, "champion for browser verification");
  const counts = ["silver", "gold", "prismatic"].map(
    (rarity) =>
      first.augments.filter(
        (row) =>
          !row.stats.lowSample &&
          snapshot.augmentCatalog[row.id].rarityName === rarity,
      ).length,
  );
  const rows = (limit) =>
    counts.reduce((sum, count) => sum + Math.min(limit, count), 0);
  const augmentName = snapshot.augmentCatalog[first.augments[0].id].name;
  const itemName = snapshot.itemCatalog[first.items[0].id].name;
  let chrome = await startChrome(profile, url);
  const checkOffline = () => {
    assert.deepEqual(
      chrome.requests.filter((u) => /^https?:/i.test(u)),
      [],
      "No remote page requests",
    );
    assert.deepEqual(chrome.errors, [], "No page JS exceptions");
  };
  try {
    await chrome.wait(
      `document.querySelectorAll('.champion-row').length === ${snapshot.champions.length}`,
    );
    assert.equal(await chrome.evaluate("location.protocol"), "file:");
    assert.equal(await chrome.evaluate("navigator.onLine"), false);
    await chrome.evaluate(input("챔피언 검색", first.name));
    await chrome.wait(`${button(first.name)} !== undefined`);
    await chrome.evaluate(selectChampion(first.name));
    await chrome.wait(
      `document.querySelectorAll('.overview-core-build').length===${first.builds.length}`,
    );
    await chrome.wait(
      "[...document.querySelectorAll('.overview img')].filter(i=>i.getBoundingClientRect().top<innerHeight).every(i=>i.complete&&i.naturalWidth>0)",
    );
    await chrome.wait(
      `document.querySelectorAll('.compact-augments tbody tr').length===${rows(5)}`,
    );
    await chrome.evaluate(
      "document.querySelector('.augment-tooltip-trigger').click()",
    );
    await chrome.wait("!!document.querySelector('[role=tooltip]')");
    await chrome.evaluate("document.activeElement.blur()");
    const expanded = await chrome.evaluate(
      `${button("등급별 10개 보기")} !== undefined`,
    );
    if (expanded) {
      await chrome.evaluate(`${button("등급별 10개 보기")}.click()`);
      await chrome.wait(`${button("5개만 보기")} !== undefined`);
      await chrome.wait(
        `document.querySelectorAll('.compact-augments tbody tr').length===${rows(10)}`,
      );
    }
    await chrome.evaluate(`${button("증강 순위")}.click()`);
    await chrome.wait("!!document.querySelector('[aria-label=\"증강 검색\"]')");
    await chrome.evaluate(input("증강 검색", augmentName));
    await chrome.wait(
      `[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(augmentName)})) && [...document.querySelectorAll('tbody tr')].every(row=>row.textContent.includes(${JSON.stringify(augmentName)}))`,
    );
    await chrome.evaluate(`${button("아이템 통계")}.click()`);
    await chrome.wait(
      "!!document.querySelector('[aria-label=\"아이템 검색\"]')",
    );
    await chrome.evaluate(input("아이템 검색", itemName));
    await chrome.wait(
      `[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(itemName)})) && [...document.querySelectorAll('tbody tr')].every(row=>row.textContent.includes(${JSON.stringify(itemName)}))`,
    );
    await chrome.evaluate(`${button("요약")}.click()`);
    await chrome.wait("!!document.querySelector('[aria-label=\"즐겨찾기\"]')");
    await chrome.wait(
      `document.querySelectorAll('.compact-augments tbody tr').length===${rows(5)}`,
    );
    await chrome.evaluate(
      "document.querySelector('[aria-label=\"즐겨찾기\"]').click()",
    );
    await chrome.evaluate(
      "document.querySelector('[aria-label=\"라이트 모드로 전환\"]').click()",
    );
    await chrome.wait("document.documentElement.dataset.theme==='light'");
    checkOffline();
    await chrome.close();
    chrome = await startChrome(profile, url);
    await chrome.wait("document.documentElement.dataset.theme==='light'");
    assert.equal(await chrome.evaluate("navigator.onLine"), false);
    await chrome.wait(
      `document.querySelectorAll('.champion-row').length===${snapshot.champions.length}`,
    );
    assert.ok(
      await chrome.evaluate(
        `JSON.parse(localStorage.getItem('aramhex-favorites')).includes(${first.id})`,
      ),
    );
    assert.ok(
      await chrome.evaluate(
        `document.querySelector('.champion-row').textContent.includes(${JSON.stringify(first.name)})`,
      ),
    );
    await chrome.evaluate(selectChampion(first.name));
    await chrome.wait("!!document.querySelector('.overview-core-build')");
    checkOffline();
    if (opts.screenshot) {
      const image = await chrome.send("Page.captureScreenshot", {
        format: "png",
      });
      await writeFile(opts.screenshot, Buffer.from(image.data, "base64"));
    }
    console.log(
      "Chrome file:// offline, search, icons, tooltip, 10/5 and tabs, theme/favorites after full browser exit verified",
    );
  } finally {
    await chrome.close();
  }
}
