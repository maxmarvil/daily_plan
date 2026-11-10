import { describe, expect, it } from "vitest";
import type Database from "@tauri-apps/plugin-sql";
import {
  insertComment,
  insertTask,
  insertTransfer,
  loadComments,
  loadDayTasks,
  loadMonthTasks,
  loadRangeCounts,
  loadRawTask,
  loadTransferredDays,
  setTaskDone,
  updateTaskText,
} from "./tasks";
import { getSetting, setSetting } from "./settings";

type Call = { query: string; values: unknown[] };

/**
 * Мок плагина: пишет все запросы в журнал, `select` отдаёт rows,
 * `errors` — исключения по одному на вызов (для проверки ретраев).
 */
function fakeDb(rows: unknown[] = [], errors: unknown[] = []) {
  const calls: Call[] = [];
  const takeError = () => {
    const error = errors.shift();
    if (error !== undefined) throw error;
  };
  const db = {
    select: async (query: string, values: unknown[] = []) => {
      calls.push({ query, values });
      takeError();
      return rows;
    },
    execute: async (query: string, values: unknown[] = []) => {
      calls.push({ query, values });
      takeError();
      return { rowsAffected: 1 };
    },
  } as unknown as Database;
  return { db, calls };
}

/** sqlx-sqlite: повтор `$1` — один параметр, всего значений = max($n). */
function maxPlaceholder(query: string): number {
  const indices = [...query.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]));
  return indices.length ? Math.max(...indices) : 0;
}

const QUERIES: [string, (db: Database) => Promise<unknown>][] = [
  ["loadDayTasks", (db) => loadDayTasks(db, "2026-11-07")],
  ["loadMonthTasks", (db) => loadMonthTasks(db, "2026-11-01", "2026-11-30")],
  ["loadRangeCounts", (db) => loadRangeCounts(db, "2026-01-01", "2026-12-31")],
  ["loadTransferredDays", (db) => loadTransferredDays(db, 7)],
  ["loadRawTask", (db) => loadRawTask(db, 7)],
  ["loadComments", (db) => loadComments(db, 7)],
  ["insertTask", (db) => insertTask(db, "2026-11-07", "текст")],
  ["updateTaskText", (db) => updateTaskText(db, 7, "текст")],
  [
    "setTaskDone",
    (db) => setTaskDone(db, { id: 7, source_id: null }),
  ],
  ["insertTransfer", (db) => insertTransfer(db, "2026-11-08", 7)],
  ["insertComment", (db) => insertComment(db, 7, "коммент")],
  ["getSetting", (db) => getSetting(db, "capture_shortcut")],
  ["setSetting", (db) => setSetting(db, "capture_shortcut", "Command+Shift+D")],
];

describe("позиционные плейсхолдеры", () => {
  it.each(QUERIES)("%s: значений ровно по max($n)", async (_name, run) => {
    const { db, calls } = fakeDb([]);
    await run(db);
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.values).toHaveLength(maxPlaceholder(call.query));
    }
  });

  it("insertTask передаёт день в подзапрос MAX(position)", async () => {
    const { db, calls } = fakeDb([]);
    await insertTask(db, "2026-11-07", "текст");
    const [{ query, values }] = calls;
    expect(query).toContain("MAX(position)");
    expect(values[0]).toBe("2026-11-07");
    expect(values[1]).toBe("2026-11-07");
    expect(values[2]).toBe("текст");
  });

  it("insertTransfer не дублирует перенос в тот же день", async () => {
    const { db, calls } = fakeDb([]);
    await insertTransfer(db, "2026-11-08", 7);
    expect(calls[0].query).toContain("WHERE NOT EXISTS");
    expect(calls[0].values).toContain(7);
    expect(calls[0].values.filter((v) => v === "2026-11-08")).toHaveLength(3);
  });
});

describe("setTaskDone", () => {
  it("инвертирует is_done на стороне SQL (без lost update между окнами)", async () => {
    const { db, calls } = fakeDb([]);
    await setTaskDone(db, { id: 7, source_id: null });
    expect(calls[0].query).toContain("is_done = 1 - is_done");
    expect(calls[0].values).toEqual([expect.any(String), 7]);
  });

  it("у переноса переключает оригинал", async () => {
    const { db, calls } = fakeDb([]);
    await setTaskDone(db, { id: 9, source_id: 7 });
    expect(calls[0].values[1]).toBe(7);
  });
});

describe("executeWithRetry", () => {
  it("повторяет вставку при коллизии (day, position)", async () => {
    const collision = new Error("UNIQUE constraint failed: tasks.day, tasks.position");
    const { db, calls } = fakeDb([], [collision]);
    await expect(insertTask(db, "2026-11-07", "текст")).resolves.toBe(1);
    expect(calls).toHaveLength(2);
  });

  it("не повторяет ошибку CHECK/FK — она повторим не имеет смысла", async () => {
    const violation = new Error("CHECK constraint failed: is_done");
    const { db, calls } = fakeDb([], [violation]);
    await expect(insertTask(db, "2026-11-07", "текст")).rejects.toThrow(violation);
    expect(calls).toHaveLength(1);
  });

  it("исчерпывает попытки и отдаёт последнюю ошибку", async () => {
    const errors = [1, 2, 3].map(
      (n) => new Error(`UNIQUE constraint failed: attempt ${n}`),
    );
    const { db, calls } = fakeDb([], errors);
    await expect(insertTransfer(db, "2026-11-08", 7)).rejects.toThrow(/attempt 3/);
    expect(calls).toHaveLength(3);
  });
});

describe("settings", () => {
  it("getSetting отдаёт значение и null для отсутствующего ключа", async () => {
    const found = fakeDb([{ value: "Command+Shift+D" }]);
    await expect(getSetting(found.db, "capture_shortcut")).resolves.toBe(
      "Command+Shift+D",
    );

    const missing = fakeDb([]);
    await expect(getSetting(missing.db, "nope")).resolves.toBeNull();
  });

  it("setSetting делает upsert по ключу", async () => {
    const { db, calls } = fakeDb([]);
    await setSetting(db, "capture_shortcut", "Command+Alt+K");
    const [{ query, values }] = calls;
    expect(query).toContain("ON CONFLICT(key) DO UPDATE");
    expect(values).toEqual(["capture_shortcut", "Command+Alt+K", "Command+Alt+K"]);
  });
});
