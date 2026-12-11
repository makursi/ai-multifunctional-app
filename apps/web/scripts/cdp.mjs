import { classify } from "./cdp-response.mjs";

const CONNECT_TIMEOUT_MS = 10_000;

const COMMAND_TIMEOUT_MS = 30_000;

const PROBE_TIMEOUT_MS = 2_000;

const startCommand = (port) => `CDP_PORT=${port} pnpm --filter @toolbox/web instrument-browser`;

const gone = (port, what) =>
  `the browser on port ${port} is gone: ${what}\nStart it again with:\n  ${startCommand(port)}\n(a browser that dies mid-run is a failure, never a restart)`;

const STILL = `(() => {
  if (window.__stillness === undefined) {
    window.__stillness = { mutations: 0 };
    new MutationObserver((records) => {
      window.__stillness.mutations += records.length;
    }).observe(document.body, { attributes: true, characterData: true, childList: true, subtree: true });
  }
  return JSON.stringify({
    animating: document.getAnimations().filter((a) => a.playState === 'running').length,
    mutations: window.__stillness.mutations,
    ready: document.readyState === 'complete',
    resources: performance.getEntriesByType('resource').length,
  });
})()`;

const STILLNESS_ATTEMPTS = 40;
const STILLNESS_INTERVAL_MS = 100;

export async function connect(port) {
  if (typeof WebSocket === "undefined") {
    throw new Error("This check needs Node 22+ (global WebSocket). `node --version` first.");
  }

  let targets;
  try {
    const listing = await fetch(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(CONNECT_TIMEOUT_MS),
    });
    targets = await listing.json();
  } catch (cause) {
    throw new Error(
      gone(
        port,
        `nothing answered http://127.0.0.1:${port}/json/list (${
          cause instanceof Error ? cause.message : String(cause)
        })`,
      ),
      { cause: cause },
    );
  }
  if (!Array.isArray(targets)) {
    throw new Error(
      `http://127.0.0.1:${port}/json/list answered, but not with a list of targets — something else is on that port`,
    );
  }
  const page = targets.find((target) => target.type === "page");
  if (!page)
    throw new Error(
      `No page target on port ${port}: start the instruments' browser with\n  ${startCommand(port)}`,
    );

  return attach(port, page.webSocketDebuggerUrl);
}

async function closeTab(port, id) {
  try {
    await fetch(`http://127.0.0.1:${port}/json/close/${id}`, {
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
  } catch {}
}

export async function openTab(port) {
  if (typeof WebSocket === "undefined") {
    throw new Error("This check needs Node 22+ (global WebSocket). `node --version` first.");
  }

  let target;
  try {
    const created = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
      method: "PUT",
      signal: AbortSignal.timeout(CONNECT_TIMEOUT_MS),
    });
    if (!created.ok) throw new Error(`answered ${created.status}`);
    target = await created.json();
  } catch (cause) {
    throw new Error(
      gone(
        port,
        `PUT http://127.0.0.1:${port}/json/new?about:blank did not open a tab (${
          cause instanceof Error ? cause.message : String(cause)
        })`,
      ),
      { cause: cause },
    );
  }
  if (typeof target?.id !== "string" || typeof target?.webSocketDebuggerUrl !== "string") {
    throw new Error(
      `http://127.0.0.1:${port}/json/new answered, but not with a tab — something else is on that port`,
    );
  }

  let client;
  try {
    client = await attach(port, target.webSocketDebuggerUrl);
  } catch (cause) {
    await closeTab(port, target.id);
    throw cause;
  }

  return {
    ...client,
    close: async () => {
      client.close();
      await closeTab(port, target.id);
    },
  };
}

