/**
 * Máquina de estados pura — Terrassa F7 Pro (Sideline Tablet v2).
 * 6 pantallas: 'tactic' | 'part1' | 'part2' | 'part3' | 'part4' | 'config'.
 * Persistencia Local-First sobre IndexedDB (StorageAdapter) con UUID, team_id y updated_at.
 */

import { DEFAULT_TEAM_ID, deepClone, nowIso, stampEntity, uuidv4, clamp01 } from '../utils/ids.js';
import {
  COMPETITION_PROFILES,
  DEFAULT_LINEUP_WEIGHTS,
  FORMATIONS,
  buildMatrixFromPlayers,
  buildRivalPositions,
  createSeedPlayers,
  normalizePlayer,
} from '../data/defaults.js';
import {
  buildPlayedCountsBeforePart,
  evaluateMatchWarnings,
  generateLineup,
  suggestBlueCardReplacement,
} from '../engines/lineupEngine.js';
import { createSeedPlaybook, resolvePlayToLineup } from '../engines/playbookEngine.js';
import { evaluateMatchAutomations } from '../services/matchAutomations.js';
import { computeTacticalMetrics, createTelemetryEvent } from '../services/tacticalMetrics.js';

export const MODES = ['tactic', 'part1', 'part2', 'part3', 'part4', 'config'];
export const PART_IDS = ['part1', 'part2', 'part3', 'part4'];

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
    ball: { x: 0.50, y: 0.50 },
    vectors: [],
    notes,
    notesOpen: false,
    briefingPlayId: null,
    briefingSummary: '',
    pendingSubs: [],
    lastBenchSnapshot: [],
    blueCardOriginPart: null,
    goals,
  };
}

function buildStarterMapFromPlayers(players, formationId = '3-3') {
  const form = FORMATIONS[formationId] || FORMATIONS['3-3'];
  const avail = (players || []).filter((p) => p.available !== false);
  const used = new Set();
  const map = {};
  form.positions.forEach((pos) => {
    const exact = avail.find((p) => !used.has(p.id) && (p.primaryPos || p.primarySlot) === pos.slot);
    const sec = avail.find((p) => !used.has(p.id) && (p.secondaryPos || []).includes(pos.slot));
    const any = avail.find((p) => !used.has(p.id));
    const pick = exact || sec || any || null;
    if (pick) {
      used.add(pick.id);
      map[pos.slot] = pick.id;
    } else {
      map[pos.slot] = null;
    }
  });
  return map;
}

