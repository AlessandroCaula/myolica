// Events Myolica.app's menus send the page (app/macos/main.swift `showInPage`): its menu shortcuts (⌘E, ⌘N, ⌘,)
// also work while typing in a field, where the page's one-key shortcuts don't.

export const EDIT_EVENT = "myolica:edit";
export const ADD_EVENT = "myolica:add";
export const SETTINGS_EVENT = "myolica:settings";

type Bridge = { postMessage(value: boolean): void };
type AppBridge = { webkit?: { messageHandlers?: { ready?: Bridge; busy?: Bridge } }; myolicaBusy?: () => boolean };
const app = () => (window as Window & AppBridge).webkit?.messageHandlers;

/** Tells Myolica.app the dashboard is drawn and listening for its menu events (it keeps one asked for before). */
export function tellAppReady(ready: boolean) {
  app()?.ready?.postMessage(ready);
}

// Busy: unsaved work open (edit mode, Settings) or a save on its way. Myolica.app keeps a closed window's page until
// it isn't, and asks with `myolicaBusy()` as the window closes (a message could arrive too late then).
let editing = false;
let saving = 0;
let told = false;
let telling = false;
const busy = () => editing || saving > 0;
(window as Window & AppBridge).myolicaBusy = busy;

/** Says a change, once things settle: a save chained right after another (the to-do list) stays one busy stretch. */
function tellBusy() {
  if (telling) return;
  telling = true;
  setTimeout(() => {
    telling = false;
    if (busy() === told) return;
    told = busy();
    app()?.busy?.postMessage(told);
  });
}

/** Unsaved work open or closed (edit mode, Settings). */
export function tellAppEditing(on: boolean) {
  editing = on;
  tellBusy();
}

/** Counts a write while it's on its way. */
export function trackSave<T>(write: Promise<T>): Promise<T> {
  saving++;
  tellBusy();
  return write.finally(() => {
    saving--;
    tellBusy();
  });
}
