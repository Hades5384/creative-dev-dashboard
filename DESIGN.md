---
version: 1.0.0
name: "Creative Dev Studio"
website: "https://local.dev"
description: "A dark-canvas productivity interface for drawing and coding. Combines Linear's near-black surface hierarchy and hairline borders with Figma's pill button ergonomics, monospace timer typography, and muted pastel taxonomy."
highlights:
  - "Deep dark canvas (#010102) with 4-level surface ladder (#0f1011 to #18191a)"
  - "Dual-mode accent architecture: Linear lavender (#5e6ad2) for code, Figma lilac (#c5b0f4) for drawing"
  - "Figma-style pill buttons (rounded-full) for primary actions and mode toggles"
  - "Monospace tabular numerals for jitter-free timer rendering"
  - "Strict performance guardrails: zero heavy 3D/animation dependencies, mobile-first responsive layout"
tags:
  - "Productivity"
  - "Developer Tools"
  - "Design & Drawing"
lastUpdated: "2026-12-01"
author:
  name: "Walid"

colors:
  # Base Canvas & Surfaces (Linear lineage)
  canvas: "#010102"
  surface-1: "#0f1011"
  surface-2: "#141516"
  surface-3: "#18191a"
  surface-hover: "#1f2022"

  # 1px Hairline Borders
  hairline: "#23252a"
  hairline-strong: "#34343a"

  # Typography Ink Hierarchy
  ink: "#f7f8f8"
  ink-muted: "#d0d6e0"
  ink-subtle: "#8a8f98"
  ink-tertiary: "#62666d"

  # Primary Brand Accent / Code Mode (Linear Lavender-Blue)
  primary: "#5e6ad2"
  primary-hover: "#828fff"
  primary-focus: "#5e69d1"
  on-primary: "#ffffff"

  # Creative Accent / Drawing Mode (Figma Lilac)
  accent-creative: "#c5b0f4"
  accent-creative-hover: "#d8c7fa"
  accent-creative-muted: "rgba(197, 176, 244, 0.12)"

  # Pastel Taxonomy Tokens for Tags (Figma pastel DNA adapted to dark canvas)
  tag-code-bg: "rgba(94, 106, 210, 0.12)"
  tag-code-text: "#828fff"
  tag-draw-bg: "rgba(197, 176, 244, 0.12)"
  tag-draw-text: "#c5b0f4"
  tag-ref-bg: "rgba(220, 238, 177, 0.12)"
  tag-ref-text: "#dceeb1"
  tag-tool-bg: "rgba(243, 201, 182, 0.12)"
  tag-tool-text: "#f3c9b6"

  # Semantic States
  semantic-success: "#27a644"
  semantic-danger: "#e5484d"

typography:
  font-sans: "'Geist Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
  font-mono: "'Geist Mono', 'JetBrains Mono', 'SF Mono', monospace"

  timer-display:
    fontFamily: "{typography.font-mono}"
    fontSize: "clamp(48px, 8vw, 80px)"
    fontWeight: "600"
    lineHeight: "1.0"
    letterSpacing: "-1.5px"
    fontVariantNumeric: "tabular-nums"

  headline:
    fontFamily: "{typography.font-sans}"
    fontSize: "24px"
    fontWeight: "600"
    lineHeight: "1.2"
    letterSpacing: "-0.6px"

  section-title:
    fontFamily: "{typography.font-sans}"
    fontSize: "18px"
    fontWeight: "500"
    lineHeight: "1.3"
    letterSpacing: "-0.3px"

  body:
    fontFamily: "{typography.font-sans}"
    fontSize: "15px"
    fontWeight: "400"
    lineHeight: "1.5"
    letterSpacing: "-0.1px"

  body-sm:
    fontFamily: "{typography.font-sans}"
    fontSize: "13px"
    fontWeight: "400"
    lineHeight: "1.4"
    letterSpacing: "0px"

  eyebrow:
    fontFamily: "{typography.font-mono}"
    fontSize: "11px"
    fontWeight: "500"
    lineHeight: "1.2"
    letterSpacing: "0.5px"
    textTransform: "uppercase"

rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  pill: "9999px"
  full: "9999px"

spacing:
  xxs: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  touch-min: "44px"

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "10px 20px"
    minHeight: "{spacing.touch-min}"
    transition: "background-color 150ms ease"

  button-secondary:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
    border: "1px solid {colors.hairline}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
    minHeight: "{spacing.touch-min}"

  mode-toggle-bar:
    backgroundColor: "{colors.surface-1}"
    border: "1px solid {colors.hairline}"
    rounded: "{rounded.pill}"
    padding: "4px"

  panel-card:
    backgroundColor: "{colors.surface-1}"
    border: "1px solid {colors.hairline}"
    rounded: "{rounded.lg}"
    padding: "20px"

  habit-item:
    backgroundColor: "transparent"
    hoverBackgroundColor: "{colors.surface-2}"
    borderBottom: "1px solid {colors.hairline}"
    padding: "12px 8px"
    minHeight: "{spacing.touch-min}"

  taxonomy-badge:
    rounded: "{rounded.pill}"
    padding: "4px 10px"
    typography: "{typography.eyebrow}"

  search-input:
    backgroundColor: "{colors.surface-1}"
    border: "1px solid {colors.hairline}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
    minHeight: "{spacing.touch-min}"
---

# Creative Dev Studio Specification

## System Overview
Creative Dev Studio is a focused single-page productivity dashboard tailored for developers who practice drawing. It avoids marketing clutter, aggressive animations, and heavy asset overhead. The layout is optimized for long sessions on desktop monitors, graphic tablets, and mobile devices.

## Architecture & Layout Rules

### 1. Responsive Screen Rhythm
* **Mobile (< 768px)**: Single-column vertical stack. Touch targets must be at least `44px` in height. The timer appears at the top, followed by the habit checklist and search-filtered references.
* **Tablet / Desktop (≥ 1024px)**: Two-column grid. Left column holds the Dual-Mode Timer and Daily Habit Tracker (`width: ~380px`). Right column hosts the searchable Reference Library (`flex: 1`).

### 2. Numerical Stability
* All numeric timers and counters must strictly employ `tabular-nums` via `font-mono`. Digits must not cause horizontal shifting or layout jumps while running.

### 3. Local Persistence
* Active state, completed habits, custom tags, and saved bookmarks must synchronize with `localStorage` on mutation.

## Engineering Guardrails (Do's and Don'ts)

### ✅ DO
* Use semantic HTML5 elements (`<main>`, `<section>`, `<nav>`, `<button>`).
* Rely on native CSS Flexbox, Grid, and `clamp()` for fluid layout scaling.
* Limit CSS transitions strictly to color and background opacity (`≤ 150ms ease`).
* Maintain accessible text contrast against `#010102` using `{colors.ink}` and `{colors.ink-muted}`.

### ❌ DON'T
* **No external animation or physics libraries**: Strictly forbid Three.js, Matter.js, Framer Motion, GSAP, or canvas particle engines.
* **No scroll hijacking**: Scroll behavior must remain 100% native.
* **No blurred drop shadows**: Depth must be created exclusively through the surface ladder (`surface-1` through `surface-3`) and 1px `hairline` borders.
* **No pure blinding white (#ffffff)** for paragraph text or large background areas.
