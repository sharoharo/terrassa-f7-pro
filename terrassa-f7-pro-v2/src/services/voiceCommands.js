/**
 * Servicio tap-to-talk de comandos de voz offline (Web Speech API, es-ES) — v2.3.
 * - 1 toque abre, otro cierra.
 * - Auto-stop por silencio ~1,3 s.
 * - Swipe sobre el botón Mic cancela sin ejecutar.
 * - Al abrir: corta `speechSynthesis` y vibra 20 ms (`navigator.vibrate(20)`).
 * - Se pausa automáticamente mientras habla `voiceCoach` (+300 ms de margen).
 * - Normaliza transcripciones (`voiceNormalizer.js`), registra telemetría
 *   (`voiceLatencyMs`, `sttConfidence`) y ofrece chip `Deshacer` de 4 s en mutaciones.
 */

import { FORMATIONS, KEY_EVENT_META } from '../data/defaults.js';
import { buildLockerBriefingData } from '../modes/lockerBriefingModal.js';
import { normalizeVoiceText } from './voiceNormalizer.js';
import { speechTemplates } from './speechTemplates.js';

const AUTO_STOP_MS = 1300;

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

const FORMATION_RX = /\b([0-9]-[0-9](?:-[0-9]){0,2})\b/;

export class VoiceCommands {
  constructor({ store, coach, onToast, onInterim, onCriticalAction, onApplySuggestion, onDismissSuggestion }) {
    this.store = store;
    this.coach = coach;
    this.onToast = onToast || (() => {});
    this.onInterim = onInterim || (() => {});
    this.onCriticalAction = onCriticalAction || (() => {});
    this.onApplySuggestion = onApplySuggestion || (() => false);
    this.onDismissSuggestion = onDismissSuggestion || (() => false);
    this.recognition = null;
    this.pausedBySpeech = false;
    this._silenceTimer = null;
    this._startedAt = 0;
    this._cancelled = false;

    const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    this.supported = Boolean(SR);
    this._SR = SR;
  }

  pauseForSpeech() {
    this.pausedBySpeech = true;
    if (this.recognition) {
      this._clearSilenceTimer();
      try { this.recognition.abort(); } catch { /* noop */ }
      this.recognition = null;
      this.onInterim('');
      this.store.setVoiceListening(false);
    }
  }

  resumeAfterSpeech() {
    this.pausedBySpeech = false;
  }

  _clearSilenceTimer() {
    if (this._silenceTimer) {
      clearTimeout(this._silenceTimer);
      this._silenceTimer = null;
    }
  }

  _armSilenceTimer() {
    this._clearSilenceTimer();
    this._silenceTimer = setTimeout(() => {
      if (this.recognition) this.stop();
    }, AUTO_STOP_MS);
  }

  cancel() {
    const hadSession = Boolean(this.recognition) && !this._cancelled;
    this._cancelled = true;
    this._clearSilenceTimer();
    if (this.recognition) {
      try { this.recognition.abort(); } catch { /* noop */ }
      this.recognition = null;
    }
    this.onInterim('');
    this.store.setVoiceListening(false);
    if (hadSession) {
      this.onToast('Voz cancelada');
    }
  }

  /** Toggle tap-to-talk: 1 toque abre, otro cierra. */
  startPushToTalk() {
    if (this.recognition) {
      this.stop();
      return false;
    }
    if (!this.supported) {
      this.onToast('Voz no disponible en este navegador (usa Chrome/Edge/Safari).');
      return false;
    }

    this.coach?.stopAll();
    this.pausedBySpeech = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(20);
    } catch { /* noop */ }

    const rec = new this._SR();
    rec.lang = 'es-ES';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    this._cancelled = false;
    this._startedAt = Date.now();

    let latestTranscript = '';
    let latestConfidence = null;

