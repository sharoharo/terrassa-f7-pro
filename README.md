# Terrassa F7 Pro — Sideline Tablet v2.3 (PWA)

Pizarra táctica y asistente de banquillo **100 % offline-first** para Fútbol 7 (F7), diseñada para tablet y móvil en **orientación vertical permanente** (`100dvh`, sin scroll) con **rails externos CSS Grid** que nunca tapan las líneas ni las fichas del campo.

- **Abrir en tablet / móvil (GitHub Pages)**: https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/
- **Documentación detallada y checklist Test 4×90 s**: [`terrassa-f7-pro-v2/README.md`](./terrassa-f7-pro-v2/README.md)

## Evolución de versiones

### `v2.3` (actual)
- **Plantilla persistente (`IndexedDB → players`, DB v2)**: `id`, `name`, `dorsal`, `available`, `primaryPos`, `secondaryPos[]`, `skills` (`ritmo`, `gol`, `defensa`, `pase`, `unoVsUno`, `balonParado` 1–5). No se borra al resetear partidos. Incluye editor inline y **Exportar / Copiar / Importar JSON** en **Jugadores**.
- **Prioridad estricta en `lineupEngine.js` y relevos**: 1) mínimo 2 partes, 2) `primaryPos`, 3) `secondaryPos`, 4) habilidad clave de la posición.
- **Arranque limpio sin ruido histórico**: `0-0`, `00:00`, cero flechas/goles/amenazas/telemetría demo al iniciar.
- **Rival flexible (`Ajustes → Rival y JSON`)**: nombre, esquema, `rivalVisible`, tags (`Velocidad`, `Gol`, `1v1`, `ABP`, `Peligro`) e **Importar / Exportar / Copiar JSON ligero**.
- **Reset limpio y Simulación Test 4 × 90 s**: botón **Nuevo Partido (Reset limpio)** preservando `players` y audio, y botón **Cargar Simulación (Test 4 × 90 s)** (`testMode = true`, `periodDurationSec = 90`, aviso único `!periodEndAnnounced`).
- **Automatizaciones (`matchAutomations.js`) y Telemetría (`tacticalMetrics.js` → `matchTelemetry`)**: `TRR`, `TAR`, `TTD`, `NCR`, `VSR`, `IIT` (0–100) y cooldown adaptativo **+50 %** en alertas suaves si `>= 60 %` son descartadas en la parte.
- **Voz offline *tap-to-talk*** (`voiceNormalizer.js`, `speechTemplates.js`, `voiceCoach.js`, `voiceCommands.js`): botón `Mic` en barra inferior (1 toque abre, otro cierra, *auto-stop* ~1,3 s, *swipe* cancela, `vibrate(20)`, margen anti-eco +300 ms, chip `Deshacer` 4 s con registro `undone_4s` y comandos `aplica sugerencia`, `descarta`, `calla`, `modo prueba 90 segundos`).

### `v2.2`
- **Layout CSS Grid con rails externos**, notas giradas 180°, barra superior de 3 bloques, `ASSISTANT` / `Jugadas` / `Jugadores`, ojos de visibilidad independientes, candado rojo de pantalla y `BANQUILLO` compacto.

### `v2.1`
- Orientación vertical permanente, Modo Explicación con candado táctil, `score` y `clock` en tiempo real y voz offline `es-ES` con guía interactiva `?`.

### `v2.0`
- PWA Canvas-First de 6 pantallas, trazos vectoriales editables por nodos, lectura rival, normativa F7, motores puros e IndexedDB + JSON/PNG.
