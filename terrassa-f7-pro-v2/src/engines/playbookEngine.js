/**
 * Biblioteca contextual de jugadas (ABP, secuencias multi-paso y estrategias).
 * Guarda posiciones normalizadas (0..1) + requisitos de rol/rasgo.
 * `resolvePlayToLineup()` adapta la jugada en 1 toque a los 7 jugadores
 * que están en el campo en ese momento (ideal para briefing de descanso).
 */

import { DEFAULT_TEAM_ID, stampEntity, uuidv4 } from '../utils/ids.js';

const ROLE_TRAIT_WEIGHTS = {
  CIERRE:       { juego_aereo: 0.4, salida: 0.35, vision: 0.25 },
  COBERTURA:    { intensidad_def: 0.45, velocidad: 0.3, juego_aereo: 0.25 },
  LANZADOR_ABP: { balon_parado: 0.65, vision: 0.25, salida: 0.1 },
  REMATE_1P:    { finalizacion: 0.45, juego_aereo: 0.35, velocidad: 0.2 },
  REMATE_2P:    { finalizacion: 0.4, juego_aereo: 0.4, intensidad_def: 0.2 },
  BLOQUEO:      { juego_aereo: 0.4, intensidad_def: 0.4, finalizacion: 0.2 },
  APOYO_CORTO:  { salida: 0.45, vision: 0.35, velocidad: 0.2 },
  RECHACE:      { finalizacion: 0.35, salida: 0.3, vision: 0.35 },
  SALIDA_BASE:  { salida: 0.5, vision: 0.3, intensidad_def: 0.2 },
  RUPTURA:      { velocidad: 0.55, finalizacion: 0.3, vision: 0.15 },
};

function scoreForRole(player, role) {
  if (!player) return 0;
  if (role === 'CIERRE' && player.isGK) return 100;
  if (role !== 'CIERRE' && player.isGK) return -20;
  const weights = ROLE_TRAIT_WEIGHTS[role] || ROLE_TRAIT_WEIGHTS.APOYO_CORTO;
  let score = 0;
  Object.entries(weights).forEach(([trait, w]) => {
    score += (Number(player.traits?.[trait]) || 5) * w;
  });
  return score;
}

/**
 * Resuelve una jugada a los 7 titulares activos en ese momento.
 */
export function resolvePlayToLineup(play, activeStarters, players, matrix = {}) {
  const step = play?.steps?.[0] || play;
  const roleDefs = step?.roles || [];
  const starterPlayers = (activeStarters || [])
    .map((id) => players.find((p) => p.id === id))
    .filter(Boolean);

  const usedIds = new Set();
  const assignments = [];
  const homeTokens = [];

  // Assign GK/CIERRE first so keeper stays in goal
  const orderedRoles = [...roleDefs].sort((a, b) => (a.role === 'CIERRE' ? -1 : b.role === 'CIERRE' ? 1 : 0));

  orderedRoles.forEach((def, idx) => {
    const candidates = starterPlayers
      .filter((p) => !usedIds.has(p.id))
      .map((p) => ({
        player: p,
        score: scoreForRole(p, def.role) + ((matrix?.[p.id]?.[def.slot] || 5) * 0.2),
      }))
      .sort((a, b) => b.score - a.score);

    const chosen = candidates[0]?.player || null;
    if (chosen) usedIds.add(chosen.id);

    assignments.push({
      role: def.role,
      slot: def.slot || chosen?.primarySlot || 'C',
      playerId: chosen?.id || null,
      playerName: chosen?.name || 'Libre',
      x: def.x,
      y: def.y,
    });

    homeTokens.push({
      id: `home_${def.slot || idx}_${idx}`,
      team: 'home',
      slot: def.slot || chosen?.primarySlot || 'J',
      playRole: def.role,
      playerId: chosen?.id || null,
      x: def.x,
      y: def.y,
    });
  });

  const drawings = (step?.vectors || []).map((v) => ({
    id: uuidv4(),
    team_id: play.team_id || DEFAULT_TEAM_ID,
    updated_at: new Date().toISOString(),
    type: v.type || 'curve',
    start: { ...v.start },
    control: v.control ? { ...v.control } : null,
    end: { ...v.end },
    color: v.color || '#facc15',
    width: v.width || 3.2,
    dash: v.type === 'dashed' || Boolean(v.dash),
    arrowHead: v.arrowHead !== false,
  }));

  return {
    assignments,
    homeTokens,
    awayTokens: (step?.awayTokens || []).map((a, idx) => ({
      id: `riv_${idx + 1}`,
      team: 'away',
      slot: a.slot || 'R',
      name: '',
      x: a.x,
      y: a.y,
    })),
    ball: step?.ball ? { ...step.ball } : { x: 0.5, y: 0.5 },
    drawings,
    summary: assignments
      .filter((a) => a.role !== 'CIERRE')
      .map((a) => `${a.role}: ${a.playerName}`)
      .join(' · '),
  };
}

