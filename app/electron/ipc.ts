import type { OwnerApi } from "../shared/types.ts";

export type Method = Exclude<keyof OwnerApi, "onChange" | "onRun">;

/** Every call the window may make. "home" means the first argument is a home. */
export const METHODS: Record<Method, "home" | "plain"> = {
  info: "plain",
  list: "plain",
  create: "plain",
  addExisting: "plain",
  openExamples: "plain",
  remove: "home",
  pickFolder: "plain",
  decide: "home",
  addFeedback: "home",
  setGoalSetting: "home",
  setRunner: "home",
  readFile: "home",
  writeFile: "home",
  installSkill: "plain",
  run: "home",
  stop: "home",
  lastRun: "home",
  onboardInTerminal: "home",
  reveal: "home",
  openExternal: "plain",
};

export const channel = (method: Method) => `owner:${method}`;
export const CHANGE_EVENT = "owner:change";
export const RUN_EVENT = "owner:run-state";
