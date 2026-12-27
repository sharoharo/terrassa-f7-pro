/**
 * Motor puro de recomendación estratégica (explicable, nunca un modal bloqueante).
 * Sugiere sistema, fase táctica y 1–2 ajustes concretos según marcador,
 * parte/minuto, scouting rival y objetivo clasificatorio.
 */

export function computeStrategyRecommendation({
  scores,
  mode,
  timerSeconds = 0,
  rival,
  objective = 'win', // 'win' | 'draw_ok' | 'goal_diff' | 'develop'
  activeFormation = '3-3',
  warningsCount = 0,
}) {
  const diff = (scores?.home || 0) - (scores?.away || 0);
  const periodNum = mode.startsWith('part') ? Number(mode.replace('part', '')) : 1;
  const minute = Math.floor((timerSeconds || 0) / 60);
  const rivalBlock = rival?.style?.block || 'mid';
  const rivalBuild = rival?.style?.buildUp || 'short';
  const threatCount = (rival?.threats || []).length;

  let recommendedFormation = activeFormation || '3-3';
  let recommendedPhase = 'ATA';
  let priorityTag = 'EQUILIBRIO';
  let headline = 'Mantener control del carril interior';
  const adjustments = [];
  let confidence = 0.78;

  if (objective === 'develop') {
    recommendedFormation = '2-3-1';
    recommendedPhase = 'SAL';
    priorityTag = 'FORMATIVO';
    headline = 'Priorizar salida limpia y rotación equitativa';
    adjustments.push('Buscar tercer hombre en salida antes de jugar en largo.');
    if (warningsCount > 0) {
      adjustments.push(`Revisar ${warningsCount} aviso(s) de mínimo de partes antes del descanso.`);
    }
    confidence = 0.84;
  } else if (diff <= -2 || (diff < 0 && (periodNum >= 4 || objective === 'goal_diff'))) {
    recommendedFormation = '2-2-2';
    recommendedPhase = 'T-OF';
    priorityTag = 'REMONTADA';
    headline = 'Presión alta y doble punta para acortar';
    adjustments.push('Subir bloque con 2-2-2 para provocar pérdida en zona 1 rival.');
    adjustments.push('Verticalidad inmediata tras robo atacando espalda de laterales.');
    confidence = 0.89;
  } else if (diff >= 2 && periodNum >= 3 && objective !== 'goal_diff') {
    recommendedFormation = '3-2-1';
    recommendedPhase = 'DEF';
    priorityTag = 'PROTEGER';
    headline = 'Cerrar carril central con bloque medio-bajo';
    adjustments.push('Pasar a 3-2-1 para blindar la zona de central y dos vigilancias.');
    adjustments.push('Pausar tras recuperación y atraer para consumir minutos.');
    confidence = 0.87;
  } else if (rivalBlock === 'high') {
    recommendedFormation = '2-3-1';
    recommendedPhase = 'SAL';
    priorityTag = 'VS ALTA';
    headline = 'Superar presión alta con apoyos escalonados';
    adjustments.push('Usar 2-3-1 para ofrecer línea de pase central y salida por fuera.');
    adjustments.push('Activar balón diagonal al espacio si saltan con dos puntas.');
    confidence = 0.85;
  } else if (rivalBlock === 'low') {
    recommendedFormation = '2-3-1';
    recommendedPhase = 'ATA';
    priorityTag = 'VS BAJO';
    headline = 'Amplitud máxima y fijación entre líneas';
    adjustments.push('Fijar centrales con DC y buscar paredes por bandas.');
    adjustments.push('Provocar ABP laterales/córners y activar tiro exterior.');
    confidence = 0.83;
  } else if (rivalBuild === 'direct') {
    recommendedFormation = '3-3';
    recommendedPhase = 'T-DF';
    priorityTag = '2ª JUGADA';
    headline = 'Controlar caídas y ganar rechaces';
    adjustments.push('Mantener 3 defensas escalonados y cobertura del central.');
    adjustments.push('Acoso inmediato al poseedor en los primeros 5 segundos.');
    confidence = 0.80;
  } else {
    recommendedFormation = '3-3';
    recommendedPhase = 'ATA';
    priorityTag = 'CONTROL';
    headline = 'Bloque equilibrado y rupturas por banda';
    adjustments.push('Circular rápido de lado a lado para liberar al extremo débil.');
    if (minute >= 10) {
      adjustments.push('Valorar refresco de extremos para sostener presión tras pérdida.');
    }
    confidence = 0.76;
  }

  if (threatCount > 0) {
    adjustments.unshift(`Vigilar ${threatCount} foco(s) de peligro rival marcado(s) sobre el campo.`);
  }

  return {
    recommendedFormation,
    recommendedPhase,
    priorityTag,
    headline,
    adjustments: adjustments.slice(0, 2),
    confidence,
    applyPayload: {
      formationId: recommendedFormation,
      phaseId: recommendedPhase,
      overlayBlock: recommendedPhase === 'DEF',
      overlayPress: recommendedPhase === 'T-DF' || priorityTag === 'REMONTADA',
      overlayLanes: recommendedPhase === 'SAL' || recommendedPhase === 'ATA',
    },
  };
}
