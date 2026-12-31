/**
 * Pantalla 6: Configuración / Ajustes (⚙) — Terrassa F7 Pro v2.4:
 *   - data:     Nuevo Partido (Reset), Test 4×90 s, presets duración, autoPause/preEndWarning,
 *               Cerrar y archivar partido, Telemetría (TRR/TAR/TTD/NCR/VSR/IIT), Voz y JSON
 *   - history:  Histórico de actas compactas (Oficiales vs Todos incl. TEST)
 *   - scouting: Rival (nombre, esquema, tags peligro, JSON ligero)
 *   - rules:    Perfiles de normativa F7 + Tarjeta azul + pesos del motor
 *   - squad:    Plantilla persistente y matriz de aptitudes (1–10)
 *   - sync:     Sincronización nube opcional (Supabase Auth + RLS + JSONB)
 */

import {
  APP_VERSION,
  CHANGES_MODES,
  COMPETITION_PROFILES,
  F7_POSITIONS,
  F7_POSITION_LABELS,
  MATCH_FORMAT_PRESETS,
  PERIOD_DURATION_PRESETS,
  PLAYER_STATUS_META,
  RIVAL_FORMATION_IDS,
} from '../data/defaults.js';
import { listSpanishVoices } from '../services/voiceCoach.js';
import { formatDurationShort } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

export function renderConfigView(container, store) {
  const { state } = store;
  const open = state.mode === 'config';
  container.hidden = !open;
  if (!open) {
    container.innerHTML = '';
    return;
  }

  const tab = state.ui.configTab || 'data';
  const { match } = state;
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const durShort = formatDurationShort(store.getPeriodDurationSec());

  let body = '';
  if (tab === 'rules') body = buildRulesTab(store);
  else if (tab === 'squad') body = buildSquadTab(store);
  else if (tab === 'scouting') body = buildScoutingTab(store);
  else if (tab === 'history') body = buildHistoryTab(store);
  else if (tab === 'sync') body = buildSyncTab(store);
  else body = buildDataTab(store);

  const durShortRaw = formatDurationShort(store.getPeriodDurationSec());
  const durSpaced = durShortRaw.replace(/(\d)(m|s)$/i, '$1 $2');
  const activePartNum = state.previousMode?.startsWith('part')
    ? state.previousMode.replace('part', '')
    : Math.max(1, Number(match.clock?.period) || 1);

  container.innerHTML = `
    <div class="cfg-backdrop" data-action="config:close"></div>
    <section class="cfg-sheet" role="document" aria-label="Configuración Terrassa F7 Pro">
      <header class="cfg-head">
        <div class="cfg-head-copy">
          <h1>Ajustes · ${escapeHtml(match.homeName)} vs ${escapeHtml(match.rival.name)}</h1>
          <p class="cfg-subtitle">Terrassa F7 Pro <strong>${APP_VERSION}</strong> · <span class="badge-part-sync">PARTE ${activePartNum}</span> · <span>${periodCount}×${durSpaced}</span>${match.testMode ? ` · <span class="badge-test">MODO TEST ${periodCount}×${durSpaced}</span>` : ''} · Offline-first (IndexedDB v2)</p>
        </div>
        <button type="button" class="btn-secondary" data-action="config:close">${icon('close', 'hud-ico-sm')}<span>Volver</span></button>
      </header>
      <nav class="cfg-tabs" role="tablist">
        <button type="button" class="cfg-tab ${tab === 'data' ? 'is-active' : ''}" data-action="config:tab:data">Partido / Test</button>
        <button type="button" class="cfg-tab ${tab === 'history' ? 'is-active' : ''}" data-action="config:tab:history">Histórico (${(state.matchHistory || []).length})</button>
        <button type="button" class="cfg-tab ${tab === 'scouting' ? 'is-active' : ''}" data-action="config:tab:scouting">Rival y JSON</button>
        <button type="button" class="cfg-tab ${tab === 'rules' ? 'is-active' : ''}" data-action="config:tab:rules">Normativa F7</button>
        <button type="button" class="cfg-tab ${tab === 'squad' ? 'is-active' : ''}" data-action="config:tab:squad">Plantilla</button>
        <button type="button" class="cfg-tab ${tab === 'sync' ? 'is-active' : ''}" data-action="config:tab:sync">Sync Nube</button>
      </nav>
      <div class="cfg-body">${body}</div>
    </section>
  `;
}

