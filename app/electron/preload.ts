import { contextBridge, ipcRenderer } from "electron";
import type { OwnerApi, RunState } from "../shared/types.ts";
import { CHANGE_EVENT, channel, METHODS, RUN_EVENT } from "./ipc.ts";
import type { Method } from "./ipc.ts";

async function call(method: Method, args: unknown[]): Promise<unknown> {
  try {
    return await ipcRenderer.invoke(channel(method), ...args);
  } catch (err) {
    // Electron wraps the message; the window should show only the plain part.
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(message.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, ""));
  }
}

function subscribe<T>(event: string, cb: (value: T) => void): () => void {
  const listener = (_event: unknown, value: T) => cb(value);
  ipcRenderer.on(event, listener);
  return () => {
    ipcRenderer.removeListener(event, listener);
  };
}

const calls = Object.fromEntries(
  (Object.keys(METHODS) as Method[]).map((method) => [method, (...args: unknown[]) => call(method, args)]),
) as unknown as Pick<OwnerApi, Method>;

const api: OwnerApi = {
  ...calls,
  onChange: (cb) => subscribe<void>(CHANGE_EVENT, () => cb()),
  onRun: (cb) => subscribe<RunState>(RUN_EVENT, cb),
};

contextBridge.exposeInMainWorld("owner", api);
