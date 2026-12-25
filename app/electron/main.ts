import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell } from "electron";
import type { IpcMainInvokeEvent } from "electron";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { OwnerApi } from "../shared/types.ts";
import { canonical } from "./core/files.ts";
import { realExec } from "./core/schedule.ts";
import { OwnerService } from "./core/service.ts";
import { CHANGE_EVENT, channel, METHODS, RUN_EVENT } from "./ipc.ts";
import type { Method } from "./ipc.ts";

const DEV_URL = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;
const INDEX = path.join(__dirname, "../dist/index.html");

app.setName("Owner");
// The interface is dark only; menus and dialogs should match it.
nativeTheme.themeSource = "dark";
// Before the single-instance lock, which is kept per userData folder.
if (process.env.OWNER_USER_DATA) app.setPath("userData", path.resolve(process.env.OWNER_USER_DATA));

let window: BrowserWindow | null = null;
let service: OwnerService | undefined;
let askingToQuit = false;

function send(event: string, value?: unknown): void {
  if (window && !window.isDestroyed()) window.webContents.send(event, value);
}

function createService(): OwnerService {
  const homeDir = app.getPath("home");
  // The repo's own folders in development, copies in Resources when packaged.
  const bundled = app.isPackaged ? process.resourcesPath : path.join(__dirname, "../..");
  return new OwnerService({
    userData: app.getPath("userData"),
    root: process.env.OWNER_ROOT || path.join(homeDir, "owners"),
    skillsHome: process.env.OWNER_SKILLS_HOME || homeDir,
    homeDir,
    skillsDir: path.join(bundled, "skills"),
    examplesDir: path.join(bundled, "examples"),
    launchAgentsDir: path.join(homeDir, "Library/LaunchAgents"),
    platform: process.platform,
    env: process.env,
    exec: realExec,
    onChange: () => send(CHANGE_EVENT),
    onRun: (state) => send(RUN_EVENT, state),
  });
}

async function pickFolder(message: string): Promise<string | null> {
  const options = { message, properties: ["openDirectory" as const, "createDirectory" as const] };
  const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
  return result.canceled ? null : (result.filePaths[0] ?? null);
}

function openExternal(url: string): Promise<void> {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  if (!parsed || !["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only web links can be opened.");
  }
  return shell.openExternal(parsed.href);
}

/** Only our own page, in the top frame of our own window, may call in. */
function isOurPage(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const parsed = new URL(url);
  return DEV_URL
    ? parsed.origin === new URL(DEV_URL).origin
    : parsed.protocol === "file:" && parsed.pathname === pathToFileURL(INDEX).pathname;
}

function isTrusted(event: IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame;
  return !!window && !!frame && frame === window.webContents.mainFrame && isOurPage(frame.url);
}

function registerIpc(service: OwnerService): void {
  const api: Pick<OwnerApi, Method> = {
    info: () => service.info(),
    list: () => service.list(),
    create: (input) => service.create(input),
    openExamples: () => service.openExamples(),
    remove: (home) => service.remove(home),
    decide: (home, id, decision) => service.decide(home, id, decision),
    addFeedback: (home, text) => service.addFeedback(home, text),
    setGoalSetting: (home, patch) => service.setGoalSetting(home, patch),
    setRunner: (home, patch) => service.setRunner(home, patch),
    readFile: (home, file) => service.readFile(home, file),
    writeFile: (home, file, text, before) => service.writeFile(home, file, text, before),
    installSkill: (runtime) => service.installSkill(runtime),
    run: (home, kind) => service.run(home, kind),
    stop: (home) => service.stop(home),
    lastRun: (home) => service.lastRun(home),
    onboardInTerminal: (home) => service.onboardInTerminal(home),
    pickFolder: async () => {
      const folder = await pickFolder("Choose a folder");
      return folder && canonical(folder);
    },
    addExisting: async () => {
      const folder = await pickFolder("Choose an owner's home, the folder with GOAL.md in it");
      return folder && service.add(folder);
    },
    reveal: async (home) => shell.showItemInFolder(home),
    openExternal: async (url) => openExternal(url),
  };
  for (const method of Object.keys(METHODS) as Method[]) {
    ipcMain.handle(channel(method), (event, ...args: unknown[]) => {
      if (!isTrusted(event)) throw new Error("This request was not allowed.");
      if (METHODS[method] === "home" && !service.isKnown(args[0])) {
        throw new Error("This owner is no longer in the app.");
      }
      return (api[method] as (...a: unknown[]) => unknown)(...args);
    });
  }
}

function createWindow(): void {
  const win = new BrowserWindow({
    title: "Owner",
    width: 1180,
    height: 780,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: "#050507",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 14, y: 14 },
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window = win;
  win.once("ready-to-show", () => win.show());
  win.on("page-title-updated", (event) => event.preventDefault());
  win.on("closed", () => {
    if (window === win) window = null;
  });
  void (DEV_URL ? win.loadURL(DEV_URL) : win.loadFile(INDEX));
}

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.on("will-navigate", (event) => {
    // Vite reloads the page by navigating to the same address.
    if (!(DEV_URL && event.url === contents.getURL())) event.preventDefault();
  });
});

function showWindow(): void {
  if (!window) return createWindow();
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

async function confirmQuit(runner: OwnerService["runner"]): Promise<void> {
  const { count } = runner;
  const { response } = await dialog.showMessageBox({
    type: "question",
    message: count === 1 ? "An owner is still running" : `${count} owners are still running`,
    detail: "Quitting stops the work in progress. Scheduled runs are not affected.",
    buttons: ["Stop and quit", "Cancel"],
    defaultId: 1,
    cancelId: 1,
  });
  if (response !== 0) return;
  await runner.stopAll();
  app.quit();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", showWindow);
  app.on("activate", showWindow);
  app.on("will-quit", () => service?.close());
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("before-quit", (event) => {
    if (!service?.runner.count) return;
    event.preventDefault();
    if (askingToQuit) return;
    askingToQuit = true;
    void confirmQuit(service.runner).finally(() => (askingToQuit = false));
  });
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
        { role: "fileMenu" },
        { role: "editMenu" },
        { role: "viewMenu" },
        { role: "windowMenu" },
      ]),
    );
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, allow) => allow(false));
    service = createService();
    registerIpc(service);
    createWindow();
    service.start();
  });
}
