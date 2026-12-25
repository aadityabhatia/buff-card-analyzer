export function exportFilename(
  fileNameBase: string,
  format: "markdown" | "csv",
): string {
  const withoutExtension = fileNameBase.replace(/\.[^.]*$/, "");
  const safeBase = withoutExtension
    // eslint-disable-next-line no-control-regex -- File names must not contain ASCII control characters.
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/[. ]+$/g, "")
    .trim();
  return `${safeBase || "schedule"}_schedule.${format === "markdown" ? "md" : "csv"}`;
}