    rec.onstart = () => {
      this.onInterim('Escuchando...');
      this.store.setVoiceListening(true);
      this._armSilenceTimer();
    };
    rec.onspeechstart = () => this._armSilenceTimer();
    rec.onresult = (event) => {
      this._armSilenceTimer();
      const last = event.results?.[event.results.length - 1];
      const alt = last?.[0];
      if (!alt) return;
      latestTranscript = alt.transcript || '';
      latestConfidence = typeof alt.confidence === 'number' && alt.confidence > 0 ? alt.confidence : null;
      if (latestTranscript && !last.isFinal) {
        this.onInterim(latestTranscript);
      }
      if (last.isFinal && !this._cancelled && latestTranscript) {
        const latencyMs = Math.max(0, Date.now() - this._startedAt);
        this._clearSilenceTimer();
        this.onInterim('');
        this.executeTranscript(latestTranscript, { latencyMs, confidence: latestConfidence });
        latestTranscript = '';
      }
    };
    rec.onerror = (ev) => {
      this._clearSilenceTimer();
      this.onInterim('');
      if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
        this.onToast(`Mic: ${ev.error}`);
      }
      this.store.setVoiceListening(false);
      this.recognition = null;
    };
    rec.onend = () => {
      this._clearSilenceTimer();
      this.onInterim('');
      if (!this._cancelled && latestTranscript) {
        const latencyMs = Math.max(0, Date.now() - this._startedAt);
        this.executeTranscript(latestTranscript, { latencyMs, confidence: latestConfidence });
      }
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
    this._clearSilenceTimer();
    if (this.recognition) {
      try { this.recognition.stop(); } catch { /* noop */ }
      this.recognition = null;
    }
    this.store.setVoiceListening(false);
  }

  /**
   * Ejecuta un texto reconocido de forma determinista sobre `store.js`.
   */
  executeTranscript(rawText, meta = {}) {
    const t0 = Date.now();
    const raw = String(rawText || '').trim();
    if (!raw) return { ok: false, intent: 'empty' };

    const text = normalizeVoiceText(raw);
    const sttConfidence = meta.confidence ?? null;
    this.onToast(`Oído: "${raw}"`);

    const speakQuery = (msg) => this.coach?.say(msg, { priority: 'query', force: true });
    const finalize = (result) => {
      const voiceLatencyMs = meta.latencyMs ?? Math.max(0, Date.now() - t0);
      this.store.recordTelemetry?.({
        trigger: `voice:${result.intent}`,
        priority: result.priority || 'soft',
        outcome: result.ok ? 'applied' : 'ignored',
        voiceLatencyMs,
        sttConfidence,
      });
      return { ...result, voiceLatencyMs, sttConfidence };
    };

    // --- Control inmediato de voz ---
    if (/\b(calla|silencio|para de hablar|basta)\b/.test(text)) {
      this.coach?.stopAll();
      return finalize({ ok: true, intent: 'silence' });
    }
    if (/\b(repite|repíteme|otra vez)\b/.test(text)) {
      this.coach?.repeatLast();
      return finalize({ ok: true, intent: 'repeat' });
    }

    // --- Sugerencia activa del ASSISTANT ---
    if (/\b(aplica sugerencia|aplicar sugerencia|aplica recomendaci[oó]n|acepta sugerencia)\b/.test(text)) {
      const ok = Boolean(this.onApplySuggestion());
      if (ok) speakQuery(speechTemplates.applied('Sugerencia'));
      else speakQuery('No hay sugerencia activa.');
      return finalize({ ok, intent: 'suggestion_apply', priority: 'high' });
    }
    if (/\b(descarta|descartar|ignora sugerencia|descarta sugerencia)\b/.test(text)) {
      const ok = Boolean(this.onDismissSuggestion());
      if (ok) speakQuery(speechTemplates.dismissed());
      else speakQuery('No hay sugerencia para descartar.');
      return finalize({ ok, intent: 'suggestion_dismiss', priority: 'soft' });
    }

    // --- Modo prueba 90 segundos ---
    if (/\b(modo prueba|prueba 90|simulaci[oó]n 90|test 90)\b/.test(text)) {
      this.store.loadTestSimulation90();
      speakQuery(speechTemplates.testMode90());
      return finalize({ ok: true, intent: 'test_mode_90', priority: 'high' });
    }

    // --- Charla de vestuario pre-partido (v2.28) ---
    if (/\b(abrir charla|charla de vestuario|charla vestuario|charla prepartido|modo vestuario)\b/.test(text)) {
      this.store.openLockerBriefing(0);
      speakQuery('Charla de vestuario abierta. Pantalla uno, siete inicial.');
      return finalize({ ok: true, intent: 'locker_open', priority: 'high' });
    }
    if (this.store.state.ui?.lockerBriefingOpen) {
      if (/\b(cerrar charla|salir charla|a jugar|empezar partido)\b/.test(text)) {
        this.coach?.stopAll();
        this.store.closeLockerBriefing();
        this.store.setModeByBadge('1');
        speakQuery('Listos en primera parte.');
        return finalize({ ok: true, intent: 'locker_close', priority: 'high' });
      }
      if (/\b(siguiente pantalla|pantalla siguiente|avanza pantalla)\b/.test(text)) {
        const cur = this.store.state.ui.lockerBriefingSlide || 0;
        const next = this.store.setLockerBriefingSlide(cur + 1);
        const titles = ['Siete inicial', 'Plan de jugadas', 'Claves del rival'];
        speakQuery(`Pantalla ${next + 1}, ${titles[next] || ''}.`);
        return finalize({ ok: true, intent: 'locker_next', slide: next });
      }
      if (/\b(pantalla anterior|anterior pantalla|vuelve atr[aá]s)\b/.test(text)) {
        const cur = this.store.state.ui.lockerBriefingSlide || 0;
        const prev = this.store.setLockerBriefingSlide(cur - 1);
        const titles = ['Siete inicial', 'Plan de jugadas', 'Claves del rival'];
        speakQuery(`Pantalla ${prev + 1}, ${titles[prev] || ''}.`);
        return finalize({ ok: true, intent: 'locker_prev', slide: prev });
      }
      if (/\b(leer pantalla|leer charla|lee pantalla|lee charla)\b/.test(text)) {
        const lb = buildLockerBriefingData(this.store);
        const txt =
          lb.slide === 0
            ? lb.screen1.spokenScript
            : lb.slide === 1
              ? lb.screen2.activePlay?.stepSpeech || ''
              : lb.screen3.spokenScript;
        if (txt) speakQuery(txt);
        return finalize({ ok: Boolean(txt), intent: 'locker_speak', slide: lb.slide });
      }
    }

    // --- Modo Entrenamiento (Ejercicios + Series, v2.29) ---
    if (/\b(modo entrenamiento|abrir entrenamiento|ejercicios de entrenamiento|abrir entreno)\b/.test(text)) {
      this.store.openTrainingModal();
      speakQuery('Modo entrenamiento abierto.');
      return finalize({ ok: true, intent: 'training_open', priority: 'high' });
    }
    if (this.store.state.ui?.trainingActive) {
      if (/\b(salir entrenamiento|salir del entrenamiento|volver al partido|terminar entrenamiento)\b/.test(text)) {
        this.store.exitTrainingMode({ restoreBoard: true });
        speakQuery('Entrenamiento cerrado. Partido restaurado.');
        return finalize({ ok: true, intent: 'training_exit', priority: 'high' });
      }
      if (/\b(iniciar serie|empezar serie|arranca serie|pausar serie|pausa serie|reanuda serie)\b/.test(text)) {
        const res = this.store.toggleTrainingTimer();
        speakQuery(res?.running ? 'Serie en marcha.' : 'Serie en pausa.');
        return finalize({ ok: Boolean(res), intent: 'training_toggle' });
      }
      if (/\b(siguiente serie|saltar serie|siguiente fase|salta fase)\b/.test(text)) {
        const cue = this.store.skipTrainingTimerPhase();
        speakQuery(cue?.speech || 'Fase avanzada.');
        return finalize({ ok: true, intent: 'training_skip' });
      }
      if (/\b(siguiente ejercicio|pr[oó]ximo ejercicio)\b/.test(text)) {
        const next = this.store.nextTrainingSessionDrill();
        if (next) speakQuery(`Siguiente ejercicio: ${next.drillTitle}.`);
        return finalize({ ok: Boolean(next), intent: 'training_next_drill' });
      }
    }

    // --- Registro exprés de jugadas clave (v2.28) ---
    const expressEventMatchers = [
      { type: 'chance_home', rx: /\b(registrar ocasi[oó]n|ocasi[oó]n clara|ocasi[oó]n nuestra|ocasi[oó]n de gol|ocasi[oó]n)\b/ },
      { type: 'save_gk',     rx: /\b(parada de akon|parada del portero|parada portero|parad[oó]n|parada)\b/ },
      { type: 'corner_home', rx: /\b(c[oó]rner a favor|registrar c[oó]rner|c[oó]rner nuestro|nuevo c[oó]rner)\b/ },
      { type: 'abp_danger',  rx: /\b(falta peligrosa|falta rival|abp rival|c[oó]rner rival|falta en contra)\b/ },
    ];
    const hitEvent = expressEventMatchers.find((m) => m.rx.test(text));
    if (hitEvent && !/\b(jugada|pon|carga|muestra|fase)\b/.test(text)) {
      const ev = this.store.addKeyEvent?.(hitEvent.type);
      if (ev) {
        const label = KEY_EVENT_META[ev.type]?.label || ev.label;
        speakQuery(`${label} registrada en minuto ${ev.minute}.`);
        return finalize({ ok: true, intent: `key_event:${ev.type}`, eventId: ev.id });
      }
    }

    // --- Nota rápida ("nota: [texto corto]") ---
    const noteMatch = raw.match(/^\s*nota\s*[:,\-]?\s*(.+)$/i);
    if (noteMatch && noteMatch[1]) {
      const noteText = noteMatch[1].trim();
      const part = this.store.addQuickNote(noteText);
      speakQuery(`Nota guardada en ${part?.label || 'la parte'}.`);
      return finalize({ ok: true, intent: 'note', text: noteText });
    }

    // --- Cronómetro y partido ---
    if (/\b(pitido inicial|inicio|empieza|arranca)\b/.test(text) && /(parte|pitido inicial)/.test(text)) {
      const foundPeriod = PERIOD_WORDS.find((pw) => pw.rx.test(text));
      const periodNum = foundPeriod?.num || (/\bpitido inicial\b/.test(text) ? (this.store.state.match.clock?.period || 1) : 1);
      const res = this.store.startPeriod(periodNum);
      speakQuery(speechTemplates.periodStart(res.period, res.warnings));
      return finalize({ ok: true, intent: 'period_start', period: res.period });
    }

    if (/\b(fin parte|fin de parte|descanso|pitido final|final partido)\b/.test(text)) {
      const res = this.store.endPeriod();
      if (res.isFinal) {
        speakQuery(speechTemplates.periodEndFinal(res.score.team, res.score.rival));
      } else {
        speakQuery(speechTemplates.periodEndBreak(res.period, res.pendingSubsCount));
      }
      return finalize({ ok: true, intent: 'period_end', ...res });
    }

    if (/\b(pausa|para reloj|para el crono|deten|detén)\b/.test(text)) {
      this.store.pauseClock();
      speakQuery('Cronómetro pausado.');
      return finalize({ ok: true, intent: 'clock_pause' });
    }
    if (/\b(reanuda|sigue|continua|continúa|arranca reloj)\b/.test(text)) {
      this.store.resumeClock();
      speakQuery('Cronómetro en marcha.');
      return finalize({ ok: true, intent: 'clock_resume' });
    }
    if (/\b(tiempo|minuto|cuanto queda|cuánto queda)\b/.test(text) && !/\b(añade|anade|suma|corrige|pon)\b/.test(text)) {
      const c = this.store.state.match.clock;
      const secs = Math.floor(this.store.getLiveElapsedSec());
      const min = Math.floor(secs / 60);
      const rem = secs % 60;
      speakQuery(
        c.running
          ? `Parte ${c.period}, minuto ${min} y ${rem} segundos.`
          : `Parte ${c.period}, cronómetro pausado en ${min}:${String(rem).padStart(2, '0')}.`
      );
      return finalize({ ok: true, intent: 'clock_query' });
    }

    // --- Ajustes rápidos de cronómetro ---
    const addMinMatch = text.match(/(?:a[ñn]ade|suma)\s+(\d+)\s*min(?:uto)?s?/);
    if (addMinMatch) {
      const delta = Number(addMinMatch[1]);
      const nextMin = Math.floor(this.store.adjustClockMinutes(delta) / 60);
      speakQuery(`Añadidos ${delta} minutos. Minuto ${nextMin}.`);
      return finalize({ ok: true, intent: 'clock_add_min', delta, minute: nextMin });
    }

    const setMinMatch = text.match(/(?:corrige|pon(?:er)?|fija)\s+(?:el\s+)?minuto\s+(\d+)/);
    if (setMinMatch) {
      const target = Number(setMinMatch[1]);
      this.store.setClockMinute(target);
      speakQuery(`Cronómetro fijado en el minuto ${target}.`);
      return finalize({ ok: true, intent: 'clock_set_min', minute: target });
    }

    // --- Consultas prioritarias ---
    if (/\b(que hago|qué hago|que hacemos|qué hacemos|que me recomiendas|qué me recomiendas|dame un consejo|dame una idea|consejo|analiza(?:r)?(?: el)? rival)\b/.test(text)) {
      const advice = this.store.getAssistantAdviceForVoice?.() || { hasProposal: false, speech: 'Nada.', suggestion: null };
      speakQuery(advice.speech || 'Nada.');
      if (!advice.hasProposal) {
        this.onToast('Asistente: Nada');
      } else {
        this.onToast(`Asistente: ${advice.suggestion?.headline || 'Propuesta activa'}`);
      }
      return finalize({ ok: true, intent: 'query_advice', hasProposal: Boolean(advice.hasProposal), priority: 'query' });
    }

    if (/\b(resultado|como vamos|cómo vamos|marcador)\b/.test(text)) {
      const s = this.store.getScore();
      const c = this.store.state.match.clock;
      const min = Math.floor(this.store.getLiveElapsedSec() / 60);
      const timeTxt = c.running ? `minuto ${min}` : 'cronómetro pausado';
      speakQuery(speechTemplates.score(this.store.state.match.homeName, s.team, this.store.state.match.rival.name, s.rival, c.period, timeTxt));
      return finalize({ ok: true, intent: 'query_score' });
    }

    if (/\b(leeme notas|léeme notas|lee las notas|lee notas|chuleta)\b/.test(text)) {
      const note = this.store.getCurrentExplainNote();
      speakQuery(note.replace(/[-•\n]+/g, '. '));
      return finalize({ ok: true, intent: 'query_notes' });
    }

    if (/\b(quien falta|quién falta|pendientes|cambios listos)\b/.test(text)) {
      const part = this.store.getCurrentPart() || this.store.state.match.parts[`part${this.store.state.match.clock?.period || 1}`];
      const pending = part?.pendingSubs?.length || 0;
      const warns = this.store.getWarnings();
      const bits = [];
      if (pending > 0) bits.push(`${pending} cambio${pending > 1 ? 's' : ''} listo${pending > 1 ? 's' : ''} para el descanso`);
      if (warns.length > 0) bits.push(`${warns.length} aviso${warns.length > 1 ? 's' : ''} de normativa`);
      speakQuery(bits.length ? bits.join('. ') : 'Sin cambios pendientes ni avisos.');
      return finalize({ ok: true, intent: 'query_pending' });
    }

    // --- Acciones críticas (con chip Deshacer 4 s) ---
    if (/\b(anula gol|quita gol|anular gol)\b/.test(text)) {
      const removed = this.store.undoLastGoal();
      if (removed) {
        const s = this.store.getScore();
        speakQuery(`Gol anulado. Marcador ${s.team} a ${s.rival}.`);
        return finalize({ ok: true, intent: 'goal_undo', priority: 'high' });
      }
      speakQuery('No hay goles para anular.');
      return finalize({ ok: false, intent: 'goal_undo_empty' });
    }

    if (/\bgol nuestro\b|\bgol terrassa\b|\bgol local\b/.test(text)) {
      const res = this.store.addGoal({ team: 'home' });
      const s = this.store.getScore();
      this.onCriticalAction({ label: `Gol nuestro (${s.team}–${s.rival})`, kind: 'goal', partId: res?.partId, goalId: res?.goal?.id, trigger: 'voice:goal_home' });
      speakQuery(`Gol nuestro. ${s.team} a ${s.rival}.`);
      return finalize({ ok: true, intent: 'goal_home', priority: 'high' });
    }

    if (/\bgol rival\b|\bgol en contra\b/.test(text)) {
      const res = this.store.addGoal({ team: 'away' });
      const s = this.store.getScore();
      this.onCriticalAction({ label: `Gol rival (${s.team}–${s.rival})`, kind: 'goal', partId: res?.partId, goalId: res?.goal?.id, trigger: 'voice:goal_away' });
      speakQuery(`Gol rival. ${s.team} a ${s.rival}.`);
      return finalize({ ok: true, intent: 'goal_away', priority: 'high' });
    }

    const blueMatch = text.match(/tarjeta azul.*?dorsal\s*(\d+)|azul.*?(\d+)/);
    if (blueMatch) {
      const num = Number(blueMatch[1] || blueMatch[2]);
      const player = this.store.findHomePlayerByDorsal(num);
      if (player) {
        const prevStatus = player.status || 'available';
        const board = this.store.getActiveBoard();
        const tok = (board.homeTokens || []).find((t) => t.playerId === player.id);
        this.store.setPlayerStatus(player.id, 'blue_card', tok?.id || null);
        this.onCriticalAction({ label: `Azul dorsal ${num} (${player.name})`, kind: 'status', playerId: player.id, prevStatus, trigger: 'voice:blue_card' });
        return finalize({ ok: true, intent: 'blue_card', dorsal: num, priority: 'critical' });
      }
      speakQuery(`No encuentro el dorsal ${num}.`);
      return finalize({ ok: false, intent: 'blue_card_missing' });
    }

    const injMatch = text.match(/lesi[oó]n.*?dorsal\s*(\d+)|lesionado.*?(\d+)/);
    if (injMatch) {
      const num = Number(injMatch[1] || injMatch[2]);
      const player = this.store.findHomePlayerByDorsal(num);
      if (player) {
        const prevStatus = player.status || 'available';
        this.store.setPlayerStatus(player.id, 'injured');
        this.onCriticalAction({ label: `Lesión dorsal ${num} (${player.name})`, kind: 'status', playerId: player.id, prevStatus, trigger: 'voice:injury' });
        speakQuery(`Dorsal ${num}, ${player.name}, marcado como lesionado.`);
        return finalize({ ok: true, intent: 'injury', dorsal: num, priority: 'critical' });
      }
      speakQuery(`No encuentro el dorsal ${num}.`);
      return finalize({ ok: false, intent: 'injury_missing' });
    }

    // --- Cambios por voz ("entra X por Y") ---
    const subMatch = text.match(/\bentra\s+([a-záéíóúñ0-9]+)\s+por\s+([a-záéíóúñ0-9]+)\b/);
    if (subMatch) {
      const res = this.store.swapPlayersByName(subMatch[1], subMatch[2]);
      if (res?.ok) {
        this.onCriticalAction({
          label: `${res.mode === 'live' ? 'Cambio' : 'Programado'}: ${res.inName} por ${res.outName}`,
          kind: 'undoBoard',
          trigger: 'voice:sub_voice',
        });
        speakQuery(
          res.mode === 'live'
            ? `Cambio realizado: entra ${res.inName} por ${res.outName}.`
            : `Programado para el descanso: entra ${res.inName} por ${res.outName}.`
        );
        return finalize({ ok: true, intent: 'sub_voice', priority: 'high', ...res });
      }
      speakQuery(res?.reason || 'No pude realizar ese cambio.');
      return finalize({ ok: false, intent: 'sub_voice_failed', reason: res?.reason });
    }

    // --- Cambio de portero ("portero [X]") ---
    const gkMatch = text.match(/^\s*portero\s+([a-záéíóúñ0-9]+)\s*$/);
    if (gkMatch) {
      const res = this.store.setGoalkeeperByName(gkMatch[1]);
      if (res?.ok) {
        this.onCriticalAction({ label: `Portero: ${res.name}`, kind: 'undoBoard', trigger: 'voice:set_gk' });
        speakQuery(`${res.name} asignado a portería.`);
        return finalize({ ok: true, intent: 'set_gk', name: res.name });
      }
      speakQuery(res?.reason || 'No encuentro ese jugador.');
      return finalize({ ok: false, intent: 'set_gk_failed' });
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
        return finalize({ ok: true, intent: 'threat_remove', dorsal: num });
      }
      speakQuery(`No encuentro el dorsal ${num} rival.`);
      return finalize({ ok: false, intent: 'threat_missing' });
    }

    const addThreat = text.match(/peligro.*?dorsal\s*(\d+)/);
    if (addThreat) {
      const num = Number(addThreat[1]);
      const tok = this.store.findRivalTokenByDorsal(num);
      if (tok) {
        const exists = (this.store.state.match.rival.threats || []).some((th) => th.pieceId === tok.id);
        if (!exists) this.store.toggleRivalThreat(tok.id);
        speakQuery(`Dorsal ${num} rival marcado como peligro.`);
        return finalize({ ok: true, intent: 'threat_add', dorsal: num });
      }
      speakQuery(`No encuentro el dorsal ${num} rival.`);
      return finalize({ ok: false, intent: 'threat_missing' });
    }

    // --- Bloque rival ---
    const blockMatch = text.match(/\bbloque\s+(alto|medio|bajo)\b/);
    if (blockMatch) {
      const map = { alto: 'high', medio: 'mid', bajo: 'low' };
      this.store.updateRivalStyle({ block: map[blockMatch[1]] });
      speakQuery(`Bloque rival ${blockMatch[1]}.`);
      return finalize({ ok: true, intent: 'rival_block', block: map[blockMatch[1]] });
    }

    // --- Esquemas (regex [0-9]-[0-9](-[0-9])?) ---
    const formMatch = text.match(FORMATION_RX);
    if (formMatch && (/\besquema\b|\bsistema\b|\bdibujo\b/.test(text) || FORMATIONS[formMatch[1]])) {
      const code = formMatch[1];
      const isRival = /\brival\b/.test(text);
      const validCode = FORMATIONS[code] ? code : null;
      if (!validCode) {
        speakQuery(`Esquema ${code} no disponible.`);
        return finalize({ ok: false, intent: 'formation_unknown', code });
      }
      if (isRival) {
        this.store.setRivalFormation(validCode);
        speakQuery(`Esquema rival ${validCode}, manteniendo peligros.`);
        return finalize({ ok: true, intent: 'rival_formation', code: validCode });
      }
      this.store.applyFormation(validCode);
      speakQuery(`Nuestro esquema ${validCode}.`);
      return finalize({ ok: true, intent: 'team_formation', code: validCode });
    }

    // --- Vistas ---
    if (/\b(salir explicacion|salir explicación|modo normal|cierra explicacion|cierra explicación)\b/.test(text)) {
      this.store.setExplainMode(false);
      speakQuery('Modo normal.');
      return finalize({ ok: true, intent: 'explain_off' });
    }
    if (/\b(modo explicacion|modo explicación|explicacion|explicación|explicar)\b/.test(text)) {
      this.store.setExplainMode(true);
      this.onToast('Modo Explicación (candado activo)');
      return finalize({ ok: true, intent: 'explain_on' });
    }
    if (/\b(paso siguiente|siguiente paso|siguiente)\b/.test(text)) {
      const res = this.store.nextPlayStep();
      if (res) {
        speakQuery(`Paso ${res.index + 1} de ${res.total}.`);
        return finalize({ ok: true, intent: 'step_next' });
      }
      return finalize({ ok: false, intent: 'no_sequence' });
    }
    if (/\b(paso anterior|anterior paso|anterior)\b/.test(text)) {
      const res = this.store.prevPlayStep();
      if (res) {
        speakQuery(`Paso ${res.index + 1} de ${res.total}.`);
        return finalize({ ok: true, intent: 'step_prev' });
      }
      return finalize({ ok: false, intent: 'no_sequence' });
    }
    if (/\b(oculta rival|esconde rival|sin rival)\b/.test(text)) {
      this.store.setRivalVisible(false);
      return finalize({ ok: true, intent: 'rival_hide' });
    }
    if (/\b(muestra rival|enseña rival|con rival)\b/.test(text)) {
      this.store.setRivalVisible(true);
      return finalize({ ok: true, intent: 'rival_show' });
    }
    if (/\b(oculta equipo|esconde equipo|sin equipo|oculta fichas)\b/.test(text)) {
      this.store.setTeamVisible(false);
      return finalize({ ok: true, intent: 'team_hide' });
    }
    if (/\b(muestra equipo|enseña equipo|con equipo|muestra fichas)\b/.test(text)) {
      this.store.setTeamVisible(true);
      return finalize({ ok: true, intent: 'team_show' });
    }
    if (/\b(limpiar flechas|borra flechas|limpia flechas|borrar trazos)\b/.test(text)) {
      this.store.clearVectors();
      return finalize({ ok: true, intent: 'vectors_clear' });
    }
    if (/\bdeshacer\b/.test(text)) {
      this.store.undo();
      return finalize({ ok: true, intent: 'undo' });
    }

    // --- Fases tácticas ---
    if (/\bfase\b/.test(text)) {
      const hit = PHASE_MAP.find((pm) => pm.rx.test(text));
      if (hit) {
        this.store.setMoment(hit.id);
        speakQuery(`Fase ${hit.id}.`);
        return finalize({ ok: true, intent: 'phase', phase: hit.id });
      }
    }

    this.onToast(`No entendí: "${raw}"`);
    return finalize({ ok: false, intent: 'unknown', raw });
  }
}
