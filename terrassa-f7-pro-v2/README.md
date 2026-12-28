# Terrassa F7 Pro — Sideline Tablet v2.4 (PWA)

Pizarra táctica y asistente de banquillo para Fútbol 7 (F7), 100 % offline-first (`IndexedDB` + `sw.js`), orientación **vertical permanente**, **rails externos CSS Grid**, notas giradas 180°, Wake Lock, matriz interactiva P1–P4, animación de jugadas, alias de voz, histórico de actas y sync opcional con Supabase.

- **Manual completo y checklist interactivo**: [`manual.html`](./manual.html) *(con casillas guardadas y botón Imprimir/PDF)* · [`MANUAL.md`](./MANUAL.md)

## Novedades de `v2.4`
- **Wake Lock automático (`src/services/wakeLock.js`)**: mantiene la pantalla encendida mientras el cronómetro corre y se reactiva al volver de segundo plano (`visibilitychange`).
- **Actualización PWA visible**: cuando hay un nuevo Service Worker en espera, muestra un banner superior (*«Nueva versión lista · Actualizar»*) conectado a `SKIP_WAITING`.
- **Cronómetro configurable**: toggle `autoPauseOnPeriodEnd` (si se desactiva, muestra aviso con botón rápido `Fin parte`) y pre-aviso único `preEndWarningSec` (por defecto `15 s`, omitido en partes `< 45 s`).
- **Matriz interactiva P1–P4**: en `Partes 1–4`, tabla jugadores × 4 partes para asignar/quitar titulares en 1 toque y vigilar el mínimo de 2 partes.
- **Pulido táctico y visual**: anti-colisión de etiquetas contra el balón (`.is-label-above`, sin mutar coordenadas), botón **`▶ Reproducir`** en jugadas multipaso, botón directo **`Explicar`** en la barra inferior y lista táctil de los 7 rivales con toggle `Peligro` y tags en `Estilo rival`.
- **Voz offline más fiable**: campo **`aliases[]`** en cada jugador (editor en `Jugadores` + JSON), píldora en vivo `#voice-interim-pill` con transcripción parcial STT y frases naturales en `voiceNormalizer.js` (*«entra el diez por el cuatro»*, *«portero el uno»*).
- **Slices puros + Histórico + Supabase opcional + CI**:
  - `src/state/slices/`: `clockSlice.js`, `playersSlice.js`, `telemetrySlice.js`, `matchHistorySlice.js`.
  - **Histórico (`Ajustes → Histórico`)**: botón **Archivar acta** separando `OFICIAL` vs `TEST` sin ensuciar el arranque limpio `0-0`.
  - **Sync Nube opcional (`Ajustes → Sync Nube`)**: `src/services/supabaseAdapter.js` + `docs/supabase-schema.sql`. Permanece 100 % desactivado/offline salvo que introduzcas tu URL, `anonKey` y `teamId` (nunca guardes claves en el repositorio).
  - **CI**: `.github/workflows/ci.yml` valida sintaxis ES6 y ejecuta `node --test`.

## Verificación automática (sintaxis y tests)
```bash
node --test terrassa-f7-pro-v2/tests/*.test.mjs
```

## Despliegue local (HTTP / PWA)
```bash
python3 -m http.server 4175
```
Para tablet/móvil en la misma Wi-Fi:
```bash
python3 -m http.server 4175 --bind 0.0.0.0
```
