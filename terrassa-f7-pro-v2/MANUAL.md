# Manual Completo y Guía de Pruebas — Terrassa F7 Pro (`v2.4`)

Guía práctica de **todas** las funciones de la PWA **Terrassa F7 Pro v2.4** para probarla de principio a fin en móvil, tablet o PC.

- **Abrir la app (GitHub Pages):** https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/
- **Versión web interactiva del manual (con casillas guardadas y botón PDF):** https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/manual.html
- **Release `v2.4`:** https://github.com/sharoharo/terrassa-f7-pro/releases/tag/v2.4
- **Orientación:** vertical permanente (`100dvh`, sin scroll), con **rails externos CSS Grid** para que ningún botón tape líneas ni fichas del campo.

> **Antes de empezar (tablet / móvil):** abre la URL en Chrome (Android) o Safari (iPad/iPhone), comprueba que abajo a la izquierda aparece **`v2.4`**, y pulsa **Añadir a pantalla de inicio** para instalarla como app independiente 100 % offline.

---

## 1. Mapa de la interfaz

- **Barra superior:** Esquema propio + Ojo | Badge `1–4 / P` | Marcador `TERRASSA X-Y RIVAL` + Play/Pausa + `00:00` + Reinicio | Rival + Esquema + Ojo.
- **Rail izquierdo (de arriba abajo):** Libreta (Notas 180°) · Herramientas (`Libre`, `Discont.`, `Curva`, `Flecha`, `Mover`) · Audio/Seguridad (`?`, Altavoz, Candado) · Fases (`T-DF`, `DEF`, `T-OF`, `ATA`, `SAL`, `ABP`, `FASE`).
- **Campo F7 vertical (capas `z-index` estrictas):** Campo SVG (`z-1`) → Overlays (`z-4`) → Vectores (`z-8`) → Fichas (`z-12`) → Popovers (`z-24`) → Notas 180° (`z-32`).
- **Rail derecho (de arriba abajo):** `ASSISTANT` · `Jugadas` · `Jugadores` · Edición (`Deshacer`, `Rehacer`, `Intercambiar`, `⚙ Ajustes`) · Capas (`Nombres`, `Red`, `Presión`, `Carriles`).
- **Franja inferior:** `v2.4` / `TEST 90s` | `BANQUILLO` (suplentes + `Aplicar X`) | `Explicar` | `Mic` (*tap-to-talk*).

### Arranque limpio por defecto
Al iniciar (sin simular nada), la app arranca siempre en **modo Pizarra (`P`)**, `0-0`, `00:00`, **0 flechas**, **0 goles**, **0 amenazas rivales** y **0 eventos de telemetría**. La plantilla de jugadores sí se conserva en `IndexedDB`.

---

## 2. Referencia rápida de cada bloque

### A. Barra superior
- **Esquema propio** (`3-3`, `2-3-1`, `3-2-1`, `2-2-2`, `1-2-3`) + **icono Ojo**: muestra/oculta las fichas de nuestro equipo (`teamVisible`).
- **Badge de modo (`1`, `2`, `3`, `4`, `P`)**: abre el selector rápido para cambiar entre partes del partido o Pizarra libre (`P`).
- **Marcador y cronómetro**:
  - Pulsar en `TERRASSA X-Y RIVAL` abre el cajón de **Marcador** (sumar/restar, `+ Gol con autor` con minuto y anular último gol).
  - **Play / Pausa** y **Reinicio (`↻`)** del reloj de la parte. Usa marca de tiempo real (`Date.now()`), así que **no pierde segundos** al bloquear la pantalla ni al quedar offline.
- **Esquema rival** (`3-3`, `2-3-1`, `3-2-1`, `2-2-2`, `1-2-3`, `Libre`) + **icono Ojo**: muestra/oculta las fichas rivales (`rivalVisible`) **sin borrar** su formación ni sus marcas de `Peligro`.

### B. Rail izquierdo
1. **Libreta (Notas 180°)**: despliega el panel flotante de notas de la parte/paso actual **girado 180°** (`transform: rotate(180deg)`) para leerlo cómodamente desde arriba mientras los jugadores miran el campo de frente.
2. **Anotaciones rápidas**: `Libre`, `Discont.`, `Curva`, `Flecha`, `Mover` *(el botón activo se ilumina en amarillo)*.
3. **Audio y seguridad**:
   - **`?`**: abre la guía interactiva de comandos de voz (puedes **pulsar cada chip** para probar el comando sin hablar).
   - **Altavoz**: cicla el asistente hablado entre **`Audio: Sí (Alertas)`** → **`Sí (Todo)`** → **`No (Off)`**.
   - **Candado**: bloquea el arrastre de fichas y trazos (*anti-arrastre*) al señalar con el dedo.
