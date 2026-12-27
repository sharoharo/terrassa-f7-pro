# Terrassa F7 Pro — Sideline Tablet v2.1 (PWA)

Pizarra táctica y asistente de banquillo **100 % offline-first** para Fútbol 7 (F7), diseñada para tablet y móvil en **orientación vertical permanente** (`100dvh`, Canvas-First).

- **Abrir en tablet / móvil (GitHub Pages)**: https://sharoharo.github.io/terrassa-f7-pro/terrassa-f7-pro-v2/
- **Documentación detallada y pruebas de voz/cronómetro**: [`terrassa-f7-pro-v2/README.md`](./terrassa-f7-pro-v2/README.md)

## Qué hace la aplicación
- **Pizarra Canvas-First en 6 pantallas**: `Pizarra táctica (P)`, `PARTE 1–4` y `Configuración (⚙)`.
- **Trazos vectoriales editables por nodos**: líneas, curvas, discontinuas y trazo libre con nodos arrastrables (`inicio`, `control`, `fin`), popover contextual (`color`, `grosor`, `invertir`, `duplicar`, `eliminar`) e historial `Deshacer / Rehacer`.
- **Lectura rápida del rival**: selector de dibujo rival (`3-3`, `2-3-1`, `3-2-1`, `2-2-2`, `1-2-3`, `Libre`), estilo/bloque y marcas de **`Peligro`** con tags (`Velocidad`, `Gol`, `1v1`, `Balón parado`).
- **Normativa F7 parametrizable**: perfiles (`Liga F7`, `Torneo`, `Amistoso`, `Personalizado`), cambios programados al descanso (`PARTE 1–3`) vs en vivo (`PARTE 4`), avisos no bloqueantes y flujo rápido de **Tarjeta azul** con sugerencia de relevo en 1 toque.
- **3 motores puros**:
  - `lineupEngine.js`: autogeneración de las 4 partes según matriz de aptitudes, rasgos y equidad.
  - `strategyEngine.js`: píldora explicable con botón `Aplicar a pizarra`.
  - `playbookEngine.js`: biblioteca de jugadas/ABP adaptada al instante a los 7 titulares en el campo.
- **Persistencia Local-First**: IndexedDB (`storageAdapter.js`) con entidades preparadas para Supabase (`id`, `team_id`, `updated_at`), exportación/importación JSON y exportación PNG 2×.

## Novedades en `v2.1`
- **Orientación vertical permanente** en móvil, tablet y escritorio (sin rotación automática).
- **Modo Explicación** con candado táctil anti-arrastre, alto contraste visual sin mutar estado y **barra inferior única del entrenador** (notas colapsables `📝`, `Anterior`, `Paso X/Y`, `Siguiente`, `Bloquear/Desbloquear`, `Mic` y `Salir`).
- **Cronómetro y marcador robustos** (`score` y `clock` en `store.js`) calculados en tiempo real con `elapsedSec + (Date.now() - lastTickAt) / 1000`.
- **Asistente y comandos de voz offline (`es-ES`)**: `voiceCoach.js` (cola con prioridad, *cooldown* anti-spam y modo `Off / Alertas / Todo`) + `voiceCommands.js` (push-to-talk con `Mic` y pausa automática mientras habla la app).
