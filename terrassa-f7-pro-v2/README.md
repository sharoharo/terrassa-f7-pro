# Terrassa F7 Pro — Sideline Tablet v2.8 (PWA)

Pizarra táctica avanzada y asistente de banquillo para Fútbol 7 (F7), 100 % offline-first (`IndexedDB` + `sw.js`), orientación **vertical permanente**, **rails externos CSS Grid**, **botones profesionales con iconografía SVG optimizada**, **vídeo de inicio de partido 9:16**, **Limpiar pizarra (1 toque)**, **voz natural configurable**, **avisos por voz cada ¼ de parte**, **ventana de cambios en Parte 4**, **análisis reactivo del rival**, **bloqueo manual de roles (`🔒 Rol`)**, **voz `«¿qué hago?»`** y **12 jugadas multi-paso editables**.

- **Manual de análisis y algoritmos**: [`algoritmos.html`](./algoritmos.html) *(imprimible/PDF y cacheado offline)* · [`ALGORITMOS.md`](./ALGORITMOS.md)
- **Manual completo y checklist interactivo**: [`manual.html`](./manual.html) *(con casillas guardadas y botón Imprimir/PDF)* · [`MANUAL.md`](./MANUAL.md)

## Novedades de `v2.8` (Botones Profesionales e Iconografía SVG)
- **Botones táctiles profesionales**: superficies de cristal oscuro en capas, borde especular sutil, feedback de pulsación (`scale(0.95)`), foco accesible y contraste mejorado en todos los controles.
- **23 iconos SVG nuevos (`src/hud/icons.js`)**: `eraser` (propio de `Limpiar pizarra`), `film`, `edit`, `copy`, `refresh`, `check`, `minus`, `stop`, `star`/`starFill`, `share`, `upload`, `save`, `shield`, `swap`, `cpu`, `target`, `bookmark`, `info`, `dashLine` y `exit`.
- **Optimización de espacio**: `playEditorBar` compacto, popovers de flecha/rival más estrechos con iconos, tira de acciones compacta en tarjetas de `Jugadas` (`Favorita`, `Editar`, `Clonar`, `Eliminar`), `Jugadores`, `Ajustes` y modal de **`Vídeo P1`**.

## Novedades de `v2.7`
- **Limpiar pizarra (1 toque + `Deshacer`)**: elimina flechas, zonas, conos, fases, capas, jugada activa y oculta al rival dejando solo los 7 jugadores locales.
- **Campo base limpio**: quitadas las líneas verticales discontinuas (*tramlines*) para no confundir con la capa **`Carriles`**.
- **Voz más natural (offline)**: priorización automática de voces `Natural`/`Neural`/`Enhanced`/`Google`, soporte `voiceschanged`, selector de voz del dispositivo, velocidad (`Lenta / Natural / Ágil`) y botón `Probar voz` en Ajustes.
- **Avisos cada ¼ de parte por voz**: configurable en Ajustes (`25% / 50% / 75% / final`), p. ej. 20 min → `Parte 1: 5 min`, `10 min`, `15 min`, `final`.
- **Ventana de cambios en vivo en Parte 4**: configurable (`33% / 50% / 65%` o desactivada) con sugerencias para equilibrar minutos respetando al portero natural y aplicando en 1 toque (`Deshacer` disponible).
- **Vídeo Inicio de Partido 9:16 («llumetes»)**: genera y exporta en offline la presentación de la alineación de Parte 1 con focos de estadio y audio opcional.

## Novedades de `v2.6` (Análisis Reactivo del Rival, 🔒 Rol y «¿Qué hago?»)
- **Jugadas etiquetadas contra el rival (`rankPlaysForRival`)**: filtro **`Vs <esquema>`** en `Jugadas` y sección **`JUGADAS RECOMENDADAS VS RIVAL`** en `ASSISTANT`.
- **Análisis automático en cada cambio del rival**: cambiar esquema, bloque, salida, orientación, peligros, tags o importar JSON rival crea al instante una propuesta `rival_change` en `ASSISTANT` con botones **`Aplicar`** y **`Cargar jugada`**.
- **Consulta de voz `«¿qué hago?»`** (y `«analiza el rival»`, `«consejo»`): lee la propuesta activa o ajuste táctico y responde literalmente **`«Nada.»`** si no hay propuesta pendiente.
- **Bloqueo manual de roles (`🔒 Rol`)**: fija jugadores concretos a roles de una jugada con 1 toque en el chip o mediante el desplegable `🔒 Fijar roles`; `resolvePlayToLineup()` respeta primero los bloqueos y emite aviso si el jugador está en el banquillo o sancionado.
- **Manual de algoritmos**: [`ALGORITMOS.md`](./ALGORITMOS.md) y [`algoritmos.html`](./algoritmos.html), enlazados desde `ASSISTANT` y `Ajustes`.

## Novedades de `v2.5` (Pizarra Técnica Avanzada)
- **Biblioteca ampliada (12 ejemplos multi-paso editables)**:
  - `ABP`: Córner corto 2×1, Córner largo con bloqueo al 2.º palo, Falta frontal con dejada lateral.
  - `SAL`: Tercer hombre vs presión alta, Salida abierta 3-3 con extremos altos.
  - `ATA`: Superioridad 2×1 en banda + pase atrás, Cambio de orientación a 1×1 aislado.
  - `T-OF`: Contraataque rápido 3×2, Robo interior + diagonal a la espalda.
  - `DEF`: Trampa de presión 2×1 en banda, Bloque medio compacto 3-2-1.
  - `T-DF`: Reacción tras pérdida + repliegue.
  - Incluye **filtros por fase**, **Clonar**, edición inline de código/título/fase/notas y **Restaurar 12 ejemplos** (conservando siempre tus jugadas propias).
- **Adaptación inteligente a los 7 en el campo**: `resolvePlayToLineup()` asigna cada rol según las habilidades reales (`1–5`), posición principal/secundaria y matriz, manteniendo al portero en `POR` (`CIERRE`). Muestra el motivo (`ABP:5 · PAS:4`, `RIT:5 · 1v1:5`) en las tarjetas de `Jugadas`, chips de rol sobre las fichas (`Roles`) y barra flotante con **`↻ Adaptar 7`**.
- **Editor visual multi-paso (`✎ Editar`)**: mueve fichas, dibuja flechas y zonas sobre el campo y usa la barra superior (`◀/▶`, `Guardar paso`, `+ Paso`, `−`, `▶`, `Listo`) para editar cualquier jugada existente o crear las tuyas.
- **Zonas tácticas sombreadas (`Zona`)**: arrastra sobre el campo para añadir rectángulos u óvalos (`2×1`, `Espacio`, `Presión`, `ABP`, `Remate`) con soporte en `Deshacer/Rehacer` y guardados en cada paso.
- **Zoom de medio campo (`½`)**: alterna `Completo` / **`½ AT`** / **`½ DF`** sin mutar las coordenadas normalizadas (`0..1`).

## Verificación automática (sintaxis y tests)
```bash
node --test terrassa-f7-pro-v2/tests/*.test.mjs
```
Suite actual: **29 tests** (cronómetro/pre-aviso, voz/alias/métricas, regresiones QA D1–D18, pizarra v2.5 y análisis rival / 🔒 rol / «¿qué hago?» v2.6).

## Despliegue local (HTTP / PWA)
```bash
python3 -m http.server 4177
```
