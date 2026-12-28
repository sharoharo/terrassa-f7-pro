# Terrassa F7 Pro — Sideline Tablet v2.4 (PWA)

Pizarra táctica y asistente de banquillo **100 % offline-first** para Fútbol 7 (F7), diseñada para tablet y móvil en **orientación vertical permanente** (`100dvh`, sin scroll) con **rails externos CSS Grid** que nunca tapan las líneas ni las fichas del campo.

- **Abrir en tablet / móvil (GitHub Pages)**: https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/
- **Manual completo y checklist de pruebas**: [`manual.html` (web interactiva + PDF)](https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/manual.html) · [`MANUAL.md`](./terrassa-f7-pro-v2/MANUAL.md)
- **Documentación detallada y tests**: [`terrassa-f7-pro-v2/README.md`](./terrassa-f7-pro-v2/README.md)

## Evolución de versiones

### `v2.4` (actual)
- **Alto impacto en banquillo**: Wake Lock automático (`wakeLock.js`) mientras corre el cronómetro, banner de actualización PWA (`SKIP_WAITING` → *«Nueva versión lista · Actualizar»*), `autoPauseOnPeriodEnd` configurable, pre-aviso único `preEndWarningSec` (15 s por defecto) y **Matriz interactiva P1–P4** dentro del cajón `Partes 1–4`.
- **Pulido táctico y visual**: anti-colisión automática de etiquetas frente al balón (`.is-label-above`, sin mutar coordenadas), animación suave **`▶ Reproducir`** en jugadas multipaso, botón directo **`Explicar`** en la barra inferior y lista táctil de los 7 rivales con `Peligro`/tags dentro de `Estilo rival`.
- **Voz offline más fiable**: campo **`aliases[]`** por jugador (persistido en `IndexedDB → players` + JSON), píldora de transcripción parcial en vivo (`#voice-interim-pill`) y normalización de dorsales naturales (*«entra el diez por el cuatro»* → `entra 10 por 4`).
- **Arquitectura Fase 2**: `store.js` dividido en slices puros (`src/state/slices/`), archivo histórico de actas (`OFICIAL` vs `TEST`), adaptador opcional **Supabase REST** (`src/services/supabaseAdapter.js` + `docs/supabase-schema.sql`, dormido por defecto), CI en GitHub Actions y suite `node --test`.

### `v2.3`
- Plantilla persistente (`IndexedDB → players`, DB v2), prioridad estricta en `lineupEngine.js`, arranque limpio sin ruido histórico, rival flexible JSON, Reset limpio, simulación Test 4 × 90 s, automatizaciones, telemetría (`TRR/TAR/TTD/NCR/VSR/IIT` + cooldown `+50 %`) y voz *tap-to-talk*.

### `v2.2`
- Layout CSS Grid con rails externos, notas giradas 180°, barra superior de 3 bloques, `ASSISTANT` / `Jugadas` / `Jugadores`, ojos de visibilidad independientes, candado rojo de pantalla y `BANQUILLO` compacto.

### `v2.1`
- Orientación vertical permanente, Modo Explicación con candado táctil, `score` y `clock` en tiempo real y voz offline `es-ES` con guía interactiva `?`.

### `v2.0`
- PWA Canvas-First de 6 pantallas, trazos vectoriales editables por nodos, lectura rival, normativa F7, motores puros e IndexedDB + JSON/PNG.
