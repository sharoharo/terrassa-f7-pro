/**
 * z-48: Pantallas dedicadas del flujo por etapas estrictamente separado:
 *   Equipo (`team-select` / `team-editor`) → Hub del Equipo (`team-hub`)
 *     ├── Flujo Entreno (`training-menu` → Builder / Ejecutor `training-exec`)
 *     └── Flujo Partido (`match-menu` → `match-create` → Seguimiento `match-exec`)
 *
 * Cero overlays cruzados entre Equipo, Entreno y Partido.
 */

import {
  APP_VERSION,
  CALLUP_STATUS_META,
  F7_POSITIONS,
  FORMATIONS,
  MATCH_FORMAT_PRESETS,
  PERIOD_DURATION_PRESETS,
  RIVAL_FORMATION_IDS,
  SKILL_META,
  TEAM_COLOR_PRESETS,
} from '../data/defaults.js';
import {
  TRAINING_SESSION_TEMPLATES,
  estimateSessionDurationMin,
  formatShortDateEs,
} from '../engines/trainingEngine.js';
import { formatDurationShort } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

const RIVAL_COLORS = ['#0ea5e9', '#16a34a', '#f59e0b', '#7c3aed', '#e11d48', '#334155'];

function formatClockBrief(sec = 0) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function renderTeamPill(team) {
  if (!team) return '';
  return `
    <span class="stg-team-pill" style="--team-c:${escapeHtml(team.color || '#d91b24')}">
      <span class="stg-team-dot"></span>
      <span>${escapeHtml(team.name)}</span>
      ${team.season ? `<small>${escapeHtml(team.season)}</small>` : ''}
    </span>
  `;
}

