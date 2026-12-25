import fixture from "../../fixtures/example-buff-card.ics?raw";
import {
  fireEvent,
  getAllByRole,
  getByLabelText,
  getByRole,
  getByText,
  waitFor,
} from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../main.js";
import { parseIcs } from "../core/parse/parse-ics.js";
import { formatDate } from "../core/export/format-dates.js";
import { exportCsv } from "../core/export/export-csv.js";
import { exportMarkdown } from "../core/export/export-markdown.js";
import { schedule30 } from "../ui/components/schedule-30.js";
import { AppState } from "../ui/store.js";

const root = (): HTMLElement => {
  const shell = document.createElement("app-shell");
  document.body.append(shell);
  return shell;
};

let originalCreateObjectUrl: PropertyDescriptor | undefined;
let originalClipboard: PropertyDescriptor | undefined;
let originalExecCommand: PropertyDescriptor | undefined;

async function upload(
  shell: HTMLElement,
  contents = fixture,
  name = "2027-2_Buff_Card.ics",
) {
  const file = new File([contents], name, { type: "text/calendar" });
  Object.defineProperty(file, "text", { value: async () => contents });
  const input = getByLabelText(
    shell,
    "Choose an ICS calendar file",
  ) as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() =>
    expect(shell.querySelector(".upload-panel")?.textContent).toContain(
      `Loaded: ${name}`,
    ),
  );
}

function validationText(shell: HTMLElement): string {
  return (
    shell.querySelector('[aria-labelledby="validation-title"]')?.textContent ??
    ""
  );
}

function ruleText(shell: HTMLElement, ruleId: string): string {
  return (
    shell
      .querySelector<HTMLInputElement>(`input[data-rule="${ruleId}"]`)
      ?.closest("label")?.textContent ?? ""
  );
}

afterEach(() => {
  document.body.innerHTML = "";
  if (originalCreateObjectUrl)
    Object.defineProperty(URL, "createObjectURL", originalCreateObjectUrl);
  else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
  originalCreateObjectUrl = undefined;
  if (originalClipboard)
    Object.defineProperty(navigator, "clipboard", originalClipboard);
  else delete (navigator as unknown as { clipboard?: Clipboard }).clipboard;
  originalClipboard = undefined;
  if (originalExecCommand)
    Object.defineProperty(document, "execCommand", originalExecCommand);
  else delete (document as unknown as { execCommand?: unknown }).execCommand;
  originalExecCommand = undefined;
  try {
    window.location.hash = "";
  } catch {
    /* ignore */
  }
  vi.restoreAllMocks();
});

