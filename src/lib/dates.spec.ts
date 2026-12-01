import { describe, it, expect } from "vitest";
import {
  addDays,
  buildMonthCells,
  cap,
  dateStr,
  monthBounds,
  monthYearLabel,
  taskCountWord,
  todayStr,
  weekDays,
  weekStart,
  yearBounds,
  yearRangeBounds,
} from "./dates";

describe("dateStr", () => {
  it("formats local date as YYYY-MM-DD using noon", () => {
    expect(dateStr(new Date(2026, 10, 3))).toBe("2026-11-03");
    expect(dateStr(new Date(2026, 0, 31))).toBe("2026-01-31");
  });
});

describe("monthBounds", () => {
  it("returns first and last day of month", () => {
    expect(monthBounds(2026, 10)).toEqual(["2026-11-01", "2026-11-30"]);
    expect(monthBounds(2024, 1)).toEqual(["2024-02-01", "2024-02-29"]);
  });
});

describe("yearBounds", () => {
  it("returns first and last day of year", () => {
    expect(yearBounds(2026)).toEqual(["2026-01-01", "2026-12-31"]);
  });
});

describe("yearRangeBounds", () => {
  it("returns 3-year bounds for baseYear ± 1", () => {
    expect(yearRangeBounds(2026)).toEqual(["2025-01-01", "2027-12-31"]);
  });
});

describe("monthYearLabel", () => {
  it("formats month name and year separated by slash", () => {
    expect(monthYearLabel(2026, 2)).toBe("Март/2026");
    expect(monthYearLabel(2025, 0)).toBe("Январь/2025");
    expect(monthYearLabel(2027, 11)).toBe("Декабрь/2027");
  });
});

describe("cap", () => {
  it("capitalizes first letter", () => {
    expect(cap("ноябрь")).toBe("Ноябрь");
    expect(cap("")).toBe("");
  });
});

describe("todayStr", () => {
  it("returns today in YYYY-MM-DD", () => {
    const s = todayStr();
    expect(/^\d{4}-\d{2}-\d{2}$/.test(s)).toBe(true);
  });
});

describe("taskCountWord", () => {
  it("declines by Russian rules", () => {
    expect(taskCountWord(1)).toBe("задача");
    expect(taskCountWord(2)).toBe("задачи");
    expect(taskCountWord(4)).toBe("задачи");
    expect(taskCountWord(5)).toBe("задач");
    expect(taskCountWord(11)).toBe("задач");
    expect(taskCountWord(12)).toBe("задач");
    expect(taskCountWord(14)).toBe("задач");
    expect(taskCountWord(21)).toBe("задача");
    expect(taskCountWord(22)).toBe("задачи");
    expect(taskCountWord(25)).toBe("задач");
  });
});

describe("addDays", () => {
  it("shifts forward and backward across month boundary", () => {
    expect(addDays("2026-03-01", 1)).toBe("2026-03-02");
    expect(addDays("2026-03-31", 1)).toBe("2026-04-01");
    expect(addDays("2026-04-01", -1)).toBe("2026-03-31");
    expect(addDays("2026-02-28", 7)).toBe("2026-03-07");
  });

  it("handles leap February", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2023-02-28", 1)).toBe("2023-03-01");
  });
});

describe("weekStart", () => {
  it("returns Monday of the same week", () => {
    // 11 марта 2026 (ср) — понедельник недели 9 марта
    expect(dateStr(weekStart("2026-03-11"))).toBe("2026-03-09");
  });

  it("maps Sunday to the previous Monday", () => {
    // 15 марта 2026 — вс, понедельник 9 марта
    expect(dateStr(weekStart("2026-03-15"))).toBe("2026-03-09");
  });

  it("keeps Monday as is", () => {
    expect(dateStr(weekStart("2026-03-09"))).toBe("2026-03-09");
  });

  it("crosses month and year boundaries", () => {
    // 1 января 2027 — пт, понедельник 28 декабря 2026
    expect(dateStr(weekStart("2027-01-01"))).toBe("2026-12-28");
  });
});

describe("weekDays", () => {
  it("returns seven consecutive days starting Monday", () => {
    const days = weekDays("2026-03-11");
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-03-09");
    expect(days[6]).toBe("2026-03-15");
  });

  it("spans a month boundary", () => {
    // 1 апреля 2026 — ср, неделя 30 марта – 5 апреля
    expect(weekDays("2026-04-01")).toEqual([
      "2026-03-30",
      "2026-03-31",
      "2026-04-01",
      "2026-04-02",
      "2026-04-03",
      "2026-04-04",
      "2026-04-05",
    ]);
  });
});

describe("buildMonthCells", () => {
  it("pads the first week up to Monday and fills 42 cells (6 rows)", () => {
    // 1 ноября 2026 — воскресенье, значит 6 пустых ячеек (пн..сб)
    const cells = buildMonthCells(2026, 10);
    expect(cells).toHaveLength(42);
    expect(cells.slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(cells[6]).toBe("2026-11-01");
    expect(cells[35]).toBe("2026-11-30");
    expect(cells.slice(36)).toEqual([null, null, null, null, null, null]);
    expect(cells.filter(Boolean)).toHaveLength(30);
  });

  it("handles leap February and keeps 42 cells", () => {
    // 1 февраля 2024 — четверг: 3 пустые ячейки (пн, вт, ср)
    const cells = buildMonthCells(2024, 1);
    expect(cells).toHaveLength(42);
    expect(cells.slice(0, 3)).toEqual([null, null, null]);
    expect(cells[3]).toBe("2024-02-01");
    expect(cells.filter(Boolean)).toHaveLength(29);
    expect(cells).toContain("2024-02-29");
  });
});
