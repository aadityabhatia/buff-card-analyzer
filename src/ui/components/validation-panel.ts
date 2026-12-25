import type { AppState } from "../store.js";
import { escapeHtml } from "../render.js";
import { validationChecks } from "../../core/selection/validation.js";

export function validationPanel(state: AppState): string {
  const validation = state.validation();
  const checks = validationChecks(state.meetings(), state.selection);
  return `<section class="panel" aria-labelledby="validation-title"><p class="eyebrow">VALIDATION</p><h2 id="validation-title">Selection check</h2><p>Day 1: ${validation.day1} / ${validation.target} · Day 2: ${validation.day2} / ${validation.target} · ${validation.exportRowCount} export rows</p>${validation.warnings.map((warning) => `<p class="warning">${escapeHtml(warning)}</p>`).join("") || '<p class="success">Selection matches the 30-meeting target for both days.</p>'}<ul class="validation-checks">${checks.map(({ label, pass }) => `<li class="${pass ? "check-pass" : "check-fail"}"><span aria-hidden="true">${pass ? "✅" : "❌"}</span> ${escapeHtml(label)} <span class="sr-only">${pass ? "Passed" : "Failed"}</span></li>`).join("")}</ul></section>`;
}
