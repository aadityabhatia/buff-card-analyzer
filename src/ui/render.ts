export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
}

export function renderInto(
  root: HTMLElement,
  template: string,
  handlers: {
    onChange?: (event: Event) => void;
    onClick?: (event: Event) => void;
    onSubmit?: (event: Event) => void;
  } = {},
): void {
  root.innerHTML = template;
  root.onchange = handlers.onChange ?? null;
  root.onclick = handlers.onClick ?? null;
  root.onsubmit = handlers.onSubmit ?? null;
}
