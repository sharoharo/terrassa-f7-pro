/**
 * z-12: Capa de fichas interactivas (equipo, rivales con halo Peligro/tags, balón, conos).
 * En Modo Explicación: mayor contraste de dorsales/nombres (sin mutar coordenadas)
 * y respeto del candado táctil anti-arrastre + toggle ocultar rival.
 */

import { escapeHtml } from '../utils/ids.js';

export function renderTokensLayer(container, state, board, metrics, options = {}) {
  const { animate = false } = options;
  const explainMode = Boolean(state.ui.explainMode);
  const explainLocked = Boolean(state.ui.explainLocked);
  const screenLocked = Boolean(state.ui.screenLocked);
  const isLocked = screenLocked || (explainMode && explainLocked);
  const teamVisible = state.ui.teamVisible !== false;
  const rivalVisible = state.ui.rivalVisible !== false && !state.ui.rivalHidden;

  container.classList.toggle('is-animating', animate);
  container.classList.toggle('is-explain', explainMode);
  container.classList.toggle('is-locked', isLocked);
  container.classList.toggle('is-pass-through', state.tool.active !== 'move' || isLocked);

  const showNames = explainMode ? true : state.overlays.names;
  const showRoles = Boolean(state.overlays.roles);
  const selectedId = explainMode || screenLocked ? null : state.ui.selectedTokenId;
  const benchSwapActive = !explainMode && !screenLocked && Boolean(state.ui.benchSwapPlayerId);
  const pitchSwapId = !explainMode && !screenLocked ? state.ui.pitchSwapTokenId : null;
  const homeColor = state.match.homeColor || '#d91b24';
  const awayColor = state.match.rival.color || '#0ea5e9';
  const threats = state.match.rival.threats || [];
  const pendingSubs = board.pendingSubs || [];

  const unit = Math.min(metrics.drawW, metrics.drawH);
  const scaleBoost = explainMode ? 1.12 : 1;
  const tokenSize = Math.round(Math.max(28, Math.min(48, unit * 0.105 * scaleBoost)));
  const ballSize = Math.round(Math.max(19, Math.min(28, tokenSize * 0.62)));

  const activeIds = new Set();

  const isInZoomView = (nx) => {
    if (metrics.pitchZoom === 'full') return true;
    return nx >= metrics.nxMin - 0.025 && nx <= metrics.nxMax + 0.025;
  };

  const upsert = (id, teamKey, className, nx, ny, buildInner) => {
    if (!isInZoomView(nx)) return;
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
    el.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, 0)`;
    buildInner(el);
  };

  // Home team tokens (hidden cleanly when ui.teamVisible is false)
  if (teamVisible) {
    (board.homeTokens || []).forEach((t) => {
      const player = t.playerId ? state.match.players.find((p) => p.id === t.playerId) : null;
      const status = player?.status || 'available';
      const pending = pendingSubs.find((s) => s.outTokenId === t.id);
      const pendingInPlayer = pending ? state.match.players.find((p) => p.id === pending.inPlayerId) : null;
      const isSel = selectedId === t.id;
      const isPitchOrigin = pitchSwapId && pitchSwapId === t.id;
      const isSwapTarget = benchSwapActive || (pitchSwapId && pitchSwapId !== t.id);
      const cls = [
        'pitch-token',
        'token-home',
        isSel ? 'is-selected' : '',
        isPitchOrigin ? 'is-swap-origin' : '',
        isSwapTarget ? 'is-swap-target' : '',
        status !== 'available' ? `status-${status}` : '',
      ].filter(Boolean).join(' ');

      upsert(t.id, 'home', cls, t.x, t.y, (el) => {
        el.style.setProperty('--token-size', `${tokenSize}px`);
        el.style.setProperty('--token-bg', homeColor);
        const statusBadge =
          status === 'blue_card'
            ? '<span class="token-status-badge is-blue">AZ</span>'
            : status === 'red_card'
              ? '<span class="token-status-badge is-red">R</span>'
              : status === 'injured'
                ? '<span class="token-status-badge is-inj">+</span>'
                : pendingInPlayer && !explainMode
                  ? `<span class="token-sub-badge" title="Cambio al descanso">⇄ ${escapeHtml(pendingInPlayer.name)}</span>`
                  : '';
        const dorsalBadge = explainMode && player?.number
          ? `<span class="token-dorsal-tag">${player.dorsal ?? player.number}</span>`
          : '';
        const roleChip = showRoles && t.playRoleShort
          ? `<span class="token-role-chip ${t.roleLocked ? 'is-locked-role' : ''}" title="Rol táctico: ${escapeHtml(t.playRole || t.playRoleShort)}${t.roleLocked ? ' (fijado manualmente)' : ''}">${escapeHtml(t.playRoleShort)}${t.roleLocked ? '🔒' : ''}</span>`
          : '';
        const key = `home|${t.slot}|${player?.name || ''}|${(player?.dorsal ?? player?.number) || ''}|${showNames}|${showRoles}|${t.playRoleShort || ''}|${Boolean(t.roleLocked)}|${status}|${pendingInPlayer?.name || ''}|${homeColor}|${explainMode}`;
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
    });
  }

  // Away / Rival tokens (hidden cleanly when ui.rivalVisible is false) — NEVER render home AZ/status badges here
  if (rivalVisible) {
    (board.awayTokens || []).forEach((t, idx) => {
      const threat = threats.find((th) => th.pieceId === t.id);
      const isThreat = Boolean(threat);
      const isSel = selectedId === t.id;
      const cls = [
        'pitch-token',
        'token-away',
        isSel ? 'is-selected' : '',
        isThreat ? 'is-threat' : '',
      ].filter(Boolean).join(' ');

      upsert(t.id, 'away', cls, t.x, t.y, (el) => {
        el.style.setProperty('--token-size', `${tokenSize}px`);
        el.style.setProperty('--token-bg', awayColor);
        const tagText = threat?.tags?.slice(0, 2).join(' · ') || '';
        const dorsalNum = t.number || idx + 1;
        const key = `away|${t.slot}|${dorsalNum}|${isThreat}|${tagText}|${awayColor}|${explainMode}`;
        if (el.dataset.renderKey !== key) {
          el.dataset.renderKey = key;
          el.innerHTML = `
            ${isThreat ? '<span class="threat-halo" aria-hidden="true"></span>' : ''}
            <div class="token-disc">
              <span class="token-role">${escapeHtml(t.slot || 'R')}</span>
            </div>
            <span class="token-dorsal-tag is-away">${dorsalNum}</span>
            ${isThreat ? '<span class="threat-badge" title="Peligro rival">!</span>' : ''}
            ${isThreat && tagText ? `<span class="token-name is-threat-label ${explainMode ? 'is-explain-pill' : ''}">${escapeHtml(tagText)}</span>` : ''}
          `;
        }
      });
    });
  }

  // Extra cones
  (board.extraItems || []).forEach((item) => {
    const isSel = selectedId === item.id;
    upsert(item.id, 'extra', `pitch-token token-cone ${isSel ? 'is-selected' : ''}`, item.x, item.y, (el) => {
      if (el.dataset.renderKey !== 'cone') {
        el.dataset.renderKey = 'cone';
        el.innerHTML = `
          <svg width="24" height="24" viewBox="0 0 24 24" aria-label="Cono">
            <polygon points="12,3 21,19 3,19" fill="${item.color || '#f97316'}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" />
            <line x1="7.5" y1="12.5" x2="16.5" y2="12.5" stroke="#fff" stroke-width="2" />
          </svg>
        `;
      }
    });
  });

  // Soccer ball
  if (board.ball) {
    upsert('ball', 'ball', `pitch-token token-ball ${selectedId === 'ball' ? 'is-selected' : ''}`, board.ball.x, board.ball.y, (el) => {
      el.style.setProperty('--ball-size', `${ballSize}px`);
      if (el.dataset.renderKey !== 'ball') {
        el.dataset.renderKey = 'ball';
        el.innerHTML = `
          <svg class="ball-svg" viewBox="0 0 36 36" aria-label="Balón">
            <circle cx="18" cy="18" r="16" fill="#fff" stroke="#0f172a" stroke-width="2.2" />
            <polygon points="18,11 24.5,15.6 22,23.2 14,23.2 11.5,15.6" fill="#0f172a" />
            <path d="M18 2 L18 11 M33 13 L24.5 15.6 M27 31 L22 23.2 M9 31 L14 23.2 M3 13 L11.5 15.6" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        `;
      }
    });
  }

  Array.from(container.children).forEach((child) => {
    if (!activeIds.has(child.dataset.tokenId)) child.remove();
  });

  // Anti-colisión visual de etiquetas respecto al balón (sin mutar coordenadas guardadas)
  if (board.ball) {
    const ballSp = metrics.pitchToScreen(board.ball.x, board.ball.y);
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
      const sp = metrics.pitchToScreen(tok.x, tok.y);
      const labelCenterY = sp.y + tokenSize * 0.5 + 12;
      const halfW = lbl.classList.contains('is-threat-label')
        ? Math.max(48, (lbl.textContent || '').length * 3.6)
        : Math.max(30, (lbl.textContent || '').length * 3.1);
      const dx = Math.abs(sp.x - ballSp.x);
      const dy = Math.abs(labelCenterY - ballSp.y);
      if (dx < halfW + 18 && dy < 32) {
        lbl.classList.add('is-label-above');
      }
    });
  }
}