describe("UI workflow", () => {
  it("renders the updated hero heading and supporting text", () => {
    const shell = root();

    expect(shell.querySelector(".hero h1")?.textContent).toBe(
      "Buff Card Analyzer",
    );
    expect(shell.querySelector(".hero-inner > p")?.textContent).toBe(
      "Choose your drops, share the link, and export to Markdown or CSV.",
    );
    expect(shell.querySelector(".hero .eyebrow")).toBeNull();
  });

  it("shows only the upload surface before a file is selected", () => {
    const shell = root();
    expect(getByRole(shell, "status").textContent).toContain(
      "Select a Buff Card to begin.",
    );
    expect(shell.querySelector(".upload-panel")).not.toBeNull();
    expect(shell.querySelector(".cleanup-panel")).toBeNull();
    expect(shell.querySelector(".at-a-glance")).toBeNull();
    expect(shell.querySelector(".meeting-list-panel")).toBeNull();
    expect(shell.querySelector(".bottom-row")).toBeNull();
    expect(shell.querySelector(".copy-feedback")).toBeNull();
    expect(shell.querySelector(".top-row")?.children).toHaveLength(1);
    expect(shell.querySelector("footer")?.textContent).toContain(
      "Privacy Statement: All processing takes place locally within your browser. There is no data transmission or server-side processing or tracking or advertisements in any form. Enjoy!",
    );
    const githubLink = shell.querySelector<HTMLAnchorElement>(
      "footer .github-link",
    );
    expect(githubLink?.getAttribute("href")).toBe(
      "https://github.com/aadityabhatia/buff-card-analyzer",
    );
    expect(githubLink?.textContent).toBe("Source on GitHub");
  });

  it("replaces the upload note with the loaded filename after upload", async () => {
    const shell = root();
    const uploadPanelText = () =>
      shell.querySelector(".upload-panel")?.textContent ?? "";

    expect(uploadPanelText()).toContain(
      "Upload the buff card from AMS here. All information processed locally.",
    );
    expect(uploadPanelText()).not.toContain("Loaded:");
    expect(shell.querySelector(".file-name")?.textContent).toBe(
      "No file selected",
    );

    await upload(shell, fixture, "loaded&card.ics");

    expect(uploadPanelText()).toContain("Loaded: loaded&card.ics");
    expect(uploadPanelText()).not.toContain(
      "Upload the buff card from AMS here",
    );
    expect(shell.querySelector(".file-name")).toBeNull();
  });

  it("shows the URL-sharing hint in the export panel after upload", async () => {
    const shell = root();
    await upload(shell);

    expect(shell.querySelector(".export-panel .share-hint")?.textContent).toBe(
      "Share: your schedule lives in the URL — copy the link from the address bar and send it to anyone. Anyone with the link sees the same schedule.",
    );
  });

  it("shows selected and total meetings in the count cards", async () => {
    const shell = root();
    await upload(shell);

    const cards = shell.querySelectorAll(".count-cards p");
    expect(cards[0]?.textContent).toContain("34 / 40");
    expect(cards[0]?.textContent).toContain("Day 1 meetings");
    expect(cards[1]?.textContent).toContain("33 / 40");
    expect(cards[1]?.textContent).toContain("Day 2 meetings");
  });

  it("shows the privacy statement before and after upload", async () => {
    const shell = root();
    const privacyStatement =
      "Privacy Statement: All processing takes place locally within your browser. There is no data transmission or server-side processing or tracking or advertisements in any form. Enjoy!";
    expect(shell.querySelector("footer")?.textContent).toContain(
      privacyStatement,
    );
    const githubLink = shell.querySelector<HTMLAnchorElement>(
      "footer .github-link",
    );
    expect(githubLink?.getAttribute("href")).toBe(
      "https://github.com/aadityabhatia/buff-card-analyzer",
    );
    expect(githubLink?.textContent).toBe("Source on GitHub");
    await upload(shell);
    expect(shell.querySelector("footer")?.textContent).toContain(
      privacyStatement,
    );
  });

  it("disables copy and reports an error when clipboard writing is unavailable", async () => {
    originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    const shell = root();
    await upload(shell);

    const markdownButton = getByRole(shell, "button", {
      name: "Copy Markdown",
    }) as HTMLButtonElement;
    const csvButton = getByRole(shell, "button", {
      name: "Copy CSV",
    }) as HTMLButtonElement;
    expect(markdownButton.disabled).toBe(true);
    expect(csvButton.disabled).toBe(true);
    expect(shell.querySelector(".clipboard-hint")?.textContent).toBe(
      "Clipboard write is unavailable on this origin (e.g. plain HTTP). Use Download instead.",
    );

    // Native disabled buttons suppress click events; enable it only to exercise
    // the handler's defensive unavailable-clipboard branch.
    markdownButton.disabled = false;
    fireEvent.click(markdownButton);
    await waitFor(() =>
      expect(shell.querySelector(".copy-feedback")?.textContent).toBe(
        "Clipboard is unavailable on this origin. Use the download buttons instead.",
      ),
    );
    expect(
      shell.querySelector(".copy-feedback")?.classList.contains("is-error"),
    ).toBe(true);
    expect(shell.textContent).not.toContain("Copied to clipboard");
  });

  it("reports a copy error when clipboard writing and the fallback both fail", async () => {
    originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error("denied")),
      },
    });
    originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn(() => false),
    });
    const shell = root();
    await upload(shell);

    fireEvent.click(getByRole(shell, "button", { name: "Copy Markdown" }));
    await waitFor(() => {
      const feedback = shell.querySelector(".copy-feedback");
      expect(feedback?.textContent).toBe(
        "Copy failed. Use the download buttons instead.",
      );
      expect(feedback?.classList.contains("is-error")).toBe(true);
    });
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("uploads the first file, shows counts, and keeps count warnings non-blocking", async () => {
    const shell = root();
    const thirtyNineDay1 = [
      "BEGIN:VCALENDAR",
      ...Array.from({ length: 39 }, (_, index) => [
        "BEGIN:VEVENT",
        `DTSTART:2027${index < 28 ? "01" : "02"}${String((index % 28) + 1).padStart(2, "0")}T100000`,
        `SUMMARY:1-${index + 1} Class ${index + 1}`,
        "END:VEVENT",
      ]).flat(),
      "END:VCALENDAR",
    ].join("\r\n");
    await upload(shell, thirtyNineDay1, "short.ics");

    expect(shell.textContent).toContain("39 class days");
    expect(shell.textContent).toContain("First day: 2027-01-01");
    expect(shell.textContent).toContain("Last day: 2027-02-11");
    expect(shell.textContent).toContain(
      "Day 1: 39 (expected 40). Processing continues.",
    );
    expect(shell.textContent).toContain("Loaded: short.ics");
    expect(
      (
        getByRole(shell, "button", {
          name: "Download CSV",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it("syncs uploaded state to the URL hash and restores it in a fresh shell", async () => {
    const originalShell = root();
    await upload(originalShell);

    await waitFor(() => expect(window.location.hash).toMatch(/^#[dr]/));
    originalShell.remove();

    // The standalone share hash restores the calendar without uploading the ICS again.
    const restoredShell = root();
    await waitFor(() =>
      expect(restoredShell.textContent).toContain(
        "80 meetings · 34 Day 1 · 33 Day 2",
      ),
    );
    expect(restoredShell.textContent).toContain("First day: 2026-08-17");
    expect(restoredShell.textContent).toContain("Last day: 2026-12-14");
    expect(
      restoredShell.querySelectorAll('button[data-action="selection"]'),
    ).toHaveLength(80);
  });

  it("shows a warning for an invalid share hash", async () => {
    window.location.hash = "#rbogus";
    const shell = root();

    await waitFor(() =>
      expect(getByRole(shell, "alert").textContent).toContain(
        "The shared schedule link is invalid or unsupported.",
      ),
    );
    expect(getByRole(shell, "status").textContent).toContain(
      "The shared schedule link is invalid or unsupported.",
    );
  });

  it("shows four validation checks and updates cleanup and full-week checks", async () => {
    const shell = root();
    await upload(shell);
    const checks = () => [
      ...shell.querySelectorAll<HTMLLIElement>("ul.validation-checks li"),
    ];

    expect(checks()).toHaveLength(4);
    expect(
      checks().every((item) => /[✅❌]/u.test(item.textContent ?? "")),
    ).toBe(true);
    expect(checks()[0]?.textContent).toContain("❌");
    expect(checks()[1]?.textContent).toContain("❌");
    expect(checks()[2]?.textContent).toContain("✅");
    expect(checks()[3]?.textContent).toContain("✅");

    for (const day of ["Day 1,", "Day 2,"]) {
      const toUnselect = day === "Day 1," ? 4 : 3;
      for (let count = 0; count < toUnselect; count++) {
        const selectedPoints = [
          ...shell.querySelectorAll<HTMLButtonElement>(
            'button[data-action="selection"][aria-pressed="true"]',
          ),
        ].filter((button) => button.getAttribute("aria-label")?.includes(day));
        expect(selectedPoints.length).toBeGreaterThan(0);
        fireEvent.click(selectedPoints[0]!);
      }
    }
    expect(checks().every((item) => item.textContent?.includes("✅"))).toBe(
      true,
    );

    const deanPrime = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 15"]',
    );
    expect(deanPrime).not.toBeNull();
    fireEvent.click(deanPrime!);
    expect(checks()[3]?.textContent).toContain("❌");
    const selectedDeanPrime = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-pressed="true"][aria-label*="Day 2, meeting 15"]',
    );
    expect(selectedDeanPrime).not.toBeNull();
    fireEvent.click(selectedDeanPrime!);
    expect(checks()[3]?.textContent).toContain("✅");

    const selectedWeekCounts = new Map<string, number>();
    for (const point of shell.querySelectorAll<HTMLButtonElement>(
      'button[data-action="selection"][aria-pressed="true"]',
    )) {
      const week = /ISO week \d+/u.exec(
        point.getAttribute("aria-label") ?? "",
      )?.[0];
      if (week)
        selectedWeekCounts.set(week, (selectedWeekCounts.get(week) ?? 0) + 1);
    }
    const droppedFriday = [
      ...shell.querySelectorAll<HTMLButtonElement>(
        'button[data-action="selection"][aria-pressed="false"][aria-label^="Friday,"]',
      ),
    ].find((button) => {
      const week = /ISO week \d+/u.exec(
        button.getAttribute("aria-label") ?? "",
      )?.[0];
      return week !== undefined && selectedWeekCounts.get(week) === 4;
    });
    expect(droppedFriday).not.toBeNull();
    fireEvent.click(droppedFriday!);
    const weekCheck = checks().find((item) =>
      /week/i.test(item.textContent ?? ""),
    );
    expect(weekCheck?.textContent).toContain("❌");
  });

  it("shows the no-class-meetings warning and disables exports", async () => {
    const shell = root();
    const nonClassEvents = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "DTSTART:20270101T100000",
      "SUMMARY:Reorgy Day",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "DTSTART:20270102T100000",
      "SUMMARY:B\\;500th Night",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    await upload(shell, nonClassEvents, "non-class.ics");

    await waitFor(() => {
      expect(getByRole(shell, "status").textContent).toContain(
        "no class days found",
      );
      for (const name of [
        "Download Markdown",
        "Download CSV",
        "Copy Markdown",
        "Copy CSV",
      ]) {
        expect(
          (getByRole(shell, "button", { name }) as HTMLButtonElement).disabled,
        ).toBe(true);
      }
      expect(shell.textContent).toContain("0 meetings · 0 selected");
    });
  });

  it("recomputes rule provenance when a cleanup recommendation is overridden", async () => {
    const shell = root();
    await upload(shell);
    expect(shell.textContent).toContain("80 class days");
    expect(shell.textContent).toContain("First day: 2026-08-17");
    expect(shell.textContent).toContain("Last day: 2026-12-14");
    expect(
      shell.querySelector(".calendar-header small")?.parentElement?.textContent,
    ).toContain("W34 17AUG");
    expect(validationText(shell)).toContain(
      "Day 1: 34 / 30 · Day 2: 33 / 30 · 34 export rows",
    );
    expect(validationText(shell)).toContain(
      "Selection: Day 1 34 and Day 2 33 (target 30 each). Export will contain 34 rows.",
    );
    expect(ruleText(shell, "dean-prime")).toContain("4 removed");
    expect(ruleText(shell, "friday-drop")).toContain("8 removed");
    expect(ruleText(shell, "final-meeting")).toContain("1 removed");
    expect(shell.textContent).toContain("80 meetings · 34 Day 1 · 33 Day 2");
    expect(
      shell.querySelectorAll('button[data-action="selection"]'),
    ).toHaveLength(80);
    expect(
      shell.querySelectorAll(
        'button[data-action="selection"][aria-pressed="true"]',
      ),
    ).toHaveLength(67);
    expect(
      shell.querySelectorAll(
        'button[data-action="selection"][aria-pressed="false"]',
      ),
    ).toHaveLength(13);
    expect(shell.querySelector('[id="candidates"]')).toBeNull();
    expect(shell.textContent).not.toContain("Candidate meetings");

    const deanRule = shell.querySelector<HTMLInputElement>(
      'input[data-rule="dean-prime"]',
    )!;
    fireEvent.click(deanRule);
    await waitFor(() =>
      expect(ruleText(shell, "dean-prime")).toContain("4 would remove"),
    );
    // The overlapping Friday rule continues filtering these meetings.
    expect(validationText(shell)).toContain(
      "Day 1: 34 / 30 · Day 2: 33 / 30 · 34 export rows",
    );
    expect(shell.textContent).not.toContain("Meetings: Day 1");
    expect(
      shell.querySelectorAll('button[data-action="selection"]'),
    ).toHaveLength(80);
  });

  it("projects selected meetings into 30 canonical rows and pads empty cells", () => {
    const state = new AppState();
    state.loadFile(parseIcs(fixture, "schedule.ics"));
    state.selectAll(false);
    const day1 = state.meetings().find(({ dayType }) => dayType === "1")!;
    const day2 = state
      .meetings()
      .filter(({ dayType }) => dayType === "2")
      .slice(0, 2);
    state.selectMeeting(day1.id, true);
    day2.forEach(({ id }) => state.selectMeeting(id, true));

    const container = document.createElement("div");
    container.innerHTML = schedule30(state);
    document.body.append(container);
    const rows = getAllByRole(container, "row");
    expect(rows).toHaveLength(31);
    expect(container.querySelector("h2.eyebrow")?.textContent).toBe(
      "PROJECTED PAIRS",
    );
    expect(
      [...container.querySelectorAll("thead th")].map((header) =>
        header.textContent?.trim(),
      ),
    ).toEqual(["Meeting", "Day 1", "Day 2"]);
    expect(container.querySelectorAll(".date-link")).toHaveLength(3);
    expect(container.querySelectorAll(".date-link[title]")).toHaveLength(3);
    expect(container.querySelector(".day-cue")).toBeNull();
    expect(rows[1]?.textContent).toContain(formatDate(day1.date));
    expect(rows[1]?.textContent).toContain(formatDate(day2[0]!.date));
    expect(
      rows[2]?.querySelectorAll('span[aria-label="Empty padded cell"]'),
    ).toHaveLength(1);
    expect(state.validation().exportRowCount).toBe(2);
  });

  it("downloads markdown and CSV payloads with selected rows and safe filenames", async () => {
    const shell = root();
    await upload(shell);
    originalCreateObjectUrl = Object.getOwnPropertyDescriptor(
      URL,
      "createObjectURL",
    );
    const blobs: Blob[] = [];
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn((blob: Blob) => {
        blobs.push(blob);
        return `blob:ui-${blobs.length}`;
      }),
    });
    const downloads: { filename: string; url: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push({ filename: this.download, url: this.href });
    });

    fireEvent.click(getByRole(shell, "button", { name: "Download Markdown" }));
    fireEvent.click(getByRole(shell, "button", { name: "Download CSV" }));
    expect(downloads.map(({ filename }) => filename)).toEqual([
      "2027-2_Buff_Card_schedule.md",
      "2027-2_Buff_Card_schedule.csv",
    ]);
    expect(blobs).toHaveLength(2);
    const [markdown, csv] = await Promise.all(blobs.map((blob) => blob.text()));
    expect(markdown).toContain("| Meeting | Day 1 | Day 2 |");
    expect(markdown).toContain("| 1 | 2026-08-17 | 2026-08-18 |");
    expect(markdown?.split("\n")).toHaveLength(36);
    expect(csv).toContain("Meeting,Day 1,Day 2\r\n");
    expect(csv).toContain("1,2026-08-17,2026-08-18\r\n");
    expect(csv?.split("\r\n")).toHaveLength(36);
  });

  it("copies Markdown and CSV byte-for-byte identical to their downloads", async () => {
    const shell = root();
    await upload(shell);
    originalCreateObjectUrl = Object.getOwnPropertyDescriptor(
      URL,
      "createObjectURL",
    );
    const blobs: Blob[] = [];
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn((blob: Blob) => {
        blobs.push(blob);
        return `blob:parity-${blobs.length}`;
      }),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      void this;
    });
    originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const writeText = vi.fn();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    for (const [format, downloadName] of [
      ["markdown", "Download Markdown"],
      ["csv", "Download CSV"],
    ] as const) {
      fireEvent.click(getByRole(shell, "button", { name: downloadName }));
      const downloaded = await blobs[blobs.length - 1]!.text();
      fireEvent.click(
        shell.querySelector<HTMLButtonElement>(
          `button[data-action="copy"][data-format="${format}"]`,
        )!,
      );
      expect(writeText).toHaveBeenLastCalledWith(downloaded);
    }
  });

  it("keeps visible, selected, and export counts reconciled after selection changes", async () => {
    const shell = root();
    await upload(shell);
    const state = new AppState();
    state.loadFile(parseIcs(fixture, "2027-2_Buff_Card.ics"));
    const firstDay2 = state
      .meetings()
      .find(
        ({ dayType, meetingNumber }) => dayType === "2" && meetingNumber === 1,
      )!;
    const candidateCheckbox = getByLabelText(
      shell,
      `Select Day 2 meeting 1 on ${formatDate(firstDay2.date)}`,
    );
    fireEvent.click(candidateCheckbox);
    await waitFor(() =>
      expect(validationText(shell)).toContain(
        "Day 1: 34 / 30 · Day 2: 32 / 30 · 34 export rows",
      ),
    );
    expect(validationText(shell)).toContain(
      "Selection: Day 1 34 and Day 2 32 (target 30 each). Export will contain 34 rows.",
    );
    expect(getByText(shell, /34 export rows/)).toBeTruthy();
    expect(
      (
        getByRole(shell, "button", {
          name: "Download Markdown",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it("keeps the entire calendar selectable and uses cleanup as the default selection", async () => {
    const shell = root();
    await upload(shell);
    const points = shell.querySelectorAll<HTMLButtonElement>(
      'button[data-action="selection"]',
    );
    expect(shell.textContent).toContain("80 meetings · 34 Day 1 · 33 Day 2");
    expect(points).toHaveLength(80);
    expect(
      shell.querySelectorAll(
        'button[data-action="selection"][aria-pressed="true"]',
      ),
    ).toHaveLength(67);
    expect(
      shell.querySelectorAll(
        'button[data-action="selection"][aria-pressed="false"]',
      ),
    ).toHaveLength(13);
    expect(shell.querySelector("#candidates")).toBeNull();
    expect(shell.textContent).not.toContain("Candidate meetings");

    for (const point of shell.querySelectorAll<HTMLButtonElement>(
      'button[data-action="selection"]',
    )) {
      if (point.getAttribute("aria-pressed") === "false") {
        expect(point.classList.contains("is-unselected")).toBe(true);
      } else {
        expect(point.classList.contains("is-unselected")).toBe(false);
      }
    }
  });

  it("changes both exports when the short date format is selected", async () => {
    const shell = root();
    await upload(shell);
    const shortRadio = shell.querySelector<HTMLInputElement>(
      'input[name="date-format"][value="short"]',
    );
    expect(shortRadio).not.toBeNull();
    fireEvent.click(shortRadio!);
    expect(
      shell.querySelector<HTMLInputElement>(
        'input[data-action="date-format"][value="short"]',
      )?.checked,
    ).toBe(true);

    originalCreateObjectUrl = Object.getOwnPropertyDescriptor(
      URL,
      "createObjectURL",
    );
    const blobs: Blob[] = [];
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn((blob: Blob) => {
        blobs.push(blob);
        return `blob:short-${blobs.length}`;
      }),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      void this;
    });

    fireEvent.click(getByRole(shell, "button", { name: "Download Markdown" }));
    fireEvent.click(getByRole(shell, "button", { name: "Download CSV" }));
    const [markdown, csv] = await Promise.all(blobs.map((blob) => blob.text()));
    expect(markdown).toContain("| 1 | Mon 17AUG | Tue 18AUG |");
    expect(csv).toContain("1,Mon 17AUG,Tue 18AUG\r\n");
  });

  it("formats projected-pairs dates using the selected export format", async () => {
    const shell = root();
    await upload(shell);
    const shortRadio = shell.querySelector<HTMLInputElement>(
      'input[data-action="date-format"][value="short"]',
    );
    expect(shortRadio).not.toBeNull();
    fireEvent.change(shortRadio!, { target: { value: "short" } });

    const state = new AppState();
    state.loadFile(parseIcs(fixture, "2027-2_Buff_Card.ics"));
    state.setDateFormat("short");
    const firstPair = state.schedule()[0]!;
    const firstDay1 = firstPair.day1!;
    const firstDay2 = firstPair.day2!;
    const schedule = shell.querySelector("#schedule")!;
    const dateCells = [...schedule.querySelectorAll<HTMLElement>(".date-link")];
    const expectedShortDates = [
      formatDate(firstDay1.date, "short"),
      formatDate(firstDay2.date, "short"),
    ];

    expect(
      shell.querySelector<HTMLInputElement>(
        'input[data-action="date-format"][value="short"]',
      )?.checked,
    ).toBe(true);
    expect(dateCells[0]?.textContent).toBe(expectedShortDates[0]);
    expect(dateCells[1]?.textContent).toBe(expectedShortDates[1]);
    expect(dateCells[0]?.title).toContain(expectedShortDates[0]);
    expect(dateCells[1]?.title).toContain(expectedShortDates[1]);
    expect(dateCells[0]?.textContent).not.toBe(formatDate(firstDay1.date, "iso"));
    expect(dateCells[1]?.textContent).not.toBe(formatDate(firstDay2.date, "iso"));
  });

  it("lets AT A GLANCE points toggle filtered meetings", async () => {
    const shell = root();
    await upload(shell);
    const finalMeeting = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 40"]',
    )!;
    expect(finalMeeting.getAttribute("aria-pressed")).toBe("false");
    expect(finalMeeting.classList.contains("is-unselected")).toBe(true);

    fireEvent.click(finalMeeting);
    const selectedFinal = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 40"]',
    )!;
    expect(selectedFinal.getAttribute("aria-pressed")).toBe("true");
    expect(validationText(shell)).toContain(
      "Day 1: 34 / 30 · Day 2: 34 / 30 · 34 export rows",
    );
    expect(validationText(shell)).toContain(
      "Selection: Day 1 34 and Day 2 34 (target 30 each). Export will contain 34 rows.",
    );

    fireEvent.click(selectedFinal);
    const unselectedFinal = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 40"]',
    )!;
    expect(unselectedFinal.getAttribute("aria-pressed")).toBe("false");
    expect(validationText(shell)).toContain(
      "Day 1: 34 / 30 · Day 2: 33 / 30 · 34 export rows",
    );
  });

  it("filters only change the default selection and never remove calendar meetings", async () => {
    const shell = root();
    await upload(shell);
    expect(
      shell.querySelectorAll('button[data-action="selection"]'),
    ).toHaveLength(80);
    const fridayRule = shell.querySelector<HTMLInputElement>(
      'input[data-rule="friday-drop"]',
    )!;
    fireEvent.click(fridayRule);
    await waitFor(() =>
      expect(ruleText(shell, "friday-drop")).toContain("8 would remove"),
    );
    expect(
      shell.querySelectorAll('button[data-action="selection"]'),
    ).toHaveLength(80);
    expect(validationText(shell)).toContain(
      "Day 1: 40 / 30 · Day 2: 35 / 30 · 40 export rows",
    );

    fireEvent.click(
      shell.querySelector<HTMLInputElement>('input[data-rule="friday-drop"]')!,
    );
    await waitFor(() =>
      expect(validationText(shell)).toContain(
        "Day 1: 34 / 30 · Day 2: 33 / 30 · 34 export rows",
      ),
    );
  });

  it("preserves a manual filtered-meeting selection across other rule changes", async () => {
    const shell = root();
    await upload(shell);
    const state = new AppState();
    state.loadFile(parseIcs(fixture, "2027-2_Buff_Card.ics"));
    const finalMeeting = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 40"]',
    )!;
    fireEvent.click(finalMeeting);
    expect(validationText(shell)).toContain("34 export rows");

    const fridayRule = shell.querySelector<HTMLInputElement>(
      'input[data-rule="friday-drop"]',
    )!;
    fireEvent.click(fridayRule);
    state.setRule("friday-drop", false);
    let point = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 40"]',
    )!;
    expect(point.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(
      shell.querySelector<HTMLInputElement>('input[data-rule="friday-drop"]')!,
    );
    state.setRule("friday-drop", true);
    point = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 40"]',
    )!;
    expect(point.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(
      shell.querySelector<HTMLInputElement>(
        'input[data-rule="final-meeting"]',
      )!,
    );
    state.setRule("final-meeting", false);
    expect(
      state.isFiltered(
        state
          .meetings()
          .find(
            ({ dayType, meetingNumber }) =>
              dayType === "2" && meetingNumber === 40,
          )!.id,
      ),
    ).toBe(false);
    point = shell.querySelector<HTMLButtonElement>(
      'button[data-action="selection"][aria-label*="Day 2, meeting 40"]',
    )!;
    expect(point.getAttribute("aria-pressed")).toBe("true");
    expect(validationText(shell)).toContain("34 export rows");
  });

  it("copies markdown and CSV matching exports and disables copy with no selection", async () => {
    originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const writeText = vi.fn();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const shell = root();
    await upload(shell);
    const state = new AppState();
    state.loadFile(parseIcs(fixture, "2027-2_Buff_Card.ics"));

    fireEvent.click(
      shell.querySelector<HTMLButtonElement>(
        'button[data-action="copy"][data-format="markdown"]',
      )!,
    );
    const markdown = exportMarkdown(
      state.exportRows(),
      state.exportOptions.dateFormat,
    );
    expect(writeText).toHaveBeenLastCalledWith(markdown);
    expect(markdown.startsWith("| Meeting | Day 1 | Day 2 |")).toBe(true);
    expect(markdown).toContain("| 1 | 2026-08-17 | 2026-08-18 |");

    fireEvent.click(
      shell.querySelector<HTMLButtonElement>(
        'button[data-action="copy"][data-format="csv"]',
      )!,
    );
    const csv = exportCsv(state.exportRows(), state.exportOptions.dateFormat);
    expect(writeText).toHaveBeenLastCalledWith(csv);
    expect(
      csv.startsWith("Meeting,Day 1,Day 2\r\n1,2026-08-17,2026-08-18\r\n"),
    ).toBe(true);
    await waitFor(() =>
      expect(shell.querySelector("p.copy-feedback")?.textContent).toContain(
        "Copied to clipboard: csv.",
      ),
    );

    while (
      shell.querySelectorAll(
        'button[data-action="selection"][aria-pressed="true"]',
      ).length > 0
    ) {
      const selectedPoint = shell.querySelector<HTMLButtonElement>(
        'button[data-action="selection"][aria-pressed="true"]',
      )!;
      fireEvent.click(selectedPoint);
    }
    for (const format of ["markdown", "csv"] as const) {
      expect(
        shell.querySelector<HTMLButtonElement>(
          `button[data-action="copy"][data-format="${format}"]`,
        )?.disabled,
      ).toBe(true);
    }
  });

  it("does not render a candidate review panel", async () => {
    const shell = root();
    await upload(shell);
    expect(shell.querySelector("#candidates")).toBeNull();
    expect(shell.textContent).not.toContain("Candidate meetings");
  });

  it("renders the current layout, upload target, and meeting list", async () => {
    const shell = root();
    expect(shell.querySelector(".upload-panel .drop-target")).not.toBeNull();
    expect(shell.textContent).toContain("UPLOAD BUFF CARD");
    expect(getByLabelText(shell, "Choose an ICS calendar file")).toBeTruthy();
    await upload(shell);
    const stack = shell.querySelector(".content-stack")!;
    expect(
      [...stack.children]
        .slice(0, 4)
        .map((element) =>
          element.classList.contains("top-row")
            ? "top-row"
            : element.classList.contains("at-a-glance")
              ? "at-a-glance"
              : element.classList.contains("meeting-list-panel")
                ? "meeting-list"
                : element.classList.contains("bottom-row")
                  ? "bottom-row"
                  : "unexpected",
        ),
    ).toEqual(["top-row", "at-a-glance", "meeting-list", "bottom-row"]);
    const bottomRow = stack.querySelector(".bottom-row")!;
    expect(
      [...bottomRow.children].map((element) =>
        element.classList.contains("bottom-left")
          ? "bottom-left"
          : element.id === "schedule"
            ? "schedule"
            : "unexpected",
      ),
    ).toEqual(["bottom-left", "schedule"]);
    const bottomLeft = bottomRow.querySelector(".bottom-left")!;
    expect(
      [...bottomLeft.children].map((element) =>
        element.getAttribute("aria-labelledby") === "validation-title"
          ? "validation"
          : element.classList.contains("export-panel")
            ? "export"
            : "unexpected",
      ),
    ).toEqual(["validation", "export"]);
    expect(stack.querySelector(".status-panel")).toBeNull();
    expect(
      [...stack.children]
        .filter((element) => element.classList.contains("copy-feedback"))
        .every((element) => element === stack.lastElementChild),
    ).toBe(true);
    expect(getByText(shell, "MEETING LIST")).toBeTruthy();
    expect(shell.textContent).not.toContain("Accessible meeting details");
    expect(shell.querySelector('[data-action="select-all"]')).toBeNull();
    expect(shell.textContent).not.toContain("Select all meetings");
  });
});
