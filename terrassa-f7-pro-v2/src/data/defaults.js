/**
 * Datos semilla y catálogos puros de Terrassa F7 Pro v2.
 * Todas las coordenadas están normalizadas en (0..1, 0..1):
 *   x: 0 (portería propia) → 1 (portería rival)
 *   y: 0 (banda izquierda) → 1 (banda derecha)
 */

import { DEFAULT_TEAM_ID, nowIso, stampEntity, uuidv4 } from '../utils/ids.js';

export const APP_VERSION = 'v4.1';
export const OFFICIAL_SQUAD_VERSION = 'terrassa-s12c-official-2026-v2.24';

export const F7_POSITIONS = ['P', 'DD', 'DI', 'C', 'BD', 'BI', 'MC', 'ED', 'EI', 'DC'];

export const F7_POSITION_LABELS = {
  P:  'Portero',
  DD: 'Defensa derecho',
  DI: 'Defensa izquierdo',
  C:  'Defensa central',
  BD: 'Banda derecha',
  BI: 'Banda izquierda',
  MC: 'Medio centro',
  ED: 'Extremo derecho',
  EI: 'Extremo izquierdo',
  DC: 'Delantero centro',
};

export const SKILL_META = {
  ritmo:       { label: 'Ritmo',        short: 'RIT' },
  gol:         { label: 'Gol',          short: 'GOL' },
  defensa:     { label: 'Defensa',      short: 'DEF' },
  pase:        { label: 'Pase',         short: 'PAS' },
  unoVsUno:    { label: '1 vs 1',       short: '1v1' },
  balonParado: { label: 'Balón parado', short: 'ABP' },
};

export const DEFAULT_PERIOD_DURATION_SEC = 900; // 15 min estándar F7

export const PERIOD_DURATION_PRESETS = [
  { sec: 60,   label: '1:00',   desc: 'Prueba 1 min',          testMode: true },
  { sec: 90,   label: '1:30',   desc: 'Prueba 90 s (1,5 min)', testMode: true },
  { sec: 180,  label: '3:00',   desc: 'Prueba 3 min',          testMode: true },
  { sec: 600,  label: '10 min', desc: '10 min',                testMode: false },
  { sec: 720,  label: '12 min', desc: '12 min',                testMode: false },
  { sec: 900,  label: '15 min', desc: 'Estándar F7',           testMode: false },
  { sec: 1200, label: '20 min', desc: '20 min',                testMode: false },
];

export const TACTICAL_MOMENTS = [
  { id: 'ABP',  label: 'ABP',  name: 'Balón Parado',         color: '#22c55e', zone: { x0: 0.68, x1: 1, y0: 0, y1: 1 } },
  { id: 'SAL',  label: 'SAL',  name: 'Salida de Balón',      color: '#eab308', zone: { x0: 0, x1: 0.42, y0: 0, y1: 1 } },
  { id: 'ATA',  label: 'ATA',  name: 'Ataque Posicional',    color: '#38bdf8', zone: { x0: 0.44, x1: 1, y0: 0, y1: 1 } },
  { id: 'T-OF', label: 'T-OF', name: 'Transición Ofensiva',  color: '#f97316', zone: { x0: 0.25, x1: 0.9, y0: 0.08, y1: 0.92 } },
  { id: 'DEF',  label: 'DEF',  name: 'Bloque Defensivo',     color: '#ef4444', zone: { x0: 0.12, x1: 0.66, y0: 0.1, y1: 0.9 } },
  { id: 'T-DF', label: 'T-DF', name: 'Transición Defensiva', color: '#ec4899', zone: { x0: 0.2, x1: 0.82, y0: 0.08, y1: 0.92 } },
];

export const RIVAL_THREAT_TAGS = ['Velocidad', 'Gol', '1v1', 'ABP', 'Peligro'];

export const PLAYER_STATUS_META = {
  available: { label: 'Disponible',   short: 'OK',   color: '#10b981' },
  benched:   { label: 'Banquillo',    short: 'BAN',  color: '#94a3b8' },
  injured:   { label: 'Lesionado',    short: 'LES',  color: '#f97316' },
  blue_card: { label: 'Tarjeta azul', short: 'AZUL', color: '#38bdf8' },
  red_card:  { label: 'Tarjeta roja', short: 'ROJA', color: '#ef4444' },
};

export const CALLUP_STATUS_META = {
  present:  { id: 'present',  label: 'Convocado',   short: 'OK',   color: '#10b981', desc: 'Listo desde Parte 1' },
  doubtful: { id: 'doubtful', label: 'Tocado',      short: 'TOC',  color: '#f59e0b', desc: 'Disponible con precaución' },
  late:     { id: 'late',     label: 'Tarde (P2+)', short: 'P2+',  color: '#38bdf8', desc: 'Llega tarde: entra desde Parte 2' },
  absent:   { id: 'absent',   label: 'Baja',        short: 'BAJA', color: '#ef4444', desc: 'No convocado / baja' },
};

export const KEY_EVENT_META = {
  chance_home: { id: 'chance_home', label: 'Ocasión clara',    short: 'Ocasión',     team: 'home', color: '#22c55e' },
  save_gk:     { id: 'save_gk',     label: 'Parada portero',   short: 'Parada',      team: 'home', color: '#38bdf8' },
  corner_home: { id: 'corner_home', label: 'Córner a favor',   short: 'Córner',      team: 'home', color: '#f59e0b' },
  abp_danger:  { id: 'abp_danger',  label: 'Falta / ABP rival', short: 'Falta rival', team: 'away', color: '#ef4444' },
};

