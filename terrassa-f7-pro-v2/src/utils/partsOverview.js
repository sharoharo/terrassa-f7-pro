/**
 * Extracto unificado de las 4 partes (o 1–4 partes activas) — Terrassa F7 Pro v2.23.
 *
 * Responsabilidades:
 *  1. `buildPartsOverviewData(store)`: extrae en una sola estructura pura la disposición
 *     táctica de cada parte activa (coordenadas exactas x/y de los 7 titulares), sus reservas,
 *     el resumen de carga por jugador y los cambios de la última parte (realizados en vivo,
 *     programados o sugeridos para equilibrar minutos).
 *  2. `formatPartsOverviewText(overview)`: genera un resumen limpio en español listo para
 *     copiar y pegar en WhatsApp / notas del cuerpo técnico.
 *  3. `exportPartsOverviewToPNG(overview)`: renderiza una lámina HD (2×) descargable en PNG
 *     con los 4 mini-campos verticales, banquillos y cambios de la última parte.
 */

import {
  F7_POSITION_LABELS,
  PLAYER_STATUS_META,
} from '../data/defaults.js';
import {
  getPositionMatchRank,
  getPlayerKeySkillScore,
  suggestFinalPeriodBalanceSubs,
} from '../engines/lineupEngine.js';

const PART_IDS = ['part1', 'part2', 'part3', 'part4'];

function shortPlayerName(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return '—';
  const parts = clean.split(/\s+/);
  return parts[0].length <= 12 ? parts[0] : parts[0].slice(0, 12);
}

