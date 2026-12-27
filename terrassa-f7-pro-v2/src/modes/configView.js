/**
 * Pantalla 6: Configuración (⚙) con 4 pestañas limpias:
 *   - rules:    Perfiles de normativa F7 (Liga F7, Torneo, Amistoso, Personalizado) + Tarjeta azul + pesos
 *   - squad:    Plantilla, estados de partido y matriz de aptitudes (1..10)
 *   - scouting: Datos del partido, objetivo clasificatorio y scouting base del rival
 *   - data:     IndexedDB status, Exportar/Importar JSON, preparado Supabase y reset
 */

import { APP_VERSION, COMPETITION_PROFILES, PERIOD_DURATION_PRESETS, PLAYER_STATUS_META } from '../data/defaults.js';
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

  const tab = state.ui.configTab || 'rules';
  const { match } = state;

  let body = '';
  if (tab === 'rules') body = buildRulesTab(store);
  else if (tab === 'squad') body = buildSquadTab(store);
  else if (tab === 'scouting') body = buildScoutingTab(store);
  else body = buildDataTab(store);

  container.innerHTML = `
    <div class="cfg-backdrop" data-action="config:close"></div>
    <section class="cfg-sheet" role="document" aria-label="Configuración Terrassa F7 Pro">
      <header class="cfg-head">
        <div>
          <h1>Configuración · ${escapeHtml(match.homeName)} vs ${escapeHtml(match.rival.name)}</h1>
          <p class="muted-xs">Terrassa F7 Pro <strong>${APP_VERSION}</strong> · Normativa F7, duración por parte, matriz de plantilla y scouting rival</p>
        </div>
        <button type="button" class="btn-secondary" data-action="config:close">${icon('close', 'hud-ico-sm')}<span>Volver</span></button>
      </header>
      <nav class="cfg-tabs" role="tablist">
        <button type="button" class="cfg-tab ${tab === 'rules' ? 'is-active' : ''}" data-action="config:tab:rules">Normativa F7</button>
        <button type="button" class="cfg-tab ${tab === 'squad' ? 'is-active' : ''}" data-action="config:tab:squad">Plantilla y Matriz</button>
        <button type="button" class="cfg-tab ${tab === 'scouting' ? 'is-active' : ''}" data-action="config:tab:scouting">Rival y Partido</button>
        <button type="button" class="cfg-tab ${tab === 'data' ? 'is-active' : ''}" data-action="config:tab:data">Datos y PWA</button>
      </nav>
      <div class="cfg-body">${body}</div>
    </section>
  `;
}

