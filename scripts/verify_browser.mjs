import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const chromePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const baseUrl = process.env.FRONTEND_URL || "http://127.0.0.1:3000";
const remotePort = 9223;

async function main() {
  const userDataDir = await mkdtemp(path.join(tmpdir(), "careerpilot-cdp-"));
  const chrome = spawn(
    chromePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--disable-background-networking",
      "--disable-default-apps",
      "--disable-extensions",
      "--disable-sync",
      "--no-first-run",
      "--no-default-browser-check",
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${remotePort}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  try {
    await waitForJson(`http://127.0.0.1:${remotePort}/json/version`, 12000);
    const page = await newPage();
    const socket = new CdpSocket(page.webSocketDebuggerUrl);
    const errors = [];
    const consoleErrors = [];
    socket.on("Runtime.exceptionThrown", (params) => errors.push(params.exceptionDetails?.text || "Runtime exception"));
    socket.on("Log.entryAdded", (params) => {
      if (["error", "warning"].includes(params.entry?.level)) {
        consoleErrors.push(`${params.entry.level}: ${params.entry.text}`);
      }
    });
    await socket.call("Runtime.enable");
    await socket.call("Log.enable");
    await socket.call("Page.enable");

    await navigateAndAssert(socket, `${baseUrl}/`, ["GaLi CareerPilot", "AI 求职投递 Agent 工作台", "进入工作台"]);
    await fill(socket, "input[type=email]", "admin@gali.dev");
    await fill(socket, "input[type=password]", "gali123456");
    await clickByText(socket, "进入工作台");
    await waitForText(socket, "简历中心", 12000);
    await assertText(socket, ["岗位中心", "Agent 分析", "运行六工具 Agent"]);

    await navigateAndAssert(socket, `${baseUrl}/applications`, ["投递看板", "待投递", "面试中"]);
    await navigateAndAssert(socket, `${baseUrl}/admin`, ["运营后台", "用户管理", "Prompt 管理", "模型管理"]);
    await navigateAndAssert(socket, `${baseUrl}/`, ["简历中心", "退出"]);
    await clickByText(socket, "退出");
    await waitForText(socket, "进入工作台", 8000);
    await clearSession(socket);
    await navigateAndAssert(socket, `${baseUrl}/`, ["GaLi CareerPilot", "进入工作台"]);
    const normalEmail = `browser-${crypto.randomUUID()}@gali.dev`;
    await ensureNormalUser(normalEmail);
    await fill(socket, "input[type=email]", normalEmail);
    await fill(socket, "input[type=password]", "gali123456");
    await clickByText(socket, "进入工作台");
    await waitForText(socket, "简历中心", 12000);
    await navigateAndAssert(socket, `${baseUrl}/admin`, ["需要管理员权限", "普通用户无法访问运营后台页面和后台接口"]);
    await navigateAndAssert(socket, `${baseUrl}/`, ["AI 求职投递 Agent 工作台", "简历中心"]);

    await socket.call("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await navigateAndAssert(socket, `${baseUrl}/`, ["AI 求职投递 Agent 工作台", "简历中心"]);
    const overflow = await evaluateOrThrow(socket, "document.documentElement.scrollWidth - window.innerWidth", true);
    if (Number(overflow.result?.value || 0) > 4) {
      throw new Error(`Mobile viewport has horizontal overflow: ${overflow.result.value}`);
    }

    await clearSession(socket);
    await socket.call("Emulation.clearDeviceMetricsOverride");
    await navigateAndAssert(socket, `${baseUrl}/`, ["GaLi CareerPilot", "进入工作台"]);

    const hardErrors = [...errors, ...consoleErrors].filter((item) => !isIgnorable(item));
    if (hardErrors.length > 0) {
      throw new Error(`Browser console/runtime errors:\n${hardErrors.join("\n")}`);
    }
    console.log("browser verification passed");
    await socket.close();
  } finally {
    chrome.kill("SIGKILL");
    try {
      await sleep(500);
      await rm(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
    } catch {
      // Windows can briefly keep Chrome's profile lockfile open after process exit.
    }
  }
}

async function newPage() {
  const response = await fetch(`http://127.0.0.1:${remotePort}/json/new?about:blank`, { method: "PUT" });
  if (!response.ok) throw new Error(`Cannot create Chrome page: ${response.status}`);
  return response.json();
}

async function navigateAndAssert(socket, url, texts) {
  await socket.call("Page.navigate", { url });
  await socket.waitFor("Page.loadEventFired", 12000);
  await waitForTexts(socket, texts, 12000);
}

async function assertText(socket, texts) {
  const bodyText = await getBodyText(socket);
  for (const text of texts) {
    if (!bodyText.includes(text)) {
      throw new Error(`Missing page text "${text}". Body starts with: ${bodyText.slice(0, 500)}`);
    }
  }
}

async function waitForText(socket, text, timeoutMs) {
  await waitForTexts(socket, [text], timeoutMs);
}

async function waitForTexts(socket, texts, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const bodyText = await getBodyText(socket);
    if (texts.every((text) => bodyText.includes(text))) return;
    await sleep(250);
  }
  const bodyText = await getBodyText(socket);
  const missing = texts.filter((text) => !bodyText.includes(text));
  throw new Error(`Timed out waiting for text(s) ${missing.map((item) => `"${item}"`).join(", ")}. Body starts with: ${bodyText.slice(0, 500)}`);
}

async function getBodyText(socket) {
  const result = await evaluateOrThrow(socket, "document.body ? document.body.innerText : ''", true);
  return String(result.result?.value || "");
}

async function fill(socket, selector, value) {
  const expression = `
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error('Missing selector ${selector}');
      el.focus();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()
  `;
  await evaluateOrThrow(socket, expression);
}

async function clickByText(socket, text) {
  const expression = `
    (() => {
      const elements = Array.from(document.querySelectorAll('button, a'));
      const el = elements.find((node) => node.innerText && node.innerText.includes(${JSON.stringify(text)}));
      if (!el) throw new Error('Missing clickable text ${text}');
      el.click();
      return true;
    })()
  `;
  await evaluateOrThrow(socket, expression);
}

async function clearSession(socket) {
  await evaluateOrThrow(socket, "localStorage.removeItem('careerpilot_token')");
}

async function ensureNormalUser(email) {
  const response = await fetch("http://127.0.0.1:8000/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, name: "Browser User", password: "gali123456" }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Unable to create normal browser user: ${response.status} ${text}`);
  }
}

async function evaluateOrThrow(socket, expression, returnByValue = false) {
  const result = await socket.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue });
  if (result.exceptionDetails) {
    const details = result.exceptionDetails;
    throw new Error(details.exception?.description || details.text || JSON.stringify(details));
  }
  return result;
}

function isIgnorable(message) {
  return /favicon|DevTools|Download the React DevTools|Unchecked runtime/.test(message);
}

async function waitForJson(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return response.json();
    } catch {}
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class CdpSocket {
  constructor(url) {
    this.url = url;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws = new WebSocket(url);
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
      this.ws.addEventListener("message", (event) => this.handleMessage(event));
    });
  }

  async call(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP call timed out: ${method}`));
        }
      }, 12000);
    });
  }

  on(method, handler) {
    const handlers = this.listeners.get(method) || [];
    handlers.push(handler);
    this.listeners.set(method, handlers);
  }

  waitFor(method, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${method}`)), timeoutMs);
      const handler = (params) => {
        clearTimeout(timer);
        resolve(params);
      };
      this.on(method, handler);
    });
  }

  handleMessage(event) {
    const message = JSON.parse(event.data);
    if (message.id && this.pending.has(message.id)) {
      const { resolve, reject } = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result || {});
      return;
    }
    if (message.method) {
      for (const handler of this.listeners.get(message.method) || []) {
        handler(message.params || {});
      }
    }
  }

  close() {
    this.ws.close();
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
