/**
 * z-47: Mini-guía visual de gestos en 3 tarjetas (Terrassa F7 Pro v2.13).
 * - Se muestra 1 sola vez al entrar por primera vez (persistido en IndexedDB `uxPrefs.gestureGuideSeen`)
 *   y se puede reabrir en cualquier momento desde `?` (Ayuda) o desde Ajustes.
 * - Incluye acceso directo al toggle «Mostrar texto en paneles laterales».
 */

import { icon } from '../hud/icons.js';

export const GESTURE_GUIDE_CARDS = [
  {
    id: 'edges',
    badge: '1 / 3 · PANELES OCULTOS',
    title: 'Desliza desde los bordes',
    body: 'El campo ocupa el 100 % del ancho. Desliza desde el borde izquierdo para dibujo, notas y fases, o desde el borde derecho para Asistente, Jugadas, Jugadores y Ajustes (o toca el tirador discreto).',
    tip: 'Si prefieres leer el nombre de cada herramienta, activa las etiquetas aquí abajo.',
    svg: `
      <svg viewBox="0 0 220 96" class="guide-svg" aria-hidden="true">
        <rect x="14" y="8" width="192" height="80" rx="10" fill="#185225" stroke="rgba(255,255,255,0.28)" stroke-width="1.5"/>
        <line x1="14" y1="48" x2="206" y2="48" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>
        <circle cx="110" cy="48" r="14" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>
        <rect x="14" y="26" width="8" height="44" rx="4" fill="#facc15"/>
        <path d="M28 48 H56 M48 41 L56 48 L48 55" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="198" y="26" width="8" height="44" rx="4" fill="#38bdf8"/>
        <path d="M192 48 H164 M172 41 L164 48 L172 55" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `,
  },
  {
    id: 'doubletap',
    badge: '2 / 3 · DOBLE PULSO EN FICHAS',
    title: 'Doble toque para acciones rápidas',
    body: 'Tocar o arrastrar mueve cualquier ficha sin interrupciones. Haz doble pulso sobre un titular para anotar Gol, meter el relevo recomendado, permutar posición o marcar tarjetas; sobre un rival para marcar Peligro.',
    tip: 'Las fichas propias y rivales están aisladas: nunca se cruzan tarjetas ni estados.',
    svg: `
      <svg viewBox="0 0 220 96" class="guide-svg" aria-hidden="true">
        <rect x="14" y="8" width="192" height="80" rx="10" fill="#185225" stroke="rgba(255,255,255,0.28)" stroke-width="1.5"/>
        <circle cx="72" cy="54" r="24" fill="none" stroke="#facc15" stroke-width="1.8" stroke-dasharray="4 3" opacity="0.8"/>
        <circle cx="72" cy="54" r="15" fill="#d91b24" stroke="#fff" stroke-width="2"/>
        <text x="72" y="58" text-anchor="middle" fill="#fff" font-size="11" font-weight="800" font-family="sans-serif">DC</text>
        <rect x="104" y="22" width="90" height="54" rx="8" fill="#0f172a" stroke="#facc15" stroke-width="1.4"/>
        <rect x="111" y="30" width="34" height="15" rx="6" fill="rgba(34,197,94,0.32)" stroke="#4ade80" stroke-width="1"/>
        <text x="128" y="40" text-anchor="middle" fill="#dcfce7" font-size="8.5" font-weight="800" font-family="sans-serif">Gol</text>
        <rect x="149" y="30" width="38" height="15" rx="6" fill="rgba(250,204,21,0.25)" stroke="#facc15" stroke-width="1"/>
        <text x="168" y="40" text-anchor="middle" fill="#fef08a" font-size="8.5" font-weight="800" font-family="sans-serif">Relevo</text>
        <rect x="111" y="51" width="76" height="16" rx="6" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="1"/>
        <text x="149" y="62" text-anchor="middle" fill="#bae6fd" font-size="8.5" font-weight="800" font-family="sans-serif">⇄ Permutar</text>
      </svg>
    `,
  },
  {
    id: 'benchdrag',
    badge: '3 / 3 · BANQUILLO INTELIGENTE',
    title: 'Arrastra del banquillo al jugador',
    body: 'Los suplentes se ordenan automáticamente mostrando primero a quienes necesitan minutos (0/2p). Arrastra cualquier suplente hacia arriba y suéltalo sobre un titular para hacer el cambio al instante.',
    tip: 'También funciona el toque clásico (suplente → titular) y el botón Deshacer siempre queda a 1 toque.',
    svg: `
      <svg viewBox="0 0 220 96" class="guide-svg" aria-hidden="true">
        <rect x="14" y="8" width="192" height="58" rx="10" fill="#185225" stroke="rgba(255,255,255,0.28)" stroke-width="1.5"/>
        <circle cx="110" cy="30" r="14" fill="#d91b24" stroke="#4ade80" stroke-width="2.6"/>
        <text x="110" y="34" text-anchor="middle" fill="#fff" font-size="10" font-weight="800" font-family="sans-serif">EI</text>
        <path d="M110 72 V48 M103 55 L110 48 L117 55" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="52" y="70" width="116" height="22" rx="11" fill="#0f172a" stroke="#facc15" stroke-width="1.5"/>
        <circle cx="65" cy="81" r="7.5" fill="#d91b24" stroke="#fff" stroke-width="1.2"/>
        <text x="65" y="84" text-anchor="middle" fill="#fff" font-size="8" font-weight="800" font-family="sans-serif">11</text>
        <text x="104" y="84" text-anchor="middle" fill="#f8fafc" font-size="9.5" font-weight="700" font-family="sans-serif">Suplente</text>
        <rect x="136" y="74" width="26" height="14" rx="7" fill="#facc15"/>
        <text x="149" y="84" text-anchor="middle" fill="#1c1917" font-size="8" font-weight="800" font-family="sans-serif">0/2p</text>
      </svg>
    `,
  },
];

