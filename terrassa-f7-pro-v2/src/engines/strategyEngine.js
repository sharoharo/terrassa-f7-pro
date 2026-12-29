/**
 * Motor puro de recomendación estratégica (explicable, nunca un modal bloqueante).
 * Sugiere sistema, fase táctica, jugadas recomendadas contra el rival y 1–2 ajustes
 * concretos según marcador, parte/minuto, scouting rival y objetivo clasificatorio.
 */

import { rankPlaysForRival } from './playbookEngine.js';

export const RIVAL_FORM_COUNTERS = {
  '2-2-2': {
    formation: '2-3-1',
    phase: 'SAL',
    note: 'Superar sus 2 puntas con triangulación interior y amplitud en banda.',
  },
  '2-3-1': {
    formation: '3-2-1',
    phase: 'DEF',
    note: 'Cerrar el pasillo de su mediapunta y lanzar transiciones rápidas tras robo.',
  },
  '3-2-1': {
    formation: '3-3',
    phase: 'ATA',
    note: 'Amplitud máxima y fijación de sus 3 defensas para liberar el 1×1 exterior.',
  },
  '3-3': {
    formation: '2-3-1',
    phase: 'ATA',
    note: 'Superioridad numérica por dentro entre sus dos líneas de tres.',
  },
  '1-2-3': {
    formation: '3-1-2',
    phase: 'DEF',
    note: 'Línea de 3 más pivote MC para contener su tridente ofensivo y salir por bandas.',
  },
  '1-2-1-2': {
    formation: '3-1-2',
    phase: 'ATA',
    note: 'Amplitud con extremos abiertos y pivote MC para rodear su rombo interior.',
  },
  '3-1-2': {
    formation: '1-2-1-2',
    phase: 'SAL',
    note: 'Escalonar salida en rombo (C, DD/DI y MC) para superar a sus 2 puntas y fijar su pivote.',
  },
};

/**
 * Fuente única de verdad ante racha de goles en contra (`conceded_streak`) o desventaja:
 *   - En P4 perdiendo o `goal_diff` con -2+: prioriza REMONTADA (`2-2-2 T-OF`).
 *   - En P1–P3 (o si aún queda margen): prioriza CONTENCIÓN (`3-2-1 DEF`) para frenar la racha.
 */
export function getConcededStreakPlan({ diff = 0, periodNum = 1, periodCount = 4, objective = 'win' } = {}) {
  const totalP = Math.max(1, Math.min(4, Number(periodCount) || 4));
  const isLateChase = (periodNum >= totalP && diff < 0) || (objective === 'goal_diff' && diff <= -2);
  if (isLateChase) {
    return {
      mode: 'comeback',
      formation: '2-2-2',
      phase: 'T-OF',
      priorityTag: 'REMONTADA',
      headline: 'Presión alta y doble punta para acortar',
      detail: 'Desventaja en tramo final: subir bloque con 2-2-2 y verticalidad tras robo.',
      speech: 'Tramo final en contra. Recomiendo pasar a dos dos dos en transición ofensiva para remontar.',
      actionLabel: 'Aplicar 2-2-2 T-OF',
      adjustments: [
        'Subir bloque con 2-2-2 para provocar pérdida en zona 1 rival.',
        'Verticalidad inmediata tras robo atacando espalda de laterales.',
      ],
      applyPayload: {
        formationId: '2-2-2',
        phaseId: 'T-OF',
        overlayBlock: false,
        overlayPress: true,
        overlayLanes: false,
      },
      confidence: 0.89,
    };
  }
  return {
    mode: 'contain',
    formation: '3-2-1',
    phase: 'DEF',
    priorityTag: 'CONTENCIÓN',
    headline: 'Frenar racha y cerrar carril central',
    detail: '2+ goles recibidos: pasar a 3-2-1 y activar bloque DEF para estabilizar antes de atacar.',
    speech: 'Racha en contra. Recomiendo pasar a tres dos uno y cerrar carril central.',
    actionLabel: 'Aplicar 3-2-1 DEF',
    adjustments: [
      'Cerrar carril interior con 3-2-1 y vigilancias en bloque medio-bajo.',
      'Asegurar primeros pases tras recuperación antes de volver a presionar alto.',
    ],
    applyPayload: {
      formationId: '3-2-1',
      phaseId: 'DEF',
      overlayBlock: true,
      overlayPress: false,
      overlayLanes: false,
    },
    confidence: 0.87,
  };
}