async function attach(port, socketUrl) {
  const socket = new WebSocket(socketUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`the DevTools socket on port ${port} never opened`)),
      CONNECT_TIMEOUT_MS,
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
        reject(new Error(`the DevTools socket on port ${port} failed to open`));
      },
      { once: true },
    );
  });

  let id = 0;
  const pending = new Map();

  const settle = (key, answer) => {
    const entry = pending.get(key);
    if (entry === undefined) return;
    clearTimeout(entry.timer);
    pending.delete(key);
    answer(entry);
  };

  const abandon = (reason) => {
    for (const key of pending.keys()) {
      settle(key, (entry) => entry.reject(new Error(gone(port, `${reason} — command in flight`))));
    }
  };

  socket.addEventListener("message", (event) => {
    const response = JSON.parse(event.data);

    if (response.id === undefined) return;
    settle(response.id, (entry) => {
      const verdict = classify(response);
      if (verdict.ok) entry.resolve(response);
      else entry.reject(new Error(`${entry.method}: ${verdict.reason}`));
    });
  });
  socket.addEventListener("close", () => abandon("the DevTools socket closed"));
  socket.addEventListener("error", () => abandon("the DevTools socket errored"));

  const command = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const next = ++id;
      const timer = setTimeout(
        () =>
          settle(next, (entry) =>
            entry.reject(new Error(`${method} went unanswered for ${COMMAND_TIMEOUT_MS}ms`)),
          ),
        COMMAND_TIMEOUT_MS,
      );
      pending.set(next, { method, reject, resolve, timer });
      socket.send(JSON.stringify({ id: next, method, params }));
    });

  const alive = async () => {
    try {
      await fetch(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
    } catch {
      throw new Error(
        gone(
          port,
          `nothing answered http://127.0.0.1:${port}/json/version in ${PROBE_TIMEOUT_MS}ms`,
        ),
      );
    }
  };

  const send = async (method, params = {}) => {
    if (method === "Page.navigate") await alive();
    const response = await command(method, params);

    const failure = response.result?.errorText;
    if (method === "Page.navigate" && typeof failure === "string" && failure !== "") {
      throw new Error(`the page did not load: ${failure} (${params.url})`);
    }
    return response;
  };

  const evaluate = async (expression) => {
    const response = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.result?.exceptionDetails) {
      throw new Error(response.result.exceptionDetails.exception?.description ?? "evaluate failed");
    }
    return response.result?.result?.value;
  };

  const waitForHydration = async () => {
    for (let attempt = 0; attempt < 60; attempt++) {
      const hydrated = await evaluate(
        `[...document.querySelectorAll('body *')].some((element) =>
          Object.keys(element).some((key) => key.startsWith('__reactFiber')),
        )`,
      );
      if (hydrated === true) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("the page never hydrated: React's bookkeeping never appeared");
  };

  const waitForStillness = async () => {
    let previous = null;
    for (let attempt = 0; attempt < STILLNESS_ATTEMPTS; attempt++) {
      const sample = JSON.parse(await evaluate(STILL));
      if (
        sample.ready &&
        sample.animating === 0 &&
        previous !== null &&
        sample.mutations === previous.mutations &&
        sample.resources === previous.resources
      ) {
        return;
      }
      previous = sample;
      await new Promise((resolve) => setTimeout(resolve, STILLNESS_INTERVAL_MS));
    }
    throw new Error(
      `the page never stopped changing: ${STILLNESS_ATTEMPTS} samples of ${STILLNESS_INTERVAL_MS}ms without a still document — a reading taken while the page is still moving is not a reading`,
    );
  };

  const navigate = async (url, { beforeHydration } = {}) => {
    await send("Page.navigate", { url });
    if (beforeHydration !== undefined) await beforeHydration();
    await waitForHydration();
    await waitForStillness();
  };

  const setFile = async (selector, paths) => {
    const document = await send("DOM.getDocument", { depth: 1 });
    const input = await send("DOM.querySelector", {
      nodeId: document.result.root.nodeId,
      selector,
    });
    if (!input.result?.nodeId) throw new Error(`no file input matching ${selector}`);
    const files = Array.isArray(paths) ? paths : [paths];
    await send("DOM.setFileInputFiles", { files, nodeId: input.result.nodeId });
  };

  await send("Page.enable");
  await send("Runtime.enable");

  return {
    close: () => socket.close(),
    evaluate,
    navigate,
    send,
    setFile,
    settle: waitForStillness,
  };
}