function buildRulesTab(store) {
  const rules = store.state.match.competitionRules;
  const w = store.state.match.lineupWeights;
  const clock = store.state.match.clock || {};
  const durSec = store.getPeriodDurationSec();
  const durMin = Math.floor(durSec / 60);
  const durRemSec = durSec % 60;
  const preWarnEnabled = (Number(clock.preEndWarningSec) || 0) > 0;

  const profileBtns = COMPETITION_PROFILES.map(
    (p) => `<button type="button" class="chip-btn ${rules.id === p.id ? 'is-active' : ''}" data-action="rules:profile:${p.id}">${p.name}</button>`
  ).join('');

  const durationPresetBtns = PERIOD_DURATION_PRESETS.map(
    (p) => `
      <button
        type="button"
        class="chip-btn ${durSec === p.sec && Boolean(clock.testMode) === p.testMode ? 'is-active' : ''} ${p.testMode ? 'is-test-preset' : ''}"
        data-action="clock:preset:${p.sec}:${p.testMode ? 1 : 0}"
        title="${escapeHtml(p.desc)}"
      >
        ${escapeHtml(p.label)}${p.testMode ? ' · Prueba' : ''}
      </button>
    `
  ).join('');

  const subWinRows = [0, 1, 2, 3].map((idx) => {
    const val = rules.subWindows?.[idx] || (idx === 3 ? 'live_4' : `break_${idx + 1}`);
    const isLive = String(val).startsWith('live');
    return `
      <label class="cfg-field">
        <span>Parte ${idx + 1}</span>
        <select data-rule-subwindow="${idx}">
          <option value="break_${idx + 1}" ${!isLive ? 'selected' : ''}>Cambios al descanso</option>
          <option value="live_${idx + 1}" ${isLive ? 'selected' : ''}>Cambios libres en vivo</option>
        </select>
      </label>
    `;
  }).join('');

  return `
    <div class="cfg-grid-2">
      <div class="cfg-card cfg-span-2">
        <div class="cfg-card-head-row">
          <h2>Duración por parte y avisos automáticos</h2>
          <span class="cfg-dur-badge ${clock.testMode ? 'is-test' : ''}">
            ${clock.testMode ? `TEST ${formatDurationShort(durSec)}` : `F7 ${formatDurationShort(durSec)}`} (${durSec} s)
          </span>
        </div>
        <div class="chip-row">${durationPresetBtns}</div>
        <div class="form-row-3">
          <label class="cfg-field">
            <span>Minutos</span>
            <input type="number" min="0" max="60" data-clock-min value="${durMin}" />
          </label>
          <label class="cfg-field">
            <span>Segundos</span>
            <input type="number" min="0" max="59" data-clock-sec value="${durRemSec}" />
          </label>
          <label class="cfg-field">
            <span>Total segundos (10–3600)</span>
            <input type="number" min="10" max="3600" data-clock-total-sec value="${durSec}" />
          </label>
        </div>
        <label class="cfg-switch">
          <input type="checkbox" data-clock-flag="testMode" ${clock.testMode ? 'checked' : ''} />
          <span>Modo prueba (etiqueta <strong>TEST</strong> en HUD y marcado como no oficial en historiales/exportación)</span>
        </label>
        <label class="cfg-switch">
          <input type="checkbox" data-clock-flag="autoPauseOnPeriodEnd" ${clock.autoPauseOnPeriodEnd ? 'checked' : ''} />
          <span>Pausar reloj automáticamente al terminar la parte (si está desactivado, deja el aviso visible con botón «Fin parte»)</span>
        </label>
        <label class="cfg-switch">
          <input type="checkbox" data-clock-prewarn ${preWarnEnabled ? 'checked' : ''} />
          <span>Pre-aviso único cuando falten ≤ 15 s (solo si la parte dura ≥ 45 s)</span>
        </label>
      </div>

      <div class="cfg-card">
        <h2>Perfil de competición</h2>
        <div class="chip-row">${profileBtns}</div>
        <div class="form-row-2">
          <label class="cfg-field">
            <span>Nombre del perfil</span>
            <input type="text" data-rule-field="name" value="${escapeHtml(rules.name)}" />
          </label>
          <label class="cfg-field">
            <span>Mín. partes / jugador</span>
            <input type="number" min="0" max="4" data-rule-field="minPeriodsPerPlayer" value="${rules.minPeriodsPerPlayer}" />
          </label>
        </div>
        <div class="form-row-4">${subWinRows}</div>
      </div>

      <div class="cfg-card">
        <h2>Tarjeta azul y pesos del motor</h2>
        <label class="cfg-switch">
          <input type="checkbox" data-rule-blue="locksRestOfMatch" ${rules.blueCard.locksRestOfMatch ? 'checked' : ''} />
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
        <button type="button" class="btn-primary full-w" data-action="lineup:autoAll">
          ${icon('sparkles', 'hud-ico-sm')}<span>Aplicar y autogenerar Partes 1–4</span>
        </button>
      </div>
    </div>
  `;
}

