# Terrassa F7 Pro — Sideline Tablet v2.2 (PWA)

Pizarra táctica y asistente de banquillo **100 % offline-first** para Fútbol 7 (F7), diseñada para tablet y móvil en **orientación vertical permanente** (`100dvh`, sin scroll) con **rails externos CSS Grid** que nunca tapan las líneas ni las fichas del campo.

- **Abrir en tablet / móvil (GitHub Pages)**: https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/
- **Documentación detallada y lista de verificación**: [`terrassa-f7-pro-v2/README.md`](./terrassa-f7-pro-v2/README.md)

## Evolución de versiones

### `v2.2` (actual)
- **Layout CSS Grid con rails externos**: barra superior + rail izquierdo + campo vertical (porterías arriba/abajo) + rail derecho + franja inferior `BANQUILLO`.
- **Barra superior de 3 bloques**: esquema propio + ojo (`teamVisible`) + badge `1 / 2 / 3 / 4 / P` | marcador `TERRASSA X-Y RIVAL` interactivo + Play/Pausa + cronómetro + reinicio | `RIVAL` + esquema rival + ojo (`rivalVisible`).
- **Rail izquierdo**: icono libreta (**notas giradas 180°** para lectura del entrenador desde arriba), herramientas (`Libre`, `Discont.`, `Curva`, `Flecha`, `Mover`), bloque de audio/bloqueo (`Mic` + guía `?`, audio `Off/Alertas/Todo`, candado rojo `screenLocked`) y fases verticales (`T-DF`, `DEF`, `T-OF`, `ATA`, `SAL`, `ABP`, `FASE`).
- **Rail derecho**: bloque vertical **`ASSISTANT`**, **`Jugadas`** (biblioteca conceptual) y **`Jugadores`** (estadísticas, partes jugadas, minutos estimados, goles y sanciones), pill `Deshacer / Rehacer / Intercambiar / Ajustes` y ayudas gráficas (`Nombres`, `Red`, `Presión`, `Carriles`).
- **Nuevos comandos de voz `es-ES`**: «oculta/muestra equipo», «añade [X] minutos», «corrige minuto [X]», «modo pizarra», «bloque alto/medio/bajo», «entra [X] por [Y]» y «portero [X]».

### `v2.1`
- Orientación vertical permanente, Modo Explicación con candado táctil, `score` y `clock` robustos basados en tiempo real (`Date.now() - lastTickAt`), y servicios offline `voiceCoach.js` + `voiceCommands.js` con guía interactiva.

### `v2.0`
- PWA Canvas-First de 6 pantallas (`P`, `PARTE 1–4`, `⚙`), trazos vectoriales editables por nodos, lectura táctica del rival con tags `Peligro`, normativa F7 parametrizable, motores `lineupEngine.js`, `strategyEngine.js` y `playbookEngine.js`, persistencia IndexedDB y exportación JSON/PNG.
