# Terrassa F7 Pro — Sideline Tablet v2.1 (PWA)

Pizarra táctica y asistente de banquillo para Fútbol 7 (F7), 100 % offline-first (IndexedDB + Service Worker), orientación **vertical permanente** y control por voz `es-ES`.

### Novedades de v2.1
- Campo fijado en **orientación vertical permanente** (`100dvh`, porterías abajo/arriba).
- **Modo Explicación** con candado táctil, alto contraste visual sin mutar estado y barra inferior única del entrenador.
- Estructuras robustas `score` y `clock` en `store.js` con cálculo en tiempo real (`elapsedSec + (Date.now() - lastTickAt) / 1000`).
- Servicios offline **`voiceCoach.js`** y **`voiceCommands.js`** (`es-ES`, push-to-talk, prioridad/cooldown y pausa de micro durante locución).

## Despliegue rápido (HTTP / PWA)
La app usa módulos ES nativos, IndexedDB y Service Worker (`public/sw.js`), por lo que requiere `http://` o `https://` (no `file://`).

```bash
python3 -m http.server 4174
```

Para probar en tablet/móvil dentro de la misma red Wi-Fi:
```bash
python3 -m http.server 4174 --bind 0.0.0.0
```
*(El micrófono `SpeechRecognition` requiere `localhost` o `https://` en navegadores móviles.)*

## Cómo probar el cronómetro robusto (`score` y `clock`)
1. Pulsa **Play** en el cronómetro o usa el comando de voz **«inicio primera parte»** / **«inicio segunda parte»**.
2. Bloquea la pantalla del dispositivo o cambia de pestaña durante 15–30 segundos y vuelve a la app.
3. El tiempo se calcula en tiempo real mediante `elapsedSec + (Date.now() - lastTickAt) / 1000`, por lo que recupera el minuto exacto sin deriva ni reinicios.
4. Usa **«pausa»**, **«reanuda»**, **«fin parte»** (consolida `elapsedSec` y prepara la siguiente parte) y **«resultado»** para confirmar `score: { team, rival }`.

## Cómo probar los comandos de voz (`es-ES`)
Pulsa el botón **`Mic`** (push-to-talk, sin escucha continua) y pronuncia cualquiera de estas intenciones (también puedes probarlas sin micrófono desde DevTools con `window.__terrassaVoice('...')`):

- **Esquemas**: «esquema rival 3-3», «nuestro esquema 1-2-3», «esquema 2-3-1».
- **Cronómetro / Partido**: «inicio primera parte», «empieza la segunda», «pitido inicial», «fin parte», «descanso», «pausa», «reanuda», «minuto».
- **Consultas (prioridad alta)**: «resultado», «cómo vamos», «léeme notas», «chuleta», «quién falta», «cambios listos», «repite», «calla».
- **Pizarra y vistas**: «modo explicación», «salir explicación», «paso siguiente», «paso anterior», «oculta rival», «muestra rival», «limpiar flechas», «deshacer», «peligro dorsal 7», «quita peligro dorsal 7», «fase salida», «fase balón parado», «nota: vigilar segundo palo».
- **Acciones críticas (con chip Deshacer)**: «gol nuestro», «gol rival», «anula gol», «tarjeta azul dorsal 3», «lesión dorsal 4».

El selector rápido de voz en la barra superior permite alternar **`Voz: Off / Alertas / Todo`** y en Configuración → *Datos y PWA* (o menú móvil `Más`) puedes activar **Silenciar alertas en Modo Explicación** manteniendo operativas las consultas bajo demanda.
