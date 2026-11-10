<script lang="ts">
  import { onMount } from "svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { invoke } from "@tauri-apps/api/core";
  import { getDb } from "./lib/db";
  import {
    SETTING_CAPTURE_SHORTCUT,
    SETTING_NEW_TASK_SHORTCUT,
    SETTING_CALENDAR_SHORTCUT,
    setSetting,
  } from "./lib/settings";
  import {
    DEFAULT_SHORTCUT,
    DEFAULT_NEW_TASK_SHORTCUT,
    DEFAULT_CALENDAR_SHORTCUT,
    comboFromEvent,
    combosEqual,
    formatCombo,
    formatComboParts,
  } from "./lib/shortcut";

  type Slot = "capture" | "newTask" | "calendar";

  /** Порядок строк в UI. */
  const SLOT_KEYS: Slot[] = ["capture", "newTask", "calendar"];

  /** Описание слота шортката: команды Rust, ключ settings и дефолт. */
  const SLOT_CFG: Record<
    Slot,
    {
      label: string;
      hint: string;
      def: string;
      get: string;
      set: string;
      registered: string;
      setting: string;
    }
  > = {
    capture: {
      label: "Вызов окна задач",
      hint: "Работает глобально, пока приложение запущено. Нужен хотя бы один модификатор (⌘, ⌃, ⌥) и клавиша.",
      def: DEFAULT_SHORTCUT,
      get: "get_shortcut",
      set: "set_shortcut",
      registered: "shortcut_registered",
      setting: SETTING_CAPTURE_SHORTCUT,
    },
    newTask: {
      label: "Новая задача",
      hint: "Показывает окно и сразу активирует поле ввода новой задачи.",
      def: DEFAULT_NEW_TASK_SHORTCUT,
      get: "get_new_task_shortcut",
      set: "set_new_task_shortcut",
      registered: "new_task_shortcut_registered",
      setting: SETTING_NEW_TASK_SHORTCUT,
    },
    calendar: {
      label: "Календарь (месяц)",
      hint: "Открывает окно календаря сразу в режиме просмотра месяца.",
      def: DEFAULT_CALENDAR_SHORTCUT,
      get: "get_calendar_shortcut",
      set: "set_calendar_shortcut",
      registered: "calendar_shortcut_registered",
      setting: SETTING_CALENDAR_SHORTCUT,
    },
  };

  let db = $state<Awaited<ReturnType<typeof getDb>> | null>(null);
  let combos = $state<Record<Slot, string>>({
    capture: "",
    newTask: "",
    calendar: "",
  });
  let registeredFlags = $state<Record<Slot, boolean>>({
    capture: true,
    newTask: true,
    calendar: true,
  });
  // активен максимум один рекордер
  let recording: Slot | null = $state(null);
  let status = $state("");
  let statusKind: "ok" | "err" | "warn" = $state("ok");

  function setStatus(kind: "ok" | "err" | "warn", text: string) {
    statusKind = kind;
    status = text;
  }

  async function persist(key: string, value: string): Promise<string | null> {
    if (!db) return "База данных не загружена — комбинация не сохранена";
    try {
      await setSetting(db, key, value);
      return null;
    } catch (e) {
      return `Комбинация применена, но не сохранена: ${String(e)}`;
    }
  }

  async function applySlot(slot: Slot, combo: string) {
    const cfg = SLOT_CFG[slot];
    recording = null;
    status = "";
    try {
      const applied = await invoke<string>(cfg.set, { shortcut: combo });
      combos[slot] = applied;
      registeredFlags[slot] = true;
      const warning = await persist(cfg.setting, applied);
      if (warning) {
        setStatus("warn", warning);
      } else {
        setStatus("ok", `Сохранено: ${formatCombo(applied)}`);
      }
    } catch (e) {
      setStatus("err", String(e));
    }
  }

  function toggleRecording(slot: Slot) {
    recording = recording === slot ? null : slot;
    status = "";
  }

  function onWindowKeydown(e: KeyboardEvent) {
    if (recording !== null) {
      if (e.key === "Escape") {
        e.preventDefault();
        recording = null;
        status = "";
        return;
      }
      const combo = comboFromEvent(e);
      if (combo) {
        e.preventDefault();
        void applySlot(recording, combo);
      }
      return;
    }
    if (e.key === "Escape") void getCurrentWindow().hide();
  }

  onMount(() => {
    void (async () => {
      try {
        for (const slot of Object.keys(SLOT_CFG) as Slot[]) {
          const cfg = SLOT_CFG[slot];
          combos[slot] = await invoke<string>(cfg.get);
          registeredFlags[slot] = await invoke<boolean>(cfg.registered);
        }
      } catch (e) {
        setStatus("err", `Не удалось прочитать комбинации: ${String(e)}`);
      }
      try {
        db = await getDb();
      } catch (e) {
        setStatus("err", `Не удалось открыть базу данных: ${String(e)}`);
      }
    })();
  });
