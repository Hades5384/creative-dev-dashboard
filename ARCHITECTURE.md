# ARCHITECTURE.md — Creative Dev Studio

Referencia técnica estructural para agentes de IA sobre el tablero de productividad **Creative Dev Studio**, diseñado para desarrolladores que practican dibujo, optimizado para funcionar con bajo consumo de memoria (incluyendo equipos de 1 GB de RAM / `1024x600` como HP Mini 110) y con sincronización multi-dispositivo vía Supabase.

---

## 1. Workspace Overview & Tech Stack

- **Propósito del proyecto:**
  - Aplicación SPA estática en español (`lang="es"`) orientada a la productividad diaria en dos disciplinas (**Código** y **Dibujo**), compuesta por 5 módulos:
    - **Módulo A:** Temporizador Dual sin desfase de reloj (*Modo Código* y *Modo Dibujo*).
    - **Módulo B:** Hábitos Diarios programables por días específicos de la semana (`L`–`D`).
    - **Módulo C:** Biblioteca de Referencias con búsqueda y etiquetas pastel (`#code`, `#drawing`, `#ref`, `#tools`).
    - **Módulo D:** Registro en el Tiempo (KPIs, racha, gráfica SVG nativa de 14 días, detalle diario y bitácora).
    - **Módulo E:** Diario Personal nocturno (contexto automático del día, estado de ánimo, cuerpo libre, *Lo mejor de hoy*, *Prioridad para mañana* y buscador).
- **Stack real:**
  - **HTML5 semántico + CSS3 nativo + Vanilla JavaScript** sin bundler, transpilador ni frameworks de UI/animación (`Zero heavy dependencies`).
  - **Sin fuentes externas** (pila tipográfica nativa del sistema) y **sin librerías de gráficas o físicas**.
  - **SDK externo único cargado bajo demanda (lazy-load):** `@supabase/supabase-js@2.120.0` vía CDN jsDelivr.
  - **Persistencia offline-first:** `localStorage` + sincronización bidireccional con **Supabase** (`https://dnicnklfpvrqxbaaavno.supabase.co`).
  - **Hosting:** Despliegue estático en **Netlify** (`https://creative-dev-studio-wqeb.netlify.app`).

---

## 2. Directory Map

- `index.html` (667 líneas) — Shell semántico único, barra superior, panel colapsable de cuenta en la nube, pestañas móviles (`< 1024px`) y los 5 módulos (`A`–`E`).
- `styles.css` (2,011 líneas) — Tokens de `DESIGN.md`, jerarquía de superficies (`#010102` a `#1f2022`), bordes `1px` (`#23252a`), `contain: layout style`, objetivos táctiles `>= 44px` y reglas responsivas (`375px`, `768px`, `1024px`, `1200px`, `1280px` + `min-height: 760px`).
- `app.js` (2,625 líneas) — Controlador único encapsulado en una IIFE (`(() => { "use strict"; ... })()`): estado local, motor de temporizador por marca de tiempo, hábitos por día, biblioteca, gráfica SVG, diario nocturno y sincronización Supabase.
- `manifest.webmanifest` (10 líneas) — Manifiesto PWA (`display: standalone`, `theme_color: #010102`).
- `DESIGN.md` (209 líneas) — Especificación estricta de diseño, tokens de color, tipografía y guardrails.
- `netlify.toml` (2 líneas) — Configuración de publicación estática (`publish = "."`).
- `.mcp.json` — Configuración local del servidor MCP `chrome-devtools` (`npx.cmd -y chrome-devtools-mcp@latest --isolated`).
- `.gitignore` — Excluye `.netlify` y `.DS_Store`.

---

## 3. Script Loading, Global Scope & Performance Budget

- **Carga de scripts en `index.html`:**
  - Único script en el HTML: `<script src="./app.js" defer></script>`.
  - Todo el estado y funciones viven dentro de una **IIFE privada** en `app.js`; no se contamina `window` ni se usan módulos ES (`import`/`export`).
- **Carga diferida de Supabase (`ensureSupabaseClient()`):**
  - El UMD de `@supabase/supabase-js@2.120.0` **no** se descarga en el arranque inicial si el usuario está en modo local.
  - Solo se inyecta dinámicamente si existe `localStorage.getItem("sb-dnicnklfpvrqxbaaavno-auth-token")` o cuando el usuario abre/envía el panel `#cloud-panel`.
- **Guardrails de rendimiento (HP Mini 110 / 1 GB RAM):**
  - Temporizador con intervalo de `500ms` apoyado en `Date.now()` (`endTimestamp`) y evento `visibilitychange` para evitar desfases sin despertar la CPU en exceso.
  - *Debounce* de `140ms` (`debounce()`) en los buscadores `#search-input` y `#journal-search`.
  - `contain: layout style` en `.panel-card`, `.reference-card` y `.journal-entry-card`.
  - `position: sticky` en `.left-column` limitado a `@media (min-width: 1024px) and (min-height: 760px)` para evitar cortes en pantallas `1024x600`.
  - Transiciones CSS limitadas a `<= 150ms ease` y sin `box-shadow` difuminados ni `backdrop-filter`.

---

## 4. Data Architecture & Supabase