export const TRAIT_LABELS = {
  finalizacion:    'Finalización',
  balon_parado:    'Balón parado',
  intensidad_def:  'Intensidad def.',
  salida:          'Salida / pase',
  velocidad:       'Velocidad',
  juego_aereo:     'Juego aéreo',
  vision:          'Visión / lectura',
};

export const PLAYBOOK_ROLE_LABELS = {
  LANZADOR_ABP: 'Lanzador ABP',
  REMATE_1P:    'Remate 1er palo',
  REMATE_2P:    'Remate 2do palo',
  BLOQUEO:      'Bloqueo',
  COBERTURA:    'Cobertura / vigilancia',
  APOYO_CORTO:  'Apoyo corto',
  RECHACE:      'Rechace / frontal',
  SALIDA_BASE:  'Salida base',
  RUPTURA:      'Ruptura al espacio',
  CIERRE:       'Cierre / portero',
};

export const DRAW_COLORS = [
  { id: 'white',  label: 'Blanco',   hex: '#ffffff' },
  { id: 'yellow', label: 'Amarillo', hex: '#facc15' },
  { id: 'red',    label: 'Rojo',     hex: '#ef4444' },
  { id: 'cyan',   label: 'Cian',     hex: '#38bdf8' },
  { id: 'lime',   label: 'Verde',    hex: '#a3e635' },
  { id: 'pink',   label: 'Rosa',     hex: '#ec4899' },
];

export const FORMATIONS = {
  '3-3': {
    id: '3-3',
    name: '3-3',
    color: '#d91b24',
    desc: 'Equilibrio clásico: 3 atrás + 3 arriba.',
    positions: [
      { slot: 'P',  x: 0.07, y: 0.50 },
      { slot: 'DI', x: 0.25, y: 0.20 },
      { slot: 'C',  x: 0.22, y: 0.50 },
      { slot: 'DD', x: 0.25, y: 0.80 },
      { slot: 'EI', x: 0.43, y: 0.22 },
      { slot: 'DC', x: 0.39, y: 0.50 },
      { slot: 'ED', x: 0.43, y: 0.78 },
    ],
  },
  '2-3-1': {
    id: '2-3-1',
    name: '2-3-1',
    color: '#0284c7',
    desc: 'Dominio interior y amplitud con 1 punta.',
    positions: [
      { slot: 'P',  x: 0.07, y: 0.50 },
      { slot: 'DI', x: 0.23, y: 0.31 },
      { slot: 'DD', x: 0.23, y: 0.69 },
      { slot: 'EI', x: 0.36, y: 0.17 },
      { slot: 'C',  x: 0.34, y: 0.50 },
      { slot: 'ED', x: 0.36, y: 0.83 },
      { slot: 'DC', x: 0.45, y: 0.50 },
    ],
  },
  '3-2-1': {
    id: '3-2-1',
    name: '3-2-1',
    color: '#059669',
    desc: 'Seguridad defensiva con doble interior.',
    positions: [
      { slot: 'P',  x: 0.07, y: 0.50 },
      { slot: 'DI', x: 0.22, y: 0.21 },
      { slot: 'C',  x: 0.20, y: 0.50 },
      { slot: 'DD', x: 0.22, y: 0.79 },
      { slot: 'EI', x: 0.35, y: 0.34 },
      { slot: 'ED', x: 0.35, y: 0.66 },
      { slot: 'DC', x: 0.45, y: 0.50 },
    ],
  },
  '3-1-2': {
    id: '3-1-2',
    name: '3-1-2',
    color: '#14b8a6',
    desc: 'Línea de 3 (DD, C, DI), pivote MC y dos extremos abiertos (ED, EI).',
    positions: [
      { slot: 'P',  x: 0.07, y: 0.50 },
      { slot: 'DI', x: 0.23, y: 0.20 },
      { slot: 'C',  x: 0.20, y: 0.50 },
      { slot: 'DD', x: 0.23, y: 0.80 },
      { slot: 'MC', x: 0.34, y: 0.50 },
      { slot: 'EI', x: 0.45, y: 0.24 },
      { slot: 'ED', x: 0.45, y: 0.76 },
    ],
  },
  '2-2-2': {
    id: '2-2-2',
    name: '2-2-2',
    color: '#f59e0b',
    desc: 'Presión alta y doble punta para remontar.',
    positions: [
      { slot: 'P',  x: 0.07, y: 0.50 },
      { slot: 'DI', x: 0.22, y: 0.32 },
      { slot: 'DD', x: 0.22, y: 0.68 },
      { slot: 'EI', x: 0.35, y: 0.26 },
      { slot: 'ED', x: 0.35, y: 0.74 },
      { slot: 'C',  x: 0.46, y: 0.35 },
      { slot: 'DC', x: 0.46, y: 0.65 },
    ],
  },
  '1-2-3': {
    id: '1-2-3',
    name: '1-2-3',
    color: '#a855f7',
    desc: 'Cierre fijo, doble apoyo y tridente ofensivo.',
    positions: [
      { slot: 'P',  x: 0.07, y: 0.50 },
      { slot: 'C',  x: 0.20, y: 0.50 },
      { slot: 'DI', x: 0.32, y: 0.30 },
      { slot: 'DD', x: 0.32, y: 0.70 },
      { slot: 'EI', x: 0.45, y: 0.18 },
      { slot: 'DC', x: 0.47, y: 0.50 },
      { slot: 'ED', x: 0.45, y: 0.82 },
    ],
  },
  '1-2-1-2': {
    id: '1-2-1-2',
    name: '1-2-1-2',
    color: '#ec4899',
    desc: 'Rombo escalonado: apoyo central C, base DD/DI, interior MC y puntas/bandas ED/EI.',
    positions: [
      { slot: 'P',  x: 0.07, y: 0.50 },
      { slot: 'C',  x: 0.19, y: 0.50 },
      { slot: 'DI', x: 0.28, y: 0.24 },
      { slot: 'DD', x: 0.28, y: 0.76 },
      { slot: 'MC', x: 0.37, y: 0.50 },
      { slot: 'EI', x: 0.46, y: 0.26 },
      { slot: 'ED', x: 0.46, y: 0.74 },
    ],
  },
};

