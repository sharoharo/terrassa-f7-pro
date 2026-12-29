/**
 * Biblioteca contextual avanzada de jugadas F7 (Terrassa F7 Pro v2.5).
 * - 12 jugadas prehechas multi-paso cubriendo las 6 fases (ABP, SAL, ATA, T-OF, DEF, T-DF).
 * - Todas son completamente editables (pasos, flechas, zonas, fichas, notas y metadatos).
 * - `resolvePlayToLineup()` adapta automáticamente los roles a los 7 titulares
 *   que están en el campo usando habilidades reales (1–5), posiciones y matriz,
 *   devolviendo el motivo (`reason`) de cada asignación.
 */

import { DEFAULT_TEAM_ID, stampEntity, uuidv4 } from '../utils/ids.js';

export const ROLE_SHORT_LABELS = {
  CIERRE:       'POR',
  COBERTURA:    'COB',
  LANZADOR_ABP: 'ABP',
  REMATE_1P:    '1P',
  REMATE_2P:    '2P',
  BLOQUEO:      'BLQ',
  APOYO_CORTO:  'APO',
  RECHACE:      'REC',
  SALIDA_BASE:  'SAL',
  RUPTURA:      'RUP',
};

const ROLE_SKILL_WEIGHTS = {
  CIERRE:       { defensa: 0.45, pase: 0.35, balonParado: 0.2 },
  COBERTURA:    { defensa: 0.50, ritmo: 0.30, pase: 0.20 },
  LANZADOR_ABP: { balonParado: 0.60, pase: 0.25, unoVsUno: 0.15 },
  REMATE_1P:    { gol: 0.50, ritmo: 0.30, unoVsUno: 0.20 },
  REMATE_2P:    { gol: 0.45, defensa: 0.25, ritmo: 0.30 },
  BLOQUEO:      { defensa: 0.50, gol: 0.25, pase: 0.25 },
  APOYO_CORTO:  { pase: 0.50, unoVsUno: 0.30, ritmo: 0.20 },
  RECHACE:      { gol: 0.35, pase: 0.35, defensa: 0.30 },
  SALIDA_BASE:  { pase: 0.55, defensa: 0.25, unoVsUno: 0.20 },
  RUPTURA:      { ritmo: 0.55, unoVsUno: 0.25, gol: 0.20 },
};

const SKILL_SHORT = {
  ritmo: 'RIT',
  gol: 'GOL',
  defensa: 'DEF',
  pase: 'PAS',
  unoVsUno: '1v1',
  balonParado: 'ABP',
};

function getSkillVal(player, key) {
  if (player?.skills && player.skills[key] !== undefined) {
    return Math.max(1, Math.min(5, Number(player.skills[key]) || 3));
  }
  const traitMap = {
    ritmo: 'velocidad',
    gol: 'finalizacion',
    defensa: 'intensidad_def',
    pase: 'salida',
    unoVsUno: 'vision',
    balonParado: 'balon_parado',
  };
  const tv = Number(player?.traits?.[traitMap[key]]) || 6;
  return Math.max(1, Math.min(5, Math.round(tv / 2)));
}

function formatRoleReason(player, role) {
  if (!player) return '';
  if (role === 'CIERRE' && (player.isGK || player.primaryPos === 'P')) return 'Portero natural';
  const weights = ROLE_SKILL_WEIGHTS[role] || ROLE_SKILL_WEIGHTS.APOYO_CORTO;
  const top = Object.entries(weights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([sk]) => `${SKILL_SHORT[sk]}:${getSkillVal(player, sk)}`);
  return top.join(' · ');
}

function scoreForRole(player, role, slot, matrix = {}) {
  if (!player) return -999;
  const isKeeper = Boolean(player.isGK || (player.primaryPos || player.primarySlot) === 'P');
  if (role === 'CIERRE' && isKeeper) return 100;
  if (role !== 'CIERRE' && isKeeper) return -40;

  const weights = ROLE_SKILL_WEIGHTS[role] || ROLE_SKILL_WEIGHTS.APOYO_CORTO;
  let score = 0;
  Object.entries(weights).forEach(([sk, w]) => {
    score += getSkillVal(player, sk) * w * 2; // 2..10 scale
  });
  const pPos = player.primaryPos || player.primarySlot;
  if (slot && pPos === slot) score += 1.4;
  else if (slot && Array.isArray(player.secondaryPos) && player.secondaryPos.includes(slot)) score += 0.7;
  const mat = Number(matrix?.[player.id]?.[slot]) || 5;
  score += mat * 0.15;
  return score;
}

export const SEED_RIVAL_META = {
  play_abp_cor_01: { vsFormations: ['3-3', '3-2-1'], vsBlocks: ['low', 'mid'], vsTags: ['ABP'], rivalTip: 'Atrae marcas del bloque bajo/medio hacia la esquina y libera el primer palo.' },
  play_abp_cor_02: { vsFormations: ['2-3-1', '2-2-2'], vsBlocks: ['low', 'mid'], vsTags: ['ABP'], rivalTip: 'Bloqueo interior que rompe defensa zonal con dos atacantes rivales altos.' },
  play_abp_fal_01: { vsFormations: ['3-2-1', '3-3', '2-3-1'], vsBlocks: ['low', 'mid'], vsTags: ['Gol'], rivalTip: 'Desplaza la barrera y abre línea limpia de disparo.' },
  play_abp_cen_01: { vsFormations: ['3-3', '2-3-1', '2-2-2'], vsBlocks: ['high', 'mid'], vsTags: ['Velocidad'], rivalTip: 'Sorprende en el pitido inicial ganando la espalda del lateral contrario.' },
  play_abp_ban_01: { vsFormations: ['3-3', '3-2-1', '2-3-1'], vsBlocks: ['mid', 'low'], vsTags: ['1v1', 'ABP'], rivalTip: 'Convierte un saque de banda en zona alta en centro limpio al segundo palo.' },
  play_abp_fal_02: { vsFormations: ['3-3', '2-3-1', '3-2-1'], vsBlocks: ['low', 'mid'], vsTags: ['ABP', 'Gol'], rivalTip: 'Pantalla en punto de penalti que descoordina marcas zonales e individuales.' },
  play_sal_pre_01: { vsFormations: ['2-2-2', '2-3-1'], vsBlocks: ['high'], vsTags: ['Velocidad'], rivalTip: 'Salta la presión alta encontrando al tercer hombre libre por dentro.' },
  play_sal_por_02: { vsFormations: ['3-2-1', '3-3'], vsBlocks: ['mid', 'high'], vsTags: ['1v1'], rivalTip: 'Obliga a abrir su bloque interior y libera el carril de banda.' },
  play_sal_pue_03: { vsFormations: ['2-2-2', '2-3-1', '3-3'], vsBlocks: ['high'], vsTags: ['Velocidad', '1v1'], rivalTip: 'Usa al portero como 7.º hombre para generar superioridad y salir al lado débil.' },
  play_ata_ban_01: { vsFormations: ['3-3', '2-2-2'], vsBlocks: ['low', 'mid'], vsTags: ['1v1'], rivalTip: 'Castiga bandas poco ayudadas creando 2×1 contra su lateral.' },
  play_ata_int_02: { vsFormations: ['3-2-1', '2-3-1'], vsBlocks: ['mid', 'low'], vsTags: ['Velocidad', '1v1'], rivalTip: 'Vuelca al lado débil cuando basculan en exceso hacia el balón.' },
  play_tof_con_01: { vsFormations: ['2-2-2', '2-3-1'], vsBlocks: ['high'], vsTags: ['Velocidad', 'Gol'], rivalTip: 'Ataca la espalda de sus 2 defensas cuando presionan arriba.' },
  play_tof_rob_02: { vsFormations: ['2-3-1', '3-3'], vsBlocks: ['high', 'mid'], vsTags: ['Velocidad'], rivalTip: 'Explota el hueco tras pérdida interior de su mediapunta.' },
  play_def_pre_02: { vsFormations: ['3-3', '3-2-1'], vsBlocks: ['mid', 'low'], vsTags: ['1v1'], rivalTip: 'Orienta la salida corta rival hacia la banda para robar 2×1.' },
  play_def_blo_03: { vsFormations: ['2-2-2', '2-3-1'], vsBlocks: ['mid', 'high'], vsTags: ['Gol', 'Velocidad'], rivalTip: 'Blinda el carril central frente a doble punta o finalizador peligroso.' },
  play_def_cor_01: { vsFormations: ['3-3', '2-3-1', '3-2-1', '2-2-2'], vsBlocks: ['low', 'mid', 'high'], vsTags: ['ABP', 'Gol'], rivalTip: 'Defensa mixta de córner rival protegiendo primer palo, zona y salida rápida.' },
  play_def_ult_04: { vsFormations: ['2-2-2', '2-3-1', '3-3'], vsBlocks: ['high', 'mid'], vsTags: ['Gol', 'Velocidad'], rivalTip: 'Asegura ventajas cortas en los últimos minutos cerrando carriles interiores.' },
  play_tdf_rep_01: { vsFormations: ['2-3-1', '2-2-2'], vsBlocks: ['high', 'mid'], vsTags: ['Velocidad', 'Gol'], rivalTip: 'Frena contras rápidas de su punta peligroso con acoso y repliegue.' },
  play_tdf_inf_02: { vsFormations: ['3-3', '2-3-1', '2-2-2'], vsBlocks: ['high', 'mid'], vsTags: ['Velocidad', 'Gol'], rivalTip: 'Protege el eje en inferioridad tras tarjeta azul cerrando pases interiores.' },
  play_tdf_con_03: { vsFormations: ['3-3', '3-2-1'], vsBlocks: ['low', 'mid'], vsTags: ['1v1', 'Velocidad'], rivalTip: 'Ahoga la primera salida tras pérdida en campo rival durante cuatro segundos.' },
  play_sal_lar_04: { vsFormations: ['2-2-2', '2-3-1'], vsBlocks: ['high'], vsTags: ['Velocidad', 'Peligro'], rivalTip: 'Salta la presión alta con envío largo al delantero y ataque de segunda jugada.' },
  play_sal_ban_05: { vsFormations: ['2-3-1', '3-3', '2-2-2'], vsBlocks: ['high', 'mid'], vsTags: ['1v1', 'Velocidad'], rivalTip: 'Asegura el saque de banda defensivo con triángulo limpio y salida por línea.' },
  play_abp_cor_03: { vsFormations: ['3-2-1', '3-3', '2-3-1'], vsBlocks: ['low', 'mid'], vsTags: ['ABP', 'Gol'], rivalTip: 'Arrastra marcas al primer palo y libera disparo raso limpio en la frontal.' },
  play_abp_fal_03: { vsFormations: ['3-3', '3-2-1', '2-3-1'], vsBlocks: ['low', 'mid'], vsTags: ['ABP', 'Gol'], rivalTip: 'Falso golpeador sobre barrera para filtrar por fuera hacia desmarque libre.' },
  play_ata_cen_03: { vsFormations: ['3-2-1', '3-3'], vsBlocks: ['low', 'mid'], vsTags: ['1v1', 'Gol'], rivalTip: 'Desordena el eje del bloque bajo rotando delantero, mediocentro y extremo.' },
  play_def_fal_02: { vsFormations: ['3-3', '2-3-1', '2-2-2', '3-2-1'], vsBlocks: ['low', 'mid', 'high'], vsTags: ['ABP', 'Gol'], rivalTip: 'Barrera coordinada y línea zonal para despejar centros laterales y rechaces.' },
};

function mirrorY(y) {
  return Math.round((1 - Math.max(0, Math.min(1, Number(y) || 0.5))) * 1000) / 1000;
}

/**
 * Invierte horizontalmente (Izquierda <-> Derecha, y -> 1 - y) un paso completo de jugada:
 * fichas locales, rivales, balón, flechas (rectas, curvas, freehand) y zonas tácticas.
 */
export function mirrorStepHorizontally(step) {
  if (!step || typeof step !== 'object') return step;
  const swapSlotSide = (slot) => {
    if (slot === 'DD') return 'DI';
    if (slot === 'DI') return 'DD';
    if (slot === 'BD') return 'BI';
    if (slot === 'BI') return 'BD';
    if (slot === 'ED') return 'EI';
    if (slot === 'EI') return 'ED';
    return slot;
  };
  return {
    ...step,
    ball: step.ball ? { ...step.ball, y: mirrorY(step.ball.y) } : undefined,
    roles: Array.isArray(step.roles)
      ? step.roles.map((r) => ({ ...r, slot: swapSlotSide(r.slot), y: mirrorY(r.y) }))
      : step.roles,
    awayTokens: Array.isArray(step.awayTokens)
      ? step.awayTokens.map((a) => ({ ...a, slot: swapSlotSide(a.slot), y: mirrorY(a.y) }))
      : step.awayTokens,
    vectors: Array.isArray(step.vectors)
      ? step.vectors.map((v) => ({
          ...v,
          start: v.start ? { ...v.start, y: mirrorY(v.start.y) } : undefined,
          control: v.control ? { ...v.control, y: mirrorY(v.control.y) } : null,
          end: v.end ? { ...v.end, y: mirrorY(v.end.y) } : undefined,
          points: Array.isArray(v.points) ? v.points.map((pt) => ({ ...pt, y: mirrorY(pt.y) })) : null,
        }))
      : step.vectors,
    zones: Array.isArray(step.zones)
      ? step.zones.map((z) => {
          const ny0 = mirrorY(z.y1);
          const ny1 = mirrorY(z.y0);
          return { ...z, y0: Math.min(ny0, ny1), y1: Math.max(ny0, ny1) };
        })
      : step.zones,
  };
}

/**
 * Puntúa y ordena las jugadas de la biblioteca según el rival actual
 * (esquema, altura de bloque y etiquetas de peligro) y, cuando se facilitan
 * `activeStarters` + `players`, prioriza jugadas coherentes con los 7 titulares
 * actuales en el campo y avisa si algún rol clave está ausente o sancionado.
 */
export function rankPlaysForRival(playbook = [], rival = {}, options = {}) {
  const form = rival?.formation && rival.formation !== 'free' ? rival.formation : null;
  const block = rival?.style?.block || 'mid';
  const threatTags = new Set();
  (rival?.threats || []).forEach((th) => {
    (th.tags || []).forEach((t) => threatTags.add(t));
  });

  const activeStarterIds = Array.isArray(options?.activeStarters)
    ? options.activeStarters.filter(Boolean)
    : [];
  const activeStarterSet = new Set(activeStarterIds);
  const allPlayers = Array.isArray(options?.players) ? options.players : [];
  const activePlayers = activeStarterIds
    .map((id) => allPlayers.find((p) => p.id === id))
    .filter(Boolean);
  const isSanctionedOrOut = (p) =>
    !p || p.available === false || ['blue_card', 'red_card', 'injured'].includes(p.status);
  const healthyActive = activePlayers.filter((p) => !isSanctionedOrOut(p));
  const outfieldActive = healthyActive.filter((p) => !p.isGK && (p.primaryPos || p.primarySlot) !== 'P');
  const xiPool = outfieldActive.length ? outfieldActive : healthyActive;
  const hasXI = activePlayers.length > 0 || activeStarterIds.length > 0;
  const hasHealthyXI = xiPool.length > 0;

  const avgSkill = (key) =>
    xiPool.reduce((acc, p) => acc + (Number(p?.skills?.[key]) || 3), 0) / Math.max(1, xiPool.length);
  const maxSkill = (key) =>
    Math.max(...xiPool.map((p) => Number(p?.skills?.[key]) || 3));

  const statusReason = (p) => {
    if (!p) return 'ausente';
    if (p.status === 'blue_card') return 'tarjeta azul';
    if (p.status === 'red_card') return 'tarjeta roja';
    if (p.status === 'injured') return 'lesionado';
    if (p.available === false) return 'no disponible';
    return 'fuera del campo';
  };

  return (playbook || [])
    .map((play) => {
      let score = 0;
      const matchReasons = [];
      const missingLockedWarnings = [];
      const keyRoleAlerts = [];
      let missingLockedTaker = false;
      const vsF = Array.isArray(play.vsFormations) ? play.vsFormations : [];
      const vsB = Array.isArray(play.vsBlocks) ? play.vsBlocks : [];
      const vsT = Array.isArray(play.vsTags) ? play.vsTags : [];

      if (form && vsF.includes(form)) {
        score += 3;
        matchReasons.push(`vs ${form}`);
      }
      if (block && vsB.includes(block)) {
        const bLbl = block === 'high' ? 'bloque alto' : block === 'low' ? 'bloque bajo' : 'bloque medio';
        score += 2;
        matchReasons.push(`vs ${bLbl}`);
      }
      const hitTags = vsT.filter((t) => threatTags.has(t));
      if (hitTags.length) {
        score += Math.min(3, hitTags.length * 1.5);
        matchReasons.push(`frena ${hitTags.join('/')}`);
      }

      // Coherencia con los 7 titulares actualmente en el campo (solo si se pasan activeStarters + players)
      let xiCoherence = 0;
      if (hasXI) {
        if (hasHealthyXI) {
          if (play.phase === 'ABP') {
            const bestAbp = maxSkill('balonParado');
            if (bestAbp >= 4) {
              xiCoherence += 1.6;
              matchReasons.push(`ABP listo (${bestAbp}/5)`);
            } else if (bestAbp <= 2) {
              xiCoherence -= 1.2;
              keyRoleAlerts.push('Rol clave ABP sin especialista en campo');
            }
          } else if (play.phase === 'SAL') {
            const avgPass = avgSkill('pase');
            if (avgPass >= 3.6) {
              xiCoherence += 1.4;
              matchReasons.push('7 con buena salida');
            } else if (avgPass <= 2.4) {
              xiCoherence -= 1.0;
              keyRoleAlerts.push('Rol clave Salida con pase justo');
            }
          } else if (play.phase === 'T-OF' || play.phase === 'ATA') {
            const bestPace = maxSkill('ritmo');
            const bestGol = maxSkill('gol');
            if (bestPace >= 4 && bestGol >= 4) {
              xiCoherence += 1.4;
              matchReasons.push('7 vertical y con gol');
            }
          } else if (play.phase === 'DEF' || play.phase === 'T-DF') {
            const avgDef = avgSkill('defensa');
            if (avgDef >= 3.5) {
              xiCoherence += 1.2;
              matchReasons.push('7 sólido en defensa');
            }
          }
        }

        // Aviso si hay algún titular sancionado/lesionado o faltan puestos de los 7
        const sanctionedOnPitch = activePlayers.filter((p) => isSanctionedOrOut(p));
        sanctionedOnPitch.forEach((sp) => {
          const msg = `Titular sancionado/ausente (#${sp.dorsal ?? sp.number} ${sp.name}: ${statusReason(sp)})`;
          keyRoleAlerts.push(msg);
          xiCoherence -= 0.7;
        });
        if (activePlayers.length < 7 && allPlayers.length >= 7) {
          keyRoleAlerts.push(`Faltan ${7 - activePlayers.length} puesto(s) por cubrir en el 7`);
          xiCoherence -= 0.6;
        }

        // Aviso si el lanzador o rol fijado manualmente no está en el campo o está sancionado
        const locks = play.lockedRoles && typeof play.lockedRoles === 'object' ? play.lockedRoles : {};
        Object.entries(locks).forEach(([role, pid]) => {
          if (!pid) return;
          const pObj = allPlayers.find((p) => p.id === pid);
          const pName = pObj ? `#${pObj.dorsal ?? pObj.number} ${pObj.name}` : 'jugador fijado';
          const rShort = ROLE_SHORT_LABELS[role] || role;
          const isTaker = role === 'LANZADOR_ABP';
          const notOnPitch = !activeStarterSet.has(pid);
          const sanctioned = Boolean(pObj && isSanctionedOrOut(pObj));
          if (notOnPitch || sanctioned) {
            if (isTaker) missingLockedTaker = true;
            const why = sanctioned ? statusReason(pObj) : 'no está en el campo';
            const warnText = isTaker
              ? `Lanzador fijado (${pName}) ${why}`
              : `${rShort} fijado (${pName}) ${why}`;
            missingLockedWarnings.push(warnText);
            keyRoleAlerts.push(warnText);
            xiCoherence -= isTaker ? 1.5 : 0.8;
          }
        });
        score += xiCoherence;
      }

      if (play.favorite && score > 0) score += 0.5;

      const hasSpecificScout = Boolean(form || block !== 'mid' || threatTags.size > 0);
      const uniqueKeyAlerts = [...new Set(keyRoleAlerts)];
      return {
        play,
        score: Math.round(score * 10) / 10,
        xiCoherence: Math.round(xiCoherence * 10) / 10,
        matchReasons,
        missingLockedWarnings,
        missingLockedTaker,
        keyRoleAlerts: uniqueKeyAlerts,
        hasKeyRoleIssue: uniqueKeyAlerts.length > 0,
        matchesRival: hasSpecificScout ? score >= 3 : score >= 2,
      };
    })
    .sort((a, b) => b.score - a.score || (b.play.favorite ? 1 : 0) - (a.play.favorite ? 1 : 0));
}

