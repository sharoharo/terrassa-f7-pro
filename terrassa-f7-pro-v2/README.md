# Terrassa F7 Pro — Sideline Tablet v2.3 (PWA)

Pizarra táctica y asistente de banquillo para Fútbol 7 (F7), 100 % offline-first (`IndexedDB` + `sw.js`), orientación **vertical permanente**, **rails externos CSS Grid**, notas giradas 180°, plantilla persistente con habilidades 1–5, telemetría táctica, modo test **4 × 90 s** y voz *tap-to-talk* `es-ES`.

## Novedades de `v2.3`
- **Plantilla persistente (`IndexedDB → players`)**: `id`, `name`, `dorsal`, `available`, `primaryPos`, `secondaryPos[]`, `skills` (`ritmo`, `gol`, `defensa`, `pase`, `unoVsUno`, `balonParado` 1–5). **No se borra** al resetear partidos.
- **Edición y JSON en `Jugadores`**: editor inline + **Exportar / Copiar / Importar JSON** para mover la plantilla entre móvil y tablet.
- **Prioridad estricta en `lineupEngine.js` y relevos**: 1) mínimo 2 partes, 2) `primaryPos`, 3) `secondaryPos`, 4) habilidad clave de la posición.
- **Arranque limpio sin ruido histórico**: `0-0`, `00:00`, cero flechas/goles/amenazas/telemetría demo al iniciar.
- **Rival flexible (`Ajustes → Rival y JSON`)**: nombre, esquema (`2-2-2`, `3-3`, `2-3-1`, `3-2-1`, `1-2-3`, `Libre`), `rivalVisible`, tags (`Velocidad`, `Gol`, `1v1`, `ABP`, `Peligro`) e **Importar / Exportar / Copiar JSON ligero**.
- **Reset limpio y Test 4 × 90 s (`Ajustes → Partido / Test 90s`)**:
  - **Nuevo Partido (Reset limpio)**: limpia marcador, cronómetro, eventos, tarjetas, lesiones, flechas y `matchTelemetry` (con opción de mantener o limpiar rival), conservando `players` y audio.
  - **Cargar Simulación (Test 4 × 90 s)**: activa `testMode = true`, `periodDurationSec = 90` y un rival de prueba con 2 focos `Peligro`.
- **Automatizaciones (`matchAutomations.js`) y Telemetría (`tacticalMetrics.js` → `matchTelemetry`)**: racha en contra, últimos 90–120 s (25 s en test 90 s), tarjeta azul/lesión, 2+ peligros y aviso único de fin de parte (`!periodEndAnnounced`). Calcula `TRR`, `TAR`, `TTD`, `NCR`, `VSR` e `IIT` (0–100); si `>= 60 %` de alertas suaves se descartan en la parte, sube **+50 %** su *cooldown*.
- **Voz offline *tap-to-talk*** (`voiceNormalizer.js`, `speechTemplates.js`, `voiceCoach.js`, `voiceCommands.js`): botón `Mic` en la barra inferior (1 toque abre, otro cierra, *auto-stop* ~1,3 s, *swipe* cancela, corta `speechSynthesis` y vibra 20 ms, chip `Deshacer` 4 s con registro `undone_4s`, margen anti-eco de +300 ms).

## Checklist corto de prueba (simulación 4 × 90 s)
1. Abre **Ajustes (`⚙`) → Partido / Test 90s** y pulsa **Cargar Simulación (Test 4 × 90 s)**. Comprueba badge `1`, etiqueta `TEST 90s` abajo a la izquierda y 2 rivales con `Peligro`.
2. Abre **ASSISTANT** en el rail derecho: verifica la sugerencia activa (`2 focos de Peligro rival activos`) con **Activar T-DF + Red** / **Descartar** y la cuadrícula `IIT / TRR / TAR / TTD / NCR / VSR`.
3. Pulsa **Play** en el cronómetro (o *tap-to-talk* `Mic` → «inicio primera parte»). Registra 2 goles en contra («gol rival» × 2) para confirmar la alerta de **racha en contra (`3-2-1 DEF`)**.
4. Prueba **«tarjeta azul dorsal tres»** (o desde el popover de un titular): debe sugerir el relevo priorizando 1) mín. 2 partes, 2) `primaryPos`, 3) `secondaryPos`, 4) habilidad clave.
5. En los últimos **25 s** de P1–P3 debe aparecer la sugerencia de cierre de parte; al llegar a **`01:30`** (`90 s`) debe disparar el aviso de fin de parte **una sola vez** (`periodEndAnnounced = true`).
6. Descarta 2 alertas suaves en una parte y confirma en **ASSISTANT** el indicador **`COOLDOWN +50%`**.
7. Edita un jugador en **Jugadores**, pulsa **Ajustes → Nuevo Partido (Reset limpio)** y confirma que marcador/cronómetro/telemetría vuelven a `0`, mientras la plantilla y el modo de audio **se conservan intactos**.

## Despliegue local (HTTP / PWA)
```bash
python3 -m http.server 4174
```
Para tablet/móvil en la misma Wi-Fi:
```bash
python3 -m http.server 4174 --bind 0.0.0.0
```