export function computeStrategyRecommendation({
  scores,
  mode,
  timerSeconds = 0,
  rival,
  objective = 'win', // 'win' | 'draw_ok' | 'goal_diff' | 'develop'
  activeFormation = '3-3',
  warningsCount = 0,
  playbook = [],
  concededStreak = false,
  periodCount = 4,
}) {
  const diff = (scores?.home || 0) - (scores?.away || 0);
  const totalP = Math.max(1, Math.min(4, Number(periodCount) || 4));
  const periodNum = mode?.startsWith('part') ? Number(mode.replace('part', '')) : 1;
  const minute = Math.floor((timerSeconds || 0) / 60);
  const rivalBlock = rival?.style?.block || 'mid';
  const rivalBuild = rival?.style?.buildUp || 'short';
  const rivalForm = rival?.formation && rival.formation !== 'free' ? rival.formation : null;
  const threatCount = (rival?.threats || []).length;

  let recommendedFormation = activeFormation || '3-3';
  let recommendedPhase = 'ATA';
  let priorityTag = 'EQUILIBRIO';
  let headline = 'Mantener control del carril interior';
  const adjustments = [];
  let confidence = 0.78;
  let hasActionableDelta = false;

  if (objective === 'develop') {
    recommendedFormation = '2-3-1';
    recommendedPhase = 'SAL';
    priorityTag = 'FORMATIVO';
    headline = 'Priorizar salida limpia y rotación equitativa';
    adjustments.push('Buscar tercer hombre en salida antes de jugar en largo.');
    if (warningsCount > 0) {
      adjustments.push(`Revisar ${warningsCount} aviso(s) de mínimo de partes antes del descanso.`);
      hasActionableDelta = true;
    }
    confidence = 0.84;
  } else if (concededStreak || diff <= -2 || (diff < 0 && (periodNum >= totalP || objective === 'goal_diff'))) {
    const streakPlan = getConcededStreakPlan({ diff, periodNum, periodCount: totalP, objective });
    recommendedFormation = streakPlan.formation;
    recommendedPhase = streakPlan.phase;
    priorityTag = streakPlan.priorityTag;
    headline = streakPlan.headline;
    adjustments.push(...streakPlan.adjustments);
    confidence = streakPlan.confidence;
    hasActionableDelta = true;
  } else if (diff >= 2 && periodNum >= Math.max(1, totalP - 1) && objective !== 'goal_diff') {
    recommendedFormation = '3-2-1';
    recommendedPhase = 'DEF';
    priorityTag = 'PROTEGER';
    headline = 'Cerrar carril central con bloque medio-bajo';
    adjustments.push('Pasar a 3-2-1 para blindar la zona de central y dos vigilancias.');
    adjustments.push('Pausar tras recuperación y atraer para consumir minutos.');
    confidence = 0.87;
    hasActionableDelta = true;
  } else if (rivalBlock === 'high') {
    recommendedFormation = '2-3-1';
    recommendedPhase = 'SAL';
    priorityTag = 'VS ALTA';
    headline = 'Superar presión alta con apoyos escalonados';
    adjustments.push('Usar 2-3-1 para ofrecer línea de pase central y salida por fuera.');
    adjustments.push('Activar balón diagonal al espacio si saltan con dos puntas.');
    confidence = 0.85;
    hasActionableDelta = activeFormation !== '2-3-1';
  } else if (rivalBlock === 'low') {
    recommendedFormation = '2-3-1';
    recommendedPhase = 'ATA';
    priorityTag = 'VS BAJO';
    headline = 'Amplitud máxima y fijación entre líneas';
    adjustments.push('Fijar centrales con DC y buscar paredes por bandas.');
    adjustments.push('Provocar ABP laterales/córners y activar tiro exterior.');
    confidence = 0.83;
    hasActionableDelta = activeFormation !== '2-3-1';
  } else if (rivalBuild === 'direct') {
    recommendedFormation = '3-3';
    recommendedPhase = 'T-DF';
    priorityTag = '2ª JUGADA';
    headline = 'Controlar caídas y ganar rechaces';
    adjustments.push('Mantener 3 defensas escalonados y cobertura del central.');
    adjustments.push('Acoso inmediato al poseedor en los primeros 5 segundos.');
    confidence = 0.80;
    hasActionableDelta = true;
  } else if (rivalForm && RIVAL_FORM_COUNTERS[rivalForm]) {
    const c = RIVAL_FORM_COUNTERS[rivalForm];
    recommendedFormation = c.formation;
    recommendedPhase = c.phase;
    priorityTag = `VS ${rivalForm}`;
    headline = `Responder al ${rivalForm} rival con ${c.formation}`;
    adjustments.push(c.note);
    confidence = 0.81;
    hasActionableDelta = activeFormation !== c.formation;
  } else {
    recommendedFormation = '3-3';
    recommendedPhase = 'ATA';
    priorityTag = 'CONTROL';
    headline = 'Bloque equilibrado y rupturas por banda';
    adjustments.push('Circular rápido de lado a lado para liberar al extremo débil.');
    if (minute >= 10) {
      adjustments.push('Valorar refresco de extremos para sostener presión tras pérdida.');
      hasActionableDelta = true;
    }
    confidence = 0.76;
  }

  if (threatCount > 0) {
    adjustments.unshift(`Vigilar ${threatCount} foco(s) de peligro rival marcado(s) sobre el campo.`);
    if (threatCount >= 2) hasActionableDelta = true;
  }

  const rankedPlays = Array.isArray(playbook) && playbook.length
    ? rankPlaysForRival(playbook, rival).filter((r) => r.matchesRival).slice(0, 2)
    : [];

  return {
    recommendedFormation,
    recommendedPhase,
    priorityTag,
    headline,
    adjustments: adjustments.slice(0, 2),
    recommendedPlays: rankedPlays.map((r) => ({
      id: r.play.id,
      code: r.play.code,
      title: r.play.title,
      phase: r.play.phase,
      matchReasons: r.matchReasons,
      score: r.score,
    })),
    confidence,
    hasActionableDelta,
    applyPayload: {
      formationId: recommendedFormation,
      phaseId: recommendedPhase,
      overlayBlock: recommendedPhase === 'DEF',
      overlayPress: recommendedPhase === 'T-DF' || priorityTag === 'REMONTADA',
      overlayLanes: recommendedPhase === 'SAL' || recommendedPhase === 'ATA',
    },
  };
}

