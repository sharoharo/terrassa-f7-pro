/**
 * z-12: Capa de fichas interactivas (equipo, rivales con halo Peligro/tags, balón, conos).
 * En Modo Explicación: mayor contraste de dorsales/nombres (sin mutar coordenadas)
 * y respeto del candado táctil anti-arrastre + toggle ocultar rival.
 */

import { escapeHtml } from '../utils/ids.js';
import { computeBallVisualOffset } from '../engines/playMotionEngine.js';

/**
 * Calcula dimensiones limpias y proporcionales al tamaño real del campo en pantalla
 * (móvil compacto, móvil estándar, phablet y tablet) manteniendo legibilidad y aire táctico.
 */
export function computeResponsiveTokenSizes(metrics, { explainMode = false } = {}) {
  const drawW = Math.max(180, Number(metrics?.drawW) || 340);
  const drawH = Math.max(220, Number(metrics?.drawH) || 500);
  const pitchZoom = metrics?.pitchZoom || 'full';

  // Escala basada en el ancho efectivo del campo (ajustando el factor de altura en zoom medio campo)
  const heightFactor = pitchZoom === 'full' ? 0.68 : 1.18;
  const effectiveRef = Math.min(drawW, drawH * heightFactor);

  // Proporción más estilizada en móviles estrechos (~7.8% del ancho) y más generosa en tablet (~8.4%)
  const ratio = effectiveRef < 390 ? 0.078 : effectiveRef < 500 ? 0.081 : 0.084;
  const zoomBoost = pitchZoom !== 'full' ? 1.08 : 1;
  const explainBoost = explainMode ? (effectiveRef < 400 ? 1.08 : 1.12) : 1;

  const rawToken = effectiveRef * ratio * zoomBoost * explainBoost;
  const maxToken = effectiveRef < 390 ? 33 : effectiveRef < 500 ? 39 : 46;
  const tokenSize = Math.round(Math.max(22, Math.min(maxToken, rawToken)));

  // Balón proporcionado (~56% del jugador; en móvil ~14-17px, en tablet ~22-25px)
  const rawBall = tokenSize * (effectiveRef < 390 ? 0.56 : 0.58);
  const ballSize = Math.round(Math.max(14, Math.min(26, rawBall)));

  const coneSize = Math.round(Math.max(15, Math.min(24, tokenSize * 0.62)));
  const discBorderPx = tokenSize <= 28 ? 1.6 : tokenSize <= 34 ? 1.9 : 2.2;
  const nameFontPx = tokenSize <= 28 ? 7.8 : tokenSize <= 34 ? 8.6 : 9.5;
  const badgeSize = Math.round(Math.max(12, Math.min(17, tokenSize * 0.44)));
  const roleChipFontPx = tokenSize <= 28 ? 7.2 : tokenSize <= 34 ? 7.8 : 8.5;
  const loftPx = Math.round(Math.max(8, Math.min(15, ballSize * 0.62)));
  const isDenseMobile = effectiveRef < 400;

  return {
    tokenSize,
    ballSize,
    coneSize,
    discBorderPx,
    nameFontPx,
    badgeSize,
    roleChipFontPx,
    loftPx,
    isDenseMobile,
  };
}

