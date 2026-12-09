# AGENTS.md — Creative Dev Studio

Este archivo define las reglas operativas obligatorias para cualquier agente de IA que trabaje en este repositorio (`creative dev dashboard`). El objetivo es **maximizar la precisión con el mínimo consumo de tokens**, manteniendo la estética de `DESIGN.md` y el rendimiento para equipos de **1 GB de RAM** (como HP Mini 110 / `1024x600`) y móviles (`375x812`).

---

## 1. Mapa del Proyecto (Contexto Base)

- `ARCHITECTURE.md`: **Fuente de verdad estructural.** Léelo primero para entender los 5 módulos (`A`–`E`), claves de `localStorage`, esquema en Supabase (`habits`, `daily_logs`, `focus_sessions`, `bookmarks`, `journal_entries`) e invariantes.
- `DESIGN.md` (209 líneas): **Fuente de verdad visual.** Tokens de color, tipografía (`tabular-nums`), radios, espaciados (`touch-min: 44px`) y guardrails de diseño.
- `app.js` (~92 KB, 2,625 líneas): **Archivo más pesado.** Controlador único en IIFE (`Temporizador`, `Hábitos`, `Referencias`, `Historial/Gráfica`, `Diario`, `Supabase Sync`). **PROHIBIDO leerlo completo.**
- `styles.css` (~40 KB, 2,011 líneas): Hoja de estilos única con tokens y breakpoints (`375px`, `768px`, `1024px`, `1200px`, `1280px` + `min-height: 760px`). **PROHIBIDO leerlo completo.**
- `index.html` (~26 KB, 667 líneas): Shell semántico único en español (`lang="es"`).
- `manifest.webmanifest`, `netlify.toml`, `.mcp.json`, `.gitignore`: Configuración PWA, Netlify (`publish = "."`) y MCP `chrome-devtools` (`--isolated`).
- `.netlify/`: Carpeta de estado local de Netlify. **PROHIBIDO modificarla o incluirla en despliegues/commits.**

---

## 2. Reglas Críticas de Optimización de Tokens

1. **Cero lecturas completas de archivos grandes (`app.js`, `styles.css`, `index.html`):**
   - Nunca cargues estos archivos completos en contexto.
   - Usa búsqueda dirigida (`Select-String` en PowerShell) para localizar el ID, clase, módulo o función exacta.
   - Lee únicamente un rango acotado alrededor de la coincidencia (máximo ±50 líneas).
2. **Validación rápida de integridad tras editar:**
   - Si modificas IDs en `index.html` o `app.js`, ejecuta el chequeo rápido de sintaxis (`node --check app.js`) y de paridad de `getElementById(...)` antes de desplegar.
3. **Ediciones quirúrgicas:**
   - Aplica siempre reemplazos parciales/diffs exactos (`edit_file`).
   - Nunca reescribas `app.js` ni `styles.css` completos por un ajuste puntual.

---

## 3. Protocolo por Tipo de Modelo y Nivel de Razonamiento

### A. Modelos Rápidos / Razonamiento Bajo (Flash, Mini, Haiku)
- **Uso ideal:** Ajustes de textos en español, colores/tokens CSS, breakpoints responsivos, placeholders o cambios puntuales en un módulo.
- **Directiva:** Ir directo al grano. Localizar con `Select-String`, aplicar el diff mínimo y reportar el cambio en 1–3 líneas.

### B. Modelos Estándar / Razonamiento Medio (Pro, Sonnet)
- **Uso ideal:** Nuevas interacciones en Módulos `A`–`E` (`app.js`), ajustes de gráfica SVG, filtros de hábitos por día o cambios de layout entre móvil (`.mobile-tabs`) y escritorio (`>= 1024px` / `>= 1200px`).
- **Directiva:** Consultar primero `ARCHITECTURE.md` y `DESIGN.md`. Presentar un plan breve (máx. 4 viñetas) solo si el cambio toca DB + HTML + CSS + JS; de lo contrario, ejecutar directamente.

### C. Modelos de Alto Razonamiento (Thinking / Opus / o-series)
- **Uso ideal:** Bugs de sincronización bidireccional con Supabase, migraciones SQL + políticas RLS, desfase de reloj del temporizador o auditorías de memoria/CPU para 1 GB RAM.
- **Directiva:** Diagnosticar la causa raíz antes de editar. Mantener la respuesta final concisa: causa en 2–3 líneas + cambio quirúrgico + verificación real.

---

## 4. Reglas de Producto, Rendimiento (1 GB RAM) y Seguridad

- **Fidelidad a `DESIGN.md`:** Mantén el lienzo `#010102`, jerarquía `#0f1011`–`#1f2022`, bordes `1px` `#23252a`, transiciones `<= 150ms ease`, `tabular-nums` en contadores/temporizador, cero `box-shadow` difuminados y objetivos táctiles `>= 44px`.
- **Presupuesto estricto de memoria y CPU:**
  - **Prohibido** agregar frameworks pesados, librerías de animación/gráficas o fuentes externas (Google Fonts).
  - Mantén `@supabase/supabase-js@2.120.0` con carga diferida (`ensureSupabaseClient()`), intervalo de reloj `>= 500ms`, *debounce* en buscadores y `contain: layout style` en tarjetas.
  - Respeta `@media (min-width: 1024px) and (min-height: 760px)` para `.left-column` (`position: sticky`) para no romper pantallas `1024x600`.
- **Seguridad y Supabase:**
  - Usa únicamente `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`); nunca expongas `service_role` ni claves secretas en frontend.
  - Toda tabla nueva en `public` debe tener RLS habilitado, permisos revocados a `anon` y políticas `TO authenticated` con `(select auth.uid()) = user_id`.
  - Construye nodos dinámicos con `document.createElement` y `textContent` (nunca `innerHTML` con datos de usuario).
- **Entorno Windows y despliegue:**
  - La UI y las respuestas deben estar siempre en **español**.
  - Usa `npx.cmd` (no `npx`) en PowerShell por la política de ejecución `.ps1`.

---

## 5. Formato de Respuesta Obligatorio

- Responde siempre en **español**, de forma directa y técnica.
- No repitas código que no haya cambiado.
- Al finalizar una tarea, resume en máximo 3 líneas:
  1. Qué se modificó (archivo y módulo/líneas).
  2. Cómo se verificó (`node --check`, Chrome en `1200x900` / `1024x600` / `375x812` o HTTP `200` en Netlify).
  3. Migraciones SQL o redespliegue en Netlify realizados/pendientes (solo si aplica).