### Persistencia Local (`localStorage`)
- `cds_timer_v2` — Modo activo (`code`/`drawing`), duración seleccionada, `remainingMs`, `endTimestamp`, `running`, `completed`.
- `cds_habits_v2` — `{ date: "YYYY-MM-DD", items: [{ id, text, category, days, completed }] }`; al cambiar de día archiva el resumen previo en `cds_history_v1` y reinicia `completed`.
- `cds_bookmarks_v2` — Marcadores iniciales (`initialBookmarks`) + enlaces guardados por el usuario.
- `cds_library_filter_v2` — Etiqueta activa y texto de búsqueda en la biblioteca.
- `cds_history_v1` — `{ dailyLogs: { [YYYY-MM-DD]: ... }, sessions: [...] }`.
- `cds_journal_v1` — Lista de entradas del diario (`id`, `date`, `mood`, `title`, `content`, `highlight`, `tomorrowFocus`, `createdAt`, `updatedAt`).
- `cds_journal_draft_v1` — Borrador automático mientras se escribe sin haber guardado.

### Esquema en Supabase (`public`)
- `public.habits` — Hábitos por usuario (`client_id`, `text`, `category`, `days_of_week smallint[]`, `completed_date date`, `sort_order`). Restricción `unique (user_id, client_id)` y check `cardinality(days_of_week) >= 1`.
- `public.daily_logs` — Resumen agregado por fecha (`log_date`, `habits_completed`, `habits_total`, `completed_habit_titles jsonb`, `code_seconds`, `drawing_seconds`, `sessions_count`). Restricción `unique (user_id, log_date)`.
- `public.focus_sessions` — Bitácora individual de bloques completados (`client_id`, `session_date`, `ended_at`, `mode` `'code'|'drawing'`, `label`, `duration_seconds`). Índice en `(user_id, ended_at desc)` y `unique (user_id, client_id)`.
- `public.bookmarks` — Enlaces guardados (`client_id`, `title`, `url`, `tag`, `description`). Restricción `unique (user_id, client_id)`.
- `public.journal_entries` — Entradas del diario nocturno (`client_id`, `entry_date`, `mood`, `title`, `content`, `highlight`, `tomorrow_focus`, `created_at`, `updated_at`). Índice en `(user_id, created_at desc)` y `unique (user_id, client_id)`.

### Estrategia de Sincronización (`syncWithCloud()`)
- Si la nube del usuario autenticado está vacía en el primer inicio de sesión, `pushAllLocalToCloud()` sube el estado local completo.
- Si ya existen datos en la nube, descarga las 5 tablas en paralelo, fusiona por `client_id` las sesiones y entradas de diario locales no sincronizadas todavía, actualiza `localStorage` y re-renderiza la UI.
- Al volver a la pestaña (`visibilitychange` con sesión activa), vuelve a sincronizar en segundo plano.

---

## 5. Auth, RLS & Security Boundaries

- **Autenticación Supabase:** Correo + contraseña (`signInWithPassword`, `signUp`) y enlace mágico (`signInWithOtp`).
- **Clave cliente:** Usa únicamente `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`); nunca se incluye ni expone `service_role` o `sb_secret_...` en el frontend.
- **Row Level Security (RLS):**
  - Habilitado en las 5 tablas (`habits`, `daily_logs`, `focus_sessions`, `bookmarks`, `journal_entries`).
  - Permisos revocados para `anon` y otorgados únicamente a `authenticated`.
  - Políticas explícitas por operación (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) `TO authenticated` usando `(select auth.uid()) = user_id` (con `USING` y `WITH CHECK` en `UPDATE`).

---

## 6. Architectural Invariants (Do / Don't)

### DO
- **Respetar los tokens de `DESIGN.md`:** Lienzo `#010102`, superficies `#0f1011`–`#1f2022`, bordes `1px` `#23252a`, `tabular-nums` en contadores/temporizador y áreas táctiles `>= 44px`.
- **Construir DOM de forma segura:** Usar `document.createElement` / `textContent` (como en `renderHabits()`, `renderLibrary()`, `renderSessionLog()`, `renderJournal()`) sin interpolar HTML crudo de usuario en `innerHTML`.
- **Mantener la compatibilidad de hábitos por día:** Calcular progreso diario y `daily_logs` filtrando por `isHabitScheduledForDay(h, weekday)` y validar URLs con `sanitizeUrl()`.
- **Probar ambos viewports clave:** Móvil (`375x812`, 4 pestañas `.mobile-tabs` con `0` desbordamiento horizontal) y Netbook/PC (`1024x600` y `1200x900`).

### DON'T
- **NO agregar dependencias pesadas:** Prohibido introducir React/bundlers innecesarios, Three.js, GSAP, Framer Motion, Chart.js o fuentes externas que aumenten la RAM en equipos de 1 GB.
- **NO volver a cargar `@supabase/supabase-js` de forma ansiosa** en el `<head>` o antes de que exista sesión o intención de sincronizar.
- **NO duplicar listas redundantes** en el historial ni romper la regla de `min-width: 0` en hijos de CSS Grid/Flexbox (evita desbordamientos en `375px`).
- **NO usar `npx` directamente en PowerShell** al desplegar o ejecutar herramientas CLI en este entorno Windows (usar `npx.cmd` debido a la política de ejecución de `.ps1`).
