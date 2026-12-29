# Terrassa F7 Pro — Sideline Tablet v2.13 (PWA)

Pizarra táctica avanzada y asistente de banquillo **100 % offline-first** para Fútbol 7 (F7), diseñada para tablet y móvil en **orientación vertical permanente** (`100dvh`, sin scroll) con **campo al 100 % del ancho**, **mini-guía visual de gestos**, **etiquetas opcionales en paneles**, **Deshacer siempre a 1 toque**, **banquillo auto-ordenado** y **asistente guiado de partido en 3 pasos**.

- **Abrir en tablet / móvil (GitHub Pages)**: https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/
- **Manual de análisis y algoritmos**: [`algoritmos.html` (web imprimible + PDF)](https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/algoritmos.html) · [`ALGORITMOS.md`](./terrassa-f7-pro-v2/ALGORITMOS.md)
- **Manual completo y checklist de pruebas**: [`manual.html` (web interactiva + PDF)](https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/manual.html) · [`MANUAL.md`](./terrassa-f7-pro-v2/MANUAL.md)
- **Documentación detallada y tests**: [`terrassa-f7-pro-v2/README.md`](./terrassa-f7-pro-v2/README.md)

## Evolución de versiones

### `v2.13` (actual — Descubribilidad: Mini-guía Visual de Gestos y Etiquetas Opcionales en Paneles)
- **Mini-guía visual de 3 tarjetas (1 sola vez + reabrible desde `?` y Ajustes):** explica con diagramas SVG propios *deslizar bordes*, *doble pulso en fichas (`Gol / Relevo / Permutar`)* y *arrastrar desde banquillo*, guardando su estado en `IndexedDB` (`uxPrefs.gestureGuideSeen`).
- **Modo opcional «Icono + texto» en paneles laterales (`showRailLabels`):** interruptor persistido en `IndexedDB` accesible desde la guía, el cajón `?` y Ajustes para mostrar nombres legibles (`Notas`, `Flecha`, `Curva`, `Asistente`, `Jugadas`, `Jugadores`, `Limpiar`, `Ajustes`) sin restar ancho al campo cuando los paneles están ocultos.

### `v2.12` (Facilidad de Uso: Anti-errores, Banquillo Inteligente y Asistente 3 Pasos)
- **Reinicio seguro del reloj (2 toques + `Deshacer 5 s`) y píldora flotante `↶ Deshacer`:** evita borrados accidentales del cronómetro (armado visual de `3,5 s` + restauración completa con `stints[]`) y mantiene un botón flotante `Deshacer` a 1 toque siempre que haya historial sin abrir el panel derecho.
- **Banquillo auto-ordenado por prioridad + doble pulso enriquecido:** ordena primero a los suplentes con menor carga (`0/2p` → `1/2p` → `2/2p`) dejando ausentes/bloqueados al final, y añade **`⚽ Gol`**, **`↻ Relevo ideal`** y **`⇄ Permutar`** (titular ↔ titular conservando minutos reales y con aislamiento estricto frente a rivales) directamente en el menú de doble pulso de cada ficha local.
- **Asistente guiado «Preparar Partido» en 3 pasos:** flujo rápido (*1. Formato y Rival → 2. Convocatoria en 1 toque → 3. Autogenerar `P1–PN` y empezar en Parte 1*) accesible desde el selector de parte y desde Ajustes.