4. **Fases tácticas**: `T-DF`, `DEF`, `T-OF`, `ATA`, `SAL`, `ABP` y **`FASE`** (limpia fase y capas activas).

### C. Rail derecho
1. **`ASSISTANT`**: sugerencias automáticas activas con **`Aplicar`** / **`Descartar`**, avisos de normativa, cambios pendientes, accesos a **`Partes 1–4`**, **`Estilo rival`**, **`Modo Explicación`**, **`Comandos voz`**, **`Exportar PNG`**, **`Limpiar flechas`** y métricas `IIT / TRR / TAR / TTD / NCR / VSR`.
2. **`Jugadas`**: biblioteca conceptual de secuencias multipaso y ABP adaptadas automáticamente a los 7 titulares en campo (`Cargar`, `Paso 2`, **`▶ Reproducir`**, favoritos `★`, eliminar y guardar la pizarra actual como jugada).
3. **`Jugadores`**: plantilla completa persistente en `IndexedDB` (`primaryPos`, `secondaryPos[]`, 6 habilidades `1–5`: `RIT`, `GOL`, `DEF`, `PAS`, `1v1`, `ABP`, **alias de voz**, estadísticas del partido, estado/sanción y **Exportar / Copiar / Importar JSON**).
4. **Edición y ajustes**: **`Deshacer`**, **`Rehacer`**, **`Intercambiar`** (voltea la orientación del rival) y **`⚙ Ajustes`**.
5. **Ayudas gráficas (overlays)**: `Nombres`, `Red` (bloque), `Presión` y `Carriles`.

### D. Franja inferior
- **Etiqueta de versión**: `v2.4` (o **`TEST 90s`** durante la simulación de prueba).
- **`BANQUILLO`**: chips de suplentes (dorsal y nombre) con etiquetas `AZ` (azul), `LES` (lesión) o `R` (roja). En móviles `≤ 440 px` se oculta la palabra `BANQUILLO` para que los 3 suplentes quepan sin recorte; al pulsar un suplente aparece **`TITULAR?`** para elegir a quién sustituye.
- **Botón `Explicar`**: acceso en 1 toque al **Modo Explicación** (charla de descanso).
- **Botón `Mic` (`tap-to-talk`)**: 1 toque abre escucha, otro cierra, *auto-stop* tras ~1,3 s de silencio y *swipe* (`> 28 px`) cancela.

### E. Las 6 pestañas de `⚙ Ajustes`
1. **`Partido / Test`**: datos del partido, **`Archivar acta`**, **`Nuevo Partido`** (opción de conservar o limpiar rival), **`Cargar Simulación (Test 4 × 90 s)`**, presets de duración (`1:00`, `1:30`, `3:00`, `10 min`, `12 min`, `15 min`, `20 min`), **`Auto-pausar al acabar parte`**, **`Pre-aviso (seg., 0=off)`**, ajustes de voz y respaldo total **Exportar / Importar JSON** o **Borrado total**.
2. **`Histórico`**: actas archivadas (`OFICIAL` vs `TEST`) con resultados por parte y métricas `IIT/TRR/TAR/TTD/NCR/VSR`. Por defecto oculta simulaciones; usa **`Incluir partidos TEST`** para verlas.
3. **`Rival y JSON`**: nombre del rival, esquema, bloque/estilo, visibilidad y **Exportar / Copiar / Importar JSON ligero del rival**.
4. **`Normativa F7`**: perfiles (`Liga F7`, `Torneo`, `Amistoso`, `Personalizado`), mínimo de partes por jugador, ventanas de cambio (`break_1..3`, `live_4`) y reglas de tarjeta azul.
5. **`Plantilla`**: tabla/matriz clásica de aptitudes, altas/bajas, estados y JSON de plantilla.
6. **`Sync Nube`**: sincronización REST **opcional** con Supabase (`URL`, `Team ID`, `Anon Key`, `Access Token`, activar/desactivar, Push y Pull). Permanece 100 % dormida/offline si no la configuras.

