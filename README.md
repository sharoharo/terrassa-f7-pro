# Terrassa F7 Pro — Sideline Tablet v2.5 (PWA)

Pizarra táctica avanzada y asistente de banquillo **100 % offline-first** para Fútbol 7 (F7), diseñada para tablet y móvil en **orientación vertical permanente** (`100dvh`, sin scroll) con **rails externos CSS Grid** que nunca tapan las líneas ni las fichas del campo.

- **Abrir en tablet / móvil (GitHub Pages)**: https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/
- **Manual completo y checklist de pruebas**: [`manual.html` (web interactiva + PDF)](https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/manual.html) · [`MANUAL.md`](./terrassa-f7-pro-v2/MANUAL.md)
- **Documentación detallada y tests**: [`terrassa-f7-pro-v2/README.md`](./terrassa-f7-pro-v2/README.md)

## Evolución de versiones

### `v2.5` (actual — Pizarra Técnica Avanzada)
- **12 jugadas F7 prehechas multi-paso y 100 % editables** cubriendo las 6 fases (`ABP`, `SAL`, `ATA`, `T-OF`, `DEF`, `T-DF`), con filtros por fase, clonado, edición de título/fase/notas y restauración segura de ejemplos sin borrar las propias.
- **Adaptación inteligente a los 7 titulares en el campo**: `resolvePlayToLineup()` usa habilidades reales (`1–5`), posición principal/secundaria y matriz para asignar cada rol táctico (`ABP`, `1P`, `2P`, `RUP`, `COB`, `BLQ`, `APO`, `SAL`, `REC`, `POR`) mostrando el **porqué** (`ABP:5 · PAS:4`, etc.), vista previa en `Jugadas`, chips de rol sobre el campo (`Roles`) y barra rápida **`↻ Adaptar 7`**.
- **Editor visual multi-paso en pizarra (`✎ Editar`)**: barra flotante para navegar fotogramas, **`Guardar paso`**, **`+ Paso`**, **`−`** (eliminar), **`▶`** (probar animación) y **`Listo`**, guardando todo en `IndexedDB`.
- **Herramienta `Zona` sombreada (`Rect.` / `Óvalo`)**: dibuja zonas tácticas (`2×1`, `Espacio`, `Presión`, `ABP`, `Remate`) integradas en `Deshacer/Rehacer` y guardadas dentro de cada paso de la jugada.
- **Zoom de medio campo (`½`)**: alterna entre campo completo, **`½ AT`** (ataque ampliado para córners/faltas) y **`½ DF`** (defensa/salida) sin mutar las coordenadas `0..1`.

### `v2.4`
- Wake Lock automático, banner de actualización PWA (`SKIP_WAITING`), cronómetro configurable (`autoPauseOnPeriodEnd` + `preEndWarningSec`), Matriz interactiva P1–P4, animación `▶ Reproducir`, alias de voz `aliases[]`, transcripción parcial STT, slices puros, histórico `OFICIAL`/`TEST`, Supabase REST opcional, CI y correcciones QA **D1–D18**.

### `v2.3`
- Plantilla persistente (`IndexedDB → players`), prioridad estricta en `lineupEngine.js`, arranque limpio sin ruido histórico, rival JSON, Reset limpio, Test 4 × 90 s, automatizaciones, telemetría (`TRR/TAR/TTD/NCR/VSR/IIT`) y voz *tap-to-talk*.

### `v2.2` – `v2.0`
- Rails externos CSS Grid, notas `180°`, Modo Explicación, voz offline `es-ES` y arquitectura PWA Canvas-First.