### `v2.11` (Doble Pulso, Formatos 1–4 Partes, Drag Banquillo, Minutos Reales y Asistente de Descanso)
- **Doble pulso exclusivo para menús de ficha (`≤ 300 ms`, `< 8 px`, cancelado al arrastrar)**: elimina aperturas accidentales al tocar o arrastrar fichas locales o rivales, con aislamiento estricto de *hit-testing* entre local y rival (sin `TITULAR?` atascado ni cruce de insignias `AZ`).
- **Partidos reales de `1, 2, 3 o 4` partes + presets editables en Ajustes**: `Liga F7`, `Torneo`, `Amistoso` (`strictNormative = false` sin penalizar `NCR`) y `Test`, con sobrescritura no destructiva de `periodCount`, duración en segundos, mínimo de partes, modo de cambios (`normativa` | `libres` | `ventana`) y bloqueo por tarjeta azul.
- **Insignias de carga en banquillo + *Drag & Drop* al campo**: cada chip muestra partes/minutos (`0/2p`, `1/2p`, resaltado ámbar bajo mínimo) y permite arrastrar directamente sobre un titular local para sustituirlo (conservando el scroll horizontal y el toque `TITULAR?`).
- **Minutos reales por tramos (`stints[]`)**: registra entradas/salidas exactas en cambios en vivo, tarjeta azul, `applyPendingSubs`, cierre de parte y *Undo/Redo*; alimenta las estadísticas del cajón de Jugadores (sin `~`) y el desempate de la ventana final de equilibrio.
- **Asistente de descanso entre partes**: banner flotante no bloqueante (`z-index: 26`, sin romper `100dvh`) con cuenta atrás `2m / 3m / 5m`, avisos de voz a `30 s` y `0 s`, botón de 1 toque para aplicar cambios programados a la siguiente parte (reversible con `Deshacer`) y arranque rápido **`Iniciar P(N)`**.

### `v2.10` (Campo 100 % Ancho y Doble *Edge-Swipe*)
- **Panel izquierdo también ocultable por *edge-swipe*** (simétrico al derecho): ambos paneles arrancan ocultos (`leftRailOpen: false`, `rightRailOpen: false`) y el terreno de juego ocupa el **100 % del ancho** útil (`0px minmax(0, 1fr) 0px`).
- **Tiradores discretos en ambos bordes (`28 × 112 px`)**: el izquierdo muestra punto **ámbar** cuando hay herramienta de dibujo activa y punto/pulso **rojo** cuando la pantalla está bloqueada (`screenLocked`); el derecho mantiene el indicador **`CRITICAL`** ante tarjeta azul, lesión o fin de parte.
- **Ergonomía y exclusión mutua**: abrir un lado cierra el otro; el panel izquierdo se auto-colapsa al elegir una herramienta de dibujo o abrir `Notas 180°`; el *edge-swipe* ignora toques sobre `.pitch-token` o `.vec-node` y ambos tiradores se ocultan en modales, `Ajustes` y `Modo Explicación`.

### `v2.9` (Panel Derecho *Edge-Swipe*, Iconos Nítidos y Barra `P1–P4`)
- **Ocultación automática del panel derecho + *edge-swipe***: el panel derecho permanece colapsado por defecto dejando el máximo ancho para el campo. Se abre deslizando desde el borde derecho (`≤ 32 px`, umbral `≥ 40 px`) o pulsando el tirador discreto; se cierra con *swipe* a la derecha, toque fuera, `Escape` o botón de cierre (respetando `touch-action: pan-y` para el scroll interno y sin interferir con fichas ni el chip `Deshacer` de 4 s).
- **Indicador discreto de alertas críticas en el borde**: si hay una tarjeta azul, lesión o fin de parte pendiente, el tirador derecho muestra un punto/pulso rojo sin abrir el cajón a la fuerza.
- **Iconos SVG diferenciados (cero truncados tipo `SISTAN`)**: iconos nítidos solo-icono (`assistant`, `playbook`, `squad`) para **Asistente**, **Jugadas** y **Jugadores**, coherentes con las herramientas solo-icono del rail izquierdo.
- **Barra de progreso segmentada `P1 | P2 | P3 | P4`** y **anotaciones solo-icono** (incluidas desde `9bee89e`): 4 segmentos con estados en tiempo real, marcadores de goles/azul, `TEST`, `MODO PIZARRA` y acceso rápido `Fin parte`.

