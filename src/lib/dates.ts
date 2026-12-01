export const WEEKDAYS = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

export const MONTHS_RU = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
];

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Локальная дата в формате 'YYYY-MM-DD' — тот же формат, что в tasks.day */
export function dateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr(): string {
  return dateStr(new Date());
}

/** Первая и последняя дата месяца */
export function monthBounds(year: number, month: number): [string, string] {
  return [dateStr(new Date(year, month, 1)), dateStr(new Date(year, month + 1, 0))];
}

/** Первая и последняя дата года */
export function yearBounds(year: number): [string, string] {
  return [`${year}-01-01`, `${year}-12-31`];
}

/** Диапазон дат для сетки года: текущий год ± span лет (по умолчанию 3 года). */
export function yearRangeBounds(baseYear: number, span = 1): [string, string] {
  return [`${baseYear - span}-01-01`, `${baseYear + span}-12-31`];
}

/** Заголовок месяца в сетке года: «Март/2026». */
export function monthYearLabel(year: number, month: number): string {
  return `${cap(MONTHS_RU[month])}/${year}`;
}

/** Дата, сдвинутая на n дней (n может быть отрицательным). */
export function addDays(day: string, n: number): string {
  const d = parse(day);
  d.setDate(d.getDate() + n);
  return dateStr(d);
}

/** Понедельник недели, содержащей дату. */
export function weekStart(day: string): Date {
  const d = parse(day);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

/** Семь дат недели (пн–вс), содержащей cursorDay. */
export function weekDays(cursorDay: string): string[] {
  const start = weekStart(cursorDay);
  return Array.from({ length: 7 }, (_, i) =>
    dateStr(
      new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
    ),
  );
}

export function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function parse(day: string): Date {
  // полдень, чтобы таймзона не сдвигала дату
  return new Date(`${day}T12:00:00`);
}

export function dayLabel(day: string): string {
  return cap(
    parse(day).toLocaleDateString("ru-RU", {
      weekday: "short",
      day: "numeric",
      month: "long",
    }),
  );
}

export function shortDayLabel(day: string): string {
  return cap(
    parse(day).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }),
  );
}

/** Склонение «задача / задачи / задач» для числа n. */
export function taskCountWord(n: number): string {
  const last = n % 10;
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 14) return "задач";
  if (last === 1) return "задача";
  if (last >= 2 && last <= 4) return "задачи";
  return "задач";
}

/**
 * Ячейки месяца для календаря: null-заглушки до первого дня (неделя с пн),
 * затем даты в формате 'YYYY-MM-DD', дополненные null до 42 ячеек (6 строк),
 * чтобы все месяцы в сетке имели одинаковую высоту.
 */
export function buildMonthCells(year: number, month: number): (string | null)[] {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const total = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array<string | null>(offset).fill(null);
  for (let d = 1; d <= total; d++) cells.push(dateStr(new Date(year, month, d)));
  while (cells.length < 42) cells.push(null);
  return cells;
}
