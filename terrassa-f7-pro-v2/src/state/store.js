/**
 * Máquina de estados pura — Terrassa F7 Pro (Sideline Tablet v2).
 * 6 pantallas: 'tactic' | 'part1' | 'part2' | 'part3' | 'part4' | 'config'.
 * Persistencia Local-First sobre IndexedDB (StorageAdapter) con UUID, team_id y updated_at.
 */

import { DEFAULT_TEAM_ID, deepClone, nowIso, stampEntity, uuidv4, clamp01 } from '../utils/ids.js';
import {
  COMPETITION_PROFILES,
  DEFAULT_LINEUP_WEIGHTS,
  DEFAULT_PERIOD_DURATION_SEC,
  FORMATIONS,
  buildRivalPositions,
  createSeedPlayers,
} from '../data/defaults.js';
import {
  buildPlayedCountsBeforePart,
  evaluateMatchWarnings,
  generateLineup,
  suggestBlueCardReplacement,
} from '../engines/lineupEngine.js';
import { createSeedPlaybook, resolvePlayToLineup } from '../engines/playbookEngine.js';

export const MODES = ['tactic', 'part1', 'part2', 'part3', 'part4', 'config'];
export const PART_IDS = ['part1', 'part2', 'part3', 'part4'];

export function formatDurationShort(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function normalizeClock(rawClock = {}, fallbackPartDurationMin = 15) {
  const fallbackSec = Math.max(
    10,
    Math.round((Number(fallbackPartDurationMin) || DEFAULT_PERIOD_DURATION_SEC / 60) * 60)
  );
  const periodDurationSec = Math.max(
    10,
    Math.min(3600, Math.round(Number(rawClock.periodDurationSec) || fallbackSec))
  );
  const preEndWarningSec =
    rawClock.preEndWarningSec === undefined
      ? 15
      : Math.max(0, Math.min(60, Math.round(Number(rawClock.preEndWarningSec) || 0)));
  const running = Boolean(rawClock.running);
  return {
    period: Math.max(1, Math.min(4, Number(rawClock.period) || 1)),
    elapsedSec: Math.max(0, Number(rawClock.elapsedSec) || 0),
    running,
    lastTickAt: running ? (Number(rawClock.lastTickAt) || Date.now()) : null,
    periodDurationSec,
    testMode: Boolean(rawClock.testMode),
    periodEndAnnounced: Boolean(rawClock.periodEndAnnounced),
    periodWarningAnnounced: Boolean(rawClock.periodWarningAnnounced),
    autoPauseOnPeriodEnd: Boolean(rawClock.autoPauseOnPeriodEnd),
    preEndWarningSec,
  };
}

function buildHomeTokens(startersMap, formationId = '3-3') {
  const form = FORMATIONS[formationId] || FORMATIONS['3-3'];
  return form.positions.map((pos, idx) => ({
    id: `home_${pos.slot}_${idx}`,
    team: 'home',
    slot: pos.slot,
    playerId: startersMap[pos.slot] || null,
    x: pos.x,
    y: pos.y,
  }));
}

function createInitialPart(partId, number, formationId, starterMap, rivalFormation, notes = '', goals = []) {
  return {
    id: partId,
    number,
    label: `PARTE ${number}`,
    formationId,
    homeTokens: buildHomeTokens(starterMap, formationId),
    awayTokens: buildRivalPositions(rivalFormation, false),
    extraItems: [],
    ball: { x: 0.30, y: 0.24 },
    vectors: [],
    notes,
    notesOpen: false,
    briefingPlayId: null,
    briefingSummary: '',
    pendingSubs: [], // [{ id, outTokenId, outPlayerId, inPlayerId, slot }]
    lastBenchSnapshot: [],
    blueCardOriginPart: null,
    goals,
  };
}

export function createInitialMatchDoc(teamId = DEFAULT_TEAM_ID) {
  const { players, matrix } = createSeedPlayers(teamId);
  const rules = deepClone(COMPETITION_PROFILES[0]);
  const rivalFormation = '2-3-1';

  const starterMap1 = { P: 'p_akon', DI: 'p_dani', C: 'p_pepe', DD: 'p_mael', EI: 'p_jairo', DC: 'p_luc', ED: 'p_enzo' };
  const starterMap2 = { P: 'p_akon', DI: 'p_fructu', C: 'p_nelson', DD: 'p_mael', EI: 'p_jairo', DC: 'p_luc', ED: 'p_montes' };
  const starterMap3 = { P: 'p_akon', DI: 'p_dani', C: 'p_pepe', DD: 'p_fructu', EI: 'p_montes', DC: 'p_nelson', ED: 'p_enzo' };
  const starterMap4 = { P: 'p_akon', DI: 'p_dani', C: 'p_pepe', DD: 'p_mael', EI: 'p_jairo', DC: 'p_luc', ED: 'p_enzo' };

  return stampEntity(
    {
      id: uuidv4(),
      name: 'TERRASSA vs FARGA',
      homeName: 'TERRASSA',
      homeColor: '#d91b24',
      date: new Date().toISOString().slice(0, 10),
      competition: 'Liga F7 — Base',
      venue: 'Camp Municipal Terrassa',
      partDurationMin: 15,
      objective: 'win', // 'win' | 'draw_ok' | 'goal_diff' | 'develop'
      status: '1',      // '1' | '2' | '3' | '4' | 'FIN'
      premises: 'Salida limpia por banda derecha si el rival presiona alto. Presión 5s tras pérdida.',

      // Estructuras robustas requeridas para marcador y cronómetro real
      score: { team: 2, rival: 0, events: [] },
      clock: normalizeClock({
        period: 1,
        elapsedSec: 0,
        running: false,
        lastTickAt: null,
        periodDurationSec: DEFAULT_PERIOD_DURATION_SEC,
        testMode: false,
        periodEndAnnounced: false,
        periodWarningAnnounced: false,
        autoPauseOnPeriodEnd: false,
        preEndWarningSec: 15,
      }),

      competitionRules: rules,
      lineupWeights: deepClone(DEFAULT_LINEUP_WEIGHTS),

      rival: {
        name: 'FARGA',
        color: '#0ea5e9',
        formation: rivalFormation,
        orientationFlipped: false,
        style: {
          block: 'mid',         // 'high' | 'mid' | 'low'
          buildUp: 'short',     // 'short' | 'direct' | 'wide'
          transitions: 'fast',  // 'fast' | 'controlled'
        },
        threats: [
          { pieceId: 'riv_7', zone: 'Centro', tags: ['Gol', 'Velocidad'] },
        ],
      },

      players,
      matrix,

      tacticBoard: {
        formationId: '3-3',
        homeTokens: buildHomeTokens(starterMap1, '3-3'),
        awayTokens: buildRivalPositions(rivalFormation, false),
        extraItems: [],
        ball: { x: 0.30, y: 0.24 },
        vectors: [
          stampEntity(
            {
              id: uuidv4(),
              type: 'curve',
              start: { x: 0.30, y: 0.24 },
              control: { x: 0.38, y: 0.14 },
              end: { x: 0.45, y: 0.22 },
              color: '#facc15',
              width: 3.2,
              dash: false,
              arrowHead: true,
            },
            teamId
          ),
        ],
      },

      parts: {
        part1: createInitialPart(
          'part1', 1, '3-3', starterMap1, rivalFormation,
          '- Bloque medio 3-3 cerrando carril central.\n- Buscar ruptura de Jairo por banda izquierda.\n- Vigilar al DC rival (marcado en Peligro).',
          [
            stampEntity({ team: 'home', playerId: 'p_jairo', playerName: 'Jairo', minute: 7 }, teamId),
            stampEntity({ team: 'home', playerId: 'p_jairo', playerName: 'Jairo', minute: 11 }, teamId),
          ]
        ),
        part2: createInitialPart(
          'part2', 2, '2-3-1', starterMap2, rivalFormation,
          '- Ajuste a 2-3-1 para ganar superioridad interior con Nelson.'
        ),
        part3: createInitialPart(
          'part3', 3, '3-3', starterMap3, rivalFormation,
          '- Presión alta en saque de puerta rival.'
        ),
        part4: createInitialPart(
          'part4', 4, '3-3', starterMap4, rivalFormation,
          '- Cambios libres en vivo. Controlar ritmo y ABP.'
        ),
      },
    },
    teamId
  );
}

export class SidelineStore {
  constructor(storage) {
    this.storage = storage;
    this.listeners = new Set();
    this.undoStacks = {};
    this.redoStacks = {};
    this.persistTimer = null;

    this.state = {
      mode: 'tactic', // 'tactic' | 'part1' | 'part2' | 'part3' | 'part4' | 'config'
      previousMode: 'tactic',
      orientation: 'portrait', // orientación vertical permanente
      storageDriver: 'pending',

      match: createInitialMatchDoc(),
      playbook: createSeedPlaybook(),

      overlays: {
        lanes: false,
        press: false,
        block: false,
        names: true,
        activeMoment: null,
      },

      voice: {
        mode: 'alerts', // 'off' | 'alerts' | 'all'
        muteInExplain: true,
        listening: false,
      },

      tool: {
        active: 'move', // 'move' | 'line' | 'curve' | 'dashed' | 'freehand' | 'ball' | 'rival' | 'cone'
        color: '#facc15',
        width: 3.2,
      },

      ui: {
        selectedVectorId: null,
        selectedTokenId: null,
        benchSwapPlayerId: null,
        activeDrawer: null, // null | 'lineup' | 'playbook' | 'players' | 'assistant' | 'rivalStyle' | 'score' | 'goal' | 'modePicker' | 'voiceHelp'
        strategyExpanded: false,
        configTab: 'rules', // 'rules' | 'squad' | 'scouting' | 'data'
        blueCardPrompt: null, // { playerId, slot, tokenId, partId }
        explainMode: false,
        explainLocked: true, // candado táctil activo por defecto en Modo Explicación
        explainNotesOpen: false,
        teamVisible: true,
        rivalVisible: true,
        rivalHidden: false, // alias legacy sincronizado con !rivalVisible
        screenLocked: false,
        notesOpen: false,
        activePlaybookId: null,
        activeStepIndex: 0,
        criticalUndo: null, // { label, kind }
        periodAlert: null, // null | { type, period, elapsedSec, remainingSec, periodDurationSec, testMode, autoPaused, message, at }
      },
    };
  }

  async hydrate() {
    const driver = await this.storage.init();
    this.state.storageDriver = driver;

    const savedMatch = await this.storage.loadActiveMatch();
    if (savedMatch && savedMatch.tacticBoard && savedMatch.parts) {
      // Ensure score and clock exist even on records saved before this upgrade
      savedMatch.score = { team: 0, rival: 0, events: [], ...(savedMatch.score || {}) };
      savedMatch.clock = normalizeClock(savedMatch.clock, savedMatch.partDurationMin);
      this.state.match = savedMatch;
      this.syncScoreFromParts();
    } else {
      await this.storage.saveMatch(this.state.match);
    }

    const savedPlays = await this.storage.loadPlaybook();
    if (savedPlays && savedPlays.length > 0) {
      this.state.playbook = savedPlays;
    } else {
      await this.storage.savePlaybook(this.state.playbook);
    }

    this.notify('hydrate', false);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(reason = 'update', shouldPersist = true) {
    if (shouldPersist) {
      this.state.match.updated_at = nowIso();
      this.schedulePersist();
    }
    this.listeners.forEach((fn) => fn(this.state, reason));
  }

  schedulePersist() {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    if (!this.storage?.saveMatch) return;
    this.persistTimer = setTimeout(() => {
      this.storage.saveMatch(this.state.match).catch(() => {});
      this.persistTimer = null;
    }, 180);
  }

  async persistNow() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    await this.storage.saveMatch(this.state.match);
    await this.storage.savePlaybook(this.state.playbook);
  }

  // ---- Active Board Helpers ----
  getActiveBoardKey() {
    if (PART_IDS.includes(this.state.mode)) return this.state.mode;
    if (this.state.mode === 'config' && PART_IDS.includes(this.state.previousMode)) {
      return this.state.previousMode;
    }
    return 'tactic';
  }

  getActiveBoard() {
    const key = this.getActiveBoardKey();
    return key === 'tactic' ? this.state.match.tacticBoard : this.state.match.parts[key];
  }

  getCurrentPart() {
    return PART_IDS.includes(this.state.mode) ? this.state.match.parts[this.state.mode] : null;
  }

  getPlayerById(id) {
    return this.state.match.players.find((p) => p.id === id) || null;
  }

  getBenchPlayers(part) {
    if (!part) return [];
    const onPitch = new Set((part.homeTokens || []).map((t) => t.playerId).filter(Boolean));
    return this.state.match.players.filter((p) => !onPitch.has(p.id));
  }

  syncScoreFromParts() {
    let team = 0;
    let rival = 0;
    const events = [];
    PART_IDS.forEach((pid) => {
      const part = this.state.match.parts[pid];
      if (!part) return;
      (part.goals || []).forEach((g) => {
        if (g.team === 'home') team += 1;
        else rival += 1;
        events.push({
          id: g.id,
          team: g.team,
          playerId: g.playerId || null,
          playerName: g.playerName || (g.team === 'home' ? 'Gol' : this.state.match.rival.name),
          minute: g.minute,
          partId: pid,
        });
      });
    });
    this.state.match.score = { team, rival, events };
    return this.state.match.score;
  }

  getScore() {
    return this.syncScoreFromParts();
  }

  getTotalScores() {
    const s = this.syncScoreFromParts();
    return { home: s.team, away: s.rival };
  }

  getLiveElapsedSec(now = Date.now()) {
    const c = this.state.match.clock || { elapsedSec: 0, running: false, lastTickAt: null };
    return (Number(c.elapsedSec) || 0) + (c.running && c.lastTickAt ? Math.max(0, (now - c.lastTickAt) / 1000) : 0);
  }

  findHomePlayerByDorsal(num) {
    const n = Number(num);
    if (!Number.isFinite(n)) return null;
    return this.state.match.players.find((p) => Number(p.number) === n) || null;
  }

  findRivalTokenByDorsal(num) {
    const n = Number(num);
    if (!Number.isFinite(n)) return null;
    const away = this.getActiveBoard().awayTokens || [];
    return away.find((t, idx) => Number(t.number || idx + 1) === n) || null;
  }

  getWarnings() {
    return evaluateMatchWarnings({
      parts: this.state.match.parts,
      players: this.state.match.players,
      rules: this.state.match.competitionRules,
    });
  }

  isCurrentSubWindowLive(part) {
    if (!part) return true;
    const windows = this.state.match.competitionRules?.subWindows || ['break_1', 'break_2', 'break_3', 'live_4'];
    const win = windows[part.number - 1] || (part.number >= 4 ? `live_${part.number}` : `break_${part.number}`);
    return String(win).startsWith('live');
  }

  // ---- Undo / Redo (tokens, ball, vectors, extraItems) ----
  snapshotBoard(board) {
    return deepClone({
      formationId: board.formationId,
      homeTokens: board.homeTokens,
      awayTokens: board.awayTokens,
      extraItems: board.extraItems || [],
      ball: board.ball,
      vectors: board.vectors || [],
    });
  }

  pushHistory() {
    const key = this.getActiveBoardKey();
    if (!this.undoStacks[key]) this.undoStacks[key] = [];
    this.undoStacks[key].push(this.snapshotBoard(this.getActiveBoard()));
    if (this.undoStacks[key].length > 50) this.undoStacks[key].shift();
    this.redoStacks[key] = [];
  }

  canUndo() {
    return Boolean(this.undoStacks[this.getActiveBoardKey()]?.length);
  }

  canRedo() {
    return Boolean(this.redoStacks[this.getActiveBoardKey()]?.length);
  }

  undo() {
    const key = this.getActiveBoardKey();
    const stack = this.undoStacks[key];
    if (!stack?.length) return false;
    const board = this.getActiveBoard();
    if (!this.redoStacks[key]) this.redoStacks[key] = [];
    this.redoStacks[key].push(this.snapshotBoard(board));
    Object.assign(board, stack.pop());
    this.state.ui.selectedVectorId = null;
    this.notify('history');
    return true;
  }

  redo() {
    const key = this.getActiveBoardKey();
    const stack = this.redoStacks[key];
    if (!stack?.length) return false;
    const board = this.getActiveBoard();
    if (!this.undoStacks[key]) this.undoStacks[key] = [];
    this.undoStacks[key].push(this.snapshotBoard(board));
    Object.assign(board, stack.pop());
    this.state.ui.selectedVectorId = null;
    this.notify('history');
    return true;
  }

  // ---- 6-Screen Navigation ----
  setMode(newMode) {
    if (!MODES.includes(newMode)) return;
    if (this.state.mode === newMode) {
      if (newMode === 'config') {
        this.state.mode = this.state.previousMode || 'tactic';
        this.notify('mode', false);
      }
      return;
    }
    if (this.state.mode !== 'config') this.state.previousMode = this.state.mode;
    this.state.mode = newMode;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.blueCardPrompt = null;
    if (PART_IDS.includes(newMode)) {
      this.state.match.status = String(this.state.match.parts[newMode].number);
    }
    if (newMode === 'config') {
      this.state.ui.activeDrawer = null;
    }
    this.notify('mode', false);
  }

  closeConfig() {
    this.state.mode = this.state.previousMode || 'tactic';
    this.notify('mode', false);
  }

  setConfigTab(tab) {
    this.state.ui.configTab = tab;
    this.notify('config', false);
  }

  setDrawer(drawerId) {
    this.state.ui.activeDrawer = this.state.ui.activeDrawer === drawerId ? null : drawerId;
    if (this.state.ui.activeDrawer) {
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedVectorId = null;
    }
    this.notify('drawer', false);
  }

  toggleStrategyExpanded() {
    this.state.ui.strategyExpanded = !this.state.ui.strategyExpanded;
    this.notify('strategy', false);
  }

  setOrientation() {
    // Orientación vertical permanente
    this.state.orientation = 'portrait';
  }

  // ---- Modo Explicación & Visibilidad Rival ----
  setExplainMode(active) {
    const next = Boolean(active);
    this.state.ui.explainMode = next;
    if (next) {
      this.state.ui.explainLocked = true; // candado táctil anti-arrastre por defecto
      this.state.ui.selectedVectorId = null;
      this.state.ui.selectedTokenId = null;
      this.state.ui.activeDrawer = null;
      this.state.ui.strategyExpanded = false;
      this.state.ui.blueCardPrompt = null;
      this.state.tool.active = 'move';
    }
    this.notify('explain', false);
  }

  toggleExplainMode() {
    this.setExplainMode(!this.state.ui.explainMode);
  }

  toggleExplainLocked() {
    this.state.ui.explainLocked = !this.state.ui.explainLocked;
    this.notify('explain', false);
  }

  toggleExplainNotes() {
    this.state.ui.explainNotesOpen = !this.state.ui.explainNotesOpen;
    this.notify('explain', false);
  }

  setTeamVisible(visible) {
    this.state.ui.teamVisible = Boolean(visible);
    if (!this.state.ui.teamVisible && this.state.ui.selectedTokenId?.startsWith('home_')) {
      this.state.ui.selectedTokenId = null;
    }
    this.notify('overlay', false);
  }

  toggleTeamVisible() {
    this.setTeamVisible(!this.state.ui.teamVisible);
  }

  setRivalVisible(visible) {
    const next = Boolean(visible);
    this.state.ui.rivalVisible = next;
    this.state.ui.rivalHidden = !next;
    if (!next && this.state.ui.selectedTokenId?.startsWith('riv_')) {
      this.state.ui.selectedTokenId = null;
    }
    this.notify('overlay', false);
  }

  toggleRivalVisible() {
    this.setRivalVisible(!this.state.ui.rivalVisible);
  }

  setRivalHidden(hidden) {
    this.setRivalVisible(!hidden);
  }

  toggleRivalHidden() {
    this.toggleRivalVisible();
  }

  setScreenLocked(locked) {
    const next = Boolean(locked);
    this.state.ui.screenLocked = next;
    if (next) {
      this.state.ui.selectedVectorId = null;
      this.state.ui.selectedTokenId = null;
      this.state.tool.active = 'move';
    }
    this.notify('lock', false);
  }

  toggleScreenLocked() {
    this.setScreenLocked(!this.state.ui.screenLocked);
  }

  setNotesOpen(open) {
    this.state.ui.notesOpen = Boolean(open);
    const part = this.getCurrentPart();
    if (part) part.notesOpen = this.state.ui.notesOpen;
    this.notify('notes', false);
  }

  toggleNotesOpen() {
    this.setNotesOpen(!this.state.ui.notesOpen);
  }

  getBoardModeBadge() {
    if (this.state.mode === 'part1') return '1';
    if (this.state.mode === 'part2') return '2';
    if (this.state.mode === 'part3') return '3';
    if (this.state.mode === 'part4') return '4';
    return 'P';
  }

  setModeByBadge(badge) {
    const b = String(badge || 'P').toUpperCase();
    if (['1', '2', '3', '4'].includes(b)) {
      this.state.ui.activeDrawer = null;
      this.setMode(`part${b}`);
      return;
    }
    this.state.ui.activeDrawer = null;
    this.setMode('tactic');
  }

  getActiveNoteText() {
    return this.getCurrentExplainNote();
  }

  adjustScore(team, delta) {
    if (delta > 0) {
      this.addGoal({ team: team === 'away' ? 'away' : 'home' });
      return;
    }
    const targetTeam = team === 'away' ? 'away' : 'home';
    const active = this.getCurrentPart();
    const order = active
      ? [active.id, ...PART_IDS.slice().reverse().filter((id) => id !== active.id)]
      : PART_IDS.slice().reverse();
    for (const pid of order) {
      const part = this.state.match.parts[pid];
      if (!part?.goals?.length) continue;
      for (let i = part.goals.length - 1; i >= 0; i--) {
        if (part.goals[i].team === targetTeam) {
          part.goals.splice(i, 1);
          this.syncScoreFromParts();
          this.notify('goal');
          return;
        }
      }
    }
  }

  findPlayerByNameOrDorsal(query) {
    const q = String(query || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!q) return null;
    if (/^\d+$/.test(q)) return this.findHomePlayerByDorsal(Number(q));
    return (
      this.state.match.players.find((p) => {
        const n = p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return n === q || n.startsWith(q) || n.includes(q);
      }) || null
    );
  }

  swapPlayersByName(inQuery, outQuery) {
    const pIn = this.findPlayerByNameOrDorsal(inQuery);
    const pOut = this.findPlayerByNameOrDorsal(outQuery);
    if (!pIn) return { ok: false, reason: `No encuentro a ${inQuery}.` };
    if (!pOut) return { ok: false, reason: `No encuentro a ${outQuery}.` };
    const rules = this.state.match.competitionRules;
    if (pIn.status === 'injured' || pIn.status === 'red_card') {
      return { ok: false, reason: `${pIn.name} no está disponible.` };
    }
    if (pIn.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch !== false) {
      return { ok: false, reason: `${pIn.name} tiene tarjeta azul y está bloqueado.` };
    }
    const board = this.getActiveBoard();
    const outToken = (board.homeTokens || []).find((t) => t.playerId === pOut.id);
    if (!outToken) return { ok: false, reason: `${pOut.name} no está en el campo.` };

    if (PART_IDS.includes(this.state.mode)) {
      const res = this.handleHomeTokenSwap(outToken.id, pIn.id);
      return { ok: true, mode: res?.mode || 'live', inName: pIn.name, outName: pOut.name };
    }
    this.pushHistory();
    outToken.playerId = pIn.id;
    this.notify('swap');
    return { ok: true, mode: 'live', inName: pIn.name, outName: pOut.name };
  }

  setGoalkeeperByName(query) {
    const player = this.findPlayerByNameOrDorsal(query);
    if (!player) return { ok: false, reason: `No encuentro a ${query}.` };
    const rules = this.state.match.competitionRules;
    if (player.status === 'injured' || player.status === 'red_card' || (player.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch !== false)) {
      return { ok: false, reason: `${player.name} no puede entrar.` };
    }
    const board = this.getActiveBoard();
    const gkToken = (board.homeTokens || []).find((t) => t.slot === 'P');
    if (!gkToken) return { ok: false, reason: 'No hay puesto de portero en este dibujo.' };
    this.pushHistory();
    const prevGkId = gkToken.playerId;
    const otherToken = (board.homeTokens || []).find((t) => t.playerId === player.id && t.id !== gkToken.id);
    if (otherToken) otherToken.playerId = prevGkId;
    gkToken.playerId = player.id;
    this.notify('swap');
    return { ok: true, name: player.name };
  }

  getPlayerMatchStats(playerId) {
    const parts = [];
    const clock = this.state.match.clock || {};
    const partDur = (Number(clock.periodDurationSec) || (Number(this.state.match.partDurationMin) || 15) * 60) / 60;
    let goals = 0;
    PART_IDS.forEach((pid, idx) => {
      const part = this.state.match.parts[pid];
      if (!part) return;
      const played = (part.homeTokens || []).some((t) => t.playerId === playerId);
      if (played) parts.push(idx + 1);
      (part.goals || []).forEach((g) => {
        if (g.playerId === playerId) goals += 1;
      });
    });
    const minReq = Number(this.state.match.competitionRules?.minPeriodsPerPlayer || 2);
    const liveMin = Math.floor(this.getLiveElapsedSec() / 60);
    const currentPeriod = clock.period || 1;
    const estMinutes = Math.round(
      parts.reduce((acc, pNum) => {
        if (pNum < currentPeriod) return acc + partDur;
        if (pNum === currentPeriod) return acc + Math.min(partDur, liveMin);
        return acc;
      }, 0)
    );
    return {
      partsPlayed: parts,
      partsCount: parts.length,
      goals,
      estMinutes,
      meetsMin: parts.length >= minReq,
      minReq,
      isTestMode: Boolean(clock.testMode),
    };
  }

  // ---- Voz ----
  setVoiceMode(mode) {
    if (!['off', 'alerts', 'all'].includes(mode)) return;
    this.state.voice.mode = mode;
    this.notify('voice', false);
  }

  toggleVoiceMuteInExplain() {
    this.state.voice.muteInExplain = !this.state.voice.muteInExplain;
    this.notify('voice', false);
  }

  setVoiceListening(flag) {
    this.state.voice.listening = Boolean(flag);
    this.notify('voice', false);
  }

  setCriticalUndo(payload) {
    this.state.ui.criticalUndo = payload;
    this.notify('critical', false);
  }

  // ---- Playbook Steps (Paso X/Y) ----
  getActivePlayStepInfo() {
    const playId = this.state.ui.activePlaybookId;
    if (!playId) return null;
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play || !play.steps?.length) return null;
    const idx = Math.max(0, Math.min(this.state.ui.activeStepIndex || 0, play.steps.length - 1));
    return { play, index: idx, total: play.steps.length, step: play.steps[idx] };
  }

  getCurrentExplainNote() {
    const stepInfo = this.getActivePlayStepInfo();
    if (stepInfo?.step?.note) return stepInfo.step.note;
    if (stepInfo?.play?.notes) return stepInfo.play.notes;
    const part = this.getCurrentPart();
    if (part?.notes) return part.notes;
    const nextPart = this.state.match.parts[`part${Math.min(4, (this.state.match.clock?.period || 1))}`];
    if (nextPart?.notes) return nextPart.notes;
    return this.state.match.premises || 'Sin notas guardadas.';
  }

  prevPlayStep() {
    const info = this.getActivePlayStepInfo();
    if (!info) return null;
    const nextIdx = (info.index - 1 + info.total) % info.total;
    this.applyPlayToActiveBoard(info.play.id, nextIdx);
    return { index: nextIdx, total: info.total, label: info.play.steps[nextIdx]?.label || `Paso ${nextIdx + 1}` };
  }

  nextPlayStep() {
    const info = this.getActivePlayStepInfo();
    if (!info) return null;
    const nextIdx = (info.index + 1) % info.total;
    this.applyPlayToActiveBoard(info.play.id, nextIdx);
    return { index: nextIdx, total: info.total, label: info.play.steps[nextIdx]?.label || `Paso ${nextIdx + 1}` };
  }

  // ---- Overlays & Moments ----
  toggleOverlay(key) {
    if (!['lanes', 'press', 'block', 'names'].includes(key)) return;
    this.state.overlays[key] = !this.state.overlays[key];
    this.notify('overlay', false);
  }

  setMoment(momentId) {
    this.state.overlays.activeMoment = this.state.overlays.activeMoment === momentId ? null : momentId;
    this.notify('moment', false);
  }

  clearFocus() {
    this.state.overlays.lanes = false;
    this.state.overlays.press = false;
    this.state.overlays.block = false;
    this.state.overlays.activeMoment = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.notify('overlay', false);
  }

  // ---- Tools & Selection ----
  setTool(toolId) {
    this.state.tool.active = toolId;
    if (toolId !== 'move') {
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedVectorId = null;
    }
    this.notify('tool', false);
  }

  setToolColor(hex) {
    this.state.tool.color = hex;
    this.notify('tool', false);
  }

  selectToken(tokenId) {
    this.state.ui.selectedTokenId = tokenId;
    this.state.ui.selectedVectorId = null;
    this.notify('selection', false);
  }

  selectVector(vectorId) {
    this.state.ui.selectedVectorId = vectorId;
    this.state.ui.selectedTokenId = null;
    this.notify('selection', false);
  }

  clearSelection() {
    if (this.state.ui.selectedTokenId || this.state.ui.selectedVectorId || this.state.ui.blueCardPrompt) {
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedVectorId = null;
      this.state.ui.blueCardPrompt = null;
      this.notify('selection', false);
    }
  }

  // ---- Formations (sin reintroducir jugadores sancionados/lesionados) ----
  applyFormation(formationId) {
    const form = FORMATIONS[formationId] || FORMATIONS['3-3'];
    const board = this.getActiveBoard();
    const rules = this.state.match.competitionRules;
    this.pushHistory();

    const isEligible = (pid) => {
      const p = this.getPlayerById(pid);
      if (!p) return false;
      if (p.status === 'injured' || p.status === 'red_card') return false;
      if (p.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch !== false) return false;
      return true;
    };

    const currentIds = board.homeTokens.map((t) => t.playerId).filter((id) => id && isEligible(id));
    const currentSet = new Set(currentIds);
    // Fill missing spots only from eligible bench players
    const benchFill = this.state.match.players
      .filter((p) => !currentSet.has(p.id) && isEligible(p.id))
      .map((p) => p.id);

    const gkCandidate =
      board.homeTokens.find((t) => t.slot === 'P' && t.playerId && isEligible(t.playerId))?.playerId ||
      currentIds.find((id) => this.getPlayerById(id)?.isGK) ||
      benchFill.find((id) => this.getPlayerById(id)?.isGK) ||
      currentIds[0] ||
      null;

    const pool = [...currentIds, ...benchFill].filter((id) => id && id !== gkCandidate);

    board.formationId = form.id;
    board.homeTokens = form.positions.map((pos, idx) => ({
      id: `home_${pos.slot}_${idx}`,
      team: 'home',
      slot: pos.slot,
      playerId: pos.slot === 'P' ? gkCandidate : pool.shift() || null,
      x: pos.x,
      y: pos.y,
    }));
    this.notify('formation');
  }

  // ---- Rival Reading & Threats (preserva tags de peligro al cambiar esquema) ----
  setRivalFormation(formationId) {
    this.state.match.rival.formation = formationId;
    if (formationId !== 'free') {
      const board = this.getActiveBoard();
      this.pushHistory();
      const prevTokens = board.awayTokens || [];
      const prevThreats = this.state.match.rival.threats || [];
      const nextTokens = buildRivalPositions(formationId, this.state.match.rival.orientationFlipped);
      // Keep threat ids/dorsals matched 1:1
      board.awayTokens = nextTokens.map((t, idx) => ({
        ...t,
        id: prevTokens[idx]?.id || t.id,
        number: prevTokens[idx]?.number || idx + 1,
      }));
      this.state.match.rival.threats = prevThreats.filter((th) =>
        board.awayTokens.some((t) => t.id === th.pieceId)
      );
    }
    this.notify('rival');
  }

  flipRivalOrientation() {
    this.state.match.rival.orientationFlipped = !this.state.match.rival.orientationFlipped;
    const board = this.getActiveBoard();
    this.pushHistory();
    board.awayTokens.forEach((t) => {
      t.y = clamp01(1 - t.y, 0.06);
    });
    this.notify('rival');
  }

  updateRivalStyle(patch) {
    Object.assign(this.state.match.rival.style, patch);
    this.notify('rival');
  }

  updateRivalMeta(patch) {
    Object.assign(this.state.match.rival, patch);
    this.notify('rival');
  }

  toggleRivalThreat(pieceId) {
    const threats = this.state.match.rival.threats;
    const idx = threats.findIndex((th) => th.pieceId === pieceId);
    if (idx >= 0) {
      threats.splice(idx, 1);
    } else {
      const token = this.getActiveBoard().awayTokens.find((t) => t.id === pieceId);
      const zone = token
        ? token.y < 0.33
          ? 'Izq.'
          : token.y > 0.66
            ? 'Der.'
            : 'Centro'
        : 'Centro';
      threats.push({ pieceId, zone, tags: [] });
    }
    this.notify('rival');
  }

  toggleRivalThreatTag(pieceId, tag) {
    const threats = this.state.match.rival.threats;
    let entry = threats.find((th) => th.pieceId === pieceId);
    if (!entry) {
      entry = { pieceId, zone: 'Centro', tags: [tag] };
      threats.push(entry);
    } else if (entry.tags.includes(tag)) {
      entry.tags = entry.tags.filter((t) => t !== tag);
    } else {
      entry.tags.push(tag);
    }
    this.notify('rival');
  }

  // ---- Vector Drawings CRUD ----
  addVector(vecData) {
    const board = this.getActiveBoard();
    this.pushHistory();
    const vector = stampEntity(
      {
        id: uuidv4(),
        type: vecData.type || 'line',
        start: vecData.start,
        control: vecData.control || null,
        end: vecData.end,
        points: vecData.points || null,
        color: vecData.color || this.state.tool.color,
        width: Number(vecData.width) || this.state.tool.width || 3.2,
        dash: vecData.type === 'dashed' || Boolean(vecData.dash),
        arrowHead: vecData.arrowHead !== undefined ? vecData.arrowHead : vecData.type !== 'freehand',
      },
      this.state.match.team_id
    );
    if (!board.vectors) board.vectors = [];
    board.vectors.push(vector);
    this.state.ui.selectedVectorId = vector.id;
    this.notify('vector');
    return vector;
  }

  updateVector(vectorId, patch, pushHist = true) {
    const board = this.getActiveBoard();
    const v = (board.vectors || []).find((item) => item.id === vectorId);
    if (!v) return;
    if (pushHist) this.pushHistory();
    Object.assign(v, patch, { updated_at: nowIso() });
    this.notify('vector');
  }

  moveVectorNode(vectorId, nodeKey, nx, ny) {
    const board = this.getActiveBoard();
    const v = (board.vectors || []).find((item) => item.id === vectorId);
    if (!v) return;
    const pt = { x: clamp01(nx, 0.01), y: clamp01(ny, 0.01) };
    if (nodeKey === 'control') {
      v.type = 'curve';
      v.control = pt;
    } else if (nodeKey === 'start') {
      v.start = pt;
    } else if (nodeKey === 'end') {
      v.end = pt;
    }
    v.updated_at = nowIso();
    this.notify('vectorDrag');
  }

  translateVector(vectorId, dx, dy) {
    const board = this.getActiveBoard();
    const v = (board.vectors || []).find((item) => item.id === vectorId);
    if (!v) return;
    if (v.type === 'freehand' && Array.isArray(v.points)) {
      v.points = v.points.map((p) => ({ x: clamp01(p.x + dx, 0.01), y: clamp01(p.y + dy, 0.01) }));
    } else {
      v.start = { x: clamp01(v.start.x + dx, 0.01), y: clamp01(v.start.y + dy, 0.01) };
      v.end = { x: clamp01(v.end.x + dx, 0.01), y: clamp01(v.end.y + dy, 0.01) };
      if (v.control) {
        v.control = { x: clamp01(v.control.x + dx, 0.01), y: clamp01(v.control.y + dy, 0.01) };
      }
    }
    v.updated_at = nowIso();
    this.notify('vectorDrag');
  }

  reverseVector(vectorId) {
    const board = this.getActiveBoard();
    const v = (board.vectors || []).find((item) => item.id === vectorId);
    if (!v || v.type === 'freehand') return;
    this.pushHistory();
    const tmp = v.start;
    v.start = v.end;
    v.end = tmp;
    v.updated_at = nowIso();
    this.notify('vector');
  }

  duplicateVector(vectorId) {
    const board = this.getActiveBoard();
    const v = (board.vectors || []).find((item) => item.id === vectorId);
    if (!v) return;
    this.pushHistory();
    const off = 0.035;
    const copy = deepClone(v);
    copy.id = uuidv4();
    copy.updated_at = nowIso();
    if (copy.type === 'freehand' && Array.isArray(copy.points)) {
      copy.points = copy.points.map((p) => ({ x: clamp01(p.x + off, 0.02), y: clamp01(p.y + off, 0.02) }));
    } else {
      copy.start = { x: clamp01(copy.start.x + off, 0.02), y: clamp01(copy.start.y + off, 0.02) };
      copy.end = { x: clamp01(copy.end.x + off, 0.02), y: clamp01(copy.end.y + off, 0.02) };
      if (copy.control) {
        copy.control = { x: clamp01(copy.control.x + off, 0.02), y: clamp01(copy.control.y + off, 0.02) };
      }
    }
    board.vectors.push(copy);
    this.state.ui.selectedVectorId = copy.id;
    this.notify('vector');
  }

  deleteVector(vectorId) {
    const board = this.getActiveBoard();
    this.pushHistory();
    board.vectors = (board.vectors || []).filter((item) => item.id !== vectorId);
    if (this.state.ui.selectedVectorId === vectorId) {
      this.state.ui.selectedVectorId = null;
    }
    this.notify('vector');
  }

  clearVectors() {
    const board = this.getActiveBoard();
    if (!board.vectors?.length) return;
    this.pushHistory();
    board.vectors = [];
    this.state.ui.selectedVectorId = null;
    this.notify('vector');
  }

  // ---- Tokens & Items ----
  moveToken(tokenId, nx, ny) {
    const x = clamp01(nx, 0.03);
    const y = clamp01(ny, 0.04);
    const board = this.getActiveBoard();

    if (tokenId === 'ball') {
      board.ball = { x, y };
      this.notify('tokenMove');
      return;
    }
    const home = board.homeTokens.find((t) => t.id === tokenId);
    if (home) {
      home.x = x;
      home.y = y;
      this.notify('tokenMove');
      return;
    }
    const away = board.awayTokens.find((t) => t.id === tokenId);
    if (away) {
      away.x = x;
      away.y = y;
      this.notify('tokenMove');
      return;
    }
    const extra = (board.extraItems || []).find((t) => t.id === tokenId);
    if (extra) {
      extra.x = x;
      extra.y = y;
      this.notify('tokenMove');
    }
  }

  addItemAt(type, nx, ny) {
    const board = this.getActiveBoard();
    this.pushHistory();
    const x = clamp01(nx, 0.04);
    const y = clamp01(ny, 0.05);
    if (type === 'ball') {
      board.ball = { x, y };
    } else if (type === 'rival') {
      board.awayTokens.push({ id: `riv_${uuidv4().slice(0, 6)}`, team: 'away', slot: 'R', name: '', x, y });
    } else if (type === 'cone') {
      if (!board.extraItems) board.extraItems = [];
      board.extraItems.push({ id: `cone_${uuidv4().slice(0, 6)}`, type: 'cone', color: '#f97316', x, y });
    }
    this.notify('itemAdd');
  }

  deleteToken(tokenId) {
    if (!tokenId || tokenId === 'ball') return;
    const board = this.getActiveBoard();
    this.pushHistory();
    board.awayTokens = board.awayTokens.filter((t) => t.id !== tokenId);
    board.extraItems = (board.extraItems || []).filter((t) => t.id !== tokenId);
    this.state.match.rival.threats = this.state.match.rival.threats.filter((th) => th.pieceId !== tokenId);
    if (this.state.ui.selectedTokenId === tokenId) this.state.ui.selectedTokenId = null;
    this.notify('itemDelete');
  }

  // ---- Substitutions & Competition Rules UX ----
  selectBenchPlayer(playerId) {
    this.state.ui.benchSwapPlayerId =
      this.state.ui.benchSwapPlayerId === playerId ? null : playerId;
    this.notify('bench', false);
  }

  handleHomeTokenSwap(tokenId, inPlayerId) {
    const part = this.getCurrentPart();
    if (!part) return null;
    const token = part.homeTokens.find((t) => t.id === tokenId);
    if (!token) return null;

    const live = this.isCurrentSubWindowLive(part);
    if (live) {
      this.pushHistory();
      token.playerId = inPlayerId;
      this.state.ui.benchSwapPlayerId = null;
      this.notify('swap');
      return { mode: 'live', playerName: this.getPlayerById(inPlayerId)?.name || '' };
    }

    // Break-window scheduled substitution (PARTE 1-3 in Liga F7)
    part.pendingSubs = (part.pendingSubs || []).filter(
      (s) => s.outTokenId !== tokenId && s.inPlayerId !== inPlayerId
    );
    part.pendingSubs.push({
      id: uuidv4(),
      outTokenId: tokenId,
      outPlayerId: token.playerId,
      inPlayerId,
      slot: token.slot,
    });
    this.state.ui.benchSwapPlayerId = null;
    this.notify('swap');
    return { mode: 'scheduled', playerName: this.getPlayerById(inPlayerId)?.name || '' };
  }

  applyPendingSubs(partId) {
    const part = this.state.match.parts[partId];
    if (!part || !part.pendingSubs?.length) return 0;
    this.pushHistory();
    const count = part.pendingSubs.length;
    part.pendingSubs.forEach((sub) => {
      const token = part.homeTokens.find((t) => t.id === sub.outTokenId);
      if (token) token.playerId = sub.inPlayerId;
    });
    part.pendingSubs = [];
    this.notify('swap');
    return count;
  }

  cancelPendingSub(partId, subId) {
    const part = this.state.match.parts[partId];
    if (!part) return;
    part.pendingSubs = (part.pendingSubs || []).filter((s) => s.id !== subId);
    this.notify('swap');
  }

  setPlayerStatus(playerId, status, tokenId = null) {
    const p = this.getPlayerById(playerId);
    if (!p) return null;
    p.status = status;
    p.updated_at = nowIso();

    const part = this.getCurrentPart();
    if (status === 'blue_card' && part && tokenId) {
      part.blueCardOriginPart = part.id;
      const token = part.homeTokens.find((t) => t.id === tokenId);
      const benchIds = this.getBenchPlayers(part).map((bp) => bp.id);
      const history = buildPlayedCountsBeforePart(this.state.match.parts, part.number - 1);
      const suggestion = suggestBlueCardReplacement({
        lockedPlayerId: playerId,
        slot: token?.slot || p.primarySlot,
        benchIds,
        players: this.state.match.players,
        matrix: this.state.match.matrix,
        history,
        weights: this.state.match.lineupWeights,
      });
      this.state.ui.blueCardPrompt = {
        playerId,
        slot: token?.slot || p.primarySlot,
        tokenId,
        partId: part.id,
        suggestedId: suggestion.suggestedPlayer?.id || null,
        suggestedName: suggestion.suggestedPlayer?.name || null,
        reason: suggestion.reason,
      };
      this.state.ui.selectedTokenId = null;
      this.notify('blueCard');
      return suggestion;
    }

    this.notify('roster');
    return null;
  }

  executeBlueCardReplacement(replacementPlayerId) {
    const prompt = this.state.ui.blueCardPrompt;
    if (!prompt) return;
    const part = this.state.match.parts[prompt.partId];
    const token = part?.homeTokens.find((t) => t.id === prompt.tokenId);
    if (token && replacementPlayerId) {
      this.pushHistory();
      token.playerId = replacementPlayerId;
    }
    this.state.ui.blueCardPrompt = null;
    this.notify('swap');
  }

  dismissBlueCardPrompt() {
    this.state.ui.blueCardPrompt = null;
    this.notify('selection', false);
  }

  // ---- Auto-lineup Engine ----
  autoGenerateAllParts() {
    const { players, matrix, competitionRules, lineupWeights } = this.state.match;
    const playedCounts = {};
    players.forEach((p) => { playedCounts[p.id] = 0; });
    let lastBenchedIds = [];
    const allWarnings = [];

    PART_IDS.forEach((pid, idx) => {
      const part = this.state.match.parts[pid];
      const res = generateLineup({
        players,
        matrix,
        formation: part.formationId || '3-3',
        periodIndex: idx,
        rules: competitionRules,
        history: { playedCounts, lastBenchedIds },
        weights: lineupWeights,
      });
      part.homeTokens = buildHomeTokens(res.starters, part.formationId || '3-3');
      part.lastBenchSnapshot = res.bench;
      Object.values(res.starters).forEach((id) => {
        if (id) playedCounts[id] = (playedCounts[id] || 0) + 1;
      });
      lastBenchedIds = res.bench;
      allWarnings.push(...res.warnings);
    });

    this.notify('autoLineup');
    return { warnings: [...new Set(allWarnings)] };
  }

  // ---- Strategy Engine Apply ----
  applyStrategyPayload(payload) {
    if (!payload) return;
    if (payload.formationId) this.applyFormation(payload.formationId);
    if (payload.phaseId) this.state.overlays.activeMoment = payload.phaseId;
    this.state.overlays.block = Boolean(payload.overlayBlock);
    this.state.overlays.press = Boolean(payload.overlayPress);
    this.state.overlays.lanes = Boolean(payload.overlayLanes);
    this.state.ui.strategyExpanded = false;
    this.notify('strategy');
  }

  // ---- Playbook Library Engine ----
  applyPlayToActiveBoard(playId, stepIndex = 0) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return null;
    const board = this.getActiveBoard();
    this.pushHistory();

    const activeStarterIds = board.homeTokens.map((t) => t.playerId).filter(Boolean);
    const stepPlay = { ...play, steps: [play.steps?.[stepIndex] || play.steps?.[0]] };
    const resolved = resolvePlayToLineup(
      stepPlay,
      activeStarterIds,
      this.state.match.players,
      this.state.match.matrix
    );

    board.homeTokens = resolved.homeTokens;
    board.awayTokens = resolved.awayTokens;
    board.ball = resolved.ball;
    board.vectors = resolved.drawings;
    this.state.overlays.activeMoment = play.phase || null;
    this.state.ui.activePlaybookId = play.id;
    this.state.ui.activeStepIndex = Math.max(0, Math.min(stepIndex, (play.steps?.length || 1) - 1));

    if (PART_IDS.includes(this.state.mode)) {
      board.briefingPlayId = play.id;
      board.briefingSummary = resolved.summary;
    }

    this.notify('playbookApply');
    return { play, resolved };
  }

  saveCurrentBoardAsPlay({ code, title, phase, sub, notes }) {
    const board = this.getActiveBoard();
    const roleFallbacks = ['CIERRE', 'COBERTURA', 'APOYO_CORTO', 'SALIDA_BASE', 'REMATE_1P', 'REMATE_2P', 'RUPTURA'];
    const play = stampEntity(
      {
        id: uuidv4(),
        code: String(code || `${phase}-01-NEW`).toUpperCase().slice(0, 20),
        title: String(title || 'Jugada guardada').trim(),
        phase: phase || 'ATA',
        sub: sub || 'GEN',
        favorite: false,
        tags: [board.formationId || '3-3', 'PARTIDO'],
        notes: String(notes || '').trim(),
        steps: [
          {
            label: 'Paso 1',
            ball: deepClone(board.ball),
            roles: board.homeTokens.map((t, idx) => ({
              role: t.playRole || roleFallbacks[idx % roleFallbacks.length],
              slot: t.slot || 'C',
              x: t.x,
              y: t.y,
            })),
            awayTokens: board.awayTokens.map((a) => ({ slot: a.slot || 'R', x: a.x, y: a.y })),
            vectors: deepClone(board.vectors || []),
          },
        ],
      },
      this.state.match.team_id
    );
    this.state.playbook.unshift(play);
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playbook');
    return play;
  }

  togglePlayFavorite(playId) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return;
    play.favorite = !play.favorite;
    play.updated_at = nowIso();
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playbook');
  }

  deletePlay(playId) {
    this.state.playbook = this.state.playbook.filter((p) => p.id !== playId);
    if (this.state.ui.activePlaybookId === playId) {
      this.state.ui.activePlaybookId = null;
      this.state.ui.activeStepIndex = 0;
    }
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playbook');
  }

  // ---- Part Notes & Goals ----
  updatePartNotes(partId, text) {
    const part = this.state.match.parts[partId];
    if (!part) return;
    part.notes = text;
    this.schedulePersist();
  }

  addQuickNote(text) {
    const clean = String(text || '').trim();
    if (!clean) return null;
    const part = this.getCurrentPart() || this.state.match.parts[`part${this.state.match.clock?.period || 1}`];
    if (!part) return null;
    const prefix = part.notes && part.notes.trim() ? `${part.notes.trim()}\n` : '';
    part.notes = `${prefix}- ${clean}`;
    this.notify('notes');
    return part;
  }

  togglePartNotes(partId) {
    const part = this.state.match.parts[partId];
    if (!part) return;
    part.notesOpen = !part.notesOpen;
    this.notify('notes', false);
  }

  addGoal({ partId, team, playerId = null, minute = null }) {
    const periodNum = this.state.match.clock?.period || 1;
    const targetId = PART_IDS.includes(partId) ? partId : `part${periodNum}`;
    const part = this.state.match.parts[targetId];
    if (!part) return null;
    const liveSec = this.getLiveElapsedSec();
    const min = minute !== null && minute !== '' ? Number(minute) : Math.max(1, Math.ceil((liveSec || 60) / 60));
    const player = playerId ? this.getPlayerById(playerId) : null;
    const goal = stampEntity(
      {
        team,
        playerId: team === 'home' ? player?.id || null : null,
        playerName: team === 'home' ? player?.name || 'Gol' : this.state.match.rival.name,
        minute: min,
      },
      this.state.match.team_id
    );
    part.goals.push(goal);
    this.syncScoreFromParts();
    this.notify('goal');
    return { partId: targetId, goal };
  }

  removeGoal(partId, goalId) {
    const part = this.state.match.parts[partId];
    if (!part) return;
    part.goals = part.goals.filter((g) => g.id !== goalId);
    this.syncScoreFromParts();
    this.notify('goal');
  }

  undoLastGoal() {
    const active = this.getCurrentPart();
    const order = active
      ? [active.id, ...PART_IDS.slice().reverse().filter((id) => id !== active.id)]
      : PART_IDS.slice().reverse();
    for (const pid of order) {
      const part = this.state.match.parts[pid];
      if (part?.goals?.length) {
        const removed = part.goals.pop();
        this.syncScoreFromParts();
        this.notify('goal');
        return removed;
      }
    }
    return null;
  }

  // ---- Robust Wall-Clock Timer & Period Control ----
  setMatchStatus(seg) {
    this.state.match.status = seg;
    this.notify('matchStatus');
  }

  getPeriodDurationSec() {
    return Math.max(10, Number(this.state.match.clock?.periodDurationSec) || DEFAULT_PERIOD_DURATION_SEC);
  }

  getRemainingPeriodSec(now = Date.now()) {
    return Math.max(0, this.getPeriodDurationSec() - this.getLiveElapsedSec(now));
  }

  getTestModeBadge() {
    const c = this.state.match.clock;
    if (!c?.testMode) return null;
    return `TEST ${formatDurationShort(this.getPeriodDurationSec())}`;
  }

  setPeriodDuration(seconds, { testMode = undefined } = {}) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    const nextSec = Math.max(10, Math.min(3600, Math.round(Number(seconds) || DEFAULT_PERIOD_DURATION_SEC)));
    c.periodDurationSec = nextSec;
    if (typeof testMode === 'boolean') {
      c.testMode = testMode;
    }
    this.state.match.partDurationMin = Number((nextSec / 60).toFixed(2));
    this.state.match.clock = c;

    const live = this.getLiveElapsedSec();
    if (live < nextSec) {
      c.periodEndAnnounced = false;
      if (this.state.ui.periodAlert?.type === 'PERIOD_ENDED') {
        this.state.ui.periodAlert = null;
      }
      if (nextSec - live > (Number(c.preEndWarningSec) || 0)) {
        c.periodWarningAnnounced = false;
        if (this.state.ui.periodAlert?.type === 'PERIOD_WARNING') {
          this.state.ui.periodAlert = null;
        }
      }
    }

    this.notify('clockConfig');
    return { periodDurationSec: c.periodDurationSec, testMode: c.testMode };
  }

  setTestMode(active) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    c.testMode = Boolean(active);
    this.state.match.clock = c;
    this.notify('clockConfig');
    return c.testMode;
  }

  setAutoPauseOnPeriodEnd(active) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    c.autoPauseOnPeriodEnd = Boolean(active);
    this.state.match.clock = c;
    this.notify('clockConfig');
    return c.autoPauseOnPeriodEnd;
  }

  setPreEndWarningSec(seconds) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    c.preEndWarningSec = Math.max(0, Math.min(60, Math.round(Number(seconds) || 0)));
    this.state.match.clock = c;
    const rem = this.getRemainingPeriodSec();
    if (c.preEndWarningSec === 0 || rem > c.preEndWarningSec) {
      c.periodWarningAnnounced = false;
    }
    this.notify('clockConfig');
    return c.preEndWarningSec;
  }

  markPeriodEnded({ elapsedSec = null, now = Date.now(), alert = null } = {}) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    const finalSec = elapsedSec !== null ? Math.max(0, Number(elapsedSec)) : this.getLiveElapsedSec(now);
    c.elapsedSec = finalSec;
    c.periodEndAnnounced = true;
    c.periodWarningAnnounced = true;
    if (c.autoPauseOnPeriodEnd) {
      c.running = false;
      c.lastTickAt = null;
    } else {
      c.lastTickAt = c.running ? now : null;
    }
    this.state.match.clock = c;
    if (alert) {
      this.state.ui.periodAlert = alert;
    }
    this.notify('periodEnded');
    return c;
  }

  markPeriodWarning({ alert = null } = {}) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    c.periodWarningAnnounced = true;
    this.state.match.clock = c;
    if (alert) {
      this.state.ui.periodAlert = alert;
    }
    this.notify('periodWarning');
    return c;
  }

  dismissPeriodAlert() {
    if (!this.state.ui.periodAlert) return;
    this.state.ui.periodAlert = null;
    this.notify('periodAlert', false);
  }

  pauseClock(now = Date.now()) {
    const c = this.state.match.clock;
    if (!c.running) return;
    c.elapsedSec = this.getLiveElapsedSec(now);
    c.running = false;
    c.lastTickAt = null;
    this.notify('timer');
  }

  resumeClock(now = Date.now()) {
    const c = this.state.match.clock;
    if (c.running) return;
    c.running = true;
    c.lastTickAt = now;
    this.notify('timer');
  }

  toggleTimer() {
    if (this.state.match.clock.running) this.pauseClock();
    else this.resumeClock();
  }

  startPeriod(periodNum, now = Date.now()) {
    const p = Math.max(1, Math.min(4, Number(periodNum) || 1));
    const prev = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    this.state.match.clock = {
      ...prev,
      period: p,
      elapsedSec: 0,
      running: true,
      lastTickAt: now,
      periodEndAnnounced: false,
      periodWarningAnnounced: false,
    };
    this.state.match.status = String(p);
    this.state.mode = `part${p}`;
    this.state.ui.activeDrawer = null;
    this.state.ui.periodAlert = null;

    // Evaluate quick readiness warnings (missing GK or empty slots)
    const part = this.state.match.parts[`part${p}`];
    const warnings = [];
    const tokens = part?.homeTokens || [];
    const gk = tokens.find((t) => t.slot === 'P' && t.playerId);
    if (!gk) warnings.push('falta portero');
    const emptyCount = tokens.filter((t) => !t.playerId).length;
    if (emptyCount > 0) warnings.push(`hay ${emptyCount} hueco${emptyCount > 1 ? 's' : ''} sin cubrir`);

    this.notify('periodStart');
    return { period: p, warnings };
  }

  endPeriod(now = Date.now()) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    const finalSec = this.getLiveElapsedSec(now);
    c.elapsedSec = finalSec;
    c.running = false;
    c.lastTickAt = null;
    this.state.ui.periodAlert = null;

    const currentP = c.period || 1;
    const curPart = this.state.match.parts[`part${currentP}`];
    const pendingSubsCount = curPart?.pendingSubs?.length || 0;
    const score = this.syncScoreFromParts();

    if (currentP >= 4) {
      c.periodEndAnnounced = true;
      c.periodWarningAnnounced = true;
      this.state.match.clock = c;
      this.state.match.status = 'FIN';
      this.notify('periodEnd');
      return { period: 4, isFinal: true, nextPeriod: null, score, pendingSubsCount };
    }

    const nextP = currentP + 1;
    this.state.match.clock = {
      ...c,
      period: nextP,
      elapsedSec: 0,
      running: false,
      lastTickAt: null,
      periodEndAnnounced: false,
      periodWarningAnnounced: false,
    };
    this.state.match.status = String(nextP);
    this.state.mode = `part${nextP}`;
    this.notify('periodEnd');
    return { period: currentP, isFinal: false, nextPeriod: nextP, score, pendingSubsCount };
  }

  tickTimer() {
    if (!this.state.match.clock?.running) return;
    this.notify('timerTick', false);
  }

  resetTimer() {
    const prev = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    this.state.match.clock = {
      ...prev,
      elapsedSec: 0,
      running: false,
      lastTickAt: null,
      periodEndAnnounced: false,
      periodWarningAnnounced: false,
    };
    this.state.ui.periodAlert = null;
    this.notify('timer');
  }

  adjustClockMinutes(deltaMin, now = Date.now()) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    const nextSec = Math.max(0, this.getLiveElapsedSec(now) + Number(deltaMin || 0) * 60);
    c.elapsedSec = nextSec;
    c.lastTickAt = c.running ? now : null;
    if (nextSec < c.periodDurationSec) {
      c.periodEndAnnounced = false;
      if (this.state.ui.periodAlert?.type === 'PERIOD_ENDED') this.state.ui.periodAlert = null;
      if (c.periodDurationSec - nextSec > (Number(c.preEndWarningSec) || 0)) {
        c.periodWarningAnnounced = false;
      }
    }
    this.state.match.clock = c;
    this.notify('timer');
    return nextSec;
  }

  setClockMinute(targetMin, now = Date.now()) {
    const c = normalizeClock(this.state.match.clock, this.state.match.partDurationMin);
    const nextSec = Math.max(0, Number(targetMin || 0) * 60);
    c.elapsedSec = nextSec;
    c.lastTickAt = c.running ? now : null;
    if (nextSec < c.periodDurationSec) {
      c.periodEndAnnounced = false;
      if (this.state.ui.periodAlert?.type === 'PERIOD_ENDED') this.state.ui.periodAlert = null;
      if (c.periodDurationSec - nextSec > (Number(c.preEndWarningSec) || 0)) {
        c.periodWarningAnnounced = false;
      }
    }
    this.state.match.clock = c;
    this.notify('timer');
    return nextSec;
  }

  // ---- Config / Rules / Roster / Matrix ----
  selectCompetitionProfile(profileId) {
    const prof = COMPETITION_PROFILES.find((p) => p.id === profileId);
    if (!prof) return;
    this.state.match.competitionRules = deepClone(prof);
    this.notify('config');
  }

  updateCompetitionRules(patch) {
    Object.assign(this.state.match.competitionRules, patch);
    this.notify('config');
  }

  updateBlueCardRules(patch) {
    Object.assign(this.state.match.competitionRules.blueCard, patch);
    this.notify('config');
  }

  updateLineupWeights(patch) {
    Object.assign(this.state.match.lineupWeights, patch);
    this.notify('config');
  }

  updateMatchMeta(patch) {
    Object.assign(this.state.match, patch);
    this.notify('config');
  }

  updatePlayer(playerId, patch) {
    const p = this.getPlayerById(playerId);
    if (!p) return;
    Object.assign(p, patch, { updated_at: nowIso() });
    this.notify('roster');
  }

  updatePlayerMatrix(playerId, slot, value) {
    if (!this.state.match.matrix[playerId]) this.state.match.matrix[playerId] = {};
    this.state.match.matrix[playerId][slot] = Math.max(1, Math.min(10, Number(value) || 5));
    this.notify('roster');
  }

  addPlayer({ name, number, primarySlot }) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const player = stampEntity(
      {
        id: uuidv4(),
        name: clean,
        number: Number(number) || this.state.match.players.length + 1,
        primarySlot: primarySlot || 'C',
        isGK: primarySlot === 'P',
        status: 'available',
        traits: { finalizacion: 6, balon_parado: 6, intensidad_def: 6, salida: 6, velocidad: 6, juego_aereo: 6, vision: 6 },
      },
      this.state.match.team_id
    );
    this.state.match.players.push(player);
    this.state.match.matrix[player.id] = { P: 2, DI: 6, C: 6, DD: 6, EI: 6, ED: 6, DC: 6, [primarySlot]: 9 };
    this.notify('roster');
    return player;
  }

  deletePlayer(playerId) {
    this.state.match.players = this.state.match.players.filter((p) => p.id !== playerId);
    delete this.state.match.matrix[playerId];
    [this.state.match.tacticBoard, ...Object.values(this.state.match.parts)].forEach((b) => {
      b.homeTokens.forEach((t) => {
        if (t.playerId === playerId) t.playerId = null;
      });
    });
    this.notify('roster');
  }

  async exportBundleJSON() {
    await this.persistNow();
    return this.storage.buildExportBundle(this.state.match, this.state.playbook);
  }

  async importBundleJSON(rawString) {
    const { match, playbook } = this.storage.parseImportBundle(rawString);
    match.score = { team: 0, rival: 0, events: [], ...(match.score || {}) };
    match.clock = normalizeClock(match.clock, match.partDurationMin);
    this.state.match = match;
    this.state.ui.periodAlert = null;
    if (playbook) this.state.playbook = playbook;
    await this.persistNow();
    this.notify('import', false);
  }

  async resetAll() {
    await this.storage.clearAll();
    this.undoStacks = {};
    this.redoStacks = {};
    this.state.match = createInitialMatchDoc();
    this.state.playbook = createSeedPlaybook();
    this.state.ui.periodAlert = null;
    await this.persistNow();
    this.notify('reset', false);
  }
}