function buildMatchFormatCard(store) {
  const { match } = store.state;
  const rules = match.competitionRules || {};
  const activePresetId = match.formatPresetId || rules.id || 'liga_f7';
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const durationSec = store.getPeriodDurationSec();
  const minReq = Math.min(periodCount, Math.max(0, Number(rules.minPeriodsPerPlayer ?? 2)));
  const changesMode = match.changesMode || rules.changesMode || 'normativa';
  const blueLocks = match.blueCardLocksRest !== undefined
    ? Boolean(match.blueCardLocksRest)
    : rules.blueCard?.locksRestOfMatch !== false;
  const strictNorm = match.strictNormative !== false && rules.strictNormative !== false;
  const isTest = Boolean(match.testMode);

  const presetBtns = MATCH_FORMAT_PRESETS.map(
    (p) => `
      <button
        type="button"
        class="chip-btn format-preset-btn ${activePresetId === p.id ? 'is-active' : ''}"
        data-action="format:preset:${p.id}"
        title="${escapeHtml(p.desc)}"
      >
        <strong>${escapeHtml(p.name)}</strong>
      </button>
    `
  ).join('');

  const periodBtns = [1, 2, 3, 4]
    .map(
      (n) => `
      <button
        type="button"
        class="chip-btn sm-chip ${periodCount === n ? 'is-active' : ''}"
        data-action="format:periods:${n}"
        aria-pressed="${periodCount === n}"
      >${n} ${n === 1 ? 'parte' : 'partes'}</button>
    `
    )
    .join('');

  const minChoices = [0, 1, 2, 3, 4].filter((n) => n <= periodCount);
  const minBtns = minChoices
    .map(
      (n) => `
      <button
        type="button"
        class="chip-btn sm-chip ${minReq === n ? 'is-active' : ''}"
        data-action="format:minPeriods:${n}"
        aria-pressed="${minReq === n}"
      >${n === 0 ? '0 (libre)' : `${n}p`}</button>
    `
    )
    .join('');

  const changesBtns = CHANGES_MODES.map(
    (cm) => `
      <button
        type="button"
        class="chip-btn sm-chip ${changesMode === cm.id ? 'is-active' : ''}"
        data-action="format:changes:${cm.id}"
        title="${escapeHtml(cm.desc)}"
        aria-pressed="${changesMode === cm.id}"
      >${escapeHtml(cm.label)}</button>
    `
  ).join('');

  const activePreset = MATCH_FORMAT_PRESETS.find((p) => p.id === activePresetId);

  return `
    <div class="cfg-card cfg-format-card">
      <h2>Formato de partido</h2>
      <p class="muted-xs">Elige un preset editable o sobrescribe cualquier parámetro sin perder el estado actual.</p>
      <div class="chip-row" role="group" aria-label="Formato de partido">${presetBtns}</div>
      ${activePreset ? `<p class="muted-xs" style="margin:-2px 0 4px;">${escapeHtml(activePreset.desc)}</p>` : ''}

      <div class="cfg-format-group">
        <span class="pill-tag">PARTES DEL PARTIDO</span>
        <div class="chip-row" role="group" aria-label="Número de partes">${periodBtns}</div>
      </div>

      <div class="form-row-2">
        <div class="cfg-format-group">
          <span class="pill-tag">MÍN. PARTES / JUGADOR</span>
          <div class="chip-row" role="group" aria-label="Mínimo de partes por jugador">${minBtns}</div>
        </div>
        <label class="cfg-field">
          <span>Duración libre (segundos)</span>
          <input type="number" min="10" max="3600" step="10" data-format-duration-sec value="${durationSec}" />
        </label>
      </div>

      <div class="cfg-format-group">
        <span class="pill-tag">MODO DE CAMBIOS</span>
        <div class="chip-row" role="group" aria-label="Modo de cambios">${changesBtns}</div>
      </div>

      <div class="chip-row" aria-label="Duración rápida por parte">
        ${PERIOD_DURATION_PRESETS.map(
          (p) => `<button type="button" class="chip-btn sm-chip ${match.periodDurationSec === p.sec && Boolean(match.testMode) === p.testMode ? 'is-active' : ''}" data-action="clock:preset:${p.sec}:${p.testMode ? 1 : 0}" title="${escapeHtml(p.desc)}">${escapeHtml(p.label)}</button>`
        ).join('')}
      </div>

      <label class="cfg-switch">
        <input type="checkbox" data-format-blue-locks ${blueLocks ? 'checked' : ''} />
        <span>Tarjeta azul bloquea el resto del partido</span>
      </label>
      <label class="cfg-switch">
        <input type="checkbox" data-format-strict-normative ${strictNorm ? 'checked' : ''} />
        <span>Normativa estricta (desactivar en amistosos para no penalizar NCR)</span>
      </label>
      <label class="cfg-switch">
        <input type="checkbox" data-format-test-mode ${isTest ? 'checked' : ''} />
        <span>Modo Test (etiqueta TEST y ventana rápida)</span>
      </label>
    </div>
  `;
}