### `v2.8` (Botones Profesionales e Iconografía Optimizada)
- **Sistema de botones táctiles profesionales**: superficies de cristal oscuro en capas, borde especular superior sutil, feedback táctil al pulsar (`scale(0.95)`), anillos de foco accesibles (`:focus-visible`) y contraste reforzado en variantes ámbar, verde, azul y peligro.
- **23 nuevos iconos SVG unificados (`src/hud/icons.js`)**: `eraser` (dedicado a `Limpiar pizarra` para diferenciarlo de borrar), `film`, `edit`, `copy`, `refresh`, `check`, `minus`, `stop`, `star`/`starFill`, `share`, `upload`, `save`, `shield`, `swap`, `cpu`, `target`, `bookmark`, `info`, `dashLine` y `exit`.
- **Optimización de espacio en móvil/tablet**: sustitución de emojis/caracteres ASCII por iconos vectoriales limpios en barra superior (`shield` rival), rails externos, barra inferior, `playEditorBar` (diseño ultracompacto en una línea), popovers de flechas/rival, tarjetas de `Jugadas` (tira de iconos favorita/editar/clonar/eliminar), `Jugadores`, `Ajustes` y modal de **`Vídeo P1`**.

### `v2.7` (Limpiar Pizarra, Voz Natural, ¼ de Parte, Ventana P4 y Vídeo Inicio de Partido)
- **Botón `Limpiar pizarra` (1 toque + `Deshacer`)**: en el rail derecho, elimina flechas, zonas, conos, fases, capas (`Carriles`, `Presión`, `Red`, `Roles`), jugada activa y oculta al rival dejando **solo los 7 jugadores locales**.
- **Campo base más limpio**: eliminadas las líneas verticales discontinuas (*tramlines*) para que no se confundan al activar **`Carriles`**.
- **Speaker más natural (offline)**: selección inteligente de voces en español (`Natural`/`Neural`/`Enhanced`/`Google`), escucha de `voiceschanged`, velocidad configurable (`Lenta / Natural / Ágil`), selector de voz del dispositivo y botón **`Probar voz`** en Ajustes.
- **Avisos de tiempo por voz cada ¼ de parte**: configurable en Ajustes (p. ej. 20 min → `Parte 1: 5 min`, `10 min`, `15 min`, `final`), con disparo único y tolerante a bloqueo de pantalla.
- **Ventana de cambios en vivo en Parte 4**: configurable (`33% / 50% / 65%` o desactivada); sugiere cambios automáticos para equilibrar minutos respetando al portero natural (`Aplicar cambios P4`, 100 % reversible con `Deshacer`).
- **Vídeo de inicio de partido 9:16 («llumetes»)**: genera y exporta en offline un vídeo vertical presentando la alineación de Parte 1 con focos de estadio, efectos de sonido y banquillo final.

### `v2.6` (Análisis Reactivo del Rival, 🔒 Rol y «¿Qué hago?»)
- **Sugerencias según el rival (`vs 2-3-1`, `vs 3-3`, etc.)**: las 12 jugadas semilla incluyen metadatos `vsFormations`, `vsBlocks`, `vsTags` y `rivalTip`. Nuevo filtro **`Vs <esquema>`** en `Jugadas` y sección **`JUGADAS RECOMENDADAS VS RIVAL`** en `ASSISTANT`.
- **Propuesta de análisis automática al cambiar algo del rival**: modificar esquema, bloque, salida, orientación, `Peligro`, tags o importar JSON rival genera al instante una propuesta `rival_change` (`high`) en `ASSISTANT` con botones **`Aplicar`** y **`Cargar jugada`**.
- **Comando de voz `«¿qué hago?»`**: consulta prioritaria que lee la propuesta activa (o ajuste táctico detectado) y responde literalmente **`«Nada.»`** si no hay ninguna propuesta pendiente.
- **Bloqueo manual de roles (`🔒 Rol`)**: fija a cualquier titular a un rol concreto de una jugada (1 toque en el chip o selector `🔒 Fijar roles`), respetado por `↻ Adaptar 7` y guardado en `IndexedDB` (con aviso claro si el jugador bloqueado no está en el campo).
- **Manual de análisis y algoritmos**: documentación completa de fórmulas, pesos, prioridades y reglas en [`ALGORITMOS.md`](./terrassa-f7-pro-v2/ALGORITMOS.md) y [`algoritmos.html`](./terrassa-f7-pro-v2/algoritmos.html), enlazado desde `ASSISTANT` y `Ajustes`.

### `v2.5` (Pizarra Técnica Avanzada)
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