function formatClockMin(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function isPlayerSelectableForSub(player, rules) {
  if (!player) return false;
  if (player.available === false) return false;
  if (player.status === 'injured' || player.status === 'red_card') return false;
  if (player.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch !== false) return false;
  return true;
}

function isNaturalGK(player) {
  return player?.primaryPos === 'P' || player?.primarySlot === 'P';
}

/**
 * Detecta cambios ejecutados en vivo dentro de una parte a partir de sus `stints`.
 */
export function extractExecutedSubsFromPart(part, playersById) {
  const stints = Array.isArray(part?.stints) ? part.stints : [];
  if (!stints.length) return [];

  const incoming = stints
    .filter((st) => Number(st.inSec) > 0 && st.playerId)
    .sort((a, b) => (Number(a.inSec) || 0) - (Number(b.inSec) || 0));
  if (!incoming.length) return [];

  const outgoingPool = stints
    .filter((st) => st.outSec !== null && st.outSec !== undefined && st.playerId)
    .map((st, idx) => ({ st, idx, used: false }));

  const results = [];
  for (const stIn of incoming) {
    const inSec = Number(stIn.inSec) || 0;
    let best = null;
    let bestScore = -Infinity;
    for (const cand of outgoingPool) {
      if (cand.used) continue;
      if (cand.st.playerId === stIn.playerId) continue;
      const outSec = Number(cand.st.outSec) || 0;
      const diff = Math.abs(outSec - inSec);
      if (diff > 5) continue;
      const slotMatch = cand.st.slot && stIn.slot && cand.st.slot === stIn.slot ? 10 : 0;
      const score = slotMatch - diff;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    if (best) best.used = true;
    const pIn = playersById.get(stIn.playerId);
    const pOut = best ? playersById.get(best.st.playerId) : null;
    results.push({
      id: `exec_${stIn.playerId}_${inSec}`,
      slot: stIn.slot || best?.st?.slot || '',
      atSec: inSec,
      atLabel: formatClockMin(inSec),
      outPlayerId: pOut?.id || best?.st?.playerId || null,
      outDorsal: pOut?.dorsal ?? pOut?.number ?? null,
      outName: pOut?.name || '—',
      inPlayerId: pIn?.id || stIn.playerId,
      inDorsal: pIn?.dorsal ?? pIn?.number ?? null,
      inName: pIn?.name || '—',
      source: 'executed',
    });
  }
  return results;
}

/**
 * Propone rotaciones de equilibrio adicionales en la última parte cuando todos
 * cumplen ya el mínimo normativo pero hay reservas con menos partes que titulares en campo.
 */
function buildGentleFinalRotationSuggestions({
  part,
  players,
  partsCountByPlayer,
  rules,
  maxSubs = 3,
}) {
  if (!part) return [];
  const onPitchTokens = (part.homeTokens || []).filter((t) => t.playerId);
  const onPitchIds = new Set(onPitchTokens.map((t) => t.playerId));

  const bench = players
    .filter((p) => !onPitchIds.has(p.id) && isPlayerSelectableForSub(p, rules))
    .map((p) => ({
      player: p,
      played: partsCountByPlayer.get(p.id) || 0,
      gk: isNaturalGK(p),
    }))
    .sort((a, b) => a.played - b.played || (a.player.dorsal ?? 99) - (b.player.dorsal ?? 99));

  const starters = onPitchTokens
    .map((tok) => {
      const p = players.find((pl) => pl.id === tok.playerId);
      if (!p) return null;
      return {
        tok,
        player: p,
        played: partsCountByPlayer.get(p.id) || 1,
        gk: isNaturalGK(p),
      };
    })
    .filter(Boolean);

  const pairs = [];
  const usedOutTokenIds = new Set();

  for (const cand of bench) {
    if (pairs.length >= maxSubs) break;
    const viable = starters
      .filter((st) => {
        if (usedOutTokenIds.has(st.tok.id)) return false;
        if (st.tok.slot === 'P' && st.gk && !cand.gk) return false;
        return st.played > cand.played;
      })
      .sort((a, b) => {
        if (b.played !== a.played) return b.played - a.played;
        const ra = getPositionMatchRank(cand.player, a.tok.slot);
        const rb = getPositionMatchRank(cand.player, b.tok.slot);
        if (rb !== ra) return rb - ra;
        return getPlayerKeySkillScore(cand.player, b.tok.slot) - getPlayerKeySkillScore(cand.player, a.tok.slot);
      });

    const chosen = viable[0];
    if (!chosen) continue;
    usedOutTokenIds.add(chosen.tok.id);
    const posRank = getPositionMatchRank(cand.player, chosen.tok.slot);
    const posTag = posRank === 2 ? 'pos. 1ª' : posRank === 1 ? 'pos. 2ª' : 'poliv.';
    pairs.push({
      outTokenId: chosen.tok.id,
      slot: chosen.tok.slot,
      outPlayerId: chosen.player.id,
      outDorsal: chosen.player.dorsal ?? chosen.player.number ?? null,
      outName: chosen.player.name,
      outParts: chosen.played,
      inPlayerId: cand.player.id,
      inDorsal: cand.player.dorsal ?? cand.player.number ?? null,
      inName: cand.player.name,
      inParts: cand.played,
      reason: `Equilibrio ${posTag} · ${chosen.player.name} (${chosen.played}p) → ${cand.player.name} (${cand.played}p)`,
      source: 'suggested',
    });
  }

  return pairs;
}

/**
 * Construye el modelo de datos completo del extracto de partes activas (1–4).
 */
export function buildPartsOverviewData(store) {
  const { state } = store;
  const { match } = state;
  const players = Array.isArray(match.players) ? match.players : [];
  const playersById = new Map(players.map((p) => [p.id, p]));
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : Math.min(4, Math.max(1, Number(match.periodCount) || 4));
  const activePartIds = store.getActivePartIds ? store.getActivePartIds() : PART_IDS.slice(0, periodCount);
  const rules = match.competitionRules || { name: 'Liga F7', minPeriodsPerPlayer: 2 };
  const minReq = Math.min(periodCount, Math.max(0, Number(rules.minPeriodsPerPlayer ?? 2)));
  const strictNorm = rules.strictNormative !== false && match.strictNormative !== false;
  const periodDurationSec = store.getPeriodDurationSec
    ? store.getPeriodDurationSec()
    : Number(match.periodDurationSec) || 900;
  const liveElapsedSec = store.getLiveElapsedSec ? store.getLiveElapsedSec() : 0;

  // Compute per-player parts played across active parts
  const partsPlayedByPlayer = new Map();
  players.forEach((p) => partsPlayedByPlayer.set(p.id, []));
  activePartIds.forEach((pid, idx) => {
    const part = match.parts?.[pid];
    if (!part) return;
    const partNum = idx + 1;
    const seen = new Set();
    (part.homeTokens || []).forEach((t) => {
      if (t.playerId) seen.add(t.playerId);
    });
    (part.stints || []).forEach((st) => {
      if (st.playerId) seen.add(st.playerId);
    });
    seen.forEach((playerId) => {
      if (partsPlayedByPlayer.has(playerId)) {
        partsPlayedByPlayer.get(playerId).push(partNum);
      }
    });
  });

  const partsCountByPlayer = new Map();
  partsPlayedByPlayer.forEach((arr, pid) => partsCountByPlayer.set(pid, arr.length));

  const score = store.getTotalScore ? store.getTotalScore() : { home: match.score?.team || 0, away: match.score?.rival || 0 };
  const warnings = store.getWarnings ? store.getWarnings() : [];

  const parts = activePartIds.map((pid, idx) => {
    const part = match.parts?.[pid];
    const number = idx + 1;
    const isFinal = idx === activePartIds.length - 1;
    const isLive = store.isCurrentSubWindowLive ? store.isCurrentSubWindowLive(part) : isFinal;
    const homeGoals = (part?.goals || []).filter((g) => g.team === 'home').length;
    const awayGoals = (part?.goals || []).filter((g) => g.team === 'away').length;

    const starters = (part?.homeTokens || []).map((t) => {
      const p = t.playerId ? playersById.get(t.playerId) : null;
      const status = p?.status || 'available';
      return {
        tokenId: t.id,
        slot: t.slot || '',
        slotLabel: F7_POSITION_LABELS[t.slot] || t.slot || '',
        x: Number.isFinite(Number(t.x)) ? Number(t.x) : 0.25,
        y: Number.isFinite(Number(t.y)) ? Number(t.y) : 0.5,
        playerId: p?.id || null,
        dorsal: p?.dorsal ?? p?.number ?? null,
        name: p?.name || 'Libre',
        shortName: p ? shortPlayerName(p.name) : 'Libre',
        status,
        statusMeta: PLAYER_STATUS_META[status] || PLAYER_STATUS_META.available,
      };
    });

    const starterIds = new Set(starters.map((s) => s.playerId).filter(Boolean));
    const reserves = players
      .filter((p) => !starterIds.has(p.id))
      .map((p) => {
        const status = p.status || 'available';
        const selectable = isPlayerSelectableForSub(p, rules);
        return {
          playerId: p.id,
          dorsal: p.dorsal ?? p.number ?? null,
          name: p.name,
          shortName: shortPlayerName(p.name),
          primaryPos: p.primaryPos || p.primarySlot || '',
          status,
          statusMeta: PLAYER_STATUS_META[status] || PLAYER_STATUS_META.available,
          available: p.available !== false,
          selectable,
          partsCount: partsCountByPlayer.get(p.id) || 0,
        };
      })
      .sort((a, b) => Number(b.selectable) - Number(a.selectable) || a.partsCount - b.partsCount || (a.dorsal ?? 99) - (b.dorsal ?? 99));

    const configured = (part?.pendingSubs || []).map((sub) => {
      const pOut = playersById.get(sub.outPlayerId);
      const pIn = playersById.get(sub.inPlayerId);
      return {
        id: sub.id,
        outTokenId: sub.outTokenId,
        slot: sub.slot || '',
        outPlayerId: sub.outPlayerId,
        outDorsal: pOut?.dorsal ?? pOut?.number ?? null,
        outName: pOut?.name || '—',
        inPlayerId: sub.inPlayerId,
        inDorsal: pIn?.dorsal ?? pIn?.number ?? null,
        inName: pIn?.name || '—',
        source: 'configured',
      };
    });

    const executed = extractExecutedSubsFromPart(part, playersById);

    let suggested = [];
    if (isFinal && executed.length === 0 && configured.length === 0 && part) {
      const engineRes = suggestFinalPeriodBalanceSubs({
        part,
        allParts: match.parts,
        players,
        matrix: match.matrix || {},
        rules,
        maxSubs: 3,
        periodIndex: idx,
        liveElapsedSec: match.clock?.period === number ? liveElapsedSec : 0,
      });
      if (engineRes.pairs?.length) {
        suggested = engineRes.pairs.map((pr) => {
          const pOut = playersById.get(pr.outPlayerId);
          const pIn = playersById.get(pr.inPlayerId);
          return {
            outTokenId: pr.tokenId,
            slot: pr.slot || '',
            outPlayerId: pr.outPlayerId,
            outDorsal: pOut?.dorsal ?? pOut?.number ?? null,
            outName: pr.outName,
            outParts: pr.outParts,
            inPlayerId: pr.inPlayerId,
            inDorsal: pIn?.dorsal ?? pIn?.number ?? null,
            inName: pr.inName,
            inParts: pr.inParts,
            reason: pr.reason,
            source: 'suggested',
          };
        });
      } else {
        suggested = buildGentleFinalRotationSuggestions({
          part,
          players,
          partsCountByPlayer,
          rules,
          maxSubs: 3,
        });
      }
    }

    const subsMode = executed.length > 0
      ? 'executed'
      : configured.length > 0
        ? 'configured'
        : suggested.length > 0
          ? 'suggested'
          : 'none';

    return {
      partId: pid,
      number,
      label: `PARTE ${number}`,
      shortLabel: `P${number}`,
      formationId: part?.formationId || '3-3',
      isLive,
      isFinal,
      homeGoals,
      awayGoals,
      notes: String(part?.notes || '').trim(),
      starters,
      reserves,
      subs: {
        mode: subsMode,
        executed,
        configured,
        suggested,
        activeList: subsMode === 'executed'
          ? executed
          : subsMode === 'configured'
            ? configured
            : subsMode === 'suggested'
              ? suggested
              : [],
      },
    };
  });

  const playerSummary = players.map((p) => {
    const partsPlayed = partsPlayedByPlayer.get(p.id) || [];
    const partsCount = partsPlayed.length;
    const blocked = p.available === false || p.status === 'injured' || p.status === 'red_card';
    const meetsMin = !strictNorm || blocked || partsCount >= minReq;
    return {
      playerId: p.id,
      dorsal: p.dorsal ?? p.number ?? null,
      name: p.name,
      shortName: shortPlayerName(p.name),
      primaryPos: p.primaryPos || p.primarySlot || '',
      status: p.status || 'available',
      blocked,
      partsPlayed,
      partsCount,
      minReq,
      meetsMin,
    };
  });

  const finalPart = parts[parts.length - 1] || null;

  return {
    header: {
      homeName: match.homeName || 'TERRASSA',
      rivalName: match.rival?.name || 'RIVAL',
      homeColor: match.homeColor || '#d91b24',
      rivalColor: match.rival?.color || '#0ea5e9',
      date: match.date || new Date().toISOString().slice(0, 10),
      competition: match.competition || rules.name || 'Liga F7',
      formatName: rules.name || 'Liga F7',
      periodCount,
      periodDurationSec,
      minReq,
      strictNorm,
      score,
    },
    parts,
    finalPart,
    playerSummary,
    warnings,
  };
}

/**
 * Formatea el extracto de las partes en texto limpio listo para copiar / compartir por WhatsApp.
 */
export function formatPartsOverviewText(overview) {
  if (!overview) return '';
  const { header, parts, playerSummary } = overview;
  const minLabel = Math.round((header.periodDurationSec || 900) / 60);
  const lines = [
    `📋 EXTRACTO ${header.periodCount === 1 ? 'PARTE 1' : `P1–P${header.periodCount}`} · ${header.homeName} vs ${header.rivalName}`,
    `📅 ${header.date} · ${header.competition} (${header.periodCount}×${minLabel}' · mín. ${header.minReq}p)`,
    '',
  ];

  parts.forEach((p) => {
    const scoreBit = p.homeGoals || p.awayGoals ? ` (${p.homeGoals}–${p.awayGoals})` : '';
    lines.push(`▸ ${p.label} [${p.formationId}]${scoreBit}`);
    const startersTxt = p.starters
      .map((s) => `${s.slot}: ${s.dorsal != null ? `#${s.dorsal} ` : ''}${s.shortName}`)
      .join(' · ');
    lines.push(`  7 inicial: ${startersTxt}`);
    const reservesTxt = p.reserves.length
      ? p.reserves
          .map((r) => {
            const flag = !r.selectable ? ` [${r.statusMeta.short}]` : '';
            return `${r.dorsal != null ? `#${r.dorsal} ` : ''}${r.shortName}${flag}`;
          })
          .join(', ')
      : 'Sin reservas';
    lines.push(`  Reservas: ${reservesTxt}`);

    if (p.isFinal) {
      const modeTitle =
        p.subs.mode === 'executed'
          ? `Cambios realizados (${p.shortLabel})`
          : p.subs.mode === 'configured'
            ? `Cambios programados (${p.shortLabel})`
            : p.subs.mode === 'suggested'
              ? `Cambios sugeridos (${p.shortLabel})`
              : `Cambios (${p.shortLabel})`;
      if (p.subs.activeList.length) {
        const subsTxt = p.subs.activeList
          .map((sub) => {
            const minBit = sub.atLabel ? ` [${sub.atLabel}]` : '';
            const outTag = `${sub.outDorsal != null ? `#${sub.outDorsal} ` : ''}${shortPlayerName(sub.outName)}`;
            const inTag = `${sub.inDorsal != null ? `#${sub.inDorsal} ` : ''}${shortPlayerName(sub.inName)}`;
            return `${sub.slot ? `${sub.slot} ` : ''}${outTag} → ${inTag}${minBit}`;
          })
          .join(' | ');
        lines.push(`  🔄 ${modeTitle}: ${subsTxt}`);
      } else {
        lines.push(`  🔄 ${modeTitle}: Reparto equilibrado`);
      }
    } else if (p.subs.configured.length) {
      const subsTxt = p.subs.configured
        .map((sub) => `${sub.slot ? `${sub.slot} ` : ''}${shortPlayerName(sub.outName)} → ${shortPlayerName(sub.inName)}`)
        .join(' | ');
      lines.push(`  🔄 Cambios prog.: ${subsTxt}`);
    }
    lines.push('');
  });

  if (playerSummary.length) {
    lines.push('📊 Reparto de partes:');
    lines.push(
      playerSummary
        .map((pl) => `${pl.dorsal != null ? `#${pl.dorsal} ` : ''}${pl.shortName} (${pl.partsCount}p${pl.meetsMin ? '' : '!'})`)
        .join(' · ')
    );
  }

  return lines.join('\n').trim();
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawMiniPitchCanvas(ctx, x, y, w, h, part, homeColor) {
  const maxX = Math.max(0.58, ...part.starters.map((s) => s.x + 0.1));
  const nxMax = Math.min(1.0, maxX > 0.68 ? 1.0 : maxX);

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 10);
  ctx.clip();

  // Turf stripes
  const stripes = 8;
  const sh = h / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#165a28' : '#1b6a30';
    ctx.fillRect(x, y + i * sh, w, sh + 1);
  }

  const pad = 10;
  const px0 = x + pad;
  const py0 = y + pad;
  const pw = w - pad * 2;
  const ph = h - pad * 2;
  const toXY = (nx, ny) => ({
    cx: px0 + ny * pw,
    cy: py0 + ((nxMax - nx) / nxMax) * ph,
  });

  // Outer pitch boundary
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(px0, py0, pw, ph);

  // Midfield line (nx = 0.5) if visible
  if (nxMax >= 0.5) {
    const mid = toXY(0.5, 0);
    ctx.beginPath();
    ctx.moveTo(px0, mid.cy);
    ctx.lineTo(px0 + pw, mid.cy);
    ctx.stroke();

    const center = toXY(0.5, 0.5);
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, pw * 0.13, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Own penalty area (bottom: nx 0..0.15, ny 0.25..0.75)
  const boxTL = toXY(0.15, 0.25);
  const boxBR = toXY(0, 0.75);
  ctx.strokeRect(boxTL.cx, boxTL.cy, boxBR.cx - boxTL.cx, boxBR.cy - boxTL.cy);

  // Own goal
  const goalL = toXY(0, 0.42);
  const goalR = toXY(0, 0.58);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(goalL.cx, goalL.cy);
  ctx.lineTo(goalR.cx, goalR.cy);
  ctx.stroke();

  // Rival penalty area if full pitch shown
  if (nxMax >= 0.92) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.6;
    const rTL = toXY(1.0, 0.25);
    const rBR = toXY(0.85, 0.75);
    ctx.strokeRect(rTL.cx, rTL.cy, rBR.cx - rTL.cx, rBR.cy - rTL.cy);
  }

  // Draw 7 starters
  const radius = Math.max(15, Math.min(20, pw * 0.068));
  part.starters.forEach((st) => {
    const pos = toXY(Math.max(0.05, Math.min(nxMax - 0.04, st.x)), Math.max(0.08, Math.min(0.92, st.y)));

    // Drop shadow
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.cx, pos.cy + 2, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    ctx.restore();

    // Token circle
    ctx.beginPath();
    ctx.arc(pos.cx, pos.cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = st.slot === 'P' ? '#0f172a' : (homeColor || '#d91b24');
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = st.slot === 'P' ? '#facc15' : '#ffffff';
    ctx.stroke();

    // Dorsal inside circle
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(radius * 0.84)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const insideText = st.dorsal != null ? String(st.dorsal) : (st.slot || '·');
    ctx.fillText(insideText, pos.cx, pos.cy + 0.5);

    // Name pill below token
    const labelText = `${st.slot} ${st.shortName}`;
    ctx.font = '700 11px Inter, sans-serif';
    const tw = Math.min(pw * 0.36, ctx.measureText(labelText).width + 10);
    const pillX = Math.max(px0 + 2, Math.min(px0 + pw - tw - 2, pos.cx - tw / 2));
    const pillY = Math.min(py0 + ph - 16, pos.cy + radius + 3);
    drawRoundedRect(ctx, pillX, pillY, tw, 15, 7);
    ctx.fillStyle = 'rgba(10,16,24,0.88)';
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, pillX + tw / 2, pillY + 8, tw - 6);
  });

  ctx.restore();

  // Outer card frame stroke
  drawRoundedRect(ctx, x, y, w, h, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/**
 * Exporta el extracto completo de las 4 partes (o 1–4 activas) a un PNG HD descargable.
 */
export async function exportPartsOverviewToPNG(overview) {
  if (!overview || typeof document === 'undefined') return false;
  const { header, parts, playerSummary } = overview;

  const cols = parts.length <= 1 ? 1 : 2;
  const rows = Math.ceil(parts.length / cols);
  const scale = 2;
  const W = cols === 1 ? 760 : 1240;
  const cardH = 540;
  const headerH = 92;
  const finalSubsH = 112;
  const footerH = 74;
  const gap = 20;
  const pad = 24;
  const H = headerH + rows * cardH + (rows - 1) * gap + finalSubsH + footerH + pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // Dark slate backdrop
  ctx.fillStyle = '#091118';
  ctx.fillRect(0, 0, W, H);

  // Header band
  drawRoundedRect(ctx, pad, pad, W - pad * 2, headerH - 12, 14);
  ctx.fillStyle = '#111d29';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const rangeTxt = header.periodCount === 1 ? 'PARTE 1' : `PARTES 1–${header.periodCount}`;
  ctx.fillText(`EXTRACTO ${rangeTxt} · ${header.homeName} vs ${header.rivalName}`, pad + 20, pad + 28);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px Inter, sans-serif';
  const minTxt = Math.round((header.periodDurationSec || 900) / 60);
  ctx.fillText(
    `${header.date} · ${header.competition} · ${header.periodCount}×${minTxt}' · Mín. ${header.minReq} ${header.minReq === 1 ? 'parte' : 'partes'}/jugador`,
    pad + 20,
    pad + 56
  );

  // Score pill on top-right
  const scoreTxt = `${header.score.home} – ${header.score.away}`;
  drawRoundedRect(ctx, W - pad - 116, pad + 18, 96, 42, 10);
  ctx.fillStyle = header.homeColor || '#d91b24';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(scoreTxt, W - pad - 68, pad + 40);

  // Part cards grid
  const cardW = (W - pad * 2 - gap * (cols - 1)) / cols;
  const gridY0 = pad + headerH;

  parts.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = pad + col * (cardW + gap);
    const cy = gridY0 + row * (cardH + gap);

    drawRoundedRect(ctx, cx, cy, cardW, cardH, 14);
    ctx.fillStyle = '#0f1a24';
    ctx.fill();
    ctx.strokeStyle = p.isFinal ? 'rgba(250,204,21,0.5)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = p.isFinal ? 1.8 : 1.2;
    ctx.stroke();

    // Card title row
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 22px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${p.label} · ${p.formationId}`, cx + 16, cy + 24);

    // Tag badge right
    const badgeTxt = p.isFinal ? 'ÚLTIMA PARTE · CAMBIOS VIVO' : (p.isLive ? 'CAMBIOS VIVO' : 'DESCANSO');
    ctx.font = '700 11px Inter, sans-serif';
    const bw = ctx.measureText(badgeTxt).width + 18;
    drawRoundedRect(ctx, cx + cardW - bw - 14, cy + 12, bw, 22, 11);
    ctx.fillStyle = p.isFinal ? 'rgba(250,204,21,0.2)' : 'rgba(56,189,248,0.16)';
    ctx.fill();
    ctx.fillStyle = p.isFinal ? '#fde047' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(badgeTxt, cx + cardW - bw / 2 - 14, cy + 23.5);

    // Mini pitch inside card
    const pitchX = cx + 14;
    const pitchY = cy + 44;
    const pitchW = cardW - 28;
    const pitchH = 408;
    drawMiniPitchCanvas(ctx, pitchX, pitchY, pitchW, pitchH, p, header.homeColor);

    // Reserves row below pitch
    const resY = pitchY + pitchH + 14;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 11px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('RESERVAS:', cx + 16, resY + 4);

    let rx = cx + 88;
    let ry = resY;
    p.reserves.forEach((r) => {
      const tag = `${r.dorsal != null ? `#${r.dorsal} ` : ''}${r.shortName}${!r.selectable ? ` (${r.statusMeta.short})` : ''}`;
      ctx.font = '700 11.5px Inter, sans-serif';
      const tw = ctx.measureText(tag).width + 16;
      if (rx + tw > cx + cardW - 14) {
        rx = cx + 16;
        ry += 24;
      }
      drawRoundedRect(ctx, rx, ry, tw, 20, 10);
      ctx.fillStyle = !r.selectable ? 'rgba(239,68,68,0.22)' : 'rgba(148,163,184,0.16)';
      ctx.fill();
      ctx.strokeStyle = !r.selectable ? 'rgba(248,113,113,0.5)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = !r.selectable ? '#fecaca' : '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, rx + tw / 2, ry + 10.5);
      rx += tw + 6;
    });

    if (!p.reserves.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 11.5px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Sin reservas en banquillo', rx, resY + 4);
    }
  });

  // Final period changes dedicated band
  const subsY = gridY0 + rows * cardH + (rows - 1) * gap + 16;
  const finalPart = overview.finalPart;
  drawRoundedRect(ctx, pad, subsY, W - pad * 2, finalSubsH - 12, 14);
  ctx.fillStyle = '#131f2c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,204,21,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const subsTitle = finalPart
    ? finalPart.subs.mode === 'executed'
      ? `CAMBIOS REALIZADOS EN ${finalPart.label}`
      : finalPart.subs.mode === 'configured'
        ? `CAMBIOS PROGRAMADOS PARA ${finalPart.label}`
        : finalPart.subs.mode === 'suggested'
          ? `CAMBIOS SUGERIDOS EN ${finalPart.label} (EQUILIBRIO DE MINUTOS)`
          : `CAMBIOS EN ${finalPart.label}`
    : 'CAMBIOS DE LA ÚLTIMA PARTE';

  ctx.fillStyle = '#fde047';
  ctx.font = '800 16px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(subsTitle, pad + 18, subsY + 24);

  const subList = finalPart?.subs?.activeList || [];
  if (subList.length) {
    let sx = pad + 18;
    subList.slice(0, 4).forEach((sub) => {
      const outTxt = `${sub.outDorsal != null ? `#${sub.outDorsal} ` : ''}${shortPlayerName(sub.outName)}`;
      const inTxt = `${sub.inDorsal != null ? `#${sub.inDorsal} ` : ''}${shortPlayerName(sub.inName)}`;
      const chip = `${sub.slot ? `[${sub.slot}] ` : ''}⬇ ${outTxt}  →  ⬆ ${inTxt}${sub.atLabel ? ` (${sub.atLabel})` : ''}`;
      ctx.font = '700 13px Inter, sans-serif';
      const cw = ctx.measureText(chip).width + 24;
      drawRoundedRect(ctx, sx, subsY + 46, cw, 34, 10);
      ctx.fillStyle = 'rgba(250,204,21,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250,204,21,0.36)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chip, sx + cw / 2, subsY + 63);
      sx += cw + 12;
    });
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Reparto equilibrado: no hay cambios pendientes o sugeridos en la última parte.', pad + 18, subsY + 62);
  }

  // Footer: per-player parts count summary
  const footY = subsY + finalSubsH + 6;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 11.5px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const summaryLine = playerSummary
    .map((pl) => `${pl.dorsal != null ? `#${pl.dorsal} ` : ''}${pl.shortName} ${pl.partsCount}p${pl.meetsMin ? '' : '!'}`)
    .join('  ·  ');
  ctx.fillText(`REPARTO: ${summaryLine}`, pad + 4, footY + 18, W - pad * 2 - 8);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 11px Inter, sans-serif';
  ctx.fillText('Terrassa F7 Pro · Extracto táctico de partido', pad + 4, footY + 42);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `terrassa-f7-extracto-${header.periodCount}-partes-${header.date}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}