export function createInitialMatchDoc(teamId = DEFAULT_TEAM_ID, customPlayers = null, customRival = null) {
  let players;
  let matrix;
  if (Array.isArray(customPlayers) && customPlayers.length > 0) {
    players = customPlayers.map((p) => normalizePlayer({ ...p, status: p.available === false ? 'injured' : 'available' }, teamId));
    matrix = buildMatrixFromPlayers(players);
  } else {
    const seeded = createSeedPlayers(teamId);
    players = seeded.players;
    matrix = seeded.matrix;
  }

  const rules = deepClone(COMPETITION_PROFILES[0]);
  const rivalFormation = customRival?.formation || '2-3-1';
  const starterMap = buildStarterMapFromPlayers(players, '3-3');

  const rivalDoc = customRival
    ? {
        name: customRival.name || 'RIVAL',
        color: customRival.color || '#0ea5e9',
        formation: rivalFormation,
        orientationFlipped: false,
        style: deepClone(customRival.style || { block: 'mid', buildUp: 'short', transitions: 'fast' }),
        threats: deepClone(customRival.threats || []),
      }
    : {
        name: 'RIVAL',
        color: '#0ea5e9',
        formation: rivalFormation,
        orientationFlipped: false,
        style: { block: 'mid', buildUp: 'short', transitions: 'fast' },
        threats: [],
      };

  // Arranque limpio: cero goles demo, cero flechas, cero notas previas, cero telemetría previa
  return stampEntity(
    {
      id: uuidv4(),
      name: `TERRASSA vs ${rivalDoc.name}`,
      homeName: 'TERRASSA',
      homeColor: '#d91b24',
      date: new Date().toISOString().slice(0, 10),
      competition: 'Liga F7',
      venue: '',
      partDurationMin: 15,
      periodDurationSec: 900,
      periodEndAnnounced: false,
      testMode: false,
      objective: 'win',
      status: '1',
      premises: '',

      score: { team: 0, rival: 0, events: [] },
      clock: { period: 1, elapsedSec: 0, running: false, lastTickAt: null },

      competitionRules: rules,
      lineupWeights: deepClone(DEFAULT_LINEUP_WEIGHTS),
      rival: rivalDoc,
      players,
      matrix,

      tacticBoard: {
        formationId: '3-3',
        homeTokens: buildHomeTokens(starterMap, '3-3'),
        awayTokens: buildRivalPositions(rivalFormation, false),
        extraItems: [],
        ball: { x: 0.50, y: 0.50 },
        vectors: [],
      },

      parts: {
        part1: createInitialPart('part1', 1, '3-3', starterMap, rivalFormation, '', []),
        part2: createInitialPart('part2', 2, '3-3', starterMap, rivalFormation, '', []),
        part3: createInitialPart('part3', 3, '3-3', starterMap, rivalFormation, '', []),
        part4: createInitialPart('part4', 4, '3-3', starterMap, rivalFormation, '', []),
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
      orientation: 'portrait',
      storageDriver: 'pending',

      match: createInitialMatchDoc(),
      playbook: createSeedPlaybook(),
      telemetry: [],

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
        editingPlayerId: null,
        dismissedSuggestionIds: [],
        keepRivalOnReset: true,
        activePlaybookId: null,
        activeStepIndex: 0,
        criticalUndo: null, // { label, kind }
      },
    };
  }

  async hydrate() {
    const driver = await this.storage.init();
    this.state.storageDriver = driver;

    // Audio settings persist independently of match reset
    const savedVoice = await this.storage.getMeta?.('voicePrefs');
    if (savedVoice && typeof savedVoice === 'object') {
      this.state.voice = { ...this.state.voice, ...savedVoice, listening: false };
    }

    // Load persistent players store first (never wiped on match reset)
    let savedPlayers = (await this.storage.loadPlayers?.()) || [];
    if (savedPlayers.length > 0) {
      savedPlayers = savedPlayers.map((p) => normalizePlayer(p, this.state.match.team_id));
    } else {
      savedPlayers = this.state.match.players.map((p) => normalizePlayer(p, this.state.match.team_id));
      await this.storage.savePlayers?.(savedPlayers);
    }

    const savedMatch = await this.storage.loadActiveMatch();
    if (savedMatch && savedMatch.tacticBoard && savedMatch.parts) {
      savedMatch.score = { team: 0, rival: 0, events: [], ...(savedMatch.score || {}) };
      savedMatch.clock = {
        period: 1,
        elapsedSec: 0,
        running: false,
        lastTickAt: null,
        ...(savedMatch.clock || {}),
      };
      savedMatch.periodDurationSec = Number(savedMatch.periodDurationSec) || (savedMatch.testMode ? 90 : 900);
      savedMatch.periodEndAnnounced = Boolean(savedMatch.periodEndAnnounced);
      savedMatch.testMode = Boolean(savedMatch.testMode);
      savedMatch.players = savedPlayers.map((sp) => {
        const prev = (savedMatch.players || []).find((mp) => mp.id === sp.id);
        return normalizePlayer(
          prev ? { ...sp, status: prev.status || sp.status } : sp,
          savedMatch.team_id
        );
      });
      savedMatch.matrix = buildMatrixFromPlayers(savedMatch.players, savedMatch.matrix);
      this.state.match = savedMatch;
      this.syncScoreFromParts();
    } else {
      this.state.match = createInitialMatchDoc(this.state.match.team_id, savedPlayers);
      await this.storage.saveMatch(this.state.match);
    }

    // Load matchTelemetry for active match
    this.state.telemetry = (await this.storage.loadTelemetry?.(this.state.match.id)) || [];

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
    this.persistTimer = window.setTimeout(() => {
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

  getLiveElapsedSec() {
    const c = this.state.match.clock || { elapsedSec: 0, running: false, lastTickAt: null };
    return (Number(c.elapsedSec) || 0) + (c.running && c.lastTickAt ? Math.max(0, (Date.now() - c.lastTickAt) / 1000) : 0);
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
    const partDur = Number(this.state.match.partDurationMin) || 15;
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
    const currentPeriod = this.state.match.clock?.period || 1;
    const estMinutes = parts.reduce((acc, pNum) => {
      if (pNum < currentPeriod) return acc + partDur;
      if (pNum === currentPeriod) return acc + Math.min(partDur, liveMin);
      return acc;
    }, 0);
    return {
      partsPlayed: parts,
      partsCount: parts.length,
      goals,
      estMinutes,
      meetsMin: parts.length >= minReq,
      minReq,
    };
  }

  // ---- Voz (persistida en meta; no se borra al resetear partido) ----
  _persistVoicePrefs() {
    this.storage.setMeta?.('voicePrefs', {
      mode: this.state.voice.mode,
      muteInExplain: this.state.voice.muteInExplain,
    }).catch(() => {});
  }

  setVoiceMode(mode) {
    if (!['off', 'alerts', 'all'].includes(mode)) return;
    this.state.voice.mode = mode;
    this._persistVoicePrefs();
    this.notify('voice', false);
  }

  toggleVoiceMuteInExplain() {
    this.state.voice.muteInExplain = !this.state.voice.muteInExplain;
    this._persistVoicePrefs();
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
    if ((status === 'blue_card' || status === 'injured') && part && tokenId) {
      if (status === 'blue_card') part.blueCardOriginPart = part.id;
      const token = part.homeTokens.find((t) => t.id === tokenId);
      const benchIds = this.getBenchPlayers(part).map((bp) => bp.id);
      const history = buildPlayedCountsBeforePart(this.state.match.parts, part.number - 1);
      const suggestion = suggestBlueCardReplacement({
        lockedPlayerId: playerId,
        slot: token?.slot || p.primaryPos || p.primarySlot,
        benchIds,
        players: this.state.match.players,
        matrix: this.state.match.matrix,
        history,
        rules: this.state.match.competitionRules,
        weights: this.state.match.lineupWeights,
      });
      this.state.ui.blueCardPrompt = {
        playerId,
        slot: token?.slot || p.primaryPos || p.primarySlot,
        tokenId,
        partId: part.id,
        kind: status,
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

  pauseClock() {
    const c = this.state.match.clock;
    if (!c.running) return;
    c.elapsedSec = this.getLiveElapsedSec();
    c.running = false;
    c.lastTickAt = null;
    this.notify('timer');
  }

  resumeClock() {
    const c = this.state.match.clock;
    if (c.running) return;
    c.running = true;
    c.lastTickAt = Date.now();
    this.notify('timer');
  }

  toggleTimer() {
    if (this.state.match.clock.running) this.pauseClock();
    else this.resumeClock();
  }

  startPeriod(periodNum) {
    const p = Math.max(1, Math.min(4, Number(periodNum) || 1));
    this.state.match.clock = {
      period: p,
      elapsedSec: 0,
      running: true,
      lastTickAt: Date.now(),
    };
    this.state.match.periodEndAnnounced = false;
    this.state.match.status = String(p);
    this.state.mode = `part${p}`;
    this.state.ui.activeDrawer = null;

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

  endPeriod() {
    const c = this.state.match.clock;
    const finalSec = this.getLiveElapsedSec();
    c.elapsedSec = finalSec;
    c.running = false;
    c.lastTickAt = null;
    this.state.match.periodEndAnnounced = true;

    const currentP = c.period || 1;
    const curPart = this.state.match.parts[`part${currentP}`];
    const pendingSubsCount = curPart?.pendingSubs?.length || 0;
    const score = this.syncScoreFromParts();

    if (currentP >= 4) {
      this.state.match.status = 'FIN';
      this.notify('periodEnd');
      return { period: 4, isFinal: true, nextPeriod: null, score, pendingSubsCount };
    }

    const nextP = currentP + 1;
    this.state.match.clock = { period: nextP, elapsedSec: 0, running: false, lastTickAt: null };
    this.state.match.periodEndAnnounced = false;
    this.state.match.status = String(nextP);
    this.state.mode = `part${nextP}`;
    this.notify('periodEnd');
    return { period: currentP, isFinal: false, nextPeriod: nextP, score, pendingSubsCount };
  }

  checkPeriodEndAnnouncement() {
    const m = this.state.match;
    const c = m.clock || { period: 1, elapsedSec: 0, running: false };
    const duration = Number(m.periodDurationSec) || (m.testMode ? 90 : 900);
    if (!c.running || m.periodEndAnnounced) return null;
    const live = this.getLiveElapsedSec();
    if (live < duration) return null;

    m.periodEndAnnounced = true;
    c.elapsedSec = duration;
    c.running = false;
    c.lastTickAt = null;

    const currentP = c.period || 1;
    const curPart = m.parts[`part${currentP}`];
    const pendingSubsCount = curPart?.pendingSubs?.length || 0;
    const score = this.syncScoreFromParts();
    const isFinal = currentP >= 4;
    if (isFinal) m.status = 'FIN';

    this.recordTelemetry({
      trigger: 'period_end',
      suggestionId: `period_end_${currentP}`,
      priority: 'critical',
      outcome: 'applied',
    });

    this.notify('periodEndReached');
    return { period: currentP, isFinal, score, pendingSubsCount, duration };
  }

  tickTimer() {
    if (!this.state.match.clock?.running) return;
    this.notify('timerTick', false);
  }

  resetTimer() {
    const p = this.state.match.clock?.period || 1;
    this.state.match.clock = {
      period: p,
      elapsedSec: 0,
      running: false,
      lastTickAt: null,
    };
    this.state.match.periodEndAnnounced = false;
    this.notify('timer');
  }

  adjustClockMinutes(deltaMin) {
    const c = this.state.match.clock || { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
    const nextSec = Math.max(0, this.getLiveElapsedSec() + Number(deltaMin || 0) * 60);
    c.elapsedSec = nextSec;
    c.lastTickAt = c.running ? Date.now() : null;
    const dur = Number(this.state.match.periodDurationSec) || 900;
    if (nextSec < dur) this.state.match.periodEndAnnounced = false;
    this.state.match.clock = c;
    this.notify('timer');
    return nextSec;
  }

  setClockMinute(targetMin) {
    const c = this.state.match.clock || { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
    const nextSec = Math.max(0, Number(targetMin || 0) * 60);
    c.elapsedSec = nextSec;
    c.lastTickAt = c.running ? Date.now() : null;
    const dur = Number(this.state.match.periodDurationSec) || 900;
    if (nextSec < dur) this.state.match.periodEndAnnounced = false;
    this.state.match.clock = c;
    this.notify('timer');
    return nextSec;
  }

  setPeriodDuration(seconds, { testMode = undefined } = {}) {
    const nextSec = Math.max(10, Math.min(3600, Math.round(Number(seconds) || 900)));
    this.state.match.periodDurationSec = nextSec;
    this.state.match.partDurationMin = Math.round((nextSec / 60) * 100) / 100;
    if (typeof testMode === 'boolean') {
      this.state.match.testMode = testMode;
      if (this.state.match.clock) this.state.match.clock.testMode = testMode;
    }
    if (this.getLiveElapsedSec() < nextSec) {
      this.state.match.periodEndAnnounced = false;
    }
    this.notify('timer');
    return { periodDurationSec: nextSec, testMode: Boolean(this.state.match.testMode) };
  }

  getPeriodDurationSec() {
    return Math.max(10, Number(this.state.match.periodDurationSec) || 900);
  }

  // ---- Telemetry & Match Automations ----
  recordTelemetry(payload = {}) {
    const ev = createTelemetryEvent({
      matchId: this.state.match.id,
      teamId: this.state.match.team_id,
      period: this.state.match.clock?.period || 1,
      ...payload,
    });
    if (!Array.isArray(this.state.telemetry)) this.state.telemetry = [];
    this.state.telemetry.push(ev);
    this.storage.addTelemetryEvent?.(ev).catch(() => {});
    return ev;
  }

  getTacticalMetrics() {
    return computeTacticalMetrics(this.state.telemetry || []);
  }

  getActiveAutomations() {
    const dismissed = new Set(this.state.ui.dismissedSuggestionIds || []);
    return evaluateMatchAutomations({
      match: this.state.match,
      mode: this.state.mode,
      liveElapsedSec: this.getLiveElapsedSec(),
      dismissedIds: dismissed,
    });
  }

  applySuggestion(suggestion) {
    if (!suggestion) return false;
    this.recordTelemetry({
      trigger: suggestion.trigger,
      suggestionId: suggestion.id,
      priority: suggestion.priority,
      outcome: 'applied',
    });

    if (suggestion.actionType === 'apply_replacement' && suggestion.replacement) {
      const { tokenId, inPlayerId } = suggestion.replacement;
      const part = this.getCurrentPart() || this.state.match.parts[`part${this.state.match.clock?.period || 1}`];
      const tok = part?.homeTokens?.find((t) => t.id === tokenId);
      if (tok) {
        this.pushHistory();
        tok.playerId = inPlayerId;
        this.state.ui.blueCardPrompt = null;
        this.notify('swap');
        return true;
      }
    }
    if (suggestion.actionType === 'apply_strategy' && suggestion.applyPayload) {
      this.applyStrategyPayload(suggestion.applyPayload);
      return true;
    }
    if (suggestion.actionType === 'end_period') {
      this.endPeriod();
      return true;
    }
    if (suggestion.actionType === 'open_lineup') {
      this.setDrawer('lineup');
      return true;
    }
    if (suggestion.actionType === 'open_players') {
      this.setDrawer('players');
      return true;
    }
    return false;
  }

  dismissSuggestion(suggestion) {
    if (!suggestion?.id) return false;
    if (!Array.isArray(this.state.ui.dismissedSuggestionIds)) {
      this.state.ui.dismissedSuggestionIds = [];
    }
    if (!this.state.ui.dismissedSuggestionIds.includes(suggestion.id)) {
      this.state.ui.dismissedSuggestionIds.push(suggestion.id);
    }
    this.recordTelemetry({
      trigger: suggestion.trigger,
      suggestionId: suggestion.id,
      priority: suggestion.priority,
      outcome: 'dismissed',
    });
    this.notify('automation', false);
    return true;
  }

  // ---- Reset Limpio & Simulación Test 4 × 90 s ----
  async resetMatch({ keepRival = true } = {}) {
    const prevRival = keepRival ? deepClone(this.state.match.rival) : null;
    const cleanPlayers = (this.state.match.players || []).map((p) =>
      normalizePlayer(
        { ...p, status: p.available === false ? 'injured' : 'available' },
        this.state.match.team_id
      )
    );
    const oldMatchId = this.state.match.id;
    await this.storage.clearTelemetry?.(oldMatchId);

    this.undoStacks = {};
    this.redoStacks = {};
    this.state.telemetry = [];
    this.state.ui.dismissedSuggestionIds = [];
    this.state.ui.blueCardPrompt = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.notesOpen = false;
    this.state.overlays.activeMoment = null;

    this.state.match = createInitialMatchDoc(this.state.match.team_id, cleanPlayers, prevRival);
    this.state.mode = 'tactic';
    this.state.previousMode = 'tactic';
    // Strictly preserve players & audio prefs
    await this.storage.savePlayers?.(cleanPlayers);
    await this.storage.saveMatch(this.state.match);
    this.notify('reset', false);
    return this.state.match;
  }

  async loadTestSimulation90() {
    const cleanPlayers = (this.state.match.players || []).map((p) =>
      normalizePlayer(
        { ...p, status: p.available === false ? 'injured' : 'available' },
        this.state.match.team_id
      )
    );
    const rivalTest = {
      name: 'TEST-F7',
      color: '#0ea5e9',
      formation: '2-2-2',
      style: { block: 'high', buildUp: 'direct', transitions: 'fast' },
      threats: [
        { pieceId: 'riv_6', zone: 'Izq.', tags: ['Velocidad', 'Peligro'] },
        { pieceId: 'riv_7', zone: 'Der.', tags: ['Gol', '1v1'] },
      ],
    };
    const oldMatchId = this.state.match.id;
    await this.storage.clearTelemetry?.(oldMatchId);

    this.undoStacks = {};
    this.redoStacks = {};
    this.state.telemetry = [];
    this.state.ui.dismissedSuggestionIds = [];
    this.state.ui.blueCardPrompt = null;
    this.state.ui.activeDrawer = null;

    const doc = createInitialMatchDoc(this.state.match.team_id, cleanPlayers, rivalTest);
    doc.testMode = true;
    doc.periodDurationSec = 90;
    doc.partDurationMin = 1.5;
    doc.name = 'SIMULACIÓN 4×90s';
    doc.periodEndAnnounced = false;
    doc.clock = { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
    this.state.match = doc;
    this.state.mode = 'part1';
    this.state.previousMode = 'part1';

    await this.storage.savePlayers?.(cleanPlayers);
    await this.storage.saveMatch(this.state.match);
    this.notify('reset', false);
    return doc;
  }

  // ---- Config / Rules / Roster (persistent players store) ----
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

  _persistPlayers() {
    this.storage.savePlayers?.(this.state.match.players).catch(() => {});
  }

  updatePlayer(playerId, patch) {
    const idx = this.state.match.players.findIndex((pl) => pl.id === playerId);
    if (idx < 0) return;
    const merged = normalizePlayer(
      {
        ...this.state.match.players[idx],
        ...patch,
        dorsal: patch.dorsal ?? patch.number ?? this.state.match.players[idx].dorsal,
        primaryPos: patch.primaryPos ?? patch.primarySlot ?? this.state.match.players[idx].primaryPos,
      },
      this.state.match.team_id
    );
    this.state.match.players[idx] = merged;
    this.state.match.matrix = buildMatrixFromPlayers(this.state.match.players, this.state.match.matrix);
    this._persistPlayers();
    this.notify('roster');
  }

  togglePlayerSecondaryPos(playerId, pos) {
    const p = this.getPlayerById(playerId);
    if (!p || pos === (p.primaryPos || p.primarySlot)) return;
    const cur = Array.isArray(p.secondaryPos) ? [...p.secondaryPos] : [];
    const next = cur.includes(pos) ? cur.filter((x) => x !== pos) : [...cur, pos];
    this.updatePlayer(playerId, { secondaryPos: next });
  }

  updatePlayerSkill(playerId, skillKey, value) {
    const p = this.getPlayerById(playerId);
    if (!p) return;
    const clamped = Math.max(1, Math.min(5, Math.round(Number(value) || 3)));
    const nextSkills = { ...(p.skills || {}), [skillKey]: clamped };
    this.updatePlayer(playerId, { skills: nextSkills });
  }

  updatePlayerMatrix(playerId, slot, value) {
    if (!this.state.match.matrix[playerId]) this.state.match.matrix[playerId] = {};
    this.state.match.matrix[playerId][slot] = Math.max(1, Math.min(10, Number(value) || 5));
    this.notify('roster');
  }

  addPlayer({ name, number, dorsal, primarySlot, primaryPos }) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const pos = primaryPos || primarySlot || 'C';
    const num = Number(dorsal ?? number) || this.state.match.players.length + 1;
    const player = normalizePlayer(
      {
        id: uuidv4(),
        name: clean,
        dorsal: num,
        primaryPos: pos,
        secondaryPos: [],
        available: true,
        status: 'available',
        skills: { ritmo: 3, gol: 3, defensa: 3, pase: 3, unoVsUno: 3, balonParado: 3 },
      },
      this.state.match.team_id
    );
    this.state.match.players.push(player);
    this.state.match.matrix = buildMatrixFromPlayers(this.state.match.players, this.state.match.matrix);
    this._persistPlayers();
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
    this._persistPlayers();
    this.notify('roster');
  }

  exportPlayersJSON() {
    return this.storage.buildPlayersExportJSON(this.state.match.players, this.state.match.team_id);
  }

  async importPlayersJSON(rawString) {
    const imported = this.storage.parsePlayersImportJSON(rawString);
    const normalized = imported.map((p) => normalizePlayer(p, this.state.match.team_id));
    if (!normalized.length) throw new Error('La plantilla importada está vacía.');
    this.state.match.players = normalized;
    this.state.match.matrix = buildMatrixFromPlayers(normalized, this.state.match.matrix);
    await this.storage.savePlayers(normalized);
    this.notify('roster');
    return normalized.length;
  }

  exportRivalJSON() {
    return this.storage.buildRivalExportJSON(this.state.match.rival);
  }

  importRivalJSON(rawString) {
    const r = this.storage.parseRivalImportJSON(rawString);
    this.state.match.rival = {
      ...this.state.match.rival,
      ...r,
    };
    this.setRivalFormation(r.formation);
    this.state.match.rival.threats = r.threats;
    this.notify('rival');
    return r;
  }

  async exportBundleJSON() {
    await this.persistNow();
    return this.storage.buildExportBundle(this.state.match, this.state.playbook, this.state.match.players, this.state.telemetry);
  }

  async importBundleJSON(rawString) {
    const { match, players, playbook, telemetry } = this.storage.parseImportBundle(rawString);
    this.state.match = match;
    if (Array.isArray(players) && players.length > 0) {
      const normalized = players.map((p) => normalizePlayer(p, match.team_id));
      this.state.match.players = normalized;
      this.state.match.matrix = buildMatrixFromPlayers(normalized, match.matrix);
      await this.storage.savePlayers(normalized);
    }
    if (playbook) this.state.playbook = playbook;
    if (Array.isArray(telemetry)) this.state.telemetry = telemetry;
    await this.persistNow();
    this.notify('import', false);
  }

  async resetAll() {
    await this.storage.clearAll();
    this.undoStacks = {};
    this.redoStacks = {};
    this.state.telemetry = [];
    this.state.ui.dismissedSuggestionIds = [];
    this.state.match = createInitialMatchDoc();
    this.state.playbook = createSeedPlaybook();
    await this.storage.savePlayers(this.state.match.players);
    await this.persistNow();
    this.notify('reset', false);
  }
}