function buildRulesTab(store) {
  const { match } = store.state;
  const rules = match.competitionRules;
  const w = match.lineupWeights;
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const changesMode = match.changesMode || rules.changesMode || 'normativa';
  const blueLocks = match.blueCardLocksRest !== undefined
    ? Boolean(match.blueCardLocksRest)
    : rules.blueCard?.locksRestOfMatch !== false;
  const strictNorm = match.strictNormative !== false && rules.strictNormative !== false;
  const rangeLabel = periodCount === 1 ? 'Parte 1' : `Partes 1–${periodCount}`;

  const profileBtns = COMPETITION_PROFILES.map(
    (p) => `<button type="button" class="chip-btn ${rules.id === p.id ? 'is-active' : ''}" data-action="rules:profile:${p.id}">${p.name}</button>`
  ).join('');

  const periodBtns = [1, 2, 3, 4]
    .map(
      (n) => `<button type="button" class="chip-btn sm-chip ${periodCount === n ? 'is-active' : ''}" data-action="format:periods:${n}">${n}P</button>`
    )
    .join('');

  const changesBtns = CHANGES_MODES.map(
    (cm) => `<button type="button" class="chip-btn sm-chip ${changesMode === cm.id ? 'is-active' : ''}" data-action="format:changes:${cm.id}">${cm.label}</button>`
  ).join('');

  const subWinRows = Array.from({ length: periodCount }, (_, idx) => {
    const val = rules.subWindows?.[idx] || (idx === periodCount - 1 ? `live_${idx + 1}` : `break_${idx + 1}`);
    const isLive = String(val).startsWith('live');
    return `
      <label class="cfg-field">
        <span>Parte ${idx + 1}</span>
        <select data-rule-subwindow="${idx}">
          <option value="break_${idx + 1}" ${!isLive ? 'selected' : ''}>Cambios al descanso / ventana</option>
          <option value="live_${idx + 1}" ${isLive ? 'selected' : ''}>Cambios libres en vivo</option>
        </select>
      </label>
    `;
  }).join('');

  return `
    <div class="cfg-grid-2">
      <div class="cfg-card">
        <h2>Perfil de competición</h2>
        <div class="chip-row">${profileBtns}</div>
        <div class="form-row-2">
          <label class="cfg-field">
            <span>Nombre del perfil</span>
            <input type="text" data-rule-field="name" value="${escapeHtml(rules.name)}" />
          </label>
          <label class="cfg-field">
            <span>Mín. partes / jugador (0–${periodCount})</span>
            <input type="number" min="0" max="${periodCount}" data-rule-field="minPeriodsPerPlayer" value="${Math.min(periodCount, rules.minPeriodsPerPlayer)}" />
          </label>
        </div>
        <div class="form-row-2">
          <div class="cfg-format-group">
            <span class="pill-tag">N.º PARTES</span>
            <div class="chip-row">${periodBtns}</div>
          </div>
          <div class="cfg-format-group">
            <span class="pill-tag">CAMBIOS</span>
            <div class="chip-row">${changesBtns}</div>
          </div>
        </div>
        <label class="cfg-switch">
          <input type="checkbox" data-format-strict-normative ${strictNorm ? 'checked' : ''} />
          <span>Normativa estricta (evalúa NCR y avisos de mínimo)</span>
        </label>
        <div class="form-row-${Math.min(4, Math.max(1, periodCount))}">${subWinRows}</div>
      </div>

      <div class="cfg-card">
        <h2>Tarjeta azul y pesos del motor</h2>
        <label class="cfg-switch">
          <input type="checkbox" data-rule-blue="locksRestOfMatch" ${blueLocks ? 'checked' : ''} />
          <span>Tarjeta azul bloquea el resto del partido</span>
        </label>
        <label class="cfg-switch">
          <input type="checkbox" data-rule-blue="allowsReplacement" ${rules.blueCard.allowsReplacement ? 'checked' : ''} />
          <span>Permite reemplazo inmediato desde el banquillo</span>
        </label>
        <label class="cfg-switch">
          <input type="checkbox" data-rule-blue="countsAsPlayedCurrent" ${rules.blueCard.countsAsPlayedCurrent ? 'checked' : ''} />
          <span>Cuenta la parte actual como jugada</span>
        </label>
        <div class="form-row-3">
          <label class="cfg-field">
            <span>Peso Aptitud (${Math.round(w.aptitude * 100)}%)</span>
            <input type="range" min="0.1" max="0.8" step="0.05" data-weight="aptitude" value="${w.aptitude}" />
          </label>
          <label class="cfg-field">
            <span>Peso Equidad (${Math.round(w.fairness * 100)}%)</span>
            <input type="range" min="0.1" max="0.8" step="0.05" data-weight="fairness" value="${w.fairness}" />
          </label>
          <label class="cfg-field">
            <span>Peso Rasgos (${Math.round(w.traits * 100)}%)</span>
            <input type="range" min="0.0" max="0.6" step="0.05" data-weight="traits" value="${w.traits}" />
          </label>
        </div>
        <div class="form-row-2">
          <button type="button" class="btn-primary" data-action="lineup:autoAll">
            ${icon('sparkles', 'hud-ico-sm')}<span>Aplicar y autogenerar ${rangeLabel}</span>
          </button>
          <button type="button" class="btn-secondary" data-action="overview:open">
            ${icon('plan', 'hud-ico-sm')}<span>Extracto ${periodCount === 1 ? 'P1' : `P1–P${periodCount}`}</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

function buildSquadTab(store) {
  const slots = F7_POSITIONS;
  const { players, matrix } = store.state.match;

  const rows = players
    .map((p) => {
      const statusOpts = Object.entries(PLAYER_STATUS_META)
        .map(([k, m]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${m.short}</option>`)
        .join('');
      const cells = slots
        .map((sl) => `<td><input type="number" min="1" max="10" class="matrix-inp" data-matrix-player="${p.id}" data-matrix-slot="${sl}" value="${matrix[p.id]?.[sl] ?? 5}" /></td>`)
        .join('');

      return `
        <tr>
          <td class="td-player" title="${escapeHtml(p.fullName || p.name)}"><strong>#${p.dorsal ?? p.number}</strong> ${escapeHtml(p.name)}</td>
          <td><select data-player-status-cfg="${p.id}" class="status-sel">${statusOpts}</select></td>
          ${cells}
          <td><button type="button" class="icon-btn-xs" data-action="player:delete:${p.id}">${icon('trash', 'hud-ico-xs')}</button></td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="cfg-card">
      <div class="cfg-card-head-row">
        <h2>Matriz de aptitudes (1–10)</h2>
        <div class="chip-row">
          <button type="button" class="btn-primary sm-btn" data-action="players:applyOfficialProfiles" title="Sobrescribe posición 1.ª, secundarias en orden exacto y habilidades (1–5) sin modificar dorsales ni alias">${icon('sparkles', 'hud-ico-xs')}<span>Aplicar perfiles oficiales (mantener dorsales)</span></button>
          <button type="button" class="btn-secondary sm-btn" data-action="players:syncOfficial" title="Sincronizar plantilla oficial Terrassa FC S12C (web y acta)">${icon('refresh', 'hud-ico-xs')}<span>Sincronizar plantilla oficial</span></button>
          <button type="button" class="btn-secondary sm-btn" data-action="players:exportJson">${icon('download', 'hud-ico-xs')}<span>Exportar</span></button>
          <button type="button" class="btn-secondary sm-btn" data-action="players:copyJson">${icon('copy', 'hud-ico-xs')}<span>Copiar</span></button>
          <label class="btn-secondary sm-btn file-btn">
            ${icon('upload', 'hud-ico-xs')}<span>Importar</span>
            <input type="file" id="cfg-import-players" accept="application/json" hidden />
          </label>
        </div>
      </div>
      <p class="muted-xs">Guardada en <code>IndexedDB → players</code> (no se borra al resetear partido). Para editar habilidades 1–5, posiciones secundarias y <strong>alias de voz</strong>, abre <strong>Jugadores</strong> en el rail derecho.</p>
      <div class="matrix-scroll">
        <table class="matrix-table">
          <thead><tr><th>Jugador</th><th>Estado</th>${slots.map((s) => `<th title="${escapeHtml(F7_POSITION_LABELS[s] || s)}">${s}</th>`).join('')}<th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <form id="cfg-add-player-form" class="add-player-row">
        <input type="text" name="name" placeholder="Nuevo jugador" required maxlength="18" />
        <input type="number" name="number" placeholder="#" min="1" max="99" value="${players.length + 1}" />
        <select name="primarySlot">${slots.map((s) => `<option value="${s}">${s} — ${escapeHtml(F7_POSITION_LABELS[s] || s)}</option>`).join('')}</select>
        <button type="submit" class="btn-primary">${icon('plus', 'hud-ico-xs')}<span>Añadir</span></button>
      </form>
    </div>
  `;
}