---

## 3. Protocolo completo de pruebas (10 bloques)

### Bloque 1 — Arranque limpio, layout y pantallas
- [ ] Al abrir la app se ve **`v2.4`**, badge **`P`**, **`0-0`**, **`00:00`** y cero flechas o peligros residuales.
- [ ] En móvil vertical (`~390 px`) no hay scroll ni recortes en barra superior, rails laterales ni barra inferior (`Explicar` + `Mic` visibles).
- [ ] En tablet vertical (`~768 px`) los rails laterales no tapan ninguna línea blanca del campo.
- [ ] Toca el badge **`P`** → cambia a **`1`**, **`2`**, **`3`**, **`4`** y vuelve a **`P`**.
- [ ] Pulsa los **iconos Ojo** (equipo y rival) y confirma que ocultan/muestran sus fichas sin perder formación ni marcas de peligro.
- [ ] Pulsa **Intercambiar (`⇅`)** en el rail derecho para comprobar que el rival invierte su orientación.

### Bloque 2 — Pizarra vectorial editable por nodos
- [ ] Selecciona **`Flecha`** y dibuja un pase en el campo.
- [ ] Selecciona **`Curva`**, **`Discont.`** y **`Libre`** y traza uno de cada tipo.
- [ ] Pulsa encima de una flecha/curva: deben aparecer los **nodos editables** (verde inicio, amarillo comba, blanco fin) y el **popover contextual**.
- [ ] Arrastra un nodo y comprueba que se deforma en vivo; arrastra el cuerpo de la flecha para trasladarla entera.
- [ ] Desde el popover prueba: **color**, **grosor** (`2px`, `3.5px`, `5px`), **`Discont.`**, **`Flecha`**, **`Invertir`**, **`Duplicar`** y **papelera**.
- [ ] Pulsa **`Deshacer`** y **`Rehacer`** en el rail derecho para confirmar que todo el historial vectorial funciona.
- [ ] Activa el **Candado** del rail izquierdo: comprueba que **no** puedes mover fichas ni dibujar trazos. Desbloquéalo.

### Bloque 3 — Capas tácticas, fases y anti-colisión
- [ ] Activa/desactiva cada capa del rail derecho: **`Nombres`**, **`Red`**, **`Presión`** y **`Carriles`**.
- [ ] Pulsa las fases del rail izquierdo (`ABP`, `SAL`, `ATA`, `T-OF`, `DEF`, `T-DF`) y luego **`FASE`** para limpiarlas todas.
- [ ] Arrastra un jugador con etiqueta cerca del balón central (o carga un rival con `Peligro` en `2-2-2`) y verifica que su etiqueta **salta automáticamente por encima del halo** sin tapar las letras ni chocar con el balón.

### Bloque 4 — Plantilla, habilidades, `aliases[]` y Matriz `P1–P4`
- [ ] Abre **`Jugadores`** → pulsa **`Editar`** en un jugador.
- [ ] Modifica nombre, dorsal, posición principal, activa una secundaria, ajusta un slider de habilidad (`1–5`) y añade un **Alias de voz** (ej.: `miel, mayel`).
- [ ] Cierra y recarga la página (o pulsa `Ajustes → Nuevo Partido`) y confirma que **los cambios de plantilla se conservan** en `IndexedDB`.
- [ ] Prueba **`Copiar JSON`** / **`Exportar JSON`** en `Jugadores`.
- [ ] Abre **`ASSISTANT → Partes 1–4`**: verifica la **Matriz interactiva P1–P4**.
- [ ] Pulsa una casilla `✓` para quitar a un titular (`4/2` → `3/2`).
- [ ] Pulsa una casilla `·` de un suplente con 7 titulares ya puestos: debe avisar **`Parte completa (7 titulares)`**.
- [ ] Pulsa una casilla `·` cuando haya hueco (6 titulares) para asignarlo.
- [ ] Pulsa **`Equilibrar 1–4`** y confirma que autogenera partes equilibradas respetando: 1) mín. 2 partes, 2) `primaryPos`, 3) `secondaryPos`, 4) habilidad clave.

