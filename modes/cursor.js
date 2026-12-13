/* 全站共用极简灵动光标与元素悬停引导（仅精确鼠标设备启用，触屏自动让位） */
(function () {
  'use strict';

  if (typeof window === 'undefined' || !document || window.__WB_CURSOR) return;

  var fineMQ = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
  var reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  var CIRCUMFERENCE = 94.25; // 2 * PI * 15
  var styleEl = null;
  var rootEl = null, dotEl = null, ringEl = null, arcEl = null, glyphEl = null;
  var pillEl = null, badgeEl = null, textEl = null;

  var enabled = false;
  var visible = false;
  var mouseX = -100, mouseY = -100;
  var ringX = -100, ringY = -100;
  var ringScale = 1, curScale = 1;
  var pillX = -100, pillY = -100, pillTargetX = -100, pillTargetY = -100, pillW = 0, pillH = 0;
  var lastText = '', lastBadge = '', lastGlyph = '', lastRgb = '', lastKind = '';
  var curProgress = 0, rafId = 0, lastFrameTime = 0;
  var lastTarget = null, lastCharging = '';
  var canvasOverride = null; // { target, kind, text, rgb, glyph, progress, scale, hidePill }

  function isFine() { return !fineMQ || fineMQ.matches; }
  function isReduced() { return !!(reduceMQ && reduceMQ.matches); }

  function injectStyle() {
    if (styleEl) return;
    styleEl = document.createElement('style');
    styleEl.id = 'wb-cursor-style';
    styleEl.textContent =
      'html.wb-cursor-on, html.wb-cursor-on * { cursor: none !important; }\n' +
      'html.wb-cursor-on input, html.wb-cursor-on textarea, html.wb-cursor-on select, html.wb-cursor-on [contenteditable="true"] { cursor: auto !important; }\n' +
      '#wb-cursor { position: fixed; inset: 0; z-index: 9999; pointer-events: none; opacity: 0; transition: opacity .12s ease; --cur-rgb: 236, 240, 248; }\n' +
      '#wb-cursor[data-visible="1"] { opacity: 1; }\n' +
      '.wb-cur-dot { position: fixed; left: 0; top: 0; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; background: #ffffff; box-shadow: 0 0 8px rgba(var(--cur-rgb), 0.72), 0 0 2px rgba(0, 0, 0, 0.8); will-change: transform, opacity; transition: opacity .1s ease; }\n' +
      '#wb-cursor[data-kind="drag"] .wb-cur-dot { opacity: 0.92; }\n' +
      '.wb-cur-ring { position: fixed; left: 0; top: 0; width: 34px; height: 34px; margin: -17px 0 0 -17px; display: grid; place-items: center; will-change: transform, opacity; }\n' +
      '.wb-cur-svg { width: 100%; height: 100%; overflow: visible; transform: rotate(-90deg); }\n' +
      '.wb-cur-track { fill: none; stroke: rgba(var(--cur-rgb), 0.40); stroke-width: 1.25; transition: stroke .14s ease, stroke-width .14s ease; }\n' +
      '#wb-cursor[data-kind="link"] .wb-cur-track, #wb-cursor[data-kind="action"] .wb-cur-track { stroke: rgba(var(--cur-rgb), 0.72); stroke-width: 1.45; }\n' +
      '#wb-cursor[data-kind="crystal"] .wb-cur-track, #wb-cursor[data-kind="cirno"] .wb-cur-track { stroke: rgba(var(--cur-rgb), 0.64); stroke-width: 1.4; }\n' +
      '#wb-cursor[data-kind="hold"] .wb-cur-track { stroke: rgba(var(--cur-rgb), 0.25); stroke-width: 1.8; }\n' +
      '.wb-cur-arc { fill: none; stroke: rgb(var(--cur-rgb)); stroke-width: 2.3; stroke-linecap: round; stroke-dasharray: 94.25; stroke-dashoffset: 94.25; }\n' +
      '#wb-cursor[data-charging="1"] .wb-cur-arc { filter: drop-shadow(0 0 6px rgba(var(--cur-rgb), 0.85)); }\n' +
      '.wb-cur-glyph { position: absolute; font: 700 11px/1 ui-sans-serif, system-ui, sans-serif; color: #f6f8fc; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85); opacity: 0; transition: opacity .14s ease; }\n' +
      '#wb-cursor[data-glyph="1"] .wb-cur-glyph { opacity: 1; }\n' +
      '#wb-cursor[data-glyph="1"] .wb-cur-dot { opacity: 0; }\n' +
      '.wb-cur-pill { position: fixed; left: 0; top: 0; display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; background: rgba(9, 12, 20, 0.90); backdrop-filter: blur(12px) saturate(140%); -webkit-backdrop-filter: blur(12px) saturate(140%); border: 1px solid rgba(var(--cur-rgb), 0.36); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.08); color: #f4f6fb; font: 500 11.5px/1.25 "Geist", "PingFang SC", "Microsoft YaHei", sans-serif; letter-spacing: 0.01em; white-space: nowrap; opacity: 0; will-change: transform, opacity; transition: opacity .14s ease, border-color .18s ease; }\n' +
      '.wb-cur-pill[data-show="1"] { opacity: 1; }\n' +
      '.wb-cur-badge { width: 6px; height: 6px; border-radius: 50%; background: rgb(var(--cur-rgb)); box-shadow: 0 0 8px rgba(var(--cur-rgb), 0.9); flex-shrink: 0; }\n' +
      '.wb-cur-text { display: inline-block; }\n' +
      '@media (prefers-reduced-motion: reduce) { #wb-cursor, .wb-cur-dot, .wb-cur-track, .wb-cur-glyph, .wb-cur-pill { transition: none !important; } }\n';
    (document.head || document.documentElement).appendChild(styleEl);
  }

  function ensureDOM() {
    if (rootEl) return;
    injectStyle();
    rootEl = document.createElement('div');
    rootEl.id = 'wb-cursor';
    rootEl.setAttribute('aria-hidden', 'true');
    rootEl.innerHTML =
      '<div class="wb-cur-ring">' +
        '<svg class="wb-cur-svg" viewBox="0 0 36 36">' +
          '<circle class="wb-cur-track" cx="18" cy="18" r="15"></circle>' +
          '<circle class="wb-cur-arc" cx="18" cy="18" r="15"></circle>' +
        '</svg>' +
        '<span class="wb-cur-glyph"></span>' +
      '</div>' +
      '<div class="wb-cur-dot"></div>' +
      '<div class="wb-cur-pill" data-show="0"><span class="wb-cur-badge"></span><span class="wb-cur-text"></span></div>';

    dotEl = rootEl.querySelector('.wb-cur-dot');
    ringEl = rootEl.querySelector('.wb-cur-ring');
    arcEl = rootEl.querySelector('.wb-cur-arc');
    glyphEl = rootEl.querySelector('.wb-cur-glyph');
    pillEl = rootEl.querySelector('.wb-cur-pill');
    badgeEl = rootEl.querySelector('.wb-cur-badge');
    textEl = rootEl.querySelector('.wb-cur-text');
    document.body.appendChild(rootEl);
  }

  function computePillTarget() {
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 720;
    var px = mouseX + 18;
    var py = mouseY + 16;
    if (px + pillW > vw - 12) px = mouseX - pillW - 16;
    if (py + pillH > vh - 12) py = mouseY - pillH - 14;
    if (px < 10) px = 10;
    if (py < 10) py = 10;
    pillTargetX = px;
    pillTargetY = py;
  }

  function syncDot() {
    if (dotEl) {
      dotEl.style.transform = 'translate3d(' + mouseX.toFixed(1) + 'px,' + mouseY.toFixed(1) + 'px,0)';
    }
  }

  function setDomState(opts) {
    if (!rootEl) return;
    var kind = (opts && opts.kind) || 'idle';
    var rgb = (opts && opts.rgb) || '236, 240, 248';
    var glyph = (opts && opts.glyph) || '';
    var progress = Math.max(0, Math.min(1, (opts && opts.progress) || 0));
    var text = (!opts || opts.hidePill) ? '' : (opts.text || '');
    var scale = (opts && opts.scale) || 1;

    if (kind !== lastKind) {
      rootEl.setAttribute('data-kind', kind);
      lastKind = kind;
    }
    if (rgb !== lastRgb) {
      rootEl.style.setProperty('--cur-rgb', rgb);
      lastRgb = rgb;
    }
    if (glyph !== lastGlyph) {
      glyphEl.textContent = glyph;
      rootEl.setAttribute('data-glyph', glyph ? '1' : '0');
      lastGlyph = glyph;
    }
    if (Math.abs(progress - curProgress) > 0.002 || (progress === 0 && curProgress !== 0)) {
      curProgress = progress;
      arcEl.style.strokeDashoffset = (CIRCUMFERENCE * (1 - progress)).toFixed(2);
    }
    var ch = progress > 0.002 ? '1' : '0';
    if (ch !== lastCharging) {
      rootEl.setAttribute('data-charging', ch);
      lastCharging = ch;
    }
    ringScale = scale;

    if (text !== lastText) {
      var wasEmpty = !lastText;
      lastText = text;
      textEl.textContent = text;
      if (text) {
        pillEl.setAttribute('data-show', '1');
        pillW = pillEl.offsetWidth || 96;
        pillH = pillEl.offsetHeight || 28;
        if (wasEmpty) {
          computePillTarget();
          pillX = pillTargetX;
          pillY = pillTargetY;
          pillEl.style.transform = 'translate3d(' + pillX.toFixed(1) + 'px,' + pillY.toFixed(1) + 'px,0)';
        }
      } else {
        pillEl.setAttribute('data-show', '0');
      }
    }
    var showBadge = text ? '1' : '0';
    if (showBadge !== lastBadge) {
      badgeEl.style.display = showBadge === '1' ? '' : 'none';
      lastBadge = showBadge;
    }
  }

  function resolveDomTarget(target) {
    if (!target || !target.closest) return null;

    if (target.closest('input, textarea, select, [contenteditable="true"]')) {
      return { native: true };
    }

    // 1. 显式声明的元素引导（供各页面通用标记）
    var tipEl = target.closest('[data-cursor-tip]');
    if (tipEl) {
      return {
        kind: tipEl.getAttribute('data-cursor-kind') || 'action',
        text: tipEl.getAttribute('data-cursor-tip') || '',
        rgb: tipEl.getAttribute('data-cursor-rgb') || '103, 212, 255',
        glyph: tipEl.getAttribute('data-cursor-glyph') || '',
        scale: 1.24
      };
    }

    // 2. 右下角 BGM 唱片按钮
    var bgmBtn = target.closest('#bgm-play');
    if (bgmBtn) {
      var playing = bgmBtn.getAttribute('data-playing') === '1';
      return {
        kind: 'action',
        text: playing ? '❚❚ 暂停音乐' : '♪ 播放音乐',
        rgb: '217, 164, 65',
        scale: 1.32
      };
    }

    // 3. 左下角模式切换与重置按钮
    var modeBtn = target.closest('#mode-switch');
    if (modeBtn) {
      var mode = document.documentElement.getAttribute('data-home-mode') || 'capsule';
      return {
        kind: 'action',
        text: mode === 'orrery' ? '⇄ 切回扭蛋机' : '⇄ 切至黑洞轨道',
        rgb: '217, 164, 65',
        scale: 1.24
      };
    }
    if (target.closest('#mode-reset')) {
      return { kind: 'action', text: '↺ 重置水晶球', rgb: '217, 164, 65', scale: 1.22 };
    }

    // 4. 抽一颗按钮
    if (target.closest('#gacha-crank')) {
      return { kind: 'action', text: '按顺序抽一颗预览', rgb: '235, 112, 82', scale: 1.26 };
    }

    // 5. 黑洞轨道页行星
    var planetEl = target.closest('.planet');
    if (planetEl) {
      var draggingP = planetEl.classList.contains('dragging');
      return draggingP
        ? { kind: 'drag', rgb: '217, 164, 65', scale: 0.78, hidePill: true }
        : { kind: 'action', text: '拖动调轨道 · 点开看作品', rgb: '217, 164, 65', scale: 1.32 };
    }

    // 6. 深夜便利店近期可互动热点
    if (target.closest('.mark.near')) {
      return { kind: 'action', text: '点此互动 / 对话', rgb: '217, 164, 65', scale: 1.26 };
    }

    // 7. 扭蛋简介卡内部：不弹气泡以免遮挡阅读正文，仅对按钮做符号响应
    if (target.closest('#capsule-card')) {
      var closeC = target.closest('.cap-card-close');
      if (closeC) return { kind: 'link', glyph: '×', rgb: '236, 240, 248', scale: 1.12 };
      var cardA = target.closest('a, button');
      if (cardA) return { kind: 'link', glyph: '↗', rgb: '217, 164, 65', scale: 1.18 };
      return { kind: 'idle', scale: 0.85, hidePill: true };
    }

    // 8. 普通链接与普通按钮：极简形态变化（不弹多余文字气泡）
    var interactive = target.closest('a, button, [role="button"]');
    if (interactive) {
      var g = '';
      if (interactive.matches('a[target="_blank"], .cap-card-go')) g = '↗';
      else if (interactive.classList && interactive.classList.contains('back-link')) g = '←';
      else if (interactive.tagName === 'A') g = '↗';
      return { kind: 'link', glyph: g, rgb: '217, 164, 65', scale: 1.18 };
    }

    // 9. 存在画布上下文覆盖（3D 水晶球 / Cirno / 3D 场景视口）时交给它
    if (canvasOverride && canvasOverride.target &&
        (target === canvasOverride.target || canvasOverride.target.contains(target))) {
      return canvasOverride;
    }

    // 10. 声明了画布级悬停说明的容器（如星系图、雨夜街角）
    var cvTipEl = target.closest('[data-cursor-canvas]');
    if (cvTipEl) {
      return {
        kind: 'canvas',
        text: cvTipEl.getAttribute('data-cursor-canvas') || '',
        rgb: cvTipEl.getAttribute('data-cursor-rgb') || '125, 198, 255',
        scale: 1.05
      };
    }

    return { kind: 'idle', scale: 1 };
  }

  function applyResolved() {
    var st = resolveDomTarget(lastTarget);
    if (st && st.native) {
      document.documentElement.classList.remove('wb-cursor-on');
      setVisible(false);
      return;
    }
    if (enabled && visible) document.documentElement.classList.add('wb-cursor-on');
    setDomState(st);
  }

  function setVisible(v) {
    visible = !!v && enabled;
    if (!rootEl) return;
    rootEl.setAttribute('data-visible', visible ? '1' : '0');
    if (visible) document.documentElement.classList.add('wb-cursor-on');
    else document.documentElement.classList.remove('wb-cursor-on');
  }

  function stepFrame(now) {
    rafId = 0;
    if (!enabled || !visible || !rootEl) {
      lastFrameTime = 0;
      return;
    }

    var t = typeof now === 'number' ? now : performance.now();
    var dt = lastFrameTime ? Math.min(0.05, Math.max(0.001, (t - lastFrameTime) / 1000)) : 0.016;
    lastFrameTime = t;

    var reduced = isReduced();
    var kRing = reduced ? 1 : (1 - Math.exp(-44 * dt));
    var kScale = reduced ? 1 : (1 - Math.exp(-32 * dt));
    var kPill = reduced ? 1 : (1 - Math.exp(-36 * dt));

    ringX += (mouseX - ringX) * kRing;
    ringY += (mouseY - ringY) * kRing;
    curScale += (ringScale - curScale) * kScale;

    syncDot();
    ringEl.style.transform = 'translate3d(' + ringX.toFixed(1) + 'px,' + ringY.toFixed(1) + 'px,0) scale(' + curScale.toFixed(3) + ')';

    if (lastText) {
      computePillTarget();
      if (reduced) { pillX = pillTargetX; pillY = pillTargetY; }
      else {
        pillX += (pillTargetX - pillX) * kPill;
        pillY += (pillTargetY - pillY) * kPill;
      }
      pillEl.style.transform = 'translate3d(' + pillX.toFixed(1) + 'px,' + pillY.toFixed(1) + 'px,0)';
    }

    var moving = Math.abs(mouseX - ringX) > 0.15 || Math.abs(mouseY - ringY) > 0.15 ||
      Math.abs(ringScale - curScale) > 0.005 ||
      (lastText && (Math.abs(pillX - pillTargetX) > 0.5 || Math.abs(pillY - pillTargetY) > 0.5));
    if (moving || curProgress > 0) {
      scheduleFrame();
    } else {
      lastFrameTime = 0;
      ringX = mouseX; ringY = mouseY;
      curScale = ringScale;
      ringEl.style.transform = 'translate3d(' + ringX.toFixed(1) + 'px,' + ringY.toFixed(1) + 'px,0) scale(' + curScale.toFixed(3) + ')';
    }
  }

  function scheduleFrame() {
    if (!rafId && enabled && visible) rafId = requestAnimationFrame(stepFrame);
  }

  function onPointerMove(e) {
    if (!enabled) return;
    if (e.pointerType && e.pointerType !== 'mouse') {
      setVisible(false);
      return;
    }
    if (document.pointerLockElement) {
      setVisible(false);
      return;
    }
    var first = !visible;
    mouseX = e.clientX;
    mouseY = e.clientY;
    lastTarget = e.target;
    syncDot();
    if (first) {
      ringX = mouseX; ringY = mouseY;
      pillX = mouseX + 18; pillY = mouseY + 16;
      curScale = ringScale;
      if (ringEl) ringEl.style.transform = 'translate3d(' + ringX.toFixed(1) + 'px,' + ringY.toFixed(1) + 'px,0) scale(' + curScale.toFixed(3) + ')';
    }
    setVisible(true);
    applyResolved();
    scheduleFrame();
  }

  function onPointerDown(e) {
    if (!enabled) return;
    if (e.pointerType && e.pointerType !== 'mouse') {
      setVisible(false);
      return;
    }
    mouseX = e.clientX;
    mouseY = e.clientY;
    lastTarget = e.target;
    syncDot();
    ringScale = Math.min(ringScale, 0.88);
    applyResolved();
    scheduleFrame();
  }

  function onPointerUp(e) {
    if (!enabled || (e.pointerType && e.pointerType !== 'mouse')) return;
    lastTarget = e.target;
    applyResolved();
    scheduleFrame();
  }

  function onLeave() { setVisible(false); }

  function syncEnvironment() {
    var shouldEnable = isFine();
    if (shouldEnable === enabled) return;
    enabled = shouldEnable;
    if (enabled) {
      ensureDOM();
    } else {
      setVisible(false);
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }
  }

  function init() {
    syncEnvironment();
    window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('blur', onLeave);
    document.addEventListener('pointerlockchange', function () {
      if (document.pointerLockElement) setVisible(false);
    });
    if (fineMQ) {
      if (fineMQ.addEventListener) fineMQ.addEventListener('change', syncEnvironment);
      else if (fineMQ.addListener) fineMQ.addListener(syncEnvironment);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.__WB_CURSOR = {
    setCanvasHint: function (targetEl, state) {
      canvasOverride = (state && targetEl) ? Object.assign({ target: targetEl }, state) : null;
      if (!enabled || !visible) return;
      applyResolved();
      scheduleFrame();
    },
    clearCanvasHint: function (targetEl) {
      if (!targetEl || (canvasOverride && canvasOverride.target === targetEl)) {
        canvasOverride = null;
        if (enabled && visible) { applyResolved(); scheduleFrame(); }
      }
    },
    refresh: function () {
      if (enabled && visible) { applyResolved(); scheduleFrame(); }
    },
    getState: function () {
      return { enabled: enabled, visible: visible, kind: lastKind, text: lastText, progress: curProgress, glyph: lastGlyph };
    }
  };
})();
