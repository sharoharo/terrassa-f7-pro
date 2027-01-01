/**
 * Máquina de estados pura — Terrassa F7 Pro (Sideline Tablet v2).
 * 6 pantallas: 'tactic' | 'part1' | 'part2' | 'part3' | 'part4' | 'config'.
 * Persistencia Local-First sobre IndexedDB (StorageAdapter) con UUID, team_id y updated_at.
 */

import { DEFAULT_TEAM_ID, deepClone, nowIso, stampEntity, uuidv4, clamp01 } from '../utils/ids.js';
import {
  CALLUP_STATUS_META,
  COMPETITION_PROFILES,
  DEFAULT_LINEUP_WEIGHTS,
  F7_POSITIONS,
  FORMATIONS,
  KEY_EVENT_META,
  MATCH_FORMAT_PRESETS,
  OFFICIAL_SQUAD_VERSION,
  applyOfficialProfilesPreservingDorsals,
  buildMatrixFromPlayers,
  buildRivalPositions,
  buildSubWindowsForMode,
  createBlankTeamDraft,
  createSeedPlayers,
  createSeedTeam,
  migrateLegacySeedPlayers,
  normalizePlayer,
  normalizeTeam,
} from '../data/defaults.js';
import {
  buildPlayedCountsBeforePart,
  evaluateLineupMatchups,
  evaluateMatchWarnings,
  generateLineup,
  getPlayersAtMinPeriodsRisk,
  suggestBlueCardReplacement,
  validateSubFutureImpact,
} from '../engines/lineupEngine.js';
import {
  buildHalfTimeBriefing,
  isSuggestionSuppressed,
  previewLiveSubstitutionImpact,
  scoreSuggestionPriority,
} from '../services/matchAutomations.js';
import {
  ABP_SCENE_TEMPLATES,
  createSeedPlaybook,
  mergeMissingSeedPlays,
  mirrorStepHorizontally,
  normalizeForSpeech,
  rankPlaysForRival,
  resolvePlayToLineup,
} from '../engines/playbookEngine.js';
import { buildRivalChangeProposal, computeStrategyRecommendation } from '../engines/strategyEngine.js';
import {
  DEFAULT_TRAINING_SESSION_IDS,
  TRAINING_DRILLS,
  TRAINING_SESSION_TEMPLATES,
  advanceTrainingTimerPhase,
  createTrainingSessionRecord,
  createTrainingTimerState,
  formatShortDateEs,
  generateBalancedSession75,
  getTrainingDrillById,
  resolveDrillToPlayers,
  resolveTrainingForTeam,
  tickTrainingTimer,
} from '../engines/trainingEngine.js';
import {
  adjustClockMinutes as sliceAdjustClockMinutes,
  checkPeriodEndAnnouncement as sliceCheckPeriodEnd,
  checkPreEndWarning as sliceCheckPreEnd,
  checkQuarterTimeAnnouncement as sliceCheckQuarter,
  formatDurationShort,
  getPeriodCount as sliceGetPeriodCount,
  getQuarterCheckpoints,
  getLiveElapsedSec as sliceGetLiveElapsedSec,
  getPeriodDurationSec as sliceGetPeriodDurationSec,
  normalizePeriodCount,
  pauseClock as slicePauseClock,
  resetClock as sliceResetClock,
  resumeClock as sliceResumeClock,
  setClockMinute as sliceSetClockMinute,
  setPeriodDuration as sliceSetPeriodDuration,
} from './slices/clockSlice.js';
import {
  addPlayerToMatch,
  closeOpenPartStints,
  deletePlayerFromMatch,
  ensurePartStintsInitialized,
  findHomePlayerByDorsal as sliceFindHomeByDorsal,
  findPlayerByNameOrDorsal as sliceFindByNameOrDorsal,
  getPlayerMatchStats as sliceGetPlayerStats,
  reconcilePartStintsWithTokens,
  updatePlayerInMatch,
} from './slices/playersSlice.js';
import {
  getAutomationsList,
  getMetricsSummary,
  recordTelemetryEntry,
} from './slices/telemetrySlice.js';
import { buildMatchArchiveReport, filterMatchHistory } from './slices/matchHistorySlice.js';

export { formatDurationShort };
export const APP_MODES = ['match', 'training'];
export const NAV_STAGES = [
  'team-select',
  'team-editor',
  'team-hub',
  'training-menu',
  'training-exec',
  'match-menu',
  'match-create',
  'match-exec',
];
export const MODES = ['part1', 'part2', 'part3', 'part4', 'config'];
export const PART_IDS = ['part1', 'part2', 'part3', 'part4'];