### Bloque 5 — Rival, etiquetas `Peligro` y tarjetas / sustituciones
- [ ] Abre **`ASSISTANT → Estilo rival`**: confirma que salen los **7 rivales** (`#1 P` .. `#7 DC`).
- [ ] Marca 1 o 2 rivales como **`● Peligro ON`** y añade tags (`Velocidad`, `Gol`, `1v1`, `ABP`, `Peligro`). Verifica los halos rojos y etiquetas sobre el campo.
- [ ] Pulsa directamente sobre una **ficha rival en el campo** para abrir su popover y cambiar `Peligro` / tags o borrarla.
- [ ] Pasa a **`PARTE 1`**, toca una ficha de **Terrassa** y selecciona **`AZUL`**: debe sugerir en 1 toque el mejor suplente del banquillo y bloquear al sancionado con `AZ`.
- [ ] Prueba un **cambio manual desde el banquillo**: toca un suplente (`TITULAR?`) y toca un titular. En `PARTE 1–3` queda programado (`Aplicar 1`); en `PARTE 4` se aplica en vivo.
- [ ] En **`Ajustes → Rival y JSON`**, prueba **`Exportar rival JSON`** / **`Copiar rival`**.

### Bloque 6 — Notas giradas `180°`, Biblioteca de jugadas y Modo Explicación
- [ ] Pulsa la **libreta** arriba del rail izquierdo: confirma que el panel de notas se abre **girado 180°**, escribe una chuleta corta y verifica que persiste por parte.
- [ ] Abre **`Jugadas`**: en una jugada multipaso (`ABP-COR-01-CORTO`) pulsa **`▶ Reproducir`** y confirma que se anima paso a paso cada `1,4 s`.
- [ ] Toca el campo o pulsa `Escape` durante la reproducción para confirmar que se detiene limpiamente.
- [ ] Dibuja una jugada sencilla y guárdala desde **`Jugadas`**; pulsa `Cargar` después para verificar que se resuelve a los 7 titulares actuales.
- [ ] Pulsa el botón **`Explicar`** de la barra inferior: desaparecen barra superior/rails, candado activo por defecto, contraste alto y barra grande con **Notas**, **Anterior**, **Siguiente**, **Bloquear/Desbloquear**, **Mic** y **Salir**.

### Bloque 7 — Simulación **4 × 90 s**, Wake Lock, pre-aviso y `autoPauseOnPeriodEnd`
- [ ] Abre **`Ajustes → Partido / Test`** y pulsa **`Cargar Simulación (Test 4 × 90 s)`**: comprueba **`1`**, **`TEST 90s`** sin recortar suplentes y 2 rivales con **`Peligro`**.
- [ ] Abre **`ASSISTANT`**: verifica la sugerencia **`2 focos de Peligro rival activos`** y la cuadrícula **`IIT / TRR / TAR / TTD / NCR / VSR`**.
- [ ] Pulsa **Play** y comprueba **Wake Lock** (en Chrome/Android la pantalla se mantiene encendida).
- [ ] **Bloquea la pantalla 10–15 s** y vuelve a abrir la app: el reloj debe haber avanzado exactamente esos segundos reales.
- [ ] Registra **2 goles rivales** para comprobar la alerta de **racha en contra**.
- [ ] Con `Pre-aviso` en **`15 s`**, al llegar a **`01:15`** debe saltar el aviso una sola vez (`Quedan 15 s de Parte 1`).
- [ ] Al llegar a **`01:30`** con `Auto-pausar al acabar parte` **activado**: se pausa y avisa **una sola vez**.
- [ ] Repite en **`PARTE 2`** con `Auto-pausar al acabar parte` **desactivado**: sigue corriendo y aparece el botón **`Fin parte`**.
- [ ] Descarta 2 alertas suaves en una parte para activar el *cooldown* adaptativo **+50 %**.

### Bloque 8 — Histórico, `Archivar acta` y Reset limpio
- [ ] Ve a **`Ajustes → Partido / Test`** y pulsa **`Archivar acta`**.
- [ ] Te llevará a **`Histórico (1)`**: oculto por defecto y visible al marcar **`Incluir partidos TEST`**.
- [ ] Pulsa **`Nuevo Partido`** (con y sin *conservar rival*): marcador `0-0`, reloj `00:00`, flechas/telemetría a `0`, **conservando `players` y audio**.
- [ ] Prueba **`Exportar PNG`** (desde `ASSISTANT`) y **`Exportar todo JSON`** (desde `Ajustes`).