function buildScoutingTab(store) {
  const { match } = store.state;
  const { rival } = match;
  const rivalFormOpts = RIVAL_FORMATION_IDS.map(
    (fid) => `<option value="${fid}" ${rival.formation === fid ? 'selected' : ''}>${fid === 'free' ? 'Libre' : fid}</option>`
  ).join('');

  return `
    <div class="cfg-grid-2">
      <div class="cfg-card">
        <h2>Datos del partido y objetivo</h2>
        <div class="form-row-2">
          <label class="cfg-field"><span>Local</span><input type="text" data-match-field="homeName" value="${escapeHtml(match.homeName)}" /></label>
          <label class="cfg-field"><span>Color local</span><input type="color" data-match-field="homeColor" value="${match.homeColor}" /></label>
        </div>
        <div class="form-row-2">
          <label class="cfg-field"><span>Competición</span><input type="text" data-match-field="competition" value="${escapeHtml(match.competition)}" /></label>
          <label class="cfg-field">
            <span>Objetivo clasificatorio</span>
            <select data-match-field="objective">
              <option value="win" ${match.objective === 'win' ? 'selected' : ''}>Ganar partido</option>
              <option value="draw_ok" ${match.objective === 'draw_ok' ? 'selected' : ''}>Asegurar empate / control</option>
              <option value="goal_diff" ${match.objective === 'goal_diff' ? 'selected' : ''}>Buscar golaverage</option>
              <option value="develop" ${match.objective === 'develop' ? 'selected' : ''}>Formativo / rotaciones</option>
            </select>
          </label>
        </div>
        <label class="cfg-field"><span>Premisas tácticas</span><textarea rows="3" data-match-field="premises">${escapeHtml(match.premises)}</textarea></label>
      </div>

      <div class="cfg-card">
        <h2>Scouting ligero del rival</h2>
        <div class="form-row-3">
          <label class="cfg-field"><span>Nombre rival</span><input type="text" data-rival-meta="name" value="${escapeHtml(rival.name)}" /></label>
          <label class="cfg-field"><span>Color</span><input type="color" data-rival-meta="color" value="${rival.color}" /></label>
          <label class="cfg-field"><span>Esquema</span><select data-rival-formation>${rivalFormOpts}</select></label>
        </div>
        <div class="form-row-3">
          <label class="cfg-field">
            <span>Bloque</span>
            <select data-rival-style-sel="block">
              <option value="high" ${rival.style.block === 'high' ? 'selected' : ''}>Alto</option>
              <option value="mid" ${rival.style.block === 'mid' ? 'selected' : ''}>Medio</option>
              <option value="low" ${rival.style.block === 'low' ? 'selected' : ''}>Bajo</option>
            </select>
          </label>
          <label class="cfg-field">
            <span>Salida</span>
            <select data-rival-style-sel="buildUp">
              <option value="short" ${rival.style.buildUp === 'short' ? 'selected' : ''}>Corto</option>
              <option value="direct" ${rival.style.buildUp === 'direct' ? 'selected' : ''}>Directa</option>
              <option value="wide" ${rival.style.buildUp === 'wide' ? 'selected' : ''}>Por fuera</option>
            </select>
          </label>
          <label class="cfg-field">
            <span>Transición</span>
            <select data-rival-style-sel="transitions">
              <option value="fast" ${rival.style.transitions === 'fast' ? 'selected' : ''}>Rápida</option>
              <option value="controlled" ${rival.style.transitions === 'controlled' ? 'selected' : ''}>Pausada</option>
            </select>
          </label>
        </div>
        <label class="cfg-switch">
          <input type="checkbox" data-rival-visible-cfg ${store.state.ui.rivalVisible ? 'checked' : ''} />
          <span>Mostrar fichas del rival sobre el campo (<code>rivalVisible</code>)</span>
        </label>
        <div class="chip-row">
          <button type="button" class="btn-secondary sm-btn" data-action="rival:exportJson">${icon('download', 'hud-ico-xs')}<span>Exportar</span></button>
          <button type="button" class="btn-secondary sm-btn" data-action="rival:copyJson">${icon('copy', 'hud-ico-xs')}<span>Copiar</span></button>
          <label class="btn-secondary sm-btn file-btn">
            ${icon('upload', 'hud-ico-xs')}<span>Importar</span>
            <input type="file" id="cfg-import-rival" accept="application/json" hidden />
          </label>
        </div>
      </div>
    </div>
  `;
}

