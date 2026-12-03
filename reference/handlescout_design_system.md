---
name: "HandleScout"
description: "Crisp cobalt-and-paper design system for HandleScout, a step-by-step creator channel naming, social handle availability, and domain finder app."
---

## Overview

HandleScout is a focused, airy creator utility designed for indie podcasters, streamers, and video creators launching or rebranding a channel. The interface pairs crisp cobalt blue primary actions and coral-rose accents against cool studio-paper surfaces, using tonal container layering and pill-forward geometry to make multi-step availability checking feel fast, calm, and decisive.

## Colors

The palette uses a high-contrast cobalt blue primary (`#0037B0` / `#1D4ED8`) for primary actions and active step indicators, paired with a coral rose secondary (`#BA0035`) for highlights and a cool studio-paper surface (`#F7F9FB`) with pure white (`#FFFFFF`) elevated cards. Semantic status tokens (`success`, `warning`, `error`) communicate handle and domain availability clearly alongside icons and labels.

```yaml
colors:
  primary: "#0037B0"
  on-primary: "#FFFFFF"
  primary-container: "#1D4ED8"
  on-primary-container: "#FFFFFF"
  primary-soft: "#EFF3FF"
  on-primary-soft: "#002682"
  secondary: "#BA0035"
  on-secondary: "#FFFFFF"
  secondary-container: "#FFDADA"
  on-secondary-container: "#68001A"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  surface: "#F7F9FB"
  on-surface: "#191C1E"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F2F4F6"
  surface-container: "#ECEEF0"
  surface-container-high: "#E6E8EA"
  on-surface-variant: "#434655"
  outline: "#747686"
  outline-variant: "#C4C5D7"
```

## Typography

**Space Grotesk** drives display and section headings with geometric confidence, **Geist** handles all UI copy and form labels for crisp legibility at any viewport, and **Geist Mono** renders social `@handles` and `.com` / `.tv` / `.io` domain strings with tabular clarity.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  title-md:
    fontFamily: "Space Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Geist"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
  body-md:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
  label-lg:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  label-sm:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "Geist Mono"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
  mono-md:
    fontFamily: "Geist Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  mono-sm:
    fontFamily: "Geist Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

A centered, single-column focused workspace (`max-w-3xl`, `768px`) with a 3-step stepper header at the top and generous breathing room on `surface` (`#F7F9FB`). Built on a strict 4px/8px spacing rhythm. On mobile viewports (`< 640px`), multi-column platform badge grids collapse cleanly from 4 columns to 2 columns and padding steps down from `24px` to `16px`.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
```

## Elevation & Depth

Zero-shadow tonal layering: primary content cards sit on `surface-container-lowest` (`#FFFFFF`) framed by crisp `1px` `outline-variant` (`#C4C5D7`) borders over `surface` (`#F7F9FB`). Nested rows and platform chips step onto `surface-container-low` (`#F2F4F6`) or semantic container fills without drop shadows.

## Shapes

Pill-forward studio geometry: primary cards use `16px` (`rounded-lg`) corners, nested option rows use `12px` (`rounded-md`) corners, and all primary/secondary buttons, status badges, and step indicators use `9999px` (`rounded-full`) pill radii.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and functional. Interactive state changes on buttons, handle rows, and platform pills transition color and border within `120ms`. Step transitions enter smoothly with `opacity` and `transform` over `200ms` without layout shifts.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Direct, encouraging, and practical—written for solo creators who want clear answers fast. Use sentence case for headings and labels, and verb-led button copy (`Generate Name Ideas`, `Check All 8 Socials`, `Find Available Domains`). Always pair availability colors with explicit text (`Available`, `Taken`, `5/8 Available`) and icons so status is never color-only.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