export function renderGestureGuideModal(container, store) {
  if (!container) return;
  const { ui } = store.state;
  if (!ui.gestureGuideOpen) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const step = Math.max(0, Math.min(GESTURE_GUIDE_CARDS.length - 1, Number(ui.gestureGuideStep) || 0));
  const card = GESTURE_GUIDE_CARDS[step];
  const isFirst = step === 0;
  const isLast = step === GESTURE_GUIDE_CARDS.length - 1;
  const showLabels = Boolean(ui.showRailLabels);

  const dotsHtml = GESTURE_GUIDE_CARDS.map(
    (c, idx) => `
      <button
        type="button"
        class="guide-dot ${idx === step ? 'is-active' : ''}"
        data-action="guide:step:${idx}"
        aria-label="Tarjeta ${idx + 1}: ${c.title}"
        aria-current="${idx === step ? 'step' : 'false'}"
      ></button>
    `
  ).join('');

  container.hidden = false;
  container.innerHTML = `
    <div class="guide-backdrop" data-action="guide:close"></div>
    <section class="guide-sheet" role="dialog" aria-modal="true" aria-label="Guía rápida de gestos">
      <header class="guide-head">
        <span class="guide-badge">${card.badge}</span>
        <button type="button" class="icon-btn-sm" data-action="guide:close" aria-label="Cerrar guía">${icon('close', 'hud-ico-sm')}</button>
      </header>

      <div class="guide-body">
        <div class="guide-art">${card.svg}</div>
        <h2 class="guide-title">${card.title}</h2>
        <p class="guide-text">${card.body}</p>
        <p class="guide-tip">${card.tip}</p>

        ${
          step === 0
            ? `<label class="cfg-switch guide-labels-toggle">
                 <input type="checkbox" data-ux-rail-labels ${showLabels ? 'checked' : ''} />
                 <span>Mostrar texto junto a los iconos en paneles laterales</span>
               </label>`
            : ''
        }
      </div>

      <div class="guide-dots" role="tablist" aria-label="Tarjetas de guía">${dotsHtml}</div>

      <footer class="guide-foot">
        ${
          isFirst
            ? `<button type="button" class="btn-secondary" data-action="guide:close">Omitir</button>`
            : `<button type="button" class="btn-secondary" data-action="guide:step:${step - 1}">← Anterior</button>`
        }
        ${
          isLast
            ? `<button type="button" class="btn-primary" data-action="guide:close">${icon('check', 'hud-ico-xs')}<span>¡Entendido!</span></button>`
            : `<button type="button" class="btn-primary" data-action="guide:step:${step + 1}"><span>Siguiente →</span></button>`
        }
      </footer>
    </section>
  `;
}
