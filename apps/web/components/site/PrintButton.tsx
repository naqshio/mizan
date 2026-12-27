"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-11 rounded-full bg-gold px-5 font-semibold text-obsidian print:hidden">
      Print or save as PDF
    </button>
  );
}
