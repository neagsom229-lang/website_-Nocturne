import { it, expect } from "vitest";
import { formatNightLabel } from "../src/lib/diaryTime";

it.each([
  [3, 2, 17, "December 2"],
  [3, 23, 59, "December 3"],
  [4, 0, 0, "December 3"],
  [4, 4, 59, "December 3"],
  [4, 5, 1, "December 4"],
])(
  "Dec %i %i:%i -> Night of %s",
  (d, h, m, expected) => {
    // The function returns "Night of X" where X is the formatted date
    const result = formatNightLabel(new Date(2026, 11, d, h, m));
    // result is "Night of December 2" etc.
    expect(result).toBe(`Night of ${expected}, 2026`);
  }
);