import { STORAGE_ORIGIN, normalizeOrigin } from "./shared.js";

const form = document.getElementById("form") as HTMLFormElement;
const input = document.getElementById("origin") as HTMLInputElement;
const status = document.getElementById("status") as HTMLElement;

void chrome.storage.sync.get(STORAGE_ORIGIN).then(async (stored) => {
  if (typeof stored[STORAGE_ORIGIN] === "string") {
    input.value = stored[STORAGE_ORIGIN] as string;
    return;
  }
  // Packages downloaded from a MIZAN site include defaults.json with that site's address.
  const defaults: unknown = await fetch(chrome.runtime.getURL("defaults.json"))
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const origin = typeof defaults === "object" && defaults !== null && "origin" in defaults ? normalizeOrigin(String(defaults.origin)) : null;
  if (origin) input.value = origin;
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const origin = normalizeOrigin(input.value);
  if (!origin) {
    status.textContent = "Enter an https address.";
    return;
  }
  // Host access is requested only for the one origin the user chose (least privilege).
  void chrome.permissions.request({ origins: [`${origin}/*`] }).then(async (granted) => {
    if (!granted) {
      status.textContent = "Permission was not granted, so the extension cannot contact MIZAN.";
      return;
    }
    await chrome.storage.sync.set({ [STORAGE_ORIGIN]: origin });
    status.textContent = `Saved. Lookups go to ${origin}.`;
  });
});
