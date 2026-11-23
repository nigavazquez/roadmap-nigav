# Origen de esta skill

Copia vendorizada de [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill).

- Versión: 2.13.0
- Commit: `bc826e2267a36d98a2dcf5231e16c30ff546770f` (2026-08-20)
- Excluido: `scripts/tests/` (296 KB, no hace falta en runtime)
- Del repo original traemos **solo** esta skill. Las otras seis (`design`,
  `design-system`, `ui-styling`, `banner-design`, `slides`, `brand`) quedan
  afuera: son de marketing/identidad, y `design` colisiona con la skill
  homónima de Claude Design.

## Cómo la usamos

Como **checklist de auditoría**, no como fuente de estilo. Nuestra identidad
visual ya está definida en `src/app/globals.css` y quedó validada contra las
192 paletas del catálogo (top 0.6% de cercanía perceptual al arquetipo
"CRM & Client Management"). No se rediseña con el catálogo; se audita con él.

Lo que sí aporta:
- `data/ux-guidelines.csv` — 119 reglas con severidad, incluidas las de WCAG 2.2
  (2.5.7 Dragging Movements, 2.4.11 Focus Not Obscured, 2.5.8 Target Size)
- `data/ui-reasoning.csv` — constraints verificables por arquetipo de producto
- `data/charts.csv` — 25 tipos de gráfico, para capacity/KPIs

## Cuidado

**Ignorar sus guías por stack** (`data/stacks/`, `--stack nextjs`). Están
congeladas en versiones anteriores de Next y contradicen la regla de AGENTS.md:
la fuente de verdad para este Next 16 es `node_modules/next/dist/docs/`.

Para gráficos preferimos la skill `dataviz`, que está mejor calibrada para
light/dark y contraste accesible que las 25 filas de `charts.csv`.

## Actualizar

    git clone --depth 1 https://github.com/nextlevelbuilder/ui-ux-pro-max-skill /tmp/uipro
    rsync -a --delete --exclude 'tests/' /tmp/uipro/.claude/skills/ui-ux-pro-max .claude/skills/
    # y volver a escribir este archivo con el commit nuevo
