(() => {
  "use strict";

  const STORAGE_KEYS = {
    TIMER: "cds_timer_v2",
    HABITS: "cds_habits_v2",
    BOOKMARKS: "cds_bookmarks_v2",
    LIBRARY_FILTER: "cds_library_filter_v2",
    HISTORY: "cds_history_v1",
    JOURNAL: "cds_journal_v1",
    JOURNAL_DRAFT: "cds_journal_draft_v1",
    DONE_PRIORITIES: "cds_done_priorities_v1",
  };

  const SUPABASE_URL = "https://dnicnklfpvrqxbaaavno.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable__CfdlveaTwfJbKSaMrgdgA_xS6ZMBgE";
  const SUPABASE_CDN_URL =
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.min.js";
  const SUPABASE_AUTH_TOKEN_KEY = "sb-dnicnklfpvrqxbaaavno-auth-token";

  let supabaseClient =
    window.supabase && typeof window.supabase.createClient === "function"
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
      : null;
  let supabaseLoadPromise = null;
  let supabaseAuthBound = false;

  let currentUser = null;
  let isCloudHydrating = false;
  let cloudReadyForWrites = false;

  function debounce(fn, delayMs) {
    let timer = null;
    return (...args) => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        fn(...args);
      }, delayMs);
    };
  }

  /* -------------------- Seed Data -------------------- */
  const timerPresets = {
    code: [
      { label: "Focus 25m", duration: 25 * 60 },
      { label: "Deep Work 50m", duration: 50 * 60 },
      { label: "Descanso 5m", duration: 5 * 60 },
    ],
    drawing: [
      { label: "Gestual 1m", duration: 1 * 60 },
      { label: "Estructura 2m", duration: 2 * 60 },
      { label: "Detalle 5m", duration: 5 * 60 },
    ],
  };

  const TIMER_MODES = {
    code: {
      label: "Modo Código",
      hint: "Sesión de programación profunda",
      presets: timerPresets.code,
      defaultDuration: timerPresets.code[0].duration,
    },
    drawing: {
      label: "Modo Dibujo",
      hint: "Práctica rápida de gesto y anatomía",
      presets: timerPresets.drawing,
      defaultDuration: timerPresets.drawing[1].duration,
    },
  };

  const initialHabits = [
    {
      id: "h1",
      text: "1 ejercicio de lógica o sintaxis JS",
      category: "code",
      completed: false,
    },
    {
      id: "h2",
      text: "20 min de bocetos rápidos (gesture drawing)",
      category: "drawing",
      completed: false,
    },
    {
      id: "h3",
      text: "1 bloque de trabajo profundo (Deep Work 50m)",
      category: "focus",
      completed: false,
    },
    {
      id: "h4",
      text: "Guardar o revisar 1 referencia de estudio",
      category: "ref",
      completed: false,
    },
  ];

  const initialBookmarks = [
    // --- PROGRAMACIÓN (#code) ---
    {
      id: "b1",
      title: "MDN Web Docs — JavaScript Reference",
      url: "https://developer.mozilla.org/es/docs/Web/JavaScript",
      tag: "code",
      description: "Documentación estándar para sintaxis, arreglos y métodos nativos.",
    },
    {
      id: "b2",
      title: "CSS-Tricks: Complete Guide to Flexbox & Grid",
      url: "https://css-tricks.com/snippets/css/a-guide-to-flexbox/",
      tag: "code",
      description: "Guía visual rápida para maquetar interfaces responsivas sin librerías pesadas.",
    },
    // --- DIBUJO Y FIGURA HUMANA (#drawing) ---
    {
      id: "b3",
      title: "Line of Action — Gesture & Anatomy",
      url: "https://line-of-action.com/",
      tag: "drawing",
      description: "Generador de poses con límite de tiempo para sesiones de calentamiento gestual.",
    },
    {
      id: "b4",
      title: "Quickposes — Pose Library for Artists",
      url: "https://quickposes.com/",
      tag: "drawing",
      description: "Herramienta de práctica para manos, pies y poses en intervalos de 1 a 5 minutos.",
    },
    // --- REFERENCIAS VISUALES Y COLOR (#ref) ---
    {
      id: "b5",
      title: "Coolors — Color Palette Generator",
      url: "https://coolors.co/",
      tag: "ref",
      description: "Explorador rápido de armonías y paletas de color con valores HEX directos.",
    },
    {
      id: "b6",
      title: "Morpho: Simplified Anatomy",
      url: "https://anatomy4sculptors.com/",
      tag: "ref",
      description: "Desglose estructural del cuerpo humano en formas geométricas básicas.",
    },
    // --- HERRAMIENTAS Y TOKENS (#tools) ---
    {
      id: "b7",
      title: "Lucide Icons",
      url: "https://lucide.dev/",
      tag: "tools",
      description: "Iconografía limpia y consistente de 1px sin sobrecarga de peso.",
    },
    {
      id: "b8",
      title: "Tailwind CSS Documentation",
      url: "https://tailwindcss.com/docs",
      tag: "tools",
      description: "Referencia para clases utilitarias de espaciado y tipografía tabular.",
    },
  ];

  const TAG_CLASS_MAP = {
    code: "tag-code",
    drawing: "tag-drawing",
    ref: "tag-ref",
    tools: "tag-tools",
  };

  const HABIT_CATEGORY_LABELS = {
    code: "#code",
    drawing: "#drawing",
    focus: "#focus",
    ref: "#ref",
  };

  /* -------------------- Helpers generales -------------------- */
  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignora errores de cuota en modos restringidos
    }
  }

  function normalizeTag(tag) {
    return String(tag || "").trim().replace(/^#/, "").toLowerCase();
  }

  function getDateKeyFromDate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getTodayKey() {
    return getDateKeyFromDate(new Date());
  }

  function getOffsetDateKey(daysOffset) {
    const dt = new Date();
    dt.setHours(12, 0, 0, 0);
    dt.setDate(dt.getDate() + daysOffset);
    return getDateKeyFromDate(dt);
  }

  function parseDateKeyLocal(dateKey) {
    const [y, m, d] = String(dateKey).split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  }

  function formatMinutesShort(totalSeconds) {
    return `${Math.round(Math.max(0, totalSeconds) / 60)} min`;
  }

  /* -------------------- Módulo D (Estado): Historial en el tiempo -------------------- */
  function loadHistory() {
    const saved = readStorage(STORAGE_KEYS.HISTORY, null);
    if (
      saved &&
      typeof saved === "object" &&
      saved.dailyLogs &&
      typeof saved.dailyLogs === "object" &&
      Array.isArray(saved.sessions)
    ) {
      return saved;
    }
    return { dailyLogs: {}, sessions: [] };
  }

  let historyState = loadHistory();
  let selectedHistoryDate = getTodayKey();
  let historyDomReady = false;

  function persistHistory() {
    writeStorage(STORAGE_KEYS.HISTORY, historyState);
  }

  function ensureDailyLog(dateKey) {
    if (!historyState.dailyLogs[dateKey]) {
      historyState.dailyLogs[dateKey] = {
        date: dateKey,
        habitsCompleted: 0,
        habitsTotal: 0,
        completedHabitTitles: [],
        codeSeconds: 0,
        drawingSeconds: 0,
        sessionsCount: 0,
      };
    }
    return historyState.dailyLogs[dateKey];
  }

  function syncHabitsSnapshotForDate(dateKey, habitItems) {
    if (!dateKey || !Array.isArray(habitItems)) return;
    const log = ensureDailyLog(dateKey);
    const completedItems = habitItems.filter((item) => item.completed);
    log.habitsCompleted = completedItems.length;
    log.habitsTotal = habitItems.length;
    log.completedHabitTitles = completedItems.map((item) => item.text);
    persistHistory();
  }

  function getPresetLabelForDuration(mode, durationSeconds) {
    const presets = TIMER_MODES[mode]?.presets || [];
    const match = presets.find((p) => p.duration === durationSeconds);
    return match ? match.label : `${Math.round(durationSeconds / 60)}m`;
  }

  function recordSession({ mode, label, durationSeconds, dateKey = getTodayKey(), endedAt = new Date().toISOString() }) {
    const safeMode = mode === "drawing" ? "drawing" : "code";
    const safeDuration = Math.max(1, Math.round(Number(durationSeconds) || 0));
    const entry = {
      id: `ses-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: dateKey,
      endedAt,
      mode: safeMode,
      label: label || getPresetLabelForDuration(safeMode, safeDuration),
      durationSeconds: safeDuration,
    };

    historyState.sessions.unshift(entry);
    const log = ensureDailyLog(dateKey);
    if (safeMode === "drawing") {
      log.drawingSeconds += safeDuration;
    } else {
      log.codeSeconds += safeDuration;
    }
    log.sessionsCount += 1;
    selectedHistoryDate = dateKey;
    persistHistory();
    if (historyDomReady) renderHistory();
    cloudUpsertSession(entry);
    cloudUpsertDailyLog(dateKey);
  }

  function formatDuration(totalSeconds) {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function extractHostname(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  }

  function sanitizeUrl(input) {
    const trimmed = input.trim();
    if (!trimmed) return null;
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  function playCompletionTone() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Silencioso si el navegador bloquea reproducción automática
    }
  }

  /* -------------------- Cabecera: Fecha y Progreso -------------------- */
  const dateEl = document.getElementById("current-date");
  const progressBadgeEl = document.getElementById("progress-badge");
  const progressTextEl = document.getElementById("progress-text");

  function renderSystemDate() {
    const now = new Date();
    const formatted = new Intl.DateTimeFormat("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
    dateEl.textContent = formatted;
    dateEl.setAttribute("datetime", getTodayKey());
  }

  /* -------------------- Módulo A: Temporizador sin desfase -------------------- */
  const timerModuleEl = document.querySelector(".timer-module");
  const modeCodeBtn = document.getElementById("mode-code-btn");
  const modeDrawingBtn = document.getElementById("mode-drawing-btn");
  const presetRowEl = document.getElementById("preset-row");
  const customTimerFormEl = document.getElementById("custom-timer-form");
  const customTimerMinutesEl = document.getElementById("custom-timer-minutes");
  const timerDisplayEl = document.getElementById("timer-display");
  const timerHintEl = document.getElementById("timer-mode-hint");
  const timerStatusEl = document.getElementById("timer-status");
  const startBtn = document.getElementById("timer-start-btn");
  const pauseBtn = document.getElementById("timer-pause-btn");
  const resetBtn = document.getElementById("timer-reset-btn");

  const savedTimer = readStorage(STORAGE_KEYS.TIMER, null);
  const initialMode = savedTimer?.mode === "drawing" ? "drawing" : "code";
  const initialDuration =
    typeof savedTimer?.selectedDuration === "number"
      ? savedTimer.selectedDuration
      : TIMER_MODES[initialMode].defaultDuration;

  const timerState = {
    mode: initialMode,
    selectedDuration: initialDuration,
    remainingMs:
      typeof savedTimer?.remainingMs === "number"
        ? Math.max(0, savedTimer.remainingMs)
        : initialDuration * 1000,
    endTimestamp:
      typeof savedTimer?.endTimestamp === "number" ? savedTimer.endTimestamp : null,
    running: Boolean(savedTimer?.running && savedTimer?.endTimestamp),
    completed: Boolean(savedTimer?.completed),
    intervalId: null,
  };

  function getRemainingSeconds() {
    if (timerState.running && timerState.endTimestamp !== null) {
      return Math.max(0, Math.ceil((timerState.endTimestamp - Date.now()) / 1000));
    }
    return Math.max(0, Math.ceil(timerState.remainingMs / 1000));
  }

  function persistTimer() {
    writeStorage(STORAGE_KEYS.TIMER, {
      mode: timerState.mode,
      selectedDuration: timerState.selectedDuration,
      remainingMs: timerState.remainingMs,
      endTimestamp: timerState.endTimestamp,
      running: timerState.running,
      completed: timerState.completed,
    });
  }

  function clearTimerLoop() {
    if (timerState.intervalId !== null) {
      window.clearInterval(timerState.intervalId);
      timerState.intervalId = null;
    }
  }

  function syncClockTick() {
    if (!timerState.running || timerState.endTimestamp === null) return;

    const msLeft = Math.max(0, timerState.endTimestamp - Date.now());
    const prevSeconds = Math.ceil(timerState.remainingMs / 1000);
    const nextSeconds = Math.ceil(msLeft / 1000);
    timerState.remainingMs = msLeft;

    if (msLeft <= 0) {
      const completedMode = timerState.mode;
      const completedDuration = timerState.selectedDuration;
      const endedAtIso = new Date(timerState.endTimestamp).toISOString();
      const completedDateKey = getDateKeyFromDate(new Date(timerState.endTimestamp));
      clearTimerLoop();
      timerState.running = false;
      timerState.endTimestamp = null;
      timerState.remainingMs = 0;
      timerState.completed = true;
      persistTimer();
      renderTimer();
      recordSession({
        mode: completedMode,
        label: getPresetLabelForDuration(completedMode, completedDuration),
        durationSeconds: completedDuration,
        dateKey: completedDateKey,
        endedAt: endedAtIso,
      });
      playCompletionTone();
      return;
    }

    if (nextSeconds !== prevSeconds) {
      const formatted = formatDuration(nextSeconds);
      timerDisplayEl.textContent = formatted;
      document.title = `${formatted} · Creative Dev Studio`;
    }
  }

  function startTimerLoop() {
    clearTimerLoop();
    timerState.intervalId = window.setInterval(syncClockTick, 500);
  }

  function startTimer() {
    if (timerState.running) return;
    if (timerState.remainingMs <= 0) {
      timerState.remainingMs = timerState.selectedDuration * 1000;
    }
    timerState.endTimestamp = Date.now() + timerState.remainingMs;
    timerState.running = true;
    timerState.completed = false;
    persistTimer();
    renderTimer();
    startTimerLoop();
  }

  function pauseTimer() {
    if (!timerState.running) return;
    if (timerState.endTimestamp !== null) {
      timerState.remainingMs = Math.max(0, timerState.endTimestamp - Date.now());
    }
    clearTimerLoop();
    timerState.running = false;
    timerState.endTimestamp = null;
    persistTimer();
    renderTimer();
  }

  function resetTimer() {
    clearTimerLoop();
    timerState.running = false;
    timerState.endTimestamp = null;
    timerState.remainingMs = timerState.selectedDuration * 1000;
    timerState.completed = false;
    persistTimer();
    renderTimer();
  }

  function renderTimerPresets() {
    const modeConfig = TIMER_MODES[timerState.mode];
    presetRowEl.innerHTML = "";
    modeConfig.presets.forEach((preset) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-btn";
      const isSelected = timerState.selectedDuration === preset.duration;
      if (isSelected) btn.classList.add("is-active");
      btn.textContent = preset.label;
      btn.setAttribute("aria-pressed", String(isSelected));
      btn.addEventListener("click", () => {
        clearTimerLoop();
        timerState.running = false;
        timerState.endTimestamp = null;
        timerState.selectedDuration = preset.duration;
        timerState.remainingMs = preset.duration * 1000;
        timerState.completed = false;
        persistTimer();
        renderTimer();
      });
      presetRowEl.appendChild(btn);
    });
  }

  function renderTimer() {
    const modeConfig = TIMER_MODES[timerState.mode];
    const remainingSeconds = getRemainingSeconds();
    const formatted = formatDuration(remainingSeconds);

    timerModuleEl.setAttribute("data-mode", timerState.mode);

    const isCode = timerState.mode === "code";
    modeCodeBtn.classList.toggle("is-active", isCode);
    modeCodeBtn.setAttribute("aria-selected", String(isCode));
    modeDrawingBtn.classList.toggle("is-active", !isCode);
    modeDrawingBtn.setAttribute("aria-selected", String(!isCode));

    timerDisplayEl.textContent = formatted;
    timerHintEl.textContent = modeConfig.hint;

    timerStatusEl.classList.remove("is-running", "is-done");
    if (timerState.running) {
      timerStatusEl.textContent = "En curso";
      timerStatusEl.classList.add("is-running");
    } else if (timerState.completed) {
      timerStatusEl.textContent = "Completado";
      timerStatusEl.classList.add("is-done");
    } else if (remainingSeconds < timerState.selectedDuration) {
      timerStatusEl.textContent = "Pausado";
    } else {
      timerStatusEl.textContent = "Listo";
    }

    startBtn.disabled = timerState.running || remainingSeconds === 0;
    pauseBtn.disabled = !timerState.running;

    document.title = timerState.running
      ? `${formatted} · Creative Dev Studio`
      : "Creative Dev Studio — Tablero de Productividad";

    if (customTimerMinutesEl && document.activeElement !== customTimerMinutesEl) {
      customTimerMinutesEl.value = String(Math.max(1, Math.round(timerState.selectedDuration / 60)));
    }

    renderTimerPresets();
  }

  function switchTimerMode(nextMode) {
    if (timerState.mode === nextMode) return;
    clearTimerLoop();
    timerState.running = false;
    timerState.endTimestamp = null;
    timerState.mode = nextMode;
    timerState.selectedDuration = TIMER_MODES[nextMode].defaultDuration;
    timerState.remainingMs = TIMER_MODES[nextMode].defaultDuration * 1000;
    timerState.completed = false;
    persistTimer();
    renderTimer();
  }

  modeCodeBtn.addEventListener("click", () => switchTimerMode("code"));
  modeDrawingBtn.addEventListener("click", () => switchTimerMode("drawing"));
  startBtn.addEventListener("click", startTimer);
  pauseBtn.addEventListener("click", pauseTimer);
  resetBtn.addEventListener("click", resetTimer);

  if (customTimerFormEl) {
    customTimerFormEl.addEventListener("submit", (event) => {
      event.preventDefault();
      const rawMinutes = Number(customTimerMinutesEl.value);
      const mins = Math.min(240, Math.max(1, Math.round(rawMinutes || 0)));
      clearTimerLoop();
      timerState.running = false;
      timerState.endTimestamp = null;
      timerState.selectedDuration = mins * 60;
      timerState.remainingMs = mins * 60 * 1000;
      timerState.completed = false;
      customTimerMinutesEl.value = String(mins);
      persistTimer();
      renderTimer();
    });
  }

  // Reconcilia inmediatamente al volver a la pestaña (evita desfase por throttling)
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timerState.running) {
      syncClockTick();
    }
  });

  // Si estaba corriendo antes de recargar la página, recalcula tiempo real restante
  if (timerState.running && timerState.endTimestamp !== null) {
    const msLeft = Math.max(0, timerState.endTimestamp - Date.now());
    timerState.remainingMs = msLeft;
    if (msLeft > 0) {
      startTimerLoop();
    } else {
      const completedMode = timerState.mode;
      const completedDuration = timerState.selectedDuration;
      const endedAtIso = new Date(timerState.endTimestamp).toISOString();
      const completedDateKey = getDateKeyFromDate(new Date(timerState.endTimestamp));
      timerState.running = false;
      timerState.endTimestamp = null;
      timerState.completed = true;
      persistTimer();
      recordSession({
        mode: completedMode,
        label: getPresetLabelForDuration(completedMode, completedDuration),
        durationSeconds: completedDuration,
        dateKey: completedDateKey,
        endedAt: endedAtIso,
      });
    }
  }

  /* -------------------- Módulo B: Hábitos Diarios -------------------- */
  const habitFormEl = document.getElementById("habit-form");
  const habitInputEl = document.getElementById("habit-input");
  const habitDaysPickerEl = document.getElementById("habit-days-picker");
  const habitDayFilterEl = document.getElementById("habit-day-filter");
  const habitListEl = document.getElementById("habit-list");
  const habitsCounterEl = document.getElementById("habits-counter");

  const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
  const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const WEEKDAY_SHORT = { 0: "D", 1: "L", 2: "M", 3: "X", 4: "J", 5: "V", 6: "S" };
  const WEEKDAY_NAMES = {
    0: "Domingo",
    1: "Lunes",
    2: "Martes",
    3: "Miércoles",
    4: "Jueves",
    5: "Viernes",
    6: "Sábado",
  };

  let selectedFormDays = [...ALL_WEEKDAYS];
  let activeHabitDayFilter = "today";

  function normalizeHabitDays(days) {
    if (!Array.isArray(days) || days.length === 0) return [...ALL_WEEKDAYS];
    const valid = [...new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
    return valid.length > 0 ? valid : [...ALL_WEEKDAYS];
  }

  function isHabitScheduledForDay(habit, weekday) {
    return normalizeHabitDays(habit.days).includes(weekday);
  }

  function formatHabitDaysLabel(days) {
    const normalized = normalizeHabitDays(days);
    if (normalized.length === 7) return "Todos los días";
    return WEEKDAY_ORDER.filter((d) => normalized.includes(d))
      .map((d) => WEEKDAY_SHORT[d])
      .join(" · ");
  }

  function getTodayWeekday() {
    return new Date().getDay();
  }

  function loadHabits() {
    const today = getTodayKey();
    const saved = readStorage(STORAGE_KEYS.HABITS, null);
    if (saved && Array.isArray(saved.items)) {
      const normalized = saved.items.map((item) => ({
        ...item,
        days: normalizeHabitDays(item.days),
      }));
      if (saved.date === today) {
        return normalized;
      }
      if (saved.date) {
        const prevWeekday = parseDateKeyLocal(saved.date).getDay();
        const prevScheduled = normalized.filter((item) =>
          isHabitScheduledForDay(item, prevWeekday)
        );
        syncHabitsSnapshotForDate(saved.date, prevScheduled);
      }
      const resetItems = normalized.map((item) => ({ ...item, completed: false }));
      writeStorage(STORAGE_KEYS.HABITS, { date: today, items: resetItems });
      return resetItems;
    }
    return initialHabits.map((item) => ({ ...item, days: [...ALL_WEEKDAYS] }));
  }

  let habits = loadHabits();
  syncHabitsSnapshotForDate(
    getTodayKey(),
    habits.filter((item) => isHabitScheduledForDay(item, getTodayWeekday()))
  );

  function persistHabits() {
    const today = getTodayKey();
    const todayWeekday = getTodayWeekday();
    writeStorage(STORAGE_KEYS.HABITS, {
      date: today,
      items: habits,
    });
    syncHabitsSnapshotForDate(
      today,
      habits.filter((item) => isHabitScheduledForDay(item, todayWeekday))
    );
    renderHistory();
  }

  function updateProgressSummary() {
    const todayWeekday = getTodayWeekday();
    const todayHabits = habits.filter((h) => isHabitScheduledForDay(h, todayWeekday));
    const total = todayHabits.length;
    const completed = todayHabits.filter((h) => h.completed).length;
    habitsCounterEl.textContent = `${completed} / ${total}`;
    progressTextEl.textContent = `Hábitos: ${completed}/${total}`;
    progressBadgeEl.classList.toggle("is-complete", total > 0 && completed === total);
  }

  function createCheckIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "12");
    svg.setAttribute("height", "12");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "3");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const polyline = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    polyline.setAttribute("points", "20 6 9 17 4 12");
    svg.appendChild(polyline);
    return svg;
  }

  function createCloseIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const l1 = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l1.setAttribute("x1", "18");
    l1.setAttribute("y1", "6");
    l1.setAttribute("x2", "6");
    l1.setAttribute("y2", "18");
    const l2 = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l2.setAttribute("x1", "6");
    l2.setAttribute("y1", "6");
    l2.setAttribute("x2", "18");
    l2.setAttribute("y2", "18");
    svg.append(l1, l2);
    return svg;
  }

  function renderHabitDayPicker() {
    const buttons = habitDaysPickerEl.querySelectorAll(".day-pick-btn");
    buttons.forEach((btn) => {
      const day = Number(btn.dataset.day);
      const isSelected = selectedFormDays.includes(day);
      btn.classList.toggle("is-active", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });
  }

  function renderHabitDayFilter() {
    const buttons = habitDayFilterEl.querySelectorAll(".habit-filter-pill");
    buttons.forEach((btn) => {
      const active = btn.dataset.filter === activeHabitDayFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function renderHabits() {
    renderHabitDayPicker();
    renderHabitDayFilter();
    habitListEl.innerHTML = "";

    const todayWeekday = getTodayWeekday();
    const targetWeekday =
      activeHabitDayFilter === "today"
        ? todayWeekday
        : activeHabitDayFilter === "all"
          ? null
          : Number(activeHabitDayFilter);

    const visibleHabits =
      targetWeekday === null
        ? habits
        : habits.filter((h) => isHabitScheduledForDay(h, targetWeekday));

    if (visibleHabits.length === 0) {
      const empty = document.createElement("li");
      empty.className = "habit-empty";
      empty.textContent =
        targetWeekday === null
          ? "Sin hábitos registrados. Añade tu primer objetivo arriba."
          : `Sin hábitos programados para ${WEEKDAY_NAMES[targetWeekday] || "este día"}.`;
      habitListEl.appendChild(empty);
      updateProgressSummary();
      return;
    }

    visibleHabits.forEach((habit) => {
      const isScheduledToday = isHabitScheduledForDay(habit, todayWeekday);
      const canToggleToday =
        activeHabitDayFilter === "today" ||
        (activeHabitDayFilter === "all" && isScheduledToday) ||
        Number(activeHabitDayFilter) === todayWeekday;

      const li = document.createElement("li");
      li.className = "habit-item";
      if (habit.completed && isScheduledToday) li.classList.add("is-completed");

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "habit-toggle-btn";
      toggleBtn.disabled = !canToggleToday || !isScheduledToday;
      if (!canToggleToday || !isScheduledToday) {
        toggleBtn.title = "Solo puedes marcarlo el día programado";
      }
      toggleBtn.setAttribute("aria-pressed", String(Boolean(habit.completed && isScheduledToday)));

      const box = document.createElement("span");
      box.className = "habit-checkbox";
      box.appendChild(createCheckIcon());

      const content = document.createElement("span");
      content.className = "habit-content";

      const label = document.createElement("span");
      label.className = "habit-label";
      label.textContent = habit.text;
      content.appendChild(label);

      const metaRow = document.createElement("span");
      metaRow.className = "habit-meta-row";

      const categoryKey = normalizeTag(habit.category || "focus");
      if (HABIT_CATEGORY_LABELS[categoryKey]) {
        const cat = document.createElement("span");
        cat.className = `habit-category cat-${categoryKey}`;
        cat.textContent = HABIT_CATEGORY_LABELS[categoryKey];
        metaRow.appendChild(cat);
      }

      const daysBadge = document.createElement("span");
      daysBadge.className = "habit-days-badge";
      daysBadge.textContent = formatHabitDaysLabel(habit.days);
      metaRow.appendChild(daysBadge);

      content.appendChild(metaRow);
      toggleBtn.append(box, content);
      toggleBtn.addEventListener("click", () => {
        if (!canToggleToday || !isScheduledToday) return;
        habit.completed = !habit.completed;
        persistHabits();
        renderHabits();
        const idx = habits.indexOf(habit);
        cloudUpsertHabit(habit, idx);
        cloudUpsertDailyLog(getTodayKey());
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "habit-delete-btn";
      deleteBtn.setAttribute("aria-label", `Eliminar hábito: ${habit.text}`);
      deleteBtn.appendChild(createCloseIcon());
      deleteBtn.addEventListener("click", () => {
        habits = habits.filter((item) => item.id !== habit.id);
        persistHabits();
        renderHabits();
        cloudDeleteHabit(habit.id);
        cloudUpsertDailyLog(getTodayKey());
      });

      li.append(toggleBtn, deleteBtn);
      habitListEl.appendChild(li);
    });

    updateProgressSummary();
  }

  habitDaysPickerEl.addEventListener("click", (event) => {
    const btn = event.target.closest(".day-pick-btn");
    if (!btn) return;
    const day = Number(btn.dataset.day);
    if (!Number.isInteger(day)) return;
    if (selectedFormDays.includes(day)) {
      if (selectedFormDays.length === 1) return; // Requiere al menos 1 día activo
      selectedFormDays = selectedFormDays.filter((d) => d !== day);
    } else {
      selectedFormDays = [...selectedFormDays, day];
    }
    renderHabitDayPicker();
  });

  habitDayFilterEl.addEventListener("click", (event) => {
    const btn = event.target.closest(".habit-filter-pill");
    if (!btn) return;
    activeHabitDayFilter = btn.dataset.filter || "today";
    renderHabits();
  });

  habitFormEl.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = habitInputEl.value.trim();
    if (!text) {
      habitInputEl.focus();
      return;
    }
    const habitDays = normalizeHabitDays(selectedFormDays);
    const newHabit = {
      id: `h-${Date.now()}`,
      text,
      category: "focus",
      days: habitDays,
      completed: false,
    };
    habits.push(newHabit);
    habitInputEl.value = "";
    const todayWeekday = getTodayWeekday();
    if (!habitDays.includes(todayWeekday)) {
      const firstScheduled = WEEKDAY_ORDER.find((d) => habitDays.includes(d));
      activeHabitDayFilter = firstScheduled !== undefined ? String(firstScheduled) : "all";
    }
    persistHabits();
    renderHabits();
    cloudUpsertHabit(newHabit, habits.length - 1);
    cloudUpsertDailyLog(getTodayKey());
  });

  /* -------------------- Módulo C: Biblioteca de Referencias -------------------- */
  const searchInputEl = document.getElementById("search-input");
  const tagFiltersEl = document.getElementById("tag-filters");
  const libraryCountEl = document.getElementById("library-count");
  const referenceGridEl = document.getElementById("reference-grid");
  const toggleBookmarkFormBtn = document.getElementById("toggle-add-bookmark-btn");
  const bookmarkFormEl = document.getElementById("bookmark-form");
  const cancelBookmarkBtn = document.getElementById("cancel-bookmark-btn");
  const bookmarkTitleEl = document.getElementById("bookmark-title");
  const bookmarkUrlEl = document.getElementById("bookmark-url");
  const bookmarkTagEl = document.getElementById("bookmark-tag");

  let bookmarks = (() => {
    const saved = readStorage(STORAGE_KEYS.BOOKMARKS, null);
    return Array.isArray(saved) && saved.length > 0
      ? saved
      : initialBookmarks.map((item) => ({ ...item }));
  })();

  const savedFilter = readStorage(STORAGE_KEYS.LIBRARY_FILTER, { tag: "all", query: "" });
  const libraryState = {
    activeTag: savedFilter?.tag || "all",
    query: typeof savedFilter?.query === "string" ? savedFilter.query : "",
  };

  function persistBookmarks() {
    writeStorage(STORAGE_KEYS.BOOKMARKS, bookmarks);
  }

  function persistLibraryFilter() {
    writeStorage(STORAGE_KEYS.LIBRARY_FILTER, libraryState);
  }

  function createExternalLinkIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "external-icon");
    svg.setAttribute("width", "15");
    svg.setAttribute("height", "15");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6");
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    poly.setAttribute("points", "15 3 21 3 21 9");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", "10");
    line.setAttribute("y1", "14");
    line.setAttribute("x2", "21");
    line.setAttribute("y2", "3");

    svg.append(path, poly, line);
    return svg;
  }

  function renderTagButtons() {
    const buttons = tagFiltersEl.querySelectorAll(".filter-pill");
    buttons.forEach((btn) => {
      const btnTag = normalizeTag(btn.dataset.tag);
      const activeTag = normalizeTag(libraryState.activeTag);
      const isActive = btnTag === activeTag;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
  }

  function renderLibrary() {
    renderTagButtons();
    const query = libraryState.query.trim().toLowerCase();
    const activeTag = normalizeTag(libraryState.activeTag);

    const filtered = bookmarks.filter((item) => {
      const itemTag = normalizeTag(item.tag);
      const matchesTag = activeTag === "all" || itemTag === activeTag;
      if (!matchesTag) return false;
      if (!query) return true;
      const haystack = `${item.title} #${itemTag} ${item.description || ""}`.toLowerCase();
      return haystack.includes(query);
    });

    libraryCountEl.textContent = `${filtered.length} de ${bookmarks.length} recursos`;
    referenceGridEl.innerHTML = "";

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "library-empty";
      empty.textContent = "No se encontraron referencias con ese filtro.";
      referenceGridEl.appendChild(empty);
      return;
    }

    filtered.forEach((item) => {
      const itemTag = normalizeTag(item.tag);
      const card = document.createElement("article");
      card.className = "reference-card";

      const top = document.createElement("div");
      top.className = "reference-card-top";

      const link = document.createElement("a");
      link.className = "reference-link";
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      const titleSpan = document.createElement("span");
      titleSpan.textContent = item.title;

      link.append(titleSpan, createExternalLinkIcon());
      top.appendChild(link);

      const desc = document.createElement("p");
      desc.className = "reference-desc";
      desc.textContent = item.description || "Recurso guardado manualmente.";

      const footer = document.createElement("div");
      footer.className = "reference-card-footer";

      const domain = document.createElement("span");
      domain.className = "reference-domain";
      domain.textContent = extractHostname(item.url);

      const badge = document.createElement("span");
      badge.className = `taxonomy-badge ${TAG_CLASS_MAP[itemTag] || "tag-ref"}`;
      badge.textContent = `#${itemTag}`;

      footer.append(domain, badge);
      card.append(top, desc, footer);
      referenceGridEl.appendChild(card);
    });
  }

  searchInputEl.value = libraryState.query;
  const debouncedRenderLibrary = debounce(() => {
    persistLibraryFilter();
    renderLibrary();
  }, 140);
  searchInputEl.addEventListener("input", (event) => {
    libraryState.query = event.target.value;
    debouncedRenderLibrary();
  });

  tagFiltersEl.addEventListener("click", (event) => {
    const button = event.target.closest(".filter-pill");
    if (!button) return;
    libraryState.activeTag = button.dataset.tag || "all";
    persistLibraryFilter();
    renderLibrary();
  });

  function setBookmarkFormVisible(visible) {
    bookmarkFormEl.hidden = !visible;
    toggleBookmarkFormBtn.setAttribute("aria-expanded", String(visible));
    if (visible) {
      bookmarkTitleEl.focus();
    }
  }

  toggleBookmarkFormBtn.addEventListener("click", () => {
    setBookmarkFormVisible(bookmarkFormEl.hidden);
  });

  cancelBookmarkBtn.addEventListener("click", () => {
    bookmarkFormEl.reset();
    setBookmarkFormVisible(false);
  });

  bookmarkFormEl.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = bookmarkTitleEl.value.trim();
    const safeUrl = sanitizeUrl(bookmarkUrlEl.value);
    const tag = normalizeTag(bookmarkTagEl.value);
    if (!title || !safeUrl) return;

    const newBookmark = {
      id: `b-${Date.now()}`,
      title,
      url: safeUrl,
      tag,
      description: "Enlace guardado en tu biblioteca local.",
    };
    bookmarks.unshift(newBookmark);
    persistBookmarks();
    bookmarkFormEl.reset();
    setBookmarkFormVisible(false);
    renderLibrary();
    cloudUpsertBookmark(newBookmark);
  });

  /* -------------------- Módulo D: UI de Registros en el Tiempo -------------------- */
  const toggleManualSessionBtn = document.getElementById("toggle-manual-session-btn");
  const manualSessionFormEl = document.getElementById("manual-session-form");
  const cancelManualSessionBtn = document.getElementById("cancel-manual-session-btn");
  const manualSessionModeEl = document.getElementById("manual-session-mode");
  const manualSessionMinutesEl = document.getElementById("manual-session-minutes");
  const manualSessionLabelEl = document.getElementById("manual-session-label");
  const kpiStreakEl = document.getElementById("kpi-streak");
  const kpiCodeMinsEl = document.getElementById("kpi-code-mins");
  const kpiCodeTodayEl = document.getElementById("kpi-code-today");
  const kpiDrawingMinsEl = document.getElementById("kpi-drawing-mins");
  const kpiDrawingTodayEl = document.getElementById("kpi-drawing-today");
  const kpiSessionsEl = document.getElementById("kpi-sessions");
  const kpiHabitsAvgEl = document.getElementById("kpi-habits-avg");
  const progressChartEl = document.getElementById("progress-chart");
  const chartTrendBadgeEl = document.getElementById("chart-trend-badge");
  const dayDetailBoxEl = document.getElementById("day-detail-box");
  const sessionLogListEl = document.getElementById("session-log-list");
  const sessionsTotalBadgeEl = document.getElementById("sessions-total-badge");
  const historyFeedbackEl = document.getElementById("history-feedback");
  historyDomReady = true;

  function showHistoryFeedback(message) {
    historyFeedbackEl.textContent = message;
    window.setTimeout(() => {
      if (historyFeedbackEl.textContent === message) {
        historyFeedbackEl.textContent = "";
      }
    }, 3500);
  }

  function hasDayActivity(log) {
    if (!log) return false;
    return (
      log.habitsCompleted > 0 ||
      log.codeSeconds > 0 ||
      log.drawingSeconds > 0 ||
      log.sessionsCount > 0
    );
  }

  function computeStreak(dailyLogs) {
    let streak = 0;
    let offset = 0;
    const todayKey = getTodayKey();
    if (!hasDayActivity(dailyLogs[todayKey])) {
      offset = -1;
    }

    for (let i = 0; i < 3650; i += 1) {
      const key = getOffsetDateKey(offset - i);
      if (hasDayActivity(dailyLogs[key])) {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  }

  function renderHistoryKpis() {
    const logs = Object.values(historyState.dailyLogs);
    const todayLog = historyState.dailyLogs[getTodayKey()] || {
      codeSeconds: 0,
      drawingSeconds: 0,
    };

    const totalCodeSeconds = logs.reduce((acc, log) => acc + (log.codeSeconds || 0), 0);
    const totalDrawingSeconds = logs.reduce((acc, log) => acc + (log.drawingSeconds || 0), 0);
    const activeDays = logs.filter(hasDayActivity).length;
    const streak = computeStreak(historyState.dailyLogs);

    kpiStreakEl.textContent = `${streak} ${streak === 1 ? "día" : "días"}`;
    kpiCodeMinsEl.textContent = formatMinutesShort(totalCodeSeconds);
    kpiCodeTodayEl.textContent = `Hoy: ${formatMinutesShort(todayLog.codeSeconds)}`;
    kpiDrawingMinsEl.textContent = formatMinutesShort(totalDrawingSeconds);
    kpiDrawingTodayEl.textContent = `Hoy: ${formatMinutesShort(todayLog.drawingSeconds)}`;
    kpiSessionsEl.textContent = String(historyState.sessions.length);
    kpiHabitsAvgEl.textContent = `Días activos: ${activeDays}`;
  }

  function renderSelectedDayDetail() {
    const dateKey = selectedHistoryDate || getTodayKey();
    const log = historyState.dailyLogs[dateKey];
    const dateObj = parseDateKeyLocal(dateKey);
    const formattedDate = new Intl.DateTimeFormat("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(dateObj);

    dayDetailBoxEl.innerHTML = "";
    const header = document.createElement("div");
    header.className = "day-detail-header";

    const dateSpan = document.createElement("span");
    dateSpan.className = "day-detail-date";
    dateSpan.textContent = dateKey === getTodayKey() ? `${formattedDate} (Hoy)` : formattedDate;

    const statsSpan = document.createElement("span");
    statsSpan.className = "day-detail-stats";
    if (!log) {
      statsSpan.textContent = "Sin registros guardados";
    } else {
      statsSpan.textContent =
        `Hábitos ${log.habitsCompleted}/${log.habitsTotal} · ` +
        `Código ${formatMinutesShort(log.codeSeconds)} · ` +
        `Dibujo ${formatMinutesShort(log.drawingSeconds)}`;
    }

    header.append(dateSpan, statsSpan);
    dayDetailBoxEl.appendChild(header);

    const habitsNote = document.createElement("p");
    habitsNote.className = "day-detail-habits";
    if (log && Array.isArray(log.completedHabitTitles) && log.completedHabitTitles.length > 0) {
      habitsNote.textContent = `Completados: ${log.completedHabitTitles.join(" · ")}`;
    } else {
      habitsNote.textContent = "No hay hábitos marcados en esta fecha.";
    }
    dayDetailBoxEl.appendChild(habitsNote);
  }

  function removeSessionById(sessionId) {
    const idx = historyState.sessions.findIndex((s) => s.id === sessionId);
    if (idx === -1) return;
    const [removed] = historyState.sessions.splice(idx, 1);
    const log = historyState.dailyLogs[removed.date];
    if (log) {
      if (removed.mode === "drawing") {
        log.drawingSeconds = Math.max(0, log.drawingSeconds - removed.durationSeconds);
      } else {
        log.codeSeconds = Math.max(0, log.codeSeconds - removed.durationSeconds);
      }
      log.sessionsCount = Math.max(0, log.sessionsCount - 1);
    }
    persistHistory();
    renderHistory();
    cloudDeleteSession(removed.id);
    cloudUpsertDailyLog(removed.date);
  }

  function renderSessionLog() {
    const total = historyState.sessions.length;
    sessionsTotalBadgeEl.textContent = `${total} ${total === 1 ? "REGISTRO" : "REGISTROS"}`;
    sessionLogListEl.innerHTML = "";

    if (total === 0) {
      const empty = document.createElement("li");
      empty.className = "session-empty";
      empty.textContent =
        "Aún no hay sesiones completadas. Finaliza un temporizador o registra un bloque manual.";
      sessionLogListEl.appendChild(empty);
      return;
    }

    const timeFmt = new Intl.DateTimeFormat("es-ES", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

    historyState.sessions.slice(0, 5).forEach((session) => {
      const li = document.createElement("li");
      li.className = "session-log-item";

      const main = document.createElement("div");
      main.className = "session-log-main";

      const badge = document.createElement("span");
      badge.className = `taxonomy-badge ${session.mode === "drawing" ? "tag-drawing" : "tag-code"}`;
      badge.textContent = session.mode === "drawing" ? "#dibujo" : "#código";

      const title = document.createElement("span");
      title.className = "session-log-title";
      title.textContent = session.label;

      main.append(badge, title);

      const meta = document.createElement("div");
      meta.className = "session-log-meta";

      const durationSpan = document.createElement("span");
      durationSpan.textContent = formatMinutesShort(session.durationSeconds);

      const whenSpan = document.createElement("span");
      const dt = new Date(session.endedAt);
      whenSpan.textContent = Number.isNaN(dt.getTime()) ? session.date : timeFmt.format(dt);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "habit-delete-btn";
      delBtn.setAttribute("aria-label", `Eliminar registro: ${session.label}`);
      delBtn.appendChild(createCloseIcon());
      delBtn.addEventListener("click", () => removeSessionById(session.id));

      meta.append(durationSpan, whenSpan, delBtn);
      li.append(main, meta);
      sessionLogListEl.appendChild(li);
    });
  }

  function renderProgressChart() {
    if (!progressChartEl) return;

    const days = [];
    for (let offset = -13; offset <= 0; offset += 1) {
      const key = getOffsetDateKey(offset);
      const dateObj = parseDateKeyLocal(key);
      const log = historyState.dailyLogs[key];
      const codeMins = Math.round((log?.codeSeconds || 0) / 60);
      const drawingMins = Math.round((log?.drawingSeconds || 0) / 60);
      const totalMins = codeMins + drawingMins;
      const habitPct =
        log && log.habitsTotal > 0
          ? Math.round((log.habitsCompleted / log.habitsTotal) * 100)
          : 0;
      days.push({
        key,
        dayNum: String(dateObj.getDate()),
        codeMins,
        drawingMins,
        totalMins,
        habitPct,
      });
    }

    const prevWeekMins = days.slice(0, 7).reduce((acc, d) => acc + d.totalMins, 0);
    const currWeekMins = days.slice(7).reduce((acc, d) => acc + d.totalMins, 0);
    const avgConsistency = Math.round(
      days.slice(7).reduce((acc, d) => acc + d.habitPct, 0) / 7
    );

    chartTrendBadgeEl.classList.remove("is-positive");
    if (currWeekMins === 0 && prevWeekMins === 0 && avgConsistency === 0) {
      chartTrendBadgeEl.textContent = "Sin sesiones esta semana";
    } else {
      const diff = currWeekMins - prevWeekMins;
      const diffText = diff >= 0 ? `+${diff}m` : `${diff}m`;
      chartTrendBadgeEl.textContent = `7d: ${currWeekMins}m (${diffText}) · ${avgConsistency}% hábitos`;
      if (diff > 0 || avgConsistency >= 50) {
        chartTrendBadgeEl.classList.add("is-positive");
      }
    }

    const svgW = 560;
    const svgH = 148;
    const padL = 8;
    const padR = 8;
    const padT = 14;
    const padB = 22;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const colW = plotW / days.length;
    const barW = Math.min(20, colW * 0.52);
    const maxMins = Math.max(30, ...days.map((d) => d.totalMins));

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${svgW} ${svgH}`);
    svg.setAttribute("class", "chart-svg");

    // Líneas guía horizontales (0%, 50%, 100%)
    [0, 0.5, 1].forEach((ratio) => {
      const y = padT + plotH * (1 - ratio);
      const gridLine = document.createElementNS(ns, "line");
      gridLine.setAttribute("x1", String(padL));
      gridLine.setAttribute("y1", y.toFixed(1));
      gridLine.setAttribute("x2", String(svgW - padR));
      gridLine.setAttribute("y2", y.toFixed(1));
      gridLine.setAttribute("stroke", "#23252a");
      gridLine.setAttribute("stroke-width", "1");
      if (ratio === 0.5) gridLine.setAttribute("stroke-dasharray", "3 3");
      svg.appendChild(gridLine);
    });

    const trendPoints = [];

    days.forEach((day, idx) => {
      const colX = padL + idx * colW;
      const centerX = colX + colW / 2;
      const barX = centerX - barW / 2;

      const group = document.createElementNS(ns, "g");
      group.setAttribute("class", "chart-bar-hit");

      const title = document.createElementNS(ns, "title");
      title.textContent =
        `${day.key}: ${day.codeMins}m código · ${day.drawingMins}m dibujo · ${day.habitPct}% hábitos`;
      group.appendChild(title);

      const bg = document.createElementNS(ns, "rect");
      bg.setAttribute("x", colX.toFixed(1));
      bg.setAttribute("y", String(padT));
      bg.setAttribute("width", colW.toFixed(1));
      bg.setAttribute("height", String(plotH));
      bg.setAttribute("rx", "4");
      bg.setAttribute(
        "class",
        `chart-col-bg${day.key === selectedHistoryDate ? " is-selected" : ""}`
      );
      group.appendChild(bg);

      const codeH = (day.codeMins / maxMins) * plotH;
      const drawH = (day.drawingMins / maxMins) * plotH;

      if (codeH > 0) {
        const codeRect = document.createElementNS(ns, "rect");
        codeRect.setAttribute("x", barX.toFixed(1));
        codeRect.setAttribute("y", (padT + plotH - codeH).toFixed(1));
        codeRect.setAttribute("width", barW.toFixed(1));
        codeRect.setAttribute("height", Math.max(2, codeH).toFixed(1));
        codeRect.setAttribute("rx", "2");
        codeRect.setAttribute("fill", "#5e6ad2");
        group.appendChild(codeRect);
      }

      if (drawH > 0) {
        const drawRect = document.createElementNS(ns, "rect");
        drawRect.setAttribute("x", barX.toFixed(1));
        drawRect.setAttribute("y", (padT + plotH - codeH - drawH).toFixed(1));
        drawRect.setAttribute("width", barW.toFixed(1));
        drawRect.setAttribute("height", Math.max(2, drawH).toFixed(1));
        drawRect.setAttribute("rx", "2");
        drawRect.setAttribute("fill", "#c5b0f4");
        group.appendChild(drawRect);
      }

      const label = document.createElementNS(ns, "text");
      label.setAttribute("x", centerX.toFixed(1));
      label.setAttribute("y", String(svgH - 6));
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("font-family", "JetBrains Mono, monospace");
      label.setAttribute("font-size", "9.5");
      label.setAttribute("fill", day.key === selectedHistoryDate ? "#f7f8f8" : "#62666d");
      label.textContent = day.dayNum;
      group.appendChild(label);

      group.addEventListener("click", () => {
        selectedHistoryDate = day.key;
        renderProgressChart();
        renderSelectedDayDetail();
      });

      svg.appendChild(group);

      const habitY = padT + plotH * (1 - day.habitPct / 100);
      trendPoints.push({ x: centerX, y: habitY, pct: day.habitPct });
    });

    // Línea de constancia de hábitos (%)
    const polyline = document.createElementNS(ns, "polyline");
    polyline.setAttribute("fill", "none");
    polyline.setAttribute("stroke", "#27a644");
    polyline.setAttribute("stroke-width", "1.75");
    polyline.setAttribute("stroke-linejoin", "round");
    polyline.setAttribute("stroke-linecap", "round");
    polyline.setAttribute(
      "points",
      trendPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
    );
    svg.appendChild(polyline);

    trendPoints.forEach((p) => {
      const dot = document.createElementNS(ns, "circle");
      dot.setAttribute("cx", p.x.toFixed(1));
      dot.setAttribute("cy", p.y.toFixed(1));
      dot.setAttribute("r", p.pct > 0 ? "3" : "2");
      dot.setAttribute("fill", p.pct > 0 ? "#27a644" : "#34343a");
      svg.appendChild(dot);
    });

    progressChartEl.innerHTML = "";
    progressChartEl.appendChild(svg);
  }

  function renderHistory() {
    renderHistoryKpis();
    renderProgressChart();
    renderSelectedDayDetail();
    renderSessionLog();
  }

  function setManualSessionFormVisible(visible) {
    manualSessionFormEl.hidden = !visible;
    toggleManualSessionBtn.setAttribute("aria-expanded", String(visible));
    if (visible) {
      manualSessionMinutesEl.focus();
    }
  }

  toggleManualSessionBtn.addEventListener("click", () => {
    setManualSessionFormVisible(manualSessionFormEl.hidden);
  });

  cancelManualSessionBtn.addEventListener("click", () => {
    manualSessionFormEl.reset();
    setManualSessionFormVisible(false);
  });

  manualSessionFormEl.addEventListener("submit", (event) => {
    event.preventDefault();
    const mode = manualSessionModeEl.value === "drawing" ? "drawing" : "code";
    const minutes = Math.min(480, Math.max(1, Number(manualSessionMinutesEl.value) || 0));
    const label = manualSessionLabelEl.value.trim() || `Bloque manual ${minutes}m`;

    recordSession({
      mode,
      label,
      durationSeconds: minutes * 60,
      dateKey: selectedHistoryDate || getTodayKey(),
    });
    manualSessionFormEl.reset();
    manualSessionMinutesEl.value = "25";
    setManualSessionFormVisible(false);
    showHistoryFeedback("Sesión guardada en historial");
  });

  /* -------------------- Módulo E: Sincronización con Supabase -------------------- */
  const syncStatusBtn = document.getElementById("sync-status-btn");
  const syncLabelEl = document.getElementById("sync-label");
  const cloudPanelEl = document.getElementById("cloud-panel");
  const closeCloudPanelBtn = document.getElementById("close-cloud-panel-btn");
  const cloudAuthFormEl = document.getElementById("cloud-auth-form");
  const cloudEmailEl = document.getElementById("cloud-email");
  const cloudPasswordEl = document.getElementById("cloud-password");
  const cloudSignUpBtn = document.getElementById("cloud-signup-btn");
  const cloudMagicBtn = document.getElementById("cloud-magic-btn");
  const cloudSessionBoxEl = document.getElementById("cloud-session-box");
  const cloudUserEmailEl = document.getElementById("cloud-user-email");
  const cloudLastSyncEl = document.getElementById("cloud-last-sync");
  const cloudSyncNowBtn = document.getElementById("cloud-sync-now-btn");
  const cloudSignOutBtn = document.getElementById("cloud-signout-btn");
  const cloudFeedbackEl = document.getElementById("cloud-feedback");

  function setCloudPanelVisible(visible) {
    cloudPanelEl.hidden = !visible;
    syncStatusBtn.setAttribute("aria-expanded", String(visible));
    if (visible && !currentUser) {
      cloudEmailEl.focus();
    }
  }

  function setSyncVisualState(status, labelText) {
    syncStatusBtn.classList.remove("is-synced", "is-syncing", "is-error");
    if (status === "synced") syncStatusBtn.classList.add("is-synced");
    if (status === "syncing") syncStatusBtn.classList.add("is-syncing");
    if (status === "error") syncStatusBtn.classList.add("is-error");
    syncLabelEl.textContent = labelText;
  }

  function setCloudFeedback(message, type = "info") {
    cloudFeedbackEl.textContent = message;
    cloudFeedbackEl.classList.remove("is-error", "is-success");
    if (type === "error") cloudFeedbackEl.classList.add("is-error");
    if (type === "success") cloudFeedbackEl.classList.add("is-success");
  }

  function formatAuthError(error) {
    const msg = String(error?.message || "");
    if (/invalid login credentials/i.test(msg)) return "Correo o contraseña incorrectos.";
    if (/email not confirmed/i.test(msg)) {
      return "Confirma tu correo electrónico antes de iniciar sesión (revisa tu bandeja).";
    }
    if (/user already registered/i.test(msg)) {
      return "Ese correo ya está registrado. Usa «Iniciar sesión» o «Enviar enlace mágico».";
    }
    if (/password should be at least/i.test(msg)) {
      return "La contraseña debe tener al menos 6 caracteres.";
    }
    return msg || "No se pudo completar la operación en Supabase.";
  }

  function updateCloudSessionUi() {
    if (currentUser) {
      cloudAuthFormEl.hidden = true;
      cloudSessionBoxEl.hidden = false;
      cloudUserEmailEl.textContent = currentUser.email || "Usuario conectado";
      setSyncVisualState("synced", "Nube");
    } else {
      cloudAuthFormEl.hidden = false;
      cloudSessionBoxEl.hidden = true;
      cloudUserEmailEl.textContent = "";
      cloudLastSyncEl.textContent = "Sin sincronizar";
      setSyncVisualState("local", "Local");
    }
  }

  function canSyncWrite() {
    return Boolean(supabaseClient && currentUser && !isCloudHydrating && cloudReadyForWrites);
  }

  async function cloudUpsertHabit(habit, sortOrder = 0) {
    if (!canSyncWrite()) return;
    const { error } = await supabaseClient.from("habits").upsert(
      {
        user_id: currentUser.id,
        client_id: habit.id,
        text: habit.text,
        category: normalizeTag(habit.category || "focus"),
        days_of_week: normalizeHabitDays(habit.days),
        completed_date: habit.completed ? getTodayKey() : null,
        sort_order: sortOrder,
      },
      { onConflict: "user_id,client_id" }
    );
    if (error) setSyncVisualState("error", "Nube: Error");
  }

  async function cloudDeleteHabit(habitId) {
    if (!canSyncWrite()) return;
    const { error } = await supabaseClient
      .from("habits")
      .delete()
      .eq("user_id", currentUser.id)
      .eq("client_id", habitId);
    if (error) setSyncVisualState("error", "Nube: Error");
  }

  async function cloudUpsertDailyLog(dateKey) {
    if (!canSyncWrite()) return;
    const log = historyState.dailyLogs[dateKey];
    if (!log) return;
    const { error } = await supabaseClient.from("daily_logs").upsert(
      {
        user_id: currentUser.id,
        log_date: dateKey,
        habits_completed: log.habitsCompleted,
        habits_total: log.habitsTotal,
        completed_habit_titles: log.completedHabitTitles || [],
        code_seconds: log.codeSeconds || 0,
        drawing_seconds: log.drawingSeconds || 0,
        sessions_count: log.sessionsCount || 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,log_date" }
    );
    if (error) setSyncVisualState("error", "Nube: Error");
  }

  async function cloudUpsertSession(session) {
    if (!canSyncWrite()) return;
    const { error } = await supabaseClient.from("focus_sessions").upsert(
      {
        user_id: currentUser.id,
        client_id: session.id,
        session_date: session.date,
        ended_at: session.endedAt,
        mode: session.mode,
        label: session.label,
        duration_seconds: session.durationSeconds,
      },
      { onConflict: "user_id,client_id" }
    );
    if (error) setSyncVisualState("error", "Nube: Error");
  }

  async function cloudDeleteSession(sessionId) {
    if (!canSyncWrite()) return;
    const { error } = await supabaseClient
      .from("focus_sessions")
      .delete()
      .eq("user_id", currentUser.id)
      .eq("client_id", sessionId);
    if (error) setSyncVisualState("error", "Nube: Error");
  }

  async function cloudUpsertBookmark(bookmark) {
    if (!canSyncWrite()) return;
    const { error } = await supabaseClient.from("bookmarks").upsert(
      {
        user_id: currentUser.id,
        client_id: bookmark.id,
        title: bookmark.title,
        url: bookmark.url,
        tag: normalizeTag(bookmark.tag),
        description: bookmark.description || "",
      },
      { onConflict: "user_id,client_id" }
    );
    if (error) setSyncVisualState("error", "Nube: Error");
  }

  async function pushAllLocalToCloud() {
    if (!supabaseClient || !currentUser) return;
    const todayKey = getTodayKey();

    if (habits.length > 0) {
      await supabaseClient.from("habits").upsert(
        habits.map((h, idx) => ({
          user_id: currentUser.id,
          client_id: h.id,
          text: h.text,
          category: normalizeTag(h.category || "focus"),
          days_of_week: normalizeHabitDays(h.days),
          completed_date: h.completed ? todayKey : null,
          sort_order: idx,
        })),
        { onConflict: "user_id,client_id" }
      );
    }

    if (bookmarks.length > 0) {
      await supabaseClient.from("bookmarks").upsert(
        bookmarks.map((b) => ({
          user_id: currentUser.id,
          client_id: b.id,
          title: b.title,
          url: b.url,
          tag: normalizeTag(b.tag),
          description: b.description || "",
        })),
        { onConflict: "user_id,client_id" }
      );
    }

    const logRows = Object.values(historyState.dailyLogs).map((log) => ({
      user_id: currentUser.id,
      log_date: log.date,
      habits_completed: log.habitsCompleted || 0,
      habits_total: log.habitsTotal || 0,
      completed_habit_titles: log.completedHabitTitles || [],
      code_seconds: log.codeSeconds || 0,
      drawing_seconds: log.drawingSeconds || 0,
      sessions_count: log.sessionsCount || 0,
      updated_at: new Date().toISOString(),
    }));
    if (logRows.length > 0) {
      await supabaseClient.from("daily_logs").upsert(logRows, { onConflict: "user_id,log_date" });
    }

    if (historyState.sessions.length > 0) {
      await supabaseClient.from("focus_sessions").upsert(
        historyState.sessions.map((s) => ({
          user_id: currentUser.id,
          client_id: s.id,
          session_date: s.date,
          ended_at: s.endedAt,
          mode: s.mode,
          label: s.label,
          duration_seconds: s.durationSeconds,
        })),
        { onConflict: "user_id,client_id" }
      );
    }

    if (journalEntries.length > 0) {
      await supabaseClient.from("journal_entries").upsert(
        journalEntries.map((entry) => ({
          user_id: currentUser.id,
          client_id: entry.id,
          entry_date: entry.date,
          mood: entry.mood || "enfocado",
          title: entry.title || "",
          content: entry.content,
          highlight: entry.highlight || "",
          tomorrow_focus: entry.tomorrowFocus || "",
          created_at: entry.createdAt,
          updated_at: entry.updatedAt || entry.createdAt,
        })),
        { onConflict: "user_id,client_id" }
      );
    }
  }

  async function cloudUpsertJournalEntry(entry) {
    if (!canSyncWrite()) return;
    const { error } = await supabaseClient.from("journal_entries").upsert(
      {
        user_id: currentUser.id,
        client_id: entry.id,
        entry_date: entry.date,
        mood: entry.mood || "enfocado",
        title: entry.title || "",
        content: entry.content,
        highlight: entry.highlight || "",
        tomorrow_focus: entry.tomorrowFocus || "",
        created_at: entry.createdAt,
        updated_at: entry.updatedAt || entry.createdAt,
      },
      { onConflict: "user_id,client_id" }
    );
    if (error) setSyncVisualState("error", "Error");
  }

  async function cloudDeleteJournalEntry(entryId) {
    if (!canSyncWrite()) return;
    const { error } = await supabaseClient
      .from("journal_entries")
      .delete()
      .eq("user_id", currentUser.id)
      .eq("client_id", entryId);
    if (error) setSyncVisualState("error", "Error");
  }

  async function syncWithCloud({ uploadIfCloudEmpty = true } = {}) {
    if (!supabaseClient || !currentUser) return;
    setSyncVisualState("syncing", "Sincronizando...");
    isCloudHydrating = true;

    try {
      const [habitsRes, logsRes, sessionsRes, bookmarksRes, journalRes] = await Promise.all([
        supabaseClient
          .from("habits")
          .select("client_id, text, category, days_of_week, completed_date, sort_order")
          .order("sort_order", { ascending: true })
          .order("id", { ascending: true }),
        supabaseClient
          .from("daily_logs")
          .select(
            "log_date, habits_completed, habits_total, completed_habit_titles, code_seconds, drawing_seconds, sessions_count"
          )
          .order("log_date", { ascending: false })
          .limit(120),
        supabaseClient
          .from("focus_sessions")
          .select("client_id, session_date, ended_at, mode, label, duration_seconds")
          .order("ended_at", { ascending: false })
          .limit(200),
        supabaseClient
          .from("bookmarks")
          .select("client_id, title, url, tag, description")
          .order("created_at", { ascending: false }),
        supabaseClient
          .from("journal_entries")
          .select(
            "client_id, entry_date, mood, title, content, highlight, tomorrow_focus, created_at, updated_at"
          )
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

      const firstError =
        habitsRes.error ||
        logsRes.error ||
        sessionsRes.error ||
        bookmarksRes.error ||
        journalRes.error;
      if (firstError) throw firstError;

      const cloudHabits = habitsRes.data || [];
      const cloudLogs = logsRes.data || [];
      const cloudSessions = sessionsRes.data || [];
      const cloudBookmarks = bookmarksRes.data || [];
      const cloudJournal = journalRes.data || [];

      const isCloudEmpty =
        cloudHabits.length === 0 &&
        cloudLogs.length === 0 &&
        cloudSessions.length === 0 &&
        cloudBookmarks.length === 0 &&
        cloudJournal.length === 0;

      if (isCloudEmpty && uploadIfCloudEmpty) {
        await pushAllLocalToCloud();
      } else {
        const todayKey = getTodayKey();

        if (cloudHabits.length === 0 && habits.length > 0) {
          const { error: habitSeedErr } = await supabaseClient.from("habits").upsert(
            habits.map((h, idx) => ({
              user_id: currentUser.id,
              client_id: h.id,
              text: h.text,
              category: normalizeTag(h.category || "focus"),
              days_of_week: normalizeHabitDays(h.days),
              completed_date: h.completed ? todayKey : null,
              sort_order: idx,
            })),
            { onConflict: "user_id,client_id" }
          );
          if (habitSeedErr) throw habitSeedErr;
        } else if (cloudHabits.length > 0) {
          const cloudHabitIds = new Set(cloudHabits.map((row) => row.client_id));
          const localCustomHabits = habits.filter(
            (h) => !cloudHabitIds.has(h.id) && /^h-\d+/.test(String(h.id))
          );

          const mappedCloudHabits = cloudHabits.map((row) => ({
            id: row.client_id,
            text: row.text,
            category: row.category || "focus",
            days: normalizeHabitDays(row.days_of_week),
            completed: row.completed_date === todayKey,
          }));

          if (localCustomHabits.length > 0) {
            await supabaseClient.from("habits").upsert(
              localCustomHabits.map((h, offset) => ({
                user_id: currentUser.id,
                client_id: h.id,
                text: h.text,
                category: normalizeTag(h.category || "focus"),
                days_of_week: normalizeHabitDays(h.days),
                completed_date: h.completed ? todayKey : null,
                sort_order: mappedCloudHabits.length + offset,
              })),
              { onConflict: "user_id,client_id" }
            );
          }

          habits = [...mappedCloudHabits, ...localCustomHabits];
          writeStorage(STORAGE_KEYS.HABITS, { date: todayKey, items: habits });
        }

        if (cloudBookmarks.length === 0 && bookmarks.length > 0) {
          await supabaseClient.from("bookmarks").upsert(
            bookmarks.map((b) => ({
              user_id: currentUser.id,
              client_id: b.id,
              title: b.title,
              url: b.url,
              tag: normalizeTag(b.tag),
              description: b.description || "",
            })),
            { onConflict: "user_id,client_id" }
          );
        } else if (cloudBookmarks.length > 0) {
          const cloudBookmarkIds = new Set(cloudBookmarks.map((row) => row.client_id));
          const localCustomBookmarks = bookmarks.filter(
            (b) => !cloudBookmarkIds.has(b.id) && /^b-\d+/.test(String(b.id))
          );

          const mappedCloudBookmarks = cloudBookmarks.map((row) => ({
            id: row.client_id,
            title: row.title,
            url: row.url,
            tag: row.tag,
            description: row.description || "",
          }));

          if (localCustomBookmarks.length > 0) {
            await supabaseClient.from("bookmarks").upsert(
              localCustomBookmarks.map((b) => ({
                user_id: currentUser.id,
                client_id: b.id,
                title: b.title,
                url: b.url,
                tag: normalizeTag(b.tag),
                description: b.description || "",
              })),
              { onConflict: "user_id,client_id" }
            );
          }

          bookmarks = [...localCustomBookmarks, ...mappedCloudBookmarks];
          persistBookmarks();
        }

        // Fusiona sesiones locales que aún no existan en la nube
        const cloudSessionIds = new Set(cloudSessions.map((s) => s.client_id));
        const localOnlySessions = historyState.sessions.filter(
          (s) => !cloudSessionIds.has(s.id)
        );
        if (localOnlySessions.length > 0) {
          await supabaseClient.from("focus_sessions").upsert(
            localOnlySessions.map((s) => ({
              user_id: currentUser.id,
              client_id: s.id,
              session_date: s.date,
              ended_at: s.endedAt,
              mode: s.mode,
              label: s.label,
              duration_seconds: s.durationSeconds,
            })),
            { onConflict: "user_id,client_id" }
          );
        }

        const mergedLogs = {};
        cloudLogs.forEach((row) => {
          mergedLogs[row.log_date] = {
            date: row.log_date,
            habitsCompleted: row.habits_completed || 0,
            habitsTotal: row.habits_total || 0,
            completedHabitTitles: Array.isArray(row.completed_habit_titles)
              ? row.completed_habit_titles
              : [],
            codeSeconds: row.code_seconds || 0,
            drawingSeconds: row.drawing_seconds || 0,
            sessionsCount: row.sessions_count || 0,
          };
        });

        localOnlySessions.forEach((s) => {
          if (!mergedLogs[s.date]) {
            mergedLogs[s.date] = {
              date: s.date,
              habitsCompleted: 0,
              habitsTotal: habits.length,
              completedHabitTitles: [],
              codeSeconds: 0,
              drawingSeconds: 0,
              sessionsCount: 0,
            };
          }
          if (s.mode === "drawing") mergedLogs[s.date].drawingSeconds += s.durationSeconds;
          else mergedLogs[s.date].codeSeconds += s.durationSeconds;
          mergedLogs[s.date].sessionsCount += 1;
        });

        const mappedCloudSessions = cloudSessions.map((row) => ({
          id: row.client_id,
          date: row.session_date,
          endedAt: row.ended_at,
          mode: row.mode,
          label: row.label,
          durationSeconds: row.duration_seconds,
        }));

        historyState = {
          dailyLogs: mergedLogs,
          sessions: [...localOnlySessions, ...mappedCloudSessions].sort(
            (a, b) => new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime()
          ),
        };
        syncHabitsSnapshotForDate(todayKey, habits);
        persistHistory();

        if (localOnlySessions.length > 0 && mergedLogs[todayKey]) {
          await supabaseClient.from("daily_logs").upsert(
            {
              user_id: currentUser.id,
              log_date: todayKey,
              habits_completed: mergedLogs[todayKey].habitsCompleted,
              habits_total: mergedLogs[todayKey].habitsTotal,
              completed_habit_titles: mergedLogs[todayKey].completedHabitTitles,
              code_seconds: mergedLogs[todayKey].codeSeconds,
              drawing_seconds: mergedLogs[todayKey].drawingSeconds,
              sessions_count: mergedLogs[todayKey].sessionsCount,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,log_date" }
          );
        }

        // Fusiona entradas locales del diario que no existan en la nube
        const cloudJournalIds = new Set(cloudJournal.map((j) => j.client_id));
        const localOnlyJournal = journalEntries.filter((j) => !cloudJournalIds.has(j.id));
        if (localOnlyJournal.length > 0) {
          await supabaseClient.from("journal_entries").upsert(
            localOnlyJournal.map((entry) => ({
              user_id: currentUser.id,
              client_id: entry.id,
              entry_date: entry.date,
              mood: entry.mood || "enfocado",
              title: entry.title || "",
              content: entry.content,
              highlight: entry.highlight || "",
              tomorrow_focus: entry.tomorrowFocus || "",
              created_at: entry.createdAt,
              updated_at: entry.updatedAt || entry.createdAt,
            })),
            { onConflict: "user_id,client_id" }
          );
        }

        const mappedCloudJournal = cloudJournal.map((row) => ({
          id: row.client_id,
          date: row.entry_date,
          mood: row.mood || "enfocado",
          title: row.title || "",
          content: row.content,
          highlight: row.highlight || "",
          tomorrowFocus: row.tomorrow_focus || "",
          createdAt: row.created_at,
          updatedAt: row.updated_at || row.created_at,
        }));

        journalEntries = [...localOnlyJournal, ...mappedCloudJournal].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        persistJournal();
      }

      cloudReadyForWrites = true;
      renderHabits();
      renderLibrary();
      renderHistory();
      renderJournal();

      const nowStr = new Intl.DateTimeFormat("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date());
      cloudLastSyncEl.textContent = `Última sincronización: ${nowStr}`;
      setSyncVisualState("synced", "Nube");
    } catch (error) {
      setSyncVisualState("error", "Error");
      setCloudFeedback(formatAuthError(error), "error");
    } finally {
      isCloudHydrating = false;
    }
  }

  function bindSupabaseListeners() {
    if (!supabaseClient || supabaseAuthBound) return;
    supabaseAuthBound = true;

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user || null;
      const changedUser = nextUser?.id !== currentUser?.id;
      currentUser = nextUser;
      updateCloudSessionUi();
      if (currentUser && changedUser) {
        syncWithCloud({ uploadIfCloudEmpty: true });
      } else if (!currentUser) {
        cloudReadyForWrites = false;
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && currentUser && cloudReadyForWrites) {
        syncWithCloud({ uploadIfCloudEmpty: false });
      }
    });
  }

  function ensureSupabaseClient() {
    if (supabaseClient) {
      bindSupabaseListeners();
      return Promise.resolve(supabaseClient);
    }
    if (supabaseLoadPromise) return supabaseLoadPromise;

    supabaseLoadPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = SUPABASE_CDN_URL;
      script.async = true;
      script.onload = () => {
        if (window.supabase && typeof window.supabase.createClient === "function") {
          supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
          bindSupabaseListeners();
        }
        resolve(supabaseClient);
      };
      script.onerror = () => {
        resolve(null);
      };
      document.head.appendChild(script);
    });

    return supabaseLoadPromise;
  }

  syncStatusBtn.addEventListener("click", () => {
    const opening = cloudPanelEl.hidden;
    setCloudPanelVisible(opening);
    if (opening) {
      ensureSupabaseClient();
    }
  });

  closeCloudPanelBtn.addEventListener("click", () => {
    setCloudPanelVisible(false);
  });

  cloudAuthFormEl.addEventListener("submit", async (event) => {
    event.preventDefault();
    setCloudFeedback("Conectando...");
    const client = await ensureSupabaseClient();
    if (!client) {
      setCloudFeedback("Cliente de Supabase no disponible.", "error");
      return;
    }
    const email = cloudEmailEl.value.trim();
    const password = cloudPasswordEl.value;
    if (!email || !password) {
      setCloudFeedback("Ingresa tu correo y contraseña.", "error");
      return;
    }
    setCloudFeedback("Iniciando sesión...");
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      setCloudFeedback(formatAuthError(error), "error");
      return;
    }
    cloudPasswordEl.value = "";
    setCloudFeedback("Sesión iniciada y sincronizada.", "success");
  });

  cloudSignUpBtn.addEventListener("click", async () => {
    const client = await ensureSupabaseClient();
    if (!client) {
      setCloudFeedback("Cliente de Supabase no disponible.", "error");
      return;
    }
    const email = cloudEmailEl.value.trim();
    const password = cloudPasswordEl.value;
    if (!email || password.length < 6) {
      setCloudFeedback("Usa un correo válido y una contraseña de al menos 6 caracteres.", "error");
      return;
    }
    setCloudFeedback("Creando cuenta...");
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    if (error) {
      setCloudFeedback(formatAuthError(error), "error");
      return;
    }
    if (data.user && !data.session) {
      setCloudFeedback(
        "Cuenta creada. Revisa tu correo para confirmar el acceso y luego inicia sesión.",
        "success"
      );
    } else {
      cloudPasswordEl.value = "";
      setCloudFeedback("Cuenta creada y conectada.", "success");
    }
  });

  cloudMagicBtn.addEventListener("click", async () => {
    const client = await ensureSupabaseClient();
    if (!client) {
      setCloudFeedback("Cliente de Supabase no disponible.", "error");
      return;
    }
    const email = cloudEmailEl.value.trim();
    if (!email) {
      setCloudFeedback("Escribe tu correo para recibir el enlace mágico.", "error");
      return;
    }
    setCloudFeedback("Enviando enlace mágico...");
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    if (error) {
      setCloudFeedback(formatAuthError(error), "error");
      return;
    }
    setCloudFeedback("Enlace enviado. Ábrelo desde tu correo en este dispositivo.", "success");
  });

  cloudSyncNowBtn.addEventListener("click", async () => {
    await ensureSupabaseClient();
    setCloudFeedback("Sincronizando con Supabase...");
    await syncWithCloud({ uploadIfCloudEmpty: true });
    setCloudFeedback("Datos actualizados desde la nube.", "success");
  });

  cloudSignOutBtn.addEventListener("click", async () => {
    const client = await ensureSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
    cloudReadyForWrites = false;
    currentUser = null;
    updateCloudSessionUi();
    setCloudFeedback("Sesión cerrada. Modo local activo.");
  });

  // Solo carga el SDK de Supabase al arrancar si ya existe una sesión guardada
  try {
    if (localStorage.getItem(SUPABASE_AUTH_TOKEN_KEY)) {
      ensureSupabaseClient();
    }
  } catch {
    // Modo local sin acceso a storage
  }

  /* -------------------- Módulo E: Diario Personal -------------------- */
  const journalDayContextEl = document.getElementById("journal-day-context");
  const journalFormEl = document.getElementById("journal-form");
  const journalMoodPickerEl = document.getElementById("journal-mood-picker");
  const journalTitleEl = document.getElementById("journal-title");
  const journalContentEl = document.getElementById("journal-content");
  const journalHighlightEl = document.getElementById("journal-highlight");
  const journalTomorrowEl = document.getElementById("journal-tomorrow");
  const journalWordCountEl = document.getElementById("journal-word-count");
  const journalFeedbackEl = document.getElementById("journal-feedback");
  const journalSaveBtn = document.getElementById("journal-save-btn");
  const journalCancelEditBtn = document.getElementById("journal-cancel-edit-btn");
  const journalPromptBtn = document.getElementById("journal-prompt-btn");
  const journalSearchEl = document.getElementById("journal-search");
  const journalTotalBadgeEl = document.getElementById("journal-total-badge");
  const journalListEl = document.getElementById("journal-list");

  const JOURNAL_PROMPTS = [
    "¿Cómo estuvo tu día hoy? ¿Qué te dejó más satisfecho al terminar la jornada?",
    "¿Qué destrabaste hoy en código o dibujo?",
    "¿Qué referencia, trazo o solución técnica te salió mejor hoy?",
    "¿Qué te distrajo hoy y qué pequeño ajuste harás mañana?",
    "Anota una idea o sensación que no quieras olvidar antes de dormir...",
  ];

  const JOURNAL_MOOD_BADGES = {
    enfocado: { label: "Enfocado", cls: "tag-code" },
    creativo: { label: "Creativo", cls: "tag-drawing" },
    constante: { label: "Constante", cls: "mood-badge-constante" },
    cansado: { label: "Cansado", cls: "tag-tools" },
  };

  let journalEntries = (() => {
    const saved = readStorage(STORAGE_KEYS.JOURNAL, null);
    return Array.isArray(saved) ? saved : [];
  })();

  const savedDraft = readStorage(STORAGE_KEYS.JOURNAL_DRAFT, null);
  let journalMood =
    savedDraft?.mood && JOURNAL_MOOD_BADGES[savedDraft.mood] ? savedDraft.mood : "enfocado";
  let editingJournalId = null;
  let journalQuery = "";
  let promptCursor = 0;

  if (savedDraft) {
    if (typeof savedDraft.title === "string") journalTitleEl.value = savedDraft.title;
    if (typeof savedDraft.content === "string") journalContentEl.value = savedDraft.content;
    if (typeof savedDraft.highlight === "string") journalHighlightEl.value = savedDraft.highlight;
    if (typeof savedDraft.tomorrowFocus === "string") {
      journalTomorrowEl.value = savedDraft.tomorrowFocus;
    }
  }

  function persistJournal() {
    writeStorage(STORAGE_KEYS.JOURNAL, journalEntries);
  }

  function persistJournalDraft() {
    if (editingJournalId) return;
    writeStorage(STORAGE_KEYS.JOURNAL_DRAFT, {
      mood: journalMood,
      title: journalTitleEl.value,
      content: journalContentEl.value,
      highlight: journalHighlightEl.value,
      tomorrowFocus: journalTomorrowEl.value,
    });
  }

  function updateJournalDayContext() {
    if (!journalDayContextEl) return;
    const todayKey = getTodayKey();
    const todayLog = historyState.dailyLogs[todayKey];
    const todayWeekday = getTodayWeekday();
    const todayHabits = habits.filter((h) => isHabitScheduledForDay(h, todayWeekday));
    const completed = todayHabits.filter((h) => h.completed).length;
    const codeMins = Math.round((todayLog?.codeSeconds || 0) / 60);
    const drawMins = Math.round((todayLog?.drawingSeconds || 0) / 60);
    journalDayContextEl.textContent =
      `Resumen de hoy: ${completed}/${todayHabits.length} hábitos · ${codeMins} min código · ${drawMins} min dibujo`;
  }

  function showJournalFeedback(message) {
    journalFeedbackEl.textContent = message;
    window.setTimeout(() => {
      if (journalFeedbackEl.textContent === message) {
        journalFeedbackEl.textContent = "";
      }
    }, 3000);
  }

  function updateJournalWordCount() {
    const combined = [
      journalTitleEl.value,
      journalContentEl.value,
      journalHighlightEl.value,
      journalTomorrowEl.value,
    ]
      .join(" ")
      .trim();
    const words = combined ? combined.split(/\s+/).length : 0;
    journalWordCountEl.textContent = `${words} ${words === 1 ? "PALABRA" : "PALABRAS"}`;
  }

  function renderJournalMoodPicker() {
    const pills = journalMoodPickerEl.querySelectorAll(".mood-pill");
    pills.forEach((pill) => {
      const active = pill.dataset.mood === journalMood;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-pressed", String(active));
    });
  }

  function formatJournalTimestamp(isoString, fallbackDate) {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return fallbackDate;
    const entryDay = getDateKeyFromDate(dt);
    const timePart = new Intl.DateTimeFormat("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(dt);

    if (entryDay === getTodayKey()) return `Hoy · ${timePart}`;
    if (entryDay === getOffsetDateKey(-1)) return `Ayer · ${timePart}`;

    const datePart = new Intl.DateTimeFormat("es-ES", {
      day: "numeric",
      month: "short",
    }).format(dt);
    return `${datePart} · ${timePart}`;
  }

  function exitJournalEditMode() {
    editingJournalId = null;
    journalSaveBtn.textContent = "Guardar página";
    journalCancelEditBtn.hidden = true;
    const draft = readStorage(STORAGE_KEYS.JOURNAL_DRAFT, null);
    journalTitleEl.value = draft?.title || "";
    journalContentEl.value = draft?.content || "";
    journalHighlightEl.value = draft?.highlight || "";
    journalTomorrowEl.value = draft?.tomorrowFocus || "";
    journalMood = draft?.mood && JOURNAL_MOOD_BADGES[draft.mood] ? draft.mood : "enfocado";
    renderJournalMoodPicker();
    updateJournalWordCount();
  }

  function renderJournal() {
    updateJournalDayContext();
    renderJournalMoodPicker();
    updateJournalWordCount();
    if (typeof renderWelcomeBanner === "function") renderWelcomeBanner();

    const query = journalQuery.trim().toLowerCase();
    const visibleEntries = query
      ? journalEntries.filter((entry) => {
          const hay =
            `${entry.title || ""} ${entry.content} ${entry.highlight || ""} ${entry.tomorrowFocus || ""} ${entry.date}`.toLowerCase();
          return hay.includes(query);
        })
      : journalEntries;

    const total = journalEntries.length;
    journalTotalBadgeEl.textContent = query
      ? `${visibleEntries.length} DE ${total}`
      : `${total} ${total === 1 ? "ENTRADA" : "ENTRADAS"}`;
    journalListEl.innerHTML = "";

    if (visibleEntries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "session-empty";
      empty.textContent =
        total === 0
          ? "Tu diario está vacío. Cierra tu día escribiendo unas líneas."
          : "No hay entradas que coincidan con tu búsqueda.";
      journalListEl.appendChild(empty);
      return;
    }

    visibleEntries.forEach((entry) => {
      const card = document.createElement("article");
      card.className = "journal-entry-card";

      const top = document.createElement("div");
      top.className = "journal-entry-top";

      const dateSpan = document.createElement("span");
      dateSpan.className = "journal-entry-date";
      dateSpan.textContent = formatJournalTimestamp(entry.createdAt, entry.date);

      const moodMeta = JOURNAL_MOOD_BADGES[entry.mood] || JOURNAL_MOOD_BADGES.enfocado;
      const moodBadge = document.createElement("span");
      moodBadge.className = `taxonomy-badge ${moodMeta.cls}`;
      moodBadge.textContent = moodMeta.label;

      top.append(dateSpan, moodBadge);
      card.appendChild(top);

      if (entry.title) {
        const titleEl = document.createElement("h3");
        titleEl.className = "journal-entry-title";
        titleEl.textContent = entry.title;
        card.appendChild(titleEl);
      }

      if (entry.content) {
        const bodyEl = document.createElement("p");
        bodyEl.className = "journal-entry-body";
        bodyEl.textContent = entry.content;
        card.appendChild(bodyEl);
      }

      if (entry.highlight || entry.tomorrowFocus) {
        const highlightsBox = document.createElement("div");
        highlightsBox.className = "journal-entry-highlights";

        if (entry.highlight) {
          const p = document.createElement("p");
          p.className = "journal-highlight-line";
          const tag = document.createElement("span");
          tag.className = "journal-highlight-tag";
          tag.textContent = "Lo mejor: ";
          p.append(tag, document.createTextNode(entry.highlight));
          highlightsBox.appendChild(p);
        }

        if (entry.tomorrowFocus) {
          const p = document.createElement("p");
          p.className = "journal-highlight-line";
          const tag = document.createElement("span");
          tag.className = "journal-highlight-tag";
          tag.textContent = "Mañana: ";
          p.append(tag, document.createTextNode(entry.tomorrowFocus));
          highlightsBox.appendChild(p);
        }

        card.appendChild(highlightsBox);
      }

      const actions = document.createElement("div");
      actions.className = "journal-entry-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "journal-action-btn";
      editBtn.textContent = "Editar";
      editBtn.addEventListener("click", () => {
        editingJournalId = entry.id;
        journalMood = entry.mood || "enfocado";
        journalTitleEl.value = entry.title || "";
        journalContentEl.value = entry.content;
        journalHighlightEl.value = entry.highlight || "";
        journalTomorrowEl.value = entry.tomorrowFocus || "";
        journalSaveBtn.textContent = "Actualizar";
        journalCancelEditBtn.hidden = false;
        renderJournalMoodPicker();
        updateJournalWordCount();
        journalContentEl.focus();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "journal-action-btn is-danger";
      delBtn.textContent = "Eliminar";
      delBtn.addEventListener("click", () => {
        journalEntries = journalEntries.filter((item) => item.id !== entry.id);
        if (editingJournalId === entry.id) {
          exitJournalEditMode();
        }
        persistJournal();
        renderJournal();
        cloudDeleteJournalEntry(entry.id);
        showJournalFeedback("Entrada eliminada");
      });

      actions.append(editBtn, delBtn);
      card.appendChild(actions);
      journalListEl.appendChild(card);
    });
  }

  journalMoodPickerEl.addEventListener("click", (event) => {
    const pill = event.target.closest(".mood-pill");
    if (!pill) return;
    journalMood = pill.dataset.mood || "enfocado";
    renderJournalMoodPicker();
    persistJournalDraft();
  });

  function syncJournalInputs() {
    updateJournalWordCount();
    persistJournalDraft();
  }

  journalTitleEl.addEventListener("input", syncJournalInputs);
  journalHighlightEl.addEventListener("input", syncJournalInputs);
  journalTomorrowEl.addEventListener("input", syncJournalInputs);
  journalContentEl.addEventListener("input", syncJournalInputs);

  const debouncedRenderJournal = debounce(renderJournal, 140);
  journalSearchEl.addEventListener("input", (event) => {
    journalQuery = event.target.value;
    debouncedRenderJournal();
  });

  journalContentEl.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      journalFormEl.requestSubmit();
    }
  });

  journalPromptBtn.addEventListener("click", () => {
    promptCursor = (promptCursor + 1) % JOURNAL_PROMPTS.length;
    journalContentEl.placeholder = JOURNAL_PROMPTS[promptCursor];
    journalContentEl.focus();
  });

  journalCancelEditBtn.addEventListener("click", exitJournalEditMode);

  journalFormEl.addEventListener("submit", (event) => {
    event.preventDefault();
    const content = journalContentEl.value.trim();
    const title = journalTitleEl.value.trim();
    const highlight = journalHighlightEl.value.trim();
    const tomorrowFocus = journalTomorrowEl.value.trim();
    if (!content && !title && !highlight && !tomorrowFocus) {
      showJournalFeedback("Escribe algo antes de guardar");
      journalContentEl.focus();
      return;
    }

    const nowIso = new Date().toISOString();
    if (editingJournalId) {
      const target = journalEntries.find((item) => item.id === editingJournalId);
      if (target) {
        target.mood = journalMood;
        target.title = title;
        target.content = content;
        target.highlight = highlight;
        target.tomorrowFocus = tomorrowFocus;
        target.updatedAt = nowIso;
        persistJournal();
        cloudUpsertJournalEntry(target);
      }
      exitJournalEditMode();
      renderJournal();
      showJournalFeedback("Página actualizada");
      return;
    }

    const newEntry = {
      id: `j-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: getTodayKey(),
      mood: journalMood,
      title,
      content,
      highlight,
      tomorrowFocus,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    journalEntries.unshift(newEntry);
    persistJournal();
    journalTitleEl.value = "";
    journalContentEl.value = "";
    journalHighlightEl.value = "";
    journalTomorrowEl.value = "";
    writeStorage(STORAGE_KEYS.JOURNAL_DRAFT, {
      mood: journalMood,
      title: "",
      content: "",
      highlight: "",
      tomorrowFocus: "",
    });
    renderJournal();
    cloudUpsertJournalEntry(newEntry);
    showJournalFeedback("Página guardada");
  });

  /* -------------------- Bienvenida y Prioridades Acumuladas -------------------- */
  const welcomeHeadingEl = document.getElementById("welcome-heading");
  const welcomeSubtitleEl = document.getElementById("welcome-subtitle");
  const welcomePrioritiesEl = document.getElementById("welcome-priorities");
  const welcomeJournalBtn = document.getElementById("welcome-journal-btn");

  let donePriorityIds = (() => {
    const saved = readStorage(STORAGE_KEYS.DONE_PRIORITIES, null);
    return Array.isArray(saved) ? saved : [];
  })();

  function getGreetingByHour() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return "¡Buenos días!";
    if (hour >= 12 && hour < 19) return "¡Buenas tardes!";
    return "¡Buenas noches!";
  }

  function renderWelcomeBanner() {
    if (!welcomeHeadingEl || !welcomePrioritiesEl) return;
    welcomeHeadingEl.textContent = getGreetingByHour();

    const activePriorities = journalEntries.filter(
      (entry) =>
        typeof entry.tomorrowFocus === "string" &&
        entry.tomorrowFocus.trim().length > 0 &&
        !donePriorityIds.includes(entry.id)
    );

    welcomePrioritiesEl.innerHTML = "";

    if (activePriorities.length === 0) {
      welcomeSubtitleEl.textContent =
        "Aún no tienes prioridades acumuladas. Escribe en «Prioridad para mañana» al cerrar tu día para destacarlas aquí.";
      const empty = document.createElement("span");
      empty.className = "welcome-empty";
      empty.textContent = "Sin prioridades pendientes por retomar.";
      welcomePrioritiesEl.appendChild(empty);
      return;
    }

    welcomeSubtitleEl.textContent =
      activePriorities.length === 1
        ? "Tienes 1 prioridad destacada para enfocarte hoy:"
        : `Tienes ${activePriorities.length} prioridades acumuladas para retomar hoy:`;

    activePriorities.forEach((entry, index) => {
      const chip = document.createElement("div");
      chip.className = index === 0 ? "priority-chip is-featured" : "priority-chip";

      const body = document.createElement("div");
      body.className = "priority-chip-body";

      if (index === 0) {
        const badge = document.createElement("span");
        badge.className = "priority-badge";
        badge.textContent = "Destacado";
        body.appendChild(badge);
      }

      const textSpan = document.createElement("span");
      textSpan.className = "priority-text";
      textSpan.textContent = entry.tomorrowFocus.trim();

      const dateSpan = document.createElement("span");
      dateSpan.className = "priority-date";
      dateSpan.textContent = formatJournalTimestamp(entry.createdAt, entry.date);

      body.append(textSpan, dateSpan);

      const doneBtn = document.createElement("button");
      doneBtn.type = "button";
      doneBtn.className = "priority-done-btn";
      doneBtn.setAttribute("aria-label", `Completar prioridad: ${entry.tomorrowFocus.trim()}`);
      doneBtn.title = "Marcar prioridad como completada";
      doneBtn.appendChild(createCheckIcon());
      doneBtn.addEventListener("click", () => {
        if (!donePriorityIds.includes(entry.id)) {
          donePriorityIds.push(entry.id);
          writeStorage(STORAGE_KEYS.DONE_PRIORITIES, donePriorityIds);
        }
        renderWelcomeBanner();
      });

      chip.append(body, doneBtn);
      welcomePrioritiesEl.appendChild(chip);
    });
  }

  /* -------------------- Pestañas móviles (< 1024px) -------------------- */
  const dashboardGridEl = document.querySelector(".dashboard-grid");
  const mobileTabButtons = document.querySelectorAll(".mobile-tab-btn");

  function setActiveMobileTab(nextTab) {
    dashboardGridEl.setAttribute("data-active-tab", nextTab);
    mobileTabButtons.forEach((other) => {
      const active = other.dataset.tab === nextTab;
      other.classList.toggle("is-active", active);
      other.setAttribute("aria-selected", String(active));
    });
  }

  mobileTabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveMobileTab(btn.dataset.tab || "focus");
    });
  });

  if (welcomeJournalBtn) {
    welcomeJournalBtn.addEventListener("click", () => {
      if (window.innerWidth < 1024) {
        setActiveMobileTab("journal");
      }
      journalTomorrowEl.scrollIntoView({ behavior: "smooth", block: "center" });
      journalTomorrowEl.focus();
    });
  }

  /* -------------------- PWA: Service Worker e Instalación -------------------- */
  const installAppBtn = document.getElementById("install-app-btn");
  let deferredInstallPrompt = null;

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Silencioso en entornos sin soporte SW
      });
    });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installAppBtn) {
      installAppBtn.hidden = false;
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (installAppBtn) {
      installAppBtn.hidden = true;
    }
  });

  if (installAppBtn) {
    installAppBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installAppBtn.hidden = true;
    });
  }

  /* -------------------- Inicialización -------------------- */
  renderSystemDate();
  renderTimer();
  renderHabits();
  renderLibrary();
  renderHistory();
  renderJournal();
  renderWelcomeBanner();
  updateCloudSessionUi();
})();
