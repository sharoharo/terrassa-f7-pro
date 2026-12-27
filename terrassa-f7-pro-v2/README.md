# Terrassa F7 Pro — Sideline Tablet v2.2 (PWA)

Pizarra táctica y asistente de banquillo para Fútbol 7 (F7), 100 % offline-first (IndexedDB + Service Worker), orientación **vertical permanente**, **rails externos CSS Grid** que no pisan el campo, notas giradas 180° para el entrenador y control por voz `es-ES`.

## Novedades de `v2.2`
- **Layout CSS Grid con rails externos permanentes** (`top` + `rail izquierdo | campo vertical | rail derecho` + `BANQUILLO` inferior): los botones laterales nunca tapan líneas ni fichas del campo.
- **Barra superior de 3 bloques**:
  - Izquierda: selector de esquema propio + botón ojo (`teamVisible`) + indicador de parte/modo (`1`, `2`, `3`, `4`, `P`).
  - Centro: `TERRASSA X-Y RIVAL` (toca para sumar/restar/anular goles), Play/Pausa, cronómetro `00:00` y reinicio de parte.
  - Derecha: selector `RIVAL` + botón ojo (`rivalVisible`, preservando dibujo y tags de peligro).
- **Rail lateral izquierdo**: notas (libreta → despliega panel **girado 180°** para leer desde arriba), anotaciones rápidas (`Libre`, `Discont.`, `Curva`, `Flecha`, `Mover`), bloque de audio/bloqueo (`Mic` + ayuda `?`, bloqueo de audio `Off/Alertas/Todo`, candado rojo `screenLocked`) y pestañas verticales de fases (`T-DF`, `DEF`, `T-OF`, `ATA`, `SAL`, `ABP`, `FASE`).
- **Rail lateral derecho**: bloque vertical **`ASSISTANT`**, botón **`Jugadas`** (biblioteca conceptual), botón **`Jugadores`** (menú completo con partes jugadas, minutos estimados, posiciones, goles y estado disciplinario), pill `Deshacer / Rehacer / Intercambiar / Ajustes` y toggles verticales (`Nombres`, `Red`, `Presión`, `Carriles`).
- **Franja inferior `BANQUILLO`**: suplentes con dorsal y nombre para cambios rápidos respetando normativa F7 + etiqueta discreta `v2.2`.
- **Nuevos comandos de voz `es-ES`**: «oculta equipo», «muestra equipo», «añade [X] minutos», «corrige minuto [X]», «modo pizarra», «bloque alto/medio/bajo», «entra [X] por [Y]» y «portero [X]».

## Lista de verificación rápida en tablet / móvil vertical
1. **Layout vertical sin solapes (`100dvh`, sin scroll)**: comprueba que las líneas de banda y las fichas de nuestro equipo/rival no quedan bajo los rails izquierdo o derecho.
2. **Visibilidad independiente (ojos)**: pulsa el ojo izquierdo para ocultar/mostrar nuestro equipo y el ojo derecho para ocultar/mostrar el rival (los tags de peligro se conservan).
3. **Notas giradas 180°**: pulsa el icono de libreta arriba a la izquierda; el panel de notas aparece girado 180° en la parte superior para lectura frontal del entrenador desde arriba de la tablet.
4. **Bloqueo de pantalla (candado rojo)**: activa el candado del rail izquierdo e intenta arrastrar una ficha o dibujar; ambos quedan bloqueados hasta desbloquear.
5. **Menús `ASSISTANT`, `Jugadas` y `Jugadores`**: confirma que `Jugadores` muestra las partes jugadas (1–4), minutos estimados, goles y selector de estado (`OK / AZUL / LES / ROJA`), separado de `Jugadas` (biblioteca).
6. **Cronómetro tras bloqueo de pantalla**: inicia el reloj (Play o «inicio primera parte»), bloquea la pantalla 15–30 s y vuelve; el tiempo real se recupera sin perder segundos (`elapsedSec + (Date.now() - lastTickAt) / 1000`).
7. **Comandos de voz (`es-ES`)**: pulsa `Mic` (o `?` para probar tocando chips) y verifica «nuestro esquema 1-2-3», «esquema rival 3-3», «bloque alto», «oculta equipo», «añade 2 minutos», «corrige minuto 10», «entra Nelson por Pepe», «portero Dani», «modo pizarra», «gol nuestro», «anula gol» y «resultado».

## Despliegue local (HTTP / PWA)
La app usa módulos ES nativos, IndexedDB y Service Worker (`public/sw.js`), por lo que requiere `http://` o `https://` (no `file://`):

```bash
python3 -m http.server 4174
```

Para tablet/móvil en la misma Wi-Fi:
```bash
python3 -m http.server 4174 --bind 0.0.0.0
```
*(En móvil, `SpeechRecognition` requiere `https://` como GitHub Pages o `localhost`.)*
