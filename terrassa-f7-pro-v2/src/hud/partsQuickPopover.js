/**
 * z-45: Popover/modal compacto de Vista rápida de partes en 1 toque — Terrassa F7 Pro v2.26.
 *  - Adaptado dinámicamente a `periodCount` (`1..4`).
 *  - Muestra cada parte con su duración, estado (`Completada` / `Activa` / `Pendiente`) y los 7 titulares asignados.
 *  - Muestra de un vistazo el cumplimiento de mínimos por jugador (`2/2p`) y la chuleta rápida de cambios/permutas
 *    de la siguiente parte (con enlaces directos a `Extracto P1–PN` y `Matriz`).
 *  - Cierra con toque fuera (backdrop), tecla `Escape` o botón de cierre SIN alterar reloj ni alineación en vivo.
 */

import { buildHalfTimeBriefing } from '../services/matchAutomations.js';
import { computeMatchProgressState } from './matchProgressBar.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function statusInfo(segStatus) {
  if (segStatus === 'completed') return { label: 'Completada', cls: 'is-done' };
  if (segStatus === 'running' || segStatus === 'paused' || segStatus === 'overtime') {
    return { label: segStatus === 'running' ? 'Activa · en juego' : segStatus === 'overtime' ? 'Activa · fin' : 'Activa', cls: 'is-active' };
  }
  return { label: 'Pendiente', cls: 'is-pending' };
}

/**
 * Construye los datos estructurados del popover rápido de partes (puro, testeable).
 */
export function buildPartsQuickData(store) {
  const { state } = store;
  const { match } = state;
  const prog = computeMatchProgressState(store);
  const periodCount = prog.periodCount;
  const durationSec = prog.durationSec;
  const players = Array.isArray(match.players) ? match.players : [];
  const byId = new Map(players.map((p) => [p.id, p]));
  const rules = match.competitionRules || { minPeriodsPerPlayer: 2 };
  const minReq = Math.min(periodCount, Math.max(0, Number(rules.minPeriodsPerPlayer ?? 2)));
  const strictNorm = rules.strictNormative !== false && match.strictNormative !== false;

  const parts = prog.segments.map((seg) => {
    const part = match.parts?.[seg.partId];
    const st = statusInfo(seg.status);
    const starters = (part?.homeTokens || []).map((tok) => {
      const pl = tok.playerId ? byId.get(tok.playerId) : null;
      return {
        slot: tok.slot || '',
        playerId: pl?.id || null,
        dorsal: pl?.dorsal ?? pl?.number ?? null,
        name: pl?.name || 'Libre',
      };
    });
    const isCurrent = seg.period === prog.activePeriod && !prog.isFin;
    const durationLabel = isCurrent
      ? `${fmtDur(Math.min(prog.elapsedSec, durationSec))} / ${fmtDur(durationSec)}`
      : fmtDur(durationSec);

    return {
      partId: seg.partId,
      period: seg.period,
      label: `PARTE ${seg.period}`,
      formationId: part?.formationId || '3-3',
      status: seg.status,
      statusLabel: st.label,
      statusCls: st.cls,
      isCurrent,
      durationSec,
      durationLabel,
      starters,
      pendingSubsCount: part?.pendingSubs?.length || 0,
    };
  });

  // Cumplimiento de mínimos por jugador (ej. 2/2p)
  const minSummary = players.map((p) => {
    const stats = store.getPlayerMatchStats
      ? store.getPlayerMatchStats(p.id)
      : { partsCount: 0, minReq, meetsMin: true };
    const blocked = p.available === false || p.status === 'injured' || p.status === 'red_card';
    const meetsMin = !strictNorm || blocked || (stats.partsCount >= minReq);
    return {
      playerId: p.id,
      dorsal: p.dorsal ?? p.number ?? null,
      name: p.name,
      partsCount: stats.partsCount || 0,
      minReq,
      badgeText: minReq > 0 ? `${stats.partsCount || 0}/${minReq}p` : `${stats.partsCount || 0}p`,
      meetsMin,
      blocked,
    };
  });

  // Chuleta rápida de cambios y permutas de la siguiente parte
  const hasNextPart = prog.activePeriod < periodCount;
  const fromPeriod = prog.activePeriod;
  const nextPeriod = hasNextPart ? fromPeriod + 1 : fromPeriod;
  let nextCheatSheet = null;

  if (hasNextPart) {
    const briefing = buildHalfTimeBriefing({
      match,
      fromPeriod,
      nextPeriod,
      playbook: state.playbook || [],
    });
    // Detectar permutas de posición entre jugadores que continúan en campo
    const fromPart = match.parts?.[`part${fromPeriod}`];
    const nextPart = match.parts?.[`part${nextPeriod}`];
    const fromSlotByPlayer = new Map();
    (fromPart?.homeTokens || []).forEach((t) => {
      if (t.playerId) fromSlotByPlayer.set(t.playerId, t.slot);
    });
    const swaps = [];
    (nextPart?.homeTokens || []).forEach((t) => {
      if (!t.playerId) return;
      const prevSlot = fromSlotByPlayer.get(t.playerId);
      if (prevSlot && prevSlot !== t.slot) {
        const pl = byId.get(t.playerId);
        swaps.push({
          playerId: t.playerId,
          dorsal: pl?.dorsal ?? pl?.number ?? null,
          name: pl?.name || '—',
          fromSlot: prevSlot,
          toSlot: t.slot,
        });
      }
    });

    nextCheatSheet = {
      fromPeriod,
      nextPeriod,
      nextPartId: `part${nextPeriod}`,
      entering: briefing?.entering || [],
      leaving: briefing?.leaving || [],
      swaps,
      pendingSubsCount: briefing?.pendingSubsCount || 0,
    };
  }

  return {
    periodCount,
    activePeriod: prog.activePeriod,
    durationSec,
    durationLabel: fmtDur(durationSec),
    minReq,
    strictNorm,
    parts,
    minSummary,
    nextCheatSheet,
  };
}

