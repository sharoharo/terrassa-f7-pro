/**
 * Plantillas de locución deterministas (es-ES) para Terrassa F7 Pro v2.
 * Centraliza mensajes CRITICAL, QUERY y SOFT para mantener consistencia
 * entre el motor de automatizaciones y la salida por voz offline.
 */

export const SPEECH_PRIORITY = {
  CRITICAL: 'critical',
  QUERY: 'query',
  SOFT: 'soft',
};

export const PERIOD_ORDINALS = {
  1: 'primera',
  2: 'segunda',
  3: 'tercera',
  4: 'cuarta',
};

export function formatDurationSpeech(totalSec) {
  const sec = Math.max(0, Math.round(Number(totalSec) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins === 0) return `${rem} segundo${rem === 1 ? '' : 's'}`;
  if (rem === 0) return `${mins} minuto${mins === 1 ? '' : 's'}`;
  if (mins === 1 && rem === 30) return '1 minuto y medio';
  return `${mins} minuto${mins === 1 ? '' : 's'} y ${rem} segundo${rem === 1 ? '' : 's'}`;
}

export const SPEECH_TEMPLATES = {
  CRITICAL: {
    /**
     * Aviso crítico al concluir una parte.
     * En las partes 1–3 recuerda revisar cambios; en la 4.ª anuncia cierre de partido.
     */
    periodEnd(period) {
      const p = Math.max(1, Math.min(4, Number(period) || 1));
      const ord = PERIOD_ORDINALS[p] || `${p}.ª`;
      if (p >= 4) {
        return `Fin de la ${ord} parte. Cierre de partido.`;
      }
      return `Fin de la ${ord} parte. Revisa cambios.`;
    },

    /**
     * Pre-aviso único cuando restan pocos segundos de parte.
     */
    periodWarning(sec) {
      const s = Math.max(1, Math.ceil(Number(sec) || 0));
      return `Quedan ${s} segundos de parte.`;
    },

    /**
     * Alerta crítica de tarjeta azul con relevo sugerido.
     */
    blueCard(playerName, suggestedName, slot) {
      const sug = suggestedName
        ? `Sugiero meter a ${suggestedName} en ${slot}.`
        : 'Sin suplentes disponibles.';
      return `Tarjeta azul para ${playerName || 'jugador'}. ${sug}`;
    },
  },
};

export const periodEnd = SPEECH_TEMPLATES.CRITICAL.periodEnd;
export const periodWarning = SPEECH_TEMPLATES.CRITICAL.periodWarning;
