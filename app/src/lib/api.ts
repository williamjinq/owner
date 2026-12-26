import { toast } from "sonner";
import type { OwnerApi } from "@shared/types";

declare global {
  interface Window {
    owner: OwnerApi;
  }
}

export const api = window.owner;

/** Run an action and show its error, if any, as a toast. True on success. */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
    return false;
  }
}