function buildHistoryTab(store) {
  const includeTests = Boolean(store.state.historyIncludeTests);
  const items = store.getArchivedMatches({ includeTests });

  const listHtml = items.length
    ? items
        .map(
          (r) => `
          <article class="history-card ${r.isTestMatch ? 'is-test-arc' : ''}">
            <div class="history-top">
              <strong>${escapeHtml(r.homeName)} ${r.score.team}–${r.score.rival} ${escapeHtml(r.rivalName)}</strong>
              <span class="mini-tag ${r.isTestMatch ? 'is-inj' : 'is-live'}">${r.isTestMatch ? 'TEST' : 'OFICIAL'}</span>
              <button type="button" class="icon-btn-xs is-danger" data-action="history:delete:${r.id}" title="Eliminar acta">${icon('trash', 'hud-ico-xs')}</button>
            </div>
            <p class="muted-xs">${escapeHtml(r.date)} · ${formatDurationShort(r.periodDurationSec)}/parte · Parciales: ${r.periodScores.map((ps) => `${ps.home}-${ps.away}`).join(' | ')}</p>
            <p class="muted-xs">IIT <strong>${r.metrics.IIT}</strong> · TRR ${r.metrics.TRR}% · TAR ${r.metrics.TAR}% · Ruido ${r.metrics.noiseRate ?? 0}% · NCR ${r.metrics.NCR}% · VSR ${r.metrics.VSR}%</p>
          </article>
        `
        )
        .join('')
    : '<p class="muted-xs">No hay partidos archivados aún. Usa <strong>«Archivar acta»</strong> en la pestaña Partido / Test.</p>';

  return `
    <div class="cfg-card">
      <div class="cfg-card-head-row">
        <h2>Histórico de partidos archivados</h2>
        <label class="cfg-switch">
          <input type="checkbox" data-history-include-tests ${includeTests ? 'checked' : ''} />
          <span>Incluir partidos TEST</span>
        </label>
      </div>
      <div class="history-list">${listHtml}</div>
    </div>
  `;
}