/**
 * Resuelve un paso de una jugada a los 7 titulares activos en ese momento.
 * - Respeta primero los bloqueos manuales (`lockedRoles`: { [role]: playerId }).
 * - Si un jugador bloqueado no está en el campo, emite un aviso y rellena el rol por algoritmo.
 * - Devuelve asignaciones con `reason` explicable, `locked`, fichas, vectores, zonas y avisos.
 */
export function resolvePlayToLineup(play, activeStarters, players, matrix = {}, lockedRoles = null, { mirrored = false } = {}) {
  const rawStep = play?.steps?.[0] || play;
  const step = mirrored ? mirrorStepHorizontally(rawStep) : rawStep;
  const roleDefs = step?.roles || [];
  const starterPlayers = (activeStarters || [])
    .map((id) => players.find((p) => p.id === id))
    .filter(Boolean);
  const locks = lockedRoles && typeof lockedRoles === 'object'
    ? lockedRoles
    : (play?.lockedRoles && typeof play.lockedRoles === 'object' ? play.lockedRoles : {});

  const usedIds = new Set();
  const assignmentsByIdx = new Map();
  const tokensByIdx = new Map();
  const warnings = [];

  // Assign GK/CIERRE first, then specialized high-impact roles (LANZADOR_ABP, REMATE_1P, RUPTURA)
  const priorityOrder = { CIERRE: 0, LANZADOR_ABP: 1, REMATE_1P: 2, RUPTURA: 3, SALIDA_BASE: 4, REMATE_2P: 5, BLOQUEO: 6, COBERTURA: 7, APOYO_CORTO: 8, RECHACE: 9 };
  const orderedRoles = roleDefs
    .map((def, origIdx) => ({ def, origIdx }))
    .sort((a, b) => (priorityOrder[a.def.role] ?? 10) - (priorityOrder[b.def.role] ?? 10));

  // Pass 1: apply valid manual role locks (🔒)
  orderedRoles.forEach(({ def, origIdx }) => {
    const lockedPid = locks[def.role];
    if (!lockedPid) return;
    const starter = starterPlayers.find((p) => p.id === lockedPid);
    const short = ROLE_SHORT_LABELS[def.role] || def.role.slice(0, 3);
    if (!starter) {
      const missing = players.find((p) => p.id === lockedPid);
      warnings.push(`Bloqueo omitido en ${short}: ${missing?.name || 'jugador'} no está en el campo.`);
      return;
    }
    if (usedIds.has(starter.id)) {
      warnings.push(`Bloqueo duplicado omitido en ${short}: ${starter.name} ya ocupa otro rol.`);
      return;
    }
    usedIds.add(starter.id);
    const slot = def.slot || starter.primaryPos || starter.primarySlot || 'C';
    assignmentsByIdx.set(origIdx, {
      role: def.role,
      roleShort: short,
      slot,
      playerId: starter.id,
      playerName: starter.name,
      dorsal: starter.dorsal ?? starter.number,
      reason: 'Fijado manual',
      locked: true,
      score: Math.round(scoreForRole(starter, def.role, def.slot, matrix) * 10) / 10,
      x: def.x,
      y: def.y,
    });
    tokensByIdx.set(origIdx, {
      id: `home_${slot}_${origIdx}`,
      team: 'home',
      slot,
      playRole: def.role,
      playRoleShort: short,
      roleLocked: true,
      playerId: starter.id,
      x: def.x,
      y: def.y,
    });
  });

  // Pass 2: assign remaining unlocked roles using real skills (1–5), positions & matrix
  orderedRoles.forEach(({ def, origIdx }) => {
    if (assignmentsByIdx.has(origIdx)) return;
    const candidates = starterPlayers
      .filter((p) => !usedIds.has(p.id))
      .map((p) => ({
        player: p,
        score: scoreForRole(p, def.role, def.slot, matrix),
      }))
      .sort((a, b) => b.score - a.score);

    const chosen = candidates[0]?.player || null;
    if (chosen) usedIds.add(chosen.id);

    const short = ROLE_SHORT_LABELS[def.role] || def.role.slice(0, 3);
    const reason = chosen ? formatRoleReason(chosen, def.role) : '';
    const slot = def.slot || chosen?.primaryPos || chosen?.primarySlot || 'C';
    assignmentsByIdx.set(origIdx, {
      role: def.role,
      roleShort: short,
      slot,
      playerId: chosen?.id || null,
      playerName: chosen?.name || 'Libre',
      dorsal: chosen ? (chosen.dorsal ?? chosen.number) : null,
      reason,
      locked: false,
      score: candidates[0] ? Math.round(candidates[0].score * 10) / 10 : 0,
      x: def.x,
      y: def.y,
    });
    tokensByIdx.set(origIdx, {
      id: `home_${slot}_${origIdx}`,
      team: 'home',
      slot,
      playRole: def.role,
      playRoleShort: short,
      roleLocked: false,
      playerId: chosen?.id || null,
      x: def.x,
      y: def.y,
    });
  });

  const assignments = orderedRoles.map(({ origIdx }) => assignmentsByIdx.get(origIdx));
  const homeTokens = orderedRoles.map(({ origIdx }) => tokensByIdx.get(origIdx));

  const drawings = (step?.vectors || []).map((v) => ({
    id: uuidv4(),
    team_id: play.team_id || DEFAULT_TEAM_ID,
    updated_at: new Date().toISOString(),
    type: v.type || 'curve',
    start: v.start ? { ...v.start } : undefined,
    control: v.control ? { ...v.control } : null,
    end: v.end ? { ...v.end } : undefined,
    points: Array.isArray(v.points) ? v.points.map((pt) => ({ ...pt })) : null,
    color: v.color || '#facc15',
    width: v.width || 3.2,
    dash: v.type === 'dashed' || Boolean(v.dash),
    arrowHead: v.arrowHead !== false && v.type !== 'freehand',
    arrowStart: false,
  }));

  const zones = (step?.zones || []).map((z) => ({
    id: z.id || uuidv4(),
    x0: z.x0,
    y0: z.y0,
    x1: z.x1,
    y1: z.y1,
    color: z.color || '#22c55e',
    label: z.label || '',
    shape: z.shape || 'rect',
  }));

  return {
    assignments,
    homeTokens,
    awayTokens: (step?.awayTokens || []).map((a, idx) => ({
      id: `riv_${idx + 1}`,
      team: 'away',
      slot: a.slot || 'R',
      number: a.number || idx + 1,
      name: '',
      x: a.x,
      y: a.y,
    })),
    ball: step?.ball ? { ...step.ball } : { x: 0.5, y: 0.5 },
    drawings,
    zones,
    warnings,
    summary: assignments
      .filter((a) => a.role !== 'CIERRE')
      .map((a) => `${a.roleShort}${a.locked ? '🔒' : ''}: ${a.playerName}`)
      .join(' · '),
  };
}

/**
 * Explicaciones didácticas completas de las 18 jugadas semilla (objetivo, ejecución paso a paso y consigna clave)
 * diseñadas para mostrar en pizarra y ser narradas en voz alta al equipo.
 */
export const PLAY_EXPLANATIONS = {
  play_abp_cor_01: {
    goal: 'Sacar a dos defensores de su zona con un 2 contra 1 en corto y sorprender con un centro tenso al primer palo.',
    detail: 'Primero jugamos en corto hacia el apoyo que se acerca a la esquina para atraer al marcador rival y cambiar el ángulo del centro. En cuanto el apoyo controla o devuelve, mete un balón tenso hacia el primer palo donde ataca el rematador, mientras el segundo rematador cierra el segundo palo y el jugador de rechace protege la frontal.',
    tip: 'Si el rival solo envía un jugador al corto, podemos encarar directo hacia línea de fondo en 2 contra 1.',
  },
  play_abp_cor_02: {
    goal: 'Liberar al mejor rematador en el segundo palo mediante un bloqueo limpio dentro del área.',
    detail: 'Colocamos a un bloqueador en la zona del punto de penalti para frenar la carrera del marcador rival. El rematador del segundo palo parte desde atrás para ganar impulso y entrar solo al golpeo cuando el lanzador pone el centro bombeado al segundo palo, con el rechace y la cobertura atentos por detrás.',
    tip: 'El bloqueo debe ser con el cuerpo quieto y sin agarrar para evitar falta en ataque.',
  },
  play_abp_fal_01: {
    goal: 'Superar la barrera en una falta frontal cambiando el ángulo de golpeo con un toque lateral rápido.',
    detail: 'El lanzador amaga el disparo directo para fijar a la barrera y al portero rival, y en el último instante pisa o toca suave hacia el costado. El golpeador que llega de cara dispara limpio hacia el palo libre mientras dos compañeros atacan el rechace del portero.',
    tip: 'El pase lateral debe ir raso y con la fuerza justa para golpear al primer toque sin dar tiempo a salir a la barrera.',
  },
  play_sal_pre_01: {
    goal: 'Romper la presión alta del rival usando al delantero como tercer hombre para activar al extremo libre.',
    detail: 'El portero inicia atrayendo al delantero rival hacia un lado para liberar la línea de pase interior. Buscamos al delantero que viene a recibir de cara, quien descarga al primer toque hacia el compañero que llega de frente o abre rápido al extremo del lado libre para salir con ventaja.',
    tip: 'El delantero debe perfilarse antes de recibir y descargar a un toque sin girarse si tiene la marca encima.',
  },
  play_sal_por_02: {
    goal: 'Salir jugando con amplitud máxima en 3-3 aprovechando el carril que deja libre el delantero rival.',
    detail: 'Los dos defensas exteriores se abren casi hasta las esquinas del área y los extremos suben altos para estirar al rival. El portero lee hacia dónde presiona el punta contrario y entrega al central del lado opuesto para progresar por fuera o filtrar por dentro.',
    tip: 'Paciencia en el portero: dos segundos de pausa obligan al rival a decidir qué lado tapa.',
  },
  play_ata_ban_01: {
    goal: 'Generar superioridad 2 contra 1 en banda para llegar a línea de fondo y rematar con pase atrás.',
    detail: 'El extremo conduce hacia dentro para atraer al lateral rival y abrir el pasillo exterior. En ese momento el defensa de banda dobla por fuera a máxima velocidad, recibe al espacio y pone el pase atrás hacia el punto de penalti donde llegan los rematadores desde segunda línea.',
    tip: 'El pase atrás es más peligroso que el centro raso al primer palo porque los defensas corren mirando hacia su portería.',
  },
  play_ata_int_02: {
    goal: 'Atraer a todo el bloque rival a una banda para girar el juego rápido y dejar un 1 contra 1 aislado en el lado contrario.',
    detail: 'Combinamos en corto en la banda izquierda con apoyo y central para obligar al equipo rival a bascular por completo. En cuanto se libera el eje central, cambiamos la orientación en dos toques hacia el extremo derecho, que recibe abierto con espacio para encarar en uno contra uno.',
    tip: 'El extremo del lado débil debe mantenerse bien abierto pegado a la línea de banda para no achicar su propio espacio.',
  },
  play_tof_con_01: {
    goal: 'Castigar al rival desordenado tras robo mediante una conducción vertical central y doble ruptura exterior.',
    detail: 'Al recuperar en zona media, el conductor ataca directo el carril central para fijar a los defensas rivales. Simultáneamente, los dos jugadores exteriores esprintan abriendo líneas de pase a izquierda y derecha para elegir el pase al espacio y finalizar rápido antes del repliegue.',
    tip: 'Conducir mirando al frente y soltar el balón justo cuando el último defensa salte a encimar.',
  },
  play_tof_rob_02: {
    goal: 'Aprovechar un robo interior con un pase inmediato en diagonal a la espalda de la defensa rival.',
    detail: 'Tras interceptar en el centro del campo, no frenamos la jugada: buscamos al instante la ruptura diagonal del delantero más rápido entre central y lateral. El segundo atacante acompaña por el lado opuesto para el remate al segundo palo o el rechace.',
    tip: 'El primer pase tras robo debe ser hacia delante siempre que haya espacio a la espalda.',
  },
  play_def_pre_02: {
    goal: 'Llevar al rival hacia una banda y encerrarlo en una trampa de presión 2 contra 1 para robar alto.',
    detail: 'El delantero orienta su carrera tapando el pase atrás al central para obligar al rival a jugar hacia la banda. En cuanto el balón llega a la línea lateral, extremo y lateral saltan juntos en doble acoso mientras el medio cierra el pase interior y la defensa vigila la espalda.',
    tip: 'La banda actúa como un defensor extra: nunca dejar que el rival vuelva a girar hacia el centro.',
  },
  play_def_blo_03: {
    goal: 'Mantener un bloque medio compacto 3-2-1 que cierre todos los pases interiores y robe en el eje.',
    detail: 'Todo el equipo bascula junto a la altura del balón manteniendo las líneas a menos de diez metros entre sí. El punta tapa el pase al mediocentro rival, los dos interiores cierran pasillos hacia dentro y los tres defensas protegen la espalda esperando el error en el pase exterior.',
    tip: 'Hablar mucho desde atrás para bascular todos al mismo tiempo cuando el rival cambia de banda.',
  },
  play_tdf_rep_01: {
    goal: 'Evitar el contraataque rival tras pérdida combinando acoso inmediato al balón con repliegue interior.',
    detail: 'El jugador más cercano al balón presiona durante tres segundos para impedir que el rival levante la cabeza y lance en largo. Mientras tanto, el resto del equipo corre hacia atrás cerrando primero el pasillo central hacia nuestra portería para proteger el eje.',
    tip: 'Al replegar, correr siempre hacia nuestra portería por dentro, nunca detrás del balón persiguiendo sombras.',
  },
  play_abp_cen_01: {
    goal: 'Sorprender desde el pitido inicial llevando el balón atrás y atacando rápido en diagonal por banda.',
    detail: 'Al sonar el silbato con la señal "Uno", el delantero toca atrás al mediocentro o central y arranca fijando a los defensores rivales. El extremo sale lanzado por fuera en diagonal para recibir el balón en ventaja, buscando el centro rápido o el mano a mano.',
    tip: 'Timing exacto: el extremo no debe cruzar la línea del medio campo antes del pitido y primer toque.',
  },
  play_abp_ban_01: {
    goal: 'Aprovechar que en el saque de banda no hay fuera de juego para hacer pared y atacar el segundo palo.',
    detail: 'El delantero se desmarca alto viniendo de cara para recibir el saque de banda y devolver de primeras al sacador o al apoyo interior. Con la defensa rival girada hacia la banda, metemos un balón curvo al segundo palo donde entra libre el extremo contrario.',
    tip: 'En saque de banda el delantero puede colocarse por detrás del último defensa sin caer en fuera de juego.',
  },
  play_abp_fal_02: {
    goal: 'Crear un pasillo libre al primer palo mediante una pantalla en el área y asegurar el remate en ambos palos.',
    detail: 'Con la señal "Pantalla", un compañero se sitúa en el punto de penalti bloqueando la salida del marcador. El rematador ataca fuerte el primer palo buscando el centro tenso del lanzador, mientras el segundo palo entra atento a cualquier peinada o balón pasado.',
    tip: 'El centro debe ir tenso entre el portero y el punto de penalti: la zona más difícil de defender.',
  },
  play_def_cor_01: {
    goal: 'Defender el córner rival con seguridad combinando zona en el área pequeña, marcas individuales y salida al contraataque.',
    detail: 'Un jugador vigila el saque en corto y el primer palo, otro defiende libre la zona del área pequeña para despejar cualquier centro cerrado y tres compañeros marcan pegados al cuerpo a los rematadores rivales. El delantero más rápido espera arriba en el centro del campo para lanzar la contra en cuanto despejemos.',
    tip: 'En marca individual, mirar siempre al rival y al balón a la vez sin perder el contacto.',
  },
  play_sal_pue_03: {
    goal: 'Superar la presión hombre a hombre en saque de puerta usando al portero como séptimo jugador de apoyo.',
    detail: 'Si el rival tapa a nuestros dos centrales en la salida, el defensa devuelve con calma hacia el portero, que ofrece una línea de pase limpia y atrae al delantero rival. Con ese movimiento queda libre el lado contrario para girar el balón hacia el extremo o defensa abierto.',
    tip: 'El portero debe ofrecer apoyo ligeramente abierto a un lado de la portería, nunca delante de los tres palos.',
  },
  play_def_ult_04: {
    goal: 'Asegurar el resultado en los últimos minutos cerrando espacios en bloque 3-3 compacto y evitando riesgos.',
    detail: 'Juntamos dos líneas muy sólidas de tres jugadores separadas por pocos metros para no conceder disparos ni pases filtrados. Evitamos faltas innecesarias cerca del área, despejamos siempre hacia banda lejos del centro y, si recuperamos, protegemos el balón llevándolo hacia las esquinas rivales.',
    tip: 'Máxima concentración en rebotes y saques rápidos del rival: no desconectar hasta el pitido final.',
  },
  play_tdf_inf_02: {
    goal: 'Resistir la inferioridad temporal por tarjeta azul cerrando el eje central y obligando al rival a jugar por banda.',
    detail: 'Reorganizamos el bloque en dos líneas muy juntas delante del área para impedir pases interiores hacia su delantero. El jugador más adelantado orienta la circulación rival hacia la banda izquierda mientras el portero vigila la espalda y, si recuperamos, salimos con pausa para ganar aire.',
    tip: 'No saltar a presionar desordenados en inferioridad: proteger siempre el pasillo central hacia nuestra portería.',
  },
  play_tdf_con_03: {
    goal: 'Recuperar el balón en los primeros cuatro segundos tras pérdida en campo rival ahogando su primer pase.',
    detail: 'Al perder la posesión en zona de ataque, los dos jugadores más cercanos acosan de inmediato al poseedor por banda derecha mientras el mediocentro corta la línea de pase interior. Los defensas adelantan cinco metros para vigilar al delantero rival y robar alto cerca de su área.',
    tip: 'Si a los cuatro segundos el rival supera la primera línea de acoso, replegamos todos rápido hacia nuestra portería.',
  },
  play_sal_lar_04: {
    goal: 'Superar una presión rival muy alta mediante un envío largo al delantero y ataque coordinado de la segunda jugada.',
    detail: 'El portero o el central detecta la presión hombre a hombre y envía un balón largo hacia el delantero situado en el carril derecho. Los dos extremos y el mediocentro cierran rápido alrededor de la caída para ganar la descarga de cara y acelerar hacia la portería rival.',
    tip: 'El delantero debe proteger la posición con el cuerpo antes del bote para descargar de cara hacia el compañero que llega de frente.',
  },
  play_sal_ban_05: {
    goal: 'Salir limpios desde un saque de banda defensivo en campo propio sin regalar balones al centro.',
    detail: 'Montamos un triángulo seguro en banda izquierda con un apoyo cercano, un desmarque paralelo por la línea y el portero ofreciendo salida por detrás. Si el rival encierra el pase corto, el apoyo devuelve de primeras hacia el portero para cambiar el juego al lado derecho libre.',
    tip: 'Nunca sacar hacia el eje central por delante de nuestra área: siempre por fuera por línea o apoyando atrás con el portero.',
  },
  play_abp_cor_03: {
    goal: 'Sorprender en un córner con un envío raso y tenso a la frontal del área aprovechando el arrastre de marcas.',
    detail: 'Dos rematadores atacan fuerte el primer palo desde la derecha arrastrando consigo a los defensores rivales hacia el área pequeña. En ese instante el lanzador mete un pase raso y firme hacia la frontal donde llega libre el golpeador para rematar de primeras a portería.',
    tip: 'El golpeador de la frontal debe esperar dos pasos atrás y entrar lanzado justo cuando el lanzador levanta el brazo.',
  },
  play_abp_fal_03: {
    goal: 'Engañar a la barrera en una falta cercana con un falso golpeador y filtrar un pase por fuera al jugador desmarcado.',
    detail: 'El primer lanzador amaga el disparo directo saltando por encima del balón para fijar a la barrera rival. El segundo lanzador filtra un pase raso por la derecha hacia el extremo que gana la espalda del lateral, dejando un centro rápido o disparo cruzado al segundo palo.',
    tip: 'El desmarque por fuera debe arrancar justo en el salto del primer lanzador para no caer en fuera de juego.',
  },
  play_ata_cen_03: {
    goal: 'Desordenar a un bloque defensivo cerrado mediante una rotación de tres jugadores en el carril central.',
    detail: 'El delantero baja unos metros a recibir de espaldas arrastrando al central rival y libera el espacio a su espalda. En paralelo el extremo izquierdo corta hacia dentro en diagonal y el mediocentro progresa por el centro para recibir la pared y finalizar o abrir al lado derecho.',
    tip: 'La clave de la rotación es ocupar cada espacio libre en el momento exacto en que sale el compañero.',
  },
  play_def_fal_02: {
    goal: 'Defender con seguridad una falta lateral rival combinando barrera exterior, línea zonal y control de rechaces.',
    detail: 'Colocamos dos jugadores en barrera tapando el tiro directo y el pase raso desde la banda izquierda, mientras tres defensas forman una línea zonal firme al borde del área para atacar el primer balón. Un compañero vigila la frontal para bloquear rechaces y lanzar la salida rápida tras despeje.',
    tip: 'La línea defensiva debe mantener la altura fija hasta el golpeo para dejar en fuera de juego a quien entre antes de tiempo.',
  },
};