// ======================== 1. SELECTOR DE EQUIPO ========================
function renderTeamSelectScreen(store) {
  const teams = Array.isArray(store.state.teams) ? store.state.teams : [];
  const activeId = store.state.activeTeamId;

  const cardsHtml = teams
    .map((t) => {
      const isCurrent = t.id === activeId;
      const count = Array.isArray(t.players) ? t.players.length : 0;
      const gks = (t.players || []).filter((p) => (p.primaryPos || p.primarySlot) === 'P').length;
      return `
        <article class="stg-team-card ${isCurrent ? 'is-current' : ''}" style="--team-c:${escapeHtml(t.color || '#d91b24')}">
          <button type="button" class="stg-team-main" data-action="team:select:${escapeHtml(t.id)}">
            <span class="stg-team-crest" aria-hidden="true">${escapeHtml((t.shortName || t.name || 'EQ').slice(0, 3))}</span>
            <span class="stg-team-info">
              <strong>${escapeHtml(t.name)}</strong>
              <span class="stg-team-sub">
                ${escapeHtml(t.season || 'T26-27')} · ${escapeHtml(t.category || 'F7')} · ${count} jug.${gks ? ` (${gks} P)` : ''}
              </span>
            </span>
            ${isCurrent ? '<span class="stg-badge is-active">Activo</span>' : ''}
            <span class="stg-go">${icon('next', 'hud-ico-sm')}</span>
          </button>
          <div class="stg-team-actions">
            <button type="button" class="stg-mini-btn" data-action="team:edit:${escapeHtml(t.id)}" aria-label="Editar ${escapeHtml(t.name)}">
              ${icon('edit', 'hud-ico-xs')}<span>Editar</span>
            </button>
            <button type="button" class="stg-mini-btn is-danger" data-action="team:delete:${escapeHtml(t.id)}" aria-label="Eliminar ${escapeHtml(t.name)}">
              ${icon('trash', 'hud-ico-xs')}<span>Borrar</span>
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <section class="stg-screen is-team-select" role="region" aria-label="Selector de equipo">
      <header class="stg-head">
        <div class="stg-brand">
          <span class="stg-kicker">TERRASSA F7 PRO · ${escapeHtml(APP_VERSION)}</span>
          <h1 class="stg-title">Selecciona tu equipo</h1>
        </div>
      </header>

      <div class="stg-body">
        <div class="stg-team-list">${cardsHtml}</div>
      </div>

      <footer class="stg-foot">
        <button type="button" class="stg-btn is-primary full-w" data-action="team:create">
          ${icon('plus', 'hud-ico-sm')}<span>Crear nuevo equipo</span>
        </button>
      </footer>
    </section>
  `;
}

// ======================== 2. CREAR / EDITAR EQUIPO ========================
function renderTeamEditorScreen(store) {
  const ed = store.state.ui.teamEditor;
  if (!ed?.draft) return '';
  const d = ed.draft;
  const isEdit = ed.mode === 'edit';
  const required = Boolean(ed.required);
  const players = Array.isArray(d.players) ? d.players : [];
  const dupSet = new Set((store.getDuplicateDorsals ? store.getDuplicateDorsals(players) : []).map((x) => x.dorsal));

  const colorBtns = TEAM_COLOR_PRESETS.map(
    (hex) => `
      <button
        type="button"
        class="stg-color-dot ${d.color === hex ? 'is-active' : ''}"
        style="background:${hex}"
        data-action="teamEditor:color:${hex}"
        aria-label="Color ${hex}"
        aria-pressed="${d.color === hex}"
      ></button>
    `
  ).join('');

  const formOpts = Object.keys(FORMATIONS)
    .map((fid) => `<option value="${fid}" ${d.defaultFormation === fid ? 'selected' : ''}>${fid}</option>`)
    .join('');

  const playersHtml = players
    .map((p) => {
      const num = p.dorsal ?? p.number;
      const isDup = dupSet.has(Number(num));
      const isOpen = ed.editingPlayerId === p.id;
      const secList = Array.isArray(p.secondaryPos) ? p.secondaryPos : [];
      const aliasesStr = Array.isArray(p.aliases) ? p.aliases.join(', ') : '';
      const posOpts = F7_POSITIONS.map(
        (pos) => `<option value="${pos}" ${(p.primaryPos || p.primarySlot) === pos ? 'selected' : ''}>${pos}</option>`
      ).join('');

      const availSecPos = F7_POSITIONS.filter((pos) => pos !== (p.primaryPos || p.primarySlot) && !secList.includes(pos));
      const secChips = secList
        .map(
          (pos, idx) => `
            <span class="stg-sec-chip">
              <small>${idx + 1}.º</small>
              <strong>${escapeHtml(pos)}</strong>
              ${idx > 0 ? `<button type="button" class="stg-chip-act" data-action="teamEditor:secUp:${p.id}:${pos}" title="Subir prioridad">↑</button>` : ''}
              ${idx < secList.length - 1 ? `<button type="button" class="stg-chip-act" data-action="teamEditor:secDown:${p.id}:${pos}" title="Bajar prioridad">↓</button>` : ''}
              <button type="button" class="stg-chip-act is-del" data-action="teamEditor:secRem:${p.id}:${pos}" title="Quitar ${pos}">×</button>
            </span>
          `
        )
        .join('');

      const addSecOpts = availSecPos.length
        ? `<select class="stg-sec-add" data-te-add-sec="${p.id}" aria-label="Añadir posición secundaria"><option value="">+ Secundaria…</option>${availSecPos.map((pos) => `<option value="${pos}">${pos}</option>`).join('')}</select>`
        : '';

      const skillSliders = Object.entries(SKILL_META)
        .map(([k, meta]) => {
          const val = Number(p.skills?.[k]) || 3;
          return `
            <label class="stg-skill-row">
              <span>${escapeHtml(meta.label)}</span>
              <input type="range" min="1" max="5" step="1" value="${val}" data-te-skill-id="${p.id}" data-te-skill-key="${k}" />
              <strong data-te-skill-val>${val}</strong>
            </label>
          `;
        })
        .join('');

      return `
        <div class="stg-player-card ${isOpen ? 'is-open' : ''} ${isDup ? 'is-dup' : ''}">
          <div class="stg-player-row">
            <button type="button" class="stg-player-toggle" data-action="teamEditor:togglePlayer:${p.id}">
              <span class="stg-p-dorsal" style="background:${escapeHtml(d.color || '#d91b24')}">${num}</span>
              <span class="stg-p-main">
                <strong>${escapeHtml(p.name)}</strong>
                <small>${escapeHtml(p.primaryPos || 'C')}${secList.length ? ` · ${escapeHtml(secList.join(' > '))}` : ''}${aliasesStr ? ` · alias: ${escapeHtml(aliasesStr)}` : ''}</small>
              </span>
              ${isDup ? '<span class="stg-badge is-warn">Dorsal dup.</span>' : ''}
              <span class="stg-chev">${isOpen ? '▲' : '▼'}</span>
            </button>
            <button type="button" class="stg-icon-del" data-action="teamEditor:removePlayer:${p.id}" title="Eliminar jugador" aria-label="Eliminar ${escapeHtml(p.name)}">×</button>
          </div>
          ${
            isOpen
              ? `
                <div class="stg-player-edit">
                  <div class="stg-form-grid-3">
                    <label class="stg-field">
                      <span>Dorsal</span>
                      <input type="number" min="1" max="99" value="${num}" data-te-pid="${p.id}" data-te-pfield="dorsal" />
                    </label>
                    <label class="stg-field">
                      <span>Nombre</span>
                      <input type="text" maxlength="24" value="${escapeHtml(p.name)}" data-te-pid="${p.id}" data-te-pfield="name" />
                    </label>
                    <label class="stg-field">
                      <span>Pos. principal</span>
                      <select data-te-pid="${p.id}" data-te-pfield="primaryPos">${posOpts}</select>
                    </label>
                  </div>
                  <div class="stg-form-grid-2">
                    <label class="stg-field">
                      <span>Nombre completo</span>
                      <input type="text" maxlength="64" value="${escapeHtml(p.fullName || '')}" placeholder="Opcional" data-te-pid="${p.id}" data-te-pfield="fullName" />
                    </label>
                    <label class="stg-field">
                      <span>Alias (voz, separados por coma)</span>
                      <input type="text" maxlength="64" value="${escapeHtml(aliasesStr)}" placeholder="ej. pepe, cristian" data-te-pid="${p.id}" data-te-pfield="aliases" />
                    </label>
                  </div>
                  <div class="stg-field">
                    <span>Posiciones secundarias (por orden de prioridad)</span>
                    <div class="stg-sec-row">${secChips || '<span class="muted-xs">Ninguna</span>'}${addSecOpts}</div>
                  </div>
                  <div class="stg-skills-grid">${skillSliders}</div>
                </div>
              `
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `
    <section class="stg-screen is-team-editor" role="region" aria-label="${isEdit ? 'Editar equipo' : 'Crear equipo'}">
      <header class="stg-head">
        ${
          !required
            ? `<button type="button" class="stg-back-btn" data-action="nav:teamSelect">${icon('chevronLeft', 'hud-ico-xs')}<span>Equipos</span></button>`
            : '<span class="stg-kicker">PRIMER EQUIPO</span>'
        }
        <h1 class="stg-title-sm">${isEdit ? 'Editar equipo' : 'Crear equipo'}</h1>
        <span class="stg-head-spacer"></span>
      </header>

      <div class="stg-body">
        ${
          required
            ? `
              <div class="stg-empty-banner">
                <p>No hay ningún equipo guardado. Crea tu equipo o carga la plantilla oficial de partida.</p>
                <button type="button" class="stg-btn is-ghost" data-action="team:seedDefault">
                  ${icon('refresh', 'hud-ico-xs')}<span>Cargar Terrassa FC S12C (T26-27)</span>
                </button>
              </div>
            `
            : ''
        }

        ${ed.error ? `<div class="stg-error-box" role="alert">${escapeHtml(ed.error)}</div>` : ''}

        <section class="stg-card">
          <h2 class="stg-card-title">Datos del equipo</h2>
          <div class="stg-form-grid-2">
            <label class="stg-field">
              <span>Nombre del equipo</span>
              <input type="text" maxlength="48" value="${escapeHtml(d.name || '')}" placeholder="Ej.: Terrassa FC S12C" data-te-field="name" />
            </label>
            <label class="stg-field">
              <span>Nombre corto (marcador)</span>
              <input type="text" maxlength="14" value="${escapeHtml(d.shortName || '')}" placeholder="Ej.: TERRASSA" data-te-field="shortName" />
            </label>
          </div>
          <div class="stg-form-grid-3">
            <label class="stg-field">
              <span>Temporada</span>
              <input type="text" maxlength="16" value="${escapeHtml(d.season || 'T26-27')}" placeholder="T26-27" data-te-field="season" />
            </label>
            <label class="stg-field">
              <span>Categoría</span>
              <input type="text" maxlength="24" value="${escapeHtml(d.category || 'S12 F7')}" placeholder="S12 F7" data-te-field="category" />
            </label>
            <label class="stg-field">
              <span>Esquema base</span>
              <select data-te-field="defaultFormation">${formOpts}</select>
            </label>
          </div>
          <div class="stg-field">
            <span>Color del equipo</span>
            <div class="stg-color-row">${colorBtns}</div>
          </div>
        </section>

        <section class="stg-card">
          <div class="stg-card-head">
            <h2 class="stg-card-title">Plantilla (${players.length})</h2>
            <button type="button" class="stg-mini-btn is-accent" data-action="teamEditor:addPlayer">
              ${icon('plus', 'hud-ico-xs')}<span>Añadir jugador</span>
            </button>
          </div>
          <p class="muted-xs">Toca cualquier jugador para editar alias, posiciones principales/secundarias ordenadas y habilidades (1–5).</p>
          <div class="stg-players-list">${playersHtml}</div>
        </section>
      </div>

      <footer class="stg-foot is-split">
        ${
          !required
            ? `<button type="button" class="stg-btn is-ghost" data-action="nav:teamSelect">Cancelar</button>`
            : ''
        }
        <button type="button" class="stg-btn is-primary ${required ? 'full-w' : ''}" data-action="teamEditor:save">
          ${icon('check', 'hud-ico-sm')}<span>Guardar equipo</span>
        </button>
      </footer>
    </section>
  `;
}

// ======================== 3. HUB DEL EQUIPO ========================
function renderTeamHubScreen(store) {
  const team = store.getActiveTeam();
  if (!team) return renderTeamEditorScreen(store);

  const matchCount = Array.isArray(store.state.teamMatches) ? store.state.teamMatches.length : 0;
  const tplCount = (store.state.trainingTemplates || []).length + TRAINING_SESSION_TEMPLATES.length;

  return `
    <section class="stg-screen is-team-hub" role="region" aria-label="Hub del equipo ${escapeHtml(team.name)}">
      <header class="stg-hub-head" style="--team-c:${escapeHtml(team.color || '#d91b24')}">
        <div class="stg-hub-team">
          <span class="stg-team-crest is-lg" aria-hidden="true">${escapeHtml((team.shortName || team.name).slice(0, 3))}</span>
          <div class="stg-hub-meta">
            <span class="stg-kicker">${escapeHtml(team.season || 'T26-27')} · ${escapeHtml(team.category || 'F7')} · ${team.players.length} jug.</span>
            <h1 class="stg-title">${escapeHtml(team.name)}</h1>
          </div>
        </div>
        <div class="stg-hub-switch-row">
          <button type="button" class="stg-discrete-btn" data-action="nav:teamSelect" aria-label="Cambiar de equipo">
            ${icon('swap', 'hud-ico-xs')}<span>Cambiar equipo</span>
          </button>
          <button type="button" class="stg-discrete-btn" data-action="team:editActive" aria-label="Editar equipo actual">
            ${icon('edit', 'hud-ico-xs')}<span>Editar equipo</span>
          </button>
        </div>
      </header>

      <div class="stg-body is-centered">
        <div class="stg-hub-cards">
          <button type="button" class="stg-hub-card is-training" data-action="nav:trainingMenu">
            <span class="stg-hub-ico is-training">${icon('cone', 'hud-ico')}</span>
            <span class="stg-hub-card-main">
              <strong>Entreno</strong>
              <small>Plantillas reutilizables (${tplCount}) · Ejecutor ejercicio a ejercicio</small>
            </span>
            <span class="stg-go">${icon('next', 'hud-ico-sm')}</span>
          </button>

          <button type="button" class="stg-hub-card is-match" data-action="nav:matchMenu">
            <span class="stg-hub-ico is-match">${icon('ball', 'hud-ico')}</span>
            <span class="stg-hub-card-main">
              <strong>Partido</strong>
              <small>${matchCount > 0 ? `${matchCount} partido${matchCount === 1 ? '' : 's'} de este equipo · Nuevo o continuar` : 'Nuevo partido, convocatoria y seguimiento en vivo'}</small>
            </span>
            <span class="stg-go">${icon('next', 'hud-ico-sm')}</span>
          </button>
        </div>
      </div>
    </section>
  `;
}

// ======================== 4. SUBMENÚ ENTRENO ========================
function renderTrainingMenuScreen(store) {
  const team = store.getActiveTeam();
  const teamId = team?.id || null;
  const filter = store.state.ui.trainingMenuFilter || 'all';
  const savedAll = Array.isArray(store.state.trainingTemplates) ? store.state.trainingTemplates : [];
  const filteredSaved = filter === 'team'
    ? savedAll.filter((s) => !s.team_id || s.team_id === teamId)
    : savedAll;

  const savedHtml = filteredSaved.length
    ? filteredSaved
        .map((s) => {
          const mins = estimateSessionDurationMin(s.drillIds || []);
          const count = (s.drillIds || []).length;
          const ownTag = s.team_id === teamId ? 'Este equipo' : 'Reutilizable';
          return `
            <article class="stg-item-card">
              <div class="stg-item-main">
                <div class="stg-item-top">
                  <strong>${escapeHtml(s.name)}</strong>
                  <span class="stg-badge is-tr">${escapeHtml(ownTag)}</span>
                </div>
                <span class="stg-item-sub">${escapeHtml(formatShortDateEs(s.date))} · ${count} ej. · ${mins} min · Adaptable a ${escapeHtml(team?.shortName || 'equipo')}</span>
              </div>
              <div class="stg-item-actions">
                <button type="button" class="stg-mini-btn is-go-tr" data-action="training:runSaved:${escapeHtml(s.id)}">
                  ${icon('play', 'hud-ico-xs')}<span>Ejecutar</span>
                </button>
                <button type="button" class="stg-mini-btn" data-action="training:editSaved:${escapeHtml(s.id)}" title="Editar plantilla">
                  ${icon('edit', 'hud-ico-xs')}
                </button>
                <button type="button" class="stg-mini-btn" data-action="training:dupSession:${escapeHtml(s.id)}" title="Duplicar">
                  ${icon('copy', 'hud-ico-xs')}
                </button>
                <button type="button" class="stg-mini-btn is-danger" data-action="training:delSession:${escapeHtml(s.id)}" title="Eliminar">
                  ${icon('trash', 'hud-ico-xs')}
                </button>
              </div>
            </article>
          `;
        })
        .join('')
    : '<p class="stg-empty-note">Aún no has guardado sesiones personalizadas. Crea una con «Entreno nuevo» o ejecuta cualquiera de las plantillas de 75 min.</p>';

  const builtinsHtml = TRAINING_SESSION_TEMPLATES.map((tpl) => {
    const mins = estimateSessionDurationMin(tpl.drillIds);
    return `
      <article class="stg-item-card is-builtin">
        <div class="stg-item-main">
          <div class="stg-item-top">
            <strong>${escapeHtml(tpl.label)}</strong>
            <span class="stg-badge">${mins} min</span>
          </div>
          <span class="stg-item-sub">${escapeHtml(tpl.desc)}</span>
        </div>
        <div class="stg-item-actions">
          <button type="button" class="stg-mini-btn is-go-tr" data-action="training:runBuiltin:${escapeHtml(tpl.id)}">
            ${icon('play', 'hud-ico-xs')}<span>Ejecutar</span>
          </button>
        </div>
      </article>
    `;
  }).join('');

  return `
    <section class="stg-screen is-training-menu" role="region" aria-label="Menú de Entreno">
      <header class="stg-head">
        <button type="button" class="stg-back-btn" data-action="nav:teamHub">${icon('chevronLeft', 'hud-ico-xs')}<span>Hub</span></button>
        <h1 class="stg-title-sm">Entreno</h1>
        ${renderTeamPill(team)}
      </header>

      <div class="stg-body">
        <div class="stg-action-banner is-training">
          <div>
            <h2>Entreno nuevo</h2>
            <p>Construye tu sesión desde los 46 ejercicios y 6 plantillas de 75 min, y guárdala para reutilizarla con cualquier equipo.</p>
          </div>
          <button type="button" class="stg-btn is-training-primary" data-action="training:newBuilder">
            ${icon('plus', 'hud-ico-sm')}<span>Crear entreno nuevo</span>
          </button>
        </div>

        <section class="stg-card">
          <div class="stg-card-head">
            <h2 class="stg-card-title">Entreno existente (${filteredSaved.length})</h2>
            <div class="stg-filter-pills" role="group" aria-label="Filtro de entrenos guardados">
              <button type="button" class="stg-pill-tab ${filter === 'all' ? 'is-active' : ''}" data-action="trainingMenu:filter:all">Compatibles</button>
              <button type="button" class="stg-pill-tab ${filter === 'team' ? 'is-active' : ''}" data-action="trainingMenu:filter:team">Este equipo</button>
            </div>
          </div>
          <div class="stg-list">${savedHtml}</div>
        </section>

        <section class="stg-card">
          <h2 class="stg-card-title">Plantillas base F7 (75 min)</h2>
          <p class="muted-xs">Al ejecutar, se adaptan automáticamente a los roles y jugadores de ${escapeHtml(team?.name || 'tu equipo')} sin modificar la plantilla base.</p>
          <div class="stg-list">${builtinsHtml}</div>
        </section>
      </div>
    </section>
  `;
}

// ======================== 5. SUBMENÚ PARTIDO ========================
function renderMatchMenuScreen(store) {
  const team = store.getActiveTeam();
  const teamId = team?.id || null;
  const matches = (Array.isArray(store.state.teamMatches) ? store.state.teamMatches : []).filter(
    (m) => !m.team_id || m.team_id === teamId
  );

  const matchesHtml = matches.length
    ? matches
        .map((m) => {
          const scoreTeam = Number(m.score?.team) || 0;
          const scoreRival = Number(m.score?.rival) || 0;
          const period = Math.max(1, Number(m.clock?.period) || 1);
          const periodCount = Math.max(1, Number(m.periodCount || m.competitionRules?.periodCount) || 4);
          const elapsed = formatClockBrief(m.clock?.elapsedSec || 0);
          const presetName = MATCH_FORMAT_PRESETS.find((p) => p.id === m.formatPresetId)?.name || m.competition || 'Liga F7';
          const isTest = Boolean(m.testMode || m.isTestMatch);
          return `
            <article class="stg-item-card">
              <div class="stg-item-main">
                <div class="stg-item-top">
                  <strong>${escapeHtml(m.homeName || team?.shortName || 'LOCAL')} ${scoreTeam}–${scoreRival} ${escapeHtml(m.rival?.name || 'RIVAL')}</strong>
                  <span class="stg-badge ${isTest ? 'is-warn' : ''}">${escapeHtml(presetName)}</span>
                </div>
                <span class="stg-item-sub">${escapeHtml(m.date || '')} · P${period}/${periodCount} (${elapsed}) · ${periodCount}×${formatDurationShort(m.periodDurationSec || 900)}</span>
              </div>
              <div class="stg-item-actions">
                <button type="button" class="stg-mini-btn is-go-match" data-action="match:open:${escapeHtml(m.id)}">
                  ${icon('play', 'hud-ico-xs')}<span>Abrir</span>
                </button>
                <button type="button" class="stg-mini-btn is-danger" data-action="match:delete:${escapeHtml(m.id)}" title="Eliminar partido">
                  ${icon('trash', 'hud-ico-xs')}
                </button>
              </div>
            </article>
          `;
        })
        .join('')
    : `<p class="stg-empty-note">Todavía no hay partidos guardados para ${escapeHtml(team?.name || 'este equipo')}. Pulsa «Partido nuevo» para crear el primero.</p>`;

  return `
    <section class="stg-screen is-match-menu" role="region" aria-label="Menú de Partido">
      <header class="stg-head">
        <button type="button" class="stg-back-btn" data-action="nav:teamHub">${icon('chevronLeft', 'hud-ico-xs')}<span>Hub</span></button>
        <h1 class="stg-title-sm">Partido</h1>
        ${renderTeamPill(team)}
      </header>

      <div class="stg-body">
        <div class="stg-action-banner is-match">
          <div>
            <h2>Partido nuevo</h2>
            <p>Configura partes, duración, preset, rival y convocatoria con la plantilla ya cargada de ${escapeHtml(team?.name || 'tu equipo')}.</p>
          </div>
          <button type="button" class="stg-btn is-primary" data-action="match:newSetup">
            ${icon('plus', 'hud-ico-sm')}<span>Crear partido nuevo</span>
          </button>
        </div>

        <section class="stg-card">
          <div class="stg-card-head">
            <h2 class="stg-card-title">Partido existente (${matches.length})</h2>
          </div>
          <div class="stg-list">${matchesHtml}</div>
        </section>
      </div>
    </section>
  `;
}

// ======================== 6. CREAR PARTIDO NUEVO ========================
function renderMatchCreateScreen(store) {
  const team = store.getActiveTeam();
  const draft = store.state.ui.matchCreateDraft;
  if (!team || !draft) return renderMatchMenuScreen(store);

  const players = Array.isArray(team.players) ? team.players : [];
  const presentCount = players.filter((p) => (draft.callup?.[p.id] || 'present') !== 'absent').length;

  const presetCards = MATCH_FORMAT_PRESETS.map(
    (p) => `
      <button
        type="button"
        class="stg-preset-btn ${draft.presetId === p.id ? 'is-active' : ''}"
        data-action="matchCreate:preset:${p.id}"
        aria-pressed="${draft.presetId === p.id}"
      >
        <strong>${escapeHtml(p.name)}</strong>
        <small>${p.periodCount}×${formatDurationShort(p.periodDurationSec)}</small>
      </button>
    `
  ).join('');

  const periodBtns = [1, 2, 3, 4]
    .map(
      (n) => `
        <button type="button" class="stg-chip ${draft.periodCount === n ? 'is-active' : ''}" data-action="matchCreate:periods:${n}">
          ${n} ${n === 1 ? 'parte' : 'partes'}
        </button>
      `
    )
    .join('');

  const durBtns = PERIOD_DURATION_PRESETS.map(
    (pr) => `
      <button type="button" class="stg-chip ${draft.periodDurationSec === pr.sec ? 'is-active' : ''}" data-action="matchCreate:duration:${pr.sec}">
        ${escapeHtml(pr.label)}
      </button>
    `
  ).join('');

  const rivalFormBtns = RIVAL_FORMATION_IDS.map(
    (fid) => `
      <button type="button" class="stg-chip ${draft.rivalFormation === fid ? 'is-active' : ''}" data-action="matchCreate:rivalForm:${fid}">
        ${fid === 'free' ? 'Libre' : fid}
      </button>
    `
  ).join('');

  const rivalColorBtns = RIVAL_COLORS.map(
    (hex) => `
      <button
        type="button"
        class="stg-color-dot ${draft.rivalColor === hex ? 'is-active' : ''}"
        style="background:${hex}"
        data-action="matchCreate:rivalColor:${hex}"
        aria-label="Color rival ${hex}"
      ></button>
    `
  ).join('');

  const callupCards = players
    .map((p) => {
      const cStatus = draft.callup?.[p.id] || 'present';
      const meta = CALLUP_STATUS_META[cStatus] || CALLUP_STATUS_META.present;
      const num = p.dorsal ?? p.number;
      return `
        <button
          type="button"
          class="stg-callup-chip is-${cStatus}"
          data-action="matchCreate:cycleCallup:${p.id}"
          title="Toca para alternar: Convocado / Tocado / Tarde P2+ / Baja"
        >
          <span class="stg-p-dorsal" style="background:${cStatus === 'absent' ? 'rgba(148,163,184,0.35)' : escapeHtml(team.color || '#d91b24')}">${num}</span>
          <span class="stg-callup-main">
            <strong>${escapeHtml(p.name)}</strong>
            <small>${escapeHtml(p.primaryPos || 'C')}</small>
          </span>
          <span class="stg-callup-tag" style="--tag-c:${meta.color}">${escapeHtml(meta.label)}</span>
        </button>
      `;
    })
    .join('');

  return `
    <section class="stg-screen is-match-create" role="region" aria-label="Configurar partido nuevo">
      <header class="stg-head">
        <button type="button" class="stg-back-btn" data-action="nav:matchMenu">${icon('chevronLeft', 'hud-ico-xs')}<span>Partidos</span></button>
        <h1 class="stg-title-sm">Partido nuevo</h1>
        ${renderTeamPill(team)}
      </header>

      <div class="stg-body">
        <section class="stg-card">
          <h2 class="stg-card-title">1. Formato y duración</h2>
          <div class="stg-preset-grid">${presetCards}</div>
          <div class="stg-field">
            <span>Número de partes</span>
            <div class="stg-chip-row">${periodBtns}</div>
          </div>
          <div class="stg-field">
            <span>Duración por parte</span>
            <div class="stg-chip-row">${durBtns}</div>
          </div>
        </section>

        <section class="stg-card">
          <h2 class="stg-card-title">2. Rival</h2>
          <label class="stg-field">
            <span>Nombre del rival</span>
            <input type="text" maxlength="32" value="${escapeHtml(draft.rivalName || '')}" placeholder="Ej.: Mirasol-Baco" data-mc-field="rivalName" />
          </label>
          <div class="stg-field">
            <span>Color rival</span>
            <div class="stg-color-row">${rivalColorBtns}</div>
          </div>
          <div class="stg-field">
            <span>Esquema inicial del rival</span>
            <div class="stg-chip-row">${rivalFormBtns}</div>
          </div>
        </section>

        <section class="stg-card">
          <div class="stg-card-head">
            <h2 class="stg-card-title">3. Convocatoria (${presentCount}/${players.length})</h2>
            <button type="button" class="stg-mini-btn" data-action="matchCreate:allPresent">Todos OK</button>
          </div>
          <p class="muted-xs">Plantilla cargada de ${escapeHtml(team.name)}. Toca cada jugador para alternar Convocado / Tocado / Tarde P2+ / Baja.</p>
          <div class="stg-callup-grid">${callupCards}</div>
        </section>
      </div>

      <footer class="stg-foot is-split">
        <button type="button" class="stg-btn is-ghost" data-action="nav:matchMenu">Cancelar</button>
        <button type="button" class="stg-btn is-primary" data-action="match:createAndStart">
          ${icon('play', 'hud-ico-sm')}<span>Empezar partido</span>
        </button>
      </footer>
    </section>
  `;
}

export function renderStageScreens(container, store) {
  if (!container) return;
  const stage = store.getNavStage ? store.getNavStage() : 'match-exec';

  // Si estamos en una pantalla de ejecución activa (o abriendo el builder de entreno), ocultar stageScreens
  if (stage === 'training-exec' || stage === 'match-exec' || store.state.ui.trainingOpen) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  let html = '';
  if (stage === 'team-select') {
    html = renderTeamSelectScreen(store);
  } else if (stage === 'team-editor') {
    html = renderTeamEditorScreen(store);
  } else if (stage === 'team-hub') {
    html = renderTeamHubScreen(store);
  } else if (stage === 'training-menu') {
    html = renderTrainingMenuScreen(store);
  } else if (stage === 'match-menu') {
    html = renderMatchMenuScreen(store);
  } else if (stage === 'match-create') {
    html = renderMatchCreateScreen(store);
  }

  if (!html) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  container.hidden = false;
  container.innerHTML = `<div class="stg-backdrop"></div>${html}`;
}