function createEmptyTrainingBoard() {
  return {
    id: 'training_board',
    formationId: '3-3',
    homeTokens: [],
    awayTokens: [],
    extraItems: [],
    zones: [],
    vectors: [],
    ball: { x: 0.5, y: 0.5 },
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
    ball: { x: 0.50, y: 0.50 },
    vectors: [],
    notes,
    notesOpen: false,
    briefingPlayId: null,
    briefingSummary: '',
    pendingSubs: [],
    stints: [],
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
    const sec = avail
      .filter((p) => !used.has(p.id) && (p.secondaryPos || []).includes(pos.slot))
      .sort((a, b) => (a.secondaryPos || []).indexOf(pos.slot) - (b.secondaryPos || []).indexOf(pos.slot))[0];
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

export function createInitialMatchDoc(teamId = DEFAULT_TEAM_ID, customPlayers = null, customRival = null, teamMeta = null) {
  let players;
  let matrix;
  if (Array.isArray(customPlayers) && customPlayers.length > 0) {
    players = customPlayers.map((p) => normalizePlayer({ ...p, status: p.available === false ? 'injured' : (p.status || 'available') }, teamId));
    matrix = buildMatrixFromPlayers(players);
  } else {
    const seeded = createSeedPlayers(teamId);
    players = seeded.players;
    matrix = seeded.matrix;
  }

  const rules = deepClone(COMPETITION_PROFILES[0]);
  const homeFormation = FORMATIONS[teamMeta?.defaultFormation] ? teamMeta.defaultFormation : '3-3';
  const homeName = String(teamMeta?.shortName || teamMeta?.name || 'TERRASSA').trim().toUpperCase().slice(0, 18) || 'TERRASSA';
  const homeColor = teamMeta?.color || '#d91b24';
  const rivalFormation = customRival?.formation || '2-3-1';
  const starterMap = buildStarterMapFromPlayers(players, homeFormation);

  const rivalDoc = customRival
    ? {
        name: customRival.name || 'RIVAL',
        color: customRival.color || '#0ea5e9',
        formation: rivalFormation,
        orientationFlipped: false,
        style: deepClone(customRival.style || { block: 'mid', buildUp: 'short', transitions: 'fast' }),
        threats: deepClone(customRival.threats || []),
        notes: String(customRival.notes || ''),
      }
    : {
        name: 'RIVAL',
        color: '#0ea5e9',
        formation: rivalFormation,
        orientationFlipped: false,
        style: { block: 'mid', buildUp: 'short', transitions: 'fast' },
        threats: [],
        notes: '',
      };

  // Arranque limpio: cero goles demo, cero flechas, cero notas previas, cero telemetría previa
  return stampEntity(
    {
      id: uuidv4(),
      name: `${homeName} vs ${rivalDoc.name}`,
      homeName,
      homeColor,
      date: new Date().toISOString().slice(0, 10),
      competition: 'Liga F7',
      formatPresetId: 'liga_f7',
      periodCount: 4,
      changesMode: 'normativa',
      blueCardLocksRest: true,
      strictNormative: true,
      venue: '',
      partDurationMin: 15,
      periodDurationSec: 900,
      periodEndAnnounced: false,
      preEndWarningSec: 15,
      preEndAnnounced: false,
      announcedQuarters: [],
      autoPauseOnPeriodEnd: true,
      p4SubWindowEnabled: true,
      p4SubWindowFraction: 0.5,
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
      matchPlanPlayIds: [],
      keyEvents: [],

      tacticBoard: {
        formationId: homeFormation,
        homeTokens: buildHomeTokens(starterMap, homeFormation),
        awayTokens: buildRivalPositions(rivalFormation, false),
        extraItems: [],
        ball: { x: 0.50, y: 0.50 },
        vectors: [],
      },

      parts: {
        part1: createInitialPart('part1', 1, homeFormation, starterMap, rivalFormation, '', []),
        part2: createInitialPart('part2', 2, homeFormation, starterMap, rivalFormation, '', []),
        part3: createInitialPart('part3', 3, homeFormation, starterMap, rivalFormation, '', []),
        part4: createInitialPart('part4', 4, homeFormation, starterMap, rivalFormation, '', []),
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
    this.trainingPersistTimer = null;

    const initialTeam = createSeedTeam(DEFAULT_TEAM_ID);

    this.state = {
      appMode: 'match', // 'match' | 'training' (strictly isolated HUD, clock, board & IndexedDB stores)
      mode: 'part1', // 'part1' | 'part2' | 'part3' | 'part4' | 'config'
      previousMode: 'part1',
      orientation: 'portrait',
      storageDriver: 'pending',

      teams: [initialTeam],
      activeTeamId: initialTeam.id,
      teamMatches: [],
      trainingTemplates: [],

      match: createInitialMatchDoc(initialTeam.id, initialTeam.players, null, initialTeam),
      training: {
        mode: 'training',
        board: createEmptyTrainingBoard(),
        speaking: false,
      },
      playbook: createSeedPlaybook(),
      telemetry: [],
      matchHistory: [],
      historyIncludeTests: false,
      syncConfig: { enabled: false, url: '', anonKey: '', teamId: DEFAULT_TEAM_ID, accessToken: '' },

      overlays: {
        lanes: false,
        press: false,
        block: false,
        names: true,
        roles: false,
        activeMoment: null,
      },

      voice: {
        mode: 'alerts', // 'off' | 'alerts' | 'all'
        muteInExplain: true,
        listening: false,
        voiceURI: '',
        voiceRate: 0.98,
        quarterAlertsEnabled: true,
      },

      tool: {
        active: 'move', // 'move' | 'zone' | 'line' | 'curve' | 'dashed' | 'freehand' | 'ball' | 'rival' | 'cone'
        color: '#facc15',
        width: 3.2,
      },

      ui: {
        selectedVectorId: null,
        selectedTokenId: null,
        selectedTokenTeam: null,
        benchSwapPlayerId: null,
        pitchSwapTokenId: null,
        subHoverPreview: null,
        activeDrawer: null, // null | 'lineup' | 'playbook' | 'players' | 'assistant' | 'rivalStyle' | 'score' | 'goal' | 'modePicker' | 'voiceHelp'
        strategyExpanded: false,
        configTab: 'data', // 'data' | 'history' | 'scouting' | 'rules' | 'squad' | 'sync'
        blueCardPrompt: null,
        explainMode: false,
        explainLocked: true,
        explainNotesOpen: false,
        teamVisible: true,
        rivalVisible: true,
        rivalHidden: false,
        screenLocked: false,
        leftRailOpen: false,
        rightRailOpen: false,
        notesOpen: false,
        editingPlayerId: null,
        dismissedSuggestionIds: [],
        keepRivalOnReset: true,
        pitchZoom: 'full', // 'full' | 'attack' | 'defense'
        playbookFilter: 'ALL',
        playbookSearch: '',
        editingPlayId: null,
        editingPlayStep: 0,
        zoneLabel: '2×1',
        zoneShape: 'rect',
        activePlaybookId: null,
        activeStepIndex: 0,
        activePlayAssignments: [],
        activePlayMirrored: false,
        activePlayRolesCardOpen: false,
        playAnimPlaying: false,
        playAnimLoop: false,
        playAnimSpeed: 1,
        speakingPlayId: null,
        guidedBriefingActive: false,
        guidedSpotlightPlayerIds: [],
        sessionDecisions: {
          entries: [],
          lastApplied: null,
          rivalEpoch: 0,
          suppressed: {},
        },
        lastRivalAnalysis: null,
        criticalUndo: null,
        breakTimer: null,
        breakBriefingOpen: true,
        clockResetArmedUntil: 0,
        setupWizard: null,
        showRailLabels: false,
        gestureGuideSeen: false,
        gestureGuideOpen: false,
        gestureGuideStep: 0,
        partsOverviewOpen: false,
        partsQuickOpen: false,
        lockerBriefingOpen: false,
        lockerBriefingSlide: 0,
        lockerPlayIndex: 0,
        lockerStepIndex: 0,
        lockerPlayPlaying: false,
        lockerAutoAdvance: false,
        trainingOpen: false,
        trainingPlannerTab: 'drills', // 'drills' | 'planner' | 'attendance'
        trainingCategory: 'SESSION',
        trainingSearchQuery: '',
        trainingMaxPlayers: 'all',
        trainingMaterialFilter: 'all',
        trainingVoiceEnabled: true,
        trainingSelectedId: TRAINING_DRILLS[0].id,
        trainingSeries: TRAINING_DRILLS[0].series,
        trainingWorkSec: TRAINING_DRILLS[0].workSec,
        trainingRestSec: TRAINING_DRILLS[0].restSec,
        trainingSessionIds: [...DEFAULT_TRAINING_SESSION_IDS],
        trainingSessionSeed: 0,
        trainingSessionName: '',
        trainingSessionDate: new Date().toISOString().slice(0, 10),
        trainingActiveSessionId: null,
        trainingSavedSessions: [],
        trainingHistoryScope: 'week', // 'week' | 'month' | 'all'
        trainingAttendance: {},
        trainingPlayerNotes: [],
        trainingActive: null,
        resolvedTraining: null,
        trainingDrillIndex: 0,
        trainingMenuFilter: 'all', // 'all' | 'team'
        navStage: 'match-exec', // 'team-select' | 'team-editor' | 'team-hub' | 'training-menu' | 'training-exec' | 'match-menu' | 'match-create' | 'match-exec'
        teamEditor: null, // null | { mode: 'create'|'edit', required: boolean, draft: Team, editingPlayerId: string|null, error: string }
        matchCreateDraft: null, // null | { presetId, periodCount, periodDurationSec, rivalName, rivalColor, rivalFormation, callup: {} }
        launchPickerOpen: false,
        showLaunchPickerPref: true,
      },
    };
  }

  _normalizeMatchFormat(match) {
    if (!match) return;
    if (!Array.isArray(match.matchPlanPlayIds)) {
      match.matchPlanPlayIds = [];
    }
    if (!Array.isArray(match.keyEvents)) {
      match.keyEvents = [];
    }
    if (!match.competitionRules || typeof match.competitionRules !== 'object') {
      match.competitionRules = deepClone(MATCH_FORMAT_PRESETS[0]);
    }
    const rules = match.competitionRules;
    const periodCount = normalizePeriodCount(
      match.periodCount ?? rules.periodCount ?? rules.periodsCount,
      4
    );
    match.periodCount = periodCount;
    rules.periodCount = periodCount;
    rules.periodsCount = periodCount;

    const rawChanges = match.changesMode || rules.changesMode;
    const inferredChanges = rawChanges && ['normativa', 'libres', 'ventana'].includes(rawChanges)
      ? rawChanges
      : Array.isArray(rules.subWindows) && rules.subWindows.slice(0, periodCount).every((w) => String(w).startsWith('live'))
        ? 'libres'
        : 'normativa';
    match.changesMode = inferredChanges;
    rules.changesMode = inferredChanges;

    if (!Array.isArray(rules.subWindows) || rules.subWindows.length < 4) {
      rules.subWindows = buildSubWindowsForMode(inferredChanges, periodCount);
    }

    if (!rules.blueCard || typeof rules.blueCard !== 'object') {
      rules.blueCard = { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true };
    }
    const blueLocks = match.blueCardLocksRest !== undefined
      ? Boolean(match.blueCardLocksRest)
      : rules.blueCardLocksRest !== undefined
        ? Boolean(rules.blueCardLocksRest)
        : rules.blueCard.locksRestOfMatch !== false;
    match.blueCardLocksRest = blueLocks;
    rules.blueCardLocksRest = blueLocks;
    rules.blueCard.locksRestOfMatch = blueLocks;

    const strictNorm = match.strictNormative !== undefined
      ? Boolean(match.strictNormative)
      : rules.strictNormative !== undefined
        ? Boolean(rules.strictNormative)
        : rules.id !== 'amistoso';
    match.strictNormative = strictNorm;
    rules.strictNormative = strictNorm;

    const minP = Math.max(0, Math.min(periodCount, Math.round(Number(rules.minPeriodsPerPlayer ?? 2) || 0)));
    rules.minPeriodsPerPlayer = minP;

    match.formatPresetId = match.formatPresetId || rules.id || 'liga_f7';
    match.testMode = Boolean(match.testMode ?? rules.testMode);
    rules.testMode = match.testMode;

    if (!match.clock) {
      match.clock = { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
    }
    match.clock.period = Math.max(1, Math.min(periodCount, Number(match.clock.period) || 1));
    if (match.testMode) match.clock.testMode = true;
  }

  async hydrate() {
    const driver = await this.storage.init();
    this.state.storageDriver = driver;

    const savedVoice = await this.storage.getMeta?.('voicePrefs');
    if (savedVoice && typeof savedVoice === 'object') {
      this.state.voice = { ...this.state.voice, ...savedVoice, listening: false };
    }

    const savedUx = await this.storage.getMeta?.('uxPrefs');
    if (savedUx && typeof savedUx === 'object') {
      if (typeof savedUx.showRailLabels === 'boolean') this.state.ui.showRailLabels = savedUx.showRailLabels;
      if (typeof savedUx.gestureGuideSeen === 'boolean') this.state.ui.gestureGuideSeen = savedUx.gestureGuideSeen;
    }

    const savedSync = await this.storage.getMeta?.('supabaseConfig');
    if (savedSync && typeof savedSync === 'object') {
      this.state.syncConfig = { ...this.state.syncConfig, ...savedSync };
    }

    const savedHistory = await this.storage.getMeta?.('matchHistory');
    if (Array.isArray(savedHistory)) {
      this.state.matchHistory = savedHistory;
    }

    const savedCatalogVersion = await this.storage.getMeta?.('playersCatalogVersion');
    const supportsTeamsStore = typeof this.storage?.listTeams === 'function' && typeof this.storage?.saveTeam === 'function';
    const teamsClearedByUser = Boolean(await this.storage.getMeta?.('teamsClearedByUser'));
    let playersMigrated = false;

    let savedPlayers = (await this.storage.loadPlayers?.()) || [];
    if (savedPlayers.length > 0) {
      const mig = migrateLegacySeedPlayers(savedPlayers, {
        currentVersion: savedCatalogVersion,
        teamId: DEFAULT_TEAM_ID,
      });
      savedPlayers = mig.players;
      playersMigrated = mig.migrated;
      if (playersMigrated || savedCatalogVersion !== OFFICIAL_SQUAD_VERSION) {
        await this.storage.savePlayers?.(savedPlayers);
        await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
      }
      if (this._reconcilePepeDuplicateDorsal(savedPlayers)) {
        await this.storage.savePlayers?.(savedPlayers);
      }
    }

    if (supportsTeamsStore) {
      const rawTeams = (await this.storage.listTeams()) || [];
      if (rawTeams.length === 0) {
        if (teamsClearedByUser) {
          this.state.teams = [];
          this.state.activeTeamId = null;
          this.state.teamMatches = [];
        } else {
          // Siembra automática inicial: Terrassa FC S12C (T26-27)
          const seedTeam = createSeedTeam(DEFAULT_TEAM_ID, savedPlayers.length > 0 ? savedPlayers : null);
          await this.storage.saveTeam(seedTeam);
          await this.storage.savePlayers?.(seedTeam.players);
          await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
          await this.storage.setMeta?.('activeTeamId', seedTeam.id);
          this.state.teams = [seedTeam];
          this.state.activeTeamId = seedTeam.id;
        }
      } else {
        this.state.teams = rawTeams.map((t) => normalizeTeam(t));
        const savedActiveTeamId = await this.storage.getMeta?.('activeTeamId');
        const foundTeam = this.state.teams.find((t) => t.id === savedActiveTeamId) || this.state.teams[0];
        this.state.activeTeamId = foundTeam ? foundTeam.id : null;
        if (foundTeam) {
          if (this._reconcilePepeDuplicateDorsal(foundTeam.players)) {
            await this.storage.saveTeam(foundTeam);
          }
          await this.storage.savePlayers?.(foundTeam.players);
        }
      }
    } else {
      if (savedPlayers.length === 0) {
        savedPlayers = this.state.match.players.map((p) => normalizePlayer(p, this.state.match.team_id));
        await this.storage.savePlayers?.(savedPlayers);
        await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
      }
      const fallbackTeam = createSeedTeam(DEFAULT_TEAM_ID, savedPlayers);
      this.state.teams = [fallbackTeam];
      this.state.activeTeamId = fallbackTeam.id;
    }

    const activeTeam = this.getActiveTeam();
    const activeTeamId = activeTeam?.id || DEFAULT_TEAM_ID;
    const activeRoster = activeTeam ? activeTeam.players : savedPlayers;

    let savedMatch = null;
    if (activeTeam) {
      if (typeof this.storage.loadActiveMatchForTeam === 'function') {
        savedMatch = await this.storage.loadActiveMatchForTeam(activeTeamId);
      }
      if (!savedMatch) {
        const legacyMatch = await this.storage.loadActiveMatch();
        if (legacyMatch && (!legacyMatch.team_id || legacyMatch.team_id === activeTeamId)) {
          savedMatch = legacyMatch;
        }
      }
    }

    if (savedMatch && savedMatch.tacticBoard && savedMatch.parts) {
      savedMatch.team_id = savedMatch.team_id || activeTeamId;
      savedMatch.homeName = savedMatch.homeName || activeTeam?.shortName || 'TERRASSA';
      savedMatch.homeColor = savedMatch.homeColor || activeTeam?.color || '#d91b24';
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
      savedMatch.preEndWarningSec = savedMatch.preEndWarningSec === undefined ? 15 : Number(savedMatch.preEndWarningSec) || 0;
      savedMatch.preEndAnnounced = Boolean(savedMatch.preEndAnnounced);
      savedMatch.autoPauseOnPeriodEnd = savedMatch.autoPauseOnPeriodEnd !== false;
      savedMatch.testMode = Boolean(savedMatch.testMode);
      this._normalizeMatchFormat(savedMatch);
      savedMatch.players = activeRoster.map((sp) => {
        const prev = (savedMatch.players || []).find((mp) => mp.id === sp.id);
        return normalizePlayer(
          {
            ...sp,
            secondaryPos: Array.isArray(sp.secondaryPos) ? [...sp.secondaryPos] : [],
            skills: { ...(sp.skills || {}) },
            aliases: Array.isArray(sp.aliases) ? [...sp.aliases] : [],
            traits: undefined,
            status: prev ? (prev.status || sp.status) : sp.status,
            callupStatus: prev?.callupStatus || sp.callupStatus,
          },
          savedMatch.team_id
        );
      });
      savedMatch.matrix = buildMatrixFromPlayers(savedMatch.players, playersMigrated ? {} : savedMatch.matrix);
      PART_IDS.forEach((pid) => {
        if (savedMatch.parts[pid] && !Array.isArray(savedMatch.parts[pid].cardEvents)) {
          savedMatch.parts[pid].cardEvents = [];
        }
        if (savedMatch.parts[pid] && !Array.isArray(savedMatch.parts[pid].stints)) {
          savedMatch.parts[pid].stints = [];
        }
      });
      this.state.match = savedMatch;
      this.syncScoreFromParts();
      if (playersMigrated) {
        await this.storage.saveMatch(this.state.match);
      }
    } else if (activeTeam) {
      this.state.match = createInitialMatchDoc(activeTeamId, activeRoster, null, activeTeam);
      await this.storage.saveMatch(this.state.match);
    }

    if (activeTeam && typeof this.storage.listMatchesByTeam === 'function') {
      this.state.teamMatches = await this.storage.listMatchesByTeam(activeTeamId, { includeTests: true });
    } else {
      this.state.teamMatches = activeTeam && this.state.match ? [this.state.match] : [];
    }

    // Load matchTelemetry for active match
    this.state.telemetry = (await this.storage.loadTelemetry?.(this.state.match.id)) || [];

    const savedPlays = await this.storage.loadPlaybook();
    if (savedPlays && savedPlays.length > 0) {
      const merged = mergeMissingSeedPlays(savedPlays, this.state.match.team_id);
      this.state.playbook = merged;
      if (merged.length !== savedPlays.length) {
        await this.storage.savePlaybook(merged);
      }
    } else {
      await this.storage.savePlaybook(this.state.playbook);
    }

    const savedTrainingSession = await this._getTrainingStoreItem('trainingSessionIds');
    if (Array.isArray(savedTrainingSession)) {
      this.state.ui.trainingSessionIds = savedTrainingSession.filter((id) =>
        TRAINING_DRILLS.some((d) => d.id === id)
      );
    }

    const savedTrainingVoice = await this._getTrainingStoreItem('trainingVoiceEnabled');
    if (typeof savedTrainingVoice === 'boolean') {
      this.state.ui.trainingVoiceEnabled = savedTrainingVoice;
    }

    // Load reusable training templates (merging legacy trainingSavedSessions seamlessly)
    const legacySessions = await this._getTrainingStoreItem('trainingSavedSessions');
    const storedTemplates = typeof this.storage.listTrainingTemplates === 'function'
      ? (await this.storage.listTrainingTemplates()) || []
      : [];
    const tplMap = new Map();
    if (Array.isArray(legacySessions)) {
      for (const s of legacySessions) {
        if (!s?.id) continue;
        const normalized = createTrainingSessionRecord({
          ...s,
          teamId: s.team_id || activeTeamId,
          reusable: s.reusable !== false,
        });
        tplMap.set(normalized.id, normalized);
      }
    }
    for (const t of storedTemplates) {
      if (!t?.id) continue;
      tplMap.set(t.id, createTrainingSessionRecord(t));
    }
    const mergedTemplates = [...tplMap.values()].sort((a, b) =>
      String(b.updated_at || b.updatedAt || b.date || '').localeCompare(String(a.updated_at || a.updatedAt || a.date || ''))
    );
    this.state.trainingTemplates = mergedTemplates;
    this.state.ui.trainingSavedSessions = mergedTemplates;

    const savedActiveSessionId = await this._getTrainingStoreItem('trainingActiveSessionId');
    if (savedActiveSessionId && this.state.ui.trainingSavedSessions.some((s) => s.id === savedActiveSessionId)) {
      const activeSess = this.state.ui.trainingSavedSessions.find((s) => s.id === savedActiveSessionId);
      this.state.ui.trainingActiveSessionId = activeSess.id;
      this.state.ui.trainingSessionName = activeSess.name || '';
      this.state.ui.trainingSessionDate = activeSess.date || this.state.ui.trainingSessionDate;
      if (activeSess.attendance && typeof activeSess.attendance === 'object') {
        this.state.ui.trainingAttendance = { ...activeSess.attendance };
      }
    }

    const savedAttendance = await this._getTrainingStoreItem('trainingAttendance');
    if (savedAttendance && typeof savedAttendance === 'object' && !Object.keys(this.state.ui.trainingAttendance || {}).length) {
      this.state.ui.trainingAttendance = { ...savedAttendance };
    }

    const savedTrainingNotes = await this._getTrainingStoreItem('trainingPlayerNotes');
    if (Array.isArray(savedTrainingNotes)) {
      this.state.ui.trainingPlayerNotes = savedTrainingNotes.filter((n) => n && n.id && n.text);
    }

    const savedShowLaunchPicker = await this.storage.getMeta?.('showLaunchPickerPref');
    if (typeof savedShowLaunchPicker === 'boolean') {
      this.state.ui.showLaunchPickerPref = savedShowLaunchPicker;
    }

    // Arranque operativo único: siempre en la parte activa del reloj (sin MODO PIZARRA)
    const startPart = this.getDefaultPartMode();
    if (!PART_IDS.includes(this.state.mode)) {
      this.state.mode = startPart;
    }
    if (!PART_IDS.includes(this.state.previousMode)) {
      this.state.previousMode = startPart;
    }
    this.state.appMode = 'match';

    if (this.state.teams.length === 0) {
      this.openTeamEditor(null, { required: true, silent: true });
    }

    this.notify('hydrate', false);
  }

  async _getTrainingStoreItem(key) {
    if (typeof this.storage?.getTrainingItem === 'function') {
      const val = await this.storage.getTrainingItem(key);
      if (val !== null && val !== undefined) return val;
      // Transparent one-time migration from legacy v2 meta keys into dedicated training store
      const legacy = await this.storage.getMeta?.(key);
      if (legacy !== null && legacy !== undefined) {
        this.storage.setTrainingItem(key, legacy).catch?.(() => {});
        return legacy;
      }
      return null;
    }
    return this.storage?.getMeta ? await this.storage.getMeta(key) : null;
  }

  _setTrainingStoreItem(key, value) {
    if (typeof this.storage?.setTrainingItem === 'function') {
      return this.storage.setTrainingItem(key, value).catch?.(() => {});
    }
    return this.storage?.setMeta?.(key, value)?.catch?.(() => {});
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(reason = 'update', shouldPersist = true) {
    if (shouldPersist) {
      if (this.isTrainingMode()) {
        this.schedulePersistTraining();
      } else {
        this.state.match.updated_at = nowIso();
        this.schedulePersist();
      }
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

  schedulePersistTraining() {
    if (this.trainingPersistTimer) clearTimeout(this.trainingPersistTimer);
    this.trainingPersistTimer = window.setTimeout(() => {
      const snapshot = {
        drillId: this.state.ui.trainingActive?.drillId || this.state.ui.trainingSelectedId || null,
        board: deepClone(this.state.training.board),
      };
      this._setTrainingStoreItem('trainingBoardState', snapshot);
      this.trainingPersistTimer = null;
    }, 180);
  }

  async persistNow() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (this.trainingPersistTimer) {
      clearTimeout(this.trainingPersistTimer);
      this.trainingPersistTimer = null;
    }
    await this.storage.saveMatch(this.state.match);
    await this.storage.savePlaybook(this.state.playbook);
  }

  // ---- Top-Level Mode Isolation ('match' | 'training') ----
  getAppMode() {
    return this.state.appMode === 'training' ? 'training' : 'match';
  }

  isTrainingMode() {
    return this.getAppMode() === 'training';
  }

  isMatchMode() {
    return this.getAppMode() === 'match';
  }

  setAppMode(nextMode, { openTrainingModal = false, keepTrainingActive = false } = {}) {
    const target = nextMode === 'training' ? 'training' : 'match';
    if (target === 'training') {
      // Freeze match clock if it was running so training never alters match minutes
      if (this.state.match.clock?.running) {
        slicePauseClock(this.state.match, Date.now());
      }
      if (this.state.mode === 'config') {
        this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
      }
      this.state.appMode = 'training';
      this.state.ui.activeDrawer = null;
      this.state.ui.partsQuickOpen = false;
      this.state.ui.partsOverviewOpen = false;
      this.state.ui.lockerBriefingOpen = false;
      this.state.ui.lockerPlayPlaying = false;
      this.state.ui.notesOpen = false;
      this.state.ui.explainMode = false;
      this.state.ui.blueCardPrompt = null;
      this.state.ui.benchSwapPlayerId = null;
      this.state.ui.pitchSwapTokenId = null;
      this.state.ui.subHoverPreview = null;
      this.state.ui.activePlaybookId = null;
      this.state.ui.editingPlayId = null;
      this.state.ui.leftRailOpen = false;
      this.state.ui.rightRailOpen = false;
      this.state.ui.setupWizard = null;
      this.state.ui.gestureGuideOpen = false;
      this.state.ui.launchPickerOpen = false;
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedTokenTeam = null;
      this.state.ui.selectedVectorId = null;
      if (openTrainingModal) {
        this.state.ui.trainingOpen = true;
      }
      this.notify('appMode', false);
      return 'training';
    }

    // Switching to 'match': strictly stop training clock/overlays without altering match state
    if (this.state.ui.trainingActive?.timer?.running) {
      tickTrainingTimer(this.state.ui.trainingActive.timer, Date.now());
      this.state.ui.trainingActive.timer.running = false;
      this.state.ui.trainingActive.timer.lastTickAt = null;
    }
    this.state.appMode = 'match';
    this.state.ui.trainingOpen = false;
    if (!keepTrainingActive) {
      this.state.ui.trainingActive = null;
    }
    this.state.training.speaking = false;
    this.state.ui.launchPickerOpen = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.selectedVectorId = null;
    if (this.state.tool.active === 'cone') {
      this.state.tool.active = 'move';
    }
    this.notify('appMode', false);
    return 'match';
  }

  // ---- Active Board Helpers ----
  getPeriodCount() {
    return sliceGetPeriodCount(this.state.match);
  }

  getActivePartIds() {
    return PART_IDS.slice(0, this.getPeriodCount());
  }

  getDefaultPartMode() {
    const maxP = this.getPeriodCount();
    const pNum = Math.max(1, Math.min(maxP, Number(this.state.match?.clock?.period) || 1));
    return `part${pNum}`;
  }

  getActiveBoardKey() {
    if (this.isTrainingMode()) return 'training';
    const maxP = this.getPeriodCount();
    const clampPart = (pid) => {
      const n = Math.max(1, Math.min(maxP, Number(String(pid).replace('part', '')) || 1));
      return `part${n}`;
    };
    if (PART_IDS.includes(this.state.mode)) return clampPart(this.state.mode);
    if (PART_IDS.includes(this.state.previousMode)) return clampPart(this.state.previousMode);
    return this.getDefaultPartMode();
  }

  getActiveBoard() {
    if (this.isTrainingMode()) {
      return this.state.training.board;
    }
    const key = this.getActiveBoardKey();
    return this.state.match.parts?.[key] || this.state.match.parts?.part1 || this.state.match.tacticBoard;
  }

  getCurrentPart() {
    if (this.isTrainingMode()) return null;
    const key = this.getActiveBoardKey();
    return this.state.match.parts?.[key] || this.state.match.parts?.part1 || null;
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
    this.getActivePartIds().forEach((pid) => {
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
    return sliceGetLiveElapsedSec(this.state.match);
  }

  findHomePlayerByDorsal(num) {
    return sliceFindHomeByDorsal(this.state.match, num);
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
    const totalP = this.getPeriodCount();
    const rules = this.state.match.competitionRules || {};
    const windows = Array.isArray(rules.subWindows) ? rules.subWindows : buildSubWindowsForMode(this.state.match.changesMode || rules.changesMode || 'normativa', totalP);
    const win = windows[part.number - 1] || (part.number >= totalP ? `live_${part.number}` : `break_${part.number}`);
    return String(win).startsWith('live');
  }

  // ---- Undo / Redo (tokens, ball, vectors, extraItems, pendingSubs, playerStatuses) ----
  snapshotBoard(board) {
    const playerStatuses = {};
    (this.state.match.players || []).forEach((p) => {
      playerStatuses[p.id] = p.status || 'available';
    });
    return deepClone({
      formationId: board.formationId,
      homeTokens: board.homeTokens,
      awayTokens: board.awayTokens,
      extraItems: board.extraItems || [],
      ball: board.ball,
      vectors: board.vectors || [],
      zones: board.zones || [],
      overlays: this.state.overlays,
      rivalVisible: this.state.ui.rivalVisible,
      rivalHidden: this.state.ui.rivalHidden,
      teamVisible: this.state.ui.teamVisible,
      pendingSubs: Array.isArray(board.pendingSubs) ? board.pendingSubs : [],
      stints: Array.isArray(board.stints) ? board.stints : undefined,
      cardEvents: Array.isArray(board.cardEvents) ? board.cardEvents : undefined,
      playerStatuses,
    });
  }

  _applySnapshot(board, snap) {
    const { playerStatuses, pendingSubs, stints, cardEvents, zones, overlays, rivalVisible, rivalHidden, teamVisible, ...boardFields } = snap || {};
    Object.assign(board, boardFields);
    board.zones = Array.isArray(zones) ? zones : [];
    if (overlays && typeof overlays === 'object') {
      this.state.overlays = { ...this.state.overlays, ...overlays };
    }
    if (typeof rivalVisible === 'boolean') this.state.ui.rivalVisible = rivalVisible;
    if (typeof rivalHidden === 'boolean') this.state.ui.rivalHidden = rivalHidden;
    if (typeof teamVisible === 'boolean') this.state.ui.teamVisible = teamVisible;
    if (Array.isArray(board.pendingSubs) || Array.isArray(pendingSubs)) {
      board.pendingSubs = Array.isArray(pendingSubs) ? pendingSubs : [];
    }
    if (Array.isArray(board.stints) || Array.isArray(stints)) {
      board.stints = Array.isArray(stints) ? stints : [];
    }
    if (Array.isArray(board.cardEvents) || Array.isArray(cardEvents)) {
      board.cardEvents = Array.isArray(cardEvents) ? cardEvents : [];
    }
    if (playerStatuses && typeof playerStatuses === 'object') {
      (this.state.match.players || []).forEach((p) => {
        if (Object.prototype.hasOwnProperty.call(playerStatuses, p.id)) {
          p.status = playerStatuses[p.id];
        }
      });
      this._persistPlayers();
    }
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

  getUndoCount() {
    return (this.undoStacks[this.getActiveBoardKey()] || []).length;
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
    this._applySnapshot(board, stack.pop());
    this.state.ui.selectedVectorId = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.blueCardPrompt = null;
    const sd = this.state.ui.sessionDecisions;
    if (sd?.lastApplied && Date.now() - sd.lastApplied.ts <= 4000) {
      const reverted = sd.lastApplied;
      sd.lastApplied = null;
      this.recordSessionDecision(reverted, 'undone_4s');
      this.recordTelemetry({
        trigger: reverted.trigger,
        suggestionId: reverted.id,
        priority: reverted.priority,
        outcome: 'undone_4s',
      });
    }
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
    this._applySnapshot(board, stack.pop());
    this.state.ui.selectedVectorId = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.blueCardPrompt = null;
    this.notify('history');
    return true;
  }

  // ---- Match-Part Navigation (vista operativa única + Ajustes) ----
  setMode(newMode) {
    if (newMode === 'training' || newMode === 'match') {
      this.setAppMode(newMode);
      return;
    }
    let targetMode = newMode === 'tactic' || newMode === 'slate' ? this.getDefaultPartMode() : newMode;
    if (!MODES.includes(targetMode)) return;
    if (PART_IDS.includes(targetMode)) {
      if (this.isTrainingMode()) {
        this.setAppMode('match');
      }
      const pNum = Number(targetMode.replace('part', ''));
      const maxP = this.getPeriodCount();
      if (pNum > maxP) targetMode = `part${maxP}`;
    }
    if (this.state.mode === targetMode) {
      if (targetMode === 'config') {
        this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
        this.notify('mode', false);
      }
      return;
    }
    if (this.state.mode !== 'config' && PART_IDS.includes(this.state.mode)) {
      this.state.previousMode = this.state.mode;
    }
    this.state.mode = targetMode;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.blueCardPrompt = null;
    if (PART_IDS.includes(targetMode)) {
      this.state.match.status = String(this.state.match.parts[targetMode].number);
    }
    if (targetMode === 'config') {
      this.state.ui.activeDrawer = null;
      this.state.ui.partsQuickOpen = false;
      this.state.ui.leftRailOpen = false;
      this.state.ui.rightRailOpen = false;
    }
    this.notify('mode', false);
  }

  closeConfig() {
    this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    this.notify('mode', false);
  }

  setConfigTab(tab) {
    this.state.ui.configTab = tab;
    this.notify('config', false);
  }

  setLeftRailOpen(open) {
    const next = Boolean(open);
    if (this.state.ui.leftRailOpen === next) return false;
    this.state.ui.leftRailOpen = next;
    if (next) this.state.ui.rightRailOpen = false;
    this.notify('railLeft', false);
    return true;
  }

  toggleLeftRail() {
    return this.setLeftRailOpen(!this.state.ui.leftRailOpen);
  }

  setRightRailOpen(open) {
    const next = Boolean(open);
    if (this.state.ui.rightRailOpen === next) return false;
    this.state.ui.rightRailOpen = next;
    if (next) this.state.ui.leftRailOpen = false;
    this.notify('railRight', false);
    return true;
  }

  toggleRightRail() {
    return this.setRightRailOpen(!this.state.ui.rightRailOpen);
  }

  getRightRailAlertSummary() {
    if (this.isTrainingMode()) {
      return {
        alertCount: 0,
        hasCritical: false,
        hasSuggestion: false,
        criticalLabel: '',
        automations: [],
      };
    }
    const automations = this.getActiveAutomations?.() || [];
    const warningsCount = this.getWarnings().length;
    const activePart = this.getCurrentPart();
    const pendingCount = activePart?.pendingSubs?.length || 0;
    const isOvertime = this.state.match.status !== 'FIN' && this.getLiveElapsedSec() >= this.getPeriodDurationSec();
    const criticalAuto = automations.find((a) => a.priority === 'critical');
    const hasCritical = Boolean(
      criticalAuto ||
      this.state.ui.blueCardPrompt ||
      isOvertime
    );
    const criticalLabel = criticalAuto?.headline
      || (this.state.ui.blueCardPrompt ? 'Tarjeta azul pendiente de relevo' : '')
      || (isOvertime ? 'Fin de parte alcanzado' : '');
    const alertCount = automations.length + warningsCount + pendingCount + (isOvertime && !criticalAuto ? 1 : 0);
    return {
      alertCount,
      hasCritical,
      hasSuggestion: automations.length > 0,
      criticalLabel,
      automations,
    };
  }

  setDrawer(drawerId) {
    this.state.ui.activeDrawer = this.state.ui.activeDrawer === drawerId ? null : drawerId;
    if (this.state.ui.activeDrawer) {
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedVectorId = null;
      this.state.ui.leftRailOpen = false;
      this.state.ui.rightRailOpen = false;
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
    const key = this.getActiveBoardKey();
    const num = Number(String(key).replace('part', '')) || 1;
    return String(Math.max(1, Math.min(this.getPeriodCount(), num)));
  }

  setModeByBadge(badge, { resetClock = false } = {}) {
    const b = String(badge || '').toUpperCase();
    const maxP = this.getPeriodCount();
    const rawNum = ['1', '2', '3', '4'].includes(b) ? Number(b) : (Number(this.state.match.clock?.period) || 1);
    const targetP = Math.max(1, Math.min(maxP, rawNum));
    this.state.ui.activeDrawer = null;
    if (!this.state.match.clock) {
      this.state.match.clock = { period: targetP, elapsedSec: 0, running: false, lastTickAt: null };
    } else {
      this.state.match.clock.period = targetP;
      if (resetClock) {
        this.state.match.clock.elapsedSec = 0;
        this.state.match.clock.running = false;
        this.state.match.clock.lastTickAt = null;
        this.state.match.periodEndAnnounced = false;
        this.state.match.preEndAnnounced = false;
      }
    }
    this.setMode(`part${targetP}`);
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
    const activePartIds = this.getActivePartIds();
    const order = active
      ? [active.id, ...activePartIds.slice().reverse().filter((id) => id !== active.id)]
      : activePartIds.slice().reverse();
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
    return sliceFindByNameOrDorsal(this.state.match, query);
  }

  swapPlayersByName(inQuery, outQuery) {
    const pIn = this.findPlayerByNameOrDorsal(inQuery);
    const pOut = this.findPlayerByNameOrDorsal(outQuery);
    if (!pIn) return { ok: false, reason: `No encuentro a ${inQuery}.` };
    if (!pOut) return { ok: false, reason: `No encuentro a ${outQuery}.` };
    const rules = this.state.match.competitionRules;
    if (pIn.available === false || pIn.status === 'injured' || pIn.status === 'red_card') {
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
    if (player.available === false || player.status === 'injured' || player.status === 'red_card' || (player.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch !== false)) {
      return { ok: false, reason: `${player.name} no puede entrar.` };
    }
    const board = this.getActiveBoard();
    const gkToken = (board.homeTokens || []).find((t) => t.slot === 'P');
    if (!gkToken) return { ok: false, reason: 'No hay puesto de portero en este dibujo.' };
    this.pushHistory();
    const isPart = PART_IDS.includes(this.state.mode);
    const elapsedSec = isPart ? this.getLiveElapsedSec() : 0;
    if (isPart && (this.state.match.clock?.running || elapsedSec > 0)) {
      ensurePartStintsInitialized(board, 0);
    }
    const prevGkId = gkToken.playerId;
    const otherToken = (board.homeTokens || []).find((t) => t.playerId === player.id && t.id !== gkToken.id);
    if (otherToken) otherToken.playerId = prevGkId;
    gkToken.playerId = player.id;
    if (isPart) reconcilePartStintsWithTokens(board, elapsedSec);
    this.notify('swap');
    return { ok: true, name: player.name };
  }

  getPlayerMatchStats(playerId) {
    return sliceGetPlayerStats(this.state.match, this.getLiveElapsedSec(), playerId, this.getActivePartIds());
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

  setVoiceURI(voiceURI) {
    this.state.voice.voiceURI = String(voiceURI || '');
    this._persistVoicePrefs();
    this.notify('voice', false);
  }

  setVoiceRate(rate) {
    const n = Number(rate);
    if (!Number.isFinite(n)) return;
    this.state.voice.voiceRate = Math.max(0.8, Math.min(1.3, Math.round(n * 100) / 100));
    this._persistVoicePrefs();
    this.notify('voice', false);
  }

  setQuarterAlertsEnabled(flag) {
    this.state.voice.quarterAlertsEnabled = Boolean(flag);
    this._persistVoicePrefs();
    this.notify('voice', false);
  }

  setP4SubWindowConfig({ enabled, fraction } = {}) {
    if (typeof enabled === 'boolean') this.state.match.p4SubWindowEnabled = enabled;
    if (fraction !== undefined && Number.isFinite(Number(fraction))) {
      this.state.match.p4SubWindowFraction = Math.max(0.2, Math.min(0.8, Number(fraction)));
    }
    this.notify('config', false);
  }

  getQuarterCheckpointsList() {
    return getQuarterCheckpoints(this.getPeriodDurationSec());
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

  // ---- Overlays, Zoom & Moments ----
  toggleOverlay(key) {
    if (!['lanes', 'press', 'block', 'names', 'roles'].includes(key)) return;
    this.state.overlays[key] = !this.state.overlays[key];
    this.notify('overlay', false);
  }

  cyclePitchZoom() {
    const order = ['full', 'attack', 'defense'];
    const cur = this.state.ui.pitchZoom || 'full';
    this.state.ui.pitchZoom = order[(order.indexOf(cur) + 1) % order.length];
    this.notify('resize', false);
    return this.state.ui.pitchZoom;
  }

  setPitchZoom(zoom) {
    this.state.ui.pitchZoom = ['attack', 'defense'].includes(zoom) ? zoom : 'full';
    this.notify('resize', false);
  }

  addZone(zoneData) {
    const board = this.getActiveBoard();
    if (!Array.isArray(board.zones)) board.zones = [];
    this.pushHistory();
    const zone = {
      id: uuidv4(),
      x0: clamp01(zoneData.x0, 0.01),
      y0: clamp01(zoneData.y0, 0.01),
      x1: clamp01(zoneData.x1, 0.01),
      y1: clamp01(zoneData.y1, 0.01),
      color: zoneData.color || this.state.tool.color || '#22c55e',
      label: String(zoneData.label ?? this.state.ui.zoneLabel ?? '').trim().slice(0, 18),
      shape: zoneData.shape || this.state.ui.zoneShape || 'rect',
    };
    board.zones.push(zone);
    this.notify('zone');
    return zone;
  }

  deleteLastZone() {
    const board = this.getActiveBoard();
    if (!board.zones?.length) return false;
    this.pushHistory();
    board.zones.pop();
    this.notify('zone');
    return true;
  }

  clearZones() {
    const board = this.getActiveBoard();
    if (!board.zones?.length) return;
    this.pushHistory();
    board.zones = [];
    this.notify('zone');
  }

  setMoment(momentId) {
    this.state.overlays.activeMoment = this.state.overlays.activeMoment === momentId ? null : momentId;
    this.notify('moment', false);
  }

  clearFocus() {
    this.state.overlays.lanes = false;
    this.state.overlays.press = false;
    this.state.overlays.block = false;
    this.state.overlays.roles = false;
    this.state.overlays.activeMoment = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.notify('overlay', false);
  }

  /**
   * Limpia pizarra completa (con Deshacer): borra flechas, zonas, conos,
   * fases, carriles/presión/red/roles, jugada activa y oculta rival,
   * dejando únicamente los jugadores locales en el campo.
   */
  clearBoardToLocalOnly() {
    const board = this.getActiveBoard();
    this.pushHistory();
    board.vectors = [];
    board.zones = [];
    board.extraItems = [];
    this.state.overlays.lanes = false;
    this.state.overlays.press = false;
    this.state.overlays.block = false;
    this.state.overlays.roles = false;
    this.state.overlays.activeMoment = null;
    this.state.ui.activePlaybookId = null;
    this.state.ui.activeStepIndex = 0;
    this.state.ui.activePlayAssignments = [];
    this.state.ui.activePlayMirrored = false;
    this.state.ui.activePlayRolesCardOpen = false;
    this.state.ui.playAnimPlaying = false;
    this.state.ui.editingPlayId = null;
    this.state.ui.editingPlayStep = 0;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    if (!this.isTrainingMode()) {
      this.state.ui.teamVisible = true;
      this.state.ui.rivalVisible = false;
      this.state.ui.rivalHidden = true;
    }
    this.state.tool.active = 'move';
    this.notify('boardClear');
  }

  // ---- Tools & Selection ----
  setTool(toolId) {
    this.state.tool.active = toolId;
    if (toolId !== 'move') {
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedTokenTeam = null;
      this.state.ui.selectedVectorId = null;
    }
    this.notify('tool', false);
  }

  setToolColor(hex) {
    this.state.tool.color = hex;
    this.notify('tool', false);
  }

  selectToken(tokenId, team = null) {
    this.state.ui.selectedTokenId = tokenId;
    this.state.ui.selectedTokenTeam = team;
    this.state.ui.selectedVectorId = null;
    this.notify('selection', false);
  }

  selectVector(vectorId) {
    this.state.ui.selectedVectorId = vectorId;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.notify('selection', false);
  }

  clearSelection() {
    if (this.state.ui.selectedTokenId || this.state.ui.selectedTokenTeam || this.state.ui.selectedVectorId || this.state.ui.blueCardPrompt) {
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedTokenTeam = null;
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
    const isPart = PART_IDS.includes(this.state.mode);
    const elapsedSec = isPart ? this.getLiveElapsedSec() : 0;
    if (isPart && (this.state.match.clock?.running || elapsedSec > 0)) {
      ensurePartStintsInitialized(board, 0);
    }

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
    if (isPart) reconcilePartStintsWithTokens(board, elapsedSec);
    this.notify('formation');
  }

  // ---- Rival Reading & Threats (preserva tags de peligro y genera propuesta de análisis reactiva) ----
  triggerRivalAnalysis(changeLabel = 'Cambio rival') {
    const proposal = buildRivalChangeProposal({
      rival: this.state.match.rival,
      changeLabel,
      scores: this.getTotalScores(),
      mode: this.state.mode,
      timerSeconds: this.getLiveElapsedSec(),
      objective: this.state.match.objective,
      activeFormation: this.getActiveBoard().formationId,
      warningsCount: this.getWarnings().length,
      playbook: this.state.playbook,
      periodCount: this.getPeriodCount(),
    });
    // Clear previous rival_change dismissals so the new analysis surfaces immediately
    if (Array.isArray(this.state.ui.dismissedSuggestionIds)) {
      this.state.ui.dismissedSuggestionIds = this.state.ui.dismissedSuggestionIds.filter(
        (id) => !String(id).startsWith('rival_change_')
      );
    }
    // Relevant rival change lifts previous non-critical anti-loop suppressions
    if (this.state.ui.sessionDecisions) {
      this.state.ui.sessionDecisions.rivalEpoch = (Number(this.state.ui.sessionDecisions.rivalEpoch) || 0) + 1;
      this.state.ui.sessionDecisions.suppressed = {};
    }
    this.state.ui.lastRivalAnalysis = {
      id: proposal.id,
      changeLabel,
      createdAt: proposal.createdAt,
      proposal,
    };
    return proposal;
  }

  setRivalFormation(formationId, { skipAnalysis = false } = {}) {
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
    if (!skipAnalysis) {
      this.triggerRivalAnalysis(`esquema rival ${formationId === 'free' ? 'libre' : formationId}`);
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
    this.triggerRivalAnalysis('orientación rival invertida');
    this.notify('rival');
  }

  updateRivalStyle(patch) {
    Object.assign(this.state.match.rival.style, patch);
    const lbls = {
      high: 'bloque alto',
      mid: 'bloque medio',
      low: 'bloque bajo',
      direct: 'salida directa',
      short: 'salida en corto',
      mixed: 'salida mixta',
      fast: 'transición rápida',
      balanced: 'transición equilibrada',
    };
    const key = patch.block || patch.buildUp || patch.transitions || Object.values(patch)[0] || '';
    this.triggerRivalAnalysis(lbls[key] || 'estilo rival');
    this.notify('rival');
  }

  updateRivalMeta(patch) {
    Object.assign(this.state.match.rival, patch);
    if (patch.name || patch.notes) {
      this.triggerRivalAnalysis(`scouting de ${this.state.match.rival.name || 'rival'}`);
    }
    this.notify('rival');
  }

  toggleRivalThreat(pieceId) {
    const threats = this.state.match.rival.threats;
    const idx = threats.findIndex((th) => th.pieceId === pieceId);
    let label = 'peligro rival';
    const token = this.getActiveBoard().awayTokens.find((t) => t.id === pieceId);
    const dorsal = token?.number ? `#${token.number}` : '';
    if (idx >= 0) {
      threats.splice(idx, 1);
      label = `peligro quitado ${dorsal}`.trim();
    } else {
      const zone = token
        ? token.y < 0.33
          ? 'Izq.'
          : token.y > 0.66
            ? 'Der.'
            : 'Centro'
        : 'Centro';
      threats.push({ pieceId, zone, tags: [] });
      label = `peligro marcado ${dorsal}`.trim();
    }
    this.triggerRivalAnalysis(label);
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
    this.triggerRivalAnalysis(`etiqueta rival ${tag}`);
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
    if (!v) return;
    this.pushHistory();
    if (v.type === 'freehand' && Array.isArray(v.points)) {
      v.points = [...v.points].reverse().map((p) => ({ x: p.x, y: p.y }));
    } else if (v.start && v.end) {
      const prevStart = { x: v.start.x, y: v.start.y };
      const prevEnd = { x: v.end.x, y: v.end.y };
      v.start = prevEnd;
      v.end = prevStart;
      if (v.control) {
        v.control = { x: v.control.x, y: v.control.y };
      }
      // Keep single arrowhead strictly at new end
      v.arrowStart = false;
      if (v.arrowHead === undefined) v.arrowHead = true;
    }
    v.updated_at = nowIso();
    this.notify('vector');
  }

  duplicateVector(vectorId) {
    const board = this.getActiveBoard();
    const v = (board.vectors || []).find((item) => item.id === vectorId);
    if (!v) return;
    this.pushHistory();
    const step = 0.06; // ~18–26 px visible shift on mobile/tablet
    const copy = deepClone(v);
    copy.id = uuidv4();
    copy.updated_at = nowIso();
    if (copy.type === 'freehand' && Array.isArray(copy.points) && copy.points.length) {
      const maxX = Math.max(...copy.points.map((p) => p.x));
      const maxY = Math.max(...copy.points.map((p) => p.y));
      const dx = maxX + step > 0.96 ? -step : step;
      const dy = maxY + step > 0.96 ? -step : step;
      copy.points = copy.points.map((p) => ({ x: clamp01(p.x + dx, 0.03), y: clamp01(p.y + dy, 0.03) }));
    } else if (copy.start && copy.end) {
      const maxX = Math.max(copy.start.x, copy.end.x, copy.control?.x ?? 0);
      const maxY = Math.max(copy.start.y, copy.end.y, copy.control?.y ?? 0);
      const dx = maxX + step > 0.96 ? -step : step;
      const dy = maxY + step > 0.96 ? -step : step;
      copy.start = { x: clamp01(copy.start.x + dx, 0.03), y: clamp01(copy.start.y + dy, 0.03) };
      copy.end = { x: clamp01(copy.end.x + dx, 0.03), y: clamp01(copy.end.y + dy, 0.03) };
      if (copy.control) {
        copy.control = { x: clamp01(copy.control.x + dx, 0.03), y: clamp01(copy.control.y + dy, 0.03) };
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

  /**
   * Limpia todos los trazos (`vectors`) y zonas (`zones`) de la pizarra activa
   * en una sola entrada de `Deshacer`, devolviendo el total de elementos eliminados.
   */
  clearAnnotations() {
    const board = this.getActiveBoard();
    const vecCount = board?.vectors?.length || 0;
    const zoneCount = board?.zones?.length || 0;
    const total = vecCount + zoneCount;
    if (!total) return 0;
    this.pushHistory();
    board.vectors = [];
    board.zones = [];
    this.state.ui.selectedVectorId = null;
    this.notify('vector');
    return total;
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
      if (this.isTrainingMode()) {
        board.awayTokens.push({
          id: `tr_op_${uuidv4().slice(0, 6)}`,
          team: 'practice',
          slot: 'OP',
          practiceRole: 'OP',
          isPracticeOpposition: true,
          name: '',
          x,
          y,
        });
      } else {
        board.awayTokens.push({ id: `riv_${uuidv4().slice(0, 6)}`, team: 'away', slot: 'R', name: '', x, y });
      }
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
    if (!this.isTrainingMode()) {
      this.state.match.rival.threats = this.state.match.rival.threats.filter((th) => th.pieceId !== tokenId);
    }
    if (this.state.ui.selectedTokenId === tokenId) this.state.ui.selectedTokenId = null;
    this.notify('itemDelete');
  }

  // ---- Substitutions & Competition Rules UX ----
  selectBenchPlayer(playerId) {
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.benchSwapPlayerId =
      this.state.ui.benchSwapPlayerId === playerId ? null : playerId;
    this.notify('bench', false);
  }

  getRecommendedReplacementForToken(tokenId) {
    const board = this.getActiveBoard();
    const token = (board?.homeTokens || []).find((t) => t.id === tokenId);
    if (!token) return null;
    const onPitchIds = new Set((board.homeTokens || []).map((t) => t.playerId).filter(Boolean));
    const benchIds = (this.state.match.players || [])
      .filter((p) => !onPitchIds.has(p.id))
      .map((p) => p.id);
    if (!benchIds.length) return null;

    const activePartIds = this.getActivePartIds();
    const playedCounts = {};
    (this.state.match.players || []).forEach((p) => {
      const st = this.getPlayerMatchStats(p.id);
      playedCounts[p.id] = st.partsCount || 0;
    });

    const suggestion = suggestBlueCardReplacement({
      lockedPlayerId: token.playerId,
      slot: token.slot,
      benchIds,
      players: this.state.match.players,
      matrix: this.state.match.matrix,
      history: { playedCounts, activePartCount: activePartIds.length },
      rules: this.state.match.competitionRules,
      weights: this.state.match.lineupWeights,
    });
    if (!suggestion?.suggestedPlayer) return null;
    return {
      player: suggestion.suggestedPlayer,
      reason: suggestion.reason,
      slot: token.slot,
    };
  }

  startPitchSwap(tokenId) {
    const board = this.getActiveBoard();
    const token = (board?.homeTokens || []).find((t) => t.id === tokenId);
    if (!token) return false;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.pitchSwapTokenId = this.state.ui.pitchSwapTokenId === tokenId ? null : tokenId;
    this.notify('bench', false);
    return Boolean(this.state.ui.pitchSwapTokenId);
  }

  cancelPitchSwap() {
    if (!this.state.ui.pitchSwapTokenId) return;
    this.state.ui.pitchSwapTokenId = null;
    this.notify('bench', false);
  }

  swapHomeTokensOnPitch(fromTokenId, toTokenId) {
    if (!fromTokenId || !toTokenId || fromTokenId === toTokenId) {
      this.cancelPitchSwap();
      return null;
    }
    const board = this.getActiveBoard();
    const tokA = (board?.homeTokens || []).find((t) => t.id === fromTokenId);
    const tokB = (board?.homeTokens || []).find((t) => t.id === toTokenId);
    if (!tokA || !tokB) {
      this.cancelPitchSwap();
      return null;
    }

    this.pushHistory();
    const pidA = tokA.playerId;
    const pidB = tokB.playerId;
    tokA.playerId = pidB;
    tokB.playerId = pidA;

    // Update open stint slot labels without interrupting continuous playing minutes
    if (PART_IDS.includes(this.state.mode) && Array.isArray(board.stints)) {
      board.stints.forEach((st) => {
        if (st.outSec === null || st.outSec === undefined) {
          if (st.playerId === pidA) st.slot = tokB.slot || st.slot;
          else if (st.playerId === pidB) st.slot = tokA.slot || st.slot;
        }
      });
    }

    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.notify('swap');
    return {
      ok: true,
      nameA: this.getPlayerById(pidA)?.name || tokA.slot,
      slotA: tokA.slot,
      nameB: this.getPlayerById(pidB)?.name || tokB.slot,
      slotB: tokB.slot,
    };
  }

  handleHomeTokenSwap(tokenId, inPlayerId) {
    const part = this.getCurrentPart();
    if (!part) return null;
    const token = part.homeTokens.find((t) => t.id === tokenId);
    if (!token) return null;

    const live = this.isCurrentSubWindowLive(part);
    if (live) {
      this.pushHistory();
      const elapsedSec = this.getLiveElapsedSec();
      if (this.state.match.clock?.running || elapsedSec > 0) {
        ensurePartStintsInitialized(part, 0);
      }
      token.playerId = inPlayerId;
      reconcilePartStintsWithTokens(part, elapsedSec);
      this.state.ui.benchSwapPlayerId = null;
      this.state.ui.pitchSwapTokenId = null;
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedTokenTeam = null;
      this.notify('swap');
      return { mode: 'live', playerName: this.getPlayerById(inPlayerId)?.name || '' };
    }

    // Break-window scheduled substitution (PARTE 1-3 in Liga F7)
    this.pushHistory();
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
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.notify('swap');
    return { mode: 'scheduled', playerName: this.getPlayerById(inPlayerId)?.name || '' };
  }

  applyPendingSubs(partId) {
    const part = this.state.match.parts[partId];
    if (!part || !part.pendingSubs?.length) return 0;
    this.pushHistory();
    const elapsedSec = this.getLiveElapsedSec();
    if (this.state.match.clock?.running || elapsedSec > 0) {
      ensurePartStintsInitialized(part, 0);
    }
    const count = part.pendingSubs.length;
    part.pendingSubs.forEach((sub) => {
      const token = part.homeTokens.find((t) => t.id === sub.outTokenId);
      if (token) token.playerId = sub.inPlayerId;
    });
    part.pendingSubs = [];
    reconcilePartStintsWithTokens(part, elapsedSec);
    this.notify('swap');
    return count;
  }

  cancelPendingSub(partId, subId) {
    const part = this.state.match.parts[partId];
    if (!part) return;
    this.pushHistory();
    part.pendingSubs = (part.pendingSubs || []).filter((s) => s.id !== subId);
    this.notify('swap');
  }

  setPlayerStatus(playerId, status, tokenId = null) {
    const p = this.getPlayerById(playerId);
    if (!p) return null;
    this.pushHistory();
    const prevStatus = p.status || 'available';
    p.status = status;
    p.updated_at = nowIso();
    this._persistPlayers();

    const part = this.getCurrentPart();
    const eventPart = part || this.state.match.parts[`part${this.state.match.clock?.period || 1}`];
    if (status === 'available') {
      PART_IDS.forEach((pid) => {
        const pt = this.state.match.parts[pid];
        if (pt && Array.isArray(pt.cardEvents)) {
          pt.cardEvents = pt.cardEvents.filter((ev) => !(ev.playerId === playerId && ev.type === 'blue_card'));
        }
      });
      if (this.state.ui.blueCardPrompt?.playerId === playerId) {
        this.state.ui.blueCardPrompt = null;
      }
    }
    if (status === 'blue_card' && eventPart) {
      if (!Array.isArray(eventPart.cardEvents)) eventPart.cardEvents = [];
      const liveSec = this.getLiveElapsedSec();
      eventPart.cardEvents.push(
        stampEntity(
          {
            type: 'blue_card',
            playerId,
            playerName: p.name,
            dorsal: p.dorsal ?? p.number,
            partId: eventPart.id,
            elapsedSec: Math.max(0, liveSec),
            minute: Math.max(1, Math.ceil((liveSec || 60) / 60)),
          },
          this.state.match.team_id
        )
      );
    }
    if ((status === 'blue_card' || status === 'injured') && part && tokenId) {
      if (status === 'blue_card') part.blueCardOriginPart = part.id;
      const token = part.homeTokens.find((t) => t.id === tokenId);
      const benchIds = this.getBenchPlayers(part).map((bp) => bp.id);
      const history = buildPlayedCountsBeforePart(this.state.match.parts, part.number - 1, this.getPeriodCount());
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
        prevStatus,
        slot: token?.slot || p.primaryPos || p.primarySlot,
        tokenId,
        partId: part.id,
        kind: status,
        suggestedId: suggestion.suggestedPlayer?.id || null,
        suggestedName: suggestion.suggestedPlayer?.name || null,
        reason: suggestion.reason,
      };
      this.state.ui.selectedTokenId = null;
      this.state.ui.selectedTokenTeam = null;
      this.notify('blueCard');
      return suggestion;
    }

    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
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
      const elapsedSec = this.getLiveElapsedSec();
      if (this.state.match.clock?.running || elapsedSec > 0) {
        ensurePartStintsInitialized(part, 0);
      }
      token.playerId = replacementPlayerId;
      reconcilePartStintsWithTokens(part, elapsedSec);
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
    const activePartIds = this.getActivePartIds();

    activePartIds.forEach((pid, idx) => {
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

  // ---- Playbook Library Engine (v2.5 Editable Multi-Step + Adaptation + v2.20 Search/Plan/Guided/SubPreview) ----
  setPlaybookFilter(phase) {
    this.state.ui.playbookFilter = phase || 'ALL';
    this.notify('drawer', false);
  }

  setPlaybookSearch(query) {
    const next = String(query ?? '');
    if (this.state.ui.playbookSearch === next) return;
    this.state.ui.playbookSearch = next;
    this.notify('drawer', false);
  }

  toggleMatchPlanPlay(playId) {
    if (!playId) return false;
    if (!Array.isArray(this.state.match.matchPlanPlayIds)) {
      this.state.match.matchPlanPlayIds = [];
    }
    const idx = this.state.match.matchPlanPlayIds.indexOf(playId);
    let added = false;
    if (idx >= 0) {
      this.state.match.matchPlanPlayIds.splice(idx, 1);
    } else {
      this.state.match.matchPlanPlayIds.unshift(playId);
      added = true;
    }
    this.notify('drawer', true);
    return added;
  }

  setGuidedBriefingState({ active = false, spotlightPlayerIds = [] } = {}) {
    this.state.ui.guidedBriefingActive = Boolean(active);
    this.state.ui.guidedSpotlightPlayerIds = Array.isArray(spotlightPlayerIds) ? [...spotlightPlayerIds] : [];
    this.notify('guidedBriefing', false);
  }

  previewSubImpact(outTokenId, inPlayerId) {
    if (!outTokenId || !inPlayerId) return null;
    const activePlay = this.state.ui.activePlaybookId
      ? this.state.playbook.find((p) => p.id === this.state.ui.activePlaybookId) || null
      : null;
    return previewLiveSubstitutionImpact({
      match: this.state.match,
      mode: this.state.mode,
      outTokenId,
      inPlayerId,
      activePlay,
    });
  }

  setSubHoverPreview(tokenId, inPlayerId) {
    const prev = this.state.ui.subHoverPreview;
    if (!tokenId || !inPlayerId) {
      if (!prev) return;
      this.state.ui.subHoverPreview = null;
      this.notify('popover', false);
      return;
    }
    if (prev && prev.tokenId === tokenId && prev.inPlayerId === inPlayerId) return;
    this.state.ui.subHoverPreview = { tokenId, inPlayerId };
    this.notify('popover', false);
  }

  previewPlayAdaptation(playId, stepIndex = 0) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return null;
    const board = this.getActiveBoard();
    const activeStarterIds = board.homeTokens.map((t) => t.playerId).filter(Boolean);
    const stepPlay = { ...play, steps: [play.steps?.[stepIndex] || play.steps?.[0]] };
    return resolvePlayToLineup(
      stepPlay,
      activeStarterIds,
      this.state.match.players,
      this.state.match.matrix,
      play.lockedRoles || {}
    );
  }

  setPlayRoleLock(playId, role, playerId) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play || !role) return null;
    if (!play.lockedRoles || typeof play.lockedRoles !== 'object') play.lockedRoles = {};
    if (!playerId) {
      delete play.lockedRoles[role];
    } else {
      // Remove duplicate lock if the same player was locked to another role in this play
      Object.keys(play.lockedRoles).forEach((k) => {
        if (k !== role && play.lockedRoles[k] === playerId) delete play.lockedRoles[k];
      });
      play.lockedRoles[role] = playerId;
    }
    play.updated_at = nowIso();
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    if (this.state.ui.activePlaybookId === playId) {
      this.applyPlayToActiveBoard(playId, this.state.ui.activeStepIndex || 0);
    } else {
      this.notify('drawer', false);
    }
    return play;
  }

  togglePlayRoleLock(playId, role, playerId) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play || !role) return null;
    const currentLock = play.lockedRoles?.[role];
    if (currentLock && (!playerId || currentLock === playerId)) {
      this.setPlayRoleLock(playId, role, null);
      return { locked: false, role };
    }
    if (playerId) {
      this.setPlayRoleLock(playId, role, playerId);
      return { locked: true, role, playerId };
    }
    return null;
  }

  clearPlayRoleLocks(playId) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return null;
    play.lockedRoles = {};
    play.updated_at = nowIso();
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    if (this.state.ui.activePlaybookId === playId) {
      this.applyPlayToActiveBoard(playId, this.state.ui.activeStepIndex || 0);
    } else {
      this.notify('drawer', false);
    }
    return play;
  }

  applyPlayToActiveBoard(playId, stepIndex = 0, { showRoles = true, mirrored = undefined, recordHistory = true } = {}) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return null;
    const board = this.getActiveBoard();
    if (recordHistory) this.pushHistory();

    if (mirrored !== undefined) {
      this.state.ui.activePlayMirrored = Boolean(mirrored);
    } else if (playId !== this.state.ui.activePlaybookId) {
      this.state.ui.activePlayMirrored = false;
    }
    const useMirror = Boolean(this.state.ui.activePlayMirrored);

    const activeStarterIds = board.homeTokens.map((t) => t.playerId).filter(Boolean);
    const safeIdx = Math.max(0, Math.min(stepIndex, (play.steps?.length || 1) - 1));
    const stepPlay = { ...play, steps: [play.steps?.[safeIdx] || play.steps?.[0]] };
    const resolved = resolvePlayToLineup(
      stepPlay,
      activeStarterIds,
      this.state.match.players,
      this.state.match.matrix,
      play.lockedRoles || {},
      { mirrored: useMirror }
    );

    board.homeTokens = resolved.homeTokens;
    board.awayTokens = resolved.awayTokens;
    board.ball = resolved.ball;
    board.vectors = resolved.drawings;
    board.zones = resolved.zones || [];
    this.state.overlays.activeMoment = play.phase || null;
    if (showRoles) this.state.overlays.roles = true;
    this.state.ui.activePlaybookId = play.id;
    this.state.ui.activeStepIndex = safeIdx;
    this.state.ui.activePlayAssignments = resolved.assignments || [];

    if (PART_IDS.includes(this.state.mode)) {
      board.briefingPlayId = play.id;
      board.briefingSummary = resolved.summary;
    }

    this.notify('playbookApply');
    return { play, resolved, mirrored: useMirror };
  }

  readaptActivePlayToCurrentStarters() {
    if (!this.state.ui.activePlaybookId) return null;
    return this.applyPlayToActiveBoard(this.state.ui.activePlaybookId, this.state.ui.activeStepIndex || 0);
  }

  toggleActivePlayMirror() {
    if (this.state.ui.activePlaybookId) {
      const next = !this.state.ui.activePlayMirrored;
      this.applyPlayToActiveBoard(
        this.state.ui.activePlaybookId,
        this.state.ui.activeStepIndex || 0,
        { showRoles: true, mirrored: next }
      );
      return { mirrored: next, scope: 'play' };
    }
    // Mirror active custom board directly (tokens, ball, vectors, zones) with Undo support
    const board = this.getActiveBoard();
    this.pushHistory();
    const mirrored = mirrorStepHorizontally({
      ball: board.ball,
      roles: (board.homeTokens || []).map((t) => ({ ...t })),
      awayTokens: (board.awayTokens || []).map((a) => ({ ...a })),
      vectors: board.vectors || [],
      zones: board.zones || [],
    });
    board.homeTokens = (mirrored.roles || []).map((t) => ({ ...t }));
    board.awayTokens = (mirrored.awayTokens || []).map((a) => ({ ...a }));
    if (mirrored.ball) board.ball = mirrored.ball;
    board.vectors = mirrored.vectors || [];
    board.zones = mirrored.zones || [];
    this.notify('playbookApply');
    return { mirrored: true, scope: 'board' };
  }

  toggleActivePlayRolesCard(force = undefined) {
    this.state.ui.activePlayRolesCardOpen =
      typeof force === 'boolean' ? force : !this.state.ui.activePlayRolesCardOpen;
    this.notify('playEditor', false);
    return this.state.ui.activePlayRolesCardOpen;
  }

  setPlayAnimPlaying(flag) {
    const next = Boolean(flag);
    if (this.state.ui.playAnimPlaying === next) return;
    this.state.ui.playAnimPlaying = next;
    this.notify('playEditor', false);
  }

  togglePlayAnimLoop() {
    this.state.ui.playAnimLoop = !this.state.ui.playAnimLoop;
    this.notify('playEditor', false);
    return this.state.ui.playAnimLoop;
  }

  togglePlayAnimSpeed() {
    this.state.ui.playAnimSpeed = this.state.ui.playAnimSpeed === 0.7 ? 1 : 0.7;
    this.notify('playEditor', false);
    return this.state.ui.playAnimSpeed;
  }

  applyAbpSceneTemplate(templateId, { mirrored = false } = {}) {
    const rawTpl = ABP_SCENE_TEMPLATES.find((t) => t.id === templateId);
    if (!rawTpl) return null;

    const board = this.getActiveBoard();
    this.pushHistory();

    const stepLike = mirrored
      ? mirrorStepHorizontally({
          ball: rawTpl.ball,
          roles: rawTpl.home.map((h) => ({ role: 'APOYO_CORTO', ...h })),
          awayTokens: rawTpl.away,
        })
      : {
          ball: rawTpl.ball,
          roles: rawTpl.home.map((h) => ({ role: 'APOYO_CORTO', ...h })),
          awayTokens: rawTpl.away,
        };

    // Preserve the exact 7 starters currently on the pitch (keeping GK in slot P)
    const currentTokens = board.homeTokens || [];
    const currentIds = currentTokens.map((t) => t.playerId).filter(Boolean);
    const gkId =
      currentTokens.find((t) => t.slot === 'P' && t.playerId)?.playerId ||
      currentIds.find((id) => this.getPlayerById(id)?.isGK) ||
      currentIds[0] ||
      null;
    const outfieldPool = currentIds.filter((id) => id !== gkId);

    board.homeTokens = (stepLike.roles || []).map((pos, idx) => ({
      id: `home_${pos.slot}_${idx}`,
      team: 'home',
      slot: pos.slot,
      playerId: pos.slot === 'P' ? gkId : outfieldPool.shift() || null,
      x: pos.x,
      y: pos.y,
    }));
    board.awayTokens = (stepLike.awayTokens || []).map((a, idx) => ({
      id: `riv_${idx + 1}`,
      team: 'away',
      slot: a.slot || 'R',
      number: idx + 1,
      name: '',
      x: a.x,
      y: a.y,
    }));
    board.ball = stepLike.ball ? { ...stepLike.ball } : { x: 0.5, y: 0.5 };
    board.vectors = [];
    board.zones = [];

    this.state.overlays.activeMoment = rawTpl.phase || 'ABP';
    this.state.ui.rivalVisible = true;
    this.state.ui.rivalHidden = false;
    this.state.ui.activePlaybookId = null;
    this.state.ui.activeStepIndex = 0;
    this.state.ui.activePlayAssignments = [];
    this.state.ui.activePlayMirrored = false;
    this.state.ui.activePlayRolesCardOpen = false;
    this.state.ui.playAnimPlaying = false;
    this.state.ui.activeDrawer = null;

    this.notify('playbookApply');
    return rawTpl;
  }

  _boardToStep(board, label = 'Paso') {
    const roleFallbacks = ['CIERRE', 'COBERTURA', 'APOYO_CORTO', 'SALIDA_BASE', 'REMATE_1P', 'REMATE_2P', 'RUPTURA'];
    return {
      label,
      ball: deepClone(board.ball || { x: 0.5, y: 0.5 }),
      roles: (board.homeTokens || []).map((t, idx) => ({
        role: t.playRole || roleFallbacks[idx % roleFallbacks.length],
        slot: t.slot || 'C',
        x: t.x,
        y: t.y,
      })),
      awayTokens: (board.awayTokens || []).map((a, idx) => ({
        slot: a.slot || 'R',
        number: a.number || idx + 1,
        x: a.x,
        y: a.y,
      })),
      vectors: deepClone(board.vectors || []),
      zones: deepClone(board.zones || []),
    };
  }

  startEditingPlay(playId, stepIndex = 0) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return null;
    const safeIdx = Math.max(0, Math.min(stepIndex, (play.steps?.length || 1) - 1));
    this.applyPlayToActiveBoard(playId, safeIdx, { showRoles: true });
    this.state.ui.editingPlayId = playId;
    this.state.ui.editingPlayStep = safeIdx;
    this.state.ui.activeDrawer = null;
    this.notify('playEditor', false);
    return play;
  }

  stopEditingPlay() {
    this.state.ui.editingPlayId = null;
    this.state.ui.editingPlayStep = 0;
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playEditor', false);
  }

  captureStepToPlay(playId, stepIndex) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return null;
    const board = this.getActiveBoard();
    const safeIdx = Math.max(0, Math.min(stepIndex, (play.steps?.length || 1) - 1));
    const prevLabel = play.steps[safeIdx]?.label || `Paso ${safeIdx + 1}`;
    play.steps[safeIdx] = this._boardToStep(board, prevLabel);
    play.updated_at = nowIso();
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playEditor', false);
    return play.steps[safeIdx];
  }

  addPlayStep(playId) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return -1;
    const board = this.getActiveBoard();
    if (!Array.isArray(play.steps)) play.steps = [];
    const nextNum = play.steps.length + 1;
    play.steps.push(this._boardToStep(board, `Paso ${nextNum}`));
    play.updated_at = nowIso();
    const nextIdx = play.steps.length - 1;
    this.state.ui.editingPlayStep = nextIdx;
    this.state.ui.activeStepIndex = nextIdx;
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playEditor', false);
    return nextIdx;
  }

  deletePlayStep(playId, stepIndex) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play || (play.steps?.length || 0) <= 1) return false;
    play.steps.splice(stepIndex, 1);
    const nextIdx = Math.max(0, Math.min(stepIndex, play.steps.length - 1));
    this.state.ui.editingPlayStep = nextIdx;
    this.state.ui.activeStepIndex = nextIdx;
    play.updated_at = nowIso();
    this.applyPlayToActiveBoard(playId, nextIdx);
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    return true;
  }

  setSpeakingPlayId(playId = null) {
    const next = playId || null;
    if (this.state.ui.speakingPlayId === next) return;
    this.state.ui.speakingPlayId = next;
    this.notify('playEditor', false);
  }

  updatePlayMeta(playId, { code, title, phase, notes, explanation }) {
    const play = this.state.playbook.find((p) => p.id === playId);
    if (!play) return null;
    if (code !== undefined) play.code = String(code).trim().toUpperCase().slice(0, 20) || play.code;
    if (title !== undefined) play.title = String(title).trim().slice(0, 48) || play.title;
    if (phase !== undefined) play.phase = phase;
    if (notes !== undefined) play.notes = String(notes).trim().slice(0, 140);
    if (explanation !== undefined) play.explanation = String(explanation).trim().slice(0, 600);
    play.updated_at = nowIso();
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playbook', false);
    return play;
  }

  clonePlay(playId) {
    const orig = this.state.playbook.find((p) => p.id === playId);
    if (!orig) return null;
    const copy = stampEntity(
      {
        ...deepClone(orig),
        id: uuidv4(),
        isSeed: false,
        code: `${orig.code.slice(0, 15)}-COP`,
        title: `${orig.title} (copia)`,
        favorite: false,
      },
      this.state.match.team_id
    );
    this.state.playbook.unshift(copy);
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playbook', false);
    return copy;
  }

  restoreSeedPlaybook() {
    const customs = this.state.playbook.filter((p) => !p.isSeed && !p.id.startsWith('play_'));
    const seeds = createSeedPlaybook(this.state.match.team_id);
    this.state.playbook = [...seeds, ...customs];
    this.storage.savePlaybook(this.state.playbook).catch(() => {});
    this.notify('playbook', false);
    return this.state.playbook.length;
  }

  saveCurrentBoardAsPlay({ code, title, phase, sub, notes, explanation }) {
    const board = this.getActiveBoard();
    const play = stampEntity(
      {
        id: uuidv4(),
        isSeed: false,
        code: String(code || `${phase}-01-NEW`).toUpperCase().slice(0, 20),
        title: String(title || 'Jugada guardada').trim(),
        phase: phase || 'ATA',
        sub: sub || 'GEN',
        favorite: false,
        tags: [board.formationId || '3-3', 'PROPIA'],
        notes: String(notes || '').trim(),
        explanation: String(explanation || '').trim().slice(0, 600),
        steps: [this._boardToStep(board, 'Paso 1')],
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
      this.state.ui.activePlayAssignments = [];
    }
    if (this.state.ui.editingPlayId === playId) {
      this.state.ui.editingPlayId = null;
      this.state.ui.editingPlayStep = 0;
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
    const goalElapsedSec = minute !== null && minute !== '' ? Math.max(0, (min - 1) * 60) : Math.max(0, liveSec);
    const player = playerId ? this.getPlayerById(playerId) : null;
    const goal = stampEntity(
      {
        team,
        playerId: team === 'home' ? player?.id || null : null,
        playerName: team === 'home' ? player?.name || 'Gol' : this.state.match.rival.name,
        minute: min,
        elapsedSec: goalElapsedSec,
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
    const activePartIds = this.getActivePartIds();
    const order = active
      ? [active.id, ...activePartIds.slice().reverse().filter((id) => id !== active.id)]
      : activePartIds.slice().reverse();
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
    if (slicePauseClock(this.state.match)) this.notify('timer');
  }

  resumeClock() {
    if (sliceResumeClock(this.state.match)) {
      this.state.ui.breakTimer = null;
      const curP = Math.max(1, Math.min(this.getPeriodCount(), Number(this.state.match.clock?.period) || 1));
      const curPart = this.state.match.parts?.[`part${curP}`];
      if (curPart) ensurePartStintsInitialized(curPart, 0);
      this.notify('timer');
    }
  }

  toggleTimer() {
    if (this.state.match.clock.running) this.pauseClock();
    else this.resumeClock();
  }

  startPeriod(periodNum) {
    const totalPeriods = this.getPeriodCount();
    const p = Math.max(1, Math.min(totalPeriods, Number(periodNum) || 1));
    this.state.match.clock = {
      ...(this.state.match.clock || {}),
      period: p,
      elapsedSec: 0,
      running: true,
      lastTickAt: Date.now(),
    };
    this.state.match.periodEndAnnounced = false;
    this.state.match.preEndAnnounced = false;
    this.state.match.status = String(p);
    this.state.mode = `part${p}`;
    this.state.ui.activeDrawer = null;
    this.state.ui.breakTimer = null;

    const part = this.state.match.parts[`part${p}`];
    if (part) {
      part.stints = [];
      ensurePartStintsInitialized(part, 0);
    }
    const warnings = [];
    const tokens = part?.homeTokens || [];
    if (!tokens.find((t) => t.slot === 'P' && t.playerId)) warnings.push('falta portero');
    const emptyCount = tokens.filter((t) => !t.playerId).length;
    if (emptyCount > 0) warnings.push(`hay ${emptyCount} hueco${emptyCount > 1 ? 's' : ''} sin cubrir`);

    this.notify('periodStart');
    return { period: p, periodCount: totalPeriods, warnings };
  }

  endPeriod() {
    const c = this.state.match.clock;
    const finalSec = this.getLiveElapsedSec();
    c.elapsedSec = finalSec;
    c.running = false;
    c.lastTickAt = null;
    this.state.match.periodEndAnnounced = true;
    this.state.match.preEndAnnounced = true;

    const totalPeriods = this.getPeriodCount();
    const currentP = Math.max(1, Math.min(totalPeriods, Number(c.period) || 1));
    const curPart = this.state.match.parts[`part${currentP}`];
    if (curPart) {
      if (finalSec > 0) ensurePartStintsInitialized(curPart, 0);
      closeOpenPartStints(curPart, finalSec);
    }
    const pendingSubsCount = curPart?.pendingSubs?.length || 0;
    const score = this.syncScoreFromParts();

    if (currentP >= totalPeriods) {
      this.state.match.status = 'FIN';
      this.state.ui.breakTimer = null;
      this.notify('periodEnd');
      return { period: currentP, periodCount: totalPeriods, isFinal: true, nextPeriod: null, score, pendingSubsCount };
    }

    const nextP = currentP + 1;
    this.state.match.clock = { ...(c || {}), period: nextP, elapsedSec: 0, running: false, lastTickAt: null };
    this.state.match.periodEndAnnounced = false;
    this.state.match.preEndAnnounced = false;
    this.state.match.status = String(nextP);
    this.state.mode = `part${nextP}`;
    this.openBreakTimer({
      fromPeriod: currentP,
      nextPeriod: nextP,
      durationSec: Number(this.state.match.breakDurationSec) || 120,
      autoStart: true,
      silent: true,
    });
    this.notify('periodEnd');
    return {
      period: currentP,
      periodCount: totalPeriods,
      isFinal: false,
      nextPeriod: nextP,
      score,
      pendingSubsCount,
      breakTimer: this.state.ui.breakTimer,
    };
  }

  // ---- Break Assistant (Descanso entre partes: crono 2/3/5m + auto-aplicar cambios) ----
  openBreakTimer({ fromPeriod = 1, nextPeriod = 2, durationSec = 120, autoStart = true, silent = false } = {}) {
    const dur = Math.max(30, Math.min(900, Math.round(Number(durationSec) || 120)));
    this.state.ui.breakTimer = {
      fromPeriod,
      nextPeriod,
      fromPartId: `part${fromPeriod}`,
      nextPartId: `part${nextPeriod}`,
      durationSec: dur,
      remainingSec: dur,
      running: Boolean(autoStart),
      lastTickAt: autoStart ? Date.now() : null,
      warned30: false,
      endedAnnounced: false,
    };
    if (!silent) this.notify('breakTimer', false);
    return this.state.ui.breakTimer;
  }

  getBreakRemainingSec(nowMs = Date.now()) {
    const bt = this.state.ui.breakTimer;
    if (!bt) return 0;
    if (!bt.running || !bt.lastTickAt) return Math.max(0, Number(bt.remainingSec) || 0);
    const delta = Math.max(0, (nowMs - bt.lastTickAt) / 1000);
    return Math.max(0, (Number(bt.remainingSec) || 0) - delta);
  }

  setBreakTimerDuration(seconds) {
    const bt = this.state.ui.breakTimer;
    const dur = Math.max(30, Math.min(900, Math.round(Number(seconds) || 120)));
    this.state.match.breakDurationSec = dur;
    if (!bt) return null;
    bt.durationSec = dur;
    bt.remainingSec = dur;
    bt.running = true;
    bt.lastTickAt = Date.now();
    bt.warned30 = false;
    bt.endedAnnounced = false;
    this.notify('breakTimer', false);
    return bt;
  }

  toggleBreakTimer() {
    const bt = this.state.ui.breakTimer;
    if (!bt) return null;
    if (bt.running) {
      bt.remainingSec = this.getBreakRemainingSec();
      bt.running = false;
      bt.lastTickAt = null;
    } else {
      if (bt.remainingSec <= 0) {
        bt.remainingSec = bt.durationSec;
        bt.warned30 = false;
        bt.endedAnnounced = false;
      }
      bt.running = true;
      bt.lastTickAt = Date.now();
    }
    this.notify('breakTimer', false);
    return bt;
  }

  dismissBreakTimer() {
    if (!this.state.ui.breakTimer) return;
    this.state.ui.breakTimer = null;
    this.notify('breakTimer', false);
  }

  toggleBreakBriefingCard(force = null) {
    const next = typeof force === 'boolean' ? force : !(this.state.ui.breakBriefingOpen !== false);
    this.state.ui.breakBriefingOpen = next;
    this.notify('breakTimer', false);
    return next;
  }

  getHalfTimeBriefing(fromPeriod = null, nextPeriod = null) {
    const bt = this.state.ui.breakTimer;
    const fromP = fromPeriod ?? bt?.fromPeriod ?? (Number(this.state.match.clock?.period) || 1);
    const periodCount = this.getPeriodCount();
    const nextP = nextPeriod ?? bt?.nextPeriod ?? Math.min(periodCount, fromP + 1);
    return buildHalfTimeBriefing({
      match: this.state.match,
      playbook: this.state.playbook,
      fromPeriod: fromP,
      nextPeriod: nextP,
      rankPlaysFn: rankPlaysForRival,
      normalizeSpeechFn: normalizeForSpeech,
    });
  }

  checkBreakTimerAlerts(nowMs = Date.now()) {
    const bt = this.state.ui.breakTimer;
    if (!bt || !bt.running) return null;
    const rem = this.getBreakRemainingSec(nowMs);
    if (rem <= 0 && !bt.endedAnnounced) {
      bt.remainingSec = 0;
      bt.running = false;
      bt.lastTickAt = null;
      bt.endedAnnounced = true;
      this.notify('breakTimer', false);
      return { kind: 'done', nextPeriod: bt.nextPeriod, remainingSec: 0 };
    }
    if (rem > 0 && rem <= 30 && !bt.warned30) {
      bt.warned30 = true;
      return { kind: 'warn30', nextPeriod: bt.nextPeriod, remainingSec: Math.ceil(rem) };
    }
    return null;
  }

  getBreakPendingSubs() {
    const bt = this.state.ui.breakTimer;
    const fromPartId = bt?.fromPartId || null;
    const nextPartId = bt?.nextPartId || `part${Math.min(this.getPeriodCount(), Number(this.state.match.clock?.period) || 1)}`;
    const fromSubs = fromPartId ? (this.state.match.parts?.[fromPartId]?.pendingSubs || []) : [];
    const nextSubs = this.state.match.parts?.[nextPartId]?.pendingSubs || [];
    return {
      count: fromSubs.length + nextSubs.length,
      fromPartId,
      nextPartId,
      fromSubs,
      nextSubs,
    };
  }

  applyBreakPendingSubs() {
    const info = this.getBreakPendingSubs();
    const targetPart = this.state.match.parts?.[info.nextPartId];
    if (!targetPart || info.count === 0) return 0;

    // Ensure undo stack records snapshot on target part
    const prevMode = this.state.mode;
    this.state.mode = info.nextPartId;
    this.pushHistory();

    const applyList = (subs) => {
      let applied = 0;
      subs.forEach((sub) => {
        if (!sub?.inPlayerId) return;
        const tokens = targetPart.homeTokens || [];
        let targetTok =
          (sub.outPlayerId ? tokens.find((t) => t.playerId === sub.outPlayerId) : null) ||
          (sub.outTokenId ? tokens.find((t) => t.id === sub.outTokenId) : null) ||
          (sub.slot ? tokens.find((t) => t.slot === sub.slot) : null);
        if (!targetTok) return;
        // Avoid duplicating inPlayerId if already on pitch in another slot
        const dupTok = tokens.find((t) => t.playerId === sub.inPlayerId && t.id !== targetTok.id);
        const prevPlayerId = targetTok.playerId;
        targetTok.playerId = sub.inPlayerId;
        if (dupTok) dupTok.playerId = prevPlayerId;
        applied += 1;
      });
      return applied;
    };

    let totalApplied = 0;
    if (info.fromPartId && info.fromSubs.length) {
      totalApplied += applyList(info.fromSubs);
      this.state.match.parts[info.fromPartId].pendingSubs = [];
    }
    if (info.nextSubs.length) {
      totalApplied += applyList(info.nextSubs);
      targetPart.pendingSubs = [];
    }

    this.state.mode = prevMode;
    this.notify('swap');
    return totalApplied;
  }

  checkQuarterTimeAnnouncement() {
    const enabled = this.state.voice?.quarterAlertsEnabled !== false;
    const res = sliceCheckQuarter(this.state.match, enabled);
    if (!res) return null;
    this.notify('quarterAlert', false);
    return res;
  }

  checkPreEndWarning() {
    const res = sliceCheckPreEnd(this.state.match);
    if (!res) return null;
    this.notify('preEndWarning');
    return res;
  }

  checkPeriodEndAnnouncement() {
    const res = sliceCheckPeriodEnd(this.state.match, () => this.syncScoreFromParts());
    if (!res) return null;
    if (res.autoPaused) {
      const curPart = this.state.match.parts?.[`part${res.period}`];
      if (curPart) {
        ensurePartStintsInitialized(curPart, 0);
        closeOpenPartStints(curPart, res.duration);
      }
    }
    this.recordTelemetry({
      trigger: 'period_end',
      suggestionId: `period_end_${res.period}`,
      priority: 'critical',
      outcome: 'applied',
    });
    this.notify('periodEndReached');
    return res;
  }

  tickTimer() {
    if (!this.state.match.clock?.running) return;
    this.notify('timerTick', false);
  }

  armClockReset(nowMs = Date.now(), windowMs = 3500) {
    this.state.ui.clockResetArmedUntil = nowMs + windowMs;
    this.notify('timer', false);
    return this.state.ui.clockResetArmedUntil;
  }

  isClockResetArmed(nowMs = Date.now()) {
    return Number(this.state.ui.clockResetArmedUntil || 0) > nowMs;
  }

  clearClockResetArm() {
    if (!this.state.ui.clockResetArmedUntil) return;
    this.state.ui.clockResetArmedUntil = 0;
    this.notify('timer', false);
  }

  resetTimer() {
    const curP = Math.max(1, Math.min(this.getPeriodCount(), Number(this.state.match.clock?.period) || 1));
    const curPart = this.state.match.parts?.[`part${curP}`];
    const snapshot = {
      period: curP,
      elapsedSec: this.getLiveElapsedSec(),
      running: Boolean(this.state.match.clock?.running),
      periodEndAnnounced: Boolean(this.state.match.periodEndAnnounced),
      preEndAnnounced: Boolean(this.state.match.preEndAnnounced),
      quarterAnnounced: Array.isArray(this.state.match.quarterAnnounced) ? [...this.state.match.quarterAnnounced] : [],
      stints: curPart?.stints ? deepClone(curPart.stints) : [],
    };
    this.state.ui.clockResetArmedUntil = 0;
    sliceResetClock(this.state.match);
    if (curPart) curPart.stints = [];
    this.notify('timer');
    return snapshot;
  }

  restoreClockSnapshot(snapshot) {
    if (!snapshot) return false;
    const p = Math.max(1, Math.min(this.getPeriodCount(), Number(snapshot.period) || 1));
    this.state.match.clock = {
      period: p,
      elapsedSec: Math.max(0, Number(snapshot.elapsedSec) || 0),
      running: Boolean(snapshot.running),
      lastTickAt: snapshot.running ? Date.now() : null,
    };
    this.state.match.periodEndAnnounced = Boolean(snapshot.periodEndAnnounced);
    this.state.match.preEndAnnounced = Boolean(snapshot.preEndAnnounced);
    this.state.match.quarterAnnounced = Array.isArray(snapshot.quarterAnnounced) ? [...snapshot.quarterAnnounced] : [];
    const part = this.state.match.parts?.[`part${p}`];
    if (part && Array.isArray(snapshot.stints)) {
      part.stints = deepClone(snapshot.stints);
    }
    this.state.ui.clockResetArmedUntil = 0;
    this.notify('timer');
    return true;
  }

  adjustClockMinutes(deltaMin) {
    const nextSec = sliceAdjustClockMinutes(this.state.match, deltaMin);
    this.notify('timer');
    return nextSec;
  }

  setClockMinute(targetMin) {
    const nextSec = sliceSetClockMinute(this.state.match, targetMin);
    this.notify('timer');
    return nextSec;
  }

  setPeriodDuration(seconds, opts = {}) {
    const res = sliceSetPeriodDuration(this.state.match, seconds, opts);
    this.notify('timer');
    return res;
  }

  getPeriodDurationSec() {
    return sliceGetPeriodDurationSec(this.state.match);
  }

  setAutoPauseOnPeriodEnd(active) {
    this.state.match.autoPauseOnPeriodEnd = Boolean(active);
    this.notify('config');
  }

  setPreEndWarningSec(seconds) {
    this.state.match.preEndWarningSec = Math.max(0, Math.min(60, Math.round(Number(seconds) || 0)));
    this.state.match.preEndAnnounced = false;
    this.notify('config');
  }

  // ---- Telemetry & Match Automations ----
  recordTelemetry(payload = {}) {
    return recordTelemetryEntry(this.state, this.storage, payload);
  }

  getTacticalMetrics() {
    return getMetricsSummary(this.state);
  }

  _getActivePeriodNum() {
    const total = this.getPeriodCount();
    const raw = this.state.mode?.startsWith('part')
      ? Number(this.state.mode.replace('part', ''))
      : (this.state.match.clock?.period || 1);
    return Math.max(1, Math.min(total, Number(raw) || 1));
  }

  _ensureSessionDecisions() {
    if (!this.state.ui.sessionDecisions || typeof this.state.ui.sessionDecisions !== 'object') {
      this.state.ui.sessionDecisions = { entries: [], lastApplied: null, rivalEpoch: 0, suppressed: {} };
    }
    if (!Array.isArray(this.state.ui.sessionDecisions.entries)) this.state.ui.sessionDecisions.entries = [];
    if (!this.state.ui.sessionDecisions.suppressed) this.state.ui.sessionDecisions.suppressed = {};
    return this.state.ui.sessionDecisions;
  }

  recordSessionDecision(suggestion, outcome = 'applied') {
    if (!suggestion) return null;
    const sd = this._ensureSessionDecisions();
    const period = this._getActivePeriodNum();
    const rivalEpoch = Number(sd.rivalEpoch) || 0;
    const key = suggestion.suppressionKey || suggestion.trigger || suggestion.id;
    const entry = {
      id: suggestion.id || key,
      key,
      trigger: suggestion.trigger || 'unknown',
      priority: suggestion.priority || 'soft',
      period,
      rivalEpoch,
      outcome,
      ts: Date.now(),
    };
    sd.entries.push(entry);
    if (outcome === 'applied') {
      sd.lastApplied = entry;
    } else if ((outcome === 'dismissed' || outcome === 'undone_4s') && entry.priority !== 'critical') {
      const negCount = sd.entries.filter(
        (e) =>
          e.key === key &&
          e.period === period &&
          e.rivalEpoch === rivalEpoch &&
          (e.outcome === 'dismissed' || e.outcome === 'undone_4s')
      ).length;
      if (negCount >= 2) {
        sd.suppressed[key] = { period, rivalEpoch, count: negCount, reason: 'anti_loop_2x' };
      }
    }
    return entry;
  }

  getLineupMatchupAnalysis() {
    const board = this.getActiveBoard();
    return evaluateLineupMatchups({
      homeTokens: board?.homeTokens || [],
      awayTokens: board?.awayTokens || [],
      players: this.state.match.players || [],
      threats: this.state.match.rival?.threats || [],
      rival: this.state.match.rival || {},
      activeMoment: this.state.overlays?.activeMoment || null,
    });
  }

  validateSubImpact(outPlayerId, inPlayerId, { isLive = false, periodNum = undefined } = {}) {
    const currentPeriod = periodNum !== undefined ? periodNum : this._getActivePeriodNum();
    const rules = {
      ...(this.state.match.competitionRules || {}),
      periodCount: this.getPeriodCount(),
      periodsCount: this.getPeriodCount(),
      strictNormative: this.state.match.strictNormative !== false && this.state.match.competitionRules?.strictNormative !== false,
    };
    return validateSubFutureImpact({
      parts: this.state.match.parts,
      players: this.state.match.players,
      rules,
      currentPeriod,
      outPlayerId,
      inPlayerId,
      isLive,
    });
  }

  getActiveAutomations() {
    const list = getAutomationsList(this.state, this.getLiveElapsedSec());
    const hasCritical = list.some((s) => s.priority === 'critical');
    const rivalProp = this.state.ui.lastRivalAnalysis?.proposal;
    const dismissed = this.state.ui.dismissedSuggestionIds || [];
    const periodNum = this._getActivePeriodNum();
    const sd = this._ensureSessionDecisions();
    if (
      rivalProp &&
      !dismissed.includes(rivalProp.id) &&
      !hasCritical &&
      !isSuggestionSuppressed(rivalProp, sd, periodNum)
    ) {
      list.push({ ...rivalProp, ...scoreSuggestionPriority(rivalProp) });
    }
    const rank = { critical: 3, high: 2, soft: 1 };
    list.sort((a, b) => {
      const tierDiff = (rank[b.priority] || 0) - (rank[a.priority] || 0);
      if (tierDiff !== 0) return tierDiff;
      return (b.priorityScore || 0) - (a.priorityScore || 0);
    });
    return list;
  }

  /**
   * Respuesta directa del asistente cuando el entrenador pregunta "¿qué hago?" por voz.
   * - Prioridad 1: alertas críticas (`period_end`, `blue_card`, `injury`, `red_card`).
   * - Prioridad 2: resto de automatizaciones y análisis reactivo del rival.
   * - Prioridad 3: desajuste táctico concreto del `strategyEngine`.
   * - Prioridad 4: control normativo si hay jugadores en riesgo de no cumplir el mín. de partes en tramos avanzados.
   * - Solo responde literalmente "Nada." si no hay alertas ni riesgos normativos pendientes.
   */
  getAssistantAdviceForVoice() {
    const automations = this.getActiveAutomations();
    if (automations.length > 0) {
      const critical = automations.find((a) => a.priority === 'critical');
      const top = critical || automations[0];
      return {
        hasProposal: true,
        speech: top.speech || `${top.headline}. ${top.detail || ''}`.trim(),
        suggestion: top,
      };
    }

    const totalPeriods = this.getPeriodCount();
    const periodNum = Math.min(
      totalPeriods,
      this.state.mode?.startsWith('part')
        ? Number(this.state.mode.replace('part', ''))
        : (this.state.match.clock?.period || 1)
    );

    const rec = computeStrategyRecommendation({
      scores: this.getTotalScores(),
      mode: this.state.mode,
      timerSeconds: this.getLiveElapsedSec(),
      rival: this.state.match.rival,
      objective: this.state.match.objective,
      activeFormation: this.getActiveBoard().formationId,
      warningsCount: this.getWarnings().length,
      playbook: this.state.playbook,
      periodCount: totalPeriods,
    });

    if (rec.hasActionableDelta) {
      const topPlay = rec.recommendedPlays?.[0];
      const playTxt = topPlay ? ` Jugada sugerida: ${topPlay.title}.` : '';
      return {
        hasProposal: true,
        speech: `${rec.headline}. Usa ${rec.recommendedFormation} en fase ${rec.recommendedPhase}.${playTxt}`,
        suggestion: {
          id: `strategy_voice_${rec.recommendedFormation}_${rec.recommendedPhase}`,
          trigger: 'strategy_query',
          priority: 'high',
          headline: rec.headline,
          detail: `${rec.recommendedFormation} · ${rec.recommendedPhase}`,
          applyPayload: rec.applyPayload,
          actionType: 'apply_strategy',
        },
      };
    }

    // Normative compliance guard in advanced periods (skipped when strictNormative === false)
    const strictNorm = this.state.match.competitionRules?.strictNormative !== false && this.state.match.strictNormative !== false;
    if (strictNorm) {
      const normRisk = getPlayersAtMinPeriodsRisk({
        parts: this.state.match.parts,
        players: this.state.match.players,
        rules: this.state.match.competitionRules,
        currentPeriod: periodNum,
      });
      const urgentRisk = normRisk.atRisk.filter((r) => r.cannotReach || periodNum >= 2);
      if (urgentRisk.length > 0) {
        const names = urgentRisk.slice(0, 2).map((r) => r.player.name).join(' y ');
        const extra = urgentRisk.length > 2 ? ` y ${urgentRisk.length - 2} más` : '';
        const msg = `Control de normativa: ${names}${extra} bajo el mínimo de ${normRisk.minReq} partes.`;
        return {
          hasProposal: true,
          speech: msg,
          suggestion: {
            id: `norm_risk_${periodNum}_${urgentRisk.length}`,
            trigger: 'normative_control',
            priority: 'soft',
            headline: 'Control de mínimo de partes',
            detail: msg,
            actionType: 'open_lineup',
          },
        };
      }
    }

    return {
      hasProposal: false,
      speech: 'Nada.',
      suggestion: null,
    };
  }

  // ---- Match History & Archive (separates official vs test) ----
  async archiveCurrentMatch() {
    this.syncScoreFromParts();
    const report = buildMatchArchiveReport(this.state.match, this.state.telemetry || [], this.getActivePartIds());
    const next = [report, ...(this.state.matchHistory || []).filter((r) => r.matchId !== report.matchId)];
    this.state.matchHistory = next;
    await this.storage.setMeta?.('matchHistory', next);
    this.notify('history', false);
    return report;
  }

  getArchivedMatches({ includeTests = undefined } = {}) {
    const flag = includeTests !== undefined ? includeTests : Boolean(this.state.historyIncludeTests);
    return filterMatchHistory(this.state.matchHistory || [], { includeTests: flag });
  }

  async deleteArchivedMatch(archiveId) {
    const next = (this.state.matchHistory || []).filter((r) => r.id !== archiveId);
    this.state.matchHistory = next;
    await this.storage.setMeta?.('matchHistory', next);
    this.notify('history', false);
  }

  setHistoryIncludeTests(flag) {
    this.state.historyIncludeTests = Boolean(flag);
    this.notify('config', false);
  }

  // ---- Opt-in Supabase Config ----
  async setSupabaseConfig(patch) {
    this.state.syncConfig = { ...(this.state.syncConfig || {}), ...patch };
    await this.storage.setMeta?.('supabaseConfig', this.state.syncConfig);
    this.notify('config', false);
  }

  // ---- Interactive P1–PN Matrix Toggle ----
  togglePlayerInPart(playerId, partNum) {
    const maxP = this.getPeriodCount();
    const pid = `part${Math.max(1, Math.min(maxP, Number(partNum) || 1))}`;
    const part = this.state.match.parts?.[pid];
    if (!part) return null;
    const tokens = part.homeTokens || [];
    const existing = tokens.find((t) => t.playerId === playerId);
    this.pushHistory();
    if (existing) {
      existing.playerId = null;
      this.notify('roster');
      return 'removed';
    }
    const empty = tokens.find((t) => !t.playerId);
    if (empty) {
      empty.playerId = playerId;
      this.notify('roster');
      return 'added';
    }
    return 'full';
  }

  applySuggestion(suggestion) {
    if (!suggestion) return false;
    this.recordSessionDecision(suggestion, 'applied');
    this.recordTelemetry({
      trigger: suggestion.trigger,
      suggestionId: suggestion.id,
      priority: suggestion.priority,
      outcome: 'applied',
    });

    if (suggestion.actionType === 'apply_crisis_plan') {
      const part = this.getCurrentPart() || this.state.match.parts[`part${this.state.match.clock?.period || 1}`];
      this.pushHistory();
      // Paso 1: aplicar relevo del jugador sancionado/lesionado si hay candidato
      if (suggestion.replacement && part) {
        const { tokenId, inPlayerId } = suggestion.replacement;
        const tok = part.homeTokens?.find((t) => t.id === tokenId);
        if (tok && inPlayerId) {
          const elapsedSec = this.getLiveElapsedSec();
          if (this.state.match.clock?.running || elapsedSec > 0) ensurePartStintsInitialized(part, 0);
          tok.playerId = inPlayerId;
          reconcilePartStintsWithTokens(part, elapsedSec);
          this.state.ui.blueCardPrompt = null;
        }
      }
      // Paso 2: aplicar ajuste táctico/estabilizador en la misma acción
      if (suggestion.applyPayload) {
        this.applyStrategyPayload(suggestion.applyPayload);
      } else {
        this.notify('swap');
      }
      if (suggestion.id) {
        if (!Array.isArray(this.state.ui.dismissedSuggestionIds)) this.state.ui.dismissedSuggestionIds = [];
        if (!this.state.ui.dismissedSuggestionIds.includes(suggestion.id)) {
          this.state.ui.dismissedSuggestionIds.push(suggestion.id);
        }
      }
      return true;
    }

    if (suggestion.actionType === 'apply_replacement' && suggestion.replacement) {
      const { tokenId, inPlayerId } = suggestion.replacement;
      const part = this.getCurrentPart() || this.state.match.parts[`part${this.state.match.clock?.period || 1}`];
      const tok = part?.homeTokens?.find((t) => t.id === tokenId);
      if (tok) {
        this.pushHistory();
        const elapsedSec = this.getLiveElapsedSec();
        if (this.state.match.clock?.running || elapsedSec > 0) ensurePartStintsInitialized(part, 0);
        tok.playerId = inPlayerId;
        reconcilePartStintsWithTokens(part, elapsedSec);
        this.state.ui.blueCardPrompt = null;
        this.notify('swap');
        return true;
      }
    }
    if (suggestion.actionType === 'apply_p4_balance' && Array.isArray(suggestion.balancePairs) && suggestion.balancePairs.length) {
      const targetPartId = suggestion.partId || `part${this.getPeriodCount()}`;
      const targetPart = this.state.match.parts?.[targetPartId];
      if (targetPart) {
        this.pushHistory();
        const elapsedSec = this.getLiveElapsedSec();
        if (this.state.match.clock?.running || elapsedSec > 0) ensurePartStintsInitialized(targetPart, 0);
        let applied = 0;
        suggestion.balancePairs.forEach((pair) => {
          const tok = (targetPart.homeTokens || []).find((t) => t.id === pair.tokenId);
          if (tok && pair.inPlayerId) {
            tok.playerId = pair.inPlayerId;
            applied += 1;
          }
        });
        reconcilePartStintsWithTokens(targetPart, elapsedSec);
        if (!Array.isArray(this.state.ui.dismissedSuggestionIds)) this.state.ui.dismissedSuggestionIds = [];
        if (suggestion.id && !this.state.ui.dismissedSuggestionIds.includes(suggestion.id)) {
          this.state.ui.dismissedSuggestionIds.push(suggestion.id);
        }
        if (applied > 0) {
          this.notify('swap');
          return true;
        }
      }
    }
    if (suggestion.actionType === 'apply_strategy' && suggestion.applyPayload) {
      this.applyStrategyPayload(suggestion.applyPayload);
      if ((suggestion.trigger === 'rival_change' || suggestion.trigger === 'matchup_gap') && suggestion.id) {
        if (!Array.isArray(this.state.ui.dismissedSuggestionIds)) this.state.ui.dismissedSuggestionIds = [];
        if (!this.state.ui.dismissedSuggestionIds.includes(suggestion.id)) {
          this.state.ui.dismissedSuggestionIds.push(suggestion.id);
        }
      }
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
    this.recordSessionDecision(suggestion, 'dismissed');
    this.recordTelemetry({
      trigger: suggestion.trigger,
      suggestionId: suggestion.id,
      priority: suggestion.priority,
      outcome: 'dismissed',
    });
    this.notify('automation', false);
    return true;
  }

  hasUnsavedMatchChanges() {
    const m = this.state.match;
    if (!m) return false;
    if (this.getLiveElapsedSec() > 0 || m.clock?.running) return true;
    if ((m.score?.team || 0) > 0 || (m.score?.rival || 0) > 0) return true;
    if ((m.tacticBoard?.vectors?.length || 0) > 0) return true;
    if ((m.players || []).some((p) => p.status && p.status !== 'available' && p.available !== false)) return true;
    const parts = Object.values(m.parts || {});
    return parts.some(
      (p) =>
        (p.vectors?.length || 0) > 0 ||
        (p.goals?.length || 0) > 0 ||
        (p.pendingSubs?.length || 0) > 0 ||
        Boolean(p.notes && p.notes.trim())
    );
  }

  // ---- Reset Limpio & Simulación Test 4 × 90 s ----
  async resetMatch({ keepRival = true } = {}) {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    const isSyntheticTestRival = this.state.match.testMode && this.state.match.rival?.name === 'TEST-F7';
    const prevRival = keepRival && !isSyntheticTestRival ? deepClone(this.state.match.rival) : null;
    const rawResetPlayers = (this.state.match.players || []).map((p) =>
      normalizePlayer(
        { ...p, status: p.available === false ? 'injured' : 'available' },
        this.state.match.team_id
      )
    );
    const cleanPlayers = migrateLegacySeedPlayers(rawResetPlayers, {
      currentVersion: OFFICIAL_SQUAD_VERSION,
      teamId: this.state.match.team_id,
    }).players;
    const oldMatchId = this.state.match.id;
    try {
      await this.storage.clearTelemetry?.(oldMatchId);
    } catch {
      // Never block match reset if old telemetry cleanup fails
    }

    this.undoStacks = {};
    this.redoStacks = {};
    this.state.telemetry = [];
    this.state.ui.dismissedSuggestionIds = [];
    this.state.ui.sessionDecisions = { entries: [], lastApplied: null, rivalEpoch: 0, suppressed: {} };
    this.state.ui.blueCardPrompt = null;
    this.state.ui.breakTimer = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.activeDrawer = null;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.editingPlayerId = null;
    this.state.ui.notesOpen = false;
    this.state.ui.activePlaybookId = null;
    this.state.ui.activeStepIndex = 0;
    this.state.ui.editingPlayId = null;
    this.state.ui.editingPlayStep = 0;
    this.state.ui.activePlayAssignments = [];
    this.state.ui.lastRivalAnalysis = null;
    this.state.overlays.activeMoment = null;

    this.state.match = createInitialMatchDoc(this.state.match.team_id, cleanPlayers, prevRival);
    this.state.mode = 'part1';
    this.state.previousMode = 'part1';
    // Strictly preserve players & audio prefs
    await this.storage.savePlayers?.(cleanPlayers);
    await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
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
    try {
      await this.storage.clearTelemetry?.(oldMatchId);
    } catch { /* noop */ }

    this.undoStacks = {};
    this.redoStacks = {};
    this.state.telemetry = [];
    this.state.ui.dismissedSuggestionIds = [];
    this.state.ui.blueCardPrompt = null;
    this.state.ui.breakTimer = null;
    this.state.ui.activeDrawer = null;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.editingPlayerId = null;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.notesOpen = false;
    this.state.ui.activePlayId = null;
    this.state.ui.activePlayStep = 0;

    const doc = createInitialMatchDoc(this.state.match.team_id, cleanPlayers, rivalTest);
    const testPreset = deepClone(MATCH_FORMAT_PRESETS.find((p) => p.id === 'test') || MATCH_FORMAT_PRESETS[0]);
    doc.formatPresetId = 'test';
    doc.competition = 'Test';
    doc.competitionRules = testPreset;
    doc.periodCount = 4;
    doc.changesMode = testPreset.changesMode || 'normativa';
    doc.blueCardLocksRest = true;
    doc.strictNormative = true;
    doc.testMode = true;
    doc.periodDurationSec = 90;
    doc.partDurationMin = 1.5;
    doc.name = 'SIMULACIÓN 4×90s';
    doc.periodEndAnnounced = false;
    doc.preEndAnnounced = false;
    doc.clock = { period: 1, elapsedSec: 0, running: false, lastTickAt: null, testMode: true };
    this.state.match = doc;
    this.state.mode = 'part1';
    this.state.previousMode = 'part1';

    await this.storage.savePlayers?.(cleanPlayers);
    await this.storage.saveMatch(this.state.match);
    this.notify('reset', false);
    return doc;
  }

  // ---- Match Format Presets & Non-Destructive Overrides ----
  applyMatchFormatPreset(presetId) {
    const preset = MATCH_FORMAT_PRESETS.find((p) => p.id === presetId)
      || COMPETITION_PROFILES.find((p) => p.id === presetId);
    if (!preset) return null;

    const match = this.state.match;
    const nextRules = deepClone(preset);
    const nextPeriods = normalizePeriodCount(nextRules.periodCount ?? nextRules.periodsCount, 4);
    const nextChanges = ['normativa', 'libres', 'ventana'].includes(nextRules.changesMode)
      ? nextRules.changesMode
      : 'normativa';
    const nextBlueLocks = nextRules.blueCardLocksRest !== undefined
      ? Boolean(nextRules.blueCardLocksRest)
      : nextRules.blueCard?.locksRestOfMatch !== false;
    const nextStrict = nextRules.strictNormative !== false;
    const nextTest = Boolean(nextRules.testMode);
    const nextMin = Math.max(0, Math.min(nextPeriods, Math.round(Number(nextRules.minPeriodsPerPlayer ?? 0) || 0)));

    nextRules.periodCount = nextPeriods;
    nextRules.periodsCount = nextPeriods;
    nextRules.minPeriodsPerPlayer = nextMin;
    nextRules.changesMode = nextChanges;
    nextRules.subWindows = buildSubWindowsForMode(nextChanges, nextPeriods);
    nextRules.blueCardLocksRest = nextBlueLocks;
    nextRules.blueCard = {
      ...(nextRules.blueCard || { allowsReplacement: true, countsAsPlayedCurrent: true }),
      locksRestOfMatch: nextBlueLocks,
    };
    nextRules.strictNormative = nextStrict;
    nextRules.testMode = nextTest;

    match.formatPresetId = preset.id;
    match.competition = preset.name || match.competition;
    match.competitionRules = nextRules;
    match.periodCount = nextPeriods;
    match.changesMode = nextChanges;
    match.blueCardLocksRest = nextBlueLocks;
    match.strictNormative = nextStrict;
    match.testMode = nextTest;

    if (preset.periodDurationSec) {
      sliceSetPeriodDuration(match, preset.periodDurationSec, { testMode: nextTest });
    } else if (match.clock) {
      match.clock.testMode = nextTest;
    }

    this._clampActivePeriodToFormat(nextPeriods);
    this.syncScoreFromParts();
    this.notify('config');
    return {
      presetId: preset.id,
      periodCount: nextPeriods,
      periodDurationSec: this.getPeriodDurationSec(),
      minPeriodsPerPlayer: nextMin,
      changesMode: nextChanges,
      blueCardLocksRest: nextBlueLocks,
      strictNormative: nextStrict,
      testMode: nextTest,
    };
  }

  updateMatchFormatOverrides(patch = {}) {
    if (!patch || typeof patch !== 'object') return null;
    const match = this.state.match;
    this._normalizeMatchFormat(match);
    const rules = match.competitionRules;

    let periodCount = this.getPeriodCount();
    if (patch.periodCount !== undefined || patch.periodsCount !== undefined) {
      periodCount = normalizePeriodCount(patch.periodCount ?? patch.periodsCount, periodCount);
      match.periodCount = periodCount;
      rules.periodCount = periodCount;
      rules.periodsCount = periodCount;
    }

    if (patch.changesMode !== undefined && ['normativa', 'libres', 'ventana'].includes(patch.changesMode)) {
      match.changesMode = patch.changesMode;
      rules.changesMode = patch.changesMode;
      rules.subWindows = buildSubWindowsForMode(patch.changesMode, periodCount);
    } else if (patch.periodCount !== undefined || patch.periodsCount !== undefined) {
      rules.subWindows = buildSubWindowsForMode(match.changesMode || rules.changesMode || 'normativa', periodCount);
    }

    if (patch.minPeriodsPerPlayer !== undefined) {
      const clampedMin = Math.max(0, Math.min(periodCount, Math.round(Number(patch.minPeriodsPerPlayer) || 0)));
      rules.minPeriodsPerPlayer = clampedMin;
    } else if (rules.minPeriodsPerPlayer > periodCount) {
      rules.minPeriodsPerPlayer = periodCount;
    }

    if (patch.blueCardLocksRest !== undefined) {
      const locks = Boolean(patch.blueCardLocksRest);
      match.blueCardLocksRest = locks;
      rules.blueCardLocksRest = locks;
      if (!rules.blueCard) rules.blueCard = { allowsReplacement: true, countsAsPlayedCurrent: true };
      rules.blueCard.locksRestOfMatch = locks;
    }

    if (patch.strictNormative !== undefined) {
      const strict = Boolean(patch.strictNormative);
      match.strictNormative = strict;
      rules.strictNormative = strict;
    }

    if (patch.testMode !== undefined) {
      const isTest = Boolean(patch.testMode);
      match.testMode = isTest;
      rules.testMode = isTest;
      if (match.clock) match.clock.testMode = isTest;
    }

    if (patch.periodDurationSec !== undefined) {
      sliceSetPeriodDuration(match, patch.periodDurationSec, {
        testMode: patch.testMode !== undefined ? Boolean(patch.testMode) : undefined,
      });
    }

    this._clampActivePeriodToFormat(periodCount);
    this.syncScoreFromParts();
    this.notify('config');
    return {
      periodCount,
      periodDurationSec: this.getPeriodDurationSec(),
      minPeriodsPerPlayer: rules.minPeriodsPerPlayer,
      changesMode: match.changesMode,
      blueCardLocksRest: match.blueCardLocksRest,
      strictNormative: match.strictNormative,
      testMode: Boolean(match.testMode),
    };
  }

  _clampActivePeriodToFormat(periodCount) {
    const match = this.state.match;
    const maxP = normalizePeriodCount(periodCount, 4);
    if (!match.clock) {
      match.clock = { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
    }
    const prevP = Number(match.clock.period) || 1;
    if (prevP > maxP) {
      match.clock.period = maxP;
    }
    if (match.status === 'FIN' && match.clock.period < maxP) {
      match.status = String(match.clock.period);
      match.periodEndAnnounced = false;
    } else if (/^[1-4]$/.test(String(match.status)) && Number(match.status) > maxP) {
      match.status = String(maxP);
    }
    if (PART_IDS.includes(this.state.mode)) {
      const mNum = Number(this.state.mode.replace('part', ''));
      if (mNum > maxP) this.state.mode = `part${maxP}`;
    }
    if (PART_IDS.includes(this.state.previousMode)) {
      const pmNum = Number(this.state.previousMode.replace('part', ''));
      if (pmNum > maxP) this.state.previousMode = `part${maxP}`;
    }
  }

  // ---- Config / Rules / Roster (persistent players store) ----
  selectCompetitionProfile(profileId) {
    if (MATCH_FORMAT_PRESETS.some((p) => p.id === profileId)) {
      return this.applyMatchFormatPreset(profileId);
    }
    const prof = COMPETITION_PROFILES.find((p) => p.id === profileId);
    if (!prof) return null;
    this.state.match.formatPresetId = prof.id;
    this.state.match.competitionRules = deepClone(prof);
    this._normalizeMatchFormat(this.state.match);
    this._clampActivePeriodToFormat(this.getPeriodCount());
    this.syncScoreFromParts();
    this.notify('config');
    return prof;
  }

  updateCompetitionRules(patch) {
    const match = this.state.match;
    Object.assign(match.competitionRules, patch);
    if (patch.periodCount !== undefined || patch.periodsCount !== undefined) {
      const pc = normalizePeriodCount(patch.periodCount ?? patch.periodsCount, this.getPeriodCount());
      match.periodCount = pc;
      match.competitionRules.periodCount = pc;
      match.competitionRules.periodsCount = pc;
      this._clampActivePeriodToFormat(pc);
    }
    if (patch.minPeriodsPerPlayer !== undefined) {
      match.competitionRules.minPeriodsPerPlayer = Math.max(
        0,
        Math.min(this.getPeriodCount(), Math.round(Number(patch.minPeriodsPerPlayer) || 0))
      );
    }
    if (patch.changesMode !== undefined && ['normativa', 'libres', 'ventana'].includes(patch.changesMode)) {
      match.changesMode = patch.changesMode;
      match.competitionRules.changesMode = patch.changesMode;
      match.competitionRules.subWindows = buildSubWindowsForMode(patch.changesMode, this.getPeriodCount());
    }
    if (patch.blueCardLocksRest !== undefined) {
      const locks = Boolean(patch.blueCardLocksRest);
      match.blueCardLocksRest = locks;
      match.competitionRules.blueCardLocksRest = locks;
      if (match.competitionRules.blueCard) match.competitionRules.blueCard.locksRestOfMatch = locks;
    }
    if (patch.strictNormative !== undefined) {
      const strict = Boolean(patch.strictNormative);
      match.strictNormative = strict;
      match.competitionRules.strictNormative = strict;
    }
    this.syncScoreFromParts();
    this.notify('config');
  }

  updateBlueCardRules(patch) {
    Object.assign(this.state.match.competitionRules.blueCard, patch);
    if (patch.locksRestOfMatch !== undefined) {
      const locks = Boolean(patch.locksRestOfMatch);
      this.state.match.blueCardLocksRest = locks;
      this.state.match.competitionRules.blueCardLocksRest = locks;
    }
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
    const team = this.getActiveTeam?.();
    if (team) {
      team.players = (this.state.match.players || []).map((p) => normalizePlayer(p, team.id));
      team.updated_at = nowIso();
      this.storage.saveTeam?.(team).catch?.(() => {});
    }
  }

  /**
   * Devuelve una lista de dorsales compartidos por 2 o más jugadores en la plantilla.
   * Cada entrada: { dorsal, players: [{ id, name, dorsal }] }.
   */
  getDuplicateDorsals(playersList = null) {
    const list = Array.isArray(playersList) ? playersList : (this.state.match?.players || []);
    const byDorsal = new Map();
    list.forEach((p) => {
      const d = Number(p?.dorsal ?? p?.number);
      if (!Number.isFinite(d) || d <= 0) return;
      if (!byDorsal.has(d)) byDorsal.set(d, []);
      byDorsal.get(d).push({ id: p.id, name: p.name || `#${d}`, dorsal: d });
    });
    const out = [];
    byDorsal.forEach((arr, dorsal) => {
      if (arr.length > 1) out.push({ dorsal, players: arr });
    });
    return out.sort((a, b) => a.dorsal - b.dorsal);
  }

  /**
   * Si en IndexedDB quedó un registro heredado de Pepe / Pepe QA con dorsal #14
   * (duplicado con Luc #14) y el dorsal oficial #3 está libre, restaura el #3 de Pepe.
   */
  _reconcilePepeDuplicateDorsal(playersList) {
    if (!Array.isArray(playersList) || playersList.length < 2) return false;
    const isPepe = (p) => {
      const nm = String(p?.name || '').toLowerCase();
      const fn = String(p?.fullName || '').toLowerCase();
      const al = (p?.aliases || []).map((a) => String(a || '').toLowerCase());
      return nm.startsWith('pepe') || fn.includes('christian magalhaes') || al.includes('pepe') || al.includes('cristian');
    };
    const isLuc = (p) => {
      const nm = String(p?.name || '').toLowerCase();
      const fn = String(p?.fullName || '').toLowerCase();
      return nm.startsWith('luc') || fn.includes('sprey');
    };
    const pepe = playersList.find((p) => isPepe(p) && Number(p.dorsal ?? p.number) === 14);
    const luc = playersList.find((p) => isLuc(p) && Number(p.dorsal ?? p.number) === 14);
    if (!pepe || !luc || pepe.id === luc.id) return false;
    const threeTaken = playersList.some((p) => p.id !== pepe.id && Number(p.dorsal ?? p.number) === 3);
    if (threeTaken) return false;
    pepe.dorsal = 3;
    pepe.number = 3;
    return true;
  }

  updatePlayer(playerId, patch) {
    if (!updatePlayerInMatch(this.state.match, playerId, patch)) return;
    this._persistPlayers();
    this.notify('roster');
  }

  /**
   * Guarda los cambios del modal/editor de jugador, cierra el editor, persiste de forma
   * inmediata en `IndexedDB` (`players` + `matches`) y re-renderiza cabecera y pizarra.
   */
  async saveAndClosePlayerEditor(playerId, patch = null) {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (playerId && patch && typeof patch === 'object') {
      updatePlayerInMatch(this.state.match, playerId, patch);
    }
    if (this.state.ui.editingPlayerId === playerId || !playerId) {
      this.state.ui.editingPlayerId = null;
    }
    await this.storage.savePlayers?.(this.state.match.players);
    await this.storage.saveMatch?.(this.state.match);
    this.notify('roster', false);
    return playerId ? this.getPlayerById(playerId) : null;
  }

  togglePlayerSecondaryPos(playerId, pos) {
    const p = this.getPlayerById(playerId);
    if (!p || !F7_POSITIONS.includes(pos) || pos === (p.primaryPos || p.primarySlot)) return;
    const cur = Array.isArray(p.secondaryPos) ? [...p.secondaryPos] : [];
    const next = cur.includes(pos) ? cur.filter((x) => x !== pos) : [...cur, pos];
    this.updatePlayer(playerId, { secondaryPos: next });
  }

  /**
   * Aplica los perfiles oficiales (`primaryPos`, `secondaryPos` en orden exacto y `skills` 1–5)
   * sobrescribiendo en `IndexedDB` sin pisar `jersey`/`dorsal` ni `aliases`.
   */
  async applyOfficialProfilesPreservingDorsals() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    const res = applyOfficialProfilesPreservingDorsals(this.state.match.players, {
      teamId: this.state.match.team_id,
    });
    this.state.match.players = res.players;
    this.state.match.matrix = buildMatrixFromPlayers(res.players, {});
    this.state.ui.editingPlayerId = null;

    await this.storage.savePlayers?.(res.players);
    await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
    await this.storage.saveMatch?.(this.state.match);
    this.notify('roster', false);
    return res;
  }

  async syncOfficialSeedPlayers() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    const { players, matrix } = createSeedPlayers(this.state.match.team_id);
    this.state.match.players = players;
    this.state.match.matrix = matrix;
    this.state.ui.editingPlayerId = null;
    const validIds = new Set(players.map((p) => p.id));
    const isFreshMatch =
      !this.state.match.clock?.running &&
      (Number(this.state.match.clock?.elapsedSec) || 0) === 0 &&
      !(this.state.match.score?.events || []).length;

    const reconcileBoard = (board) => {
      if (!board || !Array.isArray(board.homeTokens)) return;
      const starterMap = buildStarterMapFromPlayers(players, board.formationId || '3-3');
      if (isFreshMatch) {
        board.homeTokens.forEach((tok) => {
          tok.playerId = starterMap[tok.slot] || null;
        });
        return;
      }
      const used = new Set(
        board.homeTokens.map((t) => t.playerId).filter((id) => id && validIds.has(id))
      );
      board.homeTokens.forEach((tok) => {
        if (tok.playerId && validIds.has(tok.playerId)) return;
        const candidate = starterMap[tok.slot];
        if (candidate && !used.has(candidate)) {
          tok.playerId = candidate;
          used.add(candidate);
        } else {
          const fallback = players.find((p) => !used.has(p.id));
          tok.playerId = fallback ? fallback.id : null;
          if (fallback) used.add(fallback.id);
        }
      });
    };

    reconcileBoard(this.state.match.tacticBoard);
    Object.values(this.state.match.parts || {}).forEach((part) => reconcileBoard(part));

    await this.storage.savePlayers?.(players);
    await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
    await this.storage.saveMatch?.(this.state.match);
    this.notify('roster', false);
    return players.length;
  }

  async restoreSeedPlayers() {
    return this.syncOfficialSeedPlayers();
  }

  updatePlayerSkill(playerId, skillKey, value, { silent = false } = {}) {
    const p = this.getPlayerById(playerId);
    if (!p) return;
    const clamped = Math.max(1, Math.min(5, Math.round(Number(value) || 3)));
    const nextSkills = { ...(p.skills || {}), [skillKey]: clamped };
    if (silent) {
      updatePlayerInMatch(this.state.match, playerId, { skills: nextSkills });
      this._persistPlayers();
      this.schedulePersist();
      return;
    }
    this.updatePlayer(playerId, { skills: nextSkills });
  }

  updatePlayerMatrix(playerId, slot, value) {
    if (!this.state.match.matrix[playerId]) this.state.match.matrix[playerId] = {};
    this.state.match.matrix[playerId][slot] = Math.max(1, Math.min(10, Number(value) || 5));
    this.notify('roster');
  }

  addPlayer(payload) {
    const player = addPlayerToMatch(this.state.match, payload || {});
    if (!player) return null;
    this._persistPlayers();
    this.notify('roster');
    return player;
  }

  deletePlayer(playerId) {
    deletePlayerFromMatch(this.state.match, playerId);
    this._persistPlayers();
    this.notify('roster');
  }

  exportPlayersJSON() {
    return this.storage.buildPlayersExportJSON(this.state.match.players, this.state.match.team_id);
  }

  async importPlayersJSON(rawString) {
    const imported = this.storage.parsePlayersImportJSON(rawString);
    const normalized = imported.map((p) => normalizePlayer({ ...p, userEdited: true }, this.state.match.team_id));
    if (!normalized.length) throw new Error('La plantilla importada está vacía.');
    this.state.match.players = normalized;
    this.state.match.matrix = buildMatrixFromPlayers(normalized, this.state.match.matrix);
    await this.storage.savePlayers(normalized);
    await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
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
    this.setRivalFormation(r.formation, { skipAnalysis: true });
    this.state.match.rival.threats = r.threats;
    this.triggerRivalAnalysis(`rival importado ${r.name || ''} (${r.formation})`.trim());
    this.notify('rival');
    return r;
  }

  async exportBundleJSON() {
    await this.persistNow();
    return this.storage.buildExportBundle(
      this.state.match,
      this.state.playbook,
      this.state.match.players,
      this.state.telemetry,
      {
        matchHistory: this.state.matchHistory || [],
        settings: {
          voice: {
            mode: this.state.voice?.mode || 'alerts',
            muteInExplain: Boolean(this.state.voice?.muteInExplain),
          },
          overlays: {
            lanes: Boolean(this.state.overlays?.lanes),
            press: Boolean(this.state.overlays?.press),
            block: Boolean(this.state.overlays?.block),
            names: Boolean(this.state.overlays?.names),
          },
        },
      }
    );
  }

  async importBundleJSON(rawString) {
    const { match, players, playbook, telemetry, matchHistory, settings } = this.storage.parseImportBundle(rawString);
    this.state.match = match;
    this._normalizeMatchFormat(this.state.match);
    if (Array.isArray(players) && players.length > 0) {
      const normalized = players.map((p) => normalizePlayer(p, match.team_id));
      this.state.match.players = normalized;
      this.state.match.matrix = buildMatrixFromPlayers(normalized, match.matrix);
      await this.storage.savePlayers(normalized);
    }
    if (playbook) this.state.playbook = playbook;
    if (Array.isArray(telemetry)) this.state.telemetry = telemetry;
    if (Array.isArray(matchHistory)) {
      this.state.matchHistory = matchHistory;
      await this.storage.setMeta?.('matchHistory', matchHistory);
    }
    if (settings?.voice) {
      this.state.voice = { ...this.state.voice, ...settings.voice };
      this._persistVoicePrefs?.();
    }
    if (settings?.overlays) {
      this.state.overlays = { ...this.state.overlays, ...settings.overlays };
    }
    await this.persistNow();
    this.notify('import', false);
  }

  // ---- Match Setup Wizard (3 pasos rápidos: Formato+Rival -> Convocatoria -> Alineaciones) ----
  openSetupWizard(step = 1) {
    const clamped = Math.max(1, Math.min(3, Math.round(Number(step) || 1)));
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.setupWizard = { step: clamped };
    this.notify('wizard', false);
    return this.state.ui.setupWizard;
  }

  setSetupWizardStep(step) {
    const clamped = Math.max(1, Math.min(3, Math.round(Number(step) || 1)));
    if (!this.state.ui.setupWizard) {
      this.state.ui.setupWizard = { step: clamped };
    } else {
      this.state.ui.setupWizard.step = clamped;
    }
    this.notify('wizard', false);
    return this.state.ui.setupWizard;
  }

  closeSetupWizard() {
    if (!this.state.ui.setupWizard) return;
    this.state.ui.setupWizard = null;
    this.notify('wizard', false);
  }

  togglePlayerAttendance(playerId) {
    const p = this.getPlayerById(playerId);
    if (!p) return null;
    const nextAvailable = p.available === false;
    const nextStatus = nextAvailable
      ? (p.status === 'injured' ? 'available' : p.status || 'available')
      : (p.status === 'red_card' || p.status === 'blue_card' ? p.status : 'available');
    updatePlayerInMatch(this.state.match, playerId, {
      available: nextAvailable,
      status: nextStatus,
    });
    this._persistPlayers();
    this.notify('roster');
    return { playerId, available: nextAvailable };
  }

  setAllPlayersPresent() {
    (this.state.match.players || []).forEach((p) => {
      updatePlayerInMatch(this.state.match, p.id, {
        available: true,
        status: 'available',
      });
    });
    this._persistPlayers();
    this.notify('roster');
    return (this.state.match.players || []).length;
  }

  finishSetupWizard({ autoGenerate = true, startInPart1 = true } = {}) {
    let warnings = [];
    if (autoGenerate) {
      const res = this.autoGenerateAllParts();
      warnings = res?.warnings || [];
    }
    this.state.ui.setupWizard = null;
    if (startInPart1) {
      this.state.ui.breakTimer = null;
      this.state.match.clock = {
        period: 1,
        elapsedSec: 0,
        running: false,
        lastTickAt: null,
      };
      this.state.match.periodEndAnnounced = false;
      this.state.match.preEndAnnounced = false;
      this.state.match.quarterAnnounced = [];
      this.setMode('part1');
    } else {
      this.notify('wizard');
    }
    const availableCount = (this.state.match.players || []).filter((p) => p.available !== false && p.status !== 'injured' && p.status !== 'red_card').length;
    return {
      warningsCount: warnings.length,
      availableCount,
      periodCount: this.getPeriodCount(),
    };
  }

  // ---- UX Preferences & 3-Card Gesture Guide (persistidas en IndexedDB meta) ----
  _persistUxPrefs() {
    this.storage.setMeta?.('uxPrefs', {
      showRailLabels: Boolean(this.state.ui.showRailLabels),
      gestureGuideSeen: Boolean(this.state.ui.gestureGuideSeen),
    }).catch(() => {});
  }

  setShowRailLabels(flag) {
    this.state.ui.showRailLabels = Boolean(flag);
    this._persistUxPrefs();
    this.notify('ui', false);
    return this.state.ui.showRailLabels;
  }

  toggleShowRailLabels() {
    return this.setShowRailLabels(!this.state.ui.showRailLabels);
  }

  openGestureGuide(step = 0) {
    const clamped = Math.max(0, Math.min(2, Math.round(Number(step) || 0)));
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.setupWizard = null;
    this.state.ui.gestureGuideOpen = true;
    this.state.ui.gestureGuideStep = clamped;
    this.notify('guide', false);
    return clamped;
  }

  setGestureGuideStep(step) {
    const clamped = Math.max(0, Math.min(2, Math.round(Number(step) || 0)));
    this.state.ui.gestureGuideStep = clamped;
    this.notify('guide', false);
    return clamped;
  }

  closeGestureGuide({ markSeen = true } = {}) {
    if (markSeen) {
      this.state.ui.gestureGuideSeen = true;
      this._persistUxPrefs();
    }
    if (!this.state.ui.gestureGuideOpen) return;
    this.state.ui.gestureGuideOpen = false;
    this.notify('guide', false);
  }

  maybeShowGestureGuideOnFirstVisit() {
    if (this.state.ui.gestureGuideSeen) return false;
    this.openGestureGuide(0);
    return true;
  }

  openPartsQuick() {
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }
    this.state.ui.activeDrawer = null;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.partsQuickOpen = true;
    this.notify('partsQuick', false);
    return true;
  }

  closePartsQuick() {
    if (!this.state.ui.partsQuickOpen) return false;
    this.state.ui.partsQuickOpen = false;
    this.notify('partsQuick', false);
    return true;
  }

  togglePartsQuick() {
    return this.state.ui.partsQuickOpen ? this.closePartsQuick() : this.openPartsQuick();
  }

  openLockerBriefing(slide = 0) {
    const clamped = Math.max(0, Math.min(2, Math.round(Number(slide) || 0)));
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.setupWizard = null;
    this.state.ui.gestureGuideOpen = false;
    this.state.ui.launchPickerOpen = false;
    this.state.ui.lockerBriefingOpen = true;
    this.state.ui.lockerBriefingSlide = clamped;
    this.state.ui.lockerPlayIndex = 0;
    this.state.ui.lockerStepIndex = 0;
    this.state.ui.lockerPlayPlaying = false;
    this.notify('locker', false);
    return clamped;
  }

  closeLockerBriefing() {
    if (!this.state.ui.lockerBriefingOpen) return false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.notify('locker', false);
    return true;
  }

  setLockerBriefingSlide(slide) {
    const clamped = Math.max(0, Math.min(2, Math.round(Number(slide) || 0)));
    this.state.ui.lockerBriefingSlide = clamped;
    this.state.ui.lockerPlayPlaying = false;
    this.notify('locker', false);
    return clamped;
  }

  setLockerPlayIndex(idx) {
    this.state.ui.lockerPlayIndex = Math.max(0, Math.round(Number(idx) || 0));
    this.state.ui.lockerStepIndex = 0;
    this.state.ui.lockerPlayPlaying = false;
    this.notify('locker', false);
  }

  setLockerStepIndex(idx) {
    this.state.ui.lockerStepIndex = Math.max(0, Math.round(Number(idx) || 0));
    this.notify('locker', false);
  }

  setLockerPlayPlaying(flag) {
    this.state.ui.lockerPlayPlaying = Boolean(flag);
    this.notify('locker', false);
  }

  toggleLockerAutoAdvance(forceValue = null) {
    const next = forceValue === null ? !this.state.ui.lockerAutoAdvance : Boolean(forceValue);
    this.state.ui.lockerAutoAdvance = next;
    this.notify('locker', false);
    return next;
  }

  // ---- Convocatoria rápida pre-partido (v2.28) ----
  setPlayerCallupStatus(playerId, callupStatus = 'present') {
    const valid = CALLUP_STATUS_META[callupStatus] ? callupStatus : 'present';
    const p = this.getPlayerById(playerId);
    if (!p) return null;
    p.callupStatus = valid;
    p.available = valid !== 'absent';
    if (valid !== 'absent' && p.status === 'injured') {
      p.status = 'available';
    }
    p.updated_at = nowIso();
    this.notify('roster', true);
    return { player: p, callupStatus: valid };
  }

  resetAllCallupPresent() {
    const now = nowIso();
    (this.state.match.players || []).forEach((p) => {
      p.callupStatus = 'present';
      p.available = true;
      if (p.status === 'injured') p.status = 'available';
      p.updated_at = now;
    });
    this.notify('roster', true);
    return this.getCallupSummary();
  }

  getCallupSummary() {
    const players = Array.isArray(this.state.match.players) ? this.state.match.players : [];
    const periodCount = this.getPeriodCount();
    let present = 0;
    let doubtful = 0;
    let late = 0;
    let absent = 0;
    let hasNaturalGkPresent = false;
    let hasNaturalGkLate = false;

    const list = players.map((p) => {
      const rawStatus =
        p.available === false
          ? 'absent'
          : CALLUP_STATUS_META[p.callupStatus]
            ? p.callupStatus
            : p.status === 'injured' || p.status === 'red_card'
              ? 'absent'
              : 'present';
      if (rawStatus === 'present') present += 1;
      else if (rawStatus === 'doubtful') doubtful += 1;
      else if (rawStatus === 'late') late += 1;
      else absent += 1;

      const isGk = Boolean(p.isGK || (p.primaryPos || p.primarySlot) === 'P');
      if (isGk && (rawStatus === 'present' || rawStatus === 'doubtful')) hasNaturalGkPresent = true;
      if (isGk && rawStatus === 'late') hasNaturalGkLate = true;

      return {
        playerId: p.id,
        dorsal: p.dorsal ?? p.number,
        name: p.name,
        primaryPos: p.primaryPos || p.primarySlot || 'C',
        isGK: isGk,
        callupStatus: rawStatus,
        meta: CALLUP_STATUS_META[rawStatus] || CALLUP_STATUS_META.present,
      };
    });

    const availableForP1 = periodCount >= 2 ? present + doubtful : present + doubtful + late;
    const availableMatch = present + doubtful + late;
    return {
      total: players.length,
      present,
      doubtful,
      late,
      absent,
      availableForP1,
      availableMatch,
      gkMissing: !hasNaturalGkPresent && !hasNaturalGkLate,
      gkLate: !hasNaturalGkPresent && hasNaturalGkLate && periodCount >= 2,
      underSevenP1: availableForP1 < 7,
      underSevenMatch: availableMatch < 7,
      players: list,
    };
  }

  recalculateLineupsFromCallup() {
    const res = this.autoGenerateAllParts();
    return {
      summary: this.getCallupSummary(),
      warnings: res.warnings || [],
    };
  }

  // ---- Registro exprés de jugadas clave (v2.28) ----
  addKeyEvent(type, { note = '', playerId = null } = {}) {
    const meta = KEY_EVENT_META[type];
    if (!meta) return null;
    if (!Array.isArray(this.state.match.keyEvents)) {
      this.state.match.keyEvents = [];
    }
    const part = this.getCurrentPart();
    const period = part?.number || Math.max(1, Number(this.state.match.clock?.period) || 1);
    const partId = part?.id || `part${period}`;
    const elapsedSec = this.getLiveElapsedSec ? this.getLiveElapsedSec() : (this.state.match.clock?.elapsedSec || 0);
    const minute = Math.max(1, Math.floor(elapsedSec / 60) + 1);
    const player = playerId ? this.getPlayerById(playerId) : null;
    const ev = {
      id: uuidv4(),
      type: meta.id,
      label: meta.label,
      short: meta.short,
      team: meta.team,
      color: meta.color,
      partId,
      period,
      minute,
      elapsedSec: Math.round(elapsedSec),
      playerId: player?.id || null,
      playerName: player?.name || null,
      note: String(note || '').trim(),
      createdAt: nowIso(),
    };
    this.state.match.keyEvents.push(ev);
    this.notify('keyEvents', true);
    return ev;
  }

  removeKeyEvent(eventId) {
    if (!eventId || !Array.isArray(this.state.match.keyEvents)) return false;
    const before = this.state.match.keyEvents.length;
    this.state.match.keyEvents = this.state.match.keyEvents.filter((e) => e.id !== eventId);
    if (this.state.match.keyEvents.length === before) return false;
    this.notify('keyEvents', true);
    return true;
  }

  getKeyEventsSummary(period = null) {
    const all = Array.isArray(this.state.match.keyEvents) ? this.state.match.keyEvents : [];
    const list = period != null ? all.filter((e) => Number(e.period) === Number(period)) : all;
    const counts = {
      chance_home: 0,
      save_gk: 0,
      corner_home: 0,
      abp_danger: 0,
      total: list.length,
    };
    list.forEach((e) => {
      if (Object.prototype.hasOwnProperty.call(counts, e.type)) {
        counts[e.type] += 1;
      }
    });
    return { counts, events: [...list].reverse() };
  }

  // ---- Modo Entrenamiento (Ejercicios F7 S12C + Cronómetro de series, 100% aislado del partido oficial) ----
  openTrainingModal(drillId = null) {
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.setupWizard = null;
    this.state.ui.gestureGuideOpen = false;
    this.state.ui.launchPickerOpen = false;
    this.state.ui.trainingOpen = true;
    if (drillId) {
      this.selectTrainingDrill(drillId, { silent: true });
    } else if (this.state.ui.trainingActive?.drillId) {
      this.selectTrainingDrill(this.state.ui.trainingActive.drillId, { silent: true });
    }
    this.notify('training', false);
    return true;
  }

  closeTrainingModal() {
    if (!this.state.ui.trainingOpen) return false;
    this.state.ui.trainingOpen = false;
    if (!this.state.ui.trainingActive && this.isTrainingMode()) {
      this.state.ui.navStage = 'training-menu';
    }
    this.notify('training', false);
    return true;
  }

  setTrainingCategory(category = 'ALL') {
    this.state.ui.trainingCategory = category || 'ALL';
    this.notify('training', false);
  }

  selectTrainingDrill(drillId, { silent = false } = {}) {
    const drill = getTrainingDrillById(drillId);
    if (!drill) return null;
    this.state.ui.trainingSelectedId = drill.id;
    this.state.ui.trainingSeries = drill.series;
    this.state.ui.trainingWorkSec = drill.workSec;
    this.state.ui.trainingRestSec = drill.restSec;
    if (!silent) this.notify('training', false);
    return drill;
  }

  setTrainingConfig({ series, workSec, restSec } = {}) {
    if (series !== undefined) {
      this.state.ui.trainingSeries = Math.max(1, Math.min(10, Math.round(Number(series) || 3)));
    }
    if (workSec !== undefined) {
      this.state.ui.trainingWorkSec = Math.max(15, Math.min(1200, Math.round(Number(workSec) || 180)));
    }
    if (restSec !== undefined) {
      this.state.ui.trainingRestSec = Math.max(0, Math.min(600, Math.round(Number(restSec) || 45)));
    }
    this.notify('training', false);
  }

  toggleTrainingSessionDrill(drillId) {
    const drill = getTrainingDrillById(drillId);
    if (!drill) return false;
    if (!Array.isArray(this.state.ui.trainingSessionIds)) {
      this.state.ui.trainingSessionIds = [];
    }
    const idx = this.state.ui.trainingSessionIds.indexOf(drill.id);
    let added = false;
    if (idx >= 0) {
      this.state.ui.trainingSessionIds.splice(idx, 1);
    } else {
      this.state.ui.trainingSessionIds.push(drill.id);
      added = true;
    }
    this._setTrainingStoreItem('trainingSessionIds', [...this.state.ui.trainingSessionIds]);
    this.notify('training', false);
    return added;
  }

  startTrainingDrillOnPitch(drillId = null, { autoStart = false } = {}) {
    const drill = getTrainingDrillById(drillId || this.state.ui.trainingSelectedId);
    if (!drill) return null;

    // Freeze match clock if running, close match UI overlays, and switch strictly to 'training' mode
    if (this.state.match.clock?.running) {
      slicePauseClock(this.state.match, Date.now());
    }
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }

    const activeTeam = this.getActiveTeam();
    const effectiveTeam = activeTeam
      ? { ...activeTeam, players: this.state.match.players || activeTeam.players || [] }
      : { id: this.state.match.team_id, name: this.state.match.homeName || 'Equipo', color: this.state.match.homeColor || '#d91b24', players: this.state.match.players || [] };

    const series = drillId && drillId !== this.state.ui.trainingSelectedId
      ? drill.series
      : (this.state.ui.trainingSeries || drill.series);
    const workSec = drillId && drillId !== this.state.ui.trainingSelectedId
      ? drill.workSec
      : (this.state.ui.trainingWorkSec || drill.workSec);
    const restSec = drillId && drillId !== this.state.ui.trainingSelectedId
      ? drill.restSec
      : (this.state.ui.trainingRestSec ?? drill.restSec);

    const sessionIds = Array.isArray(this.state.ui.trainingSessionIds) && this.state.ui.trainingSessionIds.length
      ? this.state.ui.trainingSessionIds
      : [drill.id];
    const planIds = sessionIds.includes(drill.id) ? sessionIds : [drill.id];
    const drillIndex = Math.max(0, planIds.indexOf(drill.id));

    const resolvedPlan = resolveTrainingForTeam(
      {
        id: this.state.ui.trainingActiveSessionId || null,
        name: this.state.ui.trainingSessionName || 'Sesión de entrenamiento',
        date: this.state.ui.trainingSessionDate,
        drillIds: planIds,
        drillConfigs: { [drill.id]: { series, workSec, restSec } },
      },
      effectiveTeam,
      { attendance: this.state.ui.trainingAttendance }
    );
    const resolvedItem = resolvedPlan.drills[drillIndex] || resolvedPlan.drills[0];
    const trBoard = this.state.training.board;
    trBoard.homeTokens = deepClone(resolvedItem.board.homeTokens);
    trBoard.awayTokens = deepClone(resolvedItem.board.awayTokens);
    trBoard.extraItems = deepClone(resolvedItem.board.extraItems);
    trBoard.zones = deepClone(resolvedItem.board.zones);
    trBoard.vectors = deepClone(resolvedItem.board.vectors);
    trBoard.ball = deepClone(resolvedItem.board.ball);

    // Reset isolated training undo/redo stack (never affects match undo stacks)
    this.undoStacks.training = [];
    this.redoStacks.training = [];

    this.state.appMode = 'training';
    this.state.training.speaking = false;
    this.state.ui.navStage = 'training-exec';
    this.state.ui.resolvedTraining = resolvedPlan;
    this.state.ui.trainingDrillIndex = drillIndex;
    this.state.ui.trainingSelectedId = drill.id;
    this.state.ui.trainingSeries = series;
    this.state.ui.trainingWorkSec = workSec;
    this.state.ui.trainingRestSec = restSec;
    this.state.ui.trainingOpen = false;
    this.state.ui.launchPickerOpen = false;
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.notesOpen = false;
    this.state.ui.explainMode = false;
    this.state.ui.blueCardPrompt = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.subHoverPreview = null;
    this.state.ui.activePlaybookId = null;
    this.state.ui.editingPlayId = null;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.trainingActive = {
      drillId: resolvedItem.drillId,
      drillCode: resolvedItem.code,
      drillTitle: resolvedItem.title,
      category: resolvedItem.category,
      isTransition: Boolean(resolvedItem.isTransition),
      spokenIntro: resolvedItem.spokenIntro,
      coachingPoints: Array.isArray(resolvedItem.coachingPoints) ? [...resolvedItem.coachingPoints] : [],
      objective: resolvedItem.objective || '',
      material: resolvedItem.material || '',
      drillIndex,
      totalDrills: resolvedPlan.drills.length,
      sessionName: resolvedPlan.name,
      teamId: resolvedPlan.teamId,
      teamName: resolvedPlan.teamName,
      assignments: resolvedItem.assignments,
      timer: createTrainingTimerState({
        drillId: resolvedItem.drillId,
        series: resolvedItem.series,
        workSec: resolvedItem.workSec,
        restSec: resolvedItem.restSec,
        autoStart,
      }),
    };

    // Persist ONLY to dedicated training store (never touches matches store)
    this._setTrainingStoreItem('trainingBoardState', {
      teamId: resolvedPlan.teamId,
      drillId: resolvedItem.drillId,
      board: deepClone(trBoard),
    });
    this.notify('training', false);
    return this.state.ui.trainingActive;
  }

  /**
   * Abre cualquier plantilla o sesión de entreno reutilizable con el equipo activo,
   * adaptándola con `resolveTrainingForTeam` SIN mutar la plantilla base, y arranca el Ejecutor.
   */
  launchTrainingForActiveTeam(trainingSource, { startIndex = 0, autoStart = false } = {}) {
    const team = this.getActiveTeam();
    if (!team) return null;

    if (this.state.match.clock?.running) {
      slicePauseClock(this.state.match, Date.now());
    }
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }

    const resolvedPlan = resolveTrainingForTeam(trainingSource, team, {
      attendance: this.state.ui.trainingAttendance,
    });
    if (!resolvedPlan.drills.length) return null;

    const idx = Math.max(0, Math.min(resolvedPlan.drills.length - 1, Number(startIndex) || 0));
    this.state.ui.resolvedTraining = resolvedPlan;
    this.state.ui.trainingDrillIndex = idx;
    this.state.ui.trainingSessionIds = [...resolvedPlan.drillIds];
    this.state.ui.trainingSessionName = resolvedPlan.name;
    if (resolvedPlan.templateId && (this.state.trainingTemplates || []).some((t) => t.id === resolvedPlan.templateId)) {
      this.state.ui.trainingActiveSessionId = resolvedPlan.templateId;
    }

    return this._applyResolvedTrainingStep(idx, { autoStart });
  }

  _applyResolvedTrainingStep(index, { autoStart = false } = {}) {
    const plan = this.state.ui.resolvedTraining;
    if (!plan || !Array.isArray(plan.drills) || !plan.drills.length) return null;
    const idx = Math.max(0, Math.min(plan.drills.length - 1, Number(index) || 0));
    const item = plan.drills[idx];

    const trBoard = this.state.training.board;
    trBoard.homeTokens = deepClone(item.board.homeTokens);
    trBoard.awayTokens = deepClone(item.board.awayTokens);
    trBoard.extraItems = deepClone(item.board.extraItems);
    trBoard.zones = deepClone(item.board.zones);
    trBoard.vectors = deepClone(item.board.vectors);
    trBoard.ball = deepClone(item.board.ball);

    this.undoStacks.training = [];
    this.redoStacks.training = [];

    this.state.appMode = 'training';
    this.state.training.speaking = false;
    this.state.ui.navStage = 'training-exec';
    this.state.ui.trainingDrillIndex = idx;
    this.state.ui.trainingSelectedId = item.drillId;
    this.state.ui.trainingSeries = item.series;
    this.state.ui.trainingWorkSec = item.workSec;
    this.state.ui.trainingRestSec = item.restSec;
    this.state.ui.trainingOpen = false;
    this.state.ui.launchPickerOpen = false;
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.notesOpen = false;
    this.state.ui.explainMode = false;
    this.state.ui.blueCardPrompt = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.subHoverPreview = null;
    this.state.ui.activePlaybookId = null;
    this.state.ui.editingPlayId = null;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.selectedVectorId = null;
    this.state.ui.trainingActive = {
      drillId: item.drillId,
      drillCode: item.code,
      drillTitle: item.title,
      category: item.category,
      isTransition: Boolean(item.isTransition),
      spokenIntro: item.spokenIntro,
      coachingPoints: Array.isArray(item.coachingPoints) ? [...item.coachingPoints] : [],
      objective: item.objective || '',
      material: item.material || '',
      drillIndex: idx,
      totalDrills: plan.drills.length,
      sessionName: plan.name,
      teamId: plan.teamId,
      teamName: plan.teamName,
      assignments: item.assignments,
      timer: createTrainingTimerState({
        drillId: item.drillId,
        series: item.series,
        workSec: item.workSec,
        restSec: item.restSec,
        autoStart,
      }),
    };

    this._setTrainingStoreItem('trainingBoardState', {
      teamId: plan.teamId,
      drillId: item.drillId,
      board: deepClone(trBoard),
    });
    this.notify('training', false);
    return this.state.ui.trainingActive;
  }

  goToTrainingDrillIndex(index) {
    if (!this.state.ui.resolvedTraining?.drills?.length) return null;
    return this._applyResolvedTrainingStep(index, { autoStart: false });
  }

  prevTrainingSessionDrill() {
    const plan = this.state.ui.resolvedTraining;
    if (plan?.drills?.length > 1) {
      const prevIdx = Math.max(0, (Number(this.state.ui.trainingDrillIndex) || 0) - 1);
      if (prevIdx === this.state.ui.trainingDrillIndex) return null;
      return this._applyResolvedTrainingStep(prevIdx, { autoStart: false });
    }
    const sessionIds = Array.isArray(this.state.ui.trainingSessionIds) ? this.state.ui.trainingSessionIds : [];
    if (sessionIds.length < 2) return null;
    const curId = this.state.ui.trainingActive?.drillId || this.state.ui.trainingSelectedId;
    const idx = sessionIds.indexOf(curId);
    const prevId = sessionIds[(idx - 1 + sessionIds.length) % sessionIds.length];
    return this.startTrainingDrillOnPitch(prevId, { autoStart: false });
  }

  setTrainingSpeaking(speaking) {
    const val = Boolean(speaking);
    if (this.state.training.speaking === val) return;
    this.state.training.speaking = val;
    this.notify('training', false);
  }

  toggleTrainingTimer(nowMs = Date.now()) {
    const active = this.state.ui.trainingActive;
    if (!active?.timer) return null;
    const t = active.timer;
    if (t.phase === 'done') {
      active.timer = createTrainingTimerState({
        drillId: active.drillId,
        series: t.totalSeries,
        workSec: t.workSec,
        restSec: t.restSec,
        autoStart: true,
        nowMs,
      });
      this.notify('trainingTimer', false);
      return { running: true, restarted: true };
    }
    if (t.running) {
      tickTrainingTimer(t, nowMs);
      t.running = false;
      t.lastTickAt = null;
    } else {
      t.running = true;
      t.lastTickAt = nowMs;
    }
    this.notify('trainingTimer', false);
    return { running: t.running, restarted: false };
  }

  resetTrainingTimer() {
    const active = this.state.ui.trainingActive;
    if (!active?.timer) return false;
    const t = active.timer;
    active.timer = createTrainingTimerState({
      drillId: active.drillId,
      series: t.totalSeries,
      workSec: t.workSec,
      restSec: t.restSec,
      autoStart: false,
    });
    this.notify('trainingTimer', false);
    return true;
  }

  skipTrainingTimerPhase(nowMs = Date.now()) {
    const active = this.state.ui.trainingActive;
    if (!active?.timer) return null;
    const res = advanceTrainingTimerPhase(active.timer, nowMs);
    this.notify('trainingTimer', false);
    return res.cue;
  }

  tickTrainingTimerLive(nowMs = Date.now()) {
    if (!this.isTrainingMode()) return null;
    const active = this.state.ui.trainingActive;
    if (!active?.timer?.running) return null;
    const prevPhase = active.timer.phase;
    const prevSeries = active.timer.currentSeries;
    const res = tickTrainingTimer(active.timer, nowMs);
    if (active.timer.phase !== prevPhase || active.timer.currentSeries !== prevSeries) {
      this.notify('trainingTimer', false);
    }
    return res;
  }

  nextTrainingSessionDrill() {
    const plan = this.state.ui.resolvedTraining;
    if (plan?.drills?.length > 1) {
      const nextIdx = ((Number(this.state.ui.trainingDrillIndex) || 0) + 1) % plan.drills.length;
      return this._applyResolvedTrainingStep(nextIdx, { autoStart: false });
    }
    const sessionIds = Array.isArray(this.state.ui.trainingSessionIds) ? this.state.ui.trainingSessionIds : [];
    if (!sessionIds.length) return null;
    const curId = this.state.ui.trainingActive?.drillId || this.state.ui.trainingSelectedId;
    const idx = sessionIds.indexOf(curId);
    const nextId = sessionIds[(idx + 1) % sessionIds.length];
    return this.startTrainingDrillOnPitch(nextId, { autoStart: false });
  }

  exitTrainingMode({ toStage = null } = {}) {
    const wasActive = Boolean(this.state.ui.trainingActive || this.isTrainingMode());
    this.state.ui.trainingOpen = false;
    if (!wasActive) {
      if (toStage) this.setNavStage(toStage);
      return false;
    }
    this.setAppMode('match', { keepTrainingActive: false });
    if (toStage) {
      this.setNavStage(toStage);
    } else {
      this.state.ui.navStage = 'match-exec';
      this.notify('navStage', false);
    }
    return true;
  }

  applyTrainingSessionTemplate(templateId) {
    const tpl = TRAINING_SESSION_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return null;
    this.state.ui.trainingSessionIds = [...tpl.drillIds];
    this.state.ui.trainingCategory = 'SESSION';
    if (tpl.drillIds[0]) {
      this.selectTrainingDrill(tpl.drillIds[0], { silent: true });
    }
    this._setTrainingStoreItem('trainingSessionIds', [...this.state.ui.trainingSessionIds]);
    this.notify('training', false);
    return tpl;
  }

  generateTrainingSession75() {
    const nextSeed = (Number(this.state.ui.trainingSessionSeed) || 0) + 1;
    this.state.ui.trainingSessionSeed = nextSeed;
    const ids = generateBalancedSession75(nextSeed);
    this.state.ui.trainingSessionIds = [...ids];
    this.state.ui.trainingCategory = 'SESSION';
    if (ids[0]) {
      this.selectTrainingDrill(ids[0], { silent: true });
    }
    this._setTrainingStoreItem('trainingSessionIds', [...ids]);
    this.notify('training', false);
    return ids;
  }

  setTrainingPlannerTab(tab = 'drills') {
    const valid = ['drills', 'planner', 'attendance'];
    this.state.ui.trainingPlannerTab = valid.includes(tab) ? tab : 'drills';
    this.notify('training', false);
  }

  setTrainingMenuFilter(filter = 'all') {
    this.state.ui.trainingMenuFilter = filter === 'team' ? 'team' : 'all';
    this.notify('navStage', false);
  }

  setTrainingFilters({ query, maxPlayers, material } = {}) {
    if (query !== undefined) this.state.ui.trainingSearchQuery = String(query);
    if (maxPlayers !== undefined) this.state.ui.trainingMaxPlayers = String(maxPlayers || 'all');
    if (material !== undefined) this.state.ui.trainingMaterialFilter = String(material || 'all');
    this.notify('trainingFilter', false);
  }

  setTrainingVoiceEnabled(enabled) {
    const val = Boolean(enabled);
    this.state.ui.trainingVoiceEnabled = val;
    this._setTrainingStoreItem('trainingVoiceEnabled', val);
    this.notify('training', false);
    return val;
  }

  toggleTrainingVoiceEnabled() {
    return this.setTrainingVoiceEnabled(!this.state.ui.trainingVoiceEnabled);
  }

  shouldSpeakTraining() {
    return Boolean(this.state.ui.trainingVoiceEnabled);
  }

  setTrainingSessionMeta({ name, date } = {}) {
    if (name !== undefined) this.state.ui.trainingSessionName = String(name).slice(0, 80);
    if (date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      this.state.ui.trainingSessionDate = String(date);
    }
    this.notify('trainingMeta', false);
  }

  setTrainingHistoryScope(scope = 'week') {
    this.state.ui.trainingHistoryScope = ['week', 'month', 'all'].includes(scope) ? scope : 'week';
    this.notify('training', false);
  }

  getCurrentTrainingSessionSnapshot() {
    const date = this.state.ui.trainingSessionDate || new Date().toISOString().slice(0, 10);
    const name = String(this.state.ui.trainingSessionName || '').trim() || `Entreno ${formatShortDateEs(date)}`;
    return createTrainingSessionRecord({
      id: this.state.ui.trainingActiveSessionId || null,
      name,
      date,
      teamId: this.state.activeTeamId || this.state.match?.team_id || null,
      reusable: true,
      drillIds: [...(this.state.ui.trainingSessionIds || [])],
      attendance: { ...(this.state.ui.trainingAttendance || {}) },
    });
  }

  _persistSavedTrainingSessions(savedRecord = null, deletedId = null) {
    const list = Array.isArray(this.state.ui.trainingSavedSessions) ? this.state.ui.trainingSavedSessions : [];
    this.state.trainingTemplates = list;
    this._setTrainingStoreItem('trainingSavedSessions', deepClone(list));
    this._setTrainingStoreItem('trainingActiveSessionId', this.state.ui.trainingActiveSessionId || null);
    if (savedRecord && typeof this.storage.saveTrainingTemplate === 'function') {
      this.storage.saveTrainingTemplate(deepClone(savedRecord)).catch?.(() => {});
    }
    if (deletedId && typeof this.storage.deleteTrainingTemplate === 'function') {
      this.storage.deleteTrainingTemplate(deletedId).catch?.(() => {});
    }
  }

  saveCurrentTrainingSession({ asNew = false, name = null, date = null } = {}) {
    if (name !== null && name !== undefined) this.state.ui.trainingSessionName = String(name).slice(0, 80);
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) this.state.ui.trainingSessionDate = String(date);
    if (!Array.isArray(this.state.ui.trainingSavedSessions)) {
      this.state.ui.trainingSavedSessions = [];
    }

    const existingId = !asNew ? this.state.ui.trainingActiveSessionId : null;
    const existing = existingId ? this.state.ui.trainingSavedSessions.find((s) => s.id === existingId) : null;

    const record = createTrainingSessionRecord({
      id: existing?.id || null,
      name: this.state.ui.trainingSessionName || existing?.name || '',
      date: this.state.ui.trainingSessionDate || existing?.date || '',
      teamId: this.state.activeTeamId || existing?.team_id || this.state.match?.team_id || null,
      reusable: true,
      drillIds: [...(this.state.ui.trainingSessionIds || [])],
      attendance: { ...(this.state.ui.trainingAttendance || {}) },
      completed: Boolean(existing?.completed),
    });

    if (existing) {
      const idx = this.state.ui.trainingSavedSessions.findIndex((s) => s.id === existing.id);
      this.state.ui.trainingSavedSessions[idx] = record;
    } else {
      this.state.ui.trainingSavedSessions.unshift(record);
    }

    this.state.ui.trainingActiveSessionId = record.id;
    this.state.ui.trainingSessionName = record.name;
    this.state.ui.trainingSessionDate = record.date;
    this._persistSavedTrainingSessions(record, null);
    this.notify('training', false);
    return record;
  }

  loadSavedTrainingSession(sessionId) {
    const sess = (this.state.ui.trainingSavedSessions || []).find((s) => s.id === sessionId);
    if (!sess) return null;
    this.state.ui.trainingActiveSessionId = sess.id;
    this.state.ui.trainingSessionName = sess.name || '';
    this.state.ui.trainingSessionDate = sess.date || new Date().toISOString().slice(0, 10);
    this.state.ui.trainingSessionIds = [...(sess.drillIds || [])];
    this.state.ui.trainingAttendance = { ...(sess.attendance || {}) };
    this.state.ui.trainingCategory = 'SESSION';
    if (sess.drillIds?.[0]) {
      this.selectTrainingDrill(sess.drillIds[0], { silent: true });
    }
    this._setTrainingStoreItem('trainingSessionIds', [...this.state.ui.trainingSessionIds]);
    this._setTrainingStoreItem('trainingAttendance', { ...this.state.ui.trainingAttendance });
    this._setTrainingStoreItem('trainingActiveSessionId', sess.id);
    this.notify('training', false);
    return sess;
  }

  duplicateSavedTrainingSession(sessionId) {
    const orig = (this.state.ui.trainingSavedSessions || []).find((s) => s.id === sessionId);
    if (!orig) return null;
    const copy = createTrainingSessionRecord({
      id: null,
      name: `${orig.name} (copia)`,
      date: orig.date,
      teamId: this.state.activeTeamId || orig.team_id || null,
      reusable: true,
      drillIds: [...(orig.drillIds || [])],
      attendance: { ...(orig.attendance || {}) },
      completed: false,
    });
    this.state.ui.trainingSavedSessions.unshift(copy);
    this._persistSavedTrainingSessions(copy, null);
    this.notify('training', false);
    return copy;
  }

  deleteSavedTrainingSession(sessionId) {
    if (!Array.isArray(this.state.ui.trainingSavedSessions)) return false;
    const before = this.state.ui.trainingSavedSessions.length;
    this.state.ui.trainingSavedSessions = this.state.ui.trainingSavedSessions.filter((s) => s.id !== sessionId);
    if (this.state.ui.trainingSavedSessions.length === before) return false;
    if (this.state.ui.trainingActiveSessionId === sessionId) {
      this.state.ui.trainingActiveSessionId = null;
    }
    this._persistSavedTrainingSessions(null, sessionId);
    this.notify('training', false);
    return true;
  }

  toggleSavedTrainingSessionCompleted(sessionId) {
    const sess = (this.state.ui.trainingSavedSessions || []).find((s) => s.id === sessionId);
    if (!sess) return null;
    sess.completed = !sess.completed;
    sess.updatedAt = nowIso();
    sess.updated_at = sess.updatedAt;
    this._persistSavedTrainingSessions(sess, null);
    this.notify('training', false);
    return sess.completed;
  }

  toggleTrainingAttendance(playerId) {
    if (!playerId) return null;
    if (!this.state.ui.trainingAttendance || typeof this.state.ui.trainingAttendance !== 'object') {
      this.state.ui.trainingAttendance = {};
    }
    const cur = this.state.ui.trainingAttendance[playerId] !== false;
    this.state.ui.trainingAttendance[playerId] = !cur;
    this._setTrainingStoreItem('trainingAttendance', { ...this.state.ui.trainingAttendance });
    if (this.state.ui.trainingActiveSessionId) {
      const sess = (this.state.ui.trainingSavedSessions || []).find((s) => s.id === this.state.ui.trainingActiveSessionId);
      if (sess) {
        sess.attendance = { ...this.state.ui.trainingAttendance };
        sess.updatedAt = nowIso();
        sess.updated_at = sess.updatedAt;
        this._persistSavedTrainingSessions(sess, null);
      }
    }
    this.notify('training', false);
    return this.state.ui.trainingAttendance[playerId];
  }

  setAllTrainingAttendance(present = true) {
    const map = {};
    (this.state.match.players || []).forEach((p) => {
      map[p.id] = Boolean(present);
    });
    this.state.ui.trainingAttendance = map;
    this._setTrainingStoreItem('trainingAttendance', { ...map });
    if (this.state.ui.trainingActiveSessionId) {
      const sess = (this.state.ui.trainingSavedSessions || []).find((s) => s.id === this.state.ui.trainingActiveSessionId);
      if (sess) {
        sess.attendance = { ...map };
        sess.updatedAt = nowIso();
        sess.updated_at = sess.updatedAt;
        this._persistSavedTrainingSessions(sess, null);
      }
    }
    this.notify('training', false);
    return map;
  }

  addTrainingPlayerNote({ playerId, drillId = null, text = '' } = {}) {
    const clean = String(text || '').trim();
    if (!playerId || !clean) return null;
    const player = this.getPlayerById(playerId);
    if (!player) return null;
    const drill = drillId ? getTrainingDrillById(drillId) : null;
    const date = this.state.ui.trainingSessionDate || new Date().toISOString().slice(0, 10);
    const note = {
      id: `trnote_${uuidv4().slice(0, 8)}`,
      teamId: this.state.activeTeamId || this.state.match?.team_id || null,
      playerId: player.id,
      playerName: player.name,
      drillId: drill?.id || null,
      drillCode: drill?.code || null,
      drillTitle: drill?.title || null,
      sessionId: this.state.ui.trainingActiveSessionId || null,
      sessionName: String(this.state.ui.trainingSessionName || '').trim() || `Entreno ${formatShortDateEs(date)}`,
      date,
      text: clean.slice(0, 220),
      createdAt: nowIso(),
    };
    if (!Array.isArray(this.state.ui.trainingPlayerNotes)) {
      this.state.ui.trainingPlayerNotes = [];
    }
    this.state.ui.trainingPlayerNotes.unshift(note);
    this._setTrainingStoreItem('trainingPlayerNotes', deepClone(this.state.ui.trainingPlayerNotes));
    this.notify('training', false);
    return note;
  }

  deleteTrainingPlayerNote(noteId) {
    if (!Array.isArray(this.state.ui.trainingPlayerNotes)) return false;
    const before = this.state.ui.trainingPlayerNotes.length;
    this.state.ui.trainingPlayerNotes = this.state.ui.trainingPlayerNotes.filter((n) => n.id !== noteId);
    if (this.state.ui.trainingPlayerNotes.length === before) return false;
    this._setTrainingStoreItem('trainingPlayerNotes', deepClone(this.state.ui.trainingPlayerNotes));
    this.notify('training', false);
    return true;
  }

  getTrainingNotesForPlayer(playerId) {
    if (!playerId) return [];
    const notes = Array.isArray(this.state.ui.trainingPlayerNotes) ? this.state.ui.trainingPlayerNotes : [];
    return notes.filter((n) => n.playerId === playerId);
  }

  setRivalNotes(text = '') {
    if (!this.state.match.rival) return;
    this.state.match.rival.notes = String(text || '').slice(0, 400);
    this.notify('rival', true);
  }

  // ---- Gestión de Equipos (`teams`) y Flujo por Etapas (`navStage`) ----
  getActiveTeam() {
    const list = Array.isArray(this.state.teams) ? this.state.teams : [];
    if (!list.length) return null;
    return list.find((t) => t.id === this.state.activeTeamId) || list[0] || null;
  }

  getNavStage() {
    return this.state.ui.navStage || (this.isTrainingMode() ? 'training-exec' : 'match-exec');
  }

  isBlockingStageScreenOpen() {
    const st = this.getNavStage();
    return ['team-select', 'team-editor', 'team-hub', 'training-menu', 'match-menu', 'match-create'].includes(st);
  }

  setNavStage(stage, { silent = false } = {}) {
    if (!NAV_STAGES.includes(stage)) return false;
    // Freeze clocks and dismiss cross-overlays whenever transitioning between stages
    if (stage !== 'match-exec' && this.state.match.clock?.running) {
      slicePauseClock(this.state.match, Date.now());
    }
    if (stage !== 'training-exec' && this.state.ui.trainingActive?.timer?.running) {
      tickTrainingTimer(this.state.ui.trainingActive.timer, Date.now());
      this.state.ui.trainingActive.timer.running = false;
      this.state.ui.trainingActive.timer.lastTickAt = null;
    }

    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.setupWizard = null;
    this.state.ui.gestureGuideOpen = false;
    this.state.ui.notesOpen = false;
    this.state.ui.explainMode = false;
    this.state.ui.launchPickerOpen = false;

    if (stage !== 'team-editor') {
      this.state.ui.teamEditor = null;
    }
    if (stage !== 'match-create') {
      this.state.ui.matchCreateDraft = null;
    }
    if (stage === 'training-exec') {
      this.state.appMode = 'training';
      this.state.ui.trainingOpen = false;
    } else if (stage === 'match-exec') {
      this.state.appMode = 'match';
      this.state.ui.trainingOpen = false;
      this.state.ui.trainingActive = null;
      this.state.training.speaking = false;
      if (this.state.tool.active === 'cone') {
        this.state.tool.active = 'move';
      }
    } else {
      this.state.ui.trainingOpen = false;
      if (stage !== 'training-menu') {
        this.state.ui.trainingActive = null;
        this.state.training.speaking = false;
      }
    }

    this.state.ui.navStage = stage;
    if (!silent) this.notify('navStage', false);
    return true;
  }

  async selectTeam(teamId, { goToHub = true } = {}) {
    const team = (this.state.teams || []).find((t) => t.id === teamId);
    if (!team) return null;

    if (this.state.match.clock?.running) {
      slicePauseClock(this.state.match, Date.now());
    }

    this.state.activeTeamId = team.id;
    await this.storage.setMeta?.('activeTeamId', team.id);
    await this.storage.savePlayers?.(team.players);

    const teamMatches = typeof this.storage.listMatchesByTeam === 'function'
      ? await this.storage.listMatchesByTeam(team.id, { includeTests: true })
      : [];
    this.state.teamMatches = teamMatches;

    let matchForTeam = null;
    if (typeof this.storage.loadActiveMatchForTeam === 'function') {
      matchForTeam = await this.storage.loadActiveMatchForTeam(team.id);
    } else if (teamMatches.length) {
      matchForTeam = teamMatches[0];
    }

    if (matchForTeam && matchForTeam.tacticBoard && matchForTeam.parts) {
      this._normalizeMatchFormat(matchForTeam);
      matchForTeam.players = team.players.map((sp) => {
        const prev = (matchForTeam.players || []).find((mp) => mp.id === sp.id);
        return normalizePlayer(
          {
            ...sp,
            status: prev ? (prev.status || sp.status) : sp.status,
            callupStatus: prev?.callupStatus || sp.callupStatus,
          },
          team.id
        );
      });
      matchForTeam.matrix = buildMatrixFromPlayers(matchForTeam.players, matchForTeam.matrix);
      matchForTeam.homeName = team.shortName || matchForTeam.homeName;
      matchForTeam.homeColor = team.color || matchForTeam.homeColor;
      this.state.match = matchForTeam;
      this.syncScoreFromParts();
      this.state.telemetry = (await this.storage.loadTelemetry?.(matchForTeam.id)) || [];
    } else {
      this.state.match = createInitialMatchDoc(team.id, team.players, null, team);
      this.state.telemetry = [];
    }

    this.state.mode = this.getDefaultPartMode();
    this.state.previousMode = this.state.mode;
    this.state.ui.resolvedTraining = null;
    this.state.ui.trainingActive = null;

    if (goToHub) {
      this.setNavStage('team-hub');
    } else {
      this.notify('team', false);
    }
    return team;
  }

  openTeamSelector() {
    if (!this.state.teams.length) {
      return this.openTeamEditor(null, { required: true });
    }
    return this.setNavStage('team-select');
  }

  openTeamHub() {
    if (!this.state.teams.length) {
      return this.openTeamEditor(null, { required: true });
    }
    if (!this.state.activeTeamId && this.state.teams[0]) {
      this.state.activeTeamId = this.state.teams[0].id;
    }
    return this.setNavStage('team-hub');
  }

  openTeamEditor(teamId = null, { required = false, silent = false } = {}) {
    const existing = teamId ? (this.state.teams || []).find((t) => t.id === teamId) : null;
    const draft = existing ? deepClone(existing) : createBlankTeamDraft();
    this.state.ui.teamEditor = {
      mode: existing ? 'edit' : 'create',
      required: Boolean(required || this.state.teams.length === 0),
      draft,
      editingPlayerId: null,
      error: '',
    };
    this.setNavStage('team-editor', { silent });
    return this.state.ui.teamEditor;
  }

  updateTeamEditorDraft(patch = {}) {
    const ed = this.state.ui.teamEditor;
    if (!ed?.draft) return false;
    if (patch.name !== undefined) {
      ed.draft.name = String(patch.name).slice(0, 48);
      if (!ed.draft._shortTouched) {
        ed.draft.shortName = String(patch.name).trim().split(/\s+/)[0]?.toUpperCase().slice(0, 14) || '';
      }
    }
    if (patch.shortName !== undefined) {
      ed.draft._shortTouched = true;
      ed.draft.shortName = String(patch.shortName).toUpperCase().slice(0, 14);
    }
    if (patch.season !== undefined) ed.draft.season = String(patch.season).slice(0, 16);
    if (patch.category !== undefined) ed.draft.category = String(patch.category).slice(0, 24);
    if (patch.color !== undefined) ed.draft.color = String(patch.color);
    if (patch.defaultFormation !== undefined && FORMATIONS[patch.defaultFormation]) {
      ed.draft.defaultFormation = patch.defaultFormation;
    }
    ed.error = '';
    this.notify('teamEditor', false);
    return true;
  }

  setTeamEditorEditingPlayer(playerId = null) {
    const ed = this.state.ui.teamEditor;
    if (!ed) return;
    ed.editingPlayerId = ed.editingPlayerId === playerId ? null : playerId;
    this.notify('teamEditor', false);
  }

  addTeamEditorPlayer() {
    const ed = this.state.ui.teamEditor;
    if (!ed?.draft) return null;
    const usedDorsals = new Set((ed.draft.players || []).map((p) => Number(p.dorsal ?? p.number)));
    let nextDorsal = 1;
    while (usedDorsals.has(nextDorsal) && nextDorsal < 99) nextDorsal += 1;
    const np = normalizePlayer(
      {
        id: `p_${uuidv4().slice(0, 8)}`,
        name: `Jugador ${ed.draft.players.length + 1}`,
        fullName: '',
        dorsal: nextDorsal,
        primaryPos: 'C',
        secondaryPos: [],
        aliases: [],
        skills: { ritmo: 3, gol: 3, defensa: 3, pase: 3, unoVsUno: 3, balonParado: 3 },
        available: true,
        status: 'available',
        userEdited: true,
      },
      ed.draft.id
    );
    ed.draft.players.push(np);
    ed.editingPlayerId = np.id;
    ed.error = '';
    this.notify('teamEditor', false);
    return np;
  }

  updateTeamEditorPlayer(playerId, patch = {}, { silent = false } = {}) {
    const ed = this.state.ui.teamEditor;
    if (!ed?.draft) return false;
    const idx = (ed.draft.players || []).findIndex((p) => p.id === playerId);
    if (idx < 0) return false;
    const cur = ed.draft.players[idx];
    const nextSkills = patch.skills ? { ...(cur.skills || {}), ...patch.skills } : cur.skills;
    const nextSec = patch.secondaryPos !== undefined ? patch.secondaryPos : cur.secondaryPos;
    const updated = normalizePlayer(
      {
        ...cur,
        ...patch,
        skills: nextSkills,
        secondaryPos: nextSec,
        traits: undefined,
        userEdited: true,
      },
      ed.draft.id
    );
    ed.draft.players[idx] = updated;
    ed.error = '';
    if (!silent) this.notify('teamEditor', false);
    return true;
  }

  removeTeamEditorPlayer(playerId) {
    const ed = this.state.ui.teamEditor;
    if (!ed?.draft) return false;
    const before = ed.draft.players.length;
    ed.draft.players = ed.draft.players.filter((p) => p.id !== playerId);
    if (ed.draft.players.length === before) return false;
    if (ed.editingPlayerId === playerId) ed.editingPlayerId = null;
    this.notify('teamEditor', false);
    return true;
  }

  async saveTeamEditor() {
    const ed = this.state.ui.teamEditor;
    if (!ed?.draft) return { ok: false, error: 'Sin borrador activo' };

    const cleanName = String(ed.draft.name || '').trim();
    if (!cleanName) {
      ed.error = 'Introduce un nombre para el equipo.';
      this.notify('teamEditor', false);
      return { ok: false, error: ed.error };
    }
    const players = Array.isArray(ed.draft.players) ? ed.draft.players : [];
    if (players.length < 1) {
      ed.error = 'Añade al menos 1 jugador a la plantilla.';
      this.notify('teamEditor', false);
      return { ok: false, error: ed.error };
    }
    const dups = this.getDuplicateDorsals(players);
    if (dups.length > 0) {
      ed.error = `Dorsal duplicado (#${dups[0].dorsal}). Corrige los dorsales antes de guardar.`;
      this.notify('teamEditor', false);
      return { ok: false, error: ed.error };
    }

    const cleanTeam = normalizeTeam({
      ...ed.draft,
      name: cleanName,
      shortName: String(ed.draft.shortName || cleanName.split(/\s+/)[0] || 'EQUIPO').trim().toUpperCase(),
      players,
    });

    await this.storage.saveTeam?.(cleanTeam);
    await this.storage.setMeta?.('teamsClearedByUser', false);

    const existingIdx = this.state.teams.findIndex((t) => t.id === cleanTeam.id);
    if (existingIdx >= 0) {
      this.state.teams[existingIdx] = cleanTeam;
    } else {
      this.state.teams.push(cleanTeam);
    }

    this.state.ui.teamEditor = null;
    await this.selectTeam(cleanTeam.id, { goToHub: true });
    return { ok: true, team: cleanTeam };
  }

  async deleteTeam(teamId) {
    if (!teamId) return false;
    const before = this.state.teams.length;
    this.state.teams = this.state.teams.filter((t) => t.id !== teamId);
    if (this.state.teams.length === before) return false;

    await this.storage.deleteTeam?.(teamId);
    await this.storage.deleteMatchesByTeam?.(teamId);

    if (this.state.teams.length === 0) {
      this.state.activeTeamId = null;
      this.state.teamMatches = [];
      await this.storage.setMeta?.('activeTeamId', null);
      await this.storage.setMeta?.('teamsClearedByUser', true);
      await this.storage.savePlayers?.([]);
      this.openTeamEditor(null, { required: true });
      return true;
    }

    if (this.state.activeTeamId === teamId) {
      const next = this.state.teams[0];
      await this.selectTeam(next.id, { goToHub: false });
    }
    this.setNavStage('team-select');
    return true;
  }

  async seedDefaultTerrassaTeam() {
    const seedTeam = createSeedTeam(DEFAULT_TEAM_ID);
    await this.storage.saveTeam?.(seedTeam);
    await this.storage.savePlayers?.(seedTeam.players);
    await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
    await this.storage.setMeta?.('teamsClearedByUser', false);
    const idx = this.state.teams.findIndex((t) => t.id === seedTeam.id);
    if (idx >= 0) this.state.teams[idx] = seedTeam;
    else this.state.teams.unshift(seedTeam);
    this.state.ui.teamEditor = null;
    await this.selectTeam(seedTeam.id, { goToHub: true });
    return seedTeam;
  }

  // ---- Flujo Entreno (Submenú + Plantillas Reutilizables) ----
  openTrainingMenu() {
    if (!this.getActiveTeam()) {
      return this.openTeamEditor(null, { required: true });
    }
    return this.setNavStage('training-menu');
  }

  openNewTrainingBuilder() {
    if (!this.getActiveTeam()) {
      return this.openTeamEditor(null, { required: true });
    }
    this.state.ui.trainingActiveSessionId = null;
    this.state.ui.trainingSessionName = '';
    this.state.ui.trainingSessionDate = new Date().toISOString().slice(0, 10);
    this.state.ui.trainingCategory = 'SESSION';
    this.state.ui.trainingPlannerTab = 'drills';
    this.state.ui.navStage = 'training-menu';
    this.state.ui.trainingOpen = true;
    this.notify('training', false);
    return true;
  }

  // ---- Flujo Partido (Submenú + Partido Nuevo / Existente aislado por `teamId`) ----
  async openMatchMenu() {
    const team = this.getActiveTeam();
    if (!team) {
      return this.openTeamEditor(null, { required: true });
    }
    if (typeof this.storage.listMatchesByTeam === 'function') {
      this.state.teamMatches = await this.storage.listMatchesByTeam(team.id, { includeTests: true });
    }
    this.setNavStage('match-menu');
    return true;
  }

  openNewMatchSetup() {
    const team = this.getActiveTeam();
    if (!team) {
      return this.openTeamEditor(null, { required: true });
    }
    const callup = {};
    (team.players || []).forEach((p) => {
      callup[p.id] = 'present';
    });
    const preset = MATCH_FORMAT_PRESETS[0]; // liga_f7
    this.state.ui.matchCreateDraft = {
      presetId: preset.id,
      periodCount: preset.periodCount,
      periodDurationSec: preset.periodDurationSec,
      rivalName: '',
      rivalColor: '#0ea5e9',
      rivalFormation: '2-3-1',
      callup,
    };
    this.setNavStage('match-create');
    return this.state.ui.matchCreateDraft;
  }

  updateMatchCreateDraft(patch = {}) {
    const d = this.state.ui.matchCreateDraft;
    if (!d) return false;
    if (patch.presetId !== undefined) {
      const preset = MATCH_FORMAT_PRESETS.find((p) => p.id === patch.presetId);
      if (preset) {
        d.presetId = preset.id;
        d.periodCount = preset.periodCount;
        d.periodDurationSec = preset.periodDurationSec;
      }
    }
    if (patch.periodCount !== undefined) {
      d.periodCount = normalizePeriodCount(patch.periodCount, d.periodCount || 4);
    }
    if (patch.periodDurationSec !== undefined) {
      d.periodDurationSec = Math.max(30, Math.min(3600, Math.round(Number(patch.periodDurationSec) || 900)));
    }
    if (patch.rivalName !== undefined) {
      d.rivalName = String(patch.rivalName).slice(0, 32);
    }
    if (patch.rivalColor !== undefined) {
      d.rivalColor = String(patch.rivalColor);
    }
    if (patch.rivalFormation !== undefined) {
      d.rivalFormation = String(patch.rivalFormation);
    }
    this.notify('matchCreate', false);
    return true;
  }

  setMatchCreateCallupStatus(playerId, status = 'present') {
    const d = this.state.ui.matchCreateDraft;
    if (!d || !playerId) return false;
    const valid = ['present', 'doubtful', 'late', 'absent'];
    d.callup[playerId] = valid.includes(status) ? status : 'present';
    this.notify('matchCreate', false);
    return true;
  }

  cycleMatchCreateCallup(playerId) {
    const d = this.state.ui.matchCreateDraft;
    if (!d || !playerId) return null;
    const order = ['present', 'doubtful', 'late', 'absent'];
    const cur = d.callup[playerId] || 'present';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    d.callup[playerId] = next;
    this.notify('matchCreate', false);
    return next;
  }

  setAllMatchCreateCallupPresent() {
    const d = this.state.ui.matchCreateDraft;
    const team = this.getActiveTeam();
    if (!d || !team) return false;
    (team.players || []).forEach((p) => {
      d.callup[p.id] = 'present';
    });
    this.notify('matchCreate', false);
    return true;
  }

  async createAndStartMatchFromDraft() {
    const team = this.getActiveTeam();
    const draft = this.state.ui.matchCreateDraft;
    if (!team || !draft) return null;

    const preset = MATCH_FORMAT_PRESETS.find((p) => p.id === draft.presetId) || MATCH_FORMAT_PRESETS[0];
    const rivalName = String(draft.rivalName || '').trim() || 'RIVAL';
    const rival = {
      name: rivalName,
      color: draft.rivalColor || '#0ea5e9',
      formation: draft.rivalFormation || '2-3-1',
    };

    const rosterForMatch = (team.players || []).map((p) => {
      const cStatus = draft.callup?.[p.id] || 'present';
      const isAbsent = cStatus === 'absent';
      return normalizePlayer(
        {
          ...p,
          available: !isAbsent,
          status: isAbsent ? 'injured' : 'available',
          callupStatus: cStatus,
        },
        team.id
      );
    });

    const newMatch = createInitialMatchDoc(team.id, rosterForMatch, rival, team);
    newMatch.formatPresetId = preset.id;
    newMatch.competition = preset.name;
    newMatch.periodCount = normalizePeriodCount(draft.periodCount, preset.periodCount);
    newMatch.periodDurationSec = Math.max(30, Math.min(3600, Number(draft.periodDurationSec) || preset.periodDurationSec));
    newMatch.partDurationMin = Math.max(1, Math.round(newMatch.periodDurationSec / 60));
    newMatch.changesMode = preset.changesMode;
    newMatch.blueCardLocksRest = preset.blueCardLocksRest;
    newMatch.strictNormative = preset.strictNormative;
    newMatch.testMode = Boolean(preset.testMode || newMatch.periodDurationSec <= 180);
    newMatch.competitionRules = {
      ...deepClone(preset),
      periodCount: newMatch.periodCount,
      periodsCount: newMatch.periodCount,
      periodDurationSec: newMatch.periodDurationSec,
      subWindows: buildSubWindowsForMode(preset.changesMode, newMatch.periodCount),
      testMode: newMatch.testMode,
    };
    this._normalizeMatchFormat(newMatch);

    this.undoStacks = {};
    this.redoStacks = {};
    this.state.match = newMatch;
    this.state.telemetry = [];
    this.state.mode = 'part1';
    this.state.previousMode = 'part1';
    this.state.ui.matchCreateDraft = null;
    this.state.ui.breakTimer = null;

    this.autoGenerateAllParts();
    await this.storage.saveMatch(this.state.match);
    if (typeof this.storage.listMatchesByTeam === 'function') {
      this.state.teamMatches = await this.storage.listMatchesByTeam(team.id, { includeTests: true });
    } else {
      this.state.teamMatches = [this.state.match, ...(this.state.teamMatches || []).filter((m) => m.id !== this.state.match.id)];
    }

    this.setNavStage('match-exec');
    return this.state.match;
  }

  async openExistingMatch(matchId) {
    const team = this.getActiveTeam();
    if (!team || !matchId) return null;
    const found = typeof this.storage.getMatch === 'function'
      ? await this.storage.getMatch(matchId)
      : (this.state.teamMatches || []).find((m) => m.id === matchId);
    if (!found || (found.team_id && found.team_id !== team.id)) return null;

    this._normalizeMatchFormat(found);
    found.homeName = team.shortName || found.homeName;
    found.homeColor = team.color || found.homeColor;
    found.players = (team.players || []).map((sp) => {
      const prev = (found.players || []).find((mp) => mp.id === sp.id);
      return normalizePlayer(
        {
          ...sp,
          status: prev ? (prev.status || sp.status) : sp.status,
          available: prev ? prev.available : sp.available,
          callupStatus: prev?.callupStatus || sp.callupStatus,
        },
        team.id
      );
    });
    found.matrix = buildMatrixFromPlayers(found.players, found.matrix);

    this.undoStacks = {};
    this.redoStacks = {};
    this.state.match = found;
    this.syncScoreFromParts();
    this.state.telemetry = (await this.storage.loadTelemetry?.(found.id)) || [];
    await this.storage.setMeta?.('activeMatchId', found.id);
    const map = (await this.storage.getMeta?.('activeMatchByTeam')) || {};
    await this.storage.setMeta?.('activeMatchByTeam', { ...map, [team.id]: found.id });

    this.state.mode = this.getDefaultPartMode();
    this.state.previousMode = this.state.mode;
    this.setNavStage('match-exec');
    return found;
  }

  async deleteTeamMatch(matchId) {
    const team = this.getActiveTeam();
    if (!team || !matchId) return false;
    await this.storage.clearMatchOnly?.(matchId);
    if (typeof this.storage.listMatchesByTeam === 'function') {
      this.state.teamMatches = await this.storage.listMatchesByTeam(team.id, { includeTests: true });
    } else {
      this.state.teamMatches = (this.state.teamMatches || []).filter((m) => m.id !== matchId);
    }
    if (this.state.match?.id === matchId) {
      if (this.state.teamMatches[0]) {
        this.state.match = this.state.teamMatches[0];
      } else {
        this.state.match = createInitialMatchDoc(team.id, team.players, null, team);
      }
    }
    this.notify('navStage', false);
    return true;
  }

  openLaunchPicker() {
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.trainingOpen = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.setupWizard = null;
    this.state.ui.gestureGuideOpen = false;
    this.state.ui.launchPickerOpen = true;
    this.state.ui.navStage = this.state.teams.length ? 'team-hub' : 'team-editor';
    this.notify('launchPicker', false);
    return true;
  }

  closeLaunchPicker() {
    if (!this.state.ui.launchPickerOpen) return false;
    this.state.ui.launchPickerOpen = false;
    this.notify('launchPicker', false);
    return true;
  }

  setShowLaunchPickerPref(enabled) {
    const val = Boolean(enabled);
    this.state.ui.showLaunchPickerPref = val;
    this.storage.setMeta?.('showLaunchPickerPref', val).catch?.(() => {});
    this.notify('launchPicker', false);
    return val;
  }

  resolveStartupStage() {
    if (this.state.teams.length === 0) {
      this.openTeamEditor(null, { required: true });
      return 'team-editor';
    }
    if (this.state.ui.showLaunchPickerPref === false) return null;
    if (this.state.match.clock?.running) return null;
    this.setNavStage('team-select');
    return 'team-select';
  }

  maybeOpenLaunchPickerOnStartup() {
    if (this.state.teams.length === 0) {
      this.openTeamEditor(null, { required: true });
      return true;
    }
    if (this.state.ui.showLaunchPickerPref === false) return false;
    if (this.state.match.clock?.running) return false;
    this.openLaunchPicker();
    this.state.ui.navStage = 'team-select';
    this.notify('navStage', false);
    return true;
  }

  openPartsOverview() {
    if (this.isTrainingMode()) {
      this.setAppMode('match');
    }
    if (this.state.mode === 'config') {
      this.state.mode = PART_IDS.includes(this.state.previousMode) ? this.state.previousMode : this.getDefaultPartMode();
    }
    this.state.ui.activeDrawer = null;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.leftRailOpen = false;
    this.state.ui.rightRailOpen = false;
    this.state.ui.setupWizard = null;
    this.state.ui.gestureGuideOpen = false;
    this.state.ui.launchPickerOpen = false;
    this.state.ui.partsOverviewOpen = true;
    this.notify('overview', false);
    return true;
  }

  closePartsOverview() {
    if (!this.state.ui.partsOverviewOpen) return false;
    this.state.ui.partsOverviewOpen = false;
    this.notify('overview', false);
    return true;
  }

  scheduleFinalPartSubs(pairs = []) {
    const activeIds = this.getActivePartIds();
    const finalPartId = activeIds[activeIds.length - 1];
    const part = finalPartId ? this.state.match.parts?.[finalPartId] : null;
    if (!part || !Array.isArray(pairs) || !pairs.length) return 0;

    const validPairs = pairs.filter((pr) => pr && pr.outTokenId && pr.outPlayerId && pr.inPlayerId);
    if (!validPairs.length) return 0;

    this.pushHistory();
    part.pendingSubs = validPairs.map((pr) => ({
      id: uuidv4(),
      outTokenId: pr.outTokenId,
      outPlayerId: pr.outPlayerId,
      inPlayerId: pr.inPlayerId,
      slot: pr.slot || '',
    }));
    this.notify('swap');
    return part.pendingSubs.length;
  }

  async resetAll() {
    await this.storage.clearAll();
    this.undoStacks = {};
    this.redoStacks = {};
    this.state.telemetry = [];
    this.state.appMode = 'match';
    this.state.training = {
      mode: 'training',
      board: createEmptyTrainingBoard(),
      speaking: false,
    };
    this.state.trainingTemplates = [];
    this.state.ui.trainingSavedSessions = [];
    this.state.ui.trainingActive = null;
    this.state.ui.resolvedTraining = null;
    this.state.ui.trainingDrillIndex = 0;
    this.state.ui.trainingOpen = false;
    this.state.ui.dismissedSuggestionIds = [];
    this.state.ui.sessionDecisions = { entries: [], lastApplied: null, rivalEpoch: 0, suppressed: {} };
    this.state.ui.breakTimer = null;
    this.state.ui.benchSwapPlayerId = null;
    this.state.ui.pitchSwapTokenId = null;
    this.state.ui.clockResetArmedUntil = 0;
    this.state.ui.setupWizard = null;
    this.state.ui.gestureGuideOpen = false;
    this.state.ui.gestureGuideStep = 0;
    this.state.ui.gestureGuideSeen = false;
    this.state.ui.partsOverviewOpen = false;
    this.state.ui.partsQuickOpen = false;
    this.state.ui.lockerBriefingOpen = false;
    this.state.ui.lockerBriefingSlide = 0;
    this.state.ui.lockerPlayIndex = 0;
    this.state.ui.lockerStepIndex = 0;
    this.state.ui.lockerPlayPlaying = false;
    this.state.ui.showRailLabels = false;
    this.state.ui.activePlayMirrored = false;
    this.state.ui.activePlayRolesCardOpen = false;
    this.state.ui.playAnimPlaying = false;
    this.state.ui.playAnimLoop = false;
    this.state.ui.playAnimSpeed = 1;
    this.state.ui.speakingPlayId = null;
    this.state.ui.guidedBriefingActive = false;
    this.state.ui.guidedSpotlightPlayerIds = [];
    this.state.ui.playbookSearch = '';
    this.state.ui.subHoverPreview = null;
    this.state.ui.breakBriefingOpen = true;
    this.state.ui.selectedTokenId = null;
    this.state.ui.selectedTokenTeam = null;
    this.state.ui.teamEditor = null;
    this.state.ui.matchCreateDraft = null;
    this.state.mode = 'part1';
    this.state.previousMode = 'part1';

    const seedTeam = createSeedTeam(DEFAULT_TEAM_ID);
    this.state.teams = [seedTeam];
    this.state.activeTeamId = seedTeam.id;
    this.state.match = createInitialMatchDoc(seedTeam.id, seedTeam.players, null, seedTeam);
    this.state.teamMatches = [this.state.match];
    this.state.playbook = createSeedPlaybook();
    await this.storage.saveTeam?.(seedTeam);
    await this.storage.setMeta?.('activeTeamId', seedTeam.id);
    await this.storage.setMeta?.('teamsClearedByUser', false);
    await this.storage.savePlayers(this.state.match.players);
    await this.storage.setMeta?.('playersCatalogVersion', OFFICIAL_SQUAD_VERSION);
    await this.persistNow();
    this.state.ui.navStage = 'team-select';
    this.notify('reset', false);
  }
}
