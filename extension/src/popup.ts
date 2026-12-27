import { STORAGE_LAST, STORAGE_ORIGIN, isVerifyResult, statusLabel, verify, type VerifyResult } from "./shared.js";

const resultEl = document.getElementById("result") as HTMLElement;
const form = document.getElementById("form") as HTMLFormElement;
const textEl = document.getElementById("text") as HTMLTextAreaElement;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(href: string, text: string): HTMLAnchorElement {
  const a = el("a", text);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}

/** Renders with textContent only: API text is never interpreted as HTML. */
function render(result: VerifyResult): void {
  resultEl.replaceChildren();
  const card = el("div", undefined, "card");
  card.append(el("p", statusLabel(result.status), result.status === "matched" ? "ok" : "warn"));
  if (result.claim) {
    const c = result.claim;
    card.append(el("strong", c.claimText), el("p", c.summary));
    if (c.approvedBy) card.append(el("p", `Verified by ${c.approvedBy.title} ${c.approvedBy.name}, ${c.approvedBy.institution}`, "muted"));
    if (c.citations.length) card.append(el("p", `Sources: ${c.citations.map((s) => s.reference).join("; ")}`, "muted"));
    const links = el("p");
    links.append(link(c.pageUrl, "Full context"), document.createTextNode(" · "), link(c.cardUrl, "Evidence card"));
    card.append(links);
  } else {
    card.append(el("p", "MIZAN has no scholar-approved verdict for this yet. It never shows AI guesses as verdicts."));
  }
  card.append(el("p", `Citations: ${result.audit.citationCount} · approvals: ${result.audit.approvals}${result.similarity !== null ? ` · similarity ${Math.round(result.similarity * 100)}%` : ""}`, "muted"));
  resultEl.append(card);
}

function renderError(message: string): void {
  resultEl.replaceChildren(el("p", message, "warn"));
}

async function origin(): Promise<string | null> {
  const stored = await chrome.storage.sync.get(STORAGE_ORIGIN);
  return typeof stored[STORAGE_ORIGIN] === "string" ? (stored[STORAGE_ORIGIN] as string) : null;
}

document.getElementById("options")?.addEventListener("click", (e) => {
  e.preventDefault();
  void chrome.runtime.openOptionsPage();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  void (async () => {
    const o = await origin();
    if (!o) return renderError("Set the MIZAN address in Settings first.");
    if (textEl.value.trim().length < 8) return renderError("Enter at least one full sentence.");
    resultEl.replaceChildren(el("p", "Checking…", "muted"));
    try {
      render(await verify(o, textEl.value));
    } catch (error) {
      renderError(error instanceof Error ? error.message : "Lookup failed");
    }
  })();
});

void (async () => {
  await chrome.action.setBadgeText({ text: "" });
  const stored = await chrome.storage.session.get(STORAGE_LAST);
  const last = stored[STORAGE_LAST] as { text?: string; result?: unknown; error?: string } | undefined;
  if (!last) return;
  if (last.text) textEl.value = last.text;
  if (last.error) renderError(last.error);
  else if (isVerifyResult(last.result)) render(last.result);
})();
