import { compareMeetings } from "./final-meeting.js";
import { applyDeanPrime } from "./dean-prime.js";
import { applyFinalMeeting } from "./final-meeting.js";
import { applyFridayDrop } from "./friday-drop.js";
import type { Meeting, RuleApplication } from "../types.js";

export interface RuleOptions {
  deanPrime?: boolean;
  fridayDrop?: boolean;
  finalMeeting?: boolean;
}

export function applyRules(
  meetings: readonly Meeting[],
  options: RuleOptions = {},
): RuleApplication {
  const dean = applyDeanPrime(meetings, options.deanPrime ?? true);
  const friday = applyFridayDrop(dean.candidates, options.fridayDrop ?? true);
  const final = applyFinalMeeting(
    friday.candidates,
    options.finalMeeting ?? true,
  );
  const all = [...meetings].sort(compareMeetings);
  const excluded = new Set([
    ...dean.removed.map((meeting) => meeting.id),
    ...friday.removed.map((meeting) => meeting.id),
    ...final.removed.map((meeting) => meeting.id),
  ]);
  return {
    meetings: all,
    rules: [
      {
        id: "dean-prime",
        enabled: options.deanPrime ?? true,
        removed: dean.removed,
        wouldRemove: dean.wouldRemove,
      },
      {
        id: "friday-drop",
        enabled: options.fridayDrop ?? true,
        removed: friday.removed,
        wouldRemove: friday.wouldRemove,
      },
      {
        id: "final-meeting",
        enabled: options.finalMeeting ?? true,
        removed: final.removed,
        wouldRemove: final.wouldRemove,
      },
    ],
    filtered: all
      .filter((meeting) => excluded.has(meeting.id))
      .map(({ id }) => id),
    defaultSelection: all
      .filter((meeting) => !excluded.has(meeting.id))
      .map(({ id }) => id),
  };
}