export const RIVAL_FORMATION_IDS = ['3-3', '2-3-1', '3-2-1', '3-1-2', '2-2-2', '1-2-3', '1-2-1-2', 'free'];

export function buildRivalPositions(formationId = '2-3-1', flipped = false) {
  const base = FORMATIONS[formationId] || FORMATIONS['2-3-1'];
  const mirrorSlots = {
    P: 'P',
    DI: 'DD',
    DD: 'DI',
    C: 'C',
    BI: 'BD',
    BD: 'BI',
    MC: 'MC',
    EI: 'ED',
    ED: 'EI',
    DC: 'DC',
  };
  return base.positions.map((pos, idx) => {
    const x = flipped ? 1 - (0.52 - pos.x * 0.85) : 1 - pos.x;
    const y = flipped ? pos.y : 1 - pos.y;
    return {
      id: `riv_${idx + 1}`,
      team: 'away',
      slot: mirrorSlots[pos.slot] || pos.slot,
      name: '',
      x: Math.max(0.06, Math.min(0.95, x)),
      y: Math.max(0.08, Math.min(0.92, y)),
    };
  });
}

export const CHANGES_MODES = [
  { id: 'normativa', label: 'Normativa', desc: 'Descanso en partes previas y libres en última parte' },
  { id: 'libres',    label: 'Libres',    desc: 'Cambios inmediatos en vivo en todas las partes' },
  { id: 'ventana',   label: 'Ventana',   desc: 'Cambios agrupados por ventana / descanso + equilibrio final' },
];

export function buildSubWindowsForMode(changesMode = 'normativa', periodCount = 4) {
  const n = Math.max(1, Math.min(4, Math.round(Number(periodCount) || 4)));
  const mode = ['normativa', 'libres', 'ventana'].includes(changesMode) ? changesMode : 'normativa';
  return [1, 2, 3, 4].map((p) => {
    if (mode === 'libres') return `live_${p}`;
    if (mode === 'ventana') return `break_${p}`;
    // normativa: break in P1..P(N-1), live in P_N (and live in P1 if N=1)
    return p >= n ? `live_${p}` : `break_${p}`;
  });
}

