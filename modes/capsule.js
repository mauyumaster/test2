/* 首页交互模式 01：全屏 3D 展示仓（Three.js r174 PBR 折射 + 后期辉光管线）
 * 挂载接口：window.__HOME_MODES.register('capsule', { ... })
 */
import * as THREE from 'three';
import { EffectComposer } from './vendor/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from './vendor/postprocessing/ShaderPass.js';
import { OutputPass } from './vendor/postprocessing/OutputPass.js';

window.THREE = THREE;

(function () {
  'use strict';

  var WORKS = [
    {
      id: 'midnight',
      serial: 'NO.01',
      shortTitle: '两点零七分',
      href: 'midnight-store/',
      preview: 'midnight-store/preview.png',
      color: '#eb9f26',
      shellHex: 0xeb9f26,
      emissiveHex: 0x6b3d00,
      rgb: '235, 159, 38',
      tags: ['互动故事', '手机横屏'],
      cta: '进店 ↗'
    },
    {
      id: 'rainy',
      serial: 'NO.02',
      shortTitle: '雨夜街角',
      href: 'rainy-store/',
      preview: 'rainy-store/preview.png',
      color: '#32a2e8',
      shellHex: 0x2d9ee6,
      emissiveHex: 0x093a66,
      rgb: '50, 162, 232',
      tags: ['微缩模型', '三渲二'],
      cta: '看街角 ↗'
    },
    {
      id: 'galaxy',
      serial: 'NO.03',
      shortTitle: '星系浏览器',
      href: 'web/indexdemo.html',
      preview: 'shots/galaxy.png',
      color: '#9b78ff',
      shellHex: 0x8b62f0,
      emissiveHex: 0x2f156e,
      rgb: '155, 120, 255',
      tags: ['故宫藏品', '数据可视化'],
      cta: '打开星图 ↗'
    },
    {
      id: 'cirno',
      serial: 'NO.04',
      shortTitle: 'Cirno ⑨',
      href: 'cirno/',
      preview: 'cirno/assets/fumo_classic.png',
      color: '#4cd8ff',
      shellHex: 0x35c9f5,
      emissiveHex: 0x0a4b63,
      rgb: '76, 216, 255',
      tags: ['琪露诺 Fumo', '物理小实验'],
      cta: '玩一下 ↗',
      cirnoAssets: [
        'cirno/assets/fumo_classic.png',
        'cirno/assets/fumo_summer.png',
        'cirno/assets/frozen_frog.png',
        'cirno/assets/ice_parfait.png',
        'cirno/assets/ice_nine.png',
        'cirno/assets/ice_popsicle.png'
      ]
    },
    {
      id: 'archive',
      serial: 'NO.05',
      shortTitle: '练习存档',
      href: '#archive',
      preview: '',
      color: '#ef5b4c',
      shellHex: 0xe24d3f,
      emissiveHex: 0x61130c,
      rgb: '239, 91, 76',
      tags: ['HTML', 'CSS', 'JavaScript'],
      isArchive: true
    }
  ];

  var WORK_BY_ID = {};
  // 卡片沿用首页的静态清单；用链接匹配，调整清单顺序不影响扭蛋。
  WORKS.forEach(function (work) {
    WORK_BY_ID[work.id] = work;
    if (work.isArchive) {
      work.archiveItems = Array.from(document.querySelectorAll('#archive .log a'), function (link) {
        return { code: link.querySelector('.n').textContent, title: link.querySelector('.t').textContent,
          href: link.getAttribute('href') };
      });
      work.title = work.shortTitle + ' · ' + work.archiveItems.length + ' 个';
      work.desc = document.querySelector('#archive .sect-n').textContent;
    } else {
      var entry = document.querySelector('#works .wlist a[href="' + work.href + '"]');
      work.title = entry ? entry.querySelector('b').textContent : work.shortTitle;
      work.desc = entry ? entry.querySelector('span').textContent : '';
    }
  });

  /* 3D 展示仓内部物理空间常量（世界单位：填满视口的宽屏展示仓） */
  var BOX_HALF_X = 4.20;
  var BOX_HALF_Z = 1.25;
  var BOX_FLOOR_Y = 0.0;
  var BOX_TOP_Y = 5.20;
  var MASTER_R = 0.68;
  var DEBRIS_BASE_R = 0.30;
  var CORE_RATIO = 0.56;

  var GRAVITY = 20.5;
  var SUBSTEPS = 3;
  var SOLVER_ITERS = 6;
  var AIR_DAMP = 0.992;
  var ANG_DAMP = 0.976;
  var DRAG_THRESHOLD = 6;
  var HOLD_MIN_VISUAL = 200;
  var HOLD_DURATION = 920;
  var RESPAWN_DELAY = 1500;

  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function isReduced() { return !!(mqReduce && mqReduce.matches); }

  /* ---------- Web Audio 机械棘轮 + 3D 空心塑料扭蛋碰撞声 ---------- */
  var audioCtx = null;
  var lastClackTime = 0;

  function ensureAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) { try { audioCtx = new AC(); } catch (e) { return null; } }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
    return audioCtx;
  }

  function playPlasticClack(speed) {
    if (isReduced()) return;
    var nowMs = performance.now();
    if (nowMs - lastClackTime < 55) return;
    var ac = ensureAudio();
    if (!ac || ac.state !== 'running') return;
    lastClackTime = nowMs;

    var t = ac.currentTime;
    var gv = Math.min(0.11, Math.max(0.015, (speed - 0.8) / 14));
    var f1 = 1040 + Math.random() * 520;
    var o1 = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
    o1.type = 'triangle'; o2.type = 'sine';
    o1.frequency.setValueAtTime(f1, t);
    o1.frequency.exponentialRampToValueAtTime(f1 * 0.68, t + 0.04);
    o2.frequency.setValueAtTime(f1 * 2.18, t);
    o2.frequency.exponentialRampToValueAtTime(f1 * 1.48, t + 0.036);
    g.gain.setValueAtTime(gv, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);
    o1.connect(g); o2.connect(g); g.connect(ac.destination);
    o1.start(t); o2.start(t); o1.stop(t + 0.06); o2.stop(t + 0.06);
  }

  function playCrankSound() {
    if (isReduced()) return;
    var ac = ensureAudio(); if (!ac) return;
    var t0 = ac.currentTime;
    var clicks = [0, 0.095, 0.19, 0.285, 0.38];
    for (var i = 0; i < clicks.length; i++) {
      var ct = t0 + clicks[i];
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(390 + i * 42, ct);
      o.frequency.exponentialRampToValueAtTime(150, ct + 0.032);
      g.gain.setValueAtTime(0.055, ct);
      g.gain.exponentialRampToValueAtTime(0.001, ct + 0.038);
      o.connect(g); g.connect(ac.destination);
      o.start(ct); o.stop(ct + 0.04);
    }
    var pt = t0 + 0.48;
    var po = ac.createOscillator(), pg = ac.createGain();
    po.type = 'sine';
    po.frequency.setValueAtTime(300, pt);
    po.frequency.exponentialRampToValueAtTime(620, pt + 0.07);
    po.frequency.exponentialRampToValueAtTime(210, pt + 0.17);
    pg.gain.setValueAtTime(0.11, pt);
    pg.gain.exponentialRampToValueAtTime(0.001, pt + 0.19);
    po.connect(pg); pg.connect(ac.destination);
    po.start(pt); po.stop(pt + 0.20);
  }

  function playPopSound(isMaster) {
    if (isReduced()) return;
    var ac = ensureAudio(); if (!ac) return;
    var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    var f0 = isMaster ? 470 : 680;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 2.1, t + 0.085);
    g.gain.setValueAtTime(0.085, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.105);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + 0.115);
  }

  function playShatterSound(isMaster) {
    if (isReduced()) return;
    var ac = ensureAudio(); if (!ac) return;
    var t = ac.currentTime;
    var sub = ac.createOscillator(), sg = ac.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(isMaster ? 270 : 340, t);
    sub.frequency.exponentialRampToValueAtTime(64, t + 0.18);
    sg.gain.setValueAtTime(isMaster ? 0.14 : 0.09, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
    sub.connect(sg); sg.connect(ac.destination);
    sub.start(t); sub.stop(t + 0.21);
    var freqs = isMaster ? [1180, 1660, 2240, 2900] : [1420, 1980, 2560];
    for (var i = 0; i < freqs.length; i++) {
      var o = ac.createOscillator(), og = ac.createGain(), dt = i * 0.018;
      o.type = 'triangle';
      o.frequency.setValueAtTime(freqs[i] * (0.95 + Math.random() * 0.1), t + dt);
      o.frequency.exponentialRampToValueAtTime(freqs[i] * 0.78, t + dt + 0.11);
      og.gain.setValueAtTime(0.055 / (1 + i * 0.25), t + dt);
      og.gain.exponentialRampToValueAtTime(0.0008, t + dt + 0.15);
      o.connect(og); og.connect(ac.destination);
      o.start(t + dt); o.stop(t + dt + 0.16);
    }
  }

  function playGlassBreakSound() {
    if (isReduced()) return;
    var ac = ensureAudio(); if (!ac) return;
    var t = ac.currentTime;
    var len = Math.floor(ac.sampleRate * 0.24);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var ch = buf.getChannelData(0);
    for (var ni = 0; ni < len; ni++) {
      ch[ni] = (Math.random() * 2 - 1) * Math.exp(-ni / (ac.sampleRate * 0.055));
    }
    var src = ac.createBufferSource();
    src.buffer = buf;
    var bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, t);
    bp.Q.setValueAtTime(1.2, t);
    var ng = ac.createGain();
    ng.gain.setValueAtTime(0.16, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(bp); bp.connect(ng); ng.connect(ac.destination);
    src.start(t);

    var chimes = [2480, 3120, 3960, 4720, 1780];
    for (var ci = 0; ci < chimes.length; ci++) {
      var o = ac.createOscillator(), og = ac.createGain();
      var dt = ci * 0.022;
      o.type = 'sine';
      o.frequency.setValueAtTime(chimes[ci] * (0.94 + Math.random() * 0.12), t + dt);
      o.frequency.exponentialRampToValueAtTime(chimes[ci] * 0.72, t + dt + 0.16);
      og.gain.setValueAtTime(0.042 / (1 + ci * 0.2), t + dt);
      og.gain.exponentialRampToValueAtTime(0.0008, t + dt + 0.18);
      o.connect(og); og.connect(ac.destination);
      o.start(t + dt); o.stop(t + dt + 0.19);
    }
  }

  /* ---------- 程序化 PBR 纹理工具 ---------- */
  function makeRoundedRectShape(w, h, r) {
    var s = new THREE.Shape();
    var x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function makeBrushedMetalTexture() {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    var g = cv.getContext('2d');
    g.fillStyle = '#c8ccd4';
    g.fillRect(0, 0, 256, 256);
    for (var y = 0; y < 256; y++) {
      var v = 186 + Math.floor(Math.random() * 34);
      g.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 6) + ')';
      g.fillRect(0, y, 256, 1);
    }
    for (var i = 0; i < 420; i++) {
      var x = Math.random() * 256, yy = Math.random() * 256, len = 24 + Math.random() * 90;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(60,65,75,0.10)';
      g.fillRect(x, yy, len, 1);
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeMarqueeTexture() {
    var cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 220;
    var g = cv.getContext('2d');

    var bg = g.createLinearGradient(0, 0, 0, 220);
    bg.addColorStop(0, '#fff9ec');
    bg.addColorStop(1, '#f0e2c6');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 220);

    g.fillStyle = '#d43627';
    g.fillRect(0, 0, 1024, 24);
    g.fillRect(0, 196, 1024, 24);

    g.fillStyle = 'rgba(212, 54, 39, 0.08)';
    for (var x = 28; x < 1000; x += 26) {
      for (var y = 38; y < 185; y += 26) {
        g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
      }
    }

    g.fillStyle = '#d43627';
    g.beginPath();
    if (g.roundRect) g.roundRect(38, 48, 210, 124, 18);
    else g.rect(38, 48, 210, 124);
    g.fill();
    g.fillStyle = '#fffaf0';
    g.font = '900 32px ui-monospace, Consolas, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('GASHAPON', 143, 96);
    g.font = '700 22px "Microsoft YaHei", sans-serif';
    g.fillStyle = '#ffd978';
    g.fillText('ガチャポン', 143, 138);

    g.fillStyle = '#1d1c1a';
    g.font = '800 50px "Microsoft YaHei", "PingFang SC", sans-serif';
    g.textAlign = 'left';
    g.fillText('雨夜便利店 · 作品收藏机', 278, 96);
    g.fillStyle = '#6c6254';
    g.font = '700 22px ui-monospace, Consolas, monospace';
    g.fillText('BINGWENWANG.TOP  ·  SERIES 01  ·  3D CAPSULE', 280, 148);

    g.fillStyle = '#f2b830';
    g.beginPath(); g.arc(926, 110, 62, 0, Math.PI * 2); g.fill();
    g.lineWidth = 6; g.strokeStyle = '#d43627'; g.stroke();
    g.fillStyle = '#4a120a';
    g.textAlign = 'center';
    g.font = '900 32px "Microsoft YaHei", sans-serif';
    g.fillText('全5種', 926, 98);
    g.font = '800 20px ui-monospace, Consolas, monospace';
    g.fillText('¥0 FREE', 926, 134);

    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function makeBackboardTexture() {
    var cv = document.createElement('canvas');
    cv.width = 768; cv.height = 512;
    var g = cv.getContext('2d');

    // 深夜便利店展示柜磨砂背板底色（上深下稳，衬托白色引导文案）
    var bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#0c101a');
    bg.addColorStop(0.45, '#0b0f18');
    bg.addColorStop(1, '#06080f');
    g.fillStyle = bg;
    g.fillRect(0, 0, 768, 512);

    // 冷暖双色便利店霓虹散景反射（左冷雨蓝 / 右暖琥珀）
    var glowCool = g.createRadialGradient(170, 190, 14, 180, 210, 290);
    glowCool.addColorStop(0, 'rgba(64, 168, 255, 0.14)');
    glowCool.addColorStop(0.55, 'rgba(56, 130, 220, 0.04)');
    glowCool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glowCool;
    g.fillRect(0, 0, 768, 512);

    var glowWarm = g.createRadialGradient(595, 220, 12, 590, 240, 270);
    glowWarm.addColorStop(0, 'rgba(235, 159, 38, 0.13)');
    glowWarm.addColorStop(0.55, 'rgba(217, 130, 45, 0.04)');
    glowWarm.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glowWarm;
    g.fillRect(0, 0, 768, 512);

    // 细微雨夜玻璃窗外虚化光斑（避开顶部文字中轴区）
    var bokeh = [
      { x: 118, y: 175, r: 38, c: 'rgba(76, 216, 255, 0.08)' },
      { x: 196, y: 268, r: 48, c: 'rgba(50, 162, 232, 0.065)' },
      { x: 520, y: 195, r: 40, c: 'rgba(155, 120, 255, 0.065)' },
      { x: 625, y: 270, r: 52, c: 'rgba(235, 159, 38, 0.08)' },
      { x: 678, y: 162, r: 30, c: 'rgba(239, 91, 76, 0.06)' }
    ];
    for (var bi = 0; bi < bokeh.length; bi++) {
      var bk = bokeh[bi];
      var rg = g.createRadialGradient(bk.x, bk.y, 2, bk.x, bk.y, bk.r);
      rg.addColorStop(0, bk.c);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(bk.x, bk.y, bk.r, 0, Math.PI * 2); g.fill();
    }

    // 货架层板水平灯槽洗光 + 磨砂分格线（集中在中下展示区域）
    var shelvesY = [178, 298, 412];
    for (var si = 0; si < shelvesY.length; si++) {
      var sy = shelvesY[si];
      var wash = g.createLinearGradient(0, sy - 30, 0, sy + 14);
      wash.addColorStop(0, 'rgba(195, 224, 255, 0)');
      wash.addColorStop(0.75, 'rgba(195, 224, 255, 0.045)');
      wash.addColorStop(0.84, 'rgba(255, 236, 198, 0.11)');
      wash.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
      g.fillStyle = wash;
      g.fillRect(36, sy - 30, 696, 44);

      g.strokeStyle = 'rgba(255, 255, 255, 0.065)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(36, sy); g.lineTo(732, sy); g.stroke();
    }

    var colsX = [192, 384, 576];
    g.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    g.lineWidth = 1.2;
    for (var ci = 0; ci < colsX.length; ci++) {
      g.beginPath(); g.moveTo(colsX[ci], 112); g.lineTo(colsX[ci], 468); g.stroke();
    }

    // 中部货架暗徽记（避开顶部 .cap-intro 文案区，落在中部展架之间）
    g.fillStyle = 'rgba(244, 232, 208, 0.14)';
    g.font = '700 13px ui-monospace, Consolas, monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('02:07 NIGHT VITRINE  ·  24H', 384, 238);

    // 底部 5 枚作品编号槽位色条（对应 5 颗扭蛋）
    var cols = ['#eb9f26', '#32a2e8', '#9b78ff', '#4cd8ff', '#ef5b4c'];
    var labels = ['01', '02', '03', '04', '05'];
    for (var i = 0; i < cols.length; i++) {
      var bx = 154 + i * 94;
      g.fillStyle = cols[i];
      g.globalAlpha = 0.80;
      g.fillRect(bx, 456, 62, 3.5);
      g.globalAlpha = 0.44;
      g.font = '700 11px ui-monospace, Consolas, monospace';
      g.fillText(labels[i], bx + 31, 444);
    }
    g.globalAlpha = 1;

    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeFrostedPaneTexture() {
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 384;
    var g = cv.getContext('2d');

    var base = g.createLinearGradient(0, 0, 512, 384);
    base.addColorStop(0, 'rgba(200, 224, 255, 0.20)');
    base.addColorStop(0.45, 'rgba(170, 198, 236, 0.10)');
    base.addColorStop(1, 'rgba(150, 184, 228, 0.22)');
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 384);

    // 竖向长虹压花磨砂纹理 + 微粒冰雾感
    for (var x = 0; x < 512; x += 6) {
      g.fillStyle = (x % 12 === 0) ? 'rgba(255, 255, 255, 0.06)' : 'rgba(12, 18, 30, 0.055)';
      g.fillRect(x, 0, 2.5, 384);
    }
    for (var i = 0; i < 1800; i++) {
      var rx = Math.random() * 512, ry = Math.random() * 384;
      g.fillStyle = Math.random() < 0.55 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(120, 165, 225, 0.06)';
      g.fillRect(rx, ry, 1.5, 1.5);
    }

    var diag = g.createLinearGradient(0, 0, 512, 260);
    diag.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    diag.addColorStop(0.32, 'rgba(255, 255, 255, 0.0)');
    diag.addColorStop(0.68, 'rgba(160, 215, 255, 0.07)');
    diag.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    g.fillStyle = diag;
    g.fillRect(0, 0, 512, 384);

    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function drawShowcaseBackdrop(work, sharp) {
    var cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 640;
    var g = cv.getContext('2d');

    var bg = g.createLinearGradient(0, 0, 0, 640);
    bg.addColorStop(0, '#070a12');
    bg.addColorStop(0.5, '#0a0f1c');
    bg.addColorStop(1, '#05070d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 640);

    var halo = g.createRadialGradient(512, 336, 28, 512, 336, 440);
    halo.addColorStop(0, 'rgba(' + work.rgb + ', ' + (sharp ? '0.42' : '0.30') + ')');
    halo.addColorStop(0.55, 'rgba(' + work.rgb + ', 0.11)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 1024, 640);

    function drawContainImg(img, cx, cy, boxW, boxH, blurPx, alpha) {
      if (!img || !img.width || !img.height) return;
      var sc = Math.min(boxW / img.width, boxH / img.height);
      var dw = img.width * sc, dh = img.height * sc;
      g.save();
      g.globalAlpha = alpha;
      if ('filter' in g) g.filter = blurPx > 0 ? ('blur(' + blurPx + 'px)') : 'none';
      g.drawImage(img, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
      g.restore();
    }

    function drawCoverImg(img, cx, cy, boxW, boxH, blurPx, alpha) {
      if (!img || !img.width || !img.height) return;
      var sc = Math.max(boxW / img.width, boxH / img.height);
      var dw = img.width * sc, dh = img.height * sc;
      g.save();
      g.beginPath();
      g.rect(cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH);
      g.clip();
      g.globalAlpha = alpha;
      if ('filter' in g) g.filter = blurPx > 0 ? ('blur(' + blurPx + 'px)') : 'none';
      g.drawImage(img, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
      g.restore();
    }

    if (work.id === 'cirno') {
      // Cirno：磨砂玻璃背后显现大型 Fumo 立绘与左右冰晶周边
      var fClassic = cirnoTextures[0] && cirnoTextures[0].image;
      var fSummer = cirnoTextures[1] && cirnoTextures[1].image;
      var fNine = cirnoTextures[4] && cirnoTextures[4].image;
      if (fSummer) drawContainImg(fSummer, 230, 345, 250, 250, sharp ? 1 : 9, sharp ? 0.42 : 0.30);
      if (fNine) drawContainImg(fNine, 795, 340, 235, 235, sharp ? 1 : 9, sharp ? 0.45 : 0.32);
      if (fClassic) {
        drawContainImg(fClassic, 512, 338, 450, 420, sharp ? 2 : 16, sharp ? 0.45 : 0.58);
        drawContainImg(fClassic, 512, 338, 420, 395, sharp ? 0 : 4.5, sharp ? 0.96 : 0.78);
      }
    } else if (work.isArchive) {
      var cards = (work.archiveItems || []).slice(0, 6);
      g.save();
      if ('filter' in g && !sharp) g.filter = 'blur(1.8px)';
      for (var ai = 0; ai < cards.length; ai++) {
        var col = ai % 3, row = Math.floor(ai / 3);
        var cx = 205 + col * 208, cy = 225 + row * 126;
        g.fillStyle = 'rgba(18, 22, 34, 0.86)';
        g.strokeStyle = 'rgba(' + work.rgb + ', 0.46)';
        g.lineWidth = 2;
        if (g.roundRect) {
          g.beginPath(); g.roundRect(cx, cy, 192, 104, 10); g.fill(); g.stroke();
        } else {
          g.fillRect(cx, cy, 192, 104); g.strokeRect(cx, cy, 192, 104);
        }
        g.fillStyle = work.color;
        g.font = '700 18px ui-monospace, Consolas, monospace';
        g.textAlign = 'left'; g.textBaseline = 'top';
        g.fillText(cards[ai].code || ('0' + (ai + 1)), cx + 16, cy + 16);
        g.fillStyle = 'rgba(240, 244, 252, 0.88)';
        g.font = '600 19px "Microsoft YaHei", sans-serif';
        g.fillText(String(cards[ai].title || '').slice(0, 8), cx + 16, cy + 50);
      }
      g.restore();
    } else {
      var img = workTextures[work.id] && workTextures[work.id].image;
      if (img) {
        drawCoverImg(img, 512, 336, 760, 440, sharp ? 2 : 18, sharp ? 0.42 : 0.56);
        drawContainImg(img, 512, 336, 680, 405, sharp ? 0 : 4.2, sharp ? 0.96 : 0.78);
      }
    }

    // 上深下稳渐晕：不压暗顶部引导文字，并保持磨砂层内敛
    var topVig = g.createLinearGradient(0, 0, 0, 185);
    topVig.addColorStop(0, sharp ? 'rgba(6, 8, 14, 0.65)' : 'rgba(6, 8, 14, 0.92)');
    topVig.addColorStop(1, 'rgba(6, 8, 14, 0)');
    g.fillStyle = topVig;
    g.fillRect(0, 0, 1024, 185);

    var edgeVig = g.createRadialGradient(512, 336, 130, 512, 336, 455);
    edgeVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edgeVig.addColorStop(0.70, sharp ? 'rgba(5, 7, 13, 0.35)' : 'rgba(5, 7, 13, 0.65)');
    edgeVig.addColorStop(1, sharp ? 'rgba(5, 7, 13, 0.72)' : 'rgba(5, 7, 13, 0.96)');
    g.fillStyle = edgeVig;
    g.fillRect(0, 0, 1024, 640);

    g.fillStyle = 'rgba(255, 255, 255, ' + (sharp ? '0.28' : '0.16') + ')';
    g.font = '700 15px ui-monospace, Consolas, monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(work.serial + '  ·  ' + work.shortTitle, 512, 578);

    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createFrostedShardMeshes(frostedTex) {
    var group = new THREE.Group();
    var list = [];
    var cols = 4, rows = 4;
    var pts = [];
    for (var r = 0; r <= rows; r++) {
      var rowPts = [];
      for (var c = 0; c <= cols; c++) {
        var u = c / cols - 0.5;
        var v = r / rows - 0.5;
        if (c > 0 && c < cols) u += Math.sin(r * 2.1 + c * 3.7) * 0.042;
        if (r > 0 && r < rows) v += Math.cos(c * 2.4 + r * 3.1) * 0.042;
        rowPts.push([u, v]);
      }
      pts.push(rowPts);
    }

    var shardMat = new THREE.MeshStandardMaterial({
      map: frostedTex,
      color: 0xe6f2ff,
      emissive: 0x3b608e,
      emissiveIntensity: 0.22,
      roughness: 0.20,
      metalness: 0.28,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    function addTri(a, b, c) {
      var cx = (a[0] + b[0] + c[0]) / 3;
      var cy = (a[1] + b[1] + c[1]) / 3;
      var geo = new THREE.BufferGeometry();
      var pos = new Float32Array([
        a[0] - cx, a[1] - cy, 0,
        b[0] - cx, b[1] - cy, 0,
        c[0] - cx, c[1] - cy, 0
      ]);
      var uv = new Float32Array([
        a[0] + 0.5, a[1] + 0.5,
        b[0] + 0.5, b[1] + 0.5,
        c[0] + 0.5, c[1] + 0.5
      ]);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      var mesh = new THREE.Mesh(geo, shardMat);
      mesh.position.set(cx, cy, 0);
      group.add(mesh);
      list.push({
        mesh: mesh,
        ox: cx, oy: cy,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0
      });
    }

    for (var rr = 0; rr < rows; rr++) {
      for (var cc = 0; cc < cols; cc++) {
        var p00 = pts[rr][cc], p10 = pts[rr][cc + 1];
        var p01 = pts[rr + 1][cc], p11 = pts[rr + 1][cc + 1];
        if ((rr + cc) % 2 === 0) {
          addTri(p00, p10, p11);
          addTri(p00, p11, p01);
        } else {
          addTri(p00, p10, p01);
          addTri(p10, p11, p01);
        }
      }
    }
    group.visible = false;
    return { group: group, list: list, mat: shardMat };
  }

  function makeMicroGrainTexture() {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    var g = cv.getContext('2d');
    var img = g.createImageData(256, 256);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var v = 112 + Math.floor(Math.random() * 34);
      d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  }

  function makeContactShadowTexture() {
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var g = cv.getContext('2d');
    var grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
    grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.45)');
    grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.12)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(cv);
    return tex;
  }

  function makeCoinLabelTexture() {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    var g = cv.getContext('2d');
    g.fillStyle = '#1c1f27';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#d9a441';
    g.lineWidth = 6;
    g.strokeRect(8, 8, 240, 112);
    g.fillStyle = '#f5efe2';
    g.font = '800 38px ui-monospace, Consolas, monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('¥0 FREE', 128, 48);
    g.fillStyle = '#d9a441';
    g.font = '700 22px "Microsoft YaHei", sans-serif';
    g.fillText('免投币 · 直接拧', 128, 92);
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makePushFlapTexture() {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 160;
    var g = cv.getContext('2d');
    g.clearRect(0, 0, 256, 160);
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 4;
    g.strokeRect(10, 10, 236, 140);
    g.fillStyle = 'rgba(255,250,240,0.88)';
    g.font = '800 44px ui-monospace, Consolas, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('PUSH', 128, 66);
    g.font = '600 24px "Microsoft YaHei", sans-serif';
    g.fillStyle = 'rgba(235, 195, 115, 0.90)';
    g.fillText('取出口', 128, 116);
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeArchiveCoreTexture() {
    var cv = document.createElement('canvas');
    cv.width = 320; cv.height = 320;
    var g = cv.getContext('2d');
    var bg = g.createLinearGradient(0, 0, 0, 320);
    bg.addColorStop(0, '#fff9ee'); bg.addColorStop(1, '#e8dcc4');
    g.fillStyle = bg; g.fillRect(0, 0, 320, 320);
    g.fillStyle = '#e24d3f'; g.fillRect(0, 0, 320, 80);
    g.fillStyle = '#ffffff';
    g.font = '800 28px ui-monospace, Consolas, monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ARCHIVE ×' + WORK_BY_ID.archive.archiveItems.length, 160, 44);
    var pills = [
      { x: 96, y: 132, t: '8bit', c: '#eb9f26' }, { x: 220, y: 132, t: '3D', c: '#32a2e8' },
      { x: 82, y: 186, t: 'CSS', c: '#8b62f0' }, { x: 162, y: 186, t: 'HTML', c: '#e24d3f' },
      { x: 242, y: 186, t: 'DOM', c: '#2bc2eb' }, { x: 122, y: 240, t: 'BOX', c: '#eb9f26' },
      { x: 204, y: 240, t: 'TPL', c: '#232733' }
    ];
    g.font = '700 20px ui-monospace, Consolas, monospace';
    for (var i = 0; i < pills.length; i++) {
      var p = pills[i];
      g.fillStyle = '#ffffff'; g.strokeStyle = p.c; g.lineWidth = 3.2;
      g.beginPath();
      if (g.roundRect) g.roundRect(p.x - 36, p.y - 18, 72, 36, 18);
      else g.rect(p.x - 36, p.y - 18, 72, 36);
      g.fill(); g.stroke();
      g.fillStyle = '#1f222a'; g.fillText(p.t, p.x, p.y + 1);
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeCoinBackTexture(work) {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    var g = cv.getContext('2d');
    g.fillStyle = '#181c26'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = work.color; g.lineWidth = 10;
    g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.stroke();
    g.fillStyle = work.color;
    g.font = '800 48px ui-monospace, Consolas, monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(work.serial, 128, 108);
    g.fillStyle = '#e9eaef';
    g.font = '700 24px "Microsoft YaHei", sans-serif';
    g.fillText(work.shortTitle, 128, 162);
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeFloorTexture() {
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    var g = cv.getContext('2d');
    var rad = g.createRadialGradient(256, 256, 18, 256, 256, 256);
    rad.addColorStop(0, '#22293b');
    rad.addColorStop(0.45, '#131722');
    rad.addColorStop(0.85, '#090b12');
    rad.addColorStop(1, '#07090e');
    g.fillStyle = rad; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(255,255,255,0.035)';
    g.lineWidth = 1;
    for (var i = 0; i <= 512; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildStudioEnvMap(renderer) {
    var pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    var envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x010205);

    // 高动态窄条摄影棚软箱：保持暗部深邃，只在曲面拉出锐利窗格高光
    var topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 1.25),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 3.4, 3.1), side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 9.8, 2.8);
    topStrip.lookAt(0, 2.5, 0);
    envScene.add(topStrip);

    var leftRim = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 8.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 2.0, 3.2), side: THREE.DoubleSide })
    );
    leftRim.position.set(-9.8, 3.8, 3.2);
    leftRim.lookAt(0, 2.5, 0);
    envScene.add(leftRim);

    var rightRim = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 7.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 1.6, 0.72), side: THREE.DoubleSide })
    );
    rightRim.position.set(9.8, 4.2, 2.8);
    rightRim.lookAt(0, 2.5, 0);
    envScene.add(rightRim);

    var keySpot = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.7),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.9, 3.7, 3.4), side: THREE.DoubleSide })
    );
    keySpot.position.set(4.0, 7.4, 8.8);
    keySpot.lookAt(0, 2.5, 0);
    envScene.add(keySpot);

    var bounce = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshBasicMaterial({ color: 0x03050a, side: THREE.DoubleSide })
    );
    bounce.position.set(0, -5, 0);
    bounce.rotation.x = -Math.PI / 2;
    envScene.add(bounce);

    // 底部极细轮廓反光带：只在最底缘点出冷色细线，避免把下半球面罩灰
    var bottomRim = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 0.55),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.52, 0.88), side: THREE.DoubleSide })
    );
    bottomRim.position.set(0, -3.4, 7.6);
    bottomRim.lookAt(0, 2.2, 0);
    envScene.add(bottomRim);

    var rt = pmrem.fromScene(envScene, 0.008);
    pmrem.dispose();
    return rt;
  }

  /* ---------- 模式实例状态 ---------- */
  var mounted = false;
  var stageEl = null, canvas = null, labelsEl = null, cardEl = null, introEl = null, diveVeilEl = null;
  var resetBtn = null, crankHudBtn = null, viewResetBtn = null;
  var W = 0, H = 0;
  var raf = 0, lastTs = 0, inViewport = true, io = null, holdTimer = 0;

  function clearHoldTimer() {
    if (holdTimer) { clearInterval(holdTimer); holdTimer = 0; }
  }

  var renderer = null, scene = null, camera = null, envRT = null;
  var composer = null, bloomPass = null, shadowDirty = true;
  var pickNdc = null, pickWorld = null, lastCanvasCursor = '';
  var machineRoot = null, crankGroup = null, crankHitMesh = null;
  var turntableGroup = null, flapPivot = null, flapHitMesh = null;
  var chuteBallMesh = null, gemMeshes = [];
  var counterCanvas = null, counterCtx = null, counterTex = null;

  var texLoader = null;
  var workTextures = {};
  var cirnoTextures = [];
  var defaultBackTex = null, frostedPaneTex = null;
  var workBackdropTextures = {}, workSharpTextures = {};
  var backdropWorkId = null, backdropFade = 0;
  var backdropShards = null;
  var sharedGeo = {};
  var sharedMat = {};

  var bodies = [], sparks = [];
  var labelPool = {};
  var nextUid = 1, burstCount = 0, selectedWorkId = null, lastDrawnWorkId = null, crankCursor = 0;
  var pendingRespawns = {}, respawnTimers = [];

  var crankAnim = { active: false, t: 0, dur: 0.42, pickedWorkId: null, triggered: false };
  var flapAnim = { t: 0, active: false };
  var dive = {
    active: false, work: null, workId: null,
    t: 0, dur: 1.50, shatteredBg: false, shatterRendered: false, navigated: false,
    startAt: 0, startDist: 9.0, startYaw: 0, startPitch: 0, startLookY: 2.42,
    pendingHref: null
  };
  var shakeTime = 0;

  var DEFAULT_YAW = 0;
  var DEFAULT_PITCH = 0.035;
  var cam = {
    yaw: DEFAULT_YAW, targetYaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH, targetPitch: DEFAULT_PITCH,
    dist: 9.0, targetDist: 9.0,
    lookY: 2.42,
    ptrX: 0, ptrY: 0,
    curPtrX: 0, curPtrY: 0
  };

  var chamberParts = null;
  var raycaster = null;
  var dragPlane = null;
  var drag = {
    mode: 'none',
    pointerId: -1,
    body: null,
    startX: 0, startY: 0, lastX: 0, lastY: 0, lastTime: 0,
    vx: 0, vy: 0, moved: false, downAt: 0, exploded: false
  };
  var hoverState = { kind: 'none', body: null };
  var needsRender = true;

  function maxDebris() { return window.innerWidth <= 760 ? 36 : 56; }

  function updateCounterTex() {
    if (!counterCtx || !counterTex) return;
    var s = String(Math.min(999, burstCount));
    while (s.length < 3) s = '0' + s;
    counterCtx.fillStyle = '#0e1118';
    counterCtx.fillRect(0, 0, 192, 72);
    counterCtx.strokeStyle = '#3c4252';
    counterCtx.lineWidth = 4;
    counterCtx.strokeRect(4, 4, 184, 64);
    counterCtx.fillStyle = '#7e889e';
    counterCtx.font = '700 16px ui-monospace, Consolas, monospace';
    counterCtx.textAlign = 'left'; counterCtx.textBaseline = 'middle';
    counterCtx.fillText('POP', 16, 37);
    counterCtx.fillStyle = '#ffbe42';
    counterCtx.font = '800 38px ui-monospace, Consolas, monospace';
    counterCtx.textAlign = 'right';
    counterCtx.fillText(s, 176, 38);
    counterTex.needsUpdate = true;
  }

  /* ---------- 构建全屏 3D 扭蛋展示仓（深色暗调摄影棚展台，去灰提质感） ---------- */
  function buildGashaponMachine() {
    machineRoot = new THREE.Group();
    var brushedTex = makeBrushedMetalTexture();
    var grainTex = makeMicroGrainTexture();

    var matDarkMetal = new THREE.MeshStandardMaterial({
      color: 0x151924, roughness: 0.40, roughnessMap: grainTex, bumpMap: grainTex, bumpScale: 0.004,
      metalness: 0.68, envMapIntensity: 0.95
    });
    var matBrushed = new THREE.MeshStandardMaterial({
      color: 0x242b3d, map: brushedTex, roughness: 0.32, roughnessMap: brushedTex,
      metalness: 0.80, envMapIntensity: 1.05
    });
    var matChrome = new THREE.MeshStandardMaterial({
      color: 0xb6c4dc, roughness: 0.14, metalness: 0.96, envMapIntensity: 1.45
    });
    var matGlassPanel = new THREE.MeshPhysicalMaterial({
      color: 0x8cc8ff, roughness: 0.06, metalness: 0.05,
      transparent: true, opacity: 0.02, clearcoat: 1.0, clearcoatRoughness: 0.04,
      envMapIntensity: 0.8, depthWrite: false
    });
    var matGlassEdge = new THREE.MeshBasicMaterial({
      color: 0x62a8ff, transparent: true, opacity: 0.14
    });

    // 底部展示台底座 + 哑光细格台面
    var deckBase = new THREE.Mesh(new THREE.BoxGeometry(1, 0.28, 1), matDarkMetal);
    deckBase.receiveShadow = true;
    machineRoot.add(deckBase);

    var deckSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({
        map: makeFloorTexture(), roughness: 0.30, roughnessMap: grainTex,
        metalness: 0.42, envMapIntensity: 1.15
      })
    );
    deckSurface.rotation.x = -Math.PI / 2;
    deckSurface.receiveShadow = true;
    machineRoot.add(deckSurface);

    // 中心转盘装饰（增加琥珀细光环勾边）
    turntableGroup = new THREE.Group();
    turntableGroup.position.set(0, BOX_FLOOR_Y + 0.01, 0);
    var disc = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.54, 0.05, 48), matBrushed);
    disc.receiveShadow = true;
    turntableGroup.add(disc);
    var turntableRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.50, 0.016, 8, 48),
      new THREE.MeshStandardMaterial({
        color: 0xd9a441, emissive: 0xd9a441, emissiveIntensity: 0.55,
        roughness: 0.22, metalness: 0.72
      })
    );
    turntableRing.rotation.x = Math.PI / 2;
    turntableRing.position.y = 0.024;
    turntableGroup.add(turntableRing);
    var spokeGeo = new THREE.BoxGeometry(2.65, 0.035, 0.12);
    for (var ti = 0; ti < 3; ti++) {
      var sp = new THREE.Mesh(spokeGeo, matDarkMetal);
      sp.position.y = 0.02;
      sp.rotation.y = (ti * Math.PI) / 3;
      turntableGroup.add(sp);
    }
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.07, 24), matChrome);
    hub.position.y = 0.03;
    turntableGroup.add(hub);
    machineRoot.add(turntableGroup);

    // 底部前缘 5 颗作品宝石指示灯（可点击直达蛋纸卡）
    gemMeshes = [];
    var gemGeo = new THREE.SphereGeometry(0.085, 16, 12);
    for (var gi = 0; gi < WORKS.length; gi++) {
      var w = WORKS[gi];
      var gMat = new THREE.MeshPhysicalMaterial({
        color: w.shellHex, emissive: w.shellHex, emissiveIntensity: 0.55,
        roughness: 0.12, clearcoat: 1.0
      });
      var gem = new THREE.Mesh(gemGeo, gMat);
      gem.userData = { hitKind: 'gem', workId: w.id };
      machineRoot.add(gem);
      gemMeshes.push(gem);
    }

    // 深夜便利店磨砂背板 + 作品切换交叉淡出层 + 前置可碎裂磨砂玻璃面
    defaultBackTex = makeBackboardTexture();
    frostedPaneTex = makeFrostedPaneTexture();
    var backPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({
        map: defaultBackTex, roughness: 0.78, metalness: 0.05, envMapIntensity: 0.28
      })
    );
    backPlane.receiveShadow = true;
    machineRoot.add(backPlane);

    var backFadePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: defaultBackTex, transparent: true, opacity: 0, depthWrite: false
      })
    );
    backFadePlane.visible = false;
    machineRoot.add(backFadePlane);

    var frostedPane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({
        map: frostedPaneTex,
        color: 0xd9ecff,
        roughness: 0.36,
        metalness: 0.14,
        transparent: true,
        opacity: 0.21,
        depthWrite: false
      })
    );
    frostedPane.renderOrder = 4;
    machineRoot.add(frostedPane);

    backdropShards = createFrostedShardMeshes(frostedPaneTex);
    machineRoot.add(backdropShards.group);

    var rearMullionL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1, 0.07), matDarkMetal);
    var rearMullionR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1, 0.07), matDarkMetal);
    machineRoot.add(rearMullionL);
    machineRoot.add(rearMullionR);

    var rearCoveLed = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.018, 0.045),
      new THREE.MeshStandardMaterial({ color: 0x9c6824, emissive: 0xeb9f26, emissiveIntensity: 0.42 })
    );
    machineRoot.add(rearCoveLed);

    // 顶部与底部极细金属框条
    var topBeam = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), matDarkMetal);
    machineRoot.add(topBeam);

    var ledBar = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.04, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xe6f1ff, emissive: 0xaad4ff, emissiveIntensity: 1.05 })
    );
    machineRoot.add(ledBar);

    // 左右极简金属立柱与侧壁玻璃
    var leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1, 1), matBrushed);
    var rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1, 1), matBrushed);
    machineRoot.add(leftPillar);
    machineRoot.add(rightPillar);

    var leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matGlassPanel);
    leftGlass.rotation.y = Math.PI / 2;
    leftGlass.renderOrder = 20;
    machineRoot.add(leftGlass);

    var rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matGlassPanel);
    rightGlass.rotation.y = -Math.PI / 2;
    rightGlass.renderOrder = 20;
    machineRoot.add(rightGlass);

    // 保留极窄的四周前框高光细线，强化玻璃展柜边界
    var frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ visible: false }));
    machineRoot.add(frontGlass);

    var topEdge = new THREE.Mesh(new THREE.BoxGeometry(1, 0.022, 0.022), matGlassEdge);
    var botEdge = new THREE.Mesh(new THREE.BoxGeometry(1, 0.022, 0.022), matGlassEdge);
    var leftEdge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1, 0.022), matGlassEdge);
    var rightEdge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1, 0.022), matGlassEdge);
    machineRoot.add(topEdge);
    machineRoot.add(botEdge);
    machineRoot.add(leftEdge);
    machineRoot.add(rightEdge);

    chamberParts = {
      deckBase: deckBase,
      deckSurface: deckSurface,
      backPlane: backPlane,
      backFadePlane: backFadePlane,
      frostedPane: frostedPane,
      rearMullionL: rearMullionL,
      rearMullionR: rearMullionR,
      rearCoveLed: rearCoveLed,
      topBeam: topBeam,
      ledBar: ledBar,
      leftPillar: leftPillar,
      rightPillar: rightPillar,
      leftGlass: leftGlass,
      rightGlass: rightGlass,
      frontGlass: frontGlass,
      topEdge: topEdge,
      botEdge: botEdge,
      leftEdge: leftEdge,
      rightEdge: rightEdge
    };

    layoutChamberFrame();
    scene.add(machineRoot);
  }

  function layoutChamberFrame() {
    if (!chamberParts) return;
    var spanW = BOX_HALF_X * 2;
    var spanH = BOX_TOP_Y - BOX_FLOOR_Y;
    var spanD = BOX_HALF_Z * 2;
    var midY = BOX_FLOOR_Y + spanH * 0.5;

    chamberParts.deckBase.scale.set(spanW + 0.6, 1, spanD + 0.6);
    chamberParts.deckBase.position.set(0, BOX_FLOOR_Y - 0.14, 0);

    chamberParts.deckSurface.scale.set(spanW + 0.24, spanD + 0.24, 1);
    chamberParts.deckSurface.position.set(0, BOX_FLOOR_Y + 0.002, 0);

    chamberParts.backPlane.scale.set(spanW + 0.4, spanH + 0.4, 1);
    chamberParts.backPlane.position.set(0, midY, -BOX_HALF_Z - 0.14);
    chamberParts.backFadePlane.scale.set(spanW + 0.4, spanH + 0.4, 1);
    chamberParts.backFadePlane.position.set(0, midY, -BOX_HALF_Z - 0.125);
    chamberParts.frostedPane.scale.set(spanW + 0.4, spanH + 0.4, 1);
    chamberParts.frostedPane.position.set(0, midY, -BOX_HALF_Z - 0.065);
    if (backdropShards) {
      backdropShards.group.scale.set(spanW + 0.4, spanH + 0.4, 1);
      backdropShards.group.position.set(0, midY, -BOX_HALF_Z - 0.065);
    }

    chamberParts.rearMullionL.scale.set(1, spanH + 0.1, 1);
    chamberParts.rearMullionL.position.set(-BOX_HALF_X * 0.48, midY, -BOX_HALF_Z - 0.045);
    chamberParts.rearMullionR.scale.set(1, spanH + 0.1, 1);
    chamberParts.rearMullionR.position.set(BOX_HALF_X * 0.48, midY, -BOX_HALF_Z - 0.045);

    chamberParts.rearCoveLed.scale.set(spanW * 0.90, 1, 1);
    chamberParts.rearCoveLed.position.set(0, BOX_FLOOR_Y + 0.008, -BOX_HALF_Z - 0.055);

    chamberParts.topBeam.scale.set(spanW + 0.6, 1, spanD + 0.5);
    chamberParts.topBeam.position.set(0, BOX_TOP_Y + 0.18, 0);

    chamberParts.ledBar.scale.set(spanW * 0.84, 1, 1);
    chamberParts.ledBar.position.set(0, BOX_TOP_Y + 0.09, 0.25);

    chamberParts.leftPillar.scale.set(1, spanH + 0.3, spanD + 0.3);
    chamberParts.leftPillar.position.set(-BOX_HALF_X - 0.10, midY, 0);
    chamberParts.rightPillar.scale.set(1, spanH + 0.3, spanD + 0.3);
    chamberParts.rightPillar.position.set(BOX_HALF_X + 0.10, midY, 0);

    chamberParts.leftGlass.scale.set(spanD, spanH, 1);
    chamberParts.leftGlass.position.set(-BOX_HALF_X - 0.01, midY, 0);
    chamberParts.rightGlass.scale.set(spanD, spanH, 1);
    chamberParts.rightGlass.position.set(BOX_HALF_X + 0.01, midY, 0);

    chamberParts.frontGlass.scale.set(spanW, spanH, 1);
    chamberParts.frontGlass.position.set(0, midY, BOX_HALF_Z + 0.02);

    chamberParts.topEdge.scale.set(spanW, 1, 1);
    chamberParts.topEdge.position.set(0, BOX_TOP_Y, BOX_HALF_Z + 0.03);
    chamberParts.botEdge.scale.set(spanW, 1, 1);
    chamberParts.botEdge.position.set(0, BOX_FLOOR_Y + 0.01, BOX_HALF_Z + 0.03);
    chamberParts.leftEdge.scale.set(1, spanH, 1);
    chamberParts.leftEdge.position.set(-BOX_HALF_X, midY, BOX_HALF_Z + 0.03);
    chamberParts.rightEdge.scale.set(1, spanH, 1);
    chamberParts.rightEdge.position.set(BOX_HALF_X, midY, BOX_HALF_Z + 0.03);

    var gemStep = Math.min(0.56, spanW * 0.11);
    for (var gi = 0; gi < gemMeshes.length; gi++) {
      var offsetIdx = gi - (gemMeshes.length - 1) * 0.5;
      gemMeshes[gi].position.set(offsetIdx * gemStep, BOX_FLOOR_Y - 0.11, BOX_HALF_Z + 0.31);
    }
  }

  /* ---------- 共享几何体与 3D 扭蛋球构建 ---------- */
  function initSharedAssets() {
    texLoader = new THREE.TextureLoader();
    workTextures = {};
    cirnoTextures = [];
    workBackdropTextures = {};
    workSharpTextures = {};

    function refreshWorkBackdrops(workId) {
      var work = WORK_BY_ID[workId];
      if (!work) return;
      if (workBackdropTextures[workId]) workBackdropTextures[workId].dispose();
      if (workSharpTextures[workId]) workSharpTextures[workId].dispose();
      workBackdropTextures[workId] = drawShowcaseBackdrop(work, false);
      workSharpTextures[workId] = drawShowcaseBackdrop(work, true);
      if (backdropWorkId === workId && chamberParts && chamberParts.backPlane) {
        chamberParts.backPlane.material.map = dive.shatteredBg
          ? workSharpTextures[workId]
          : workBackdropTextures[workId];
        chamberParts.backPlane.material.needsUpdate = true;
      }
      needsRender = true;
      if (mounted && isReduced()) renderFrame(0);
    }

    for (var i = 0; i < WORKS.length; i++) {
      (function (w) {
        if (w.isArchive) {
          workTextures[w.id] = makeArchiveCoreTexture();
        } else if (w.preview) {
          var t = texLoader.load(w.preview, function () {
            refreshWorkBackdrops(w.id);
          });
          t.colorSpace = THREE.SRGBColorSpace;
          workTextures[w.id] = t;
        }
        if (w.cirnoAssets) {
          for (var j = 0; j < w.cirnoAssets.length; j++) {
            var ct = texLoader.load(w.cirnoAssets[j], function () {
              refreshWorkBackdrops(w.id);
            });
            ct.colorSpace = THREE.SRGBColorSpace;
            cirnoTextures.push(ct);
          }
        }
        workBackdropTextures[w.id] = drawShowcaseBackdrop(w, false);
        workSharpTextures[w.id] = drawShowcaseBackdrop(w, true);
      })(WORKS[i]);
    }

    // 全透水晶球几何（无缝整球，无塑料分界线）
    sharedGeo.crystalSphere = new THREE.SphereGeometry(1, 28, 20);
    sharedGeo.cirnoPlane = new THREE.PlaneGeometry(1.10, 1.10);
    sharedGeo.miniPlinth = new THREE.CylinderGeometry(0.45, 0.50, 0.09, 24);
    sharedGeo.miniPlinthRing = new THREE.TorusGeometry(0.46, 0.018, 8, 28);
    sharedGeo.miniPlinthRing.rotateX(Math.PI / 2);
    sharedGeo.chargeRing = new THREE.RingGeometry(1.12, 1.24, 36);

    // 副蛋迷你水晶球几何：无缝全透球 + 宝石晶核/星环/琪露诺全像立牌
    sharedGeo.debrisSphere = new THREE.SphereGeometry(1, 14, 10);
    sharedGeo.debrisCore = new THREE.IcosahedronGeometry(0.45, 0);
    sharedGeo.debrisOrbit = new THREE.TorusGeometry(0.62, 0.020, 5, 22);
    sharedGeo.cirnoDebrisCard = new THREE.PlaneGeometry(1.26, 1.26);
    sharedGeo.cirnoDebrisIce = new THREE.OctahedronGeometry(0.16, 0);
    sharedGeo.spark = new THREE.OctahedronGeometry(0.062, 0);

    var grainTex = makeMicroGrainTexture();
    sharedMat.contactShadow = new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(), transparent: true, opacity: 0.62,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
    });
    sharedGeo.shadowPlane = new THREE.PlaneGeometry(1, 1);

    sharedMat.acrylicRim = new THREE.MeshStandardMaterial({
      color: 0xc2ccd9, roughness: 0.16, metalness: 0.90, envMapIntensity: 1.3
    });
    sharedMat.dioramaDark = new THREE.MeshStandardMaterial({
      color: 0x1a2030, roughness: 0.38, metalness: 0.58, envMapIntensity: 1.0
    });
    sharedMat.dioramaCream = new THREE.MeshStandardMaterial({
      color: 0xf0e7d5, roughness: 0.34, metalness: 0.05
    });
    sharedMat.dioramaBrass = new THREE.MeshStandardMaterial({
      color: 0xd9a441, roughness: 0.22, metalness: 0.82, envMapIntensity: 1.3
    });
    sharedMat.iceOpaque = new THREE.MeshPhysicalMaterial({
      color: 0x9be6ff, emissive: 0x165e84, emissiveIntensity: 0.48,
      roughness: 0.12, metalness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.06
    });

    sharedMat.cirnoDebrisMats = [];
    for (var cm = 0; cm < cirnoTextures.length; cm++) {
      sharedMat.cirnoDebrisMats.push(new THREE.MeshStandardMaterial({
        map: cirnoTextures[cm], transparent: false, alphaTest: 0.45,
        roughness: 0.24, metalness: 0.04, side: THREE.DoubleSide
      }));
    }

    sharedMat.crystalWork = {};
    sharedMat.debrisCrystal = {};
    sharedMat.workCore = {};
    sharedMat.workBack = {};
    sharedMat.workSpark = {};
    sharedMat.workAccent = {};
    sharedMat.debrisJewel = {};
    for (var k = 0; k < WORKS.length; k++) {
      var wk = WORKS[k];
      // 主水晶球材质：光学水晶折射率 + 零彩虹膜去灰 + 清晰透亮微缩景深
      sharedMat.crystalWork[wk.id] = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transmission: 0.96,
        opacity: 1.0,
        transparent: false,
        roughness: 0.012,
        metalness: 0.0,
        ior: 1.52,
        thickness: 0.65,
        attenuationColor: new THREE.Color(wk.shellHex),
        attenuationDistance: 4.8,
        specularIntensity: 1.0,
        specularColor: new THREE.Color(0xffffff),
        clearcoat: 1.0,
        clearcoatRoughness: 0.012,
        iridescence: 0.0,
        envMapIntensity: 1.38,
        depthWrite: true
      });
      // 副水晶球材质：中心通透 + 轻量 GLSL Fresnel 边缘厚实感与主题光晕（零额外折射开销）
      sharedMat.debrisCrystal[wk.id] = new THREE.MeshStandardMaterial({
        color: 0x060b16,
        emissive: wk.shellHex,
        emissiveIntensity: 0.06,
        transparent: true,
        opacity: 0.24,
        roughness: 0.025,
        metalness: 0.12,
        envMapIntensity: 2.35,
        depthWrite: false
      });
      sharedMat.debrisCrystal[wk.id].customProgramCacheKey = function () {
        return 'wb-debris-fresnel-v1';
      };
      sharedMat.debrisCrystal[wk.id].onBeforeCompile = function (shader) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          'float wbNdotV = abs(dot(normalize(normal), normalize(vViewPosition)));\n' +
          'float wbFresnel = pow(clamp(1.0 - wbNdotV, 0.0, 1.0), 2.1);\n' +
          'diffuseColor.a = mix(0.11, 0.90, wbFresnel);\n' +
          'outgoingLight += emissive * (wbFresnel * 7.5);\n' +
          '#include <opaque_fragment>'
        );
      };
      sharedMat.workBack[wk.id] = new THREE.MeshStandardMaterial({
        map: makeCoinBackTexture(wk), roughness: 0.28, metalness: 0.22
      });
      sharedMat.workSpark[wk.id] = new THREE.MeshBasicMaterial({
        color: new THREE.Color(wk.shellHex).multiplyScalar(2.2),
        transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
      });
      sharedMat.workAccent[wk.id] = new THREE.MeshStandardMaterial({
        color: wk.shellHex, emissive: wk.shellHex, emissiveIntensity: 0.95,
        roughness: 0.20, metalness: 0.15
      });
      sharedMat.debrisJewel[wk.id] = new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: wk.shellHex, emissiveIntensity: 1.05,
        roughness: 0.14, metalness: 0.35, flatShading: true
      });
      if (wk.id === 'cirno') {
        // 设为不透明 alphaTest 裁剪，让琪露诺立体立牌穿透水晶球清晰折射
        sharedMat.workCore[wk.id] = new THREE.MeshStandardMaterial({
          map: workTextures[wk.id], transparent: false, alphaTest: 0.45,
          roughness: 0.26, metalness: 0.04, side: THREE.FrontSide
        });
      } else {
        sharedMat.workCore[wk.id] = new THREE.MeshStandardMaterial({
          map: workTextures[wk.id], emissiveMap: workTextures[wk.id],
          emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.44,
          roughness: 0.24, metalness: 0.05, side: THREE.DoubleSide
        });
      }
    }
  }

  function addCorePart(parent, geo, mat, px, py, pz, rx, ry, rz) {
    var mesh = new THREE.Mesh(geo, mat);
    if (px !== undefined) mesh.position.set(px, py || 0, pz || 0);
    if (rx !== undefined) mesh.rotation.set(rx, ry || 0, rz || 0);
    mesh.renderOrder = 2;
    parent.add(mesh);
    return mesh;
  }

  var CORE_BUILDERS = {
    midnight: function (coreGroup, work) {
      // 深夜便利店水晶球：悬浮便利店柜台 + 背光屏幕 + 琥珀招牌 + 冷柜饮品
      var accent = sharedMat.workAccent[work.id];
      addCorePart(coreGroup, sharedGeo.miniPlinth, sharedMat.dioramaDark, 0, -0.34, 0);
      addCorePart(coreGroup, sharedGeo.miniPlinthRing, accent, 0, -0.29, 0);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.64, 0.40, 0.28), sharedMat.dioramaDark, 0, -0.09, -0.06);
      addCorePart(coreGroup, new THREE.PlaneGeometry(0.52, 0.30), sharedMat.workCore[work.id], 0, -0.09, 0.086);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.68, 0.09, 0.32), accent, 0, 0.15, -0.05);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.56, 0.07, 0.14), sharedMat.dioramaCream, 0, -0.25, 0.18);
      var bottleGeo = new THREE.CylinderGeometry(0.038, 0.042, 0.13, 10);
      addCorePart(coreGroup, bottleGeo, sharedMat.dioramaBrass, -0.16, -0.16, 0.19);
      addCorePart(coreGroup, bottleGeo, accent, -0.04, -0.15, 0.21);
      addCorePart(coreGroup, bottleGeo, sharedMat.iceOpaque, 0.10, -0.16, 0.19);
    },
    rainy: function (coreGroup, work) {
      // 雨夜街角水晶球：悬浮街角小亭 + 青蓝雨棚 + 暖光路灯 + 自动贩卖机
      var accent = sharedMat.workAccent[work.id];
      var warmBulb = sharedMat.workAccent.midnight;
      addCorePart(coreGroup, sharedGeo.miniPlinth, sharedMat.dioramaDark, 0, -0.34, 0);
      addCorePart(coreGroup, sharedGeo.miniPlinthRing, accent, 0, -0.29, 0);
      var shop = new THREE.Group();
      shop.position.set(-0.08, -0.09, -0.04);
      shop.rotation.y = 0.22;
      addCorePart(shop, new THREE.BoxGeometry(0.46, 0.42, 0.30), sharedMat.dioramaDark, 0, 0, 0);
      addCorePart(shop, new THREE.PlaneGeometry(0.40, 0.28), sharedMat.workCore[work.id], 0, 0.01, 0.155);
      addCorePart(shop, new THREE.BoxGeometry(0.52, 0.055, 0.22), accent, 0, 0.21, 0.12, 0.34, 0, 0);
      coreGroup.add(shop);
      addCorePart(coreGroup, new THREE.CylinderGeometry(0.022, 0.028, 0.54, 10), sharedMat.acrylicRim, 0.26, -0.05, 0.10);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.10, 0.026, 0.03), sharedMat.acrylicRim, 0.22, 0.22, 0.10);
      addCorePart(coreGroup, new THREE.SphereGeometry(0.068, 12, 10), warmBulb, 0.17, 0.18, 0.10);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.14, 0.25, 0.12), sharedMat.dioramaDark, 0.25, -0.16, -0.14);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.10, 0.08, 0.02), accent, 0.25, -0.11, -0.075);
    },
    galaxy: function (coreGroup, work) {
      // 星系浏览器水晶球：悬浮太阳系微缩星轨 + 暖阳恒星 + 多色行星 + 带环土星
      var accent = sharedMat.workAccent[work.id];
      var sys = new THREE.Group();
      sys.position.set(0, -0.01, 0);
      sys.rotation.set(0.32, 0.15, -0.14);

      var sunMat = new THREE.MeshStandardMaterial({
        color: 0xffe484, emissive: 0xffb32c, emissiveIntensity: 1.35, roughness: 0.22
      });
      addCorePart(sys, new THREE.SphereGeometry(0.155, 18, 14), sunMat, 0, 0, 0);

      var orbitRadii = [0.27, 0.40, 0.54, 0.67];
      for (var oi = 0; oi < orbitRadii.length; oi++) {
        var oRing = new THREE.Mesh(
          new THREE.TorusGeometry(orbitRadii[oi], 0.0085, 6, 40),
          oi % 2 === 0 ? sharedMat.dioramaBrass : accent
        );
        oRing.rotation.x = Math.PI / 2;
        oRing.renderOrder = 2;
        sys.add(oRing);
      }

      // 内轨暖红行星 + 中轨蔚蓝地球 + 远轨青蓝行星 + 上方带星环土星
      addCorePart(sys, new THREE.SphereGeometry(0.044, 12, 10), sharedMat.workAccent.archive, 0.22, 0, 0.16);
      addCorePart(sys, new THREE.SphereGeometry(0.056, 12, 10), sharedMat.workAccent.rainy, -0.31, 0, 0.25);
      addCorePart(sys, new THREE.SphereGeometry(0.052, 12, 10), sharedMat.workAccent.cirno, 0.42, 0, -0.34);
      addCorePart(sys, new THREE.SphereGeometry(0.040, 10, 8), accent, 0.18, 0, -0.51);

      var saturn = new THREE.Group();
      saturn.position.set(-0.24, 0.16, -0.58);
      saturn.rotation.set(0.42, 0.2, -0.25);
      addCorePart(saturn, new THREE.SphereGeometry(0.072, 14, 10), sharedMat.iceOpaque, 0, 0, 0);
      addCorePart(saturn, new THREE.TorusGeometry(0.125, 0.015, 6, 28), sharedMat.dioramaCream, 0, 0, 0, Math.PI / 2, 0, 0);
      sys.add(saturn);

      coreGroup.add(sys);
    },
    cirno: function (coreGroup, work) {
      // Cirno ⑨ 水晶球：全景无遮挡立牌站在悬浮六角冰晶台座与冰棱群之上
      var accent = sharedMat.workAccent[work.id];
      addCorePart(coreGroup, new THREE.CylinderGeometry(0.42, 0.48, 0.10, 6), sharedMat.iceOpaque, 0, -0.44, 0);
      addCorePart(coreGroup, sharedGeo.miniPlinthRing, accent, 0, -0.39, 0);
      var spikeGeo = new THREE.ConeGeometry(0.068, 0.22, 5);
      addCorePart(coreGroup, spikeGeo, sharedMat.iceOpaque, -0.34, -0.32, 0.12, 0.18, 0, 0.38);
      addCorePart(coreGroup, spikeGeo, sharedMat.iceOpaque, 0.34, -0.32, 0.10, 0.15, 0, -0.36);
      addCorePart(coreGroup, spikeGeo, sharedMat.iceOpaque, -0.25, -0.31, -0.18, -0.22, 0, 0.28);
      addCorePart(coreGroup, spikeGeo, sharedMat.iceOpaque, 0.27, -0.31, -0.16, -0.20, 0, -0.28);
      addCorePart(coreGroup, sharedGeo.cirnoPlane, sharedMat.workCore[work.id], 0, 0.06, 0.018);
      addCorePart(coreGroup, sharedGeo.cirnoPlane, sharedMat.workCore[work.id], 0, 0.06, -0.018, 0, Math.PI, 0);
    },
    archive: function (coreGroup, work) {
      // 练习存档水晶球：悬浮阶梯档案匣 + 错层彩色索引板
      var accent = sharedMat.workAccent[work.id];
      addCorePart(coreGroup, sharedGeo.miniPlinth, sharedMat.dioramaDark, 0, -0.34, 0);
      addCorePart(coreGroup, sharedGeo.miniPlinthRing, accent, 0, -0.29, 0);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.60, 0.12, 0.44), sharedMat.dioramaDark, 0, -0.24, 0);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.50, 0.38, 0.045), sharedMat.workAccent.galaxy, -0.02, -0.02, -0.11, -0.14, 0, 0);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.52, 0.36, 0.045), sharedMat.workAccent.rainy, 0.02, -0.06, -0.01, -0.09, 0, 0);
      addCorePart(coreGroup, new THREE.BoxGeometry(0.52, 0.34, 0.048), [
        sharedMat.dioramaCream, sharedMat.dioramaCream, sharedMat.dioramaCream, sharedMat.dioramaCream,
        sharedMat.workCore[work.id], sharedMat.workBack[work.id]
      ], 0, -0.10, 0.10, -0.04, 0, 0);
    }
  };

  function createMasterMesh(work) {
    var root = new THREE.Group();
    var shellGroup = new THREE.Group();

    var crystal = new THREE.Mesh(sharedGeo.crystalSphere, sharedMat.crystalWork[work.id]);
    crystal.castShadow = true;
    crystal.renderOrder = 6;
    shellGroup.add(crystal);

    root.add(shellGroup);

    var coreGroup = new THREE.Group();
    var builder = CORE_BUILDERS[work.id] || CORE_BUILDERS.midnight;
    builder(coreGroup, work);
    root.add(coreGroup);

    var ringMat = new THREE.MeshBasicMaterial({
      color: work.shellHex, transparent: true, opacity: 0,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
    });
    var ringMesh = new THREE.Mesh(sharedGeo.chargeRing, ringMat);
    ringMesh.renderOrder = 10;
    root.add(ringMesh);

    // 地面接触影（锚定在展台地板上，随球离地高度自动衰减）
    var shadowMat = sharedMat.contactShadow.clone();
    var shadowMesh = new THREE.Mesh(sharedGeo.shadowPlane, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, BOX_FLOOR_Y + 0.008, 0);
    shadowMesh.renderOrder = 1;
    machineRoot.add(shadowMesh);

    return { root: root, shellGroup: shellGroup, coreGroup: coreGroup, ringMesh: ringMesh, ringMat: ringMat, shadowMesh: shadowMesh, shadowMat: shadowMat };
  }

  function createDebrisMesh(work) {
    var root = new THREE.Group();
    var shellGroup = new THREE.Group();

    var orb = new THREE.Mesh(sharedGeo.debrisSphere, sharedMat.debrisCrystal[work.id]);
    orb.renderOrder = 7;
    shellGroup.add(orb);

    if (work.id === 'cirno' && sharedMat.cirnoDebrisMats && sharedMat.cirnoDebrisMats.length) {
      // Cirno 副水晶球：无缝透明迷你水晶球内封装 6 款琪露诺立体吊坠与冰晶碎片
      var mat = sharedMat.cirnoDebrisMats[Math.floor(Math.random() * sharedMat.cirnoDebrisMats.length)];
      addCorePart(shellGroup, sharedGeo.cirnoDebrisCard, mat, 0, 0.04, 0);
      addCorePart(shellGroup, sharedGeo.cirnoDebrisIce, sharedMat.iceOpaque, 0, -0.58, 0);
    } else {
      // 其余主题副水晶球：悬浮折面发光晶核 + 精细星轨环
      var orbit = new THREE.Mesh(sharedGeo.debrisOrbit, sharedMat.workAccent[work.id]);
      orbit.rotation.set(0.62, 0.30, 0.42);
      orbit.renderOrder = 2;
      shellGroup.add(orbit);

      var core = new THREE.Mesh(sharedGeo.debrisCore, sharedMat.debrisJewel[work.id]);
      core.rotation.set(0.4, 0.5, 0.2);
      core.renderOrder = 2;
      shellGroup.add(core);
    }

    root.add(shellGroup);

    var ringMat = new THREE.MeshBasicMaterial({
      color: work.shellHex, transparent: true, opacity: 0,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
    });
    var ringMesh = new THREE.Mesh(sharedGeo.chargeRing, ringMat);
    ringMesh.renderOrder = 10;
    root.add(ringMesh);

    return { root: root, shellGroup: shellGroup, coreGroup: null, ringMesh: ringMesh, ringMat: ringMat };
  }

  /* ---------- 物理体生成与 3D 碰撞引擎 ---------- */
  function wakeBody(b) { if (!b) return; b.asleep = false; b.stillTime = 0; b.motion = 0.25; needsRender = true; }
  function wakeAround(cx, cy, cz, radius) {
    var r2 = radius * radius;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i], dx = b.x - cx, dy = b.y - cy, dz = b.z - cz;
      if (dx * dx + dy * dy + dz * dz <= r2) wakeBody(b);
    }
  }
  function wakeAll() { for (var i = 0; i < bodies.length; i++) wakeBody(bodies[i]); }

  function removeBodyAt(idx) {
    var b = bodies[idx];
    if (!b) return;
    if (b.mesh && b.mesh.root && machineRoot) machineRoot.remove(b.mesh.root);
    if (b.mesh && b.mesh.shadowMesh && machineRoot) machineRoot.remove(b.mesh.shadowMesh);
    if (labelPool[b.uid]) {
      labelPool[b.uid].el.remove();
      delete labelPool[b.uid];
    }
    bodies.splice(idx, 1);
    shadowDirty = true;
  }

  function enforceDebrisLimit() {
    var cap = maxDebris(), dc = 0;
    for (var i = 0; i < bodies.length; i++) if (!bodies[i].isMaster) dc++;
    while (dc > cap) {
      var idx = -1;
      for (var j = 0; j < bodies.length; j++) {
        if (!bodies[j].isMaster && bodies[j] !== drag.body) { idx = j; break; }
      }
      if (idx === -1) break;
      removeBodyAt(idx);
      dc--;
    }
  }

  function applyScale(b, newScale) {
    b.scale = newScale;
    b.r = b.baseR * newScale;
    var factor = b.isMaster ? 1.8 : 1.0;
    b.mass = b.r * b.r * b.r * factor;
    b.invMass = 1 / b.mass;
  }

  function spawnMasterBall(workId, x, y, z, vx, vy, vz) {
    var work = WORK_BY_ID[workId];
    if (!work || !machineRoot) return null;
    for (var i = 0; i < bodies.length; i++) {
      if (bodies[i].isMaster && bodies[i].workId === workId) return bodies[i];
    }
    var m = createMasterMesh(work);
    m.root.position.set(x, y, z);
    m.root.scale.setScalar(MASTER_R * 0.2);
    machineRoot.add(m.root);

    var mass = MASTER_R * MASTER_R * MASTER_R * 1.8;
    var b = {
      uid: nextUid++, isMaster: true, workId: workId, work: work, mesh: m,
      x: x, y: y, z: z, prevX: x, prevY: y, prevZ: z,
      vx: vx || 0, vy: vy || 0, vz: vz || 0,
      wx: (Math.random() - 0.5) * 1.6, wy: (Math.random() - 0.5) * 1.2, wz: (Math.random() - 0.5) * 1.6,
      ang: 0, prevAng: 0,
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(
        (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.45, (Math.random() - 0.5) * 0.35
      )),
      swayZ: 0, swayZVel: 0, swayX: 0, swayXVel: 0,
      baseR: MASTER_R, r: MASTER_R, scale: 1, baseScale: 1,
      mass: mass, invMass: 1 / mass, restitution: 0.34,
      asleep: false, supported: false, stillTime: 0, motion: 0.3, charge: 0, spawnPop: 0.01
    };
    bodies.push(b);

    if (labelsEl) {
      var tag = document.createElement('span');
      tag.className = 'cap-3d-tag';
      tag.textContent = work.shortTitle;
      tag.style.setProperty('--tag-c', work.color);
      labelsEl.appendChild(tag);
      labelPool[b.uid] = { el: tag, lastTf: '', lastSel: '' };
    }
    return b;
  }

  function spawnDebris(workId, x, y, z, vx, vy, vz, scale) {
    var work = WORK_BY_ID[workId] || WORKS[0];
    if (!machineRoot) return null;
    var sc = scale || (0.70 + Math.random() * 0.36);
    var r = Math.max(0.13, DEBRIS_BASE_R * sc);
    var m = createDebrisMesh(work);
    m.root.position.set(x, y, z);
    m.root.scale.setScalar(r * 0.25);
    machineRoot.add(m.root);

    var mass = r * r * r;
    var b = {
      uid: nextUid++, isMaster: false, workId: workId, work: work, mesh: m,
      x: x, y: y, z: z, prevX: x, prevY: y, prevZ: z,
      vx: vx || 0, vy: vy || 0, vz: vz || 0,
      wx: (Math.random() - 0.5) * 5, wy: (Math.random() - 0.5) * 5, wz: (Math.random() - 0.5) * 5,
      ang: 0, prevAng: 0,
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)),
      swayZ: 0, swayZVel: 0, swayX: 0, swayXVel: 0,
      baseR: DEBRIS_BASE_R, r: r, scale: sc, baseScale: sc,
      mass: mass, invMass: 1 / mass, restitution: 0.30,
      asleep: false, supported: false, stillTime: 0, motion: 0.3, charge: 0, spawnPop: 0.01
    };
    bodies.push(b);
    enforceDebrisLimit();
    return b;
  }

  function emitSparks(x, y, z, count, workId) {
    if (isReduced() || !machineRoot) return;
    var mat = sharedMat.workSpark[workId] || sharedMat.workSpark.midnight;
    for (var i = 0; i < count; i++) {
      var mesh = new THREE.Mesh(sharedGeo.spark, mat);
      mesh.position.set(x, y, z);
      machineRoot.add(mesh);
      var a = Math.random() * Math.PI * 2;
      var elev = (Math.random() - 0.25) * Math.PI * 0.7;
      var sp = 2.0 + Math.random() * 4.2;
      sparks.push({
        mesh: mesh,
        vx: Math.cos(a) * Math.cos(elev) * sp,
        vy: Math.sin(elev) * sp + 1.8,
        vz: Math.sin(a) * Math.cos(elev) * sp,
        life: 0.42 + Math.random() * 0.36,
        maxLife: 0.78
      });
    }
    while (sparks.length > 72) {
      var old = sparks.shift();
      machineRoot.remove(old.mesh);
    }
  }

  function applyRadialBlast(cx, cy, cz, blastR, maxImpulse, skipBody) {
    wakeAround(cx, cy, cz, blastR * 1.25);
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (b === skipBody) continue;
      var dx = b.x - cx, dy = b.y - cy, dz = b.z - cz;
      var d = Math.hypot(dx, dy, dz);
      if (d > 0.001 && d < blastR) {
        var f = 1 - d / blastR, imp = maxImpulse * f;
        b.vx += (dx / d) * imp;
        b.vy += (dy / d) * imp + imp * 0.45;
        b.vz += (dz / d) * imp;
        b.wx += (Math.random() - 0.5) * 6 * f;
        b.wz += (Math.random() - 0.5) * 6 * f;
        wakeBody(b);
      }
    }
  }

  function triggerShortSplash(target) {
    burstCount++;
    updateCounterTex();
    wakeBody(target);
    wakeAround(target.x, target.y, target.z, target.r * 3.8);

    target.vy = Math.max(target.vy, 2.3);
    target.vx += (Math.random() - 0.5) * 1.1;
    target.vz += (Math.random() - 0.5) * 0.8;
    target.wx += (Math.random() - 0.5) * 4;
    target.wz += (Math.random() - 0.5) * 4;

    var count = target.isMaster ? (3 + (Math.random() < 0.5 ? 1 : 0)) : (2 + (Math.random() < 0.5 ? 1 : 0));
    for (var i = 0; i < count; i++) {
      var ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      var sp = 2.2 + Math.random() * 2.1;
      var sc = target.isMaster
        ? (0.64 + Math.random() * 0.24)
        : Math.max(0.52, target.scale * (0.68 + Math.random() * 0.16));
      var ox = Math.max(-BOX_HALF_X + 0.3, Math.min(BOX_HALF_X - 0.3, target.x + Math.cos(ang) * target.r * 0.55));
      var oy = Math.min(BOX_TOP_Y - 0.3, target.y + target.r * 0.45);
      var oz = Math.max(-BOX_HALF_Z + 0.3, Math.min(BOX_HALF_Z - 0.3, target.z + Math.sin(ang) * target.r * 0.45));
      spawnDebris(target.workId, ox, oy, oz, Math.cos(ang) * sp, 2.5 + Math.random() * 1.9, Math.sin(ang) * sp * 0.7, sc);
    }

    applyRadialBlast(target.x, target.y, target.z, target.r * 3.4, 2.6, target);
    emitSparks(target.x, target.y, target.z, target.isMaster ? 12 : 7, target.workId);
    playPopSound(target.isMaster);
  }

  function explodeBody(target, opts) {
    var idx = bodies.indexOf(target);
    if (idx === -1) return;

    var cx = target.x, cy = target.y, cz = target.z;
    var wasMaster = target.isMaster;
    var workId = target.workId;
    var baseR = target.r;
    var noRespawn = !!(opts && opts.noRespawn);
    var diveBurst = !!(opts && opts.diveBurst);

    removeBodyAt(idx);
    burstCount++;
    updateCounterTex();

    var count = wasMaster ? (5 + (Math.random() < 0.5 ? 1 : 0)) : (4 + (Math.random() < 0.5 ? 1 : 0));
    var scalePool = wasMaster
      ? [0.56, 0.72, 0.90, 1.10, 1.28, 0.66]
      : [0.54, 0.70, 0.88, 1.08, 1.24];

    for (var i = 0; i < count; i++) {
      var a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      var sp = (diveBurst ? 4.2 : 2.6) + Math.random() * 2.8;
      var sc = scalePool[i % scalePool.length] * (0.94 + Math.random() * 0.12);
      var ox = Math.max(-BOX_HALF_X + 0.3, Math.min(BOX_HALF_X - 0.3, cx + Math.cos(a) * 0.25));
      var oy = Math.max(BOX_FLOOR_Y + 0.3, Math.min(BOX_TOP_Y - 0.3, cy + 0.12));
      var oz = Math.max(-BOX_HALF_Z + 0.3, Math.min(BOX_HALF_Z - 0.3, cz + Math.sin(a) * 0.22));
      spawnDebris(workId, ox, oy, oz, Math.cos(a) * sp, (diveBurst ? 3.8 : 2.4) + Math.random() * 2.5, Math.sin(a) * sp * 0.75, sc);
    }

    applyRadialBlast(cx, cy, cz, baseR * (diveBurst ? 6.0 : 4.5), diveBurst ? 6.8 : 4.5, null);
    emitSparks(cx, cy, cz, diveBurst ? 30 : (wasMaster ? 22 : 14), workId);
    playShatterSound(wasMaster);

    if (wasMaster && !noRespawn) scheduleRespawn(workId);
  }

  function scheduleRespawn(workId) {
    pendingRespawns[workId] = Date.now() + RESPAWN_DELAY;
    var timer = setTimeout(function () {
      delete pendingRespawns[workId];
      if (!mounted) return;
      var rx = (Math.random() - 0.5) * (BOX_HALF_X * 1.4);
      var rz = (Math.random() - 0.5) * (BOX_HALF_Z * 0.7);
      var ry = isReduced() ? (BOX_FLOOR_Y + MASTER_R) : (BOX_TOP_Y - MASTER_R * 0.5);
      var nb = spawnMasterBall(workId, rx, ry, rz, (Math.random() - 0.5) * 0.8, isReduced() ? 0 : -1.2, (Math.random() - 0.5) * 0.6);
      if (nb) {
        emitSparks(nb.x, nb.y, nb.z, 10, workId);
        wakeAll();
      }
      if (isReduced()) renderFrame(0);
    }, RESPAWN_DELAY);
    respawnTimers.push(timer);
  }

  function clearRespawnTimers() {
    for (var i = 0; i < respawnTimers.length; i++) clearTimeout(respawnTimers[i]);
    respawnTimers.length = 0;
    pendingRespawns = {};
  }

  /* ---------- 真 3D 球体刚体碰撞求解（6 轮迭代松弛 + 位移 EMA 休眠） ---------- */
  function resolvePair3D(a, b, doPos) {
    if (a.asleep && b.asleep) return;
    var dragA = drag.mode === 'body' && drag.body === a;
    var dragB = drag.mode === 'body' && drag.body === b;
    var invA = (dragA || a.asleep) ? 0 : a.invMass;
    var invB = (dragB || b.asleep) ? 0 : b.invMass;
    var invSum = invA + invB;
    if (invSum === 0) return;

    var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    var minDist = a.r + b.r;
    var distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= minDist * minDist) return;

    var dist = Math.sqrt(distSq);
    var nx, ny, nz;
    if (dist < 0.0001) { nx = 0; ny = 1; nz = 0; dist = 0.0001; }
    else { nx = dx / dist; ny = dy / dist; nz = dz / dist; }

    var overlap = minDist - dist;
    var slop = 0.012;

    if (ny > 0.25) b.supported = true;
    else if (ny < -0.25) a.supported = true;

    var rvx = b.vx - a.vx, rvy = b.vy - a.vy, rvz = b.vz - a.vz;
    var vn = rvx * nx + rvy * ny + rvz * nz;

    if (overlap > 0.045 || vn < -1.15) {
      if (a.asleep) wakeBody(a);
      if (b.asleep) wakeBody(b);
    }
    if (vn < -1.25 && !doPos) playPlasticClack(-vn);

    if (doPos && overlap > slop) {
      var corr = Math.min((overlap - slop) * 0.45, 0.09) / invSum;
      if (!dragA) { a.x -= nx * corr * invA; a.y -= ny * corr * invA; a.z -= nz * corr * invA; }
      if (!dragB) { b.x += nx * corr * invB; b.y += ny * corr * invB; b.z += nz * corr * invB; }
    }

    if (vn < 0) {
      var e = Math.abs(vn) < 1.35 ? 0 : Math.min(a.restitution, b.restitution);
      var jn = -(1 + e) * vn / invSum;
      if (!dragA) { a.vx -= nx * jn * invA; a.vy -= ny * jn * invA; a.vz -= nz * jn * invA; }
      if (!dragB) { b.vx += nx * jn * invB; b.vy += ny * jn * invB; b.vz += nz * jn * invB; }

      var tx = rvx - vn * nx, ty = rvy - vn * ny, tz = rvz - vn * nz;
      var tLen = Math.hypot(tx, ty, tz);
      if (tLen > 0.001) {
        tx /= tLen; ty /= tLen; tz /= tLen;
        var jt = Math.min(jn * 0.28, tLen / invSum * 0.35);
        if (!dragA) {
          a.vx += tx * jt * invA; a.vy += ty * jt * invA; a.vz += tz * jt * invA;
          a.wz += (ny * tx - nx * ty) * jt * invA * 1.1;
          a.wx += (nz * ty - ny * tz) * jt * invA * 1.1;
        }
        if (!dragB) {
          b.vx -= tx * jt * invB; b.vy -= ty * jt * invB; b.vz -= tz * jt * invB;
          b.wz -= (ny * tx - nx * ty) * jt * invB * 1.1;
          b.wx -= (nz * ty - ny * tz) * jt * invB * 1.1;
        }
      }
      if (Math.abs(vn) < 0.45) {
        a.wx *= 0.90; a.wy *= 0.90; a.wz *= 0.90;
        b.wx *= 0.90; b.wy *= 0.90; b.wz *= 0.90;
      }
    }
  }

  var tmpAxis = null, tmpDQ = null;
  function stepPhysics(dt) {
    if (!tmpAxis) { tmpAxis = new THREE.Vector3(); tmpDQ = new THREE.Quaternion(); }
    var subDt = dt / SUBSTEPS;

    for (var p0 = 0; p0 < bodies.length; p0++) {
      var bp = bodies[p0];
      bp.prevX = bp.x; bp.prevY = bp.y; bp.prevZ = bp.z;
      bp.prevAng = bp.ang;
    }

    for (var step = 0; step < SUBSTEPS; step++) {
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        b.supported = false;
        if ((drag.mode === 'body' && drag.body === b) || b.asleep) continue;

        b.vy -= GRAVITY * subDt;
        var damp = Math.pow(AIR_DAMP, subDt * 60);
        b.vx *= damp; b.vy *= damp; b.vz *= damp;
        var adamp = Math.pow(ANG_DAMP, subDt * 60);
        b.wx *= adamp; b.wy *= adamp; b.wz *= adamp;

        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.z += b.vz * subDt;

        var wMag = Math.hypot(b.wx, b.wy, b.wz);
        if (wMag > 0.0005) {
          var dTheta = wMag * subDt;
          b.ang += dTheta;
          tmpAxis.set(b.wx / wMag, b.wy / wMag, b.wz / wMag);
          tmpDQ.setFromAxisAngle(tmpAxis, dTheta);
          b.quat.premultiply(tmpDQ).normalize();
        }
      }

      for (var iter = 0; iter < SOLVER_ITERS; iter++) {
        var doPos = (iter < 4);
        var n = bodies.length;
        for (var a = 0; a < n; a++) {
          for (var c = a + 1; c < n; c++) {
            resolvePair3D(bodies[a], bodies[c], doPos);
          }
        }

        for (var k = 0; k < n; k++) {
          var bd = bodies[k];
          if ((drag.mode === 'body' && drag.body === bd) || bd.asleep) continue;

          if (bd.y - bd.r <= BOX_FLOOR_Y + 0.005) {
            bd.supported = true;
            var pen = BOX_FLOOR_Y - (bd.y - bd.r);
            if (pen > 0) bd.y += pen * 0.68;
            if (bd.vy < 0) {
              if (-bd.vy > 1.8 && iter === 0) playPlasticClack(-bd.vy);
              var ef = -bd.vy < 1.35 ? 0 : bd.restitution;
              bd.vy = -bd.vy * ef;
              var twz = -bd.vx / Math.max(0.12, bd.r);
              var twx = bd.vz / Math.max(0.12, bd.r);
              bd.wz += (twz - bd.wz) * Math.min(0.45, 14 * subDt);
              bd.wx += (twx - bd.wx) * Math.min(0.45, 14 * subDt);
              bd.vx *= (1 - Math.min(0.32, 8.5 * subDt));
              bd.vz *= (1 - Math.min(0.32, 8.5 * subDt));
              if (Math.hypot(bd.vx, bd.vz) < 0.14) { bd.vx *= 0.65; bd.vz *= 0.65; bd.wx *= 0.75; bd.wz *= 0.75; }
            }
          }
          if (bd.y + bd.r > BOX_TOP_Y) {
            bd.y -= (bd.y + bd.r - BOX_TOP_Y) * 0.8;
            if (bd.vy > 0) bd.vy = -bd.vy * 0.25;
          }
          if (bd.x - bd.r < -BOX_HALF_X) {
            bd.x += (-BOX_HALF_X - (bd.x - bd.r)) * 0.82;
            if (bd.vx < 0) { if (-bd.vx > 1.6 && iter === 0) playPlasticClack(-bd.vx); bd.vx = -bd.vx * bd.restitution; }
          }
          if (bd.x + bd.r > BOX_HALF_X) {
            bd.x -= (bd.x + bd.r - BOX_HALF_X) * 0.82;
            if (bd.vx > 0) { if (bd.vx > 1.6 && iter === 0) playPlasticClack(bd.vx); bd.vx = -bd.vx * bd.restitution; }
          }
          if (bd.z - bd.r < -BOX_HALF_Z) {
            bd.z += (-BOX_HALF_Z - (bd.z - bd.r)) * 0.82;
            if (bd.vz < 0) bd.vz = -bd.vz * bd.restitution;
          }
          if (bd.z + bd.r > BOX_HALF_Z) {
            bd.z -= (bd.z + bd.r - BOX_HALF_Z) * 0.82;
            if (bd.vz > 0) bd.vz = -bd.vz * bd.restitution;
          }
        }
      }
    }

    for (var si = 0; si < bodies.length; si++) {
      var sb = bodies[si];
      if (sb.spawnPop < 1) sb.spawnPop = Math.min(1, sb.spawnPop + dt * 5.2);

      if (sb.isMaster) {
        var driveZ = Math.max(-0.42, Math.min(0.42, -sb.vx * 0.08));
        var driveX = Math.max(-0.32, Math.min(0.32, sb.vz * 0.08));
        sb.swayZVel += ((-sb.swayZ + driveZ) * 28 - sb.swayZVel * 6.5) * dt;
        sb.swayZ += sb.swayZVel * dt;
        sb.swayXVel += ((-sb.swayX + driveX) * 28 - sb.swayXVel * 6.5) * dt;
        sb.swayX += sb.swayXVel * dt;
      }

      if ((drag.mode === 'body' && drag.body === sb) || sb.asleep) continue;
      var frameMove = Math.hypot(sb.x - sb.prevX, sb.y - sb.prevY, sb.z - sb.prevZ) + Math.abs(sb.ang - sb.prevAng) * sb.r;
      sb.motion = sb.motion * 0.78 + frameMove * 0.22;
      var spdSq = sb.vx * sb.vx + sb.vy * sb.vy + sb.vz * sb.vz;
      var angSpd = Math.hypot(sb.wx, sb.wy, sb.wz) * sb.r;
      if (sb.supported && ((spdSq < 0.85 && angSpd < 0.88) || sb.motion < 0.032)) {
        sb.stillTime += dt;
        sb.vx *= 0.42; sb.vy *= 0.42; sb.vz *= 0.42;
        sb.wx *= 0.40; sb.wy *= 0.40; sb.wz *= 0.40;
        if (sb.stillTime >= 0.20) {
          sb.asleep = true;
          sb.vx = sb.vy = sb.vz = 0;
          sb.wx = sb.wy = sb.wz = 0;
          sb.motion = 0;
        }
      } else {
        sb.stillTime = Math.max(0, sb.stillTime - dt * 2);
      }
    }
  }

  /* ---------- 上区蛋纸介绍卡 ---------- */
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function updateGemHighlights() {
    needsRender = true;
    for (var i = 0; i < gemMeshes.length; i++) {
      var gm = gemMeshes[i];
      var active = gm.userData.workId === selectedWorkId;
      gm.material.emissiveIntensity = active ? 1.8 : 0.42;
      gm.scale.setScalar(active ? 1.28 : 1.0);
    }
  }

  function setBackdropWork(workId, instant) {
    var nextId = (workId && WORK_BY_ID[workId]) ? workId : null;
    if (nextId === backdropWorkId && !(instant && backdropFade > 0)) return;
    var targetTex = nextId ? (workBackdropTextures[nextId] || defaultBackTex) : defaultBackTex;
    if (chamberParts && chamberParts.backPlane && targetTex) {
      if (!instant && !isReduced() && chamberParts.backFadePlane && chamberParts.backPlane.material.map) {
        chamberParts.backFadePlane.material.map = chamberParts.backPlane.material.map;
        chamberParts.backFadePlane.material.opacity = 1;
        chamberParts.backFadePlane.material.needsUpdate = true;
        chamberParts.backFadePlane.visible = true;
        backdropFade = 1;
      } else {
        backdropFade = 0;
        if (chamberParts.backFadePlane) {
          chamberParts.backFadePlane.material.opacity = 0;
          chamberParts.backFadePlane.visible = false;
        }
      }
      chamberParts.backPlane.material.map = targetTex;
      chamberParts.backPlane.material.needsUpdate = true;
    }
    backdropWorkId = nextId;
    needsRender = true;
  }

  function shatterBackdropPane(work) {
    if (dive.shatteredBg) return;
    dive.shatteredBg = true;
    dive.shatterRendered = false;
    if (chamberParts) {
      if (chamberParts.frostedPane) chamberParts.frostedPane.visible = false;
      if (chamberParts.rearMullionL) chamberParts.rearMullionL.visible = false;
      if (chamberParts.rearMullionR) chamberParts.rearMullionR.visible = false;
      if (chamberParts.backPlane && work && workSharpTextures[work.id]) {
        chamberParts.backPlane.material.map = workSharpTextures[work.id];
        chamberParts.backPlane.material.needsUpdate = true;
      }
    }
    if (backdropShards) {
      backdropShards.group.visible = true;
      backdropShards.mat.opacity = 0.88;
      if (work) backdropShards.mat.emissive.setHex(work.shellHex);
      for (var i = 0; i < backdropShards.list.length; i++) {
        var s = backdropShards.list[i];
        s.mesh.position.set(s.ox, s.oy, 0);
        s.mesh.rotation.set(0, 0, 0);
        var dist = Math.max(0.08, Math.hypot(s.ox, s.oy));
        s.vx = (s.ox / dist) * (0.45 + Math.random() * 0.65);
        s.vy = (s.oy / dist) * (0.35 + Math.random() * 0.55) + 0.08;
        s.vz = 3.2 + Math.random() * 4.4;
        s.rx = (Math.random() - 0.5) * 9;
        s.ry = (Math.random() - 0.5) * 9;
        s.rz = (Math.random() - 0.5) * 8;
      }
    }
    playGlassBreakSound();
    shakeTime = 0.24;
    if (bloomPass) bloomPass.strength = 0.54;
  }

  function restoreFromDive() {
    dive.active = false;
    dive.shatteredBg = false;
    dive.shatterRendered = false;
    dive.navigated = false;
    dive.work = null;
    dive.workId = null;
    dive.pendingHref = null;
    if (stageEl) stageEl.removeAttribute('data-diving');
    if (diveVeilEl) {
      diveVeilEl.style.opacity = '0';
      diveVeilEl.removeAttribute('data-active');
    }
    if (chamberParts) {
      if (chamberParts.frostedPane) chamberParts.frostedPane.visible = true;
      if (chamberParts.rearMullionL) chamberParts.rearMullionL.visible = true;
      if (chamberParts.rearMullionR) chamberParts.rearMullionR.visible = true;
    }
    if (backdropShards) {
      backdropShards.group.visible = false;
      backdropShards.mat.opacity = 0.82;
    }
    if (camera) {
      camera.fov = 36;
      camera.updateProjectionMatrix();
    }
    if (bloomPass) bloomPass.strength = 0.22;
  }

  function completeDiveNavigation(work) {
    if (dive.navigated || !work) return;
    dive.navigated = true;
    dive.pendingHref = work.href || '';
    if (work.href && work.href.charAt(0) === '#') {
      var anchor = document.querySelector(work.href);
      if (anchor) anchor.scrollIntoView({ behavior: isReduced() ? 'auto' : 'smooth' });
      setTimeout(function () {
        if (diveVeilEl) {
          diveVeilEl.style.opacity = '0';
          diveVeilEl.removeAttribute('data-active');
        }
        if (mounted) {
          restoreFromDive();
          resetScene();
        }
      }, 260);
      return;
    }
    if (work.href) window.location.href = work.href;
  }

  function triggerWorkDive(b) {
    if (!b || !b.work || dive.active) return;
    var work = b.work;
    dive.active = true;
    dive.work = work;
    dive.workId = b.workId;
    dive.t = 0;
    dive.dur = isReduced() ? 0.16 : 1.50;
    dive.shatteredBg = false;
    dive.shatterRendered = false;
    dive.navigated = false;
    dive.startAt = performance.now();
    dive.pendingHref = null;
    dive.startDist = cam.dist;
    dive.startLookY = cam.lookY;
    dive.startYaw = cam.yaw + (isReduced() ? 0 : cam.curPtrX * 0.085);
    dive.startPitch = cam.pitch - (isReduced() ? 0 : cam.curPtrY * 0.045);

    setBackdropWork(b.workId, true);
    selectedWorkId = null;
    updateGemHighlights();
    if (introEl) introEl.setAttribute('data-dim', '1');
    if (cardEl) {
      cardEl.setAttribute('data-open', '0');
      cardEl.removeAttribute('data-work');
      cardEl.setAttribute('aria-hidden', 'true');
    }
    if (stageEl) stageEl.setAttribute('data-diving', '1');
    if (window.__WB_CURSOR && canvas) window.__WB_CURSOR.clearCanvasHint(canvas);
    if (diveVeilEl) {
      diveVeilEl.style.setProperty('--dive-rgb', work.rgb);
      diveVeilEl.setAttribute('data-active', '1');
    }

    explodeBody(b, { noRespawn: true, diveBurst: true });
    clearRespawnTimers();
    shakeTime = 0.26;

    if (isReduced()) {
      shatterBackdropPane(work);
      if (diveVeilEl) diveVeilEl.style.opacity = '1';
      renderFrame(0);
      setTimeout(function () {
        if (mounted && dive.active) completeDiveNavigation(work);
      }, 140);
    } else {
      needsRender = true;
      startLoop();
    }
  }

  function openCard(workId) {
    var work = WORK_BY_ID[workId];
    if (!work || !cardEl) return;
    selectedWorkId = workId;
    lastDrawnWorkId = workId;
    setBackdropWork(workId);
    cardEl.style.setProperty('--card-accent', work.color);
    cardEl.style.setProperty('--card-rgb', work.rgb);

    var tagsHtml = '<span class="cap-card-serial">' + escapeHtml(work.serial) + '</span>';
    for (var i = 0; i < work.tags.length; i++) tagsHtml += '<span>' + escapeHtml(work.tags[i]) + '</span>';

    var bodyHtml = '';
    if (work.isArchive && work.archiveItems) {
      var listHtml = '';
      for (var j = 0; j < work.archiveItems.length; j++) {
        var it = work.archiveItems[j];
        listHtml += '<a class="cap-arch-item" href="' + escapeHtml(it.href) + '"><b>' + escapeHtml(it.code) + '</b><span>' + escapeHtml(it.title) + '</span></a>';
      }
      bodyHtml =
        '<div class="cap-card-head">' +
          '<div class="cap-card-meta">' +
            '<div class="cap-card-tags">' + tagsHtml + '</div>' +
            '<h3>' + escapeHtml(work.title) + '</h3>' +
            '<p>' + escapeHtml(work.desc) + '</p>' +
          '</div>' +
          '<button type="button" class="cap-card-close" aria-label="关闭介绍">×</button>' +
        '</div>' +
        '<div class="cap-arch-grid">' + listHtml + '</div>';
    } else {
      var mediaClass = work.id === 'cirno' ? 'cap-card-media is-contain' : 'cap-card-media';
      bodyHtml =
        '<div class="cap-card-row">' +
          '<div class="' + mediaClass + '"><img src="' + escapeHtml(work.preview) + '" alt="' + escapeHtml(work.title) + '" decoding="async"></div>' +
          '<div class="cap-card-body">' +
            '<div class="cap-card-tags">' + tagsHtml + '</div>' +
            '<h3>' + escapeHtml(work.title) + '</h3>' +
            '<p>' + escapeHtml(work.desc) + '</p>' +
            '<div class="cap-card-actions">' +
              '<a class="cap-card-go" href="' + escapeHtml(work.href) + '">' + escapeHtml(work.cta) + '</a>' +
              '<span class="cap-card-tip">按 Esc 或点空白处关闭</span>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="cap-card-close" aria-label="关闭介绍">×</button>' +
        '</div>';
    }

    cardEl.innerHTML = bodyHtml;
    cardEl.setAttribute('data-open', '1');
    cardEl.setAttribute('data-work', workId);
    cardEl.setAttribute('aria-hidden', 'false');
    if (introEl) introEl.setAttribute('data-dim', '1');
    updateGemHighlights();

    if (chuteBallMesh) {
      chuteBallMesh.visible = true;
      chuteBallMesh.material.color.setHex(work.shellHex);
      chuteBallMesh.material.emissive.setHex(work.emissiveHex);
    }

    var closeBtn = cardEl.querySelector('.cap-card-close');
    if (closeBtn) closeBtn.addEventListener('click', function (ev) { ev.stopPropagation(); closeCard(); });
    if (isReduced()) renderFrame(0);
  }

  function closeCard() {
    selectedWorkId = null;
    updateGemHighlights();
    if (!dive.active) setBackdropWork(null);
    if (introEl) introEl.removeAttribute('data-dim');
    if (!cardEl) return;
    cardEl.setAttribute('data-open', '0');
    cardEl.removeAttribute('data-work');
    cardEl.setAttribute('aria-hidden', 'true');
    if (isReduced()) renderFrame(0);
  }

  /* ---------- 3D 旋钮抽蛋触发 ---------- */
  function triggerCrankTurn() {
    needsRender = true;
    if (!mounted || crankAnim.active || dive.active) return;
    ensureAudio();
    playCrankSound();

    var pickedWork = WORKS[crankCursor % WORKS.length];
    crankCursor++;
    crankAnim.active = true;
    crankAnim.t = 0;
    crankAnim.startAt = performance.now();
    crankAnim.pickedWorkId = pickedWork.id;
    crankAnim.triggered = false;
    shakeTime = 0.36;

    if (!isReduced()) {
      wakeAll();
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        b.vy += 2.2 + Math.random() * 1.9;
        b.vx += (Math.random() - 0.5) * 2.4;
        b.vz += (Math.random() - 0.5) * 1.6;
        b.wx += (Math.random() - 0.5) * 5;
        b.wz += (Math.random() - 0.5) * 5;
      }
    } else {
      crankAnim.active = false;
      openCard(pickedWork.id);
      burstCount++;
      updateCounterTex();
      renderFrame(0);
    }
  }

  /* ---------- 屏幕投影、射线检测与指针交互 ---------- */
  var projVec = null, canvasRectCache = { left: 0, top: 0 };
  function projectBodyToScreen(b, useLiveRect) {
    if (!projVec) projVec = new THREE.Vector3();
    var rect = useLiveRect ? canvas.getBoundingClientRect() : canvasRectCache;
    projVec.set(b.x, b.y, b.z);
    if (machineRoot) machineRoot.localToWorld(projVec);
    var distToCam = projVec.distanceTo(camera.position);
    projVec.project(camera);
    var sx = (projVec.x * 0.5 + 0.5) * W;
    var sy = (-projVec.y * 0.5 + 0.5) * H;
    var fovRad = (camera.fov * Math.PI) / 180;
    var screenR = (b.r / Math.max(0.5, distToCam * Math.tan(fovRad / 2))) * (H * 0.5);
    return {
      x: sx, y: sy,
      clientX: rect.left + sx, clientY: rect.top + sy,
      r: screenR
    };
  }

  function pointerToNDC(e) {
    var rect = canvas.getBoundingClientRect();
    var px = e.clientX - rect.left, py = e.clientY - rect.top;
    return {
      px: px, py: py,
      ndcX: (px / Math.max(1, W)) * 2 - 1,
      ndcY: -(py / Math.max(1, H)) * 2 + 1
    };
  }

  function setCanvasCursor(cur) {
    if (!canvas) return;
    if (document.documentElement.classList.contains('wb-cursor-on')) {
      if (lastCanvasCursor !== '') {
        canvas.style.cursor = '';
        lastCanvasCursor = '';
      }
      return;
    }
    if (lastCanvasCursor !== cur) {
      canvas.style.cursor = cur;
      lastCanvasCursor = cur;
    }
  }

  function pickAt(e) {
    var p = pointerToNDC(e);
    if (!pickNdc) pickNdc = new THREE.Vector2();
    pickNdc.set(p.ndcX, p.ndcY);
    raycaster.setFromCamera(pickNdc, camera);

    var uiMeshes = [];
    if (crankHitMesh) uiMeshes.push(crankHitMesh);
    if (flapHitMesh) uiMeshes.push(flapHitMesh);
    for (var gi = 0; gi < gemMeshes.length; gi++) uiMeshes.push(gemMeshes[gi]);
    var uiHits = uiMeshes.length ? raycaster.intersectObjects(uiMeshes, false) : [];
    if (uiHits.length) {
      return { kind: uiHits[0].object.userData.hitKind, workId: uiHits[0].object.userData.workId || null };
    }

    var bestMaster = null, bestMasterT = Infinity;
    var bestDebris = null, bestDebrisT = Infinity;
    var ro = raycaster.ray.origin, rd = raycaster.ray.direction;
    if (!pickWorld) pickWorld = new THREE.Vector3();

    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      pickWorld.set(b.x, b.y, b.z);
      if (machineRoot) machineRoot.localToWorld(pickWorld);
      var ocx = ro.x - pickWorld.x, ocy = ro.y - pickWorld.y, ocz = ro.z - pickWorld.z;
      var proj = ocx * rd.x + ocy * rd.y + ocz * rd.z;
      var rad = b.r * (b.isMaster ? 1.08 : 1.34);
      var c = ocx * ocx + ocy * ocy + ocz * ocz - rad * rad;
      var disc = proj * proj - c;
      if (disc < 0) continue;
      var t = -proj - Math.sqrt(disc);
      if (t < 0) t = -proj + Math.sqrt(disc);
      if (t < 0) continue;
      if (b.isMaster && t < bestMasterT) { bestMasterT = t; bestMaster = b; }
      else if (!b.isMaster && t < bestDebrisT) { bestDebrisT = t; bestDebris = b; }
    }

    if (bestMaster && bestMasterT <= bestDebrisT + 0.55) return { kind: 'body', body: bestMaster };
    if (bestDebris) return { kind: 'body', body: bestDebris };
    return { kind: 'none' };
  }

  function syncCursorHint() {
    var api = window.__WB_CURSOR;
    if (!api || !canvas) return;
    if (!mounted || dive.active) { api.clearCanvasHint(canvas); return; }

    if (drag.mode === 'body' && drag.body) {
      var db = drag.body;
      if (drag.moved) {
        api.setCanvasHint(canvas, { kind: 'drag', rgb: db.work.rgb, scale: 0.76, hidePill: true });
        return;
      }
      if (db.charge > 0) {
        api.setCanvasHint(canvas, {
          kind: 'hold',
          text: db.isMaster ? ('破屏进入 ' + db.work.shortTitle + '…') : '蓄力分裂…',
          rgb: db.work.rgb,
          progress: db.charge,
          scale: db.isMaster ? 1.44 : 1.24
        });
        return;
      }
      api.setCanvasHint(canvas, {
        kind: db.isMaster ? 'crystal' : 'debris',
        text: db.isMaster ? '点开 · 长按破屏进入' : '点一下分裂',
        rgb: db.work.rgb,
        scale: db.isMaster ? 1.18 : 1.05
      });
      return;
    }

    if (hoverState.kind === 'body' && hoverState.body) {
      var hb = hoverState.body;
      api.setCanvasHint(canvas, {
        kind: hb.isMaster ? 'crystal' : 'debris',
        text: hb.isMaster ? '点开 · 长按破屏进入' : '点一下再分裂',
        rgb: hb.work.rgb,
        scale: hb.isMaster ? 1.32 : 1.08
      });
      return;
    }

    if (hoverState.kind === 'gem' && hoverState.workId) {
      var wk = WORK_BY_ID[hoverState.workId];
      if (wk) {
        api.setCanvasHint(canvas, {
          kind: 'action',
          text: '看「' + wk.shortTitle + '」',
          rgb: wk.rgb,
          scale: 1.24
        });
        return;
      }
    }

    api.clearCanvasHint(canvas);
  }

  function onPointerDown(e) {
    if (dive.active) return;
    if (e.button !== undefined && e.button !== 0) return;
    var p = pointerToNDC(e);
    var hit = pickAt(e);

    if (hit.kind === 'crank') { triggerCrankTurn(); return; }
    if (hit.kind === 'chute') {
      ensureAudio();
      playPopSound(true);
      flapAnim.active = true; flapAnim.t = 0;
      if (selectedWorkId) closeCard();
      else openCard(lastDrawnWorkId || WORKS[0].id);
      return;
    }
    if (hit.kind === 'gem' && hit.workId) {
      ensureAudio();
      openCard(hit.workId);
      for (var i = 0; i < bodies.length; i++) {
        if (bodies[i].isMaster && bodies[i].workId === hit.workId) {
          if (!isReduced()) triggerShortSplash(bodies[i]);
          break;
        }
      }
      return;
    }

    if (hit.kind === 'body' && hit.body) {
      ensureAudio();
      var b = hit.body;
      drag.mode = 'body';
      drag.pointerId = e.pointerId;
      drag.body = b;
      drag.startX = p.px; drag.startY = p.py;
      drag.lastX = p.px; drag.lastY = p.py;
      drag.lastTime = performance.now();
      drag.vx = 0; drag.vy = 0;
      drag.moved = false;
      drag.downAt = drag.lastTime;
      drag.exploded = false;
      clearHoldTimer();
      holdTimer = setInterval(function () { updateHoldCharge(performance.now()); }, 45);

      var camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      var bWorld = new THREE.Vector3(b.x, b.y, b.z);
      if (machineRoot) machineRoot.localToWorld(bWorld);
      dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), bWorld);

      wakeBody(b);
      syncCursorHint();
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
      return;
    }

    // 不再支持旋转视角，点击空白区域仅记录用于关闭卡片
    drag.mode = 'bg';
    drag.pointerId = e.pointerId;
    drag.body = null;
    drag.startX = p.px; drag.startY = p.py;
    drag.lastX = p.px; drag.lastY = p.py;
    drag.moved = false;
  }

  var tmpHitPt = null;
  function onPointerMove(e) {
    // 全局捕获鼠标坐标以实现柔和的 3D 视差跟随
    var winW = Math.max(1, window.innerWidth);
    var winH = Math.max(1, window.innerHeight);
    var nextPtrX = Math.max(-1, Math.min(1, (e.clientX / winW) * 2 - 1));
    var nextPtrY = Math.max(-1, Math.min(1, -(e.clientY / winH) * 2 + 1));
    if (Math.abs(nextPtrX - cam.ptrX) > 0.002 || Math.abs(nextPtrY - cam.ptrY) > 0.002) {
      cam.ptrX = nextPtrX;
      cam.ptrY = nextPtrY;
      needsRender = true;
    }

    var p = pointerToNDC(e);
    if (drag.mode === 'none') {
      var hit = pickAt(e);
      if (hoverState.kind !== hit.kind || hoverState.body !== hit.body) needsRender = true;
      hoverState = hit;
      setCanvasCursor((hit.kind === 'body' || hit.kind === 'gem') ? 'pointer' : 'default');
      syncCursorHint();
      return;
    }
    if (drag.pointerId !== e.pointerId) return;

    var distPx = Math.hypot(p.px - drag.startX, p.py - drag.startY);
    if (distPx > DRAG_THRESHOLD) {
      drag.moved = true;
      if (drag.mode === 'body' && drag.body && drag.body.charge > 0) {
        drag.body.charge = 0;
        applyScale(drag.body, drag.body.baseScale);
      }
      if (drag.mode === 'body') {
        setCanvasCursor('grabbing');
        syncCursorHint();
      }
    }

    if (drag.mode === 'bg') return;

    if (drag.mode === 'body' && drag.body && drag.moved && !isReduced()) {
      needsRender = true;
      if (!tmpHitPt) tmpHitPt = new THREE.Vector3();
      raycaster.setFromCamera(new THREE.Vector2(p.ndcX, p.ndcY), camera);
      if (raycaster.ray.intersectPlane(dragPlane, tmpHitPt)) {
        if (machineRoot) machineRoot.worldToLocal(tmpHitPt);
        var b = drag.body;
        var now = performance.now();
        var dt = Math.max(0.004, (now - drag.lastTime) / 1000);
        var nx = Math.max(-BOX_HALF_X + b.r, Math.min(BOX_HALF_X - b.r, tmpHitPt.x));
        var ny = Math.max(BOX_FLOOR_Y + b.r, Math.min(BOX_TOP_Y - b.r, tmpHitPt.y));
        var nz = Math.max(-BOX_HALF_Z + b.r, Math.min(BOX_HALF_Z - b.r, tmpHitPt.z));
        var ivx = (nx - b.x) / dt, ivy = (ny - b.y) / dt;
        drag.vx = drag.vx * 0.50 + ivx * 0.50;
        drag.vy = drag.vy * 0.50 + ivy * 0.50;
        b.x = nx; b.y = ny; b.z = nz;
        b.vx = 0; b.vy = 0; b.vz = 0;
        drag.lastX = p.px; drag.lastY = p.py; drag.lastTime = now;
        wakeAround(b.x, b.y, b.z, b.r * 2.8);
      }
    }
  }

  function endDrag(e) {
    if (drag.mode === 'none') return;
    if (e && e.pointerId !== undefined && drag.pointerId !== e.pointerId) return;

    var mode = drag.mode, b = drag.body, moved = drag.moved, exploded = drag.exploded;
    var vx = drag.vx, vy = drag.vy;
    clearHoldTimer();
    drag.mode = 'none'; drag.body = null; drag.pointerId = -1;
    setCanvasCursor('default');
    syncCursorHint();

    if (mode === 'bg') {
      if (!moved && selectedWorkId) closeCard();
      return;
    }

    if (!b || exploded) return;
    if (b.charge > 0) { b.charge = 0; applyScale(b, b.baseScale); }

    if (!moved) {
      if (b.isMaster) openCard(b.workId);
      if (!isReduced()) triggerShortSplash(b);
      else renderFrame(0);
    } else if (!isReduced()) {
      b.vx = Math.max(-11, Math.min(11, vx * 0.62));
      b.vy = Math.max(-11, Math.min(11, vy * 0.62));
      wakeBody(b);
    }
  }

  function onKeyDown(e) {
    if (dive.active) return;
    if (e.key === 'Escape' && selectedWorkId) closeCard();
  }

  function updateHoldCharge(now) {
    if (dive.active || drag.mode !== 'body' || !drag.body || drag.moved || drag.exploded) {
      clearHoldTimer();
      return;
    }
    var b = drag.body;
    var elapsed = now - drag.downAt;
    if (elapsed < HOLD_MIN_VISUAL) return;

    var p = Math.min(1, (elapsed - HOLD_MIN_VISUAL) / (HOLD_DURATION - HOLD_MIN_VISUAL));
    b.charge = p;
    if (b.isMaster && backdropWorkId !== b.workId) setBackdropWork(b.workId);
    applyScale(b, b.baseScale * (1 + p * 0.34));
    wakeAround(b.x, b.y, b.z, b.r * 2.5);
    syncCursorHint();

    if (p >= 1) {
      clearHoldTimer();
      drag.exploded = true;
      drag.mode = 'none';
      drag.body = null;
      if (b.isMaster) triggerWorkDive(b);
      else { explodeBody(b); syncCursorHint(); }
    }
  }

  /* ---------- 相机适配与鼠标微跟随视差 ---------- */
  function computeCameraAndBounds() {
    var aspect = W / Math.max(1, H);
    var tanHalf = Math.tan((18 * Math.PI) / 180);
    // 让展示仓更紧密地填满屏幕宽高
    var distForH = 2.86 / tanHalf;
    var minBoxW = 2.02;
    var distForW = minBoxW / (tanHalf * Math.max(0.42, aspect));
    var dist = Math.max(distForH, distForW);
    var visHalfW = dist * tanHalf * aspect;
    BOX_HALF_X = Math.max(1.85, Math.min(5.8, visHalfW * 0.985));
    return dist;
  }

  function resetCamera() {
    needsRender = true;
    cam.targetYaw = DEFAULT_YAW;
    cam.targetPitch = DEFAULT_PITCH;
    cam.targetDist = computeCameraAndBounds();
  }

  function onResize() {
    needsRender = true;
    shadowDirty = true;
    if (!mounted || !stageEl || !renderer || !camera) return;
    var rect = stageEl.getBoundingClientRect();
    canvasRectCache.left = rect.left;
    canvasRectCache.top = rect.top;
    W = Math.max(300, Math.round(rect.width));
    H = Math.max(420, Math.round(rect.height));
    var maxDpr = W <= 760 ? 1.25 : 1.5;
    var dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(W, H);
    }
    if (bloomPass) {
      bloomPass.setSize(Math.max(128, Math.round(W * 0.5)), Math.max(128, Math.round(H * 0.5)));
    }
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    cam.targetDist = computeCameraAndBounds();
    cam.dist = cam.targetDist;
    layoutChamberFrame();
    for (var bi = 0; bi < bodies.length; bi++) {
      var bd = bodies[bi];
      bd.x = Math.max(-BOX_HALF_X + bd.r, Math.min(BOX_HALF_X - bd.r, bd.x));
      wakeBody(bd);
    }
    enforceDebrisLimit();
    if (isReduced()) renderFrame(0);
  }

  function layoutStaticMasters() {
    shadowDirty = true;
    for (var i = bodies.length - 1; i >= 0; i--) removeBodyAt(i);
    var span = BOX_HALF_X * 0.62;
    for (var j = 0; j < WORKS.length; j++) {
      var frac = (j / Math.max(1, WORKS.length - 1)) * 2 - 1;
      var z = (j % 2 === 0 ? 0.24 : -0.24);
      var b = spawnMasterBall(WORKS[j].id, frac * span, BOX_FLOOR_Y + MASTER_R, z, 0, 0, 0);
      if (b) { b.asleep = true; b.spawnPop = 1; }
    }
  }

  function resetScene() {
    needsRender = true;
    shadowDirty = true;
    restoreFromDive();
    setBackdropWork(null, true);
    clearRespawnTimers();
    for (var i = bodies.length - 1; i >= 0; i--) removeBodyAt(i);
    for (var si = sparks.length - 1; si >= 0; si--) machineRoot.remove(sparks[si].mesh);
    sparks.length = 0;
    drag.mode = 'none'; drag.body = null;
    closeCard();

    if (isReduced()) { layoutStaticMasters(); renderFrame(0); return; }

    var span = BOX_HALF_X * 0.62;
    for (var j = 0; j < WORKS.length; j++) {
      var frac = (j / Math.max(1, WORKS.length - 1)) * 2 - 1;
      var z = (j % 2 === 0 ? 0.24 : -0.24);
      spawnMasterBall(
        WORKS[j].id,
        frac * span + (Math.random() - 0.5) * 0.12,
        BOX_FLOOR_Y + 1.45 + j * 0.34,
        z,
        (Math.random() - 0.5) * 0.45,
        -0.8,
        (Math.random() - 0.5) * 0.30
      );
    }
  }

  function syncVisuals(dt) {
    if (backdropFade > 0 && chamberParts && chamberParts.backFadePlane) {
      backdropFade = Math.max(0, backdropFade - dt * 2.8);
      chamberParts.backFadePlane.material.opacity = backdropFade;
      if (backdropFade <= 0.005) {
        backdropFade = 0;
        chamberParts.backFadePlane.visible = false;
      }
    }

    if (bloomPass && bloomPass.strength > 0.221) {
      bloomPass.strength = 0.22 + (bloomPass.strength - 0.22) * Math.max(0, 1 - dt * 5.2);
      if (bloomPass.strength < 0.225) bloomPass.strength = 0.22;
    }

    var lerpK = Math.min(1, dt * 5.8 || 1);
    cam.yaw += (cam.targetYaw - cam.yaw) * lerpK;
    cam.pitch += (cam.targetPitch - cam.pitch) * lerpK;
    cam.dist += (cam.targetDist - cam.dist) * lerpK;
    cam.curPtrX += (cam.ptrX - cam.curPtrX) * lerpK;
    cam.curPtrY += (cam.ptrY - cam.curPtrY) * lerpK;

    if (dive.active && !isReduced()) {
      var dp = Math.min(1, Math.max(dive.t / dive.dur, (performance.now() - dive.startAt) / (dive.dur * 1000)));
      var rush = Math.pow(dp, 1.72);
      var sx = Math.sin(dive.startYaw) * Math.cos(dive.startPitch) * dive.startDist;
      var sy = dive.startLookY + Math.sin(dive.startPitch) * dive.startDist;
      var sz = Math.cos(dive.startYaw) * Math.cos(dive.startPitch) * dive.startDist;
      var ty = BOX_FLOOR_Y + (BOX_TOP_Y - BOX_FLOOR_Y) * 0.48;
      var tz = -BOX_HALF_Z - 0.65;
      camera.position.set(
        sx * (1 - rush),
        sy + (ty - sy) * rush,
        sz + (tz - sz) * rush
      );
      camera.fov = 36 + 30 * Math.pow(dp, 1.55);
      camera.updateProjectionMatrix();
      camera.lookAt(0, dive.startLookY + (ty - dive.startLookY) * Math.min(1, dp * 1.4), -BOX_HALF_Z - 4.0);

      if (dive.shatteredBg && backdropShards) {
        backdropShards.mat.opacity = Math.max(0.12, 0.88 - Math.max(0, dp - 0.56) * 1.65);
        for (var si = 0; si < backdropShards.list.length; si++) {
          var sh = backdropShards.list[si];
          sh.vy -= 1.8 * dt;
          sh.mesh.position.x += sh.vx * dt;
          sh.mesh.position.y += sh.vy * dt;
          sh.mesh.position.z += sh.vz * dt;
          sh.mesh.rotation.x += sh.rx * dt;
          sh.mesh.rotation.y += sh.ry * dt;
          sh.mesh.rotation.z += sh.rz * dt;
        }
      }
      if (diveVeilEl) {
        diveVeilEl.style.opacity = dp < 0.78 ? '0' : String(Math.min(1, (dp - 0.78) / 0.20));
      }
    } else {
      var pX = isReduced() ? 0 : cam.curPtrX;
      var pY = isReduced() ? 0 : cam.curPtrY;
      var yaw = cam.yaw + pX * 0.085;
      var pitch = cam.pitch - pY * 0.045;
      camera.position.set(
        pX * 0.20 + Math.sin(yaw) * Math.cos(pitch) * cam.dist,
        cam.lookY - pY * 0.10 + Math.sin(pitch) * cam.dist,
        Math.cos(yaw) * Math.cos(pitch) * cam.dist
      );
      camera.lookAt(pX * 0.06, cam.lookY - pY * 0.04, 0);
    }

    if (machineRoot) {
      if (shakeTime > 0 && !isReduced()) {
        shakeTime = Math.max(0, shakeTime - dt);
        var amp = (shakeTime / 0.36) * 0.045;
        machineRoot.position.x = (Math.random() - 0.5) * amp;
        machineRoot.rotation.z = (Math.random() - 0.5) * amp * 0.35;
      } else {
        machineRoot.position.x = 0;
        machineRoot.rotation.z = 0;
      }
    }

    if (crankAnim.active) {
      crankAnim.t += dt;
      var wallP = crankAnim.startAt ? (performance.now() - crankAnim.startAt) / (crankAnim.dur * 1000) : 0;
      var p = Math.min(1, Math.max(crankAnim.t / crankAnim.dur, wallP));
      var eased = 1 - Math.pow(1 - p, 3);
      if (crankGroup) crankGroup.rotation.z = -eased * Math.PI * 2;
      if (turntableGroup) turntableGroup.rotation.y += dt * 4.5;
      if (!crankAnim.triggered && p >= 0.45) {
        crankAnim.triggered = true;
        flapAnim.active = true; flapAnim.t = 0;
        openCard(crankAnim.pickedWorkId);
        for (var mi = 0; mi < bodies.length; mi++) {
          if (bodies[mi].isMaster && bodies[mi].workId === crankAnim.pickedWorkId) {
            triggerShortSplash(bodies[mi]);
            break;
          }
        }
      }
      if (p >= 1) {
        crankAnim.active = false;
        if (crankGroup) crankGroup.rotation.z = 0;
      }
    }

    if (flapAnim.active && flapPivot) {
      flapAnim.t += dt;
      var fp = flapAnim.t / 0.52;
      if (fp >= 1) {
        flapAnim.active = false;
        flapPivot.rotation.x = 0;
      } else {
        flapPivot.rotation.x = -Math.sin(fp * Math.PI) * 0.62;
      }
    }

    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      var m = b.mesh;
      var visR = b.r * (0.38 + 0.62 * b.spawnPop);
      var jx = 0, jy = 0, jz = 0;
      if (b.charge > 0 && !isReduced()) {
        var jAmp = b.charge * 0.055;
        jx = (Math.random() - 0.5) * jAmp;
        jy = (Math.random() - 0.5) * jAmp;
        jz = (Math.random() - 0.5) * jAmp;
      }
      m.root.position.set(b.x + jx, b.y + jy, b.z + jz);
      m.root.scale.setScalar(visR);
      m.shellGroup.quaternion.copy(b.quat);

      if (m.coreGroup) {
        m.coreGroup.rotation.set(b.swayX, yaw * 0.72, b.swayZ);
      }

      var isSel = b.isMaster && selectedWorkId === b.workId;
      var isHov = hoverState.kind === 'body' && hoverState.body === b;
      if (b.charge > 0) {
        m.ringMesh.quaternion.copy(camera.quaternion);
        m.ringMesh.scale.setScalar(0.95 + b.charge * 0.35);
        m.ringMat.opacity = 0.55 + b.charge * 0.45;
      } else if (isSel || isHov) {
        m.ringMesh.quaternion.copy(camera.quaternion);
        m.ringMesh.scale.setScalar(1.02);
        m.ringMat.opacity = isSel ? 0.78 : 0.42;
      } else {
        m.ringMat.opacity = 0;
      }

      if (m.shadowMesh && m.shadowMat) {
        var hAbove = Math.max(0, (b.y - b.r) - BOX_FLOOR_Y);
        var att = Math.max(0, 1 - hAbove / 2.2);
        m.shadowMesh.position.set(b.x, BOX_FLOOR_Y + 0.008, b.z);
        var shS = b.r * (2.25 + hAbove * 0.45);
        m.shadowMesh.scale.set(shS, shS, 1);
        m.shadowMat.opacity = (b.isMaster ? 0.62 : 0.42) * att * att * b.spawnPop;
      }

      if (b.isMaster && labelPool[b.uid]) {
        var rec = labelPool[b.uid];
        var sp = projectBodyToScreen(b, false);
        var tf = 'translate3d(' + Math.round(sp.x) + 'px,' + Math.round(sp.y + sp.r * 0.86) + 'px,0) translate(-50%,-50%)';
        if (rec.lastTf !== tf) { rec.el.style.transform = tf; rec.lastTf = tf; }
        var selStr = isSel ? '1' : '0';
        if (rec.lastSel !== selStr) { rec.el.setAttribute('data-selected', selStr); rec.lastSel = selStr; }
      }
    }

    for (var pi = sparks.length - 1; pi >= 0; pi--) {
      var spk = sparks[pi];
      spk.life -= dt;
      if (spk.life <= 0) {
        machineRoot.remove(spk.mesh);
        sparks.splice(pi, 1);
        continue;
      }
      spk.vy -= 9.5 * dt;
      spk.mesh.position.x += spk.vx * dt;
      spk.mesh.position.y += spk.vy * dt;
      spk.mesh.position.z += spk.vz * dt;
      spk.mesh.rotation.x += dt * 7;
      spk.mesh.rotation.y += dt * 9;
      spk.mesh.scale.setScalar(Math.max(0.05, spk.life / spk.maxLife));
    }
  }

  function renderFrame(dt) {
    if (!renderer || !scene || !camera) return;
    syncVisuals(dt);
    if (shadowDirty && renderer.shadowMap) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirty = false;
    }
    if (composer) composer.render();
    else renderer.render(scene, camera);
    if (dive.shatteredBg) dive.shatterRendered = true;
  }

  function tick(ts) {
    if (!mounted) { raf = 0; return; }
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.24, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    if (!isReduced() && inViewport && !document.hidden) {
      updateHoldCharge(performance.now());
      if (dive.active) {
        dive.t += dt;
        var diveP = Math.min(1, Math.max(dive.t / dive.dur, (performance.now() - dive.startAt) / (dive.dur * 1000)));
        if (diveP >= 0.56 && !dive.shatteredBg) shatterBackdropPane(dive.work);
        if (diveP >= 1 && dive.shatterRendered && !dive.navigated) completeDiveNavigation(dive.work);
      }
      var sceneMoved = dive.active || crankAnim.active || flapAnim.active || shakeTime > 0 || drag.mode !== 'none';
      if (!sceneMoved) {
        for (var bi = 0; bi < bodies.length; bi++) {
          var bb = bodies[bi];
          if (!bb.asleep || bb.spawnPop < 1 || Math.abs(bb.swayZ) > 0.002 || Math.abs(bb.swayZVel) > 0.004 || Math.abs(bb.swayX) > 0.002 || Math.abs(bb.swayXVel) > 0.004) {
            sceneMoved = true; break;
          }
        }
      }
      if (sceneMoved) shadowDirty = true;
      var active = needsRender || sceneMoved || backdropFade > 0 || (bloomPass && bloomPass.strength > 0.221) || sparks.length > 0 ||
        Math.abs(cam.ptrX - cam.curPtrX) > 0.003 || Math.abs(cam.ptrY - cam.curPtrY) > 0.003 ||
        Math.abs(cam.targetYaw - cam.yaw) > 0.0005 || Math.abs(cam.targetPitch - cam.pitch) > 0.0005 || Math.abs(cam.targetDist - cam.dist) > 0.002;
      if (active) {
        var rem = dt;
        while (rem > 0.0005) {
          var chunk = Math.min(0.04, rem);
          stepPhysics(chunk);
          rem -= chunk;
        }
        renderFrame(dt);
        needsRender = false;
      }
    }
    raf = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (isReduced()) { stopLoop(); layoutStaticMasters(); renderFrame(0); return; }
    if (!raf) { lastTs = 0; raf = requestAnimationFrame(tick); }
  }

  function stopLoop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function onVisChange() {
    if (!mounted) return;
    if (document.hidden) stopLoop(); else startLoop();
  }
  function onMQChange() {
    if (!mounted) return;
    drag.mode = 'none'; drag.body = null;
    startLoop();
  }
  function onResetClick(e) { e.stopPropagation(); resetScene(); ensureAudio(); playPopSound(true); }
  function onCrankHudClick(e) { e.stopPropagation(); triggerCrankTurn(); }
  function onViewResetClick(e) { e.stopPropagation(); resetCamera(); if (isReduced()) renderFrame(0); }

  function mount() {
    if (mounted) return;
    stageEl = document.getElementById('capsule-stage');
    canvas = document.getElementById('capsule-canvas');
    labelsEl = document.getElementById('capsule-labels');
    cardEl = document.getElementById('capsule-card');
    introEl = document.querySelector('#capsule-stage .cap-intro');
    diveVeilEl = document.getElementById('cap-dive-veil');
    resetBtn = document.getElementById('mode-reset');
    crankHudBtn = document.getElementById('gacha-crank');
    viewResetBtn = document.getElementById('gacha-view-reset');
    if (!stageEl || !canvas) return;

    mounted = true;
    raycaster = new THREE.Raycaster();
    dragPlane = new THREE.Plane();

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    if ('transmissionResolutionScale' in renderer) renderer.transmissionResolutionScale = 0.50;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060b);
    envRT = buildStudioEnvMap(renderer);
    scene.environment = envRT.texture;

    camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 60);

    var hemi = new THREE.HemisphereLight(0x98c2ff, 0x0e1320, 0.45);
    scene.add(hemi);

    var keyLight = new THREE.DirectionalLight(0xfff1dc, 2.55);
    keyLight.position.set(5.2, 11.0, 7.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -5.4;
    keyLight.shadow.camera.right = 5.4;
    keyLight.shadow.camera.top = 6.5;
    keyLight.shadow.camera.bottom = -1.5;
    keyLight.shadow.bias = -0.0003;
    scene.add(keyLight);

    var rimCool = new THREE.DirectionalLight(0x52b8ff, 1.25);
    rimCool.position.set(-7.5, 5.8, -3.5);
    scene.add(rimCool);

    var rimWarm = new THREE.DirectionalLight(0xffa642, 0.95);
    rimWarm.position.set(7.0, 4.5, -4.0);
    scene.add(rimWarm);

    var chamberLight = new THREE.PointLight(0xfff5e4, 16.0, 18.0, 2.0);
    chamberLight.position.set(0, BOX_TOP_Y - 0.18, 1.45);
    scene.add(chamberLight);

    initSharedAssets();
    buildGashaponMachine();

    // 后期合成管线：HDR 渲染 -> 轻度高光辉光 -> 柔和暗角（不压黑暗部细节）-> ACES + sRGB 输出
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.42, 0.90);
    composer.addPass(bloomPass);
    var vignettePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        darkness: { value: 0.16 }
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse;',
        'uniform float darkness;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec4 c = texture2D(tDiffuse, vUv);',
        '  vec2 uv = (vUv - 0.5) * 2.0;',
        '  float vig = 1.0 - dot(uv, uv) * darkness;',
        '  c.rgb *= clamp(vig, 0.72, 1.0);',
        '  gl_FragColor = c;',
        '}'
      ].join('\n')
    });
    composer.addPass(vignettePass);
    composer.addPass(new OutputPass());
    onResize();
    resetCamera();
    cam.yaw = cam.targetYaw; cam.pitch = cam.targetPitch; cam.dist = cam.targetDist;
    resetScene();

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisChange);
    if (resetBtn) resetBtn.addEventListener('click', onResetClick);
    if (crankHudBtn) crankHudBtn.addEventListener('click', onCrankHudClick);
    if (mqReduce) {
      if (mqReduce.addEventListener) mqReduce.addEventListener('change', onMQChange);
      else if (mqReduce.addListener) mqReduce.addListener(onMQChange);
    }

    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        if (entries && entries.length) inViewport = entries[0].isIntersecting;
      }, { threshold: 0.02 });
      io.observe(stageEl);
    } else {
      inViewport = true;
    }

    startLoop();
  }

  function unmount() {
    if (!mounted) return;
    mounted = false;
    stopLoop();
    clearHoldTimer();
    clearRespawnTimers();

    if (canvas) {
      canvas.removeEventListener('pointerdown', onPointerDown);
    }
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisChange);
    if (resetBtn) resetBtn.removeEventListener('click', onResetClick);
    if (crankHudBtn) crankHudBtn.removeEventListener('click', onCrankHudClick);
    if (mqReduce) {
      if (mqReduce.removeEventListener) mqReduce.removeEventListener('change', onMQChange);
      else if (mqReduce.removeListener) mqReduce.removeListener(onMQChange);
    }
    if (io) { io.disconnect(); io = null; }

    drag.mode = 'none'; drag.body = null;
    if (window.__WB_CURSOR && canvas) window.__WB_CURSOR.clearCanvasHint(canvas);
    restoreFromDive();
    closeCard();
    for (var i = bodies.length - 1; i >= 0; i--) removeBodyAt(i);
    sparks.length = 0;
    if (labelsEl) labelsEl.innerHTML = '';
    labelPool = {};
    if (defaultBackTex) { defaultBackTex.dispose(); defaultBackTex = null; }
    if (frostedPaneTex) { frostedPaneTex.dispose(); frostedPaneTex = null; }
    for (var wkId in workBackdropTextures) {
      if (workBackdropTextures[wkId]) workBackdropTextures[wkId].dispose();
    }
    workBackdropTextures = {};
    for (var swkId in workSharpTextures) {
      if (workSharpTextures[swkId]) workSharpTextures[swkId].dispose();
    }
    workSharpTextures = {};
    if (backdropShards) {
      for (var bsi = 0; bsi < backdropShards.list.length; bsi++) {
        backdropShards.list[bsi].mesh.geometry.dispose();
      }
      backdropShards.mat.dispose();
      backdropShards = null;
    }
    backdropWorkId = null; backdropFade = 0; diveVeilEl = null;
    if (envRT) { envRT.dispose(); envRT = null; }
    if (composer) { composer.dispose(); composer = null; bloomPass = null; }
    if (renderer) { renderer.dispose(); renderer = null; }
    scene = null; camera = null; machineRoot = null; chamberParts = null;
    crankGroup = null; crankHitMesh = null; turntableGroup = null;
    flapPivot = null; flapHitMesh = null; chuteBallMesh = null; gemMeshes = [];
  }

  window.__capsuleMode = {
    isMounted: function () { return mounted; },
    isRunning: function () { return !!raf; },
    getCounts: function () {
      var masters = 0, debris = 0;
      for (var i = 0; i < bodies.length; i++) {
        if (bodies[i].isMaster) masters++; else debris++;
      }
      return { total: bodies.length, masters: masters, debris: debris, maxDebris: maxDebris(), burstCount: burstCount };
    },
    getBodies: function () {
      if (!camera || !canvas) return [];
      return bodies.map(function (b) {
        var sp = projectBodyToScreen(b, true);
        return {
          uid: b.uid, isMaster: b.isMaster, workId: b.workId,
          x: sp.x, y: sp.y, clientX: sp.clientX, clientY: sp.clientY,
          r: sp.r, scale: b.scale, ang: b.ang, asleep: b.asleep, charge: b.charge
        };
      });
    },
    getCard: function () {
      if (!cardEl) return null;
      var r = cardEl.getBoundingClientRect();
      return {
        open: cardEl.getAttribute('data-open') === '1',
        workId: cardEl.getAttribute('data-work') || null,
        top: r.top, bottom: r.bottom, height: r.height,
        archCount: cardEl.querySelectorAll('.cap-arch-item').length
      };
    },
    getPendingRespawns: function () { return Object.keys(pendingRespawns); },
    getBackdropWorkId: function () { return backdropWorkId; },
    getDiveState: function () {
      var dp = dive.active ? Math.min(1, Math.max(dive.t / dive.dur, (performance.now() - dive.startAt) / (dive.dur * 1000))) : 0;
      return {
        active: dive.active,
        workId: dive.workId,
        progress: dp,
        shatteredBg: dive.shatteredBg,
        navigated: dive.navigated,
        pendingHref: dive.pendingHref,
        camZ: camera ? camera.position.z : null,
        fov: camera ? camera.fov : null
      };
    },
    turnCrank: triggerCrankTurn,
    resetCamera: resetCamera,
    reset: resetScene,
    closeCard: closeCard
  };

  if (window.__HOME_MODES && typeof window.__HOME_MODES.register === 'function') {
    window.__HOME_MODES.register('capsule', {
      order: 1,
      code: '01',
      label: '作品扭蛋机',
      shortLabel: '扭蛋机',
      hasReset: true,
      mount: mount,
      unmount: unmount
    });
    window.__HOME_MODES.boot();
  }
})();