const ROLE_SPEECH_NAMES = {
  LANZADOR_ABP: 'Lanzador',
  APOYO_CORTO: 'Apoyo corto',
  REMATE_1P: 'Primer palo',
  REMATE_2P: 'Segundo palo',
  BLOQUEO: 'Bloqueo',
  RECHACE: 'Rechace',
  COBERTURA: 'Cobertura',
  SALIDA_BASE: 'Salida',
  RUPTURA: 'Ruptura',
  CIERRE: 'Portería',
};

/**
 * Invierte referencias de izquierda y derecha en español respetando género y mayúsculas
 * para mantener coherente la descripción y la locución cuando el espejo `⇄` está activo.
 */
export function mirrorSpanishSideText(text = '') {
  if (!text) return '';
  const swaps = [
    [/\bizquierdas\b/g, '__MIR_DER_FPL__'],
    [/\bIzquierdas\b/g, '__MIR_DER_FPL_CAP__'],
    [/\bderechas\b/g, 'izquierdas'],
    [/\bDerechas\b/g, 'Izquierdas'],
    [/__MIR_DER_FPL__/g, 'derechas'],
    [/__MIR_DER_FPL_CAP__/g, 'Derechas'],

    [/\bizquierdos\b/g, '__MIR_DER_MPL__'],
    [/\bIzquierdos\b/g, '__MIR_DER_MPL_CAP__'],
    [/\bderechos\b/g, 'izquierdos'],
    [/\bDerechos\b/g, 'Izquierdos'],
    [/__MIR_DER_MPL__/g, 'derechos'],
    [/__MIR_DER_MPL_CAP__/g, 'Derechos'],

    [/\bizquierda\b/g, '__MIR_DER_F__'],
    [/\bIzquierda\b/g, '__MIR_DER_F_CAP__'],
    [/\bderecha\b/g, 'izquierda'],
    [/\bDerecha\b/g, 'Izquierda'],
    [/__MIR_DER_F__/g, 'derecha'],
    [/__MIR_DER_F_CAP__/g, 'Derecha'],

    [/\bizquierdo\b/g, '__MIR_DER_M__'],
    [/\bIzquierdo\b/g, '__MIR_DER_M_CAP__'],
    [/\bderecho\b/g, 'izquierdo'],
    [/\bDerecho\b/g, 'Izquierdo'],
    [/__MIR_DER_M__/g, 'derecho'],
    [/__MIR_DER_M_CAP__/g, 'Derecho'],

    [/\bIzq\./g, '__MIR_DER_ABBR__'],
    [/\bDer\./g, 'Izq.'],
    [/__MIR_DER_ABBR__/g, 'Der.'],
  ];
  let out = String(text);
  for (const [rx, rep] of swaps) {
    out = out.replace(rx, rep);
  }
  return out;
}