export const MATCH_FORMAT_PRESETS = [
  {
    id: 'liga_f7',
    name: 'Liga F7',
    desc: '4 partes · 15 min · mín. 2p · cambios por normativa',
    periodCount: 4,
    periodsCount: 4,
    suggestedPeriodCounts: [4],
    periodDurationSec: 900,
    minPeriodsPerPlayer: 2,
    changesMode: 'normativa',
    blueCardLocksRest: true,
    strictNormative: true,
    testMode: false,
    subWindows: buildSubWindowsForMode('normativa', 4),
    blueCard: { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
  {
    id: 'torneo',
    name: 'Torneo',
    desc: '1–2 partes · mín. 0/1/2 · cambios libres/rápidos',
    periodCount: 2,
    periodsCount: 2,
    suggestedPeriodCounts: [1, 2],
    periodDurationSec: 720,
    minPeriodsPerPlayer: 1,
    changesMode: 'libres',
    blueCardLocksRest: true,
    strictNormative: true,
    testMode: false,
    subWindows: buildSubWindowsForMode('libres', 2),
    blueCard: { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
  {
    id: 'amistoso',
    name: 'Amistoso',
    desc: '1–4 partes · mín. flexible · sin penalizar NCR',
    periodCount: 2,
    periodsCount: 2,
    suggestedPeriodCounts: [1, 2, 3, 4],
    periodDurationSec: 900,
    minPeriodsPerPlayer: 0,
    changesMode: 'libres',
    blueCardLocksRest: false,
    strictNormative: false,
    testMode: false,
    subWindows: buildSubWindowsForMode('libres', 2),
    blueCard: { locksRestOfMatch: false, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
  {
    id: 'test',
    name: 'Test',
    desc: '1–4 partes · duración libre (s) · modo test',
    periodCount: 4,
    periodsCount: 4,
    suggestedPeriodCounts: [1, 2, 3, 4],
    periodDurationSec: 90,
    minPeriodsPerPlayer: 2,
    changesMode: 'normativa',
    blueCardLocksRest: true,
    strictNormative: true,
    testMode: true,
    subWindows: buildSubWindowsForMode('normativa', 4),
    blueCard: { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
];

export const COMPETITION_PROFILES = [
  ...MATCH_FORMAT_PRESETS,
  {
    id: 'custom',
    name: 'Personalizado',
    desc: 'Ajuste manual completo',
    periodCount: 4,
    periodsCount: 4,
    suggestedPeriodCounts: [1, 2, 3, 4],
    periodDurationSec: 900,
    minPeriodsPerPlayer: 2,
    changesMode: 'normativa',
    blueCardLocksRest: true,
    strictNormative: true,
    testMode: false,
    subWindows: buildSubWindowsForMode('normativa', 4),
    blueCard: { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
];

export const DEFAULT_LINEUP_WEIGHTS = {
  aptitude: 0.45,
  fairness: 0.35,
  traits: 0.20,
};

export function normalizePlayer(raw, teamId = DEFAULT_TEAM_ID) {
  const clamp5 = (v, fb = 3) => Math.max(1, Math.min(5, Math.round(Number(v) || fb)));
  const pPos = F7_POSITIONS.includes(raw?.primaryPos || raw?.primarySlot)
    ? (raw.primaryPos || raw.primarySlot)
    : 'C';
  // Conserva estrictamente el orden y todos los elementos válidos sin reemplazar unos por otros (D10)
  const sec = [];
  if (Array.isArray(raw?.secondaryPos)) {
    raw.secondaryPos.forEach((s) => {
      if (F7_POSITIONS.includes(s) && s !== pPos && !sec.includes(s)) {
        sec.push(s);
      }
    });
  }
  const t = raw?.traits || {};
  const skills = {
    ritmo: clamp5(raw?.skills?.ritmo ?? Math.round((t.velocidad || 6) / 2)),
    gol: clamp5(raw?.skills?.gol ?? Math.round((t.finalizacion || 6) / 2)),
    defensa: clamp5(raw?.skills?.defensa ?? Math.round((t.intensidad_def || 6) / 2)),
    pase: clamp5(raw?.skills?.pase ?? Math.round((t.salida || 6) / 2)),
    unoVsUno: clamp5(raw?.skills?.unoVsUno ?? Math.round(((t.velocidad || 6) + (t.vision || 6)) / 4)),
    balonParado: clamp5(raw?.skills?.balonParado ?? Math.round((t.balon_parado || 6) / 2)),
  };
  const dorsal = Number(raw?.dorsal ?? raw?.jersey ?? raw?.number) || 1;
  const available = raw?.available !== undefined
    ? Boolean(raw.available)
    : raw?.status !== 'injured' && raw?.status !== 'red_card' && raw?.status !== 'blue_card';
  const status = raw?.status || (available ? 'available' : 'injured');

  const aliases = Array.isArray(raw?.aliases)
    ? raw.aliases.map((a) => String(a || '').trim()).filter(Boolean)
    : typeof raw?.aliases === 'string'
      ? raw.aliases.split(',').map((a) => a.trim()).filter(Boolean)
      : [];

  const entity = {
    id: raw?.id || `p_${Math.random().toString(36).slice(2, 10)}`,
    name: String(raw?.name || 'Jugador').trim().slice(0, 24),
    fullName: String(raw?.fullName || '').trim().slice(0, 64),
    aliases,
    dorsal,
    number: dorsal,
    available,
    status,
    userEdited: Boolean(raw?.userEdited),
    primaryPos: pPos,
    primarySlot: pPos,
    secondaryPos: sec,
    isGK: pPos === 'P',
    skills,
    traits: {
      finalizacion: skills.gol * 2,
      balon_parado: skills.balonParado * 2,
      intensidad_def: skills.defensa * 2,
      salida: skills.pase * 2,
      velocidad: skills.ritmo * 2,
      juego_aereo: t.juego_aereo || 6,
      vision: Math.max(4, Math.min(10, Math.round((skills.pase + skills.unoVsUno)))),
    },
  };
  if (raw?.jersey !== undefined) {
    entity.jersey = Number(raw.jersey) || dorsal;
  }

  return stampEntity(entity, raw?.team_id || teamId);
}

export function buildMatrixFromPlayers(players, existingMatrix = {}) {
  const matrix = {};
  (players || []).forEach((p) => {
    const prev = existingMatrix?.[p.id] || {};
    const secList = Array.isArray(p.secondaryPos) ? p.secondaryPos : [];
    const row = {};
    F7_POSITIONS.forEach((pos) => {
      if (prev[pos] !== undefined) {
        row[pos] = Number(prev[pos]) || 5;
      } else if (pos === p.primaryPos) {
        row[pos] = 10;
      } else {
        const secIdx = secList.indexOf(pos);
        if (secIdx >= 0) {
          row[pos] = Math.max(6, 8 - Math.min(2, secIdx));
        } else {
          row[pos] = p.primaryPos === 'P' ? 2 : 4;
        }
      }
    });
    matrix[p.id] = row;
  });
  return matrix;
}

export function createSeedPlayers(teamId = DEFAULT_TEAM_ID) {
  const raw = [
    {
      id: 'p_pepe',
      name: 'Christian',
      fullName: 'Christian Magalhaes de Oliveira',
      dorsal: 3,
      primaryPos: 'ED',
      secondaryPos: ['DD'],
      aliases: ['pepe', 'cristian'],
      skills: { ritmo: 5, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 },
    },
    {
      id: 'p_mael',
      name: 'Mael',
      fullName: 'Mael Caballero Perez',
      dorsal: 4,
      primaryPos: 'DD',
      secondaryPos: ['ED', 'C'],
      aliases: [],
      skills: { ritmo: 4, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 },
    },
    {
      id: 'p_montes',
      name: 'Montes',
      fullName: 'Hugo Montes Bello',
      dorsal: 5,
      primaryPos: 'ED',
      secondaryPos: ['EI', 'DC'],
      aliases: ['hugo montes'],
      skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 },
    },
    {
      id: 'p_enzo',
      name: 'Enzo',
      fullName: 'Enzo López Canet',
      dorsal: 7,
      primaryPos: 'ED',
      secondaryPos: ['EI', 'DC'],
      aliases: [],
      skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 4 },
    },
    {
      id: 'p_fructu',
      name: 'Fructu',
      fullName: 'Hugo Fructuoso Castro',
      dorsal: 9,
      primaryPos: 'DI',
      secondaryPos: ['DD', 'C'],
      aliases: ['hugo fructuoso'],
      skills: { ritmo: 4, gol: 2, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 3 },
    },
    {
      id: 'p_jairo',
      name: 'Jairo',
      fullName: 'Jairo Tomás Alarcón',
      dorsal: 10,
      primaryPos: 'EI',
      secondaryPos: ['DC', 'ED'],
      aliases: [],
      skills: { ritmo: 5, gol: 4, defensa: 3, pase: 4, unoVsUno: 5, balonParado: 5 },
    },
    {
      id: 'p_nelson',
      name: 'Nelson',
      fullName: 'Nelson Matala Boleka',
      dorsal: 11,
      primaryPos: 'C',
      secondaryPos: ['DC', 'EI'],
      aliases: [],
      skills: { ritmo: 3, gol: 3, defensa: 4, pase: 5, unoVsUno: 4, balonParado: 4 },
    },
    {
      id: 'p_luc',
      name: 'Luc',
      fullName: 'Luc Alfred Sprey Martin',
      dorsal: 14,
      primaryPos: 'DC',
      secondaryPos: ['EI', 'ED'],
      aliases: [],
      skills: { ritmo: 4, gol: 5, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 },
    },
    {
      id: 'p_dani',
      name: 'Dani',
      fullName: 'Daniel Sánchez Vilches',
      dorsal: 18,
      primaryPos: 'DI',
      secondaryPos: ['EI', 'C'],
      aliases: ['daniel'],
      skills: { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 },
    },
    {
      id: 'p_akon',
      name: 'Akon',
      fullName: 'Akon Otoniel Bello Rodríguez',
      dorsal: 25,
      primaryPos: 'P',
      secondaryPos: [],
      aliases: ['otoniel'],
      skills: { ritmo: 3, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 3 },
    },
  ];

  const players = raw.map((p) => normalizePlayer({ ...p, available: true, status: 'available', userEdited: false }, teamId));
  const matrix = buildMatrixFromPlayers(players, {});

  return { players, matrix };
}

export const TEAM_COLOR_PRESETS = [
  '#d91b24',
  '#0284c7',
  '#15803d',
  '#eab308',
  '#7c3aed',
  '#ea580c',
  '#0f766e',
  '#1e293b',
];

export const DEFAULT_SEED_TEAM_META = {
  id: DEFAULT_TEAM_ID,
  name: 'Terrassa FC S12C',
  shortName: 'TERRASSA',
  season: 'T26-27',
  category: 'S12 F7',
  color: '#d91b24',
  defaultFormation: '3-3',
};

export function normalizeTeam(raw = {}) {
  const id = String(raw?.id || raw?.team_id || `team_${uuidv4().slice(0, 8)}`).trim();
  const name = String(raw?.name || 'Nuevo Equipo').trim().slice(0, 48) || 'Nuevo Equipo';
  const shortName = String(raw?.shortName || name.split(/\s+/)[0] || 'EQUIPO')
    .trim()
    .toUpperCase()
    .slice(0, 14) || 'EQUIPO';
  const season = String(raw?.season || 'T26-27').trim().slice(0, 16) || 'T26-27';
  const category = String(raw?.category || 'F7').trim().slice(0, 24) || 'F7';
  const color = /^#[0-9a-fA-F]{3,8}$/.test(String(raw?.color || '').trim())
    ? String(raw.color).trim()
    : '#d91b24';
  const defaultFormation = FORMATIONS[raw?.defaultFormation] ? raw.defaultFormation : '3-3';
  const players = Array.isArray(raw?.players)
    ? raw.players.map((p) => normalizePlayer(p, id))
    : [];
  const created_at = raw?.created_at || nowIso();

  return stampEntity(
    {
      id,
      team_id: id,
      name,
      shortName,
      season,
      category,
      color,
      defaultFormation,
      players,
      created_at,
    },
    id
  );
}

/**
 * Siembra oficial del equipo base Terrassa FC S12C (T26-27) con sus 10 jugadores,
 * alias (incl. pepe/cristian), posiciones principales, secundarias ordenadas y habilidades 1–5.
 */
export function createSeedTeam(teamId = DEFAULT_TEAM_ID, existingPlayers = null) {
  const players =
    Array.isArray(existingPlayers) && existingPlayers.length > 0
      ? existingPlayers.map((p) => normalizePlayer(p, teamId))
      : createSeedPlayers(teamId).players;

  return normalizeTeam({
    ...DEFAULT_SEED_TEAM_META,
    id: teamId,
    team_id: teamId,
    players,
  });
}

export function createBlankTeamDraft() {
  const id = `team_${uuidv4().slice(0, 8)}`;
  const starterSlots = [
    { dorsal: 1, name: 'Portero', primaryPos: 'P', secondaryPos: [] },
    { dorsal: 2, name: 'Defensa 1', primaryPos: 'DD', secondaryPos: ['C'] },
    { dorsal: 3, name: 'Defensa 2', primaryPos: 'DI', secondaryPos: ['C'] },
    { dorsal: 4, name: 'Central', primaryPos: 'C', secondaryPos: ['MC'] },
    { dorsal: 7, name: 'Extremo D', primaryPos: 'ED', secondaryPos: ['DC'] },
    { dorsal: 10, name: 'Extremo I', primaryPos: 'EI', secondaryPos: ['DC'] },
    { dorsal: 9, name: 'Delantero', primaryPos: 'DC', secondaryPos: ['ED', 'EI'] },
  ];
  return normalizeTeam({
    id,
    name: '',
    shortName: '',
    season: 'T26-27',
    category: 'F7',
    color: '#0284c7',
    defaultFormation: '3-3',
    players: starterSlots.map((s) =>
      normalizePlayer(
        {
          id: `p_${uuidv4().slice(0, 8)}`,
          name: s.name,
          fullName: '',
          dorsal: s.dorsal,
          primaryPos: s.primaryPos,
          secondaryPos: s.secondaryPos,
          aliases: [],
          skills: { ritmo: 3, gol: 3, defensa: 3, pase: 3, unoVsUno: 3, balonParado: 3 },
          available: true,
          status: 'available',
          userEdited: true,
        },
        id
      )
    ),
  });
}

function cleanLookupKey(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function sameSkills(a = {}, b = {}) {
  return (
    Number(a.ritmo) === Number(b.ritmo) &&
    Number(a.gol) === Number(b.gol) &&
    Number(a.defensa) === Number(b.defensa) &&
    Number(a.pase) === Number(b.pase) &&
    Number(a.unoVsUno) === Number(b.unoVsUno) &&
    Number(a.balonParado) === Number(b.balonParado)
  );
}

function samePosOrder(a = [], b = []) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((v, idx) => v === b[idx]);
}

/**
 * Perfiles tácticos oficiales Terrassa FC S12C (independientes del dorsal).
 * Orden exacto de `secondaryPos[]` y `skills` 1–5.
 */
export const OFFICIAL_PLAYER_PROFILES = [
  {
    id: 'p_pepe',
    matchKeys: ['pepe', 'christian', 'cristian', 'christian magalhaes de oliveira'],
    primaryPos: 'ED',
    secondaryPos: ['DD'],
    skills: { ritmo: 5, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 },
  },
  {
    id: 'p_mael',
    matchKeys: ['mael', 'mael caballero perez'],
    primaryPos: 'DD',
    secondaryPos: ['ED', 'C'],
    skills: { ritmo: 4, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 },
  },
  {
    id: 'p_montes',
    matchKeys: ['montes', 'hugo montes', 'hugo montes bello'],
    primaryPos: 'ED',
    secondaryPos: ['EI', 'DC'],
    skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 },
  },
  {
    id: 'p_enzo',
    matchKeys: ['enzo', 'enzo lopez canet'],
    primaryPos: 'ED',
    secondaryPos: ['EI', 'DC'],
    skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 4 },
  },
  {
    id: 'p_fructu',
    matchKeys: ['fructu', 'hugo fructuoso', 'hugo fructuoso castro'],
    primaryPos: 'DI',
    secondaryPos: ['DD', 'C'],
    skills: { ritmo: 4, gol: 2, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 3 },
  },
  {
    id: 'p_jairo',
    matchKeys: ['jairo', 'jairo tomas alarcon'],
    primaryPos: 'EI',
    secondaryPos: ['DC', 'ED'],
    skills: { ritmo: 5, gol: 4, defensa: 3, pase: 4, unoVsUno: 5, balonParado: 5 },
  },
  {
    id: 'p_nelson',
    matchKeys: ['nelson', 'nelson matala boleka'],
    primaryPos: 'C',
    secondaryPos: ['DC', 'EI'],
    skills: { ritmo: 3, gol: 3, defensa: 4, pase: 5, unoVsUno: 4, balonParado: 4 },
  },
  {
    id: 'p_luc',
    matchKeys: ['luc', 'luc alfred sprey martin'],
    primaryPos: 'DC',
    secondaryPos: ['EI', 'ED'],
    skills: { ritmo: 4, gol: 5, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 },
  },
  {
    id: 'p_dani',
    matchKeys: ['dani', 'daniel', 'daniel sanchez vilches'],
    primaryPos: 'DI',
    secondaryPos: ['EI', 'C'],
    skills: { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 },
  },
  {
    id: 'p_akon',
    matchKeys: ['akon', 'otoniel', 'akon otoniel bello rodriguez'],
    primaryPos: 'P',
    secondaryPos: [],
    skills: { ritmo: 3, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 3 },
  },
];

const OFFICIAL_PROFILE_BY_ID = new Map(OFFICIAL_PLAYER_PROFILES.map((pr) => [pr.id, pr]));

/**
 * Encuentra el perfil oficial correspondiente a un jugador por `id`, `name`, `fullName` o `aliases`
 * (ignorando completamente su dorsal/jersey).
 */
export function findOfficialProfileForPlayer(player) {
  if (!player) return null;
  if (player.id && OFFICIAL_PROFILE_BY_ID.has(player.id)) {
    return OFFICIAL_PROFILE_BY_ID.get(player.id);
  }
  const candidates = new Set();
  if (player.name) candidates.add(cleanLookupKey(player.name));
  if (player.fullName) candidates.add(cleanLookupKey(player.fullName));
  if (Array.isArray(player.aliases)) {
    player.aliases.forEach((a) => {
      const ca = cleanLookupKey(a);
      if (ca) candidates.add(ca);
    });
  }
  if (!candidates.size) return null;
  return (
    OFFICIAL_PLAYER_PROFILES.find((pr) =>
      pr.matchKeys.some((k) => candidates.has(k))
    ) || null
  );
}

/**
 * Aplica los perfiles oficiales (`primaryPos`, `secondaryPos` en orden exacto y `skills` 1–5)
 * sobre una lista existente de jugadores **sin pisar** `jersey`/`dorsal`/`number`, `name`, `aliases`,
 * `available` ni `status`. Nunca hace shallow-merge de `skills`, `secondaryPos` ni `traits`.
 */
export function applyOfficialProfilesPreservingDorsals(savedPlayers = [], { teamId = DEFAULT_TEAM_ID } = {}) {
  const list = Array.isArray(savedPlayers) ? savedPlayers : [];
  const updatedIds = [];

  const nextPlayers = list.map((raw) => {
    const p = normalizePlayer(raw, teamId);
    const profile = findOfficialProfileForPlayer(p);
    if (!profile) return p;

    updatedIds.push(p.id);
    const preservedDorsal = Number(raw?.dorsal ?? raw?.jersey ?? raw?.number ?? p.dorsal) || p.dorsal;
    const preservedAliases = Array.isArray(raw?.aliases)
      ? raw.aliases.map((a) => String(a || '').trim()).filter(Boolean)
      : [...(p.aliases || [])];

    const replacement = {
      id: p.id,
      team_id: p.team_id || teamId,
      name: p.name,
      fullName: p.fullName,
      dorsal: preservedDorsal,
      number: preservedDorsal,
      aliases: preservedAliases,
      available: p.available,
      status: p.status,
      primaryPos: profile.primaryPos,
      primarySlot: profile.primaryPos,
      secondaryPos: [...profile.secondaryPos],
      skills: { ...profile.skills },
      traits: undefined,
      userEdited: false,
    };
    if (raw?.jersey !== undefined) {
      replacement.jersey = Number(raw.jersey) || preservedDorsal;
    }

    return normalizePlayer(replacement, teamId);
  });

  return {
    players: nextPlayers,
    updatedCount: updatedIds.length,
    updatedIds,
  };
}

// Huellas exactas de semillas anteriores (v2.0–v2.20, v2.21 y el Dani desincronizado) para migrar solo registros no editados
const LEGACY_SEED_SNAPSHOTS = {
  p_akon: [
    { dorsal: 1, primaryPos: 'P', skills: { ritmo: 3, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 3 } },
    { dorsal: 25, primaryPos: 'P', skills: { ritmo: 3, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 3 } },
  ],
  p_pepe: [
    { dorsal: 4, primaryPos: 'C', skills: { ritmo: 3, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 } },
    { dorsal: 3, primaryPos: 'DD', skills: { ritmo: 3, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 } },
  ],
  p_dani: [
    { dorsal: 3, primaryPos: 'DI', skills: { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 } },
    { dorsal: 18, primaryPos: 'DI', skills: { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 } },
  ],
  p_mael: [
    { dorsal: 2, primaryPos: 'DD', skills: { ritmo: 4, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 } },
    { dorsal: 4, primaryPos: 'DD', skills: { ritmo: 4, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 } },
  ],
  p_luc: [
    { dorsal: 9, primaryPos: 'DC', skills: { ritmo: 4, gol: 5, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 } },
    { dorsal: 14, primaryPos: 'DC', skills: { ritmo: 4, gol: 5, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 } },
  ],
  p_jairo: [
    { dorsal: 11, primaryPos: 'EI', skills: { ritmo: 5, gol: 4, defensa: 3, pase: 4, unoVsUno: 5, balonParado: 5 } },
    { dorsal: 10, primaryPos: 'DC', skills: { ritmo: 5, gol: 4, defensa: 3, pase: 4, unoVsUno: 5, balonParado: 5 } },
  ],
  p_enzo: [
    { dorsal: 7, primaryPos: 'ED', skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 4 } },
    { dorsal: 7, primaryPos: 'BD', skills: { ritmo: 5, gol: 4, defensa: 3, pase: 4, unoVsUno: 4, balonParado: 4 } },
  ],
  p_nelson: [
    { dorsal: 10, primaryPos: 'C', skills: { ritmo: 3, gol: 3, defensa: 4, pase: 5, unoVsUno: 4, balonParado: 4 } },
    { dorsal: 11, primaryPos: 'DC', skills: { ritmo: 4, gol: 4, defensa: 3, pase: 4, unoVsUno: 4, balonParado: 4 } },
  ],
  p_fructu: [
    { dorsal: 6, primaryPos: 'DI', skills: { ritmo: 4, gol: 2, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 3 } },
    { dorsal: 9, primaryPos: 'EI', skills: { ritmo: 4, gol: 4, defensa: 3, pase: 4, unoVsUno: 4, balonParado: 3 } },
  ],
  p_montes: [
    { dorsal: 8, primaryPos: 'ED', skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 } },
    { dorsal: 5, primaryPos: 'MC', skills: { ritmo: 4, gol: 4, defensa: 3, pase: 5, unoVsUno: 4, balonParado: 4 } },
  ],
};

export function isDesyncedLegacyDani(player) {
  if (!player) return false;
  const cleanName = cleanLookupKey(player.name);
  const isDani = player.id === 'p_dani' || cleanName === 'dani' || cleanName === 'daniel';
  if (!isDani) return false;
  const sk = player.skills || {};
  return (
    Number(sk.ritmo) === 3 &&
    Number(sk.gol) === 2 &&
    Number(sk.unoVsUno) === 4 &&
    Number(sk.balonParado) === 3
  );
}

/**
 * Devuelve:
 *  - 'full': coincide con una semilla antigua completa (incluido dorsal antiguo)
 *  - 'profile_only': coincide con skills/posiciones de una semilla anterior pero el entrenador ya tenía dorsal personalizado
 *  - null: registro personalizado/editado manualmente -> no tocar en silencio
 */
function classifyLegacySeedMatch(player, officialTarget) {
  if (!player || player.userEdited === true) return null;
  if (isDesyncedLegacyDani(player)) {
    const dorsal = Number(player.dorsal ?? player.jersey ?? player.number);
    return dorsal === 3 || dorsal === 18 ? 'full' : 'profile_only';
  }
  const profileId = officialTarget?.id || player.id;
  const snaps = LEGACY_SEED_SNAPSHOTS[profileId];
  if (!snaps) return null;
  const dorsal = Number(player.dorsal ?? player.jersey ?? player.number);
  const pPos = player.primaryPos || player.primarySlot;
  const fullMatch = snaps.some((s) => s.dorsal === dorsal && s.primaryPos === pPos && sameSkills(player.skills, s.skills));
  if (fullMatch) return 'full';

  // También detecta semillas previas cuyo dorsal ya fue ajustado por el entrenador pero conservan primaryPos+skills viejos
  const profileOnlyMatch = snaps.some((s) => s.primaryPos === pPos && sameSkills(player.skills, s.skills));
  if (profileOnlyMatch) {
    const alreadyExactOfficial =
      officialTarget &&
      pPos === officialTarget.primaryPos &&
      samePosOrder(player.secondaryPos, officialTarget.secondaryPos) &&
      sameSkills(player.skills, officialTarget.skills);
    return alreadyExactOfficial ? null : 'profile_only';
  }
  return null;
}

/**
 * Migración segura y no destructiva de `IndexedDB → players`:
 *  - Reemplaza en profundidad (`primaryPos`, `secondaryPos` en orden exacto, `skills` y `traits` recalculados)
 *    sin hacer shallow-merge que arrastre `skills` o `secondaryPos` viejos de semillas anteriores.
 *  - Si el jugador tenía un dorsal personalizado pero perfil de semilla antigua, actualiza el perfil respetando su dorsal y alias.
 *  - Conserva intactas las ediciones manuales (`userEdited: true` o valores personalizados) y jugadores añadidos.
 */
export function migrateLegacySeedPlayers(savedPlayers = [], { currentVersion = null, teamId = DEFAULT_TEAM_ID } = {}) {
  const rawList = Array.isArray(savedPlayers) ? savedPlayers : [];
  const list = rawList.map((p) => normalizePlayer(p, teamId));
  if (!list.length) {
    return { players: [], migrated: false, migratedIds: [] };
  }

  const official = createSeedPlayers(teamId).players;
  const officialById = new Map(official.map((p) => [p.id, p]));
  const alreadyLatest = currentVersion === OFFICIAL_SQUAD_VERSION;
  const migratedIds = [];

  const nextPlayers = list.map((p, idx) => {
    const raw = rawList[idx];
    const matchedProfile = findOfficialProfileForPlayer(p);
    const target =
      officialById.get(p.id) ||
      (matchedProfile ? officialById.get(matchedProfile.id) : null) ||
      (isDesyncedLegacyDani(p) ? officialById.get('p_dani') : null);
    if (!target) return p;

    const matchKind = alreadyLatest
      ? (!p.userEdited && isDesyncedLegacyDani(p) ? 'full' : null)
      : classifyLegacySeedMatch(p, target);

    if (!matchKind) return p;

    migratedIds.push(p.id);

    if (matchKind === 'profile_only') {
      const preservedDorsal = Number(raw?.dorsal ?? raw?.jersey ?? raw?.number ?? p.dorsal) || p.dorsal;
      const preservedAliases = Array.isArray(raw?.aliases)
        ? raw.aliases.map((a) => String(a || '').trim()).filter(Boolean)
        : [...(p.aliases || [])];
      const replacement = {
        id: p.id,
        team_id: p.team_id || teamId,
        name: p.name,
        fullName: p.fullName || target.fullName,
        dorsal: preservedDorsal,
        number: preservedDorsal,
        aliases: preservedAliases,
        available: p.available,
        status: p.status,
        primaryPos: target.primaryPos,
        primarySlot: target.primaryPos,
        secondaryPos: [...target.secondaryPos],
        skills: { ...target.skills },
        traits: undefined,
        userEdited: false,
      };
      if (raw?.jersey !== undefined) {
        replacement.jersey = Number(raw.jersey) || preservedDorsal;
      }
      return normalizePlayer(replacement, teamId);
    }

    const mergedAliases = [...new Set([...(target.aliases || []), ...(p.aliases || [])])];
    return normalizePlayer(
      {
        id: p.id,
        team_id: p.team_id || teamId,
        name: target.name,
        fullName: target.fullName,
        dorsal: target.dorsal,
        number: target.dorsal,
        available: p.available,
        status: p.status,
        aliases: mergedAliases,
        primaryPos: target.primaryPos,
        primarySlot: target.primaryPos,
        secondaryPos: [...target.secondaryPos],
        skills: { ...target.skills },
        traits: undefined,
        userEdited: false,
      },
      teamId
    );
  });

  return {
    players: nextPlayers,
    migrated: migratedIds.length > 0,
    migratedIds,
  };
}
