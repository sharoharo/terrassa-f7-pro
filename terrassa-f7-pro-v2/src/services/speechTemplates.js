/**
 * Plantillas cortas y accionables de voz (es-ES) para pie de campo.
 */

export const speechTemplates = {
  periodStart: (period, warnings = []) =>
    `Inicio parte ${period}.${warnings.length ? ` Atención: ${warnings.join(' y ')}.` : ''}`,
  periodEndBreak: (period, pendingSubsCount = 0) =>
    `Fin de parte ${period}. ${pendingSubsCount > 0 ? `Tienes ${pendingSubsCount} cambio${pendingSubsCount > 1 ? 's' : ''} pendiente${pendingSubsCount > 1 ? 's' : ''} para el descanso.` : 'Momento de descanso y ajuste táctico.'}`,
  periodEndFinal: (home, away) =>
    `Final del partido. Resultado ${home} a ${away}.`,
  finalWindow: (period, secLeft, pendingCount = 0) =>
    `Últimos ${secLeft} segundos de la parte ${period}.${pendingCount > 0 ? ` ${pendingCount} cambio${pendingCount > 1 ? 's' : ''} listo${pendingCount > 1 ? 's' : ''}.` : ''}`,
  concededStreak: () =>
    'Racha en contra. Recomiendo pasar a tres dos uno y cerrar carril central.',
  blueCard: (outName, inName, slot) =>
    `Tarjeta azul para ${outName}. ${inName ? `Sugiero meter a ${inName} en ${slot}.` : 'Sin suplentes disponibles.'}`,
  injury: (outName, inName, slot) =>
    `Lesión de ${outName}. ${inName ? `Sugiero relevo de ${inName} en ${slot}.` : 'Sin suplentes disponibles.'}`,
  multiThreat: (count) =>
    `Atención: ${count} rivales marcados con peligro. Activar vigilancias y bloque.`,
  score: (homeName, home, rivalName, away, period, timeTxt) =>
    `${homeName} ${home}, ${rivalName} ${away}. Parte ${period}, ${timeTxt}.`,
  applied: (label = 'Sugerencia') => `${label} aplicada.`,
  dismissed: () => 'Sugerencia descartada.',
  testMode90: () => 'Modo prueba activado: cuatro partes de noventa segundos.',
  noAdvice: () => 'Nada.',
  rivalAnalysis: (changeLabel, formation, phase) =>
    `Análisis por ${changeLabel}: recomiendo ${formation} en fase ${phase}.`,
};
