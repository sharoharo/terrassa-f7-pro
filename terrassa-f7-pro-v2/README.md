# Terrassa F7 Pro — Sideline Tablet v2.13 (PWA)

Pizarra táctica avanzada y asistente de banquillo para Fútbol 7 (F7), 100 % offline-first (`IndexedDB` + `sw.js`), orientación **vertical permanente**, **campo al 100 % del ancho**, **mini-guía visual de gestos**, **etiquetas opcionales en paneles**, **Deshacer a 1 toque**, **banquillo inteligente** y **asistente guiado «Preparar Partido» en 3 pasos**.

- **Manual de análisis y algoritmos**: [`algoritmos.html`](./algoritmos.html) *(imprimible/PDF y cacheado offline)* · [`ALGORITMOS.md`](./ALGORITMOS.md)
- **Manual completo y checklist interactivo**: [`manual.html`](./manual.html) *(con casillas guardadas y botón Imprimir/PDF)* · [`MANUAL.md`](./MANUAL.md)

## Novedades de `v2.13` (Descubribilidad: Mini-guía de Gestos y Etiquetas en Paneles)
- **Mini-guía visual de 3 tarjetas (1 sola vez + reabrible en `?` y Ajustes):** explica *edge-swipe*, *doble pulso en fichas (`Gol / Relevo / Permutar`)* y *drag & drop desde banquillo* con diagramas SVG locales y persistencia en `IndexedDB`.
- **Modo «Icono + texto» en paneles laterales (`showRailLabels`):** toggle persistido para mostrar texto junto a los iconos en ambos paneles desplegables sin perder el 100 % de ancho del campo al cerrarlos.

## Novedades de `v2.12` (Facilidad de Uso: Anti-errores, Banquillo Inteligente y Asistente 3 Pasos)
- **Protección anti-errores del reloj + `Deshacer` a 1 toque:** reinicio de cronómetro en 2 toques (armado visual de `3,5 s`) con toast `Deshacer` de `5 s` que restaura segundos y `stints[]`, más píldora flotante `↶ Deshacer` siempre accesible cuando hay historial.
- **Banquillo auto-ordenado + doble pulso enriquecido:** prioriza automáticamente a los suplentes con menor carga (`0/2p` → `1/2p` → `2/2p`) y añade **`⚽ Gol`**, **`↻ Relevo ideal`** y **`⇄ Permutar`** (titular ↔ titular con minutos continuos y aislamiento local vs. rival) en el popover de doble pulso.
- **Asistente guiado «Preparar Partido» (3 pasos):** *Formato y Rival → Convocatoria en 1 toque → Autogenerar `P1–PN` y empezar en Parte 1*.

## Novedades de `v2.11` (Doble Pulso, Formatos 1–4 Partes, Drag Banquillo, Minutos Reales y Descanso)
- **Doble pulso exclusivo para menús de ficha (`≤ 300 ms`, `< 8 px`, cancelado al arrastrar)**: con aislamiento estricto de *hit-testing* local vs. rival (sin `TITULAR?` atascado ni cruce de insignias `AZ`).
- **Partidos de `1, 2, 3 o 4` partes + formatos editables en Ajustes**: `Liga F7`, `Torneo`, `Amistoso` (`strictNormative = false` sin penalizar `NCR`) y `Test`, con sobrescrituras de partes, duración, mínimo de partes, modo de cambios y bloqueo de tarjeta azul.
- **Banquillo con insignias de carga (`0/2p`, `1/2p`) + *Drag & Drop* al campo**: arrastra cualquier suplente sobre un titular local para sustituirlo (conservando scroll horizontal y toque `TITULAR?`).
- **Minutos reales por tramos (`stints[]`)**: seguimiento exacto con soporte *Undo/Redo* usado en estadísticas de Jugadores y en el desempate de cambios de la última parte.
- **Asistente de descanso entre partes**: cuenta atrás `2m / 3m / 5m` con avisos por voz (`30 s` y `0 s`), aplicación en 1 toque de cambios programados a la siguiente parte (reversible con `Deshacer`) y botón **`Iniciar P(N)`**.

## Novedades de `v2.10` (Campo 100 % Ancho y Doble *Edge-Swipe*)
- **Panel izquierdo también ocultable por *edge-swipe***: simétrico al derecho; ambos paneles arrancan ocultos y el campo aprovecha el **100 % del ancho** útil (`0px minmax(0, 1fr) 0px`).
- **Tiradores discretos en ambos bordes**: el izquierdo indica dibujo activo (**ámbar**) o pantalla bloqueada (**rojo**); el derecho mantiene el aviso **`CRITICAL`** ante tarjeta azul, lesión o fin de parte.
- **Exclusión mutua y protección táctil**: abrir un panel cierra el otro; el izquierdo se auto-colapsa al elegir una herramienta o abrir `Notas 180°`; el *edge-swipe* ignora toques sobre fichas o nodos de flecha.

## Novedades de `v2.9` (Panel Derecho *Edge-Swipe* e Iconos Nítidos)
- **Auto-ocultación del panel derecho**: arranca oculto para dar el máximo ancho al campo. Se abre deslizando desde el borde derecho (`≤ 32 px`, umbral `≥ 40 px`) o tocando el tirador discreto; se cierra con *swipe* a la derecha, toque fuera, `Escape` o botón de cierre.
- **Indicador discreto `CRITICAL` en el borde**: alerta con punto/pulso rojo ante tarjeta azul, lesión o fin de parte sin abrir el panel a la fuerza.
- **Iconos SVG diferenciados**: **Asistente** (`assistant`), **Jugadas** (`playbook`) y **Jugadores** (`squad`) solo-icono con `aria-label` y `title` en español (eliminado el texto vertical que se truncaba a `SISTAN`).
- **Barra de progreso `P1 | P2 | P3 | P4` y herramientas de anotación solo-icono**: progreso en tiempo real con marcadores de eventos y botones táctiles de 40–44 px.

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