/**
 * Construye una propuesta inmediata y explicable cada vez que cambia el rival
 * (esquema, bloque, salida, orientación o amenazas de peligro).
 */
export function buildRivalChangeProposal({
  rival,
  changeLabel = 'Cambio rival',
  scores,
  mode,
  timerSeconds = 0,
  objective = 'win',
  activeFormation = '3-3',
  warningsCount = 0,
  playbook = [],
  periodCount = 4,
  stamp = Date.now(),
}) {
  const rec = computeStrategyRecommendation({
    scores,
    mode,
    timerSeconds,
    rival,
    objective,
    activeFormation,
    warningsCount,
    playbook,
    periodCount,
  });
  const topPlay = rec.recommendedPlays?.[0] || null;
  const playPart = topPlay ? ` Jugada sugerida: ${topPlay.code}.` : '';
  const speechPlay = topPlay ? ` Jugada recomendada: ${topPlay.title}.` : '';
  const threats = rival?.threats || [];
  const threatTags = [...new Set(threats.flatMap((t) => t.tags || []))];
  const threatTxt = threats.length
    ? ` ${threats.length} peligro(s)${threatTags.length ? ` (${threatTags.slice(0, 2).join(', ')})` : ''}.`
    : '';

  return {
    id: `rival_change_${stamp}`,
    trigger: 'rival_change',
    priority: 'high',
    headline: `Análisis rival · ${changeLabel}`,
    detail: `${rec.headline}. Sugiere ${rec.recommendedFormation} (${rec.recommendedPhase}).${threatTxt}${playPart}`,
    speech: `Por ${changeLabel}: ${rec.headline}. Usa ${rec.recommendedFormation} en fase ${rec.recommendedPhase}.${speechPlay}`,
    applyPayload: rec.applyPayload,
    recommendedPlayId: topPlay?.id || null,
    recommendedPlayCode: topPlay?.code || null,
    actionType: 'apply_strategy',
    actionLabel: `Aplicar ${rec.recommendedFormation} ${rec.recommendedPhase}`,
    createdAt: stamp,
  };
}

