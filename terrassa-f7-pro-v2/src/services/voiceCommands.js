/**
 * Servicio push-to-talk de comandos de voz offline (Web Speech API, es-ES).
 * - Sin escucha continua en segundo plano: solo escucha al pulsar `Mic`.
 * - Se pausa automáticamente mientras habla `voiceCoach` para evitar eco.
 * - Intenciones deterministas sobre `store.js`: esquemas (rival/propio),
 *   cronómetro/partes, consultas, pizarra/vistas y acciones críticas con undo.
 */

import { DEFAULT_PERIOD_DURATION_SEC, FORMATIONS } from '../data/defaults.js';
import { formatDurationSpeech } from './speechTemplates.js';

const PERIOD_WORDS = [
  { num: 1, rx: /\b(primera|uno|1\.?ª?|1)\b/ },
  { num: 2, rx: /\b(segunda|dos|2\.?ª?|2)\b/ },
  { num: 3, rx: /\b(tercera|tres|3\.?ª?|3)\b/ },
  { num: 4, rx: /\b(cuarta|cuatro|4\.?ª?|4)\b/ },
];

const PHASE_MAP = [
  { id: 'ABP',  rx: /bal[oó]n parado|c[oó]rner|abp|falta/ },
  { id: 'SAL',  rx: /salida/ },
  { id: 'ATA',  rx: /ataque/ },
  { id: 'T-DF', rx: /transici[oó]n defensiva|tras p[eé]rdida/ },
  { id: 'T-OF', rx: /transici[oó]n ofensiva|contra|transici[oó]n/ },
  { id: 'DEF',  rx: /defensa|bloque/ },
];

const FORMATION_RX = /\b([0-9]-[0-9](?:-[0-9])?)\b/;

const WORD_NUMBERS = [
  [/\bcuarenta\s+y\s+cinco\b/g, '45'],
  [/\bnoventa\b/g, '90'],
  [/\bsesenta\b/g, '60'],
  [/\btreinta\b/g, '30'],
  [/\bveinte\b/g, '20'],
  [/\bquince\b/g, '15'],
  [/\bdoce\b/g, '12'],
  [/\bdiez\b/g, '10'],
  [/\bnueve\b/g, '9'],
  [/\bocho\b/g, '8'],
  [/\bsiete\b/g, '7'],
  [/\bseis\b/g, '6'],
  [/\bcinco\b/g, '5'],
  [/\bcuatro\b/g, '4'],
  [/\btres\b/g, '3'],
  [/\bdos\b/g, '2'],
  [/\b(un|uno|una)\b/g, '1'],
];

/**
 * Parsea duraciones habladas en español a segundos:
 *   "1 minuto y medio" -> 90, "1,5 minutos" -> 90, "90 segundos" -> 90,
 *   "2 minutos y 30 segundos" -> 150, "1:30" -> 90, "15 minutos" -> 900.
 */
export function parseDurationSeconds(rawText) {
  let s = String(rawText || '').toLowerCase().normalize('NFC');
  WORD_NUMBERS.forEach(([rx, val]) => {
    s = s.replace(rx, val);
  });

  // Formato explícito MM:SS (ej. "1:30")
  const colonMatch = s.match(/\b(\d{1,2})\s*:\s*(\d{2})\b/);
  if (colonMatch) {
    return Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
  }

  // "medio minuto"
  if (/\bmedio\s+minuto\b/.test(s)) {
    return 30;
  }

  // Minutos + opcional "y medio" o segundos ("1 minuto y medio", "1,5 minutos", "2 minutos y 30 segundos")
  const minMatch = s.match(
    /(\d+(?:[.,]\d+)?)\s*min(?:uto)?s?(?:\s*(?:y|con)\s*(?:(medio|media)|(\d+)\s*(?:seg(?:undo)?s?)?))?/
  );
  if (minMatch) {
    const mins = Number.parseFloat(minMatch[1].replace(',', '.'));
    if (Number.isFinite(mins)) {
      let extraSec = 0;
      if (minMatch[2]) extraSec = 30;
      else if (minMatch[3]) extraSec = Number(minMatch[3]);
      return Math.round(mins * 60 + extraSec);
    }
  }

  // Solo segundos ("90 segundos", "45 seg")
  const secMatch = s.match(/(\d+)\s*seg(?:undo)?s?/);
  if (secMatch) {
    return Number(secMatch[1]);
  }

  return null;
}

