"use client";

import React from "react";

/** Same grades as the website enquiry form. In-house is stored as "IH", as in the existing catalogue. */
const GRADES = [
  { value: "IP", label: "IP (Indian)" },
  { value: "BP", label: "BP (British)" },
  { value: "USP", label: "USP (United States)" },
  { value: "EP", label: "EP (European)" },
  { value: "IH", label: "IH (In-House)" },
  { value: "Working Sample", label: "Working Sample" },
];

const split = (grade: string) => grade.split(/[/,]/).map((g) => g.trim()).filter(Boolean);

/** Grade buttons for a product; several can be selected ("IP/BP/USP"). Other typed grades are kept. */
export function GradePicker({ value, onChange }: { value: string; onChange: (grade: string) => void }) {
  const selected = split(value);
  const has = (g: string) => selected.some((s) => s.toLowerCase() === g.toLowerCase());
  const toggle = (g: string) =>
    onChange((has(g) ? selected.filter((s) => s.toLowerCase() !== g.toLowerCase()) : [...selected, g]).join("/"));

  return (
    <div role="group" aria-label="Select grade" className="flex flex-wrap gap-1.5">
      {GRADES.map((g) => (
        <button
          key={g.value}
          type="button"
          aria-pressed={has(g.value)}
          onClick={() => toggle(g.value)}
          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            has(g.value) ? "border-[#00488F] bg-[#00488F] text-white" : "border-slate-300 bg-white text-slate-600 hover:border-[#00488F]"
          }`}
        >
          {g.label}
        </button>
      ))}
    </div>
  );
}