export function createSeedPlaybook(teamId = DEFAULT_TEAM_ID) {
  return [
    stampEntity(
      {
        id: 'play_abp_cor_01',
        code: 'ABP-COR-01-CORTO',
        title: 'Córner corto 2×1 + centro tenso',
        phase: 'ABP',
        sub: 'COR-OF',
        favorite: true,
        tags: ['1-2-3-1', 'PARTIDO'],
        notes: 'Atrae dos marcas al corto. Si no sale pared, centro rápido al primer palo.',
        steps: [
          {
            label: 'Saque corto',
            ball: { x: 0.96, y: 0.06 },
            roles: [
              { role: 'CIERRE',       slot: 'P',  x: 0.10, y: 0.50 },
              { role: 'COBERTURA',    slot: 'C',  x: 0.48, y: 0.44 },
              { role: 'RECHACE',      slot: 'DD', x: 0.64, y: 0.54 },
              { role: 'LANZADOR_ABP', slot: 'EI', x: 0.96, y: 0.05 },
              { role: 'APOYO_CORTO',  slot: 'DI', x: 0.83, y: 0.14 },
              { role: 'REMATE_1P',    slot: 'DC', x: 0.88, y: 0.40 },
              { role: 'REMATE_2P',    slot: 'ED', x: 0.85, y: 0.63 },
            ],
            awayTokens: [
              { slot: 'P',  x: 0.96, y: 0.50 },
              { slot: 'DD', x: 0.89, y: 0.24 },
              { slot: 'DI', x: 0.90, y: 0.42 },
              { slot: 'C',  x: 0.89, y: 0.56 },
              { slot: 'EI', x: 0.80, y: 0.36 },
              { slot: 'ED', x: 0.72, y: 0.52 },
              { slot: 'DC', x: 0.58, y: 0.46 },
            ],
            vectors: [
              { type: 'line',   start: { x: 0.95, y: 0.07 }, end: { x: 0.84, y: 0.14 }, color: '#facc15', width: 3.4 },
              { type: 'curve',  start: { x: 0.82, y: 0.16 }, control: { x: 0.82, y: 0.30 }, end: { x: 0.89, y: 0.42 }, color: '#22c55e', width: 3.2 },
              { type: 'dashed', start: { x: 0.85, y: 0.62 }, end: { x: 0.91, y: 0.49 }, color: '#ffffff', width: 2.8 },
            ],
          },
          {
            label: 'Llegada a zona de remate',
            ball: { x: 0.89, y: 0.42 },
            roles: [
              { role: 'CIERRE',       slot: 'P',  x: 0.11, y: 0.50 },
              { role: 'COBERTURA',    slot: 'C',  x: 0.52, y: 0.46 },
              { role: 'RECHACE',      slot: 'DD', x: 0.73, y: 0.50 },
              { role: 'LANZADOR_ABP', slot: 'EI', x: 0.89, y: 0.12 },
              { role: 'APOYO_CORTO',  slot: 'DI', x: 0.81, y: 0.22 },
              { role: 'REMATE_1P',    slot: 'DC', x: 0.91, y: 0.42 },
              { role: 'REMATE_2P',    slot: 'ED', x: 0.91, y: 0.53 },
            ],
            awayTokens: [
              { slot: 'P',  x: 0.96, y: 0.49 },
              { slot: 'DD', x: 0.89, y: 0.29 },
              { slot: 'DI', x: 0.92, y: 0.44 },
              { slot: 'C',  x: 0.92, y: 0.55 },
              { slot: 'EI', x: 0.83, y: 0.41 },
              { slot: 'ED', x: 0.76, y: 0.53 },
              { slot: 'DC', x: 0.60, y: 0.46 },
            ],
            vectors: [
              { type: 'line', start: { x: 0.90, y: 0.42 }, end: { x: 0.98, y: 0.48 }, color: '#facc15', width: 3.6 },
            ],
          },
        ],
      },
      teamId
    ),
    stampEntity(
      {
        id: 'play_sal_pre_01',
        code: 'SAL-PRE-01-3HOM',
        title: 'Salida tercer hombre vs presión alta',
        phase: 'SAL',
        sub: 'PRE-ALT',
        favorite: true,
        tags: ['2-3-1', 'PARTIDO'],
        notes: 'Atrae punta rival con portero, juega con DC de cara y activa al extremo libre.',
        steps: [
          {
            label: 'Fijar y girar',
            ball: { x: 0.09, y: 0.50 },
            roles: [
              { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
              { role: 'SALIDA_BASE', slot: 'DI', x: 0.25, y: 0.19 },
              { role: 'COBERTURA',   slot: 'C',  x: 0.20, y: 0.50 },
              { role: 'RECHACE',     slot: 'DD', x: 0.25, y: 0.81 },
              { role: 'APOYO_CORTO', slot: 'DC', x: 0.37, y: 0.42 },
              { role: 'RUPTURA',     slot: 'EI', x: 0.47, y: 0.15 },
              { role: 'BLOQUEO',     slot: 'ED', x: 0.44, y: 0.79 },
            ],
            awayTokens: [
              { slot: 'P',  x: 0.94, y: 0.50 },
              { slot: 'DD', x: 0.72, y: 0.24 },
              { slot: 'DI', x: 0.72, y: 0.74 },
              { slot: 'C',  x: 0.52, y: 0.22 },
              { slot: 'EI', x: 0.48, y: 0.52 },
              { slot: 'ED', x: 0.52, y: 0.76 },
              { slot: 'DC', x: 0.29, y: 0.44 },
            ],
            vectors: [
              { type: 'line',  start: { x: 0.10, y: 0.49 }, end: { x: 0.36, y: 0.42 }, color: '#eab308', width: 3.4 },
              { type: 'line',  start: { x: 0.37, y: 0.41 }, end: { x: 0.26, y: 0.21 }, color: '#ffffff', width: 3.0 },
              { type: 'curve', start: { x: 0.26, y: 0.19 }, control: { x: 0.35, y: 0.10 }, end: { x: 0.46, y: 0.15 }, color: '#22c55e', width: 3.2 },
            ],
          },
        ],
      },
      teamId
    ),
    stampEntity(
      {
        id: 'play_def_pre_02',
        code: 'DEF-PRE-02-2X1',
        title: 'Trampa de presión 2×1 en banda',
        phase: 'DEF',
        sub: 'PRE-ALT',
        favorite: true,
        tags: ['3-2-1', 'GANANDO'],
        notes: 'Invita al lateral rival hacia banda izquierda y cierra con doble acoso + vigilancia.',
        steps: [
          {
            label: 'Cierre lateral',
            ball: { x: 0.69, y: 0.15 },
            roles: [
              { role: 'CIERRE',      slot: 'P',  x: 0.11, y: 0.50 },
              { role: 'COBERTURA',   slot: 'C',  x: 0.42, y: 0.49 },
              { role: 'APOYO_CORTO', slot: 'DI', x: 0.46, y: 0.24 },
              { role: 'RECHACE',     slot: 'DD', x: 0.44, y: 0.70 },
              { role: 'RUPTURA',     slot: 'EI', x: 0.64, y: 0.15 },
              { role: 'BLOQUEO',     slot: 'DC', x: 0.62, y: 0.33 },
              { role: 'SALIDA_BASE', slot: 'ED', x: 0.56, y: 0.56 },
            ],
            awayTokens: [
              { slot: 'P',  x: 0.92, y: 0.50 },
              { slot: 'DD', x: 0.71, y: 0.14 },
              { slot: 'DI', x: 0.74, y: 0.74 },
              { slot: 'C',  x: 0.58, y: 0.26 },
              { slot: 'EI', x: 0.61, y: 0.48 },
              { slot: 'ED', x: 0.59, y: 0.80 },
              { slot: 'DC', x: 0.46, y: 0.52 },
            ],
            vectors: [
              { type: 'line',   start: { x: 0.63, y: 0.16 }, end: { x: 0.69, y: 0.15 }, color: '#ef4444', width: 3.4 },
              { type: 'line',   start: { x: 0.62, y: 0.31 }, end: { x: 0.68, y: 0.17 }, color: '#ef4444', width: 3.2 },
              { type: 'dashed', start: { x: 0.46, y: 0.24 }, end: { x: 0.57, y: 0.26 }, color: '#facc15', width: 2.8 },
            ],
          },
        ],
      },
      teamId
    ),
    stampEntity(
      {
        id: 'play_tof_con_01',
        code: 'TOF-CON-01-ESP',
        title: 'Contraataque rápido 3 contra 2',
        phase: 'T-OF',
        sub: 'CON-ESP',
        favorite: true,
        tags: ['2-2-2', 'VELOCIDAD'],
        notes: 'Conducción por carril central tras robo + rupturas simultáneas en ambos exteriores.',
        steps: [
          {
            label: 'Ruptura directa',
            ball: { x: 0.35, y: 0.50 },
            roles: [
              { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
              { role: 'COBERTURA',   slot: 'DI', x: 0.24, y: 0.30 },
              { role: 'RECHACE',     slot: 'DD', x: 0.24, y: 0.70 },
              { role: 'SALIDA_BASE', slot: 'C',  x: 0.34, y: 0.50 },
              { role: 'RUPTURA',     slot: 'EI', x: 0.48, y: 0.18 },
              { role: 'REMATE_2P',   slot: 'ED', x: 0.48, y: 0.82 },
              { role: 'REMATE_1P',   slot: 'DC', x: 0.58, y: 0.50 },
            ],
            awayTokens: [
              { slot: 'P',  x: 0.93, y: 0.50 },
              { slot: 'DD', x: 0.74, y: 0.36 },
              { slot: 'DI', x: 0.74, y: 0.64 },
              { slot: 'C',  x: 0.44, y: 0.28 },
              { slot: 'EI', x: 0.41, y: 0.56 },
              { slot: 'ED', x: 0.38, y: 0.78 },
              { slot: 'DC', x: 0.28, y: 0.42 },
            ],
            vectors: [
              { type: 'line',   start: { x: 0.36, y: 0.50 }, end: { x: 0.56, y: 0.50 }, color: '#f97316', width: 3.4 },
              { type: 'dashed', start: { x: 0.49, y: 0.19 }, end: { x: 0.77, y: 0.26 }, color: '#facc15', width: 3.0 },
              { type: 'dashed', start: { x: 0.49, y: 0.81 }, end: { x: 0.77, y: 0.72 }, color: '#facc15', width: 3.0 },
            ],
          },
        ],
      },
      teamId
    ),
  ];
}
