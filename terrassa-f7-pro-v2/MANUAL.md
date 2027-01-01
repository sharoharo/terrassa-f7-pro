# Terrassa F7 Pro v2 (`v4.1`) — Manual de Funcionamiento y Guía de Pruebas QA

> **Aplicación táctica PWA offline-first para Fútbol 7** con flujo por etapas estrictamente separado (**Equipo → Hub → Entreno / Partido**), almacenamiento local `IndexedDB v4`, adaptador multi-equipo (`resolveTrainingForTeam`), voz offline `es-ES` y soporte opcional de sincronización en la nube.
>
> **Versión interactiva (con casillas guardadas y PDF):** abre [`manual.html`](./manual.html) (también accesible offline desde **Ajustes → Manual**).

---

## Índice

1. [Arquitectura y flujo de navegación (`v4.1`)](#1-arquitectura-y-flujo-de-navegación-v41)
2. [Mapa de pantallas e interfaz](#2-mapa-de-pantallas-e-interfaz)
3. [Plantilla oficial sembrada (`Terrassa FC S12C · T26-27`)](#3-plantilla-oficial-sembrada-terrassa-fc-s12c--t26-27)
4. [Reglas de aislamiento estricto (Entreno vs Partido)](#4-reglas-de-aislamiento-estricto-entreno-vs-partido)
5. [Plan completo de pruebas funcionales (Bloques 1 a 12)](#5-plan-completo-de-pruebas-funcionales-bloques-1-a-12)
6. [Referencia de comandos de voz offline (`es-ES`)](#6-referencia-de-comandos-de-voz-offline-es-es)
7. [Atajos de teclado (PC) y solución rápida de problemas](#7-atajos-de-teclado-pc-y-solución-rápida-de-problemas)

---

## 1. Arquitectura y flujo de navegación (`v4.1`)

La app elimina los overlays cruzados entre práctica y competición mediante una navegación lineal por etapas:

```text
Arranque
  ├─ Sin equipos (primera vez) ──▶ Siembra automática "Terrassa FC S12C (T26-27)" ──▶ Selector de equipo
  ├─ Sin equipos (borrados por el usuario) ─────────────────────────────────────────▶ Crear equipo (obligatorio)
  └─ Con equipos ───────────────────────────────────────────────────────────────────▶ Selector de equipo
                                                                                            │
                                                                    (Elegir / Crear / Editar equipo)
                                                                                            ▼
                                                                                     Hub del Equipo
                                                                             (teamId activo + Cambiar/Editar)
                                                                                    ╱               ╲
                                                                                   ▼                 ▼
                                                                            Menú Entreno        Menú Partido
                                                                         (Entreno nuevo /      (Partido nuevo /
                                                                        Entreno existente /    Partido existente
                                                                        6 plantillas 75 min)   filtrado por teamId)
                                                                                   │                 │
                                                                                   ▼                 ▼
                                                                        Constructor / Ficha     Crear Partido
                                                                       (46 ejercicios, Plan,   (Formato, Rival,
                                                                           Asistencia)          Convocatoria)
                                                                                   │                 │
                                                                                   ▼                 ▼
                                                                        Ejecutor de Entreno   Seguimiento Partido
                                                                        (Ej. X/Y, S1/N,       (P1–PN, marcador,
                                                                         crono, conos)         banquillo, asistente)
```

---

## 2. Mapa de pantallas e interfaz

### 2.1 Pantallas de etapa (previas al campo)
- **Selector de equipo (`team-select`):** lista todos los equipos guardados en `IndexedDB` (`teams`), con número de jugadores, temporada y accesos rápidos para **Abrir**, **Editar** o **Eliminar**, más el botón principal **+ Crear equipo**.
- **Crear / Editar equipo (`team-editor`):** formulario de datos del equipo (nombre, sigla, temporada, categoría, color, formación base) y editor completo de plantilla (dorsal, nombre, alias de voz, posición principal, **posiciones secundarias ordenadas** con `↑`/`↓`/`×`, y habilidades `1–5`: Ritmo, Gol, Defensa, Pase, 1v1 y Balón Parado). Si la base de datos quedó vacía por borrado del usuario, permite crear uno desde cero o restaurar opcionalmente la plantilla base de Terrassa.
- **Hub del Equipo (`team-hub`):** muestra el equipo activo con botones discretos para **Cambiar de equipo** y **Editar equipo**, y dos tarjetas grandes: **Entreno** y **Partido**.
- **Menú Entreno (`training-menu`):**
  - **Entreno nuevo:** abre el constructor (`Ejercicios`, `Plan`, `Asistencia`).
  - **Entreno existente:** lista de sesiones/plantillas guardadas con filtro **`Compatibles`** (todas las reutilizables) o **`Este equipo`**, con acciones **Ejecutar**, **Editar**, **Duplicar** y **Eliminar**.
  - **Plantillas base F7 (75 min):** 6 sesiones cerradas listas para ejecutar directamente con el equipo activo.
- **Menú Partido (`match-menu`) y Crear Partido (`match-create`):**
  - Muestra exclusivamente los partidos pertenecientes al `teamId` activo (índice `by_team_id` en `matches`).
  - **Partido nuevo** organiza la configuración en 3 bloques: **1. Formato y duración** (presets Liga F7, Torneo, Amistoso, Test; 1–4 partes; duración), **2. Rival** (nombre, color, esquema) y **3. Convocatoria** (roster del equipo activo con estado disponible/duda/ausente y botón `Todos OK`).

### 2.2 Ejecutor de Entreno (pantalla dedicada)
- **Cabecera superior:**
  - Izquierda: **`← Entrenos`** y **`Hub`**.
  - Centro: insignia de paso **`Ej. X/Y`**, serie **`S1/N`** y reloj cuenta atrás grande (cambia de color en descanso y en los últimos segundos).
  - Derecha: **`Ficha`** (abre el constructor/ficha del ejercicio sin perder el estado del ejecutor).
  - Subbarra: indicador de fase (`TRABAJO`, `DESCANSO`, `5M AGUA`, `COMPLETADO`), código y título del ejercicio y etiqueta del equipo activo.
- **Barra inferior:** versión `v4.1` + controles **`Ant.`** (si hay varios ejercicios), **`Iniciar / Pausar`**, **`Siguiente`** (salta fase/serie o carga el siguiente ejercicio), **`Repetir`**, **`Voz`** (lectura bajo demanda de consignas) y **`Ej. >`**.
- **Rails laterales (edge-swipe o tiradores discretos):**
  - **Izquierdo:** herramientas de práctica (**Cono**, **Zona**, **Libre**, **Pase**, **Curva**, **Flecha**, **Mover**).
  - **Derecho:** **Deshacer**, **Rehacer**, **Limpiar**, capas de práctica (**Roles**, **Nombres**, **Carriles**) y zoom de campo (**`½` / `½ AT` / `½ DF`**).

### 2.3 Seguimiento de Partido (pantalla dedicada)
- **Cabecera superior:**
  - Izquierda: **`← Partidos`**, selector de **esquema local** + botón ojo (mostrar/ocultar locales), insignia **`P1`–`PN`** (selector de parte) y botón **capas** (Vista rápida de partes).
  - Centro: **Marcador** (tocar para sumar/restar/anular goles), botón **Play/Pause**, cronómetro y **Reset** (requiere **2 toques** de confirmación para evitar reinicios accidentales).
  - Derecha: selector de **esquema rival** (`Libre`, `2-3-1`, `3-2-1`, `3-3`, etc.) + botón ojo (mostrar/ocultar rival).
  - Debajo: **Barra de progreso del partido** segmentada por partes (`P1–PN`).
- **Rails laterales (edge-swipe desde el borde o tiradores discretos; 100 % ancho del campo cuando están cerrados):**
  - **Izquierdo:** **Notas** (lectura directa del entrenador + chips exprés `+Ocasión`, `+Parada`, `+Córner`, `+ABP Rival`), herramientas de dibujo (**Zona**, **Libre**, **Pase**, **Curva**, **Flecha**, **Mover**) y **Fases tácticas** (`T-DF`, `DEF`, `T-OF`, `ATA`, `SAL`, `ABP`, `FASE`).
  - **Derecho:** **Asistente** (con badge numérico/crítico), **Jugadas**, **Jugadores**, bloque de edición (**Deshacer**, **Rehacer**, **Limpiar**, **Voltear rival**, **Ajustes**), capas visuales (**Roles**, **Nombres**, **Red**, **Presión**, **Carriles**) y zoom **`½` / `½ AT` / `½ DF`**.
- **Franja inferior:** etiqueta de versión (`v4.1` o `TEST 4×90s`), **BANQUILLO** inteligente ordenado por carga normativa (`0/2p`), botón **Explicar** (Modo Explicación), botón **Voz** (cicla `Activo` / `Alertas` / `Silencio`) y botón **Mic** (*tap-to-talk*).

---

## 3. Plantilla oficial sembrada (`Terrassa FC S12C · T26-27`)

Al iniciar la app por primera vez con `IndexedDB` vacío, se siembra automáticamente `team_terrassa_f7_001` con los 10 jugadores oficiales:

| Dorsal | Nombre | Pos. Principal | Secundarias (ordenadas) | Alias de voz |
| :---: | :--- | :---: | :--- | :--- |
| `#3` | **Christian** | `ED` | `DD` | `pepe`, `cristian` |
| `#4` | **Mael** | `DD` | `ED`, `C` | — |
| `#5` | **Montes** | `ED` | `EI`, `DC` | `hugo montes` |
| `#7` | **Enzo** | `ED` | `EI`, `DC` | — |
| `#9` | **Fructu** | `DI` | `DD`, `C` | `hugo fructuoso` |
| `#10` | **Jairo** | `EI` | `DC`, `ED` | — |
| `#11` | **Nelson** | `C` | `DC`, `EI` | — |
| `#14` | **Luc** | `DC` | `EI`, `ED` | — |
| `#18` | **Dani** | `DI` | `EI`, `C` | `daniel` |
| `#25` | **Akon** | `P` | — | `otoniel` |

---

## 4. Reglas de aislamiento estricto (Entreno vs Partido)

Estas reglas deben cumplirse en todas las pruebas:

| Elemento | En Ejecutor de Entreno | En Seguimiento de Partido |
| :--- | :---: | :---: |
| Marcador `0-0`, cronómetro de parte, `P1–P4`, barra progreso | **PROHIBIDO** | Presente |
| Banquillo `0/2p`, `ASSISTANT`, `Jugadas`, `Jugadores`, `Ajustes` | **PROHIBIDO** | Presente |
| Botón directo a Entreno en topbar / drawers de Partido | N/A | **PROHIBIDO** |
| Overlay `ENTRENO · S1/4` o píldora de temporizador de entreno | Solo en cabecera de Ejecutor | **PROHIBIDO** |
| Herramienta `Cono` y oposición de práctica (`OP/PRE/DEF/SAL/ATA`) | Presente (nunca `R#`) | **PROHIBIDO** (usa fichas `R#` rivales) |
| Escritura en `IndexedDB` | `trainingTemplates` + `training` | `matches` (por `team_id`) + `matchTelemetry` |

---

## 5. Plan completo de pruebas funcionales (Bloques 1 a 12)

> **Recomendación antes de empezar:** si quieres probar el arranque limpio desde cero (Bloque 1.1), abre una ventana privada o borra los datos del sitio en *DevTools → Application → Storage → Clear site data*.

### Bloque 1 — Arranque, Siembra Automática y Gestión de Equipos (`teams`)
- [ ] **1.1 Arranque limpio y siembra automática:** Abre la app sin datos previos. **Esperado:** aparece el **Selector de equipo** con **Terrassa FC S12C (T26-27)** ya creado y sus **10 jugadores**.
- [ ] **1.2 Verificación de plantilla sembrada:** Pulsa **Editar** sobre `Terrassa FC S12C`. **Esperado:** aparecen los 10 dorsales (`#3 Christian` con alias `pepe, cristian` y secundaria `DD`, `#25 Akon` portero, habilidades `1–5` configuradas).
- [ ] **1.3 Crear un 2.º equipo personalizado:** Desde el Selector pulsa **+ Crear equipo**. Rellena nombre (ej. `Terrassa B`), sigla (`TERB`), color distinto (ej. azul), añade al menos 8 jugadores (1 portero `P` + 7 de campo), añade 2 posiciones secundarias a un jugador, reordénalas con `↑`/`↓`, ajusta habilidades `1–5` y pulsa **Guardar**. **Esperado:** el nuevo equipo aparece en el Selector y entra en su Hub.
- [ ] **1.4 Persistencia tras recarga:** Recarga el navegador (`F5`). **Esperado:** ambos equipos y sus plantillas exactas siguen presentes en el Selector.
- [ ] **1.5 Borrado total sin resiembra automática:** Elimina **todos** los equipos desde el Selector. **Esperado:** al borrar el último, se abre obligatoriamente **Crear equipo** (sin volver a sembrar automáticamente Terrassa ni mostrar botón Cancelar) y ofrece el botón opcional para restaurar `Terrassa FC S12C`.
- [ ] **1.6 Restauración oficial:** Pulsa el botón de restaurar `Terrassa FC S12C` (o vuelve a crear tus dos equipos de prueba `Terrassa FC S12C` y `Terrassa B` para continuar los bloques siguientes). **Esperado:** se restaura la plantilla oficial completa.

### Bloque 2 — Hub del Equipo (`team-hub`) y Cambio de Equipo
- [ ] **2.1 Acceso al Hub:** Selecciona `Terrassa FC S12C`. **Esperado:** el Hub muestra nombre del equipo, temporada, número de jugadores, dos tarjetas principales (**Entreno** y **Partido**) y botones discretos **Cambiar de equipo** y **Editar equipo**.
- [ ] **2.2 Edición rápida desde Hub:** Pulsa **Editar equipo**, cambia un alias o habilidad de un jugador, guarda y vuelve al Hub. **Esperado:** el cambio queda persistido en `teams`.
- [ ] **2.3 Cambio de equipo activo:** Pulsa **Cambiar de equipo** y selecciona `Terrassa B`. **Esperado:** el Hub actualiza título, color e identidad al 2.º equipo. Vuelve a `Terrassa FC S12C`.

### Bloque 3 — Flujo Entreno: Constructor, Plantillas 75 min y Adaptador Multi-Equipo
- [ ] **3.1 Menú de Entreno:** Desde el Hub pulsa **Entreno**. **Esperado:** muestra **Entreno nuevo**, **Entreno existente** (con pestañas `Compatibles` y `Este equipo`) y **Plantillas base F7 (75 min)** (6 plantillas).
- [ ] **3.2 Catálogo de 46 ejercicios y filtros:** Pulsa **Entreno nuevo**. En la pestaña **Ejercicios**, prueba el buscador (ej. `rondo`, `salida`, `Akon`) y los chips de categoría (`Calent.`, `Posesión`, `Ataque`, `Transic.`, `ABP`, `Portero`, `Defensa`, `2.ª Jugada`, `Presión`, `ABP Def.`, `Decisiones`, `5m Agua`). **Esperado:** filtra en tiempo real y muestra previsualización SVG + ficha expandible de cada tarea.
- [ ] **3.3 Construcción y guardado de plantilla reutilizable:** Añade 3 ejercicios a la sesión (por ejemplo, un calentamiento, una posesión y una transición), ajusta series/trabajo/descanso de uno de ellos, abre `⋯ → Guardar plantilla`, dale nombre (ej. `Sesión Prueba QA`) y vuelve a `← Entrenos`. **Esperado:** aparece en **Entreno existente**.
- [ ] **3.4 Duplicar, editar y filtrar sesiones:** En **Entreno existente**, cambia entre `Compatibles` y `Este equipo`, duplica `Sesión Prueba QA` y elimina la copia. **Esperado:** la lista se actualiza y persiste tras recargar.
- [ ] **3.5 Planificador, Asistencia y Notas por jugador:** Abre el constructor y revisa pestaña **Plan** (generador equilibrado 75 min, vistas semanal/mensual, recomendaciones por rival) y pestaña **Asistencia** (marca/desmarca jugadores con `Todos`/`Ninguno` y añade una nota vinculada a un jugador y ejercicio). **Esperado:** asistencia y notas se guardan en `training` sin afectar a ningún partido.
- [ ] **3.6 Exportación de sesión:** En el menú `⋯` prueba **Exportar PNG**, **Compartir texto** e **Imprimir ficha**. **Esperado:** genera imagen/texto/vista de impresión limpia con los ejercicios de la sesión.
- [ ] **3.7 Prueba crítica — Adaptación multi-equipo (`resolveTrainingForTeam`):** Cambia al 2.º equipo (`Terrassa B`), entra en **Entreno → Entreno existente → Compatibles** y ejecuta `Sesión Prueba QA` (creada con Terrassa FC S12C). **Esperado:** las fichas sobre el campo se resuelven a los dorsales y nombres de **Terrassa B** según sus posiciones, **sin modificar ni corromper** la plantilla base ni los jugadores de `Terrassa FC S12C` al volver a abrirla con Terrassa.

### Bloque 4 — Ejecutor de Entreno y Aislamiento Negativo
- [ ] **4.1 Lanzamiento de plantilla 75 min:** Con `Terrassa FC S12C`, abre una plantilla base de 75 min (o `Sesión Prueba QA`). **Esperado:** se abre la pantalla **Ejecutor de Entreno** mostrando `Ej. 1/N`, `S1/M`, cuenta atrás y el primer ejercicio dibujado con conos, zonas y fichas del equipo.
- [ ] **4.2 Temporizador, series y avance ejercicio a ejercicio:** Pulsa **Iniciar** (el reloj descuenta segundo a segundo), **Pausar**, **Siguiente** (avanza de `TRABAJO` a `DESCANSO` o a la siguiente serie), **Repetir** (reinicia las series del ejercicio actual) y **`Ej. >`** / **`Ant.`** (cambia entre ejercicios de la sesión actualizando `Ej. X/Y`, dibujo, conos y temporizador). **Esperado:** todas las transiciones responden con fluidez y sin solapamientos.
- [ ] **4.3 Voz bajo demanda y Ficha:** Pulsa **Voz** en la barra inferior (debe leer las consignas de la tarea actual; segundo toque detiene la lectura). Pulsa **Ficha** en la cabecera y luego **Volver al ejecutor**. **Esperado:** vuelve exactamente al mismo ejercicio y serie.
- [ ] **4.4 Rails de práctica:** Abre el rail izquierdo (verifica herramienta **Cono**, **Zona**, **Libre**, **Pase**, **Curva**, **Flecha**, **Mover**; coloca un cono y muévelo) y el rail derecho (verifica **Deshacer**, **Rehacer**, **Limpiar**, capas `Roles`/`Nombres`/`Carriles` y zoom `½` / `½ AT` / `½ DF`). **Esperado:** todo opera sobre la pizarra aislada de entreno.
- [ ] **4.5 Prueba de AISLAMIENTO NEGATIVO (Entreno):** Inspecciona cabecera, rails, campo y barra inferior del Ejecutor. **Esperado:** **NO** existe marcador `0-0`, **NO** hay `P1–P4`, **NO** hay banquillo ni etiquetas `0/2p`, **NO** hay iconos de `ASSISTANT`/`Jugadas`/`Jugadores`/`Ajustes` y **NO** aparecen fichas rivales `R1–R7` (solo etiquetas de oposición práctica como `OP`/`PRE`/`DEF`/`SAL`/`ATA`).

### Bloque 5 — Flujo Partido: Creación y Aislamiento Estricto por `teamId`
- [ ] **5.1 Menú Partido y Crear Partido (Equipo A):** Con `Terrassa FC S12C`, entra en **Hub → Partido → Partido nuevo**. Configura:
  1. Formato: `Liga F7` (`4` partes × `15m`), prueba también cambiar a `2` partes o `12m` y vuelve a `4 × 15m`.
  2. Rival: nombre `MIRASOL`, color azul celeste, esquema `2-3-1`.
  3. Convocatoria: verifica los 10 jugadores cargados del equipo, toca uno para ciclar estado (`OK` → `Duda` → `Ausente` → `OK`) y pulsa `Todos OK`.
  Pulsa **Crear y abrir partido**. **Esperado:** abre el **Seguimiento de Partido** con `TERRASSA 0-0 MIRASOL`, `P1` y 4 partes configuradas.
- [ ] **5.2 Listado en Partido existente (Equipo A):** Pulsa **`← Partidos`** en la esquina superior izquierda. **Esperado:** `TERRASSA vs MIRASOL` aparece en **Partido existente (1)** con fecha, marcador y botón para abrir o eliminar.
- [ ] **5.3 Prueba crítica — Aislamiento por `teamId` (Equipo B):** Vuelve a `Hub → Cambiar de equipo → Terrassa B → Partido`. **Esperado:** **Partido existente (0)** está completamente vacío (el partido de `Terrassa FC S12C` **NO** se filtra aquí).
- [ ] **5.4 Partido independiente en Equipo B:** Crea un partido `TERB vs RIVAL B` en `Terrassa B`, súmale 1 gol y vuelve a `Terrassa FC S12C → Partido`. **Esperado:** cada equipo ve únicamente sus propios partidos, con marcadores, plantillas y convocatorias independientes.

### Bloque 6 — Seguimiento de Partido, Banquillo Inteligente y Aislamiento Negativo
- [ ] **6.1 Cabecera y barra de progreso:** Abre `TERRASSA vs MIRASOL`. Cambia formación local (ej. `3-3` → `1-2-3`) y rival (`2-3-1` → `3-2-1`), prueba ambos botones ojo (ocultar/mostrar equipo y rival), toca `P1` para cambiar a `P2` y vuelve a `P1`, y toca el botón **capas** (Vista rápida de partes). **Esperado:** cada parte conserva su alineación y la barra de progreso refleja la parte activa.
- [ ] **6.2 Cronómetro y Reset de 2 toques:** Pulsa **Play**, deja correr 5 s, pulsa **Pause**. Pulsa **Reset** una vez (debe armarse para confirmar sin reiniciar aún); pulsa una segunda vez para reiniciar a `00:00`. **Esperado:** protección efectiva contra toques accidentales.
- [ ] **6.3 Banquillo inteligente y sustituciones:** Observa la franja inferior **BANQUILLO**: los suplentes muestran carga `0/2p` ordenados por prioridad normativa. Arrastra un suplente sobre un titular del campo (o toca suplente → toca titular). **Esperado:** en `P1–P3` con reloj en marcha o descanso el cambio queda programado (botón `Aplicar 1` en banquillo); en `P4` el cambio se aplica en vivo.
- [ ] **6.4 Doble toque en ficha titular (acciones exprés):** Haz **doble pulso** sobre un titular en el campo. **Esperado:** abre menú rápido con **Gol**, **Relevo**, **Permutar** (intercambio de posiciones entre dos titulares con aviso `PERMUTAR?`), **Tarjeta Azul** (`AZ`, bloquea jugador y sugiere relevo) y **Lesión** (`LES`).
- [ ] **6.5 Marcador y anulación:** Toca el marcador central (`0-0`), suma 1 gol local y 1 rival, luego anula el último gol. **Esperado:** el marcador y el historial de goles se actualizan al instante.
- [ ] **6.6 Prueba de AISLAMIENTO NEGATIVO (Partido):** Revisa toda la pantalla de Partido (cabecera, rails, drawers y barra inferior). **Esperado:** **NO** aparece botón de Entreno en la cabecera ni en drawers, **NO** aparece ningún overlay `ENTRENO · S1/4`, **NO** hay píldora de temporizador de práctica y **NO** existe la herramienta `Cono` en el rail izquierdo.

### Bloque 7 — Pizarra Táctica, Rails Edge-Swipe, Notas Directas y Modo Explicación
- [ ] **7.1 Rails colapsables *edge-swipe*:** Desliza desde el borde izquierdo hacia dentro (o pulsa el tirador izquierdo) para abrir el rail de herramientas; cierra con `Cerrar` o deslizando hacia fuera. Repite con el rail derecho. **Esperado:** con ambos cerrados, el campo ocupa el 100 % del ancho sin solapamientos.
- [ ] **7.2 Vectores, edición de nodos, Undo/Redo y Limpiar:** Dibuja una **Flecha**, una **Curva**, un **Pase** (discontinua), un **Trazo libre** y una **Zona**. Cambia a **Mover**, selecciona una flecha y arrastra sus nodos de inicio/control/fin. Prueba **Deshacer**, **Rehacer**, **Limpiar pizarra**, **Voltear rival** y zoom **`½` / `½ AT` / `½ DF`**. **Esperado:** edición precisa, historial Undo/Redo intacto y zoom enfocado a medio campo ataque/defensa.
- [ ] **7.3 Fases tácticas y capas visuales:** En el rail izquierdo activa `SAL`, `ATA`, `DEF`, `ABP` y limpia con `FASE`. En el rail derecho alterna `Roles`, `Nombres`, `Red`, `Presión` y `Carriles`. **Esperado:** cada capa se superpone limpiamente sobre el césped.
- [ ] **7.4 Notas del entrenador (lectura directa) y jugadas clave:** Pulsa el icono de **libreta** en el rail izquierdo. Escribe una nota en `P1`, pulsa `+Ocasión`, `+Parada`, `+Córner` y `+ABP Rival`, cambia a `P2` y vuelve a `P1`. **Esperado:** el panel se muestra en **lectura directa** (sin rotar 180°), conserva la nota por parte y suma contadores de eventos clave.
- [ ] **7.5 Modo Explicación (descanso):** Pulsa el botón **Explicar** en la barra inferior. **Esperado:** oculta cabecera y rails, activa candado táctil, aumenta contraste y muestra barra inferior grande (`Notas`, `Ant.`, `Play/Stop`, `Sig.`, `Espejo`, `Candado`, `Mic`, `Salir`). Pulsa `Salir` (o `Escape`) para volver.

### Bloque 8 — Jugadas, Asistente Táctico, Charla de Vestuario y Vídeo P1
- [ ] **8.1 Biblioteca de Jugadas (26 semillas):** Abre **Jugadas** (rail derecho). Busca `ABP-COR-01-CORTO`, cárgala en pizarra y pulsa **`▶ Reproducir`**. **Esperado:** reproduce la secuencia paso a paso automáticamente; tocar el campo o pulsar `Escape` detiene la animación.
- [ ] **8.2 Espejo, bloqueo de roles, charla guiada y jugada propia:** Con una jugada cargada, pulsa **Espejo (`⇄`)**, prueba el bloqueo de roles **`🔒`**, activa la **Charla guiada** con voz y guarda una jugada nueva desde la pizarra actual. **Esperado:** la jugada personalizada queda persistida en `playbook` y se resuelve a los 7 titulares del equipo activo.
- [ ] **8.3 Asistente táctico y Rival:** Abre **Asistente** (rail derecho). Revisa:
  - **Estilo rival:** activa `● Peligro ON` y etiquetas (`Velocidad`, `Gol`, `1v1`, `ABP`) sobre 1–2 rivales (`#1 P`..`#7 DC`) y confirma los halos visuales sobre el campo.
  - **Telemetría y métricas:** comprueba `IIT / TRR / TAR / TTD / NCR / VSR` y sugerencias activas.
  - **Partes 1–4:** quita un titular con `✓`, comprueba aviso `Parte completa (7 titulares)` si intentas añadir con 7, asigna desde la matriz y pulsa `Equilibrar 1–4`.
  - **Exportar PNG** del estado táctico.
- [ ] **8.4 Charla de vestuario y Vídeo P1:** Abre la **Charla de vestuario** (3 pantallas) y la vista **Vídeo alineación P1** desde los accesos de partido/partes. **Esperado:** muestran el 7 titular real del equipo activo con animaciones limpias y botón de cierre.

### Bloque 9 — Simulación Test `4 × 90 s`, Alertas, Descanso y Wake Lock
- [ ] **9.1 Cargar Simulación Test:** Abre `Ajustes → Partido / Test` y pulsa **`Cargar Simulación (Test 4 × 90 s)`**. **Esperado:** activa etiqueta `TEST 4×90s`, carga partido de prueba con 3 suplentes visibles sin recorte y 2 rivales marcados con `Peligro`.
- [ ] **9.2 Wake Lock y tiempo real con pantalla bloqueada:** Pulsa **Play**. En móvil/tablet comprueba que la pantalla no se atenúa (Wake Lock). Bloquea manualmente la pantalla durante 10–15 s y vuelve. **Esperado:** el cronómetro ha sumado exactamente los segundos reales transcurridos.
- [ ] **9.3 Pre-aviso, fin de parte y racha rival:** Registra 2 goles rivales seguidos (debe disparar alerta de racha en contra). Con `Pre-aviso = 15 s`, espera a `01:15` (aviso único `Quedan 15 s de Parte 1`). Al llegar a `01:30` con `Auto-pausar` ON debe pausar una sola vez y abrir el asistente de descanso.
- [ ] **9.4 Cooldown adaptativo:** Descarta 2 alertas suaves en la misma parte. **Esperado:** el sistema espacia la siguiente alerta aplicando cooldown adaptativo **+50 %**.

### Bloque 10 — Voz Offline *Tap-to-Talk* (`es-ES`) y Chip Deshacer 4 s
- [ ] **10.1 Selector de volumen/modo de voz:** Toca el botón de voz en la barra inferior del partido. **Esperado:** cicla entre **`Activo`** (todas las locuciones), **`Alertas`** (solo avisos clave) y **`Silencio`**.
- [ ] **10.2 Gestos de micrófono (*tap-to-talk*):** Pulsa **`Mic`** (1 toque abre escucha y muestra píldora en vivo `Escuchando... / Oído: ...`; otro toque detiene). Prueba también pulsar y deslizar `> 28 px` desde `Mic`. **Esperado:** el deslizamiento cancela con `Voz cancelada`.
- [ ] **10.3 Alias, sustituciones y consultas por voz:** Di un comando con alias oficial (ej. *«entra pepe por el cuatro»* o *«entra el diez por el cuatro»*), *«portero el veinticinco»*, *«ocasión»*, *«parada de akon»* y *«resultado»*. **Esperado:** ejecuta las acciones exactas y responde consultas en voz alta.
- [ ] **10.4 Acciones críticas con Deshacer 4 s:** Di *«gol nuestro»* o *«tarjeta azul dorsal 3»*. **Esperado:** aplica la acción y muestra el chip **`Deshacer`** durante 4 segundos; al pulsarlo revierte el cambio y registra `undone_4s`.

### Bloque 11 — Histórico, Ajustes, Normativa F7 y Respaldo JSON
- [ ] **11.1 Revisión de las 6 pestañas de Ajustes:** Abre **Ajustes** (rail derecho) y recorre: `Partido / Test`, `Histórico`, `Rival y JSON`, `Normativa F7`, `Plantilla` y `Sync Nube`. **Esperado:** todas cargan sin errores y en móvil la barra de pestañas hace scroll horizontal limpio.
- [ ] **11.2 Archivar acta (`TEST` vs `OFICIAL`):** En `Partido / Test` pulsa **`Archivar acta`** sobre un partido de prueba y sobre uno oficial. Abre `Histórico`. **Esperado:** clasifica correctamente cada acta como `TEST` o `OFICIAL`.
- [ ] **11.3 Nuevo Partido (reset limpio) y Respaldo JSON:** Pulsa **`Nuevo Partido`** (resetea marcador, reloj, flechas y telemetría a `0` conservando equipos, plantilla y audio). Prueba **`Exportar todo JSON`** en `Ajustes` y **`Exportar/Copiar JSON`** del rival en `Rival y JSON`. **Esperado:** descargas y portapapeles válidos.

### Bloque 12 — Persistencia `IndexedDB v4`, PWA Offline (`sw.js`) y Sync Nube
- [ ] **12.1 Inspección de `IndexedDB v4`:** Abre *DevTools → Application → IndexedDB → `terrassa_f7_pro_v2_db`* (versión **`4`**). **Esperado:** existen los 8 object stores documentados en [`docs/indexeddb-schema.md`](./docs/indexeddb-schema.md):
  - `teams`
  - `matches` (con índice **`by_team_id`**)
  - `trainingTemplates`
  - `training`
  - `players`
  - `matchTelemetry`
  - `playbook`
  - `meta` (con `activeTeamId`, `activeMatchByTeam`, `teamsClearedByUser`)
- [ ] **12.2 Service Worker `v4.1`:** En *DevTools → Application → Service Workers* verifica que `sw.js` está activo y en *Cache Storage* existe `terrassa-f7-pro-v4.1-shell-v1`.
- [ ] **12.3 Prueba completa en Modo Avión (Offline):** Activa **Modo Avión** (o *DevTools → Network → Offline*) y recarga la app. Navega por **Selector de equipo → Hub → Entreno (Ejecutor) → Hub → Partido (Seguimiento) → Ajustes → Manual (`manual.html`)**. **Esperado:** 100 % operativo sin conexión y sin errores de consola bloqueantes.
- [ ] **12.4 Sync Nube (opcional):** Verifica que `Ajustes → Sync Nube` permanece desactivada y silenciosa si no se configura. *(Opcional)* Si tienes proyecto Supabase con [`docs/supabase-schema.sql`](./docs/supabase-schema.sql), configura credenciales y prueba **Push** y **Pull**.

---

## 6. Referencia de comandos de voz offline (`es-ES`)

| Categoría | Ejemplos de comandos | Efecto |
| :--- | :--- | :--- |
| **Sugerencias y Test** | `aplica sugerencia`, `descarta`, `modo prueba 90 segundos`, `calla` | Aplica o descarta sugerencia del Asistente, lanza Test `4×90 s` o silencia al instante. |
| **Esquemas y visibilidad** | `nuestro esquema 1-2-3`, `esquema rival 3-3`, `oculta rival`, `muestra equipo`, `bloque alto` | Cambia esquema respetando sancionados/peligros o alterna visibilidad de fichas. |
| **Reloj y partes** | `inicio primera parte`, `pausa`, `reanuda`, `minuto`, `añade 2 minutos`, `corrige minuto 10`, `fin parte` | Control completo del cronómetro y salto entre partes `P1–PN`. |
| **Jugadas clave exprés** | `ocasión`, `parada de akon`, `córner a favor`, `falta peligrosa` | Registra el evento en la parte activa y actualiza contadores de Notas/Telemetría. |
| **Consultas (prioridad alta)** | `resultado`, `cómo vamos`, `léeme notas`, `chuleta`, `quién falta`, `cambios listos`, `repite` | Responden de inmediato incluso en Modo Explicación silenciado. |
| **Críticas (Deshacer 4 s)** | `gol nuestro`, `gol rival`, `anula gol`, `tarjeta azul dorsal 3`, `lesión dorsal 4`, `entra pepe por el cuatro`, `portero el veinticinco` | Ejecutan y ofrecen chip **Deshacer** durante 4 s (registran `undone_4s` si se revierten). |
| **Pizarra y notas** | `limpiar flechas`, `deshacer`, `peligro dorsal 7`, `quita peligro dorsal 7`, `fase salida`, `nota: [texto]`, `modo explicación`, `paso siguiente` | Control táctil sin manos de pizarra, peligros rivales, notas y secuencias. |

---

## 7. Atajos de teclado (PC) y solución rápida de problemas

- **Atajos en PC:**
  - `Ctrl / Cmd + Z` → Deshacer.
  - `Ctrl / Cmd + Shift + Z` → Rehacer.
  - `Escape` → Detener animación de jugada, salir de Modo Explicación o cerrar drawers/modales.
  - `Supr / Backspace` → Borrar trazo o cono seleccionado.
- **Si ves una versión anterior tras desplegar:** espera ~1 min en GitHub Pages y recarga o pulsa el banner *«Nueva versión lista · Actualizar»*. Si sigues viendo caché vieja en pruebas locales, en *DevTools → Application → Service Workers* pulsa **Unregister** y recarga.
- **Si el micrófono no responde:** comprueba que la URL usa `https://` (o `localhost`), concede permiso de micrófono y descarga el paquete **Español (España)** en el dictado offline del dispositivo.
- **Si borras todos los equipos por accidente:** en la pantalla obligatoria **Crear equipo** usa el botón para restaurar la plantilla oficial `Terrassa FC S12C (T26-27)` en un toque.