export function renderPartsQuickPopover(container, store) {
  if (!container) return;
  if (!store.state.ui.partsQuickOpen || store.isTrainingMode?.()) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const data = buildPartsQuickData(store);
  const rangeLabel = data.periodCount === 1 ? 'Parte 1' : `Partes 1–${data.periodCount}`;

  const partsHtml = data.parts
    .map((p) => {
      const startersHtml = p.starters
        .map((st) => `
          <span class="pq-starter ${!st.playerId ? 'is-empty' : ''}">
            <em>${escapeHtml(st.slot)}</em>
            ${st.dorsal != null ? `<b>#${st.dorsal}</b>` : ''}
            <span>${escapeHtml(st.name)}</span>
          </span>
        `)
        .join('');
      return `
        <article class="pq-part-card ${p.statusCls}" data-pq-part="${p.partId}">
          <div class="pq-part-head">
            <div class="pq-part-id">
              <strong>${escapeHtml(p.label)}</strong>
              <span class="pq-form">${escapeHtml(p.formationId)}</span>
              <span class="pq-dur">${escapeHtml(p.durationLabel)}</span>
            </div>
            <span class="pq-status ${p.statusCls}">${escapeHtml(p.statusLabel)}</span>
          </div>
          <div class="pq-starters-grid">${startersHtml}</div>
        </article>
      `;
    })
    .join('');

  const minHtml = data.minSummary
    .map((pl) => `
      <span class="pq-min-chip ${pl.blocked ? 'is-blocked' : pl.meetsMin ? 'is-ok' : 'is-warn'}" title="${escapeHtml(pl.name)}: ${pl.partsCount} de mín. ${pl.minReq} partes">
        <b>#${pl.dorsal ?? '?'}</b> ${escapeHtml(pl.name)} <em>${escapeHtml(pl.badgeText)}</em>
      </span>
    `)
    .join('');

  let cheatHtml = '';
  if (data.nextCheatSheet) {
    const cs = data.nextCheatSheet;
    const entTxt = cs.entering.length
      ? cs.entering.map((e) => `#${e.dorsal} ${escapeHtml(e.name)} (${escapeHtml(e.slot)})`).join(', ')
      : 'Sin cambios';
    const salTxt = cs.leaving.length
      ? cs.leaving.map((l) => `#${l.dorsal} ${escapeHtml(l.name)}`).join(', ')
      : '—';
    const swapsTxt = cs.swaps.length
      ? cs.swaps.map((sw) => `#${sw.dorsal} ${escapeHtml(sw.name)} ${escapeHtml(sw.fromSlot)}→${escapeHtml(sw.toSlot)}`).join(' · ')
      : '';
    cheatHtml = `
      <section class="pq-next-cheat" aria-label="Chuleta de cambios siguiente parte">
        <div class="pq-next-head">
          <strong>Chuleta P${cs.fromPeriod} → P${cs.nextPeriod}</strong>
          <div class="pq-next-links">
            <button type="button" class="pq-link-btn" data-action="locker:open">
              ${icon('present', 'hud-ico-2xs')}<span>Charla vestuario</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="training:open">
              ${icon('cone', 'hud-ico-2xs')}<span>Entreno</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="drawer:callup">
              ${icon('squad', 'hud-ico-2xs')}<span>Convocatoria</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="partsQuick:openOverview">
              ${icon('plan', 'hud-ico-2xs')}<span>Extracto P1–P${data.periodCount}</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="partsQuick:openLineup">
              ${icon('grid', 'hud-ico-2xs')}<span>Matriz</span>
            </button>
          </div>
        </div>
        <div class="pq-cheat-rows">
          <div class="pq-cheat-line"><span class="pq-tag is-in">Entran</span><span>${entTxt}</span></div>
          ${cs.leaving.length ? `<div class="pq-cheat-line"><span class="pq-tag is-out">Salen</span><span>${salTxt}</span></div>` : ''}
          ${swapsTxt ? `<div class="pq-cheat-line"><span class="pq-tag is-swap">Permutas</span><span>${swapsTxt}</span></div>` : ''}
        </div>
      </section>
    `;
  } else {
    cheatHtml = `
      <section class="pq-next-cheat" aria-label="Accesos rápidos de partes">
        <div class="pq-next-head">
          <strong>Última parte activa (P${data.activePeriod})</strong>
          <div class="pq-next-links">
            <button type="button" class="pq-link-btn" data-action="locker:open">
              ${icon('present', 'hud-ico-2xs')}<span>Charla vestuario</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="training:open">
              ${icon('cone', 'hud-ico-2xs')}<span>Entreno</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="drawer:callup">
              ${icon('squad', 'hud-ico-2xs')}<span>Convocatoria</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="partsQuick:openOverview">
              ${icon('plan', 'hud-ico-2xs')}<span>Extracto y cambios P${data.periodCount}</span>
            </button>
            <button type="button" class="pq-link-btn is-secondary" data-action="partsQuick:openLineup">
              ${icon('grid', 'hud-ico-2xs')}<span>Matriz</span>
            </button>
          </div>
        </div>
      </section>
    `;
  }

  const dupDorsals = store.getDuplicateDorsals ? store.getDuplicateDorsals() : [];
  const dupHtml = dupDorsals.length
    ? `
      <div class="pq-dup-warn" role="alert">
        ${icon('alert', 'hud-ico-xs')}
        <span>Dorsal duplicado: ${dupDorsals
          .map((d) => `#${d.dorsal} (${d.players.map((pl) => escapeHtml(pl.name)).join(' y ')})`)
          .join(' · ')}</span>
      </div>
    `
    : '';

  container.hidden = false;
  container.innerHTML = `
    <div class="pq-backdrop" data-action="partsQuick:close"></div>
    <section class="pq-dialog" role="dialog" aria-modal="true" aria-label="Vista rápida de partes">
      <header class="pq-head">
        <div class="pq-head-title">
          ${icon('layers', 'hud-ico-xs')}
          <h3>Vista rápida · ${escapeHtml(rangeLabel)}</h3>
          <span class="pq-head-meta">${data.periodCount}×${escapeHtml(data.durationLabel)} · mín. ${data.minReq}p</span>
        </div>
        <button type="button" class="icon-btn-sm" data-action="partsQuick:close" aria-label="Cerrar vista rápida de partes" title="Cerrar (Esc)">
          ${icon('close', 'hud-ico-sm')}
        </button>
      </header>

      <div class="pq-body">
        ${dupHtml}
        <div class="pq-parts-list">${partsHtml}</div>
        <section class="pq-mins-box" aria-label="Cumplimiento de mínimos por jugador">
          <span class="pq-section-lbl">MÍNIMOS POR JUGADOR (${data.minReq}p)</span>
          <div class="pq-mins-row">${minHtml}</div>
        </section>
        ${cheatHtml}
      </div>
    </section>
  `;
}