function buildSquadTab(store) {
  const slots = ['P', 'DI', 'C', 'DD', 'EI', 'ED', 'DC'];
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
          <td class="td-player"><strong>#${p.number}</strong> ${escapeHtml(p.name)}</td>
          <td><select data-player-status-cfg="${p.id}" class="status-sel">${statusOpts}</select></td>
          ${cells}
          <td><button type="button" class="icon-btn-xs" data-action="player:delete:${p.id}">${icon('trash', 'hud-ico-xs')}</button></td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="cfg-card">
      <h2>Matriz de aptitudes por posición (1–10)</h2>
      <div class="matrix-scroll">
        <table class="matrix-table">
          <thead>
            <tr>
              <th>Jugador</th>
              <th>Estado</th>
              ${slots.map((s) => `<th>${s}</th>`).join('')}
              <th></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <form id="cfg-add-player-form" class="add-player-row">
        <input type="text" name="name" placeholder="Nuevo jugador" required maxlength="18" />
        <input type="number" name="number" placeholder="#" min="1" max="99" value="${players.length + 1}" />
        <select name="primarySlot">${slots.map((s) => `<option value="${s}">${s}</option>`).join('')}</select>
        <button type="submit" class="btn-primary">+ Añadir</button>
      </form>
    </div>
  `;
}

function buildScoutingTab(store) {
  const { match } = store.state;
  const { rival } = match;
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
        <h2>Scouting base del rival</h2>
        <div class="form-row-2">
          <label class="cfg-field"><span>Nombre rival</span><input type="text" data-rival-meta="name" value="${escapeHtml(rival.name)}" /></label>
          <label class="cfg-field"><span>Color rival</span><input type="color" data-rival-meta="color" value="${rival.color}" /></label>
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
        <p class="muted-xs">Focos de peligro marcados sobre el campo: <strong>${rival.threats.length}</strong>. Toca cualquier ficha rival en la pizarra para editarlos.</p>
      </div>
    </div>
  `;
}

function buildDataTab(store) {
  const { match, storageDriver } = store.state;
  return `
    <div class="cfg-grid-2">
      <div class="cfg-card">
        <h2>Asistente de voz (offline es-ES)</h2>
        <div class="chip-row">
          <button type="button" class="chip-btn ${store.state.voice.mode === 'off' ? 'is-active' : ''}" data-action="voice:mode:off">Voz: Off</button>
          <button type="button" class="chip-btn ${store.state.voice.mode === 'alerts' ? 'is-active' : ''}" data-action="voice:mode:alerts">Alertas</button>
          <button type="button" class="chip-btn ${store.state.voice.mode === 'all' ? 'is-active' : ''}" data-action="voice:mode:all">Todo</button>
        </div>
        <label class="cfg-switch">
          <input type="checkbox" data-voice-mute-explain ${store.state.voice.muteInExplain ? 'checked' : ''} />
          <span>Silenciar alertas automáticas en Modo Explicación (las consultas siguen activas)</span>
        </label>
        <p class="muted-xs">Pulsa <strong>Mic</strong> para comandos push-to-talk o abre la guía rápida con ejemplos probables en 1 toque.</p>
        <button type="button" class="btn-secondary full-w" data-action="drawer:voiceHelp">
          ${icon('help', 'hud-ico-sm')}<span>Ver guía de comandos de voz</span>
        </button>
      </div>

      <div class="cfg-card">
        <h2>Persistencia Local-First (Fase 1)</h2>
        <p class="muted-xs">Versión: <strong>Terrassa F7 Pro ${APP_VERSION}</strong> · Motor: <strong>${escapeHtml(storageDriver)}</strong> · Offline PWA listo.</p>
        <p class="muted-xs">Entidades preparadas para Supabase (Auth + RLS + JSONB):</p>
        <div class="code-meta">
          <div>match.id: <code>${escapeHtml(match.id)}</code></div>
          <div>team_id: <code>${escapeHtml(match.team_id)}</code></div>
          <div>updated_at: <code>${escapeHtml(match.updated_at)}</code></div>
          <div>modo_partido: <code>${match.clock?.testMode ? `TEST (${formatDurationShort(store.getPeriodDurationSec())} · excluido de oficial)` : `OFICIAL (${formatDurationShort(store.getPeriodDurationSec())})`}</code></div>
        </div>
      </div>

      <div class="cfg-card">
        <h2>Respaldo y Biblioteca JSON</h2>
        <div class="chip-row">
          <button type="button" class="btn-secondary" data-action="data:exportJson">
            ${icon('download', 'hud-ico-sm')}<span>Exportar JSON</span>
          </button>
          <label class="btn-secondary file-btn">
            <span>Importar JSON</span>
            <input type="file" id="cfg-import-json" accept="application/json" hidden />
          </label>
        </div>
        <div class="danger-zone">
          <button type="button" class="btn-danger" data-action="data:resetAll">
            ${icon('trash', 'hud-ico-sm')}<span>Restablecer partido y biblioteca</span>
          </button>
        </div>
      </div>
    </div>
  `;
}
