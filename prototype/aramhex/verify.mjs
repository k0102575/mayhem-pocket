// Chrome DevTools pipe uses an isolated profile and no HTTP server.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const root = path.resolve("dist/aramhex");
const url = pathToFileURL(path.join(root, "index.html")).href;
const profile = path.join(root, "verification-profile");
const chrome =
  process.env.CHROME_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
await mkdir(profile, { recursive: true });
async function start() {
  const child = spawn(
    chrome,
    [
      "--headless=new",
      "--remote-debugging-pipe",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--window-size=1440,1050",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "inherit", "pipe", "pipe"] },
  );
  let buffer = "",
    serial = 0;
  const pending = new Map(),
    requests = [],
    errors = [];
  child.stdio[4].setEncoding("utf8");
  child.stdio[4].on("data", (chunk) => {
    buffer += chunk;
    const parts = buffer.split("\0");
    buffer = parts.pop();
    for (const part of parts) {
      if (!part) continue;
      const m = JSON.parse(part);
      if (m.id) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        m.error
          ? p?.reject(new Error(JSON.stringify(m.error)))
          : p?.resolve(m.result);
      } else if (m.method === "Network.requestWillBeSent")
        requests.push(m.params.request.url);
      else if (m.method === "Runtime.exceptionThrown")
        errors.push(m.params.exceptionDetails.text);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++serial;
      pending.set(id, { resolve, reject });
      child.stdio[3].write(
        JSON.stringify({
          id,
          method,
          params,
          ...(sessionId ? { sessionId } : {}),
        }) + "\0",
      );
    });
  const { targetInfos } = await send("Target.getTargets");
  const { sessionId } = await send("Target.attachToTarget", {
    targetId: targetInfos.find((t) => t.type === "page").targetId,
    flatten: true,
  });
  const call = (m, p = {}) => send(m, p, sessionId);
  await call("Page.enable");
  await call("Network.enable");
  await call("Runtime.enable");
  await call("Network.setBlockedURLs", { urls: ["http://*", "https://*"] });
  const evalJS = async (expression) => {
    const result = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails)
      throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const wait = async (expression) => {
    for (let i = 0; i < 600; i++) {
      if (await evalJS(expression)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error(
      "Timeout: " +
        expression +
        "; page: " +
        (await evalJS(
          'document.readyState+" / "+document.body?.innerText.slice(0,200)',
        )) +
        "; errors: " +
        JSON.stringify(errors),
    );
  };
  await call("Page.navigate", { url });
  try {
    await wait("document.querySelectorAll('.champion-row').length===173");
  } catch (error) {
    child.kill();
    throw error;
  }
  return {
    call,
    evalJS,
    wait,
    requests,
    errors,
    close: async () => {
      await send("Browser.close");
      if (child.exitCode === null)
        await new Promise((resolve) => child.once("exit", resolve));
    },
  };
}
const click = (q) => `document.querySelector(${JSON.stringify(q)}).click()`;
const search = (q, v) =>
  `(()=>{const el=document.querySelector(${JSON.stringify(q)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(v)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`;
let b = await start();
try {
  await b.evalJS("localStorage.clear()");
  await b.call("Page.reload");
  await b.wait("document.querySelectorAll('.champion-row').length===173");
  for (const [query, name] of [
    ["ㅇㅈㄹㅇ", "이즈리얼"],
    ["애쉬", "애쉬"],
    ["Kaisa", "카이사"],
    ["블라디미르", "블라디미르"],
    ["올라프", "올라프"],
  ]) {
    await b.evalJS(search('[aria-label="챔피언 검색"]', query));
    await b.wait(`document.querySelectorAll('.champion-row').length===1`);
    await b.evalJS(click(".champion-row"));
    await b.wait(
      `document.querySelector('.champion-title h2')?.textContent.includes(${JSON.stringify(name)})`,
    );
    assert.equal(
      await b.evalJS(
        "document.querySelectorAll('.overview-core-build').length",
      ),
      3,
    );
    console.log("Champion verified:", name);
  }
  await b.evalJS(search('[aria-label="챔피언 검색"]', "이즈리얼"));
  await b.wait("document.querySelectorAll('.champion-row').length===1");
  await b.evalJS(click(".champion-row"));
  await b.wait(
    "document.querySelector('.champion-title h2')?.textContent.includes('이즈리얼')",
  );
  await b.evalJS(
    "[...document.querySelectorAll('button')].find(b=>b.textContent==='등급별 10개 보기').click()",
  );
  await b.wait(
    "document.querySelectorAll('.compact-augments tbody tr').length===30",
  );
  await b.evalJS("document.querySelector('.augment-tooltip-trigger').focus()");
  await b.wait("!!document.querySelector('[role=tooltip]')");
  assert.ok(
    await b.evalJS(
      "document.querySelector('[role=tooltip]').innerText.length>10",
    ),
  );
  await b.evalJS("document.activeElement.blur()");
  await b.evalJS(
    "[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent.includes('증강 순위')).click()",
  );
  await b.wait("!!document.querySelector('[aria-label=\"증강 검색\"]')");
  assert.ok(await b.evalJS("document.querySelectorAll('tbody tr').length>30"));
  await b.evalJS(
    "[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent.includes('아이템 통계')).click()",
  );
  await b.wait("!!document.querySelector('[aria-label=\"아이템 검색\"]')");
  assert.ok(await b.evalJS("document.querySelectorAll('tbody tr').length>0"));
  await b.evalJS(
    "[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent.includes('요약')).click()",
  );
  await b.wait("!!document.querySelector('.overview-core-build')");
  await b.evalJS(click('[aria-label="즐겨찾기"]'));
  await b.wait(
    "document.querySelector('[aria-label=\"즐겨찾기\"]').getAttribute('aria-pressed')==='true'",
  );
  await b.evalJS(click('[aria-label="라이트 모드로 전환"]'));
  await b.wait("document.documentElement.dataset.theme==='light'");
  await b.close();
  b = await start();
  await b.wait("document.documentElement.dataset.theme==='light'");
  assert.ok(
    await b.evalJS(
      "JSON.parse(localStorage.getItem('aramhex-favorites')).includes(81)",
    ),
  );
  assert.ok(
    await b.evalJS(
      "document.querySelector('.champion-row').textContent.includes('이즈리얼')",
    ),
  );
  await b.evalJS(click(".champion-row"));
  await b.wait("!!document.querySelector('.overview-core-build')");
  await b.evalJS(click('[aria-label="다크 모드로 전환"]'));
  await b.wait("document.documentElement.dataset.theme==='dark'");
  await b.evalJS(
    "document.querySelectorAll('.detail img').forEach(i=>i.loading='eager')",
  );
  await b.wait(
    "[...document.querySelectorAll('.detail img')].every(i=>i.complete&&i.naturalWidth>0)",
  );
  assert.equal(b.requests.filter((r) => /^https?:/.test(r)).length, 0);
  assert.deepEqual(b.errors, []);
  const screenshot = await b.call("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
  });
  await writeFile(
    path.join(root, "preview.png"),
    Buffer.from(screenshot.data, "base64"),
  );
  console.log(
    "Chrome file:// offline, local icons, augment tooltip, tab switching and persisted preferences verified.",
  );
} finally {
  await b.close();
}