### Bloque 9 — Voz offline *tap-to-talk* (`es-ES`)
- [ ] Pulsa **`?`** en el rail izquierdo y toca 2–3 chips para comprobar su ejecución sin micrófono.
- [ ] Pulsa **`Mic`** abajo a la derecha (1 toque abre, otro cierra) y verifica la **píldora en vivo** (`Escuchando...` / `Oído: ...`).
- [ ] Prueba **`swipe`** (`> 28 px` desde `Mic`) para cancelar.
- [ ] Prueba un **alias** editado en un jugador y una frase natural (*«entra el diez por el cuatro»*, *«portero el uno»*).
- [ ] Prueba una acción crítica (*«gol nuestro»* o *«tarjeta azul dorsal 3»*) y pulsa **`Deshacer`** en el chip de **4 s**.

### Bloque 10 — Modo avión (offline) y Sync Nube opcional
- [ ] Con la app abierta al menos una vez con red, activa **Modo Avión** y recárgala: debe funcionar pizarra, cronómetro, notas, jugadas, `IndexedDB` y `TEST 90s`.
- [ ] Revisa **`Ajustes → Sync Nube`**: sin configurar nada permanece dormida y sin errores.
- [ ] *(Opcional, con Supabase)*: ejecuta [`docs/supabase-schema.sql`](./docs/supabase-schema.sql), configura `URL`, `Team ID`, `Anon Key` (y `Access Token` si usas Auth RLS), activa y prueba Push/Pull.

---

## 4. Tabla completa de comandos de voz (`es-ES`)

| Categoría | Ejemplos de comando | Qué hace |
| :--- | :--- | :--- |
| **Sugerencias y modo test** | `aplica sugerencia` · `descarta` · `modo prueba 90 segundos` · `calla` | Aplica o descarta la sugerencia de `ASSISTANT`, carga `4×90 s` o corta el audio al instante. |
| **Esquemas y visibilidad** | `nuestro esquema 1-2-3` · `esquema rival 3-3` · `oculta rival` · `muestra rival` · `oculta equipo` · `muestra equipo` · `bloque alto` | Cambia dibujos (sin reintroducir sancionados), oculta/muestra equipos o ajusta bloque rival. |
| **Cronómetro y partes** | `inicio primera parte` *(a cuarta)* · `pausa` · `reanuda` · `minuto` · `añade 2 minutos` · `corrige minuto 10` · `fin parte` · `modo pizarra` | Control total del reloj y cambio entre `P` y `PARTE 1–4`. |
| **Consultas (prioridad alta)** | `resultado` · `cómo vamos` · `léeme notas` · `chuleta` · `quién falta` · `cambios listos` · `repite` | Saltan la cola de voz y responden incluso en *Modo Explicación* silenciado. |
| **Acciones críticas (Deshacer 4 s)** | `gol nuestro` · `gol rival` · `anula gol` · `tarjeta azul dorsal 3` · `lesión dorsal 4` · `entra Nelson por Pepe` · `entra el diez por el cuatro` · `portero Dani` · `portero el uno` | Ejecutan el cambio y muestran 4 s para revertirlo con `Deshacer`. |
| **Pizarra y etiquetas** | `limpiar flechas` · `deshacer` · `peligro dorsal 7` · `quita peligro dorsal 7` · `fase salida` / `ataque` / `defensa` / `balón parado` / `transición` · `nota: [texto]` · `modo explicación` · `salir explicación` · `paso siguiente` · `paso anterior` | Control rápido de pizarra, marcas rivales, notas de parte y secuencias. |

---

## 5. Atajos de PC y solución rápida de problemas

- **Atajos de teclado:** `Ctrl/Cmd + Z` (`Deshacer`), `Ctrl/Cmd + Shift + Z` (`Rehacer`), `Escape` (detiene animación / sale de Explicación / cierra Ajustes, cajones o notas), `Supr / Backspace` (borra trazo o ficha seleccionada).
- **Si la tablet aún muestra `v2.3`:** espera ~1 min tras un push a GitHub Pages y recarga dos veces (o cierra la PWA y vuélvela a abrir). A partir de **`v2.4`**, las nuevas versiones mostrarán el banner **`Nueva versión lista · Actualizar`**.
- **Si el micrófono no responde:** verifica **`https://`**, acepta el permiso de micrófono y asegúrate de tener **Español (España)** instalado para dictado offline.
- **Si no ves `Sync Nube` en móvil:** desliza horizontalmente la barra de pestañas de `Ajustes`.
