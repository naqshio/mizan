/**
 * F15 embeddable citation widget, served as plain JavaScript from /widget.js.
 *
 * Usage on any site:
 *   <div data-mizan-claim="claim-slug"></div>
 *   <script src="https://<mizan-host>/widget.js" async></script>
 *
 * Renders inside a closed Shadow DOM so host-page CSS cannot alter it, uses textContent only
 * (no HTML from the API is ever interpreted) and reads the public, CORS-enabled claims API.
 */
export const WIDGET_JS = String.raw`(function () {
  "use strict";
  var script = document.currentScript;
  var origin = script && script.src ? new URL(script.src).origin : "";
  if (!origin) return;
  var CSS = ":host{all:initial;display:block;font:14px/1.5 system-ui,sans-serif;color:#F3EEE2}" +
    ".card{background:#0B1010;border:1px solid #24302F;border-top:4px solid #D6B46E;border-radius:10px;padding:14px;max-width:560px}" +
    ".brand{color:#D6B46E;font-weight:700;letter-spacing:2px;font-size:12px}.verdict{display:inline-block;background:#075C49;color:#F3EEE2;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}" +
    ".claim{font-weight:700;margin:8px 0 4px}.muted{color:#A3ADA8;font-size:12px}a{color:#D6B46E}";
  var LABELS = { authentic: "Authentic", misattributed: "Misattributed", fabricated: "Fabricated", out_of_context: "Out of context", distorted: "Distorted", sound: "Sound", unsupported: "Unsupported" };
  function el(tag, text, cls) { var n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; }
  function render(host, data) {
    var root = host.attachShadow({ mode: "closed" });
    var style = el("style"); style.textContent = CSS; root.appendChild(style);
    var card = el("div", "", "card");
    var head = el("div"); head.appendChild(el("span", "MIZAN  ", "brand")); head.appendChild(el("span", LABELS[data.verdict] || data.verdict, "verdict"));
    card.appendChild(head);
    card.appendChild(el("div", data.claimText, "claim"));
    card.appendChild(el("div", (data.summary && (data.summary.en || "")) || ""));
    var sources = (data.citations || []).map(function (c) { return c.reference; }).join("; ");
    if (sources) card.appendChild(el("div", "Sources: " + sources, "muted"));
    var by = data.approvedBy || data.author;
    if (by) card.appendChild(el("div", "Verified by " + by.title + " " + by.name + ", " + by.institution, "muted"));
    var a = el("a", "Full context and sources"); a.href = data.pageUrl; a.target = "_blank"; a.rel = "noopener";
    card.appendChild(a);
    root.appendChild(card);
  }
  var nodes = document.querySelectorAll("[data-mizan-claim]:not([data-mizan-ready])");
  Array.prototype.forEach.call(nodes, function (host) {
    host.setAttribute("data-mizan-ready", "1");
    var slug = host.getAttribute("data-mizan-claim") || "";
    if (!/^[a-z0-9-]{3,90}$/.test(slug)) return;
    fetch(origin + "/api/v1/claims/" + slug, { headers: { accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { if (data && data.slug) render(host, data); })
      .catch(function () {});
  });
})();
`;