function buildSyncTab(store) {
  const sc = store.state.syncConfig || {};
  return `
    <div class="cfg-card">
      <h2>Sincronización nube opcional — Supabase (Fase 2)</h2>
      <p class="muted-xs">100 % desactivada por defecto: la app funciona offline en IndexedDB. Para compartir plantilla, partidos y jugadas entre móvil y tablet, ejecuta <code>docs/supabase-schema.sql</code> en tu proyecto Supabase y pega tus claves públicas aquí.</p>
      <div class="form-row-2">
        <label class="cfg-field"><span>Supabase URL</span><input type="url" data-sync-field="url" placeholder="https://xyz.supabase.co" value="${escapeHtml(sc.url || '')}" /></label>
        <label class="cfg-field"><span>Team ID</span><input type="text" data-sync-field="teamId" value="${escapeHtml(sc.teamId || '')}" /></label>
      </div>
      <label class="cfg-field"><span>Anon Key (pública)</span><input type="text" data-sync-field="anonKey" placeholder="eyJ..." value="${escapeHtml(sc.anonKey || '')}" /></label>
      <label class="cfg-field"><span>Access Token (opcional si usas Auth RLS)</span><input type="password" data-sync-field="accessToken" placeholder="Bearer JWT..." value="${escapeHtml(sc.accessToken || '')}" /></label>
      <label class="cfg-switch">
        <input type="checkbox" data-sync-enabled ${sc.enabled ? 'checked' : ''} />
        <span>Activar sincronización con Supabase</span>
      </label>
      <div class="chip-row">
        <button type="button" class="btn-primary sm-btn" data-action="sync:pushAll">${icon('upload', 'hud-ico-xs')}<span>Subir todo</span></button>
        <button type="button" class="btn-secondary sm-btn" data-action="sync:pullPlayers">${icon('download', 'hud-ico-xs')}<span>Bajar plantilla</span></button>
      </div>
    </div>
  `;
}