export function normalizeForSpeech(text = '') {
  return String(text || '')
    .replace(/🔒/g, '')
    .replace(/\b(\d+)\s*[×x]\s*(\d+)\b/gi, '$1 contra $2')
    .replace(/\b1\s*v\s*1\b/gi, 'uno contra uno')
    .replace(/\b2\s*v\s*1\b/gi, 'dos contra uno')
    .replace(/\b3\s*v\s*2\b/gi, 'tres contra dos')
    .replace(/\bT-DF\b/g, 'transición defensiva')
    .replace(/\bT-OF\b/g, 'transición ofensiva')
    .replace(/\bABP\b/g, 'balón parado')
    .replace(/\bSAL\b/g, 'salida de balón')
    .replace(/\bATA\b/g, 'ataque posicional')
    .replace(/\bDEF\b/g, 'defensa')
    .replace(/\bDC\b/g, 'delantero')
    .replace(/\bDD\b/g, 'defensa derecho')
    .replace(/\bDI\b/g, 'defensa izquierdo')
    .replace(/\bBD\b/g, 'banda derecha')
    .replace(/\bBI\b/g, 'banda izquierda')
    .replace(/\bMC\b/g, 'medio centro')
    .replace(/\bED\b/g, 'extremo derecho')
    .replace(/\bEI\b/g, 'extremo izquierdo')
    .replace(/\bPOR\b/g, 'portero')
    .replace(/\bCOB\b/g, 'cobertura')
    .replace(/\bBLO\b/g, 'bloqueo')
    .replace(/\bREC\b/g, 'rechace')
    .replace(/\bRUP\b/g, 'ruptura')
    .replace(/\bAPO\b/g, 'apoyo corto')
    .replace(/\b1P\b/g, 'primer palo')
    .replace(/\b2P\b/g, 'segundo palo')
    .replace(/\b1\.º|\b1\.er\b/g, 'primer')
    .replace(/\b2\.º/g, 'segundo')
    .replace(/\b7\.º/g, 'séptimo')
    .replace(/\bIzq\./g, 'izquierda')
    .replace(/\bDer\./g, 'derecha')
    .replace(/\b(\d+)\s*m\b/g, '$1 metros')
    .replace(/\b(\d+)\s*s\b/g, '$1 segundos')
    .replace(/\bvs\b/gi, 'contra')
    .replace(/[→↔⇄]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Devuelve la explicación estructurada de cualquier jugada (semilla o propia).
 * Si `mirrored` es `true`, invierte las referencias izquierda/derecha en el texto.
 */
export function getPlayExplanation(play, { mirrored = false } = {}) {
  if (!play) return { goal: '', detail: '', tip: '', stepNames: [], fullText: '' };
  const seedExp = PLAY_EXPLANATIONS[play.id] || null;
  const customText = typeof play.explanation === 'string' ? play.explanation.trim() : '';
  const maybeMirror = (str) => (mirrored ? mirrorSpanishSideText(str) : str);
  const goal = maybeMirror(seedExp?.goal || '');
  const detail = maybeMirror(customText || seedExp?.detail || play.notes || '');
  const tip = maybeMirror(!customText ? (seedExp?.tip || (play.notes && detail !== play.notes ? play.notes : '')) : (play.notes || ''));
  const stepNames = (play.steps || []).map((s, i) => maybeMirror(s?.label || `Paso ${i + 1}`));
  const fullText = [goal, detail, tip ? `Clave: ${tip}` : ''].filter(Boolean).join(' ');
  return { goal, detail, tip, stepNames, fullText };
}

/**
 * Genera una narración natural en español (sin abreviaturas) lista para `VoiceCoach`,
 * respetando el espejo `⇄` (invierte izquierda ↔ derecha) e incluyendo el reparto real de los 7 titulares.
 */
export function buildPlayNarration(play, { assignments = [], stepIndex = null, includeRoles = true, mirrored = false } = {}) {
  if (!play) return '';
  const exp = getPlayExplanation(play, { mirrored });
  const maybeMirror = (str) => (mirrored ? mirrorSpanishSideText(str) : str);
  const titleText = maybeMirror(play.title || '');
  const parts = [];

  if (stepIndex !== null && play.steps?.[stepIndex]) {
    const step = play.steps[stepIndex];
    parts.push(`${titleText}. Paso ${stepIndex + 1} de ${play.steps.length}: ${maybeMirror(step.label || `Paso ${stepIndex + 1}`)}.`);
    if (exp.detail) parts.push(exp.detail);
  } else {
    parts.push(`${titleText}.`);
    if (exp.goal) parts.push(`Objetivo: ${exp.goal}`);
    if (exp.detail) parts.push(exp.detail);
    if ((play.steps?.length || 0) >= 2) {
      const stepsSummary = play.steps
        .map((st, idx) => `Paso ${idx + 1}, ${maybeMirror(st.label || `movimiento ${idx + 1}`)}`)
        .join('. ');
      parts.push(`Secuencia: ${stepsSummary}.`);
    }
    if (exp.tip) parts.push(`Clave: ${exp.tip}`);
  }

  if (includeRoles && Array.isArray(assignments) && assignments.length > 0) {
    const rolePhrases = assignments
      .filter((a) => a && a.playerName && a.playerName !== 'Libre')
      .map((a) => `${ROLE_SPEECH_NAMES[a.role] || a.roleShort}: ${a.playerName}`);
    if (rolePhrases.length) {
      parts.push(`Reparto en el campo: ${rolePhrases.join(', ')}.`);
    }
  }

  return normalizeForSpeech(parts.join(' '));
}

/**
 * Identifica los 1–2 jugadores protagonistas del paso actual (`stepIndex`) para iluminarlos
 * con un halo durante la Charla guiada sincronizada (animación + voz paso a paso).
 */
export function getStepSpotlightPlayerIds(play, stepIndex = 0, assignments = [], homeTokens = [], { mirrored = false } = {}) {
  const rawStep = play?.steps?.[stepIndex];
  if (!rawStep) return [];
  const step = mirrored ? mirrorStepHorizontally(rawStep) : rawStep;
  const tokens = Array.isArray(homeTokens) && homeTokens.length
    ? homeTokens.filter((t) => t && t.playerId)
    : (assignments || []).filter((a) => a && a.playerId).map((a) => ({
        playerId: a.playerId,
        x: a.x,
        y: a.y,
        playRole: a.role,
      }));
  if (!tokens.length) return [];

  const dist = (a, b) => Math.hypot((a.x ?? 0.5) - (b.x ?? 0.5), (a.y ?? 0.5) - (b.y ?? 0.5));
  const picked = [];
  const addId = (pid) => {
    if (pid && !picked.includes(pid)) picked.push(pid);
  };

  // 1) Jugador más cercano al balón en este paso
  if (step.ball) {
    const nearestBall = [...tokens].sort((a, b) => dist(a, step.ball) - dist(b, step.ball))[0];
    if (nearestBall && dist(nearestBall, step.ball) <= 0.24) {
      addId(nearestBall.playerId);
    }
  }

  // 2) Jugador protagonista en origen o destino del primer vector clave (pase / desmarque)
  const vecs = Array.isArray(step.vectors) ? step.vectors : [];
  for (const v of vecs) {
    if (picked.length >= 2) break;
    if (v?.start) {
      const nearStart = [...tokens].sort((a, b) => dist(a, v.start) - dist(b, v.start))[0];
      if (nearStart && dist(nearStart, v.start) <= 0.16) addId(nearStart.playerId);
    }
    if (picked.length >= 2) break;
    if (v?.end) {
      const nearEnd = [...tokens].sort((a, b) => dist(a, v.end) - dist(b, v.end))[0];
      if (nearEnd && dist(nearEnd, v.end) <= 0.22) addId(nearEnd.playerId);
    }
  }

  // 3) Fallback por prioridad de rol táctico en el paso
  if (!picked.length) {
    const priorityRoles = stepIndex === 0
      ? ['LANZADOR_ABP', 'SALIDA_BASE', 'APOYO_CORTO', 'RUPTURA']
      : ['REMATE_1P', 'REMATE_2P', 'RUPTURA', 'RECHACE', 'LANZADOR_ABP'];
    for (const role of priorityRoles) {
      const match = (assignments || []).find((a) => a.role === role && a.playerId);
      if (match) addId(match.playerId);
      if (picked.length >= 2) break;
    }
  }

  return picked.slice(0, 2);
}

/**
 * Construye una locución breve y didáctica específica para un único paso (`stepIndex`)
 * dentro de la Charla guiada sincronizada, respetando el espejo `⇄` y los nombres reales de los 7.
 */
export function buildPlayStepNarration(play, stepIndex = 0, { assignments = [], mirrored = false, spotlightPlayerIds = [] } = {}) {
  if (!play) return '';
  const total = Math.max(1, play.steps?.length || 1);
  const idx = Math.max(0, Math.min(stepIndex, total - 1));
  const step = play.steps?.[idx] || {};
  const exp = getPlayExplanation(play, { mirrored });
  const maybeMirror = (str) => (mirrored ? mirrorSpanishSideText(str) : str);
  const stepLabel = maybeMirror(step.label || `Paso ${idx + 1}`);
  const titleText = maybeMirror(play.title || '');
  const parts = [];

  if (idx === 0) {
    parts.push(`${titleText}.`);
    if (exp.goal) parts.push(exp.goal);
    parts.push(`Paso 1 de ${total}: ${stepLabel}.`);
  } else {
    parts.push(`Paso ${idx + 1} de ${total}: ${stepLabel}.`);
  }

  // Protagonistas destacados en este paso con nombres reales
  const validAssigns = (assignments || []).filter((a) => a && a.playerName && a.playerName !== 'Libre');
  const spotlightSet = new Set(spotlightPlayerIds || []);
  const focusAssigns = spotlightSet.size > 0
    ? validAssigns.filter((a) => spotlightSet.has(a.playerId))
    : validAssigns.filter((a) => a.role !== 'CIERRE').slice(0, 2);

  if (focusAssigns.length > 0) {
    const actorPhrases = focusAssigns
      .slice(0, 2)
      .map((a) => `${a.playerName} en ${ROLE_SPEECH_NAMES[a.role] || a.roleShort}`);
    parts.push(`Atención a ${actorPhrases.join(' y ')}.`);
  }

  // En el paso intermedio o último, añade la consigna clave sin repetir todo el bloque
  if (idx === total - 1 && exp.tip) {
    parts.push(`Clave final: ${exp.tip}`);
  } else if (idx === 0 && total === 1 && exp.detail) {
    parts.push(exp.detail);
  }

  return normalizeForSpeech(parts.join(' '));
}

function foldSearchText(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtra y ordena el catálogo de jugadas por filtro (`ALL` | `PLAN` | `FAV` | `RIVAL` | fase),
 * buscador instantáneo sin tildes y prioridad del Plan de partido.
 */
export function filterPlaybookItems(playbook = [], { filter = 'ALL', search = '', matchPlanIds = [], rankedMap = null } = {}) {
  const list = Array.isArray(playbook) ? playbook : [];
  const planSet = new Set(Array.isArray(matchPlanIds) ? matchPlanIds : []);
  const q = foldSearchText(search);

  let base = list;
  if (filter === 'PLAN') {
    base = list.filter((p) => planSet.has(p.id));
  } else if (filter === 'FAV') {
    base = list.filter((p) => Boolean(p.favorite));
  } else if (filter === 'RIVAL' && rankedMap) {
    base = list
      .filter((p) => rankedMap.get(p.id)?.matchesRival)
      .sort((a, b) => (rankedMap.get(b.id)?.score || 0) - (rankedMap.get(a.id)?.score || 0));
  } else if (filter && filter !== 'ALL') {
    base = list.filter((p) => p.phase === filter);
  }

  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    base = base.filter((p) => {
      const seedExp = PLAY_EXPLANATIONS[p.id];
      const haystack = foldSearchText([
        p.code,
        p.title,
        p.phase,
        p.notes,
        p.explanation,
        p.rivalTip,
        seedExp?.goal,
        seedExp?.detail,
        seedExp?.tip,
        ...(p.steps || []).map((s) => s?.label || ''),
      ].filter(Boolean).join(' '));
      return terms.every((t) => haystack.includes(t));
    });
  }

  // En vista general (`ALL`), fija las jugadas del Plan de partido arriba del todo
  if (filter === 'ALL' && planSet.size > 0) {
    const inPlan = base.filter((p) => planSet.has(p.id));
    const rest = base.filter((p) => !planSet.has(p.id));
    return [...inPlan, ...rest];
  }

  return base;
}

/**
 * Fusiona jugadas semilla faltantes y completa metadatos `vsFormations`/`vsBlocks`/`vsTags`
 * y explicaciones didácticas sin borrar las ediciones, bloqueos de rol ni jugadas propias.
 */
export function mergeMissingSeedPlays(existingPlays, teamId = DEFAULT_TEAM_ID) {
  const seeds = createSeedPlaybook(teamId);
  if (!Array.isArray(existingPlays) || existingPlays.length === 0) return seeds;
  const enriched = existingPlays.map((p) => {
    const meta = SEED_RIVAL_META[p.id];
    const seedExp = PLAY_EXPLANATIONS[p.id];
    if (!meta && !seedExp) return p.lockedRoles ? p : { ...p, lockedRoles: {} };
    return {
      ...p,
      lockedRoles: p.lockedRoles && typeof p.lockedRoles === 'object' ? p.lockedRoles : {},
      vsFormations: Array.isArray(p.vsFormations) ? p.vsFormations : meta?.vsFormations,
      vsBlocks: Array.isArray(p.vsBlocks) ? p.vsBlocks : meta?.vsBlocks,
      vsTags: Array.isArray(p.vsTags) ? p.vsTags : meta?.vsTags,
      rivalTip: p.rivalTip || meta?.rivalTip,
      explanation: p.explanation || seedExp?.detail || '',
    };
  });
  const ids = new Set(enriched.map((p) => p.id));
  const extras = seeds.filter((s) => !ids.has(s.id));
  return extras.length ? [...enriched, ...extras] : enriched;
}

export function createSeedPlaybook(teamId = DEFAULT_TEAM_ID) {
  const make = (def) =>
    stampEntity(
      {
        isSeed: true,
        lockedRoles: {},
        ...(SEED_RIVAL_META[def.id] || {}),
        explanation: PLAY_EXPLANATIONS[def.id]?.detail || '',
        ...def,
      },
      teamId
    );
  return [
    // ================= ABP (3) =================
    make({
      id: 'play_abp_cor_01',
      code: 'ABP-COR-01-CORTO',
      title: 'Córner corto 2×1 + centro tenso',
      phase: 'ABP',
      sub: 'COR-OF',
      favorite: true,
      tags: ['3-3', 'ABP'],
      notes: 'Atrae dos marcas al corto. Si no sale pared, centro rápido al primer palo.',
      steps: [
        {
          label: 'Saque corto 2×1',
          ball: { x: 0.96, y: 0.06 },
          zones: [{ x0: 0.78, y0: 0.03, x1: 0.97, y1: 0.25, color: '#22c55e', label: '2×1 CORTO', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',    slot: 'C',  x: 0.48, y: 0.44 },
            { role: 'RECHACE',      slot: 'DD', x: 0.66, y: 0.54 },
            { role: 'LANZADOR_ABP', slot: 'EI', x: 0.96, y: 0.05 },
            { role: 'APOYO_CORTO',  slot: 'DI', x: 0.83, y: 0.14 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.87, y: 0.40 },
            { role: 'REMATE_2P',    slot: 'ED', x: 0.84, y: 0.63 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.50 }, { slot: 'DD', x: 0.89, y: 0.24 },
            { slot: 'DI', x: 0.90, y: 0.42 }, { slot: 'C',  x: 0.89, y: 0.56 },
            { slot: 'EI', x: 0.80, y: 0.36 }, { slot: 'ED', x: 0.72, y: 0.52 },
            { slot: 'DC', x: 0.58, y: 0.46 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.95, y: 0.07 }, end: { x: 0.84, y: 0.14 }, color: '#facc15', width: 3.4 },
            { type: 'curve',  start: { x: 0.82, y: 0.16 }, control: { x: 0.82, y: 0.30 }, end: { x: 0.89, y: 0.42 }, color: '#22c55e', width: 3.2 },
            { type: 'dashed', start: { x: 0.85, y: 0.62 }, end: { x: 0.91, y: 0.49 }, color: '#ffffff', width: 2.8 },
          ],
        },
        {
          label: 'Centro al primer palo',
          ball: { x: 0.89, y: 0.42 },
          zones: [{ x0: 0.84, y0: 0.34, x1: 0.97, y1: 0.58, color: '#facc15', label: 'ZONA REMATE', shape: 'ellipse' }],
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
            { slot: 'P',  x: 0.96, y: 0.49 }, { slot: 'DD', x: 0.89, y: 0.29 },
            { slot: 'DI', x: 0.92, y: 0.44 }, { slot: 'C',  x: 0.92, y: 0.55 },
            { slot: 'EI', x: 0.83, y: 0.41 }, { slot: 'ED', x: 0.76, y: 0.53 },
            { slot: 'DC', x: 0.60, y: 0.46 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.90, y: 0.42 }, end: { x: 0.98, y: 0.48 }, color: '#facc15', width: 3.6 },
          ],
        },
      ],
    }),
    make({
      id: 'play_abp_cor_02',
      code: 'ABP-COR-02-BLOQ',
      title: 'Córner largo con bloqueo al 2.º palo',
      phase: 'ABP',
      sub: 'COR-OF',
      favorite: false,
      tags: ['ABP', 'BLOQUEO'],
      notes: 'Bloqueo en el área pequeña para liberar al rematador que llega lanzado desde atrás.',
      steps: [
        {
          label: 'Preparar bloqueo',
          ball: { x: 0.96, y: 0.94 },
          zones: [{ x0: 0.82, y0: 0.22, x1: 0.96, y1: 0.44, color: '#38bdf8', label: '2.º PALO', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',    slot: 'C',  x: 0.48, y: 0.52 },
            { role: 'RECHACE',      slot: 'DI', x: 0.68, y: 0.44 },
            { role: 'LANZADOR_ABP', slot: 'ED', x: 0.96, y: 0.95 },
            { role: 'BLOQUEO',      slot: 'DD', x: 0.86, y: 0.46 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.88, y: 0.60 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.77, y: 0.28 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.51 }, { slot: 'DD', x: 0.90, y: 0.64 },
            { slot: 'DI', x: 0.89, y: 0.49 }, { slot: 'C',  x: 0.89, y: 0.36 },
            { slot: 'EI', x: 0.78, y: 0.54 }, { slot: 'ED', x: 0.72, y: 0.40 },
            { slot: 'DC', x: 0.56, y: 0.52 },
          ],
          vectors: [
            { type: 'curve',  start: { x: 0.95, y: 0.92 }, control: { x: 0.78, y: 0.65 }, end: { x: 0.89, y: 0.33 }, color: '#facc15', width: 3.4 },
            { type: 'dashed', start: { x: 0.77, y: 0.28 }, end: { x: 0.89, y: 0.32 }, color: '#22c55e', width: 3.0 },
          ],
        },
        {
          label: 'Entrada libre al remate',
          ball: { x: 0.89, y: 0.33 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',    slot: 'C',  x: 0.50, y: 0.50 },
            { role: 'RECHACE',      slot: 'DI', x: 0.72, y: 0.45 },
            { role: 'LANZADOR_ABP', slot: 'ED', x: 0.90, y: 0.86 },
            { role: 'BLOQUEO',      slot: 'DD', x: 0.89, y: 0.48 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.90, y: 0.60 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.89, y: 0.33 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.46 }, { slot: 'DD', x: 0.91, y: 0.62 },
            { slot: 'DI', x: 0.90, y: 0.50 }, { slot: 'C',  x: 0.89, y: 0.42 },
            { slot: 'EI', x: 0.81, y: 0.52 }, { slot: 'ED', x: 0.76, y: 0.43 },
            { slot: 'DC', x: 0.58, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.89, y: 0.34 }, end: { x: 0.98, y: 0.46 }, color: '#facc15', width: 3.6 },
          ],
        },
      ],
    }),
    make({
      id: 'play_abp_fal_01',
      code: 'ABP-FAL-01-FRON',
      title: 'Falta frontal con dejada lateral',
      phase: 'ABP',
      sub: 'FAL-DIR',
      favorite: false,
      tags: ['ABP', 'TIRO'],
      notes: 'El lanzador amaga tiro directo y pisa al costado para disparo limpio sorteando la barrera.',
      steps: [
        {
          label: 'Pisa y golpea',
          ball: { x: 0.69, y: 0.48 },
          zones: [{ x0: 0.64, y0: 0.60, x1: 0.76, y1: 0.76, color: '#eab308', label: 'DISPARO', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.38, y: 0.36 },
            { role: 'RECHACE',      slot: 'DD', x: 0.38, y: 0.64 },
            { role: 'LANZADOR_ABP', slot: 'C',  x: 0.67, y: 0.48 },
            { role: 'APOYO_CORTO',  slot: 'ED', x: 0.69, y: 0.67 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.83, y: 0.40 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.82, y: 0.24 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.46 }, { slot: 'DD', x: 0.80, y: 0.47 },
            { slot: 'DI', x: 0.80, y: 0.53 }, { slot: 'C',  x: 0.80, y: 0.59 },
            { slot: 'EI', x: 0.85, y: 0.32 }, { slot: 'ED', x: 0.74, y: 0.78 },
            { slot: 'DC', x: 0.55, y: 0.48 },
          ],
          vectors: [
            { type: 'line',  start: { x: 0.69, y: 0.50 }, end: { x: 0.69, y: 0.66 }, color: '#facc15', width: 3.2 },
            { type: 'curve', start: { x: 0.70, y: 0.68 }, control: { x: 0.84, y: 0.73 }, end: { x: 0.98, y: 0.54 }, color: '#22c55e', width: 3.6 },
            { type: 'dashed', start: { x: 0.82, y: 0.24 }, end: { x: 0.91, y: 0.40 }, color: '#ffffff', width: 2.6 },
          ],
        },
        {
          label: 'Rechace al 2.º palo',
          ball: { x: 0.92, y: 0.48 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.42, y: 0.36 },
            { role: 'RECHACE',      slot: 'DD', x: 0.44, y: 0.64 },
            { role: 'LANZADOR_ABP', slot: 'C',  x: 0.68, y: 0.48 },
            { role: 'APOYO_CORTO',  slot: 'ED', x: 0.72, y: 0.66 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.90, y: 0.46 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.90, y: 0.36 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.52 }, { slot: 'DD', x: 0.84, y: 0.46 },
            { slot: 'DI', x: 0.84, y: 0.54 }, { slot: 'C',  x: 0.82, y: 0.60 },
            { slot: 'EI', x: 0.88, y: 0.38 }, { slot: 'ED', x: 0.78, y: 0.72 },
            { slot: 'DC', x: 0.56, y: 0.48 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.90, y: 0.40 }, end: { x: 0.98, y: 0.46 }, color: '#facc15', width: 3.4 },
          ],
        },
      ],
    }),

    // ================= SAL (2) =================
    make({
      id: 'play_sal_pre_01',
      code: 'SAL-PRE-01-3HOM',
      title: 'Salida tercer hombre vs presión alta',
      phase: 'SAL',
      sub: 'PRE-ALT',
      favorite: true,
      tags: ['2-3-1', 'SALIDA'],
      notes: 'Atrae punta rival con portero, juega con DC de cara y activa al extremo libre.',
      steps: [
        {
          label: 'Fijar y descargar',
          ball: { x: 0.09, y: 0.50 },
          zones: [{ x0: 0.28, y0: 0.08, x1: 0.52, y1: 0.28, color: '#eab308', label: 'TERCER HOMBRE', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.25, y: 0.19 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.20, y: 0.50 },
            { role: 'RECHACE',     slot: 'DD', x: 0.25, y: 0.81 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.38, y: 0.42 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.47, y: 0.15 },
            { role: 'BLOQUEO',     slot: 'ED', x: 0.44, y: 0.79 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.72, y: 0.24 },
            { slot: 'DI', x: 0.72, y: 0.74 }, { slot: 'C',  x: 0.52, y: 0.22 },
            { slot: 'EI', x: 0.48, y: 0.52 }, { slot: 'ED', x: 0.52, y: 0.76 },
            { slot: 'DC', x: 0.29, y: 0.44 },
          ],
          vectors: [
            { type: 'line',  start: { x: 0.10, y: 0.49 }, end: { x: 0.36, y: 0.42 }, color: '#eab308', width: 3.4 },
            { type: 'line',  start: { x: 0.37, y: 0.41 }, end: { x: 0.26, y: 0.21 }, color: '#ffffff', width: 3.0 },
            { type: 'curve', start: { x: 0.26, y: 0.19 }, control: { x: 0.35, y: 0.10 }, end: { x: 0.46, y: 0.15 }, color: '#22c55e', width: 3.2 },
          ],
        },
        {
          label: 'Progresión por banda',
          ball: { x: 0.47, y: 0.15 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.34, y: 0.20 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.28, y: 0.50 },
            { role: 'RECHACE',     slot: 'DD', x: 0.32, y: 0.76 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.58, y: 0.46 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.56, y: 0.14 },
            { role: 'BLOQUEO',     slot: 'ED', x: 0.56, y: 0.78 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.76, y: 0.26 },
            { slot: 'DI', x: 0.76, y: 0.72 }, { slot: 'C',  x: 0.58, y: 0.30 },
            { slot: 'EI', x: 0.54, y: 0.54 }, { slot: 'ED', x: 0.58, y: 0.78 },
            { slot: 'DC', x: 0.42, y: 0.48 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.48, y: 0.15 }, end: { x: 0.70, y: 0.18 }, color: '#22c55e', width: 3.4 },
            { type: 'dashed', start: { x: 0.58, y: 0.46 }, end: { x: 0.74, y: 0.44 }, color: '#facc15', width: 2.8 },
          ],
        },
      ],
    }),
    make({
      id: 'play_sal_por_02',
      code: 'SAL-POR-02-AMP',
      title: 'Salida abierta 3-3 con extremos altos',
      phase: 'SAL',
      sub: 'SAQ-POR',
      favorite: false,
      tags: ['3-3', 'SALIDA'],
      notes: 'Abre centrales a las esquinas del área; el portero elige el carril contrario al punta rival.',
      steps: [
        {
          label: 'Amplitud máxima',
          ball: { x: 0.07, y: 0.50 },
          zones: [{ x0: 0.14, y0: 0.68, x1: 0.34, y1: 0.94, color: '#eab308', label: 'LADO LIBRE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.07, y: 0.50 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.22, y: 0.16 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.19, y: 0.50 },
            { role: 'RECHACE',     slot: 'DD', x: 0.22, y: 0.84 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.47, y: 0.14 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.44, y: 0.50 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.47, y: 0.86 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.72, y: 0.26 },
            { slot: 'DI', x: 0.72, y: 0.74 }, { slot: 'C',  x: 0.52, y: 0.46 },
            { slot: 'EI', x: 0.40, y: 0.22 }, { slot: 'ED', x: 0.42, y: 0.68 },
            { slot: 'DC', x: 0.25, y: 0.36 },
          ],
          vectors: [
            { type: 'line',  start: { x: 0.09, y: 0.52 }, end: { x: 0.21, y: 0.82 }, color: '#eab308', width: 3.4 },
            { type: 'curve', start: { x: 0.24, y: 0.85 }, control: { x: 0.36, y: 0.90 }, end: { x: 0.46, y: 0.86 }, color: '#22c55e', width: 3.2 },
          ],
        },
        {
          label: 'Conducción y pase interior',
          ball: { x: 0.34, y: 0.84 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.09, y: 0.50 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.28, y: 0.24 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.27, y: 0.54 },
            { role: 'RECHACE',     slot: 'DD', x: 0.35, y: 0.84 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.54, y: 0.16 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.50, y: 0.58 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.59, y: 0.88 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.75, y: 0.28 },
            { slot: 'DI', x: 0.75, y: 0.76 }, { slot: 'C',  x: 0.56, y: 0.52 },
            { slot: 'EI', x: 0.46, y: 0.30 }, { slot: 'ED', x: 0.46, y: 0.78 },
            { slot: 'DC', x: 0.36, y: 0.62 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.36, y: 0.82 }, end: { x: 0.49, y: 0.60 }, color: '#facc15', width: 3.4 },
            { type: 'dashed', start: { x: 0.59, y: 0.86 }, end: { x: 0.72, y: 0.80 }, color: '#22c55e', width: 3.0 },
          ],
        },
      ],
    }),

    // ================= ATA (2) =================
    make({
      id: 'play_ata_ban_01',
      code: 'ATA-BAN-01-2V1',
      title: 'Superioridad 2×1 en banda + pase atrás',
      phase: 'ATA',
      sub: 'POS-BAN',
      favorite: true,
      tags: ['2-3-1', 'ATAQUE'],
      notes: 'Dobla lateral por fuera para ganar línea de fondo y busca el pase atrás al punto de penalti.',
      steps: [
        {
          label: 'Doblaje por banda derecha',
          ball: { x: 0.62, y: 0.82 },
          zones: [{ x0: 0.60, y0: 0.72, x1: 0.90, y1: 0.96, color: '#38bdf8', label: '2×1 BANDA', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.12, y: 0.50 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.42, y: 0.46 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.48, y: 0.24 },
            { role: 'APOYO_CORTO', slot: 'DD', x: 0.58, y: 0.90 },
            { role: 'REMATE_2P',   slot: 'EI', x: 0.68, y: 0.22 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.63, y: 0.80 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.74, y: 0.50 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.80, y: 0.30 },
            { slot: 'DI', x: 0.78, y: 0.76 }, { slot: 'C',  x: 0.78, y: 0.52 },
            { slot: 'EI', x: 0.62, y: 0.36 }, { slot: 'ED', x: 0.66, y: 0.66 },
            { slot: 'DC', x: 0.48, y: 0.48 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.59, y: 0.90 }, end: { x: 0.86, y: 0.86 }, color: '#38bdf8', width: 3.2 },
            { type: 'line',   start: { x: 0.63, y: 0.81 }, end: { x: 0.84, y: 0.85 }, color: '#facc15', width: 3.4 },
          ],
        },
        {
          label: 'Centro atrás a zona limpia',
          ball: { x: 0.87, y: 0.85 },
          zones: [{ x0: 0.76, y0: 0.38, x1: 0.88, y1: 0.60, color: '#facc15', label: 'PASE ATRÁS', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.46, y: 0.48 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.54, y: 0.28 },
            { role: 'APOYO_CORTO', slot: 'DD', x: 0.87, y: 0.85 },
            { role: 'REMATE_2P',   slot: 'EI', x: 0.86, y: 0.34 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.72, y: 0.74 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.82, y: 0.50 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.55 }, { slot: 'DD', x: 0.89, y: 0.38 },
            { slot: 'DI', x: 0.90, y: 0.74 }, { slot: 'C',  x: 0.90, y: 0.58 },
            { slot: 'EI', x: 0.72, y: 0.42 }, { slot: 'ED', x: 0.74, y: 0.68 },
            { slot: 'DC', x: 0.54, y: 0.48 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.86, y: 0.84 }, end: { x: 0.82, y: 0.52 }, color: '#facc15', width: 3.6 },
            { type: 'line', start: { x: 0.83, y: 0.50 }, end: { x: 0.97, y: 0.46 }, color: '#22c55e', width: 3.2 },
          ],
        },
      ],
    }),
    make({
      id: 'play_ata_int_02',
      code: 'ATA-INT-02-CAMB',
      title: 'Cambio de orientación a 1×1 aislado',
      phase: 'ATA',
      sub: 'POS-CAM',
      favorite: false,
      tags: ['ATAQUE', '1v1'],
      notes: 'Hunde al rival en banda izquierda y gira rápido para aislar al extremo más hábil en la derecha.',
      steps: [
        {
          label: 'Atraer lado izquierdo',
          ball: { x: 0.58, y: 0.14 },
          zones: [{ x0: 0.58, y0: 0.70, x1: 0.86, y1: 0.94, color: '#38bdf8', label: '1×1 AISLADO', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.12, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DD', x: 0.46, y: 0.68 },
            { role: 'SALIDA_BASE', slot: 'C',  x: 0.49, y: 0.42 },
            { role: 'APOYO_CORTO', slot: 'DI', x: 0.58, y: 0.14 },
            { role: 'BLOQUEO',     slot: 'EI', x: 0.68, y: 0.24 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.72, y: 0.46 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.66, y: 0.85 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.48 }, { slot: 'DD', x: 0.76, y: 0.24 },
            { slot: 'DI', x: 0.78, y: 0.70 }, { slot: 'C',  x: 0.76, y: 0.42 },
            { slot: 'EI', x: 0.60, y: 0.22 }, { slot: 'ED', x: 0.62, y: 0.46 },
            { slot: 'DC', x: 0.48, y: 0.34 },
          ],
          vectors: [
            { type: 'line',  start: { x: 0.57, y: 0.16 }, end: { x: 0.50, y: 0.40 }, color: '#ffffff', width: 3.0 },
            { type: 'curve', start: { x: 0.50, y: 0.43 }, control: { x: 0.58, y: 0.66 }, end: { x: 0.66, y: 0.83 }, color: '#facc15', width: 3.6 },
          ],
        },
        {
          label: 'Atacar el 1×1 y definir',
          ball: { x: 0.76, y: 0.80 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DD', x: 0.50, y: 0.66 },
            { role: 'SALIDA_BASE', slot: 'C',  x: 0.54, y: 0.44 },
            { role: 'APOYO_CORTO', slot: 'DI', x: 0.58, y: 0.26 },
            { role: 'BLOQUEO',     slot: 'EI', x: 0.80, y: 0.34 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.84, y: 0.50 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.77, y: 0.80 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.53 }, { slot: 'DD', x: 0.82, y: 0.36 },
            { slot: 'DI', x: 0.83, y: 0.74 }, { slot: 'C',  x: 0.82, y: 0.54 },
            { slot: 'EI', x: 0.68, y: 0.38 }, { slot: 'ED', x: 0.70, y: 0.62 },
            { slot: 'DC', x: 0.52, y: 0.44 },
          ],
          vectors: [
            { type: 'curve', start: { x: 0.78, y: 0.79 }, control: { x: 0.86, y: 0.68 }, end: { x: 0.97, y: 0.48 }, color: '#22c55e', width: 3.4 },
          ],
        },
      ],
    }),

    // ================= T-OF (2) =================
    make({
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
          label: 'Conducción vertical',
          ball: { x: 0.35, y: 0.50 },
          zones: [{ x0: 0.56, y0: 0.14, x1: 0.84, y1: 0.86, color: '#f97316', label: '3×2 ESPACIO', shape: 'rect' }],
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
            { slot: 'P',  x: 0.93, y: 0.50 }, { slot: 'DD', x: 0.74, y: 0.36 },
            { slot: 'DI', x: 0.74, y: 0.64 }, { slot: 'C',  x: 0.44, y: 0.28 },
            { slot: 'EI', x: 0.41, y: 0.56 }, { slot: 'ED', x: 0.38, y: 0.78 },
            { slot: 'DC', x: 0.28, y: 0.42 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.36, y: 0.50 }, end: { x: 0.56, y: 0.50 }, color: '#f97316', width: 3.4 },
            { type: 'dashed', start: { x: 0.49, y: 0.19 }, end: { x: 0.77, y: 0.26 }, color: '#facc15', width: 3.0 },
            { type: 'dashed', start: { x: 0.49, y: 0.81 }, end: { x: 0.77, y: 0.72 }, color: '#facc15', width: 3.0 },
          ],
        },
        {
          label: 'Último pase y definición',
          ball: { x: 0.68, y: 0.50 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.34, y: 0.32 },
            { role: 'RECHACE',     slot: 'DD', x: 0.34, y: 0.68 },
            { role: 'SALIDA_BASE', slot: 'C',  x: 0.52, y: 0.50 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.77, y: 0.26 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.77, y: 0.72 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.69, y: 0.50 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.78, y: 0.40 },
            { slot: 'DI', x: 0.78, y: 0.60 }, { slot: 'C',  x: 0.58, y: 0.36 },
            { slot: 'EI', x: 0.54, y: 0.60 }, { slot: 'ED', x: 0.48, y: 0.74 },
            { slot: 'DC', x: 0.38, y: 0.46 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.70, y: 0.48 }, end: { x: 0.77, y: 0.28 }, color: '#facc15', width: 3.4 },
            { type: 'line', start: { x: 0.78, y: 0.27 }, end: { x: 0.97, y: 0.46 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),
    make({
      id: 'play_tof_rob_02',
      code: 'TOF-ROB-02-DIAG',
      title: 'Robo interior + diagonal a la espalda',
      phase: 'T-OF',
      sub: 'CON-DIA',
      favorite: false,
      tags: ['T-OF', 'ESPALDA'],
      notes: 'Tras interceptación en medio campo, balón al espacio en diagonal para el punta más rápido.',
      steps: [
        {
          label: 'Interceptación y mirada larga',
          ball: { x: 0.44, y: 0.34 },
          zones: [{ x0: 0.68, y0: 0.54, x1: 0.90, y1: 0.86, color: '#f97316', label: 'ESPALDA', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.26, y: 0.48 },
            { role: 'RECHACE',     slot: 'DD', x: 0.32, y: 0.72 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.44, y: 0.34 },
            { role: 'APOYO_CORTO', slot: 'EI', x: 0.52, y: 0.16 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.60, y: 0.52 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.60, y: 0.76 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.93, y: 0.50 }, { slot: 'DD', x: 0.66, y: 0.38 },
            { slot: 'DI', x: 0.66, y: 0.62 }, { slot: 'C',  x: 0.52, y: 0.46 },
            { slot: 'EI', x: 0.42, y: 0.26 }, { slot: 'ED', x: 0.40, y: 0.74 },
            { slot: 'DC', x: 0.30, y: 0.50 },
          ],
          vectors: [
            { type: 'curve',  start: { x: 0.45, y: 0.36 }, control: { x: 0.60, y: 0.54 }, end: { x: 0.79, y: 0.72 }, color: '#f97316', width: 3.4 },
            { type: 'dashed', start: { x: 0.61, y: 0.76 }, end: { x: 0.80, y: 0.73 }, color: '#facc15', width: 3.0 },
          ],
        },
        {
          label: 'Mano a mano',
          ball: { x: 0.81, y: 0.70 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.32, y: 0.48 },
            { role: 'RECHACE',     slot: 'DD', x: 0.40, y: 0.68 },
            { role: 'SALIDA_BASE', slot: 'DI', x: 0.48, y: 0.36 },
            { role: 'APOYO_CORTO', slot: 'EI', x: 0.60, y: 0.22 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.78, y: 0.46 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.81, y: 0.70 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.93, y: 0.54 }, { slot: 'DD', x: 0.78, y: 0.44 },
            { slot: 'DI', x: 0.76, y: 0.60 }, { slot: 'C',  x: 0.62, y: 0.50 },
            { slot: 'EI', x: 0.52, y: 0.34 }, { slot: 'ED', x: 0.52, y: 0.72 },
            { slot: 'DC', x: 0.38, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.82, y: 0.69 }, end: { x: 0.97, y: 0.49 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    // ================= DEF (2) =================
    make({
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
          label: 'Cierre lateral 2×1',
          ball: { x: 0.69, y: 0.15 },
          zones: [{ x0: 0.58, y0: 0.04, x1: 0.78, y1: 0.36, color: '#ef4444', label: 'TRAMPA 2×1', shape: 'ellipse' }],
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
            { slot: 'P',  x: 0.92, y: 0.50 }, { slot: 'DD', x: 0.71, y: 0.14 },
            { slot: 'DI', x: 0.74, y: 0.74 }, { slot: 'C',  x: 0.58, y: 0.26 },
            { slot: 'EI', x: 0.61, y: 0.48 }, { slot: 'ED', x: 0.59, y: 0.80 },
            { slot: 'DC', x: 0.46, y: 0.52 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.63, y: 0.16 }, end: { x: 0.69, y: 0.15 }, color: '#ef4444', width: 3.4 },
            { type: 'line',   start: { x: 0.62, y: 0.31 }, end: { x: 0.68, y: 0.17 }, color: '#ef4444', width: 3.2 },
            { type: 'dashed', start: { x: 0.46, y: 0.24 }, end: { x: 0.57, y: 0.26 }, color: '#facc15', width: 2.8 },
          ],
        },
        {
          label: 'Robo y salida inmediata',
          ball: { x: 0.66, y: 0.18 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.11, y: 0.50 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.42, y: 0.49 },
            { role: 'APOYO_CORTO', slot: 'DI', x: 0.50, y: 0.25 },
            { role: 'RECHACE',     slot: 'DD', x: 0.44, y: 0.68 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.66, y: 0.18 },
            { role: 'BLOQUEO',     slot: 'DC', x: 0.72, y: 0.44 },
            { role: 'SALIDA_BASE', slot: 'ED', x: 0.66, y: 0.66 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.93, y: 0.50 }, { slot: 'DD', x: 0.72, y: 0.18 },
            { slot: 'DI', x: 0.74, y: 0.70 }, { slot: 'C',  x: 0.58, y: 0.32 },
            { slot: 'EI', x: 0.60, y: 0.52 }, { slot: 'ED', x: 0.56, y: 0.78 },
            { slot: 'DC', x: 0.46, y: 0.52 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.67, y: 0.20 }, end: { x: 0.72, y: 0.42 }, color: '#22c55e', width: 3.4 },
          ],
        },
      ],
    }),
    make({
      id: 'play_def_blo_03',
      code: 'DEF-BLO-03-MED',
      title: 'Bloque medio compacto 3-2-1',
      phase: 'DEF',
      sub: 'BLO-MED',
      favorite: false,
      tags: ['3-2-1', 'DEFENSA'],
      notes: 'Cierra carril interior y obliga al rival a circular por fuera sin línea de pase vertical.',
      steps: [
        {
          label: 'Proteger carril central',
          ball: { x: 0.62, y: 0.50 },
          zones: [{ x0: 0.24, y0: 0.28, x1: 0.50, y1: 0.72, color: '#ef4444', label: 'EMBUDO CENTRAL', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.09, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.28, y: 0.24 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.25, y: 0.50 },
            { role: 'RECHACE',     slot: 'DD', x: 0.28, y: 0.76 },
            { role: 'APOYO_CORTO', slot: 'EI', x: 0.42, y: 0.36 },
            { role: 'SALIDA_BASE', slot: 'ED', x: 0.42, y: 0.64 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.54, y: 0.50 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.92, y: 0.50 }, { slot: 'DD', x: 0.68, y: 0.20 },
            { slot: 'DI', x: 0.68, y: 0.80 }, { slot: 'C',  x: 0.62, y: 0.50 },
            { slot: 'EI', x: 0.52, y: 0.16 }, { slot: 'ED', x: 0.52, y: 0.84 },
            { slot: 'DC', x: 0.35, y: 0.48 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.54, y: 0.50 }, end: { x: 0.62, y: 0.24 }, color: '#facc15', width: 2.8 },
            { type: 'line',   start: { x: 0.42, y: 0.36 }, end: { x: 0.44, y: 0.22 }, color: '#ef4444', width: 2.8 },
          ],
        },
        {
          label: 'Basculación a banda',
          ball: { x: 0.52, y: 0.16 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.09, y: 0.44 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.30, y: 0.18 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.27, y: 0.40 },
            { role: 'RECHACE',     slot: 'DD', x: 0.29, y: 0.62 },
            { role: 'APOYO_CORTO', slot: 'EI', x: 0.44, y: 0.22 },
            { role: 'SALIDA_BASE', slot: 'ED', x: 0.40, y: 0.50 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.54, y: 0.32 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.92, y: 0.50 }, { slot: 'DD', x: 0.66, y: 0.24 },
            { slot: 'DI', x: 0.68, y: 0.72 }, { slot: 'C',  x: 0.58, y: 0.42 },
            { slot: 'EI', x: 0.52, y: 0.16 }, { slot: 'ED', x: 0.52, y: 0.78 },
            { slot: 'DC', x: 0.36, y: 0.38 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.45, y: 0.21 }, end: { x: 0.51, y: 0.17 }, color: '#ef4444', width: 3.2 },
          ],
        },
      ],
    }),

    // ================= T-DF (1) =================
    make({
      id: 'play_tdf_rep_01',
      code: 'TDF-REP-01-PERD',
      title: 'Reacción tras pérdida + repliegue',
      phase: 'T-DF',
      sub: 'TRA-DEF',
      favorite: true,
      tags: ['T-DF', 'REPLIEGUE'],
      notes: 'El más cercano acosa 3 segundos para evitar pase largo; los demás cierran por dentro hacia portería.',
      steps: [
        {
          label: 'Acoso 3 s tras pérdida',
          ball: { x: 0.60, y: 0.62 },
          zones: [{ x0: 0.16, y0: 0.26, x1: 0.44, y1: 0.74, color: '#ec4899', label: 'PROTEGER EJE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.34, y: 0.32 },
            { role: 'RECHACE',     slot: 'DD', x: 0.36, y: 0.66 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.48, y: 0.50 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.62, y: 0.66 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.66, y: 0.52 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.60, y: 0.24 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.76, y: 0.30 },
            { slot: 'DI', x: 0.74, y: 0.70 }, { slot: 'C',  x: 0.60, y: 0.62 },
            { slot: 'EI', x: 0.46, y: 0.20 }, { slot: 'ED', x: 0.46, y: 0.80 },
            { slot: 'DC', x: 0.38, y: 0.48 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.65, y: 0.53 }, end: { x: 0.61, y: 0.60 }, color: '#ec4899', width: 3.4 },
            { type: 'dashed', start: { x: 0.60, y: 0.24 }, end: { x: 0.38, y: 0.38 }, color: '#ffffff', width: 3.0 },
            { type: 'dashed', start: { x: 0.48, y: 0.50 }, end: { x: 0.28, y: 0.50 }, color: '#facc15', width: 3.0 },
          ],
        },
        {
          label: 'Bloque cerrado delante del área',
          ball: { x: 0.48, y: 0.56 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.24, y: 0.28 },
            { role: 'RECHACE',     slot: 'DD', x: 0.24, y: 0.72 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.24, y: 0.50 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.40, y: 0.68 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.44, y: 0.50 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.38, y: 0.32 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.72, y: 0.30 },
            { slot: 'DI', x: 0.72, y: 0.70 }, { slot: 'C',  x: 0.50, y: 0.56 },
            { slot: 'EI', x: 0.44, y: 0.22 }, { slot: 'ED', x: 0.44, y: 0.80 },
            { slot: 'DC', x: 0.32, y: 0.48 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.44, y: 0.51 }, end: { x: 0.48, y: 0.55 }, color: '#ef4444', width: 3.2 },
          ],
        },
      ],
    }),

    // ================= NUEVAS JUGADAS ENSAYADAS F7 v2.14 (+6 => 18) =================
    make({
      id: 'play_abp_cen_01',
      code: 'ABP-CEN-01-SAQ',
      title: 'Saque de centro ensayado (atrás + diagonal)',
      phase: 'ABP',
      sub: 'SAQ-CEN',
      favorite: true,
      tags: ['ABP', 'SAQUE-CENTRO'],
      notes: 'Señal "Uno": el punta toca atrás al central; el extremo arranca por fuera en diagonal y el DC fija a los centrales rivales.',
      steps: [
        {
          label: 'Toque atrás + arranque extremos',
          ball: { x: 0.50, y: 0.50 },
          zones: [{ x0: 0.72, y0: 0.68, x1: 0.90, y1: 0.94, color: '#22c55e', label: 'ESPALDA', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.30, y: 0.30 },
            { role: 'SALIDA_BASE',  slot: 'C',  x: 0.34, y: 0.50 },
            { role: 'RECHACE',      slot: 'DD', x: 0.30, y: 0.70 },
            { role: 'APOYO_CORTO',  slot: 'EI', x: 0.48, y: 0.18 },
            { role: 'RUPTURA',      slot: 'ED', x: 0.48, y: 0.84 },
            { role: 'LANZADOR_ABP', slot: 'DC', x: 0.50, y: 0.50 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.74, y: 0.32 },
            { slot: 'DI', x: 0.74, y: 0.68 }, { slot: 'C',  x: 0.66, y: 0.50 },
            { slot: 'EI', x: 0.58, y: 0.22 }, { slot: 'ED', x: 0.58, y: 0.78 },
            { slot: 'DC', x: 0.56, y: 0.50 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.50, y: 0.50 }, end: { x: 0.35, y: 0.50 }, color: '#facc15', width: 3.4 },
            { type: 'dashed', start: { x: 0.48, y: 0.84 }, end: { x: 0.78, y: 0.82 }, color: '#22c55e', width: 3.2 },
            { type: 'dashed', start: { x: 0.50, y: 0.50 }, end: { x: 0.72, y: 0.44 }, color: '#ffffff', width: 2.8 },
          ],
        },
        {
          label: 'Envío tenso en diagonal al espacio',
          ball: { x: 0.36, y: 0.50 },
          zones: [{ x0: 0.76, y0: 0.38, x1: 0.92, y1: 0.62, color: '#facc15', label: 'REMATE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.12, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.36, y: 0.28 },
            { role: 'SALIDA_BASE',  slot: 'C',  x: 0.38, y: 0.50 },
            { role: 'RECHACE',      slot: 'DD', x: 0.44, y: 0.72 },
            { role: 'APOYO_CORTO',  slot: 'EI', x: 0.66, y: 0.24 },
            { role: 'RUPTURA',      slot: 'ED', x: 0.76, y: 0.84 },
            { role: 'LANZADOR_ABP', slot: 'DC', x: 0.72, y: 0.46 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DD', x: 0.76, y: 0.34 },
            { slot: 'DI', x: 0.74, y: 0.66 }, { slot: 'C',  x: 0.62, y: 0.52 },
            { slot: 'EI', x: 0.54, y: 0.26 }, { slot: 'ED', x: 0.58, y: 0.74 },
            { slot: 'DC', x: 0.46, y: 0.50 },
          ],
          vectors: [
            { type: 'curve', start: { x: 0.38, y: 0.50 }, control: { x: 0.58, y: 0.74 }, end: { x: 0.80, y: 0.82 }, color: '#facc15', width: 3.6 },
            { type: 'dashed', start: { x: 0.72, y: 0.46 }, end: { x: 0.84, y: 0.54 }, color: '#22c55e', width: 3.0 },
          ],
        },
        {
          label: 'Centro atrás al primer palo o 2.º',
          ball: { x: 0.82, y: 0.82 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.46, y: 0.34 },
            { role: 'SALIDA_BASE',  slot: 'C',  x: 0.54, y: 0.52 },
            { role: 'RECHACE',      slot: 'DD', x: 0.66, y: 0.70 },
            { role: 'APOYO_CORTO',  slot: 'EI', x: 0.84, y: 0.34 },
            { role: 'RUPTURA',      slot: 'ED', x: 0.83, y: 0.83 },
            { role: 'LANZADOR_ABP', slot: 'DC', x: 0.86, y: 0.54 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.54 }, { slot: 'DD', x: 0.84, y: 0.40 },
            { slot: 'DI', x: 0.82, y: 0.72 }, { slot: 'C',  x: 0.74, y: 0.56 },
            { slot: 'EI', x: 0.62, y: 0.30 }, { slot: 'ED', x: 0.68, y: 0.76 },
            { slot: 'DC', x: 0.54, y: 0.48 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.83, y: 0.82 }, end: { x: 0.86, y: 0.54 }, color: '#facc15', width: 3.4 },
            { type: 'line', start: { x: 0.86, y: 0.54 }, end: { x: 0.96, y: 0.48 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_abp_ban_01',
      code: 'ABP-BAN-01-LAR',
      title: 'Saque de banda ofensivo (pared + 2.º palo)',
      phase: 'ABP',
      sub: 'SAQ-BAN',
      favorite: true,
      tags: ['ABP', 'BANDA'],
      notes: 'El delantero viene a recibir de cara (sin fuera de juego en banda), devuelve al sacador y el extremo contrario entra libre al 2.º palo.',
      steps: [
        {
          label: 'Apoyo de cara + desmarque profundo',
          ball: { x: 0.72, y: 0.98 },
          zones: [{ x0: 0.78, y0: 0.24, x1: 0.94, y1: 0.54, color: '#22c55e', label: '2.º PALO', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.46, y: 0.34 },
            { role: 'RECHACE',      slot: 'C',  x: 0.62, y: 0.56 },
            { role: 'LANZADOR_ABP', slot: 'DD', x: 0.72, y: 0.96 },
            { role: 'APOYO_CORTO',  slot: 'ED', x: 0.78, y: 0.82 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.84, y: 0.64 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.76, y: 0.28 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.52 }, { slot: 'DI', x: 0.82, y: 0.76 },
            { slot: 'DD', x: 0.84, y: 0.56 }, { slot: 'C',  x: 0.72, y: 0.68 },
            { slot: 'ED', x: 0.74, y: 0.86 }, { slot: 'EI', x: 0.70, y: 0.36 },
            { slot: 'DC', x: 0.52, y: 0.48 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.72, y: 0.96 }, end: { x: 0.78, y: 0.82 }, color: '#facc15', width: 3.4 },
            { type: 'dashed', start: { x: 0.72, y: 0.96 }, end: { x: 0.82, y: 0.92 }, color: '#38bdf8', width: 3.0 },
            { type: 'dashed', start: { x: 0.76, y: 0.28 }, end: { x: 0.88, y: 0.40 }, color: '#22c55e', width: 3.2 },
          ],
        },
        {
          label: 'Devolución de cara al sacador en carrera',
          ball: { x: 0.78, y: 0.82 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.48, y: 0.36 },
            { role: 'RECHACE',      slot: 'C',  x: 0.66, y: 0.54 },
            { role: 'LANZADOR_ABP', slot: 'DD', x: 0.82, y: 0.92 },
            { role: 'APOYO_CORTO',  slot: 'ED', x: 0.77, y: 0.80 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.88, y: 0.62 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.84, y: 0.36 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.54 }, { slot: 'DI', x: 0.84, y: 0.78 },
            { slot: 'DD', x: 0.86, y: 0.58 }, { slot: 'C',  x: 0.76, y: 0.68 },
            { slot: 'ED', x: 0.76, y: 0.84 }, { slot: 'EI', x: 0.78, y: 0.42 },
            { slot: 'DC', x: 0.54, y: 0.48 },
          ],
          vectors: [
            { type: 'line',  start: { x: 0.77, y: 0.80 }, end: { x: 0.82, y: 0.91 }, color: '#facc15', width: 3.4 },
            { type: 'curve', start: { x: 0.82, y: 0.92 }, control: { x: 0.92, y: 0.66 }, end: { x: 0.89, y: 0.40 }, color: '#22c55e', width: 3.6 },
          ],
        },
        {
          label: 'Centro tenso al 2.º palo y rechace frontal',
          ball: { x: 0.89, y: 0.40 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.16, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.50, y: 0.38 },
            { role: 'RECHACE',      slot: 'C',  x: 0.72, y: 0.54 },
            { role: 'LANZADOR_ABP', slot: 'DD', x: 0.86, y: 0.90 },
            { role: 'APOYO_CORTO',  slot: 'ED', x: 0.78, y: 0.74 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.90, y: 0.60 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.89, y: 0.40 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.48 }, { slot: 'DI', x: 0.88, y: 0.72 },
            { slot: 'DD', x: 0.88, y: 0.56 }, { slot: 'C',  x: 0.80, y: 0.64 },
            { slot: 'ED', x: 0.82, y: 0.84 }, { slot: 'EI', x: 0.84, y: 0.46 },
            { slot: 'DC', x: 0.56, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.89, y: 0.40 }, end: { x: 0.97, y: 0.48 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_abp_fal_02',
      code: 'ABP-FAL-02-LAT',
      title: 'Falta lateral con pantalla + doble remate',
      phase: 'ABP',
      sub: 'FAL-LAT',
      favorite: false,
      tags: ['ABP', 'FALTA'],
      notes: 'Señal "Pantalla": bloqueo en punto de penalti para liberar el desmarque al primer palo mientras el segundo palo cierra cualquier desvío.',
      steps: [
        {
          label: 'Colocación inicial y pantalla interior',
          ball: { x: 0.80, y: 0.90 },
          zones: [{ x0: 0.84, y0: 0.36, x1: 0.95, y1: 0.66, color: '#facc15', label: 'ZONA REMATE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.52, y: 0.44 },
            { role: 'RECHACE',      slot: 'C',  x: 0.70, y: 0.54 },
            { role: 'LANZADOR_ABP', slot: 'DD', x: 0.80, y: 0.90 },
            { role: 'BLOQUEO',      slot: 'ED', x: 0.82, y: 0.56 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.79, y: 0.64 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.80, y: 0.36 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.48 }, { slot: 'ED', x: 0.83, y: 0.80 },
            { slot: 'DI', x: 0.86, y: 0.64 }, { slot: 'C',  x: 0.86, y: 0.52 },
            { slot: 'DD', x: 0.86, y: 0.40 }, { slot: 'EI', x: 0.74, y: 0.48 },
            { slot: 'DC', x: 0.56, y: 0.52 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.79, y: 0.64 }, end: { x: 0.90, y: 0.58 }, color: '#22c55e', width: 3.2 },
            { type: 'dashed', start: { x: 0.80, y: 0.36 }, end: { x: 0.90, y: 0.40 }, color: '#38bdf8', width: 3.0 },
            { type: 'curve',  start: { x: 0.80, y: 0.90 }, control: { x: 0.88, y: 0.74 }, end: { x: 0.90, y: 0.56 }, color: '#facc15', width: 3.6 },
          ],
        },
        {
          label: 'Centro cerrado entre portero y defensa',
          ball: { x: 0.90, y: 0.56 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.54, y: 0.46 },
            { role: 'RECHACE',      slot: 'C',  x: 0.74, y: 0.54 },
            { role: 'LANZADOR_ABP', slot: 'DD', x: 0.81, y: 0.88 },
            { role: 'BLOQUEO',      slot: 'ED', x: 0.84, y: 0.54 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.90, y: 0.58 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.90, y: 0.40 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.50 }, { slot: 'ED', x: 0.83, y: 0.78 },
            { slot: 'DI', x: 0.88, y: 0.62 }, { slot: 'C',  x: 0.86, y: 0.52 },
            { slot: 'DD', x: 0.89, y: 0.42 }, { slot: 'EI', x: 0.76, y: 0.50 },
            { slot: 'DC', x: 0.58, y: 0.52 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.90, y: 0.58 }, end: { x: 0.97, y: 0.50 }, color: '#22c55e', width: 3.6 },
          ],
        },
        {
          label: 'Plan B: golpeo al rechace en la frontal',
          ball: { x: 0.75, y: 0.54 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.56, y: 0.48 },
            { role: 'RECHACE',      slot: 'C',  x: 0.75, y: 0.54 },
            { role: 'LANZADOR_ABP', slot: 'DD', x: 0.80, y: 0.82 },
            { role: 'BLOQUEO',      slot: 'ED', x: 0.86, y: 0.58 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.91, y: 0.56 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.90, y: 0.40 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.50 }, { slot: 'ED', x: 0.82, y: 0.74 },
            { slot: 'DI', x: 0.88, y: 0.60 }, { slot: 'C',  x: 0.84, y: 0.52 },
            { slot: 'DD', x: 0.89, y: 0.42 }, { slot: 'EI', x: 0.78, y: 0.54 },
            { slot: 'DC', x: 0.60, y: 0.52 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.75, y: 0.54 }, end: { x: 0.97, y: 0.48 }, color: '#facc15', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_def_cor_01',
      code: 'DEF-COR-01-MIX',
      title: 'Defensa de córner rival (marca mixta + contra)',
      phase: 'DEF',
      sub: 'COR-DEF',
      favorite: true,
      tags: ['DEF', 'ABP'],
      notes: '1 jugador cubre corto/1.º palo, 1 en zona de área pequeña, 3 marcas pegadas al cuerpo y 1 delantero arriba listo para correr la contra.',
      steps: [
        {
          label: 'Organización mixta (1.º palo + zona + 3 marcas)',
          ball: { x: 0.03, y: 0.96 },
          zones: [{ x0: 0.06, y0: 0.34, x1: 0.22, y1: 0.68, color: '#ef4444', label: 'ZONA SEGURA', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.05, y: 0.48 },
            { role: 'BLOQUEO',     slot: 'DD', x: 0.12, y: 0.68 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.12, y: 0.52 },
            { role: 'RECHACE',     slot: 'DI', x: 0.14, y: 0.38 },
            { role: 'APOYO_CORTO', slot: 'ED', x: 0.20, y: 0.78 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.24, y: 0.54 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.46, y: 0.44 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.88, y: 0.50 }, { slot: 'ED', x: 0.04, y: 0.95 },
            { slot: 'DC', x: 0.15, y: 0.58 }, { slot: 'C',  x: 0.16, y: 0.42 },
            { slot: 'EI', x: 0.22, y: 0.66 }, { slot: 'DI', x: 0.34, y: 0.56 },
            { slot: 'DD', x: 0.46, y: 0.48 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.05, y: 0.48 }, end: { x: 0.12, y: 0.58 }, color: '#ef4444', width: 3.0 },
            { type: 'dashed', start: { x: 0.46, y: 0.44 }, end: { x: 0.68, y: 0.32 }, color: '#22c55e', width: 3.0 },
          ],
        },
        {
          label: 'Despeje hacia fuera + salida rápida',
          ball: { x: 0.26, y: 0.52 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'BLOQUEO',     slot: 'DD', x: 0.22, y: 0.68 },
            { role: 'COBERTURA',   slot: 'C',  x: 0.24, y: 0.50 },
            { role: 'RECHACE',     slot: 'DI', x: 0.24, y: 0.34 },
            { role: 'APOYO_CORTO', slot: 'ED', x: 0.38, y: 0.74 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.30, y: 0.50 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.62, y: 0.34 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.88, y: 0.50 }, { slot: 'ED', x: 0.20, y: 0.84 },
            { slot: 'DC', x: 0.22, y: 0.58 }, { slot: 'C',  x: 0.26, y: 0.44 },
            { slot: 'EI', x: 0.30, y: 0.66 }, { slot: 'DI', x: 0.40, y: 0.54 },
            { slot: 'DD', x: 0.56, y: 0.44 },
          ],
          vectors: [
            { type: 'curve', start: { x: 0.30, y: 0.50 }, control: { x: 0.46, y: 0.36 }, end: { x: 0.66, y: 0.32 }, color: '#facc15', width: 3.4 },
          ],
        },
      ],
    }),

    make({
      id: 'play_sal_pue_03',
      code: 'SAL-PUE-03-POR',
      title: 'Saque de puerta con portero 7.º apoyo',
      phase: 'SAL',
      sub: 'SAQ-PUE',
      favorite: false,
      tags: ['SAL', 'PORTERO'],
      notes: 'Si nos tapan los dos centrales, el portero ofrece apoyo por detrás para atraer al punta rival y lanzar al lado débil.',
      steps: [
        {
          label: 'Inicio corto a central abierto',
          ball: { x: 0.08, y: 0.50 },
          zones: [{ x0: 0.22, y0: 0.06, x1: 0.48, y1: 0.30, color: '#38bdf8', label: 'LADO DÉBIL', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.16, y: 0.78 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.18, y: 0.22 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.30, y: 0.54 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.46, y: 0.86 },
            { role: 'REMATE_2P',   slot: 'EI', x: 0.44, y: 0.16 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.56, y: 0.50 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DC', x: 0.28, y: 0.62 },
            { slot: 'EI', x: 0.30, y: 0.82 }, { slot: 'C',  x: 0.36, y: 0.52 },
            { slot: 'ED', x: 0.36, y: 0.28 }, { slot: 'DI', x: 0.58, y: 0.66 },
            { slot: 'DD', x: 0.58, y: 0.34 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.08, y: 0.50 }, end: { x: 0.16, y: 0.77 }, color: '#facc15', width: 3.4 },
            { type: 'dashed', start: { x: 0.08, y: 0.50 }, end: { x: 0.12, y: 0.46 }, color: '#38bdf8', width: 2.8 },
          ],
        },
        {
          label: 'Devolución al portero para girar orientación',
          ball: { x: 0.16, y: 0.78 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.12, y: 0.46 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.18, y: 0.80 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.24, y: 0.18 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.32, y: 0.58 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.48, y: 0.86 },
            { role: 'REMATE_2P',   slot: 'EI', x: 0.46, y: 0.14 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.58, y: 0.46 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DC', x: 0.22, y: 0.70 },
            { slot: 'EI', x: 0.30, y: 0.84 }, { slot: 'C',  x: 0.36, y: 0.60 },
            { slot: 'ED', x: 0.36, y: 0.36 }, { slot: 'DI', x: 0.58, y: 0.68 },
            { slot: 'DD', x: 0.58, y: 0.38 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.18, y: 0.79 }, end: { x: 0.13, y: 0.48 }, color: '#facc15', width: 3.4 },
            { type: 'line', start: { x: 0.12, y: 0.46 }, end: { x: 0.24, y: 0.19 }, color: '#22c55e', width: 3.4 },
          ],
        },
        {
          label: 'Progresión limpia por carril izquierdo',
          ball: { x: 0.26, y: 0.18 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.48 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.28, y: 0.74 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.28, y: 0.18 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.40, y: 0.44 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.56, y: 0.80 },
            { role: 'REMATE_2P',   slot: 'EI', x: 0.54, y: 0.14 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.64, y: 0.42 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DC', x: 0.28, y: 0.56 },
            { slot: 'EI', x: 0.38, y: 0.76 }, { slot: 'C',  x: 0.42, y: 0.52 },
            { slot: 'ED', x: 0.38, y: 0.30 }, { slot: 'DI', x: 0.62, y: 0.62 },
            { slot: 'DD', x: 0.62, y: 0.32 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.28, y: 0.18 }, end: { x: 0.53, y: 0.15 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_def_ult_04',
      code: 'DEF-ULT-04-CER',
      title: 'Cierre últimos minutos (bloque 3-3 compacto)',
      phase: 'DEF',
      sub: 'CIERRE',
      favorite: false,
      tags: ['DEF', 'CIERRE'],
      notes: 'Últimos 2 minutos con ventaja: líneas juntas a 10 m, cero faltas en frontal, despeje a banda y si recuperamos, llevar balón al córner.',
      steps: [
        {
          label: 'Bloque bajo compacto 3-3 sin huecos por dentro',
          ball: { x: 0.44, y: 0.52 },
          zones: [{ x0: 0.14, y0: 0.24, x1: 0.36, y1: 0.76, color: '#ef4444', label: 'BLINDAR EJE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.22, y: 0.26 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.20, y: 0.50 },
            { role: 'RECHACE',     slot: 'DD', x: 0.22, y: 0.74 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.36, y: 0.30 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.38, y: 0.52 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.36, y: 0.72 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.90, y: 0.50 }, { slot: 'DI', x: 0.60, y: 0.68 },
            { slot: 'DD', x: 0.60, y: 0.32 }, { slot: 'C',  x: 0.46, y: 0.52 },
            { slot: 'EI', x: 0.40, y: 0.16 }, { slot: 'ED', x: 0.40, y: 0.84 },
            { slot: 'DC', x: 0.30, y: 0.48 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.38, y: 0.52 }, end: { x: 0.44, y: 0.52 }, color: '#ef4444', width: 3.0 },
            { type: 'dashed', start: { x: 0.36, y: 0.72 }, end: { x: 0.38, y: 0.80 }, color: '#facc15', width: 2.8 },
          ],
        },
        {
          label: 'Robo + temporización segura en esquina',
          ball: { x: 0.78, y: 0.88 },
          zones: [{ x0: 0.70, y0: 0.76, x1: 0.96, y1: 0.98, color: '#22c55e', label: 'PROTEGER BALÓN', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.34, y: 0.34 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.38, y: 0.54 },
            { role: 'RECHACE',     slot: 'DD', x: 0.48, y: 0.74 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.54, y: 0.42 },
            { role: 'APOYO_CORTO', slot: 'DC', x: 0.70, y: 0.76 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.80, y: 0.88 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.52 }, { slot: 'DI', x: 0.82, y: 0.80 },
            { slot: 'DD', x: 0.74, y: 0.54 }, { slot: 'C',  x: 0.72, y: 0.72 },
            { slot: 'EI', x: 0.58, y: 0.36 }, { slot: 'ED', x: 0.64, y: 0.84 },
            { slot: 'DC', x: 0.44, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.70, y: 0.76 }, end: { x: 0.79, y: 0.87 }, color: '#22c55e', width: 3.2 },
          ],
        },
      ],
    }),

    // ================= NUEVAS v2.19 (8) =================
    make({
      id: 'play_tdf_inf_02',
      code: 'TDF-INF-02-AZUL',
      title: 'Inferioridad por tarjeta azul (cierre de eje)',
      phase: 'T-DF',
      sub: 'INFERIORIDAD',
      favorite: false,
      tags: ['T-DF', 'AZUL', 'BLOQUE'],
      notes: 'Bloque junto delante del área cerrando pase interior; orientar al rival hacia banda izquierda y respirar tras robo.',
      steps: [
        {
          label: 'Reorganización compacta protegiendo eje central',
          ball: { x: 0.56, y: 0.48 },
          zones: [{ x0: 0.16, y0: 0.28, x1: 0.42, y1: 0.72, color: '#ec4899', label: 'CERRAR EJE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.09, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.24, y: 0.28 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.23, y: 0.50 },
            { role: 'RECHACE',     slot: 'DD', x: 0.25, y: 0.70 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.40, y: 0.34 },
            { role: 'APOYO_CORTO', slot: 'ED', x: 0.40, y: 0.64 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.50, y: 0.52 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.92, y: 0.50 }, { slot: 'DI', x: 0.66, y: 0.70 },
            { slot: 'DD', x: 0.64, y: 0.30 }, { slot: 'C',  x: 0.56, y: 0.48 },
            { slot: 'EI', x: 0.46, y: 0.16 }, { slot: 'ED', x: 0.46, y: 0.84 },
            { slot: 'DC', x: 0.34, y: 0.48 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.50, y: 0.52 }, end: { x: 0.52, y: 0.36 }, color: '#ec4899', width: 3.0 },
            { type: 'line',   start: { x: 0.56, y: 0.48 }, end: { x: 0.46, y: 0.18 }, color: '#facc15', width: 3.0 },
          ],
        },
        {
          label: 'Orientación a banda izquierda + salida controlada',
          ball: { x: 0.44, y: 0.18 },
          zones: [{ x0: 0.30, y0: 0.04, x1: 0.52, y1: 0.30, color: '#22c55e', label: 'ROBO EN BANDA', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.46 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.28, y: 0.18 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.25, y: 0.42 },
            { role: 'RECHACE',     slot: 'DD', x: 0.27, y: 0.62 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.41, y: 0.20 },
            { role: 'APOYO_CORTO', slot: 'ED', x: 0.42, y: 0.52 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.54, y: 0.34 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.92, y: 0.50 }, { slot: 'DI', x: 0.62, y: 0.62 },
            { slot: 'DD', x: 0.60, y: 0.24 }, { slot: 'C',  x: 0.50, y: 0.38 },
            { slot: 'EI', x: 0.44, y: 0.16 }, { slot: 'ED', x: 0.48, y: 0.78 },
            { slot: 'DC', x: 0.32, y: 0.40 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.41, y: 0.20 }, end: { x: 0.53, y: 0.34 }, color: '#22c55e', width: 3.4 },
          ],
        },
      ],
    }),

    make({
      id: 'play_tdf_con_03',
      code: 'TDF-CON-03-PRE',
      title: 'Contrapresión 4 segundos tras pérdida en ataque',
      phase: 'T-DF',
      sub: 'CONTRAPRESION',
      favorite: false,
      tags: ['T-DF', 'PRESION'],
      notes: 'Pérdida en banda derecha rival: doble acoso inmediato durante cuatro segundos y cierre de pase interior.',
      steps: [
        {
          label: 'Pérdida en ataque + acoso inmediato 2×1',
          ball: { x: 0.74, y: 0.80 },
          zones: [{ x0: 0.64, y0: 0.64, x1: 0.88, y1: 0.96, color: '#ec4899', label: 'JAULA 4 SEG', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.20, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.48, y: 0.36 },
            { role: 'RECHACE',     slot: 'DD', x: 0.54, y: 0.72 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.64, y: 0.58 },
            { role: 'APOYO_CORTO', slot: 'ED', x: 0.72, y: 0.84 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.78, y: 0.72 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.68, y: 0.30 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DI', x: 0.76, y: 0.80 },
            { slot: 'C',  x: 0.72, y: 0.54 }, { slot: 'DD', x: 0.76, y: 0.28 },
            { slot: 'ED', x: 0.60, y: 0.82 }, { slot: 'EI', x: 0.58, y: 0.24 },
            { slot: 'DC', x: 0.48, y: 0.50 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.72, y: 0.84 }, end: { x: 0.75, y: 0.81 }, color: '#ec4899', width: 3.2 },
            { type: 'dashed', start: { x: 0.78, y: 0.72 }, end: { x: 0.75, y: 0.74 }, color: '#ec4899', width: 3.0 },
            { type: 'dashed', start: { x: 0.64, y: 0.58 }, end: { x: 0.70, y: 0.56 }, color: '#facc15', width: 2.8 },
          ],
        },
        {
          label: 'Robo alto + finalización directa',
          ball: { x: 0.76, y: 0.70 },
          zones: [{ x0: 0.78, y0: 0.36, x1: 0.96, y1: 0.64, color: '#22c55e', label: 'REMATE RÁPIDO', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.22, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.52, y: 0.40 },
            { role: 'RECHACE',     slot: 'DD', x: 0.60, y: 0.74 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.70, y: 0.56 },
            { role: 'APOYO_CORTO', slot: 'ED', x: 0.76, y: 0.78 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.86, y: 0.54 },
            { role: 'SALIDA_BASE', slot: 'EI', x: 0.84, y: 0.34 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.50 }, { slot: 'DI', x: 0.78, y: 0.82 },
            { slot: 'C',  x: 0.78, y: 0.58 }, { slot: 'DD', x: 0.80, y: 0.34 },
            { slot: 'ED', x: 0.64, y: 0.80 }, { slot: 'EI', x: 0.60, y: 0.28 },
            { slot: 'DC', x: 0.50, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.76, y: 0.72 }, end: { x: 0.85, y: 0.54 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_sal_lar_04',
      code: 'SAL-LAR-04-DES',
      title: 'Salida larga + descarga y segunda jugada',
      phase: 'SAL',
      sub: 'LARGO',
      favorite: false,
      tags: ['SAL', 'DIRECTO'],
      notes: 'Ante presión hombre a hombre, balón largo al delantero en banda derecha y ataque inmediato de la descarga.',
      steps: [
        {
          label: 'Envío largo al delantero en carril derecho',
          ball: { x: 0.12, y: 0.50 },
          zones: [{ x0: 0.54, y0: 0.58, x1: 0.76, y1: 0.90, color: '#eab308', label: 'ZONA CAÍDA', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.11, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.26, y: 0.26 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.26, y: 0.72 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.48, y: 0.54 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.66, y: 0.76 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.58, y: 0.88 },
            { role: 'REMATE_2P',   slot: 'EI', x: 0.56, y: 0.30 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DC', x: 0.24, y: 0.56 },
            { slot: 'EI', x: 0.30, y: 0.74 }, { slot: 'ED', x: 0.30, y: 0.26 },
            { slot: 'C',  x: 0.50, y: 0.52 }, { slot: 'DI', x: 0.70, y: 0.72 },
            { slot: 'DD', x: 0.70, y: 0.34 },
          ],
          vectors: [
            { type: 'curve',  start: { x: 0.12, y: 0.50 }, control: { x: 0.38, y: 0.66 }, end: { x: 0.65, y: 0.76 }, color: '#facc15', width: 3.4 },
            { type: 'dashed', start: { x: 0.48, y: 0.54 }, end: { x: 0.58, y: 0.64 }, color: '#38bdf8', width: 2.8 },
          ],
        },
        {
          label: 'Descarga de cara + ruptura al espacio',
          ball: { x: 0.58, y: 0.64 },
          zones: [{ x0: 0.72, y0: 0.18, x1: 0.92, y1: 0.52, color: '#22c55e', label: 'ESPALDA LIBRE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.38, y: 0.34 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.40, y: 0.70 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.58, y: 0.64 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.68, y: 0.74 },
            { role: 'RUPTURA',     slot: 'ED', x: 0.78, y: 0.84 },
            { role: 'REMATE_2P',   slot: 'EI', x: 0.78, y: 0.36 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DC', x: 0.42, y: 0.52 },
            { slot: 'EI', x: 0.50, y: 0.72 }, { slot: 'ED', x: 0.48, y: 0.32 },
            { slot: 'C',  x: 0.62, y: 0.58 }, { slot: 'DI', x: 0.72, y: 0.72 },
            { slot: 'DD', x: 0.76, y: 0.44 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.58, y: 0.64 }, end: { x: 0.79, y: 0.38 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_sal_ban_05',
      code: 'SAL-BAN-05-DEF',
      title: 'Saque de banda defensivo con triángulo seguro',
      phase: 'SAL',
      sub: 'BANDA-DEF',
      favorite: false,
      tags: ['SAL', 'BANDA'],
      notes: 'Triángulo en banda izquierda propia: apoyo cercano, línea paralela o descarga atrás al portero para girar a la derecha.',
      steps: [
        {
          label: 'Triángulo seguro en banda izquierda propia',
          ball: { x: 0.24, y: 0.03 },
          zones: [{ x0: 0.12, y0: 0.03, x1: 0.42, y1: 0.30, color: '#eab308', label: 'TRIÁNGULO', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.12, y: 0.42 },
            { role: 'LANZADOR_ABP', slot: 'DI', x: 0.24, y: 0.04 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.26, y: 0.20 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.22, y: 0.74 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.42, y: 0.10 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.46, y: 0.84 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.54, y: 0.46 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'ED', x: 0.34, y: 0.14 },
            { slot: 'DC', x: 0.28, y: 0.30 }, { slot: 'C',  x: 0.42, y: 0.36 },
            { slot: 'EI', x: 0.46, y: 0.68 }, { slot: 'DD', x: 0.62, y: 0.26 },
            { slot: 'DI', x: 0.62, y: 0.64 },
          ],
          vectors: [
            { type: 'line',  start: { x: 0.24, y: 0.04 }, end: { x: 0.26, y: 0.20 }, color: '#facc15', width: 3.2 },
            { type: 'line',  start: { x: 0.26, y: 0.20 }, end: { x: 0.13, y: 0.41 }, color: '#38bdf8', width: 3.2 },
            { type: 'curve', start: { x: 0.12, y: 0.42 }, control: { x: 0.16, y: 0.60 }, end: { x: 0.24, y: 0.74 }, color: '#22c55e', width: 3.2 },
          ],
        },
        {
          label: 'Giro con portero hacia carril derecho libre',
          ball: { x: 0.25, y: 0.74 },
          zones: [{ x0: 0.34, y0: 0.68, x1: 0.64, y1: 0.96, color: '#22c55e', label: 'SALIDA LIBRE', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.11, y: 0.50 },
            { role: 'LANZADOR_ABP', slot: 'DI', x: 0.26, y: 0.16 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.36, y: 0.48 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.26, y: 0.76 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.50, y: 0.18 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.54, y: 0.86 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.62, y: 0.54 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'ED', x: 0.38, y: 0.28 },
            { slot: 'DC', x: 0.32, y: 0.52 }, { slot: 'C',  x: 0.46, y: 0.48 },
            { slot: 'EI', x: 0.48, y: 0.74 }, { slot: 'DD', x: 0.66, y: 0.34 },
            { slot: 'DI', x: 0.66, y: 0.68 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.26, y: 0.76 }, end: { x: 0.53, y: 0.85 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_abp_cor_03',
      code: 'ABP-COR-03-RAS',
      title: 'Córner raso a la frontal con arrastre',
      phase: 'ABP',
      sub: 'COR-RASO',
      favorite: false,
      tags: ['ABP', 'CORNER', 'FRONTAL'],
      notes: 'Dos rematadores arrastran marcas al primer palo desde la derecha y liberan pase raso tenso a la frontal.',
      steps: [
        {
          label: 'Arrastre al primer palo desde córner derecho',
          ball: { x: 0.97, y: 0.95 },
          zones: [{ x0: 0.70, y0: 0.36, x1: 0.84, y1: 0.66, color: '#22c55e', label: 'FRONTAL LIBRE', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.48, y: 0.42 },
            { role: 'LANZADOR_ABP', slot: 'ED', x: 0.97, y: 0.95 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.86, y: 0.64 },
            { role: 'BLOQUEO',      slot: 'DD', x: 0.86, y: 0.46 },
            { role: 'RECHACE',      slot: 'C',  x: 0.68, y: 0.52 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.80, y: 0.28 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.50 }, { slot: 'DD', x: 0.90, y: 0.68 },
            { slot: 'C',  x: 0.88, y: 0.54 }, { slot: 'DI', x: 0.88, y: 0.38 },
            { slot: 'ED', x: 0.84, y: 0.80 }, { slot: 'EI', x: 0.78, y: 0.44 },
            { slot: 'DC', x: 0.54, y: 0.48 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.86, y: 0.64 }, end: { x: 0.92, y: 0.62 }, color: '#ffffff', width: 2.8 },
            { type: 'dashed', start: { x: 0.68, y: 0.52 }, end: { x: 0.76, y: 0.56 }, color: '#38bdf8', width: 3.0 },
            { type: 'line',   start: { x: 0.96, y: 0.94 }, end: { x: 0.77, y: 0.57 }, color: '#facc15', width: 3.6 },
          ],
        },
        {
          label: 'Golpeo raso de primeras desde la frontal',
          ball: { x: 0.77, y: 0.56 },
          zones: [{ x0: 0.86, y0: 0.38, x1: 0.98, y1: 0.62, color: '#facc15', label: 'TIRO + RECHACE', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.50, y: 0.44 },
            { role: 'LANZADOR_ABP', slot: 'ED', x: 0.92, y: 0.86 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.92, y: 0.60 },
            { role: 'BLOQUEO',      slot: 'DD', x: 0.90, y: 0.46 },
            { role: 'RECHACE',      slot: 'C',  x: 0.76, y: 0.56 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.88, y: 0.34 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.50 }, { slot: 'DD', x: 0.92, y: 0.64 },
            { slot: 'C',  x: 0.91, y: 0.52 }, { slot: 'DI', x: 0.90, y: 0.38 },
            { slot: 'ED', x: 0.86, y: 0.74 }, { slot: 'EI', x: 0.82, y: 0.48 },
            { slot: 'DC', x: 0.56, y: 0.48 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.77, y: 0.56 }, end: { x: 0.98, y: 0.44 }, color: '#22c55e', width: 3.8 },
          ],
        },
      ],
    }),

    make({
      id: 'play_abp_fal_03',
      code: 'ABP-FAL-03-BAR',
      title: 'Falta con falso golpeador y pase por fuera',
      phase: 'ABP',
      sub: 'FALTA-BARRERA',
      favorite: false,
      tags: ['ABP', 'FALTA', 'ENGANO'],
      notes: 'Primer lanzador salta sobre el balón, el segundo filtra por la derecha al extremo desmarcado para centro cruzado.',
      steps: [
        {
          label: 'Doble lanzador frente a la barrera',
          ball: { x: 0.72, y: 0.54 },
          zones: [{ x0: 0.76, y0: 0.72, x1: 0.94, y1: 0.94, color: '#22c55e', label: 'PASILLO EXTERIOR', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.48, y: 0.42 },
            { role: 'APOYO_CORTO',  slot: 'DD', x: 0.69, y: 0.50 },
            { role: 'LANZADOR_ABP', slot: 'C',  x: 0.70, y: 0.58 },
            { role: 'RUPTURA',      slot: 'ED', x: 0.74, y: 0.80 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.80, y: 0.48 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.78, y: 0.28 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.46 }, { slot: 'C',  x: 0.81, y: 0.54 },
            { slot: 'DD', x: 0.81, y: 0.60 }, { slot: 'DI', x: 0.84, y: 0.40 },
            { slot: 'EI', x: 0.82, y: 0.74 }, { slot: 'ED', x: 0.80, y: 0.26 },
            { slot: 'DC', x: 0.58, y: 0.50 },
          ],
          vectors: [
            { type: 'dashed', start: { x: 0.69, y: 0.50 }, end: { x: 0.82, y: 0.48 }, color: '#ffffff', width: 2.8 },
            { type: 'dashed', start: { x: 0.74, y: 0.80 }, end: { x: 0.87, y: 0.82 }, color: '#38bdf8', width: 3.0 },
          ],
        },
        {
          label: 'Salto de engaño + pase filtrado por derecha',
          ball: { x: 0.87, y: 0.82 },
          zones: [],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.52, y: 0.46 },
            { role: 'APOYO_CORTO',  slot: 'DD', x: 0.82, y: 0.48 },
            { role: 'LANZADOR_ABP', slot: 'C',  x: 0.73, y: 0.58 },
            { role: 'RUPTURA',      slot: 'ED', x: 0.87, y: 0.82 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.88, y: 0.54 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.88, y: 0.36 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.54 }, { slot: 'C',  x: 0.83, y: 0.58 },
            { slot: 'DD', x: 0.84, y: 0.66 }, { slot: 'DI', x: 0.88, y: 0.46 },
            { slot: 'EI', x: 0.86, y: 0.76 }, { slot: 'ED', x: 0.84, y: 0.34 },
            { slot: 'DC', x: 0.60, y: 0.50 },
          ],
          vectors: [
            { type: 'line',  start: { x: 0.72, y: 0.56 }, end: { x: 0.87, y: 0.81 }, color: '#facc15', width: 3.4 },
            { type: 'curve', start: { x: 0.87, y: 0.81 }, control: { x: 0.92, y: 0.62 }, end: { x: 0.90, y: 0.38 }, color: '#22c55e', width: 3.4 },
          ],
        },
        {
          label: 'Centro cruzado al segundo palo y remate',
          ball: { x: 0.90, y: 0.38 },
          zones: [{ x0: 0.85, y0: 0.30, x1: 0.97, y1: 0.56, color: '#facc15', label: 'REMATE 2.º PALO', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',       slot: 'P',  x: 0.14, y: 0.50 },
            { role: 'COBERTURA',    slot: 'DI', x: 0.54, y: 0.48 },
            { role: 'APOYO_CORTO',  slot: 'DD', x: 0.86, y: 0.56 },
            { role: 'LANZADOR_ABP', slot: 'C',  x: 0.76, y: 0.56 },
            { role: 'RUPTURA',      slot: 'ED', x: 0.91, y: 0.82 },
            { role: 'REMATE_1P',    slot: 'DC', x: 0.92, y: 0.54 },
            { role: 'REMATE_2P',    slot: 'EI', x: 0.90, y: 0.38 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.96, y: 0.50 }, { slot: 'C',  x: 0.88, y: 0.60 },
            { slot: 'DD', x: 0.90, y: 0.70 }, { slot: 'DI', x: 0.91, y: 0.46 },
            { slot: 'EI', x: 0.89, y: 0.76 }, { slot: 'ED', x: 0.88, y: 0.36 },
            { slot: 'DC', x: 0.62, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.90, y: 0.38 }, end: { x: 0.98, y: 0.48 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),

    make({
      id: 'play_ata_cen_03',
      code: 'ATA-CEN-03-ROT',
      title: 'Rotación central de 3 ante bloque bajo',
      phase: 'ATA',
      sub: 'ROTACION',
      favorite: false,
      tags: ['ATA', 'ROTACION', 'BLOQUE-BAJO'],
      notes: 'Delantero baja a recibir de espaldas, extremo izquierdo corta hacia dentro y mediocentro ataca el pasillo central.',
      steps: [
        {
          label: 'Apoyo de espaldas del delantero para atraer central',
          ball: { x: 0.52, y: 0.48 },
          zones: [{ x0: 0.62, y0: 0.34, x1: 0.84, y1: 0.66, color: '#38bdf8', label: 'PASILLO CENTRAL', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.16, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.42, y: 0.28 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.42, y: 0.72 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.52, y: 0.48 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.70, y: 0.50 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.64, y: 0.18 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.68, y: 0.84 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DI', x: 0.78, y: 0.68 },
            { slot: 'C',  x: 0.78, y: 0.50 }, { slot: 'DD', x: 0.78, y: 0.32 },
            { slot: 'EI', x: 0.64, y: 0.64 }, { slot: 'ED', x: 0.64, y: 0.36 },
            { slot: 'DC', x: 0.54, y: 0.50 },
          ],
          vectors: [
            { type: 'line',   start: { x: 0.52, y: 0.48 }, end: { x: 0.66, y: 0.48 }, color: '#facc15', width: 3.4 },
            { type: 'dashed', start: { x: 0.64, y: 0.18 }, end: { x: 0.76, y: 0.44 }, color: '#38bdf8', width: 3.0 },
          ],
        },
        {
          label: 'Pared central + corte interior desde izquierda',
          ball: { x: 0.66, y: 0.48 },
          zones: [],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.16, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.50, y: 0.24 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.48, y: 0.72 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.62, y: 0.56 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.66, y: 0.46 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.78, y: 0.44 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.76, y: 0.82 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.94, y: 0.50 }, { slot: 'DI', x: 0.80, y: 0.68 },
            { slot: 'C',  x: 0.72, y: 0.48 }, { slot: 'DD', x: 0.78, y: 0.34 },
            { slot: 'EI', x: 0.68, y: 0.64 }, { slot: 'ED', x: 0.66, y: 0.36 },
            { slot: 'DC', x: 0.56, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.66, y: 0.46 }, end: { x: 0.62, y: 0.56 }, color: '#facc15', width: 3.2 },
            { type: 'line', start: { x: 0.62, y: 0.56 }, end: { x: 0.82, y: 0.44 }, color: '#22c55e', width: 3.6 },
          ],
        },
        {
          label: 'Llegada libre en eje + opción abierta a derecha',
          ball: { x: 0.83, y: 0.44 },
          zones: [{ x0: 0.80, y0: 0.34, x1: 0.96, y1: 0.66, color: '#22c55e', label: 'DEFINICIÓN', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.18, y: 0.50 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.56, y: 0.28 },
            { role: 'SALIDA_BASE', slot: 'DD', x: 0.54, y: 0.70 },
            { role: 'APOYO_CORTO', slot: 'C',  x: 0.72, y: 0.56 },
            { role: 'REMATE_1P',   slot: 'DC', x: 0.74, y: 0.36 },
            { role: 'RUPTURA',     slot: 'EI', x: 0.84, y: 0.44 },
            { role: 'REMATE_2P',   slot: 'ED', x: 0.86, y: 0.74 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.95, y: 0.48 }, { slot: 'DI', x: 0.86, y: 0.66 },
            { slot: 'C',  x: 0.82, y: 0.52 }, { slot: 'DD', x: 0.84, y: 0.34 },
            { slot: 'EI', x: 0.74, y: 0.62 }, { slot: 'ED', x: 0.72, y: 0.38 },
            { slot: 'DC', x: 0.60, y: 0.50 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.84, y: 0.44 }, end: { x: 0.98, y: 0.50 }, color: '#22c55e', width: 3.8 },
          ],
        },
      ],
    }),

    make({
      id: 'play_def_fal_02',
      code: 'DEF-FAL-02-Zon',
      title: 'Defensa zonal de falta lateral rival',
      phase: 'DEF',
      sub: 'FALTA-DEF',
      favorite: false,
      tags: ['DEF', 'ABP', 'ZONA'],
      notes: 'Barrera de dos en banda izquierda, línea zonal firme al borde del área y vigilancia de rechace para salir rápido.',
      steps: [
        {
          label: 'Barrera de dos + línea zonal coordinada',
          ball: { x: 0.28, y: 0.14 },
          zones: [{ x0: 0.14, y0: 0.26, x1: 0.26, y1: 0.74, color: '#ef4444', label: 'LÍNEA ZONAL', shape: 'rect' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.08, y: 0.54 },
            { role: 'APOYO_CORTO', slot: 'EI', x: 0.25, y: 0.22 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.23, y: 0.28 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.20, y: 0.40 },
            { role: 'RECHACE',     slot: 'DD', x: 0.20, y: 0.56 },
            { role: 'SALIDA_BASE', slot: 'ED', x: 0.21, y: 0.70 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.44, y: 0.54 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.88, y: 0.50 }, { slot: 'ED', x: 0.29, y: 0.12 },
            { slot: 'DC', x: 0.23, y: 0.44 }, { slot: 'EI', x: 0.23, y: 0.62 },
            { slot: 'C',  x: 0.34, y: 0.42 }, { slot: 'DD', x: 0.44, y: 0.32 },
            { slot: 'DI', x: 0.44, y: 0.66 },
          ],
          vectors: [
            { type: 'curve',  start: { x: 0.28, y: 0.14 }, control: { x: 0.22, y: 0.34 }, end: { x: 0.18, y: 0.52 }, color: '#ef4444', width: 3.0 },
            { type: 'dashed', start: { x: 0.20, y: 0.56 }, end: { x: 0.24, y: 0.54 }, color: '#facc15', width: 2.8 },
          ],
        },
        {
          label: 'Despeje frontal + salida rápida a la contra',
          ball: { x: 0.46, y: 0.58 },
          zones: [{ x0: 0.46, y0: 0.48, x1: 0.74, y1: 0.84, color: '#22c55e', label: 'CONTRA RÁPIDA', shape: 'ellipse' }],
          roles: [
            { role: 'CIERRE',      slot: 'P',  x: 0.10, y: 0.50 },
            { role: 'APOYO_CORTO', slot: 'EI', x: 0.34, y: 0.26 },
            { role: 'BLOQUEO',     slot: 'C',  x: 0.32, y: 0.42 },
            { role: 'COBERTURA',   slot: 'DI', x: 0.26, y: 0.40 },
            { role: 'RECHACE',     slot: 'DD', x: 0.28, y: 0.58 },
            { role: 'SALIDA_BASE', slot: 'ED', x: 0.42, y: 0.74 },
            { role: 'RUPTURA',     slot: 'DC', x: 0.56, y: 0.58 },
          ],
          awayTokens: [
            { slot: 'P',  x: 0.90, y: 0.50 }, { slot: 'ED', x: 0.34, y: 0.22 },
            { slot: 'DC', x: 0.24, y: 0.48 }, { slot: 'EI', x: 0.24, y: 0.64 },
            { slot: 'C',  x: 0.40, y: 0.46 }, { slot: 'DD', x: 0.50, y: 0.36 },
            { slot: 'DI', x: 0.52, y: 0.66 },
          ],
          vectors: [
            { type: 'line', start: { x: 0.28, y: 0.58 }, end: { x: 0.55, y: 0.58 }, color: '#22c55e', width: 3.6 },
          ],
        },
      ],
    }),
  ];
}

/**
 * 6 plantillas de posicionamiento instantáneo para crear jugadas ensayadas ABP desde cero.
 */
export const ABP_SCENE_TEMPLATES = [
  {
    id: 'corner_right',
    label: 'Córner',
    phase: 'ABP',
    ball: { x: 0.98, y: 0.96 },
    home: [
      { slot: 'P',  x: 0.16, y: 0.50 },
      { slot: 'DI', x: 0.50, y: 0.40 },
      { slot: 'C',  x: 0.68, y: 0.56 },
      { slot: 'DD', x: 0.96, y: 0.95 },
      { slot: 'ED', x: 0.82, y: 0.76 },
      { slot: 'DC', x: 0.88, y: 0.58 },
      { slot: 'EI', x: 0.86, y: 0.38 },
    ],
    away: [
      { slot: 'P',  x: 0.96, y: 0.50 },
      { slot: 'DI', x: 0.90, y: 0.66 },
      { slot: 'C',  x: 0.88, y: 0.52 },
      { slot: 'DD', x: 0.88, y: 0.38 },
      { slot: 'ED', x: 0.84, y: 0.80 },
      { slot: 'EI', x: 0.74, y: 0.54 },
      { slot: 'DC', x: 0.54, y: 0.48 },
    ],
  },
  {
    id: 'freekick_front',
    label: 'Falta frontal',
    phase: 'ABP',
    ball: { x: 0.72, y: 0.50 },
    home: [
      { slot: 'P',  x: 0.14, y: 0.50 },
      { slot: 'DI', x: 0.48, y: 0.34 },
      { slot: 'DD', x: 0.48, y: 0.66 },
      { slot: 'C',  x: 0.70, y: 0.50 },
      { slot: 'ED', x: 0.74, y: 0.74 },
      { slot: 'EI', x: 0.74, y: 0.26 },
      { slot: 'DC', x: 0.82, y: 0.54 },
    ],
    away: [
      { slot: 'P',  x: 0.95, y: 0.46 },
      { slot: 'C',  x: 0.82, y: 0.48 },
      { slot: 'ED', x: 0.82, y: 0.54 },
      { slot: 'DI', x: 0.86, y: 0.66 },
      { slot: 'DD', x: 0.86, y: 0.34 },
      { slot: 'EI', x: 0.74, y: 0.36 },
      { slot: 'DC', x: 0.56, y: 0.50 },
    ],
  },
  {
    id: 'freekick_side',
    label: 'Falta lateral',
    phase: 'ABP',
    ball: { x: 0.78, y: 0.90 },
    home: [
      { slot: 'P',  x: 0.14, y: 0.50 },
      { slot: 'DI', x: 0.50, y: 0.44 },
      { slot: 'C',  x: 0.68, y: 0.54 },
      { slot: 'DD', x: 0.78, y: 0.90 },
      { slot: 'ED', x: 0.80, y: 0.66 },
      { slot: 'DC', x: 0.82, y: 0.52 },
      { slot: 'EI', x: 0.80, y: 0.36 },
    ],
    away: [
      { slot: 'P',  x: 0.95, y: 0.48 },
      { slot: 'ED', x: 0.82, y: 0.78 },
      { slot: 'DI', x: 0.86, y: 0.64 },
      { slot: 'C',  x: 0.86, y: 0.52 },
      { slot: 'DD', x: 0.86, y: 0.40 },
      { slot: 'EI', x: 0.74, y: 0.48 },
      { slot: 'DC', x: 0.56, y: 0.50 },
    ],
  },
  {
    id: 'throwin_att',
    label: 'Saque banda',
    phase: 'ABP',
    ball: { x: 0.70, y: 0.98 },
    home: [
      { slot: 'P',  x: 0.14, y: 0.50 },
      { slot: 'DI', x: 0.44, y: 0.34 },
      { slot: 'C',  x: 0.60, y: 0.58 },
      { slot: 'DD', x: 0.70, y: 0.96 },
      { slot: 'ED', x: 0.76, y: 0.82 },
      { slot: 'DC', x: 0.82, y: 0.62 },
      { slot: 'EI', x: 0.74, y: 0.28 },
    ],
    away: [
      { slot: 'P',  x: 0.94, y: 0.50 },
      { slot: 'ED', x: 0.72, y: 0.86 },
      { slot: 'DI', x: 0.80, y: 0.74 },
      { slot: 'C',  x: 0.68, y: 0.66 },
      { slot: 'DD', x: 0.82, y: 0.52 },
      { slot: 'EI', x: 0.66, y: 0.36 },
      { slot: 'DC', x: 0.50, y: 0.48 },
    ],
  },
  {
    id: 'kickoff',
    label: 'Saque centro',
    phase: 'ABP',
    ball: { x: 0.50, y: 0.50 },
    home: [
      { slot: 'P',  x: 0.10, y: 0.50 },
      { slot: 'DI', x: 0.30, y: 0.28 },
      { slot: 'C',  x: 0.32, y: 0.50 },
      { slot: 'DD', x: 0.30, y: 0.72 },
      { slot: 'EI', x: 0.48, y: 0.18 },
      { slot: 'ED', x: 0.48, y: 0.82 },
      { slot: 'DC', x: 0.50, y: 0.50 },
    ],
    away: [
      { slot: 'P',  x: 0.92, y: 0.50 },
      { slot: 'DD', x: 0.72, y: 0.28 },
      { slot: 'DI', x: 0.72, y: 0.72 },
      { slot: 'C',  x: 0.64, y: 0.50 },
      { slot: 'EI', x: 0.56, y: 0.22 },
      { slot: 'ED', x: 0.56, y: 0.78 },
      { slot: 'DC', x: 0.56, y: 0.50 },
    ],
  },
  {
    id: 'goalkick',
    label: 'Saque puerta',
    phase: 'SAL',
    ball: { x: 0.08, y: 0.50 },
    home: [
      { slot: 'P',  x: 0.08, y: 0.50 },
      { slot: 'DI', x: 0.18, y: 0.22 },
      { slot: 'DD', x: 0.18, y: 0.78 },
      { slot: 'C',  x: 0.32, y: 0.50 },
      { slot: 'EI', x: 0.44, y: 0.16 },
      { slot: 'ED', x: 0.44, y: 0.84 },
      { slot: 'DC', x: 0.56, y: 0.50 },
    ],
    away: [
      { slot: 'P',  x: 0.94, y: 0.50 },
      { slot: 'DC', x: 0.30, y: 0.50 },
      { slot: 'EI', x: 0.34, y: 0.26 },
      { slot: 'ED', x: 0.34, y: 0.74 },
      { slot: 'C',  x: 0.44, y: 0.50 },
      { slot: 'DD', x: 0.60, y: 0.32 },
      { slot: 'DI', x: 0.60, y: 0.68 },
    ],
  },
];