</script>

<svelte:window onkeydown={onWindowKeydown} />

<main class="settings">
  <h1>Настройки</h1>

  <section class="group">
    <h2>Горячие клавиши</h2>

    {#each SLOT_KEYS as slot (slot)}
      {@const cfg = SLOT_CFG[slot]}
      <div class="row">
        <div class="field">
          <div class="label">{cfg.label}</div>
          <div class="hint">{cfg.hint}</div>
          {#if !registeredFlags[slot]}
            <div class="hint warn">
              Комбинация не зарегистрирована (возможно, её заняла другая
              программа) — задайте другую.
            </div>
          {/if}
        </div>
        <div class="control">
          <button
            class="combo"
            class:recording={recording === slot}
            aria-pressed={recording === slot}
            onclick={() => toggleRecording(slot)}
          >
            {#if recording === slot}
              Нажмите комбинацию…
            {:else}
              {#each formatComboParts(combos[slot]) as part}<span class="key"
                >{part}</span
              >{/each}
            {/if}
          </button>
          {#if recording !== slot && !combosEqual(combos[slot], cfg.def)}
            <button class="ghost" onclick={() => applySlot(slot, cfg.def)}>
              Сбросить
            </button>
          {/if}
        </div>
      </div>
    {/each}

    <p
      class="status"
      class:err={statusKind === "err"}
      class:warn={statusKind === "warn"}
      role="status"
      aria-live="polite"
    >{status}</p>
  </section>

  <p class="soon">Другие настройки появятся здесь</p>
</main>

<style>
  .settings {
    height: 100vh;
    overflow-y: auto;
    padding: 18px 22px 26px;
    font-family:
      -apple-system, "SF Pro Text", "Helvetica Neue", sans-serif;
    font-size: 13px;
    color: var(--ink);
    background: var(--bg);
    box-sizing: border-box;
  }

  h1 {
    margin: 0 0 16px;
    font-size: 17px;
    font-weight: 700;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .group {
    border: 1px solid var(--hover);
    border-radius: 10px;
    padding: 12px 14px 14px;
    background: var(--editor-bg);
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 0 6px;
  }

  .field {
    flex: 1;
  }

  .label {
    font-size: 13px;
    font-weight: 600;
  }

  .hint {
    margin-top: 3px;
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted);
  }

  .hint.warn {
    color: #b8860b;
  }

  .control {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .combo {
    min-width: 120px;
    padding: 7px 12px;
    border: 1px solid var(--hover);
    border-radius: 8px;
    background: var(--bg);
    color: var(--ink);
    font-size: 13px;
    cursor: pointer;
  }

  .combo:hover {
    border-color: var(--accent);
  }

  .combo.recording {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px
      color-mix(in srgb, var(--accent) 30%, transparent);
    color: var(--accent);
  }

  .key {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 22px;
    padding: 2px 5px;
    border-radius: 5px;
    background: var(--hover);
    color: var(--ink);
    font-size: 12px;
    font-weight: 600;
  }

  .combo:hover .key {
    background: color-mix(in srgb, var(--accent) 12%, var(--hover));
  }

  .ghost {
    border: none;
    background: none;
    color: var(--muted);
    font-size: 12px;
    cursor: pointer;
    padding: 6px 8px;
    border-radius: 6px;
  }

  .ghost:hover {
    background: var(--hover);
    color: var(--ink);
  }

  .status {
    margin: 6px 0 0;
    font-size: 12px;
    color: var(--muted);
    min-height: 1em;
  }

  .status.err {
    color: #d24c3f;
  }

  .status.warn {
    color: #b8860b;
  }

  .soon {
    margin-top: 18px;
    text-align: center;
    font-size: 11px;
    color: var(--muted);
  }

  .combo:focus-visible,
  .ghost:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