export class VoiceCommands {
  constructor({ store, coach, onToast, onCriticalAction }) {
    this.store = store;
    this.coach = coach;
    this.onToast = onToast || (() => {});
    this.onCriticalAction = onCriticalAction || (() => {});
    this.recognition = null;
    this.pausedBySpeech = false;
    const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    this.supported = Boolean(SR);
    this._SR = SR;
  }

  pauseForSpeech() {
    this.pausedBySpeech = true;
    if (this.recognition) {
      try { this.recognition.abort(); } catch { /* noop */ }
      this.recognition = null;
      this.store.setVoiceListening(false);
    }
  }

  resumeAfterSpeech() {
    this.pausedBySpeech = false;
  }

  startPushToTalk() {
    if (!this.supported) {
      this.onToast('Voz no disponible en este navegador (usa Chrome/Edge/Safari).');
      return false;
    }
    if (this.pausedBySpeech) {
      this.coach?.stopAll();
      this.pausedBySpeech = false;
    }
    if (this.recognition) {
      this.stop();
      return false;
    }

    const rec = new this._SR();
    rec.lang = 'es-ES';
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      this.store.setVoiceListening(true);
    };
    rec.onresult = (event) => {
      const text = event.results?.[0]?.[0]?.transcript || '';
      if (text) this.executeTranscript(text);
    };
    rec.onerror = (ev) => {
      if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
        this.onToast(`Mic: ${ev.error}`);
      }
      this.store.setVoiceListening(false);
      this.recognition = null;
    };
    rec.onend = () => {
      this.store.setVoiceListening(false);
      this.recognition = null;
    };

    this.recognition = rec;
    try {
      rec.start();
      return true;
    } catch {
      this.recognition = null;
      this.store.setVoiceListening(false);
      return false;
    }
  }

  stop() {
    if (this.recognition) {
      try { this.recognition.stop(); } catch { /* noop */ }
      this.recognition = null;
    }
    this.store.setVoiceListening(false);
  }

  /**
   * Ejecuta un texto reconocido de forma determinista sobre store.js.
   * También puede invocarse manualmente para pruebas sin micrófono.
   */
  executeTranscript(rawText) {
    const raw = String(rawText || '').trim();
    if (!raw) return { ok: false, intent: 'empty' };
    const text = raw.toLowerCase().normalize('NFC');
    this.onToast(`Oído: "${raw}"`);

    const speakQuery = (msg) => this.coach?.say(msg, { priority: 'query', force: true });

    // --- Control inmediato de voz ---
    if (/\b(calla|silencio|para de hablar|basta)\b/.test(text)) {
      this.coach?.stopAll();
      return { ok: true, intent: 'silence' };
    }
    if (/\b(repite|repíteme|otra vez)\b/.test(text)) {
      this.coach?.repeatLast();
      return { ok: true, intent: 'repeat' };
    }

    // --- Nota rápida ("nota: [texto corto]") ---
    const noteMatch = raw.match(/^\s*nota\s*[:,\-]?\s*(.+)$/i);
    if (noteMatch && noteMatch[1]) {
      const noteText = noteMatch[1].trim();
      const part = this.store.addQuickNote(noteText);
      speakQuery(`Nota guardada en ${part?.label || 'la parte'}.`);
      return { ok: true, intent: 'note', text: noteText };
    }

    // --- Duración configurable de parte y modo prueba ---
    if (/\b(duraci[oó]n\s+(?:de\s+)?(?:parte\s+)?(normal|est[aá]ndar|oficial)|quitar\s+modo\s+prueba|desactivar\s+modo\s+prueba)\b/.test(text)) {
      const res = this.store.setPeriodDuration(DEFAULT_PERIOD_DURATION_SEC, { testMode: false });
      speakQuery(`Duración normal de ${formatDurationSpeech(res.periodDurationSec)}. Modo prueba desactivado.`);
      return { ok: true, intent: 'clock_duration_normal', ...res };
    }

    if (/\bmodo\s+prueba\b/.test(text)) {
      const parsed = parseDurationSeconds(text);
      const sec = parsed && parsed >= 10 ? parsed : 90;
      const res = this.store.setPeriodDuration(sec, { testMode: true });
      speakQuery(`Modo prueba activo: partes de ${formatDurationSpeech(res.periodDurationSec)}.`);
      return { ok: true, intent: 'clock_test_mode', ...res };
    }

    if (/\b(duraci[oó]n(?:\s+de)?(?:\s+la)?\s+parte|duraci[oó]n\s+a|parte\s+de)\b/.test(text)) {
      const parsed = parseDurationSeconds(text);
      if (parsed && parsed >= 10) {
        const isShortTest = parsed < 300;
        const res = this.store.setPeriodDuration(parsed, { testMode: isShortTest });
        const modeHint = res.testMode ? ' Modo prueba activo.' : '';
        speakQuery(`Duración de parte fijada en ${formatDurationSpeech(res.periodDurationSec)}.${modeHint}`);
        return { ok: true, intent: 'clock_set_duration', ...res };
      }
      speakQuery('No entendí la duración. Prueba: duración parte 1 minuto y medio.');
      return { ok: false, intent: 'clock_set_duration_invalid' };
    }

    // --- Cronómetro y partido ---
    if (/\b(pitido inicial|inicio|empieza|arranca)\b/.test(text) && /(parte|pitido inicial)/.test(text)) {
      const foundPeriod = PERIOD_WORDS.find((pw) => pw.rx.test(text));
      const periodNum = foundPeriod?.num || (/\bpitido inicial\b/.test(text) ? (this.store.state.match.clock?.period || 1) : 1);
      const res = this.store.startPeriod(periodNum);
      const warnTxt = res.warnings.length ? ` Atención: ${res.warnings.join(' y ')}.` : '';
      speakQuery(`Inicio parte ${res.period}.${warnTxt}`);
      return { ok: true, intent: 'period_start', period: res.period };
    }

    if (/\b(fin parte|fin de parte|descanso|pitido final|final partido)\b/.test(text)) {
      const res = this.store.endPeriod();
      if (res.isFinal) {
        speakQuery(`Final del partido. Resultado ${res.score.team} a ${res.score.rival}.`);
      } else {
        const subTxt = res.pendingSubsCount ? ` Tienes ${res.pendingSubsCount} cambios pendientes.` : '';
        speakQuery(`Descanso. ${res.score.team} a ${res.score.rival}. Preparada parte ${res.nextPeriod}.${subTxt}`);
      }
      return { ok: true, intent: 'period_end', ...res };
    }

    if (/\b(pausa|para reloj|para el crono|detén)\b/.test(text)) {
      this.store.pauseClock();
      speakQuery('Cronómetro pausado.');
      return { ok: true, intent: 'clock_pause' };
    }
    if (/\b(reanuda|sigue|continúa|continua|arranca reloj)\b/.test(text)) {
      this.store.resumeClock();
      speakQuery('Cronómetro en marcha.');
      return { ok: true, intent: 'clock_resume' };
    }
    if (/\b(tiempo|minuto|cuánto queda|cuanto queda)\b/.test(text) && !/\b(añade|suma|corrige|pon)\b/.test(text)) {
      const c = this.store.state.match.clock;
      const secs = Math.floor(this.store.getLiveElapsedSec());
      const durationSec = this.store.getPeriodDurationSec();
      if (/cu[aá]nto queda/.test(text)) {
        const remaining = Math.max(0, Math.ceil(durationSec - secs));
        speakQuery(
          remaining <= 0
            ? `Tiempo de la parte ${c.period} cumplido.`
            : `Quedan ${formatDurationSpeech(remaining)} de la parte ${c.period}.`
        );
        return { ok: true, intent: 'clock_remaining', remaining };
      }
      const min = Math.floor(secs / 60);
      const rem = secs % 60;
      speakQuery(
        c.running
          ? `Parte ${c.period}, minuto ${min} y ${rem} segundos.`
          : `Parte ${c.period}, cronómetro pausado en ${min}:${String(rem).padStart(2, '0')}.`
      );
      return { ok: true, intent: 'clock_query' };
    }

    // --- Ajustes rápidos de cronómetro ("añade X minutos", "corrige minuto X") ---
    const addMinMatch = text.match(/(?:a[ñn]ade|suma)\s+(\d+)\s*min(?:uto)?s?/);
    if (addMinMatch) {
      const delta = Number(addMinMatch[1]);
      const nextMin = Math.floor(this.store.adjustClockMinutes(delta) / 60);
      speakQuery(`Añadidos ${delta} minutos. Minuto ${nextMin}.`);
      return { ok: true, intent: 'clock_add_min', delta, minute: nextMin };
    }

    const setMinMatch = text.match(/(?:corrige|pon(?:er)?|fija)\s+(?:el\s+)?minuto\s+(\d+)/);
    if (setMinMatch) {
      const target = Number(setMinMatch[1]);
      this.store.setClockMinute(target);
      speakQuery(`Cronómetro fijado en el minuto ${target}.`);
      return { ok: true, intent: 'clock_set_min', minute: target };
    }

    // --- Consultas prioritarias (sin confirmación) ---
    if (/\b(resultado|cómo vamos|como vamos|marcador)\b/.test(text)) {
      const s = this.store.getScore();
      const c = this.store.state.match.clock;
      const min = Math.floor(this.store.getLiveElapsedSec() / 60);
      const timeTxt = c.running ? `minuto ${min}` : 'cronómetro pausado';
      speakQuery(`${this.store.state.match.homeName} ${s.team}, ${this.store.state.match.rival.name} ${s.rival}. Parte ${c.period}, ${timeTxt}.`);
      return { ok: true, intent: 'query_score' };
    }

    if (/\b(léeme notas|leeme notas|lee las notas|lee notas|chuleta)\b/.test(text)) {
      const note = this.store.getCurrentExplainNote();
      speakQuery(note.replace(/[-•\n]+/g, '. '));
      return { ok: true, intent: 'query_notes' };
    }

    if (/\b(quién falta|quien falta|pendientes|cambios listos)\b/.test(text)) {
      const part = this.store.getCurrentPart() || this.store.state.match.parts[`part${this.store.state.match.clock?.period || 1}`];
      const pending = part?.pendingSubs?.length || 0;
      const warns = this.store.getWarnings();
      const bits = [];
      if (pending > 0) bits.push(`${pending} cambio${pending > 1 ? 's' : ''} listo${pending > 1 ? 's' : ''} para el descanso`);
      if (warns.length > 0) bits.push(`${warns.length} aviso${warns.length > 1 ? 's' : ''} de normativa`);
      speakQuery(bits.length ? bits.join('. ') : 'Sin cambios pendientes ni avisos.');
      return { ok: true, intent: 'query_pending' };
    }

    // --- Acciones críticas (con chip de deshacer) ---
    if (/\b(anula gol|quita gol|anular gol)\b/.test(text)) {
      const removed = this.store.undoLastGoal();
      if (removed) {
        const s = this.store.getScore();
        speakQuery(`Gol anulado. Marcador ${s.team} a ${s.rival}.`);
        return { ok: true, intent: 'goal_undo' };
      }
      speakQuery('No hay goles para anular.');
      return { ok: false, intent: 'goal_undo_empty' };
    }

    if (/\bgol nuestro\b|\bgol terrassa\b|\bgol local\b/.test(text)) {
      const res = this.store.addGoal({ team: 'home' });
      const s = this.store.getScore();
      this.onCriticalAction({ label: `Gol nuestro (${s.team}–${s.rival})`, kind: 'goal', partId: res?.partId, goalId: res?.goal?.id });
      speakQuery(`Gol nuestro. ${s.team} a ${s.rival}.`);
      return { ok: true, intent: 'goal_home' };
    }

    if (/\bgol rival\b|\bgol en contra\b/.test(text)) {
      const res = this.store.addGoal({ team: 'away' });
      const s = this.store.getScore();
      this.onCriticalAction({ label: `Gol rival (${s.team}–${s.rival})`, kind: 'goal', partId: res?.partId, goalId: res?.goal?.id });
      speakQuery(`Gol rival. ${s.team} a ${s.rival}.`);
      return { ok: true, intent: 'goal_away' };
    }

    const blueMatch = text.match(/tarjeta azul.*?dorsal\s*(\d+)|azul.*?(\d+)/);
    if (blueMatch) {
      const num = Number(blueMatch[1] || blueMatch[2]);
      const player = this.store.findHomePlayerByDorsal(num);
      if (player) {
        const board = this.store.getActiveBoard();
        const tok = (board.homeTokens || []).find((t) => t.playerId === player.id);
        this.store.setPlayerStatus(player.id, 'blue_card', tok?.id || null);
        this.onCriticalAction({ label: `Azul dorsal ${num} (${player.name})`, kind: 'status', playerId: player.id, prevStatus: 'available' });
        return { ok: true, intent: 'blue_card', dorsal: num };
      }
      speakQuery(`No encuentro el dorsal ${num}.`);
      return { ok: false, intent: 'blue_card_missing' };
    }

    const injMatch = text.match(/lesi[oó]n.*?dorsal\s*(\d+)|lesionado.*?(\d+)/);
    if (injMatch) {
      const num = Number(injMatch[1] || injMatch[2]);
      const player = this.store.findHomePlayerByDorsal(num);
      if (player) {
        this.store.setPlayerStatus(player.id, 'injured');
        this.onCriticalAction({ label: `Lesión dorsal ${num} (${player.name})`, kind: 'status', playerId: player.id, prevStatus: 'available' });
        speakQuery(`Dorsal ${num}, ${player.name}, marcado como lesionado.`);
        return { ok: true, intent: 'injury', dorsal: num };
      }
      speakQuery(`No encuentro el dorsal ${num}.`);
      return { ok: false, intent: 'injury_missing' };
    }

    // --- Cambios por voz ("entra X por Y") ---
    const subMatch = text.match(/\bentra\s+([a-záéíóúñ0-9]+)\s+por\s+([a-záéíóúñ0-9]+)\b/);
    if (subMatch) {
      const res = this.store.swapPlayersByName(subMatch[1], subMatch[2]);
      if (res?.ok) {
        this.onCriticalAction({
          label: `${res.mode === 'live' ? 'Cambio' : 'Programado'}: ${res.inName} por ${res.outName}`,
          kind: 'undoBoard',
        });
        speakQuery(
          res.mode === 'live'
            ? `Cambio realizado: entra ${res.inName} por ${res.outName}.`
            : `Programado para el descanso: entra ${res.inName} por ${res.outName}.`
        );
        return { ok: true, intent: 'sub_voice', ...res };
      }
      speakQuery(res?.reason || 'No pude realizar ese cambio.');
      return { ok: false, intent: 'sub_voice_failed', reason: res?.reason };
    }

    // --- Cambio de portero ("portero [X]") ---
    const gkMatch = text.match(/^\s*portero\s+([a-záéíóúñ0-9]+)\s*$/);
    if (gkMatch) {
      const res = this.store.setGoalkeeperByName(gkMatch[1]);
      if (res?.ok) {
        this.onCriticalAction({ label: `Portero: ${res.name}`, kind: 'undoBoard' });
        speakQuery(`${res.name} asignado a portería.`);
        return { ok: true, intent: 'set_gk', name: res.name };
      }
      speakQuery(res?.reason || 'No encuentro ese jugador.');
      return { ok: false, intent: 'set_gk_failed' };
    }

    // --- Peligro dorsal rival ---
    const rmThreat = text.match(/quita(?:r)?\s+peligro.*?dorsal\s*(\d+)/);
    if (rmThreat) {
      const num = Number(rmThreat[1]);
      const tok = this.store.findRivalTokenByDorsal(num);
      if (tok) {
        this.store.state.match.rival.threats = (this.store.state.match.rival.threats || []).filter((th) => th.pieceId !== tok.id);
        this.store.notify('rival');
        speakQuery(`Peligro quitado al dorsal ${num} rival.`);
        return { ok: true, intent: 'threat_remove', dorsal: num };
      }
      speakQuery(`No encuentro el dorsal ${num} rival.`);
      return { ok: false, intent: 'threat_missing' };
    }

    const addThreat = text.match(/peligro.*?dorsal\s*(\d+)/);
    if (addThreat) {
      const num = Number(addThreat[1]);
      const tok = this.store.findRivalTokenByDorsal(num);
      if (tok) {
        const exists = (this.store.state.match.rival.threats || []).some((th) => th.pieceId === tok.id);
        if (!exists) this.store.toggleRivalThreat(tok.id);
        speakQuery(`Dorsal ${num} rival marcado como peligro.`);
        return { ok: true, intent: 'threat_add', dorsal: num };
      }
      speakQuery(`No encuentro el dorsal ${num} rival.`);
      return { ok: false, intent: 'threat_missing' };
    }

    // --- Bloque rival ("bloque alto | medio | bajo") ---
    const blockMatch = text.match(/\bbloque\s+(alto|medio|bajo)\b/);
    if (blockMatch) {
      const map = { alto: 'high', medio: 'mid', bajo: 'low' };
      this.store.updateRivalStyle({ block: map[blockMatch[1]] });
      speakQuery(`Bloque rival ${blockMatch[1]}.`);
      return { ok: true, intent: 'rival_block', block: map[blockMatch[1]] };
    }

    // --- Esquemas (regex [0-9]-[0-9](-[0-9])?) ---
    const formMatch = text.match(FORMATION_RX);
    if (formMatch && (/\besquema\b|\bsistema\b|\bdibujo\b/.test(text) || FORMATIONS[formMatch[1]])) {
      const code = formMatch[1];
      const isRival = /\brival\b/.test(text);
      const validCode = FORMATIONS[code] ? code : null;
      if (!validCode) {
        speakQuery(`Esquema ${code} no disponible.`);
        return { ok: false, intent: 'formation_unknown', code };
      }
      if (isRival) {
        this.store.setRivalFormation(validCode);
        speakQuery(`Esquema rival ${validCode}, manteniendo peligros.`);
        return { ok: true, intent: 'rival_formation', code: validCode };
      }
      this.store.applyFormation(validCode);
      speakQuery(`Nuestro esquema ${validCode}.`);
      return { ok: true, intent: 'team_formation', code: validCode };
    }

    // --- Pizarra y vistas ---
    if (/\b(modo pizarra|pizarra libre|ir a pizarra)\b/.test(text)) {
      this.store.setModeByBadge('P');
      speakQuery('Modo pizarra.');
      return { ok: true, intent: 'mode_tactic' };
    }
    if (/\b(salir explicaci[oó]n|modo normal|cierra explicaci[oó]n)\b/.test(text)) {
      this.store.setExplainMode(false);
      speakQuery('Modo normal.');
      return { ok: true, intent: 'explain_off' };
    }
    if (/\b(modo explicaci[oó]n|explicaci[oó]n|explicar)\b/.test(text)) {
      this.store.setExplainMode(true);
      this.onToast('Modo Explicación (candado activo)');
      return { ok: true, intent: 'explain_on' };
    }
    if (/\b(paso siguiente|siguiente paso|siguiente)\b/.test(text)) {
      const res = this.store.nextPlayStep();
      if (res) {
        speakQuery(`Paso ${res.index + 1} de ${res.total}.`);
        return { ok: true, intent: 'step_next' };
      }
      return { ok: false, intent: 'no_sequence' };
    }
    if (/\b(paso anterior|anterior paso|anterior)\b/.test(text)) {
      const res = this.store.prevPlayStep();
      if (res) {
        speakQuery(`Paso ${res.index + 1} de ${res.total}.`);
        return { ok: true, intent: 'step_prev' };
      }
      return { ok: false, intent: 'no_sequence' };
    }
    if (/\b(oculta rival|esconde rival|sin rival)\b/.test(text)) {
      this.store.setRivalVisible(false);
      return { ok: true, intent: 'rival_hide' };
    }
    if (/\b(muestra rival|enseña rival|con rival)\b/.test(text)) {
      this.store.setRivalVisible(true);
      return { ok: true, intent: 'rival_show' };
    }
    if (/\b(oculta equipo|esconde equipo|sin equipo|oculta fichas)\b/.test(text)) {
      this.store.setTeamVisible(false);
      return { ok: true, intent: 'team_hide' };
    }
    if (/\b(muestra equipo|enseña equipo|con equipo|muestra fichas)\b/.test(text)) {
      this.store.setTeamVisible(true);
      return { ok: true, intent: 'team_show' };
    }
    if (/\b(limpiar flechas|borra flechas|limpia flechas|borrar trazos)\b/.test(text)) {
      this.store.clearVectors();
      return { ok: true, intent: 'vectors_clear' };
    }
    if (/\bdeshacer\b/.test(text)) {
      this.store.undo();
      return { ok: true, intent: 'undo' };
    }

    // --- Fases tácticas ---
    if (/\bfase\b/.test(text)) {
      const hit = PHASE_MAP.find((pm) => pm.rx.test(text));
      if (hit) {
        this.store.setMoment(hit.id);
        speakQuery(`Fase ${hit.id}.`);
        return { ok: true, intent: 'phase', phase: hit.id };
      }
    }

    this.onToast(`No entendí: "${raw}"`);
    return { ok: false, intent: 'unknown', raw };
  }
}
