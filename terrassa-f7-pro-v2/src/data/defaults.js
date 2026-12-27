/**
 * Datos semilla y catálogos puros de Terrassa F7 Pro v2.
 * Todas las coordenadas están normalizadas en (0..1, 0..1):
 *   x: 0 (portería propia) → 1 (portería rival)
 *   y: 0 (banda izquierda) → 1 (banda derecha)
 */

import { DEFAULT_TEAM_ID, stampEntity } from '../utils/ids.js';

export const APP_VERSION = 'v2.2';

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

export const RIVAL_THREAT_TAGS = ['Velocidad', 'Gol', '1v1', 'Balón parado'];

export const PLAYER_STATUS_META = {
  available: { label: 'Disponible',   short: 'OK',   color: '#10b981' },
  benched:   { label: 'Banquillo',    short: 'BAN',  color: '#94a3b8' },
  injured:   { label: 'Lesionado',    short: 'LES',  color: '#f97316' },
  blue_card: { label: 'Tarjeta azul', short: 'AZUL', color: '#38bdf8' },
  red_card:  { label: 'Tarjeta roja', short: 'ROJA', color: '#ef4444' },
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
};

export const RIVAL_FORMATION_IDS = ['3-3', '2-3-1', '3-2-1', '2-2-2', '1-2-3', 'free'];

export function buildRivalPositions(formationId = '2-3-1', flipped = false) {
  const base = FORMATIONS[formationId] || FORMATIONS['2-3-1'];
  const mirrorSlots = { P: 'P', DI: 'DD', DD: 'DI', C: 'C', EI: 'ED', ED: 'EI', DC: 'DC' };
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

export const COMPETITION_PROFILES = [
  {
    id: 'liga_f7',
    name: 'Liga F7',
    periodsCount: 4,
    minPeriodsPerPlayer: 2,
    subWindows: ['break_1', 'break_2', 'break_3', 'live_4'],
    blueCard: { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
  {
    id: 'torneo',
    name: 'Torneo',
    periodsCount: 4,
    minPeriodsPerPlayer: 1,
    subWindows: ['break_1', 'break_2', 'break_3', 'live_4'],
    blueCard: { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
  {
    id: 'amistoso',
    name: 'Amistoso',
    periodsCount: 4,
    minPeriodsPerPlayer: 1,
    subWindows: ['live_1', 'live_2', 'live_3', 'live_4'],
    blueCard: { locksRestOfMatch: false, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
  {
    id: 'custom',
    name: 'Personalizado',
    periodsCount: 4,
    minPeriodsPerPlayer: 2,
    subWindows: ['break_1', 'break_2', 'break_3', 'live_4'],
    blueCard: { locksRestOfMatch: true, allowsReplacement: true, countsAsPlayedCurrent: true },
  },
];

export const DEFAULT_LINEUP_WEIGHTS = {
  aptitude: 0.45,
  fairness: 0.35,
  traits: 0.20,
};

export function createSeedPlayers(teamId = DEFAULT_TEAM_ID) {
  const raw = [
    {
      id: 'p_akon', name: 'Akon', number: 1, primarySlot: 'P', isGK: true,
      traits: { finalizacion: 2, balon_parado: 5, intensidad_def: 7, salida: 8, velocidad: 6, juego_aereo: 8, vision: 7 },
      apt: { P: 10, DI: 2, C: 3, DD: 2, EI: 2, ED: 2, DC: 1 },
    },
    {
      id: 'p_pepe', name: 'Pepe', number: 4, primarySlot: 'C', isGK: false,
      traits: { finalizacion: 4, balon_parado: 6, intensidad_def: 9, salida: 8, velocidad: 6, juego_aereo: 9, vision: 7 },
      apt: { P: 3, DI: 7, C: 10, DD: 7, EI: 4, ED: 4, DC: 4 },
    },
    {
      id: 'p_dani', name: 'Dani', number: 3, primarySlot: 'DI', isGK: false,
      traits: { finalizacion: 5, balon_parado: 8, intensidad_def: 8, salida: 8, velocidad: 8, juego_aereo: 6, vision: 8 },
      apt: { P: 1, DI: 10, C: 6, DD: 6, EI: 8, ED: 5, DC: 4 },
    },
    {
      id: 'p_mael', name: 'Mael', number: 2, primarySlot: 'DD', isGK: false,
      traits: { finalizacion: 5, balon_parado: 5, intensidad_def: 9, salida: 7, velocidad: 8, juego_aereo: 7, vision: 6 },
      apt: { P: 1, DI: 6, C: 7, DD: 10, EI: 5, ED: 7, DC: 4 },
    },
    {
      id: 'p_luc', name: 'Luc', number: 9, primarySlot: 'DC', isGK: false,
      traits: { finalizacion: 9, balon_parado: 6, intensidad_def: 6, salida: 7, velocidad: 7, juego_aereo: 9, vision: 8 },
      apt: { P: 1, DI: 3, C: 6, DD: 3, EI: 7, ED: 7, DC: 10 },
    },
    {
      id: 'p_jairo', name: 'Jairo', number: 11, primarySlot: 'EI', isGK: false,
      traits: { finalizacion: 9, balon_parado: 9, intensidad_def: 7, salida: 8, velocidad: 9, juego_aereo: 6, vision: 8 },
      apt: { P: 1, DI: 5, C: 4, DD: 4, EI: 10, ED: 8, DC: 9 },
    },
    {
      id: 'p_enzo', name: 'Enzo', number: 7, primarySlot: 'ED', isGK: false,
      traits: { finalizacion: 8, balon_parado: 7, intensidad_def: 7, salida: 7, velocidad: 9, juego_aereo: 6, vision: 7 },
      apt: { P: 1, DI: 4, C: 4, DD: 6, EI: 8, ED: 10, DC: 8 },
    },
    {
      id: 'p_nelson', name: 'Nelson', number: 10, primarySlot: 'C', isGK: false,
      traits: { finalizacion: 7, balon_parado: 8, intensidad_def: 7, salida: 9, velocidad: 6, juego_aereo: 7, vision: 9 },
      apt: { P: 2, DI: 6, C: 9, DD: 6, EI: 7, ED: 7, DC: 7 },
    },
    {
      id: 'p_fructu', name: 'Fructu', number: 6, primarySlot: 'DI', isGK: false,
      traits: { finalizacion: 5, balon_parado: 6, intensidad_def: 8, salida: 7, velocidad: 7, juego_aereo: 7, vision: 6 },
      apt: { P: 2, DI: 9, C: 7, DD: 8, EI: 6, ED: 5, DC: 4 },
    },
    {
      id: 'p_montes', name: 'Montes', number: 8, primarySlot: 'ED', isGK: false,
      traits: { finalizacion: 8, balon_parado: 7, intensidad_def: 6, salida: 7, velocidad: 9, juego_aereo: 5, vision: 7 },
      apt: { P: 1, DI: 4, C: 5, DD: 5, EI: 9, ED: 9, DC: 8 },
    },
  ];

  const players = raw.map((p) =>
    stampEntity(
      {
        id: p.id,
        name: p.name,
        number: p.number,
        primarySlot: p.primarySlot,
        isGK: p.isGK,
        status: 'available', // 'available' | 'benched' | 'injured' | 'blue_card' | 'red_card'
        traits: p.traits,
      },
      teamId
    )
  );

  const matrix = {};
  raw.forEach((p) => {
    matrix[p.id] = { ...p.apt };
  });

  return { players, matrix };
}