export function renderTokensLayer(container, state, board, metrics, options = {}) {
  const { animate = false, motionFrame = null, draggingTokenId = null } = options;
  const isTraining = state.appMode === 'training';
  const explainMode = !isTraining && Boolean(state.ui.explainMode);
  const explainLocked = Boolean(state.ui.explainLocked);
  const screenLocked = Boolean(state.ui.screenLocked);
  const isLocked = screenLocked || (explainMode && explainLocked);
  const teamVisible = isTraining ? true : state.ui.teamVisible !== false;
  const rivalVisible = isTraining ? true : state.ui.rivalVisible !== false && !state.ui.rivalHidden;

  // Durante animación RAF 60fps desactivamos CSS transition para cero lag
  container.classList.toggle('is-animating', Boolean(animate) && !motionFrame);
  container.classList.toggle('is-motion-active', Boolean(motionFrame));
  container.classList.toggle('is-explain', explainMode);
  container.classList.toggle('is-training', isTraining);
  container.classList.toggle('is-locked', isLocked);
  container.classList.toggle('is-pass-through', state.tool.active !== 'move' || isLocked);

  const showNames = explainMode ? true : state.overlays.names;
  const showRoles = Boolean(state.overlays.roles);
  const selectedId = explainMode || screenLocked ? null : state.ui.selectedTokenId;
  const benchSwapActive = !isTraining && !explainMode && !screenLocked && Boolean(state.ui.benchSwapPlayerId);
  const pitchSwapId = !isTraining && !explainMode && !screenLocked ? state.ui.pitchSwapTokenId : null;
  const homeColor = state.match.homeColor || '#d91b24';
  const awayColor = state.match.rival.color || '#0ea5e9';
  const practiceOppColor = '#f59e0b';
  const threats = isTraining ? [] : (state.match.rival.threats || []);
  const pendingSubs = isTraining ? [] : (board.pendingSubs || []);

  const sizing = computeResponsiveTokenSizes(metrics, { explainMode });
  const {
    tokenSize,
    ballSize,
    coneSize,
    discBorderPx,
    nameFontPx,
    badgeSize,
    roleChipFontPx,
    loftPx,
    isDenseMobile,
  } = sizing;

  container.classList.toggle('is-compact-pitch', isDenseMobile);
  container.style.setProperty('--token-size', `${tokenSize}px`);
  container.style.setProperty('--ball-size', `${ballSize}px`);
  container.style.setProperty('--cone-size', `${coneSize}px`);
  container.style.setProperty('--token-border', `${discBorderPx}px`);
  container.style.setProperty('--token-name-fs', `${nameFontPx}px`);
  container.style.setProperty('--token-badge-sz', `${badgeSize}px`);
  container.style.setProperty('--token-chip-fs', `${roleChipFontPx}px`);
  container.style.setProperty('--ball-loft-px', `${loftPx}px`);

  const activeIds = new Set();
  const playerScreenPositions = [];

  const isInZoomView = (nx) => {
    if (metrics.pitchZoom === 'full') return true;
    return nx >= metrics.nxMin - 0.025 && nx <= metrics.nxMax + 0.025;
  };

  const upsert = (id, teamKey, className, nx, ny, buildInner, screenOffset = null) => {
    if (!isInZoomView(nx)) return null;
    activeIds.add(id);
    let el = container.querySelector(`[data-token-id="${id}"]`);
    if (el && el.dataset.team && el.dataset.team !== teamKey) {
      el.remove();
      el = null;
    }
    if (!el) {
      el = document.createElement('div');
      el.dataset.tokenId = id;
      el.dataset.team = teamKey;
      container.appendChild(el);
    }
    el.dataset.team = teamKey;
    el.className = className;
    const sp = metrics.pitchToScreen(nx, ny);
    const sx = screenOffset ? sp.x + screenOffset.dx : sp.x;
    const sy = screenOffset ? sp.y + screenOffset.dy : sp.y;
    el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    buildInner(el, { x: sx, y: sy });
    return { x: sx, y: sy };
  };

  // Home team tokens (hidden cleanly when ui.teamVisible is false)
  const spotlightSet = new Set(
    !isTraining && state.ui.guidedBriefingActive && Array.isArray(state.ui.guidedSpotlightPlayerIds)
      ? state.ui.guidedSpotlightPlayerIds
      : []
  );
  if (teamVisible) {
    (board.homeTokens || []).forEach((t) => {
      const m = motionFrame?.home?.get(t.id);
      const nx = m ? m.x : t.x;
      const ny = m ? m.y : t.y;
      const player = t.playerId ? state.match.players.find((p) => p.id === t.playerId) : null;
      const status = isTraining ? 'available' : (player?.status || 'available');
      const pending = pendingSubs.find((s) => s.outTokenId === t.id);
      const pendingInPlayer = pending ? state.match.players.find((p) => p.id === pending.inPlayerId) : null;
      const isSel = selectedId === t.id;
      const isPitchOrigin = pitchSwapId && pitchSwapId === t.id;
      const isSwapTarget = benchSwapActive || (pitchSwapId && pitchSwapId !== t.id);
      const isSpotlight = Boolean(t.playerId && spotlightSet.has(t.playerId));
      const cls = [
        'pitch-token',
        'token-home',
        isTraining ? 'is-training-token' : '',
        isSel ? 'is-selected' : '',
        isPitchOrigin ? 'is-swap-origin' : '',
        isSwapTarget ? 'is-swap-target' : '',
        isSpotlight ? 'is-guided-spotlight' : '',
        m?.moving ? 'is-moving' : '',
        status !== 'available' ? `status-${status}` : '',
      ].filter(Boolean).join(' ');

      const sp = upsert(t.id, 'home', cls, nx, ny, (el) => {
        el.style.setProperty('--token-size', `${tokenSize}px`);
        el.style.setProperty('--token-bg', homeColor);
        const statusBadge = isTraining
          ? ''
          : status === 'blue_card'
            ? '<span class="token-status-badge is-blue">AZ</span>'
            : status === 'red_card'
              ? '<span class="token-status-badge is-red">R</span>'
              : status === 'injured'
                ? '<span class="token-status-badge is-inj">+</span>'
                : pendingInPlayer && !explainMode
                  ? `<span class="token-sub-badge" title="Cambio al descanso">⇄ ${escapeHtml(pendingInPlayer.name)}</span>`
                  : '';
        const dorsalBadge = !isTraining && explainMode && player?.number
          ? `<span class="token-dorsal-tag">${player.dorsal ?? player.number}</span>`
          : '';
        const roleLabel = isTraining
          ? (showRoles ? (t.practiceRole || t.slot || '') : '')
          : (showRoles && t.playRoleShort ? t.playRoleShort : '');
        const roleChip = roleLabel
          ? `<span class="token-role-chip ${!isTraining && t.roleLocked ? 'is-locked-role' : ''}" title="${isTraining ? `Rol de práctica: ${escapeHtml(roleLabel)}` : `Rol táctico: ${escapeHtml(t.playRole || t.playRoleShort)}${t.roleLocked ? ' (fijado manualmente)' : ''}`}">${escapeHtml(roleLabel)}${!isTraining && t.roleLocked ? '🔒' : ''}</span>`
          : '';
        const key = `home|${isTraining}|${t.slot}|${t.practiceRole || ''}|${player?.name || ''}|${(player?.dorsal ?? player?.number) || ''}|${showNames}|${showRoles}|${t.playRoleShort || ''}|${Boolean(t.roleLocked)}|${status}|${pendingInPlayer?.name || ''}|${homeColor}|${explainMode}`;
        if (el.dataset.renderKey !== key) {
          el.dataset.renderKey = key;
          el.innerHTML = `
            <div class="token-disc">
              <span class="token-role">${escapeHtml(t.slot || 'J')}</span>
            </div>
            ${dorsalBadge}
            ${roleChip}
            ${statusBadge}
            ${showNames && player?.name ? `<span class="token-name ${explainMode ? 'is-explain-pill' : ''}">${escapeHtml(player.name)}</span>` : ''}
          `;
        }
      });
      if (sp) playerScreenPositions.push(sp);
    });
  }

  // Practice opposition tokens (TRAINING MODE: clean practice roles, NO R# badges, NO rival dorsal tags, NO threats)
  // vs Away / Rival tokens (MATCH MODE)
  const threatDockItems = [];
  if (isTraining) {
    (board.awayTokens || []).forEach((t) => {
      const rawRole = String(t.practiceRole || t.slot || 'OP').trim().toUpperCase();
      const roleText = /^R\d*$/i.test(rawRole) ? 'OP' : rawRole;
      const isSel = selectedId === t.id;
      const cls = [
        'pitch-token',
        'token-practice-opp',
        isSel ? 'is-selected' : '',
      ].filter(Boolean).join(' ');

      const sp = upsert(t.id, 'away', cls, t.x, t.y, (el) => {
        el.style.setProperty('--token-size', `${tokenSize}px`);
        el.style.setProperty('--token-bg', practiceOppColor);
        const key = `practice-opp|${roleText}|${practiceOppColor}`;
        if (el.dataset.renderKey !== key) {
          el.dataset.renderKey = key;
          el.innerHTML = `
            <div class="token-disc is-practice-disc">
              <span class="token-role">${escapeHtml(roleText)}</span>
            </div>
          `;
        }
      });
      if (sp) playerScreenPositions.push(sp);
    });
  } else if (rivalVisible) {
    (board.awayTokens || []).forEach((t, idx) => {
      const m = motionFrame?.away?.get(t.id);
      const nx = m ? m.x : t.x;
      const ny = m ? m.y : t.y;
      const threat = threats.find((th) => th.pieceId === t.id);
      const isThreat = Boolean(threat);
      const isSel = selectedId === t.id;
      const cls = [
        'pitch-token',
        'token-away',
        isSel ? 'is-selected' : '',
        isThreat ? 'is-threat' : '',
        m?.moving ? 'is-moving' : '',
      ].filter(Boolean).join(' ');

      const sp = upsert(t.id, 'away', cls, nx, ny, (el) => {
        el.style.setProperty('--token-size', `${tokenSize}px`);
        el.style.setProperty('--token-bg', awayColor);
        const tagText = threat?.tags?.slice(0, 2).join(' · ') || '';
        const dorsalNum = t.number || idx + 1;
        if (isThreat && tagText) {
          threatDockItems.push({ number: dorsalNum, slot: t.slot || 'R', tagText });
        }
        const key = `away-v32|${t.slot}|${dorsalNum}|${isThreat}|${awayColor}|${explainMode}`;
        if (el.dataset.renderKey !== key) {
          el.dataset.renderKey = key;
          el.innerHTML = `
            ${isThreat ? '<span class="threat-halo" aria-hidden="true"></span>' : ''}
            <div class="token-disc">
              <span class="token-role">${escapeHtml(t.slot || 'R')}</span>
            </div>
            <span class="token-dorsal-tag is-away">${dorsalNum}</span>
            ${isThreat ? '<span class="threat-badge" title="Peligro rival">!</span>' : ''}
          `;
        }
      });
      if (sp) playerScreenPositions.push(sp);
    });
  }

  // Dedicated top threat banner outside the white pitch lines (MATCH ONLY — never rendered in training)
  if (!isTraining && threatDockItems.length > 0 && !explainMode) {
    activeIds.add('threat-dock');
    let dockEl = container.querySelector('[data-token-id="threat-dock"]');
    if (!dockEl) {
      dockEl = document.createElement('div');
      dockEl.dataset.tokenId = 'threat-dock';
      dockEl.dataset.team = 'meta';
      container.insertBefore(dockEl, container.firstChild || null);
    }
    dockEl.className = 'threat-pills-dock';
    const dockKey = threatDockItems.map((it) => `${it.number}:${it.tagText}`).join('|');
    if (dockEl.dataset.renderKey !== dockKey) {
      dockEl.dataset.renderKey = dockKey;
      dockEl.innerHTML = threatDockItems
        .map(
          (it) =>
            `<span class="threat-dock-pill is-threat-label" title="Rival #${it.number} (${escapeHtml(it.slot)})"><strong>#${it.number}</strong> ${escapeHtml(it.tagText)}</span>`
        )
        .join('');
    }
  }

  // Extra cones
  (board.extraItems || []).forEach((item) => {
    const isSel = selectedId === item.id;
    upsert(item.id, 'extra', `pitch-token token-cone ${isSel ? 'is-selected' : ''}`, item.x, item.y, (el) => {
      if (el.dataset.renderKey !== 'cone-v216') {
        el.dataset.renderKey = 'cone-v216';
        el.innerHTML = `
          <svg viewBox="0 0 24 24" aria-label="Cono">
            <polygon points="12,3 21,19 3,19" fill="${item.color || '#f97316'}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" />
            <line x1="7.5" y1="12.5" x2="16.5" y2="12.5" stroke="#fff" stroke-width="2" />
          </svg>
        `;
      }
    });
  });

  // Soccer ball (always rendered on top via z-index + smart foot offset so it is NEVER hidden under a player)
  let renderedBallSp = null;
  if (board.ball) {
    const mb = motionFrame?.ball || null;
    const bnx = mb ? mb.x : board.ball.x;
    const bny = mb ? mb.y : board.ball.y;
    const loft = mb ? mb.loft || 0 : 0;
    const spinDeg = mb ? mb.spinDeg || 0 : 0;
    const rawBallSp = metrics.pitchToScreen(bnx, bny);

    let offset = { dx: 0, dy: 0, tucked: false };
    if (draggingTokenId !== 'ball' && loft < 0.12) {
      const minX = metrics.originX + ballSize * 0.45;
      const maxX = metrics.originX + metrics.drawW - ballSize * 0.45;
      const minY = metrics.originY + ballSize * 0.45;
      const maxY = metrics.originY + metrics.drawH - ballSize * 0.45;
      offset = computeBallVisualOffset(rawBallSp, playerScreenPositions, tokenSize, ballSize, { minX, maxX, minY, maxY });
      // Mantener el balón siempre dentro de los márgenes visibles del campo
      const clampedX = Math.max(minX, Math.min(maxX, rawBallSp.x + offset.dx));
      const clampedY = Math.max(minY, Math.min(maxY, rawBallSp.y + offset.dy));
      offset.dx = clampedX - rawBallSp.x;
      offset.dy = clampedY - rawBallSp.y;
    }

    const ballCls = [
      'pitch-token',
      'token-ball',
      selectedId === 'ball' ? 'is-selected' : '',
      mb?.moving ? 'is-ball-moving' : '',
      loft > 0.15 ? 'is-ball-lofted' : '',
      offset.tucked ? 'is-tucked' : '',
    ].filter(Boolean).join(' ');

    renderedBallSp = upsert('ball', 'ball', ballCls, bnx, bny, (el) => {
      el.style.setProperty('--ball-size', `${ballSize}px`);
      el.style.setProperty('--ball-loft', loft.toFixed(3));
      el.style.setProperty('--ball-spin', `${spinDeg}deg`);
      if (el.dataset.renderKey !== 'ball-v215') {
        el.dataset.renderKey = 'ball-v215';
        el.innerHTML = `
          <span class="ball-shadow" aria-hidden="true"></span>
          <svg class="ball-svg" viewBox="0 0 36 36" aria-label="Balón">
            <circle cx="18" cy="18" r="16" fill="#ffffff" stroke="#0f172a" stroke-width="2.4" />
            <polygon points="18,11 24.5,15.6 22,23.2 14,23.2 11.5,15.6" fill="#0f172a" />
            <path d="M18 2 L18 11 M33 13 L24.5 15.6 M27 31 L22 23.2 M9 31 L14 23.2 M3 13 L11.5 15.6" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round" />
          </svg>
        `;
      }
      // Reafirma orden DOM para que el balón sea siempre el último elemento pintado en la capa
      if (container.lastElementChild !== el) {
        container.appendChild(el);
      }
    }, offset);
  }

  Array.from(container.children).forEach((child) => {
    if (!activeIds.has(child.dataset.tokenId)) child.remove();
  });

  // Anti-colisión visual de etiquetas respecto al balón (sin mutar coordenadas guardadas)
  if (board.ball && renderedBallSp) {
    const labelEls = container.querySelectorAll('.token-name');
    labelEls.forEach((lbl) => {
      lbl.classList.remove('is-label-above');
      const parent = lbl.closest('.pitch-token');
      if (!parent) return;
      const tid = parent.dataset.tokenId;
      const tok =
        (board.awayTokens || []).find((t) => t.id === tid) ||
        (board.homeTokens || []).find((t) => t.id === tid);
      if (!tok) return;
      const m = motionFrame?.home?.get(tid) || motionFrame?.away?.get(tid);
      const sp = metrics.pitchToScreen(m ? m.x : tok.x, m ? m.y : tok.y);
      const labelCenterY = sp.y + tokenSize * 0.5 + 12;
      const halfW = lbl.classList.contains('is-threat-label')
        ? Math.max(48, (lbl.textContent || '').length * 3.6)
        : Math.max(30, (lbl.textContent || '').length * 3.1);
      const dx = Math.abs(sp.x - renderedBallSp.x);
      const dy = Math.abs(labelCenterY - renderedBallSp.y);
      if (dx < halfW + 18 && dy < 32) {
        lbl.classList.add('is-label-above');
      }
    });
  }
}