function buildDataTab(store) {
  const { match, storageDriver } = store.state;
  const metrics = store.getTacticalMetrics();
  const keepRival = store.state.ui.keepRivalOnReset !== false;
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const minReq = Math.min(periodCount, Math.max(0, Number(match.competitionRules?.minPeriodsPerPlayer ?? 2)));
  const strictNorm = match.strictNormative !== false && match.competitionRules?.strictNormative !== false;

  return `
    <div class="cfg-grid-2">
      ${buildMatchFormatCard(store)}

      <div class="cfg-card">
        <h2>Nuevo Partido, Archivo y Test 90 s</h2>
        <button type="button" class="btn-primary full-w wiz-launch-btn" data-action="wizard:open">
          ${icon('play', 'hud-ico-sm')}<span>Preparar partido guiado (3 pasos)</span>
        </button>
        <p class="muted-xs">El reset limpia marcador, cronómetro, eventos, tarjetas, lesiones, flechas y telemetría, <strong>conservando la plantilla y el audio</strong>.</p>
        <label class="cfg-switch">
          <input type="checkbox" data-keep-rival-reset ${keepRival ? 'checked' : ''} />
          <span>Mantener rival actual al resetear</span>
        </label>
        <div class="form-row-2">
          <button type="button" class="btn-secondary" data-action="match:archive">${icon('bookmark', 'hud-ico-sm')}<span>Archivar acta</span></button>
          <button type="button" class="btn-primary" data-action="match:newReset">${icon('reset', 'hud-ico-sm')}<span>Nuevo Partido</span></button>
        </div>
        <button type="button" class="btn-secondary full-w is-test-trigger" data-action="match:loadTest90">
          ${icon('play', 'hud-ico-sm')}<span>Cargar Simulación (Test 4 × 90 s)</span>
        </button>
        <div class="form-row-2">
          <label class="cfg-switch">
            <input type="checkbox" data-clock-autopaused ${match.autoPauseOnPeriodEnd !== false ? 'checked' : ''} />
            <span>Auto-pausar al acabar parte</span>
          </label>
          <label class="cfg-field">
            <span>Pre-aviso (seg., 0=off)</span>
            <input type="number" min="0" max="60" data-clock-prewarn value="${match.preEndWarningSec ?? 15}" />
          </label>
        </div>
        <div class="cfg-ux-bar">
          <label class="cfg-switch">
            <input type="checkbox" data-ux-rail-labels ${store.state.ui.showRailLabels ? 'checked' : ''} />
            <span>Mostrar texto junto a los iconos en paneles laterales</span>
          </label>
          <button type="button" class="btn-secondary full-w" data-action="guide:open">
            ${icon('help', 'hud-ico-sm')}<span>Ver guía rápida de gestos (3 tarjetas)</span>
          </button>
        </div>
      </div>

      <div class="cfg-card">
        <h2>Telemetría táctica en vivo</h2>
        <div class="metrics-grid">
          <div class="metric-box"><strong>${metrics.IIT}</strong><span>IIT / 100</span></div>
          <div class="metric-box"><strong>${metrics.TRR}%</strong><span>TRR</span></div>
          <div class="metric-box"><strong>${metrics.TAR}%</strong><span>TAR</span></div>
          <div class="metric-box"><strong>${metrics.noiseRate}%</strong><span>Ruido</span></div>
          <div class="metric-box"><strong>${metrics.NCR}%</strong><span>${strictNorm ? 'NCR norm.' : 'NCR libre'}</span></div>
          <div class="metric-box"><strong>${metrics.VSR}%</strong><span>VSR voz</span></div>
          <div class="metric-box"><strong>${metrics.TTD}ms</strong><span>TTD</span></div>
        </div>
        <div class="telem-row" role="status">
          <span class="telem-item">Eventos: <strong>${metrics.totalEvents}</strong></span>
          <span class="telem-item">Aplicadas: <strong>${metrics.applied}</strong></span>
          <span class="telem-item">Descartadas: <strong>${metrics.dismissed}</strong></span>
          <span class="telem-item">Deshechas &lt;4s: <strong>${metrics.undone4s}</strong></span>
          <span class="telem-item">${strictNorm ? `Riesgo mín. ${minReq}p: <strong>${metrics.normativeAtRisk || 0}</strong>` : 'Normativa flexible (sin penalización NCR)'}</span>
        </div>
      </div>

      <div class="cfg-card">
        <h2>Asistente de voz (offline es-ES)</h2>
        <div class="chip-row">
          <button type="button" class="chip-btn ico-inline ${store.state.voice.mode === 'off' ? 'is-active' : ''}" data-action="voice:mode:off">${icon('volumeOff', 'hud-ico-2xs')}<span>Off</span></button>
          <button type="button" class="chip-btn ico-inline ${store.state.voice.mode === 'alerts' ? 'is-active' : ''}" data-action="voice:mode:alerts">${icon('alert', 'hud-ico-2xs')}<span>Alertas</span></button>
          <button type="button" class="chip-btn ico-inline ${store.state.voice.mode === 'all' ? 'is-active' : ''}" data-action="voice:mode:all">${icon('volume', 'hud-ico-2xs')}<span>Todo</span></button>
        </div>
        <label class="cfg-switch">
          <input type="checkbox" data-voice-mute-explain ${store.state.voice.muteInExplain ? 'checked' : ''} />
          <span>Silenciar alertas en Modo Explicación</span>
        </label>
        <label class="cfg-switch">
          <input type="checkbox" data-quarter-alerts ${store.state.voice.quarterAlertsEnabled !== false ? 'checked' : ''} />
          <span>Avisar cada ¼ de parte por voz (25% / 50% / 75% / final)</span>
        </label>
        <p class="muted-xs" style="margin:-4px 0 2px;">En ${formatDurationShort(store.getPeriodDurationSec())}: <code>${[1, 2, 3].map((q) => {
          const sec = Math.round((store.getPeriodDurationSec() * q) / 4);
          return sec >= 60 && sec % 60 === 0 ? `${sec / 60} min` : sec >= 60 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : `${sec}s`;
        }).join(' · ')} · final</code></p>
        <label class="cfg-switch">
          <input type="checkbox" data-p4-subwin-enabled ${match.p4SubWindowEnabled !== false ? 'checked' : ''} />
          <span>Ventana de cambios en última parte (Parte ${periodCount}, equilibrar minutos)</span>
        </label>
        <div class="chip-row" style="margin-top:2px;">
          ${[0.33, 0.5, 0.65].map((fr) => `<button type="button" class="chip-btn sm-chip ${Math.abs(Number(match.p4SubWindowFraction ?? 0.5) - fr) < 0.05 ? 'is-active' : ''}" data-action="p4win:frac:${fr}">${Math.round(fr * 100)}%</button>`).join('')}
        </div>
        <label class="cfg-field" style="margin-top:6px;">
          <span>Voz del asistente (dispositivo)</span>
          <select data-voice-uri>
            <option value="" ${!store.state.voice.voiceURI ? 'selected' : ''}>Automática (mejor voz natural en español)</option>
            ${listSpanishVoices()
              .map(
                (v) => `<option value="${escapeHtml(v.voiceURI)}" ${store.state.voice.voiceURI === v.voiceURI ? 'selected' : ''}>${escapeHtml(v.name)} (${v.lang} · ${v.tier})</option>`
              )
              .join('')}
          </select>
        </label>
        <div class="chip-row" style="margin-top:4px;">
          <button type="button" class="chip-btn sm-chip ${Math.abs((store.state.voice.voiceRate || 0.98) - 0.88) < 0.04 ? 'is-active' : ''}" data-action="voice:rate:0.88">Lenta</button>
          <button type="button" class="chip-btn sm-chip ${Math.abs((store.state.voice.voiceRate || 0.98) - 0.98) < 0.04 ? 'is-active' : ''}" data-action="voice:rate:0.98">Natural</button>
          <button type="button" class="chip-btn sm-chip ${Math.abs((store.state.voice.voiceRate || 0.98) - 1.1) < 0.04 ? 'is-active' : ''}" data-action="voice:rate:1.10">Ágil</button>
          <button type="button" class="btn-secondary sm-btn" data-action="voice:test">${icon('volume', 'hud-ico-xs')}<span>Probar</span></button>
        </div>
        <button type="button" class="btn-primary full-w" style="margin-top:6px;" data-action="training:open">
          ${icon('cone', 'hud-ico-sm')}<span>Abrir Modo Entrenamiento (46 ejercicios · 75m)</span>
        </button>
        <label class="cfg-switch" style="margin-top:6px;">
          <input type="checkbox" data-launch-pref-toggle ${store.state.ui.showLaunchPickerPref !== false ? 'checked' : ''} />
          <span>Preguntar Modo Partido / Entrenamiento al abrir la app</span>
        </label>
        <button type="button" class="btn-secondary full-w" style="margin-top:6px;" data-action="drawer:voiceHelp">
          ${icon('help', 'hud-ico-sm')}<span>Ayuda: Guía de gestos y comandos de voz</span>
        </button>
        <div class="chip-row" style="margin-top:6px;">
          <a class="btn-secondary sm-btn link-btn" href="./algoritmos.html" target="_blank" rel="noopener">${icon('cpu', 'hud-ico-xs')}<span>Algoritmos</span></a>
          <a class="btn-secondary sm-btn link-btn" href="./manual.html" target="_blank" rel="noopener">${icon('info', 'hud-ico-xs')}<span>Manual</span></a>
        </div>
      </div>

      <div class="cfg-card">
        <h2>Persistencia y Respaldo JSON</h2>
        <p class="muted-xs">Motor: <strong>${escapeHtml(storageDriver)}</strong> · Wake Lock activo con reloj en marcha.</p>
        <div class="code-meta">
          <div>match.id: <code>${escapeHtml(match.id)}</code></div>
          <div>formato: <code>${periodCount}×${formatDurationShort(store.getPeriodDurationSec())} · ${escapeHtml(match.changesMode || 'normativa')}${match.testMode ? ' (TEST)' : ''}</code></div>
        </div>
        <div class="chip-row">
          <button type="button" class="btn-secondary" data-action="data:exportJson">${icon('download', 'hud-ico-sm')}<span>Exportar todo</span></button>
          <label class="btn-secondary file-btn">
            ${icon('upload', 'hud-ico-sm')}<span>Importar todo</span>
            <input type="file" id="cfg-import-json" accept="application/json" hidden />
          </label>
        </div>
        <div class="danger-zone">
          <button type="button" class="btn-danger" data-action="data:resetAll">
            ${icon('trash', 'hud-ico-sm')}<span>Borrado total de fábrica</span>
          </button>
        </div>
      </div>
    </div>
  `;
}
