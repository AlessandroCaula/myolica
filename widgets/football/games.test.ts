import { describe, expect, test } from "bun:test";
import { findByName, shortCompetition, teamGoals } from "./games";

describe("findByName", () => {
  const teams = [
    { name: "FC Internazionale Milano", short: "Inter" },
    { name: "AC Milan", short: "Milan" },
    { name: "Inter Miami CF", short: undefined },
  ];
  const names = (t: (typeof teams)[number]) => [t.name, t.short];

  test("an exact name wins over one that only contains it", () => {
    expect(findByName(teams, "milan", names)?.name).toBe("AC Milan");
    expect(findByName(teams, " INTER ", names)?.name).toBe("FC Internazionale Milano");
  });

  test("otherwise the first name containing what was typed", () => {
    expect(findByName(teams, "miami", names)?.name).toBe("Inter Miami CF");
  });

  test("undefined when nothing matches", () => {
    expect(findByName(teams, "juventus", names)).toBeUndefined();
  });
});

describe("teamGoals", () => {
  test("goals from the followed team's side", () => {
    expect(teamGoals(true, 3, 1)).toEqual([3, 1]);
    expect(teamGoals(false, 3, 1)).toEqual([1, 3]);
  });
  test("undefined until both scores are known (0 is a score)", () => {
    expect(teamGoals(true, 0, 0)).toEqual([0, 0]);
    expect(teamGoals(true, null, 1)).toBeUndefined();
  });
});

test("shortCompetition", () => {
  expect(shortCompetition("UEFA Champions League")).toBe("CL");
  expect(shortCompetition("Italian Serie A")).toBe("Serie A");
  expect(shortCompetition("Coppa Italia")).toBe("Coppa Italia");
});
