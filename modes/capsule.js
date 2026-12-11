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
      title: '凌晨两点零七分 · 便利店',
      shortTitle: '两点零七分',
      href: 'midnight-store/',
      preview: 'midnight-store/preview.png',
      color: '#eb9f26',
      shellHex: 0xeb9f26,
      emissiveHex: 0x6b3d00,
      rgb: '235, 159, 38',
      tags: ['Three.js', '步行叙事', '手机横屏'],
      desc: '可以走进去的深夜便利店。WASD 漫步，点东西看它离你有多远。琥珀灯火下的一间店，手机横屏同样能走。',
      cta: '进入便利店 ↗'
    },
    {
      id: 'rainy',
      serial: 'NO.02',
      title: '雨夜便利店街角',
      shortTitle: '雨夜街角',
      href: 'rainy-store/',
      preview: 'rainy-store/preview.png',
      color: '#32a2e8',
      shellHex: 0x2d9ee6,
      emissiveHex: 0x093a66,
      rgb: '50, 162, 232',
      tags: ['Three.js', '三渲二', '微缩模型'],
      desc: '三渲二风格的微缩街角摆件，拖拽旋转、滚动缩放，从任意角度看这场下不完的雨。',
      cta: '查看微缩模型 ↗'
    },
    {
      id: 'galaxy',
      serial: 'NO.03',
      title: '星系数据浏览器',
      shortTitle: '星系浏览器',
      href: 'web/indexdemo.html',
      preview: 'shots/galaxy.png',
      color: '#9b78ff',
      shellHex: 0x8b62f0,
      emissiveHex: 0x2f156e,
      rgb: '155, 120, 255',
      tags: ['WebGL', '9000+ 节点', '交互星图'],
      desc: '九千多个节点组成的星空，左键旋转、滚轮缩放，粒子按属性着色，可以飞进去看清每一片星云。',
      cta: '飞进星系 ↗'
    },
    {
      id: 'cirno',
      serial: 'NO.04',
      title: 'Cirno ⑨ 冰爆增殖',
      shortTitle: 'Cirno ⑨',
      href: 'cirno/',
      preview: 'cirno/assets/fumo_classic.png',
      color: '#4cd8ff',
      shellHex: 0x35c9f5,
      emissiveHex: 0x0a4b63,
      rgb: '76, 216, 255',
      tags: ['Canvas 2D', '刚体堆叠', 'Web Audio'],
      desc: '琪露诺 Fumo 主题物理增殖实验页：短点分裂小元素、长按蓄力爆裂、拖拽抛甩与冰晶合成音效。',
      cta: '打开冰爆页 ↗',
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
      title: '练习存档 · 10 条',
      shortTitle: '练习存档',
      href: '#archive',
      preview: '',
      color: '#ef5b4c',
      shellHex: 0xe24d3f,
      emissiveHex: 0x61130c,
      rgb: '239, 91, 76',
      tags: ['HTML / CSS', '早期实验', '进度条'],
      desc: '从 8bit 贪吃蛇、第一个 Three.js canvas 到基础排版与选择器——留着当进度条的 10 份早期练习页。',
      cta: '查看下方存档 ↓',
      isArchive: true,
      archiveItems: [
        { code: '8bit', title: '8bit 风格贪吃蛇', sub: '连续蛇身 + BGM', href: 'coplittest.html' },
        { code: '3D', title: 'Three.js 起步', sub: '第一个 canvas', href: 'threejs.html' },
        { code: 'FORM', title: 'HTML 表单', sub: 'input / label', href: 'html表单.html' },
        { code: 'DIV', title: '块级与行内元素', sub: 'div / span', href: 'htm区块.html' },
        { code: 'TEXT', title: '常见文本标签', sub: '排版练习', href: '常见文本标签联系.html' },
        { code: 'ATTR', title: 'HTML 属性', sub: '属性与取值', href: 'html属性练习.html' },
        { code: 'CSS', title: 'CSS 选择器', sub: '层级与优先级', href: 'css选择器.html' },
        { code: 'BOX', title: 'CSS 常用属性', sub: '盒模型 / 定位', href: 'ccs常用属性.html' },
        { code: 'LINK', title: 'CSS 引入方式', sub: 'link / @import', href: 'CSS样式导入html文件方法.html' },
        { code: 'TPL', title: '模板练习', sub: '页面骨架', href: '模板1.html' }
      ]
    }
  ];

  var WORK_BY_ID = {};
  for (var wi = 0; wi < WORKS.length; wi++) WORK_BY_ID[WORKS[wi].id] = WORKS[wi];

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

    var bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#161d2e');
    bg.addColorStop(0.55, '#101522');
    bg.addColorStop(1, '#090c14');
    g.fillStyle = bg;
    g.fillRect(0, 0, 768, 512);

    var glow = g.createRadialGradient(384, 110, 20, 384, 180, 400);
    glow.addColorStop(0, 'rgba(130, 190, 255, 0.14)');
    glow.addColorStop(0.55, 'rgba(217, 164, 65, 0.06)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 768, 512);

    g.strokeStyle = 'rgba(255,255,255,0.045)';
    g.lineWidth = 1;
    for (var x = 32; x < 768; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    for (var y = 32; y < 512; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(768, y); g.stroke(); }

    g.strokeStyle = 'rgba(217, 164, 65, 0.16)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(384, 240, 155, 0, Math.PI * 2); g.stroke();
    g.setLineDash([6, 10]);
    g.beginPath(); g.arc(384, 240, 198, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);

    g.fillStyle = 'rgba(244, 236, 218, 0.14)';
    g.font = '800 58px ui-monospace, Consolas, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('GASHAPON', 384, 155);
    g.font = '700 24px ui-monospace, Consolas, sans-serif';
    g.fillStyle = 'rgba(235, 184, 86, 0.28)';
    g.fillText('SERIES 01 · 5 COLLECTIBLE WORKS', 384, 206);

    var cols = ['#eb9f26', '#32a2e8', '#9b78ff', '#4cd8ff', '#ef5b4c'];
    for (var i = 0; i < cols.length; i++) {
      g.fillStyle = cols[i];
      g.fillRect(154 + i * 94, 444, 78, 5);
    }

    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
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
    g.fillText('ARCHIVE ×10', 160, 44);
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
    envScene.background = new THREE.Color(0x020306);

    // 高动态窄条摄影棚软箱：保持暗部深邃，只在曲面拉出锐利高光条
    var topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 1.8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.0, 2.7), side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 9.5, 2.5);
    topStrip.lookAt(0, 2.5, 0);
    envScene.add(topStrip);

    var leftRim = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 8.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 2.1, 3.4), side: THREE.DoubleSide })
    );
    leftRim.position.set(-9.5, 3.8, 3.5);
    leftRim.lookAt(0, 2.5, 0);
    envScene.add(leftRim);

    var rightRim = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 7.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.1, 1.7, 0.75), side: THREE.DoubleSide })
    );
    rightRim.position.set(9.5, 4.2, 3.0);
    rightRim.lookAt(0, 2.5, 0);
    envScene.add(rightRim);

    var keySpot = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.2, 2.9), side: THREE.DoubleSide })
    );
    keySpot.position.set(3.8, 7.2, 8.5);
    keySpot.lookAt(0, 2.5, 0);
    envScene.add(keySpot);

    var bounce = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshBasicMaterial({ color: 0x05070d, side: THREE.DoubleSide })
    );
    bounce.position.set(0, -5, 0);
    bounce.rotation.x = -Math.PI / 2;
    envScene.add(bounce);

    var rt = pmrem.fromScene(envScene, 0.032);
    pmrem.dispose();
    return rt;
  }

  /* ---------- 模式实例状态 ---------- */
  var mounted = false;
  var stageEl = null, canvas = null, labelsEl = null, cardEl = null, introEl = null;
  var resetBtn = null, crankHudBtn = null, viewResetBtn = null;
  var W = 0, H = 0;
  var raf = 0, lastTs = 0, inViewport = true, io = null;

  var renderer = null, scene = null, camera = null, envRT = null;
  var composer = null, bloomPass = null;
  var machineRoot = null, crankGroup = null, crankHitMesh = null;
  var turntableGroup = null, flapPivot = null, flapHitMesh = null;
  var chuteBallMesh = null, gemMeshes = [];
  var counterCanvas = null, counterCtx = null, counterTex = null;

  var texLoader = null;
  var workTextures = {};
  var cirnoTextures = [];
  var sharedGeo = {};
  var sharedMat = {};

  var bodies = [], sparks = [];
  var labelPool = {};
  var nextUid = 1, burstCount = 0, selectedWorkId = null, lastDrawnWorkId = null, crankCursor = 0;
  var pendingRespawns = {}, respawnTimers = [];

  var crankAnim = { active: false, t: 0, dur: 0.42, pickedWorkId: null, triggered: false };
  var flapAnim = { t: 0, active: false };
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

    // 底部展示台底座
    var deckBase = new THREE.Mesh(new THREE.BoxGeometry(1, 0.28, 1), matDarkMetal);
    deckBase.receiveShadow = true;
    machineRoot.add(deckBase);

    // 中心转盘装饰
    turntableGroup = new THREE.Group();
    turntableGroup.position.set(0, BOX_FLOOR_Y + 0.01, 0);
    var disc = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.54, 0.05, 42), matBrushed);
    disc.receiveShadow = true;
    turntableGroup.add(disc);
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

    // 背景背板（含柔和网格与 SERIES 01 标识）
    var backPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({
        map: makeBackboardTexture(), roughness: 0.58, metalness: 0.12
      })
    );
    backPlane.receiveShadow = true;
    machineRoot.add(backPlane);

    // 顶部与底部极细金属框条
    var topBeam = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), matDarkMetal);
    machineRoot.add(topBeam);

    var ledBar = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.04, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xdfe9ff, emissive: 0x9ecbff, emissiveIntensity: 0.85 })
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

    // 去除整屏前窗反光雾面，保留极窄的上下金属边框高光线条
    var frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ visible: false }));
    machineRoot.add(frontGlass);

    var topEdge = new THREE.Mesh(new THREE.BoxGeometry(1, 0.022, 0.022), matGlassEdge);
    var botEdge = new THREE.Mesh(new THREE.BoxGeometry(1, 0.022, 0.022), matGlassEdge);
    machineRoot.add(topEdge);
    machineRoot.add(botEdge);

    chamberParts = {
      deckBase: deckBase,
      backPlane: backPlane,
      topBeam: topBeam,
      ledBar: ledBar,
      leftPillar: leftPillar,
      rightPillar: rightPillar,
      leftGlass: leftGlass,
      rightGlass: rightGlass,
      frontGlass: frontGlass,
      topEdge: topEdge,
      botEdge: botEdge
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

    chamberParts.backPlane.scale.set(spanW + 0.4, spanH + 0.4, 1);
    chamberParts.backPlane.position.set(0, midY, -BOX_HALF_Z - 0.08);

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

    var gemStep = Math.min(0.56, spanW * 0.11);
    for (var gi = 0; gi < gemMeshes.length; gi++) {
      var offsetIdx = gi - (gemMeshes.length - 1) * 0.5;
      gemMeshes[gi].position.set(offsetIdx * gemStep, BOX_FLOOR_Y - 0.11, BOX_HALF_Z + 0.31);
    }
  }

  /* ---------- 共享几何体与 3D 扭蛋球构建 ---------- */
  function initSharedAssets() {
    texLoader = new THREE.TextureLoader();

    for (var i = 0; i < WORKS.length; i++) {
      var w = WORKS[i];
      if (w.isArchive) {
        workTextures[w.id] = makeArchiveCoreTexture();
      } else if (w.preview) {
        var t = texLoader.load(w.preview, function () {
          needsRender = true; if (mounted && isReduced()) renderFrame(0);
        });
        t.colorSpace = THREE.SRGBColorSpace;
        workTextures[w.id] = t;
      }
      if (w.cirnoAssets) {
        for (var j = 0; j < w.cirnoAssets.length; j++) {
          var ct = texLoader.load(w.cirnoAssets[j], function () { needsRender = true; });
          ct.colorSpace = THREE.SRGBColorSpace;
          cirnoTextures.push(ct);
        }
      }
    }

    sharedGeo.upperDome = new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
    sharedGeo.lowerDome = new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    sharedGeo.innerRefract = new THREE.SphereGeometry(0.90, 22, 14);
    sharedGeo.seamOuter = new THREE.TorusGeometry(0.995, 0.044, 10, 40);
    sharedGeo.seamOuter.rotateX(Math.PI / 2);
    sharedGeo.seamInner = new THREE.TorusGeometry(0.96, 0.022, 8, 36);
    sharedGeo.seamInner.rotateX(Math.PI / 2);
    sharedGeo.airHole = new THREE.TorusGeometry(0.065, 0.014, 8, 16);
    sharedGeo.airHole.rotateX(Math.PI / 2);
    sharedGeo.coinCyl = new THREE.CylinderGeometry(CORE_RATIO, CORE_RATIO, 0.11, 28);
    sharedGeo.coinCyl.rotateX(Math.PI / 2);
    sharedGeo.cirnoPlane = new THREE.PlaneGeometry(CORE_RATIO * 2.05, CORE_RATIO * 2.05);
    sharedGeo.chargeRing = new THREE.RingGeometry(1.12, 1.24, 36);
    sharedGeo.debrisUpper = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    sharedGeo.debrisLower = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    sharedGeo.debrisSeam = new THREE.TorusGeometry(0.99, 0.055, 6, 20);
    sharedGeo.debrisSeam.rotateX(Math.PI / 2);
    sharedGeo.debrisCore = new THREE.OctahedronGeometry(0.46, 0);
    sharedGeo.spark = new THREE.OctahedronGeometry(0.055, 0);

    var grainTex = makeMicroGrainTexture();
    sharedMat.contactShadow = new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(), transparent: true, opacity: 0.55,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
    });
    sharedGeo.shadowPlane = new THREE.PlaneGeometry(1, 1);

    // Three.js r174 真实物理光学玻璃上盖（IOR 1.49 折射 + 厚度色散 + 薄膜虹彩）
    sharedMat.clearDome = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.96,
      opacity: 1.0,
      transparent: false,
      roughness: 0.04,
      metalness: 0.0,
      ior: 1.49,
      thickness: 0.42,
      attenuationColor: new THREE.Color(0xdcf2ff),
      attenuationDistance: 4.5,
      specularIntensity: 1.0,
      specularColor: new THREE.Color(0xffffff),
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      iridescence: 0.24,
      iridescenceIOR: 1.32,
      envMapIntensity: 1.65,
      depthWrite: true
    });
    sharedMat.seamWhite = new THREE.MeshStandardMaterial({
      color: 0xe8e4da, roughness: 0.28, roughnessMap: grainTex, metalness: 0.08
    });
    sharedMat.airHole = new THREE.MeshStandardMaterial({
      color: 0x202530, roughness: 0.45, metalness: 0.35, transparent: true, opacity: 0.65
    });
    sharedMat.acrylicRim = new THREE.MeshStandardMaterial({
      color: 0xc2ccd9, roughness: 0.16, metalness: 0.90, envMapIntensity: 1.3
    });
    sharedGeo.badgeBezel = new THREE.TorusGeometry(CORE_RATIO, 0.036, 10, 32);

    sharedMat.workLower = {};
    sharedMat.workCore = {};
    sharedMat.workBack = {};
    sharedMat.workSpark = {};
    for (var k = 0; k < WORKS.length; k++) {
      var wk = WORKS[k];
      // 不透明高光注塑底壳，确保进入透射缓冲并拥有实沉立体明暗
      sharedMat.workLower[wk.id] = new THREE.MeshPhysicalMaterial({
        color: wk.shellHex, emissive: wk.emissiveHex, emissiveIntensity: 0.02,
        roughness: 0.24, roughnessMap: grainTex, bumpMap: grainTex, bumpScale: 0.008,
        metalness: 0.04, clearcoat: 0.94, clearcoatRoughness: 0.09,
        envMapIntensity: 1.25, side: THREE.DoubleSide
      });
      sharedMat.workBack[wk.id] = new THREE.MeshStandardMaterial({
        map: makeCoinBackTexture(wk), roughness: 0.28, metalness: 0.22
      });
      sharedMat.workSpark[wk.id] = new THREE.MeshBasicMaterial({
        color: wk.shellHex, transparent: true, opacity: 0.95
      });
      if (wk.id === 'cirno') {
        // 设为不透明 alphaTest 裁剪，让琪露诺立牌能被玻璃上盖物理折射出来
        sharedMat.workCore[wk.id] = new THREE.MeshStandardMaterial({
          map: workTextures[wk.id], transparent: false, alphaTest: 0.45,
          roughness: 0.32, metalness: 0.04, side: THREE.DoubleSide
        });
      } else {
        sharedMat.workCore[wk.id] = new THREE.MeshStandardMaterial({
          map: workTextures[wk.id], roughness: 0.22, metalness: 0.06
        });
      }
    }
  }

  function createMasterMesh(work) {
    var root = new THREE.Group();
    var shellGroup = new THREE.Group();

    var lower = new THREE.Mesh(sharedGeo.lowerDome, sharedMat.workLower[work.id]);
    lower.castShadow = true;
    lower.renderOrder = 4;
    shellGroup.add(lower);

    var seam = new THREE.Mesh(sharedGeo.seamOuter, sharedMat.workLower[work.id]);
    seam.renderOrder = 5;
    shellGroup.add(seam);

    var seamLip = new THREE.Mesh(sharedGeo.seamInner, sharedMat.seamWhite);
    seamLip.position.y = 0.032;
    seamLip.renderOrder = 5;
    shellGroup.add(seamLip);

    var upper = new THREE.Mesh(sharedGeo.upperDome, sharedMat.clearDome);
    upper.renderOrder = 6;
    shellGroup.add(upper);

    for (var hi = -1; hi <= 1; hi += 2) {
      var hole = new THREE.Mesh(sharedGeo.airHole, sharedMat.airHole);
      hole.position.set(hi * 0.24, 0.94, 0);
      hole.rotation.z = -hi * 0.24;
      hole.renderOrder = 7;
      shellGroup.add(hole);
    }

    root.add(shellGroup);

    var coreGroup = new THREE.Group();
    if (work.id === 'cirno') {
      var cPlane = new THREE.Mesh(sharedGeo.cirnoPlane, sharedMat.workCore[work.id]);
      cPlane.renderOrder = 2;
      coreGroup.add(cPlane);
    } else {
      var coin = new THREE.Mesh(sharedGeo.coinCyl, [
        sharedMat.acrylicRim,
        sharedMat.workCore[work.id],
        sharedMat.workBack[work.id]
      ]);
      coin.renderOrder = 2;
      coreGroup.add(coin);
      var bezelF = new THREE.Mesh(sharedGeo.badgeBezel, sharedMat.acrylicRim);
      bezelF.position.z = 0.052;
      bezelF.renderOrder = 2;
      coreGroup.add(bezelF);
      var bezelB = new THREE.Mesh(sharedGeo.badgeBezel, sharedMat.acrylicRim);
      bezelB.position.z = -0.052;
      bezelB.renderOrder = 2;
      coreGroup.add(bezelB);
    }
    root.add(coreGroup);

    var ringMat = new THREE.MeshBasicMaterial({
      color: work.shellHex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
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

    if (work.id === 'cirno' && cirnoTextures.length) {
      var tex = cirnoTextures[Math.floor(Math.random() * cirnoTextures.length)];
      var mat = new THREE.MeshStandardMaterial({
        map: tex, transparent: false, alphaTest: 0.45,
        roughness: 0.30, metalness: 0.08, side: THREE.DoubleSide
      });
      var card = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), mat);
      card.castShadow = false;
      shellGroup.add(card);
    } else {
      var lo = new THREE.Mesh(sharedGeo.debrisLower, sharedMat.workLower[work.id]);
      lo.castShadow = false;
      shellGroup.add(lo);
      var up = new THREE.Mesh(sharedGeo.debrisUpper, sharedMat.clearDome);
      up.renderOrder = 6;
      shellGroup.add(up);
      var sm = new THREE.Mesh(sharedGeo.debrisSeam, sharedMat.seamWhite);
      shellGroup.add(sm);
      var core = new THREE.Mesh(sharedGeo.debrisCore, new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: work.shellHex, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.3
      }));
      shellGroup.add(core);
    }

    root.add(shellGroup);

    var ringMat = new THREE.MeshBasicMaterial({
      color: work.shellHex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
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

  function explodeBody(target) {
    var idx = bodies.indexOf(target);
    if (idx === -1) return;

    var cx = target.x, cy = target.y, cz = target.z;
    var wasMaster = target.isMaster;
    var workId = target.workId;
    var baseR = target.r;

    removeBodyAt(idx);
    burstCount++;
    updateCounterTex();

    var count = wasMaster ? (5 + (Math.random() < 0.5 ? 1 : 0)) : (4 + (Math.random() < 0.5 ? 1 : 0));
    var scalePool = wasMaster
      ? [0.56, 0.72, 0.90, 1.10, 1.28, 0.66]
      : [0.54, 0.70, 0.88, 1.08, 1.24];

    for (var i = 0; i < count; i++) {
      var a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      var sp = 2.6 + Math.random() * 2.8;
      var sc = scalePool[i % scalePool.length] * (0.94 + Math.random() * 0.12);
      var ox = Math.max(-BOX_HALF_X + 0.3, Math.min(BOX_HALF_X - 0.3, cx + Math.cos(a) * 0.25));
      var oy = Math.max(BOX_FLOOR_Y + 0.3, Math.min(BOX_TOP_Y - 0.3, cy + 0.12));
      var oz = Math.max(-BOX_HALF_Z + 0.3, Math.min(BOX_HALF_Z - 0.3, cz + Math.sin(a) * 0.22));
      spawnDebris(workId, ox, oy, oz, Math.cos(a) * sp, 2.4 + Math.random() * 2.5, Math.sin(a) * sp * 0.75, sc);
    }

    applyRadialBlast(cx, cy, cz, baseR * 4.5, 4.5, null);
    emitSparks(cx, cy, cz, wasMaster ? 22 : 14, workId);
    playShatterSound(wasMaster);

    if (wasMaster) scheduleRespawn(workId);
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

  function openCard(workId) {
    var work = WORK_BY_ID[workId];
    if (!work || !cardEl) return;
    selectedWorkId = workId;
    lastDrawnWorkId = workId;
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
          '<button type="button" class="cap-card-close" aria-label="关闭蛋纸说明书">×</button>' +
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
              '<span class="cap-card-tip">长按 3D 扭蛋蓄力炸蛋 · 1.5s 自动补货</span>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="cap-card-close" aria-label="关闭蛋纸说明书">×</button>' +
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
    if (!mounted || crankAnim.active) return;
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

  function pickAt(e) {
    var p = pointerToNDC(e);
    raycaster.setFromCamera(new THREE.Vector2(p.ndcX, p.ndcY), camera);

    var uiMeshes = [];
    if (crankHitMesh) uiMeshes.push(crankHitMesh);
    if (flapHitMesh) uiMeshes.push(flapHitMesh);
    for (var gi = 0; gi < gemMeshes.length; gi++) uiMeshes.push(gemMeshes[gi]);
    var uiHits = raycaster.intersectObjects(uiMeshes, false);
    if (uiHits.length) {
      return { kind: uiHits[0].object.userData.hitKind, workId: uiHits[0].object.userData.workId || null };
    }

    var bestMaster = null, bestMasterT = Infinity;
    var bestDebris = null, bestDebrisT = Infinity;
    var ro = raycaster.ray.origin, rd = raycaster.ray.direction;
    var worldPos = new THREE.Vector3();

    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      worldPos.set(b.x, b.y, b.z);
      if (machineRoot) machineRoot.localToWorld(worldPos);
      var ocx = ro.x - worldPos.x, ocy = ro.y - worldPos.y, ocz = ro.z - worldPos.z;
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

  function onPointerDown(e) {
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

      var camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      var bWorld = new THREE.Vector3(b.x, b.y, b.z);
      if (machineRoot) machineRoot.localToWorld(bWorld);
      dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), bWorld);

      wakeBody(b);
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
      canvas.style.cursor = (hit.kind === 'body' || hit.kind === 'gem') ? 'pointer' : 'default';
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
      if (drag.mode === 'body') canvas.style.cursor = 'grabbing';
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
    drag.mode = 'none'; drag.body = null; drag.pointerId = -1;
    canvas.style.cursor = 'default';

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
    if (e.key === 'Escape' && selectedWorkId) closeCard();
  }

  function updateHoldCharge(now) {
    if (drag.mode !== 'body' || !drag.body || drag.moved || drag.exploded) return;
    var b = drag.body;
    var elapsed = now - drag.downAt;
    if (elapsed < HOLD_MIN_VISUAL) return;

    var p = Math.min(1, (elapsed - HOLD_MIN_VISUAL) / (HOLD_DURATION - HOLD_MIN_VISUAL));
    b.charge = p;
    applyScale(b, b.baseScale * (1 + p * 0.34));
    wakeAround(b.x, b.y, b.z, b.r * 2.5);

    if (p >= 1) {
      drag.exploded = true;
      drag.mode = 'none';
      drag.body = null;
      explodeBody(b);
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
    if (!mounted || !stageEl || !renderer || !camera) return;
    var rect = stageEl.getBoundingClientRect();
    canvasRectCache.left = rect.left;
    canvasRectCache.top = rect.top;
    W = Math.max(300, Math.round(rect.width));
    H = Math.max(420, Math.round(rect.height));
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(W, H);
    }
    if (bloomPass) {
      bloomPass.resolution.set(W, H);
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
    var lerpK = Math.min(1, dt * 5.8 || 1);
    cam.yaw += (cam.targetYaw - cam.yaw) * lerpK;
    cam.pitch += (cam.targetPitch - cam.pitch) * lerpK;
    cam.dist += (cam.targetDist - cam.dist) * lerpK;
    cam.curPtrX += (cam.ptrX - cam.curPtrX) * lerpK;
    cam.curPtrY += (cam.ptrY - cam.curPtrY) * lerpK;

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
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function tick(ts) {
    if (!mounted) { raf = 0; return; }
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.06, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    if (!isReduced() && inViewport && !document.hidden) {
      updateHoldCharge(performance.now());
      var active = needsRender || crankAnim.active || flapAnim.active || shakeTime > 0 || sparks.length > 0 || drag.mode !== 'none' ||
        Math.abs(cam.ptrX - cam.curPtrX) > 0.0015 || Math.abs(cam.ptrY - cam.curPtrY) > 0.0015 ||
        Math.abs(cam.targetYaw - cam.yaw) > 0.0005 || Math.abs(cam.targetPitch - cam.pitch) > 0.0005 || Math.abs(cam.targetDist - cam.dist) > 0.002;
      if (!active) {
        for (var bi = 0; bi < bodies.length; bi++) {
          var bb = bodies[bi];
          if (!bb.asleep || bb.spawnPop < 1 || Math.abs(bb.swayZ) > 0.002 || Math.abs(bb.swayZVel) > 0.004 || Math.abs(bb.swayX) > 0.002 || Math.abs(bb.swayXVel) > 0.004) {
            active = true; break;
          }
        }
      }
      if (active) {
        stepPhysics(dt);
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
    resetBtn = document.getElementById('mode-reset');
    crankHudBtn = document.getElementById('gacha-crank');
    viewResetBtn = document.getElementById('gacha-view-reset');
    if (!stageEl || !canvas) return;

    mounted = true;
    raycaster = new THREE.Raycaster();
    dragPlane = new THREE.Plane();

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
    keyLight.shadow.mapSize.set(1024, 1024);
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
    closeCard();
    for (var i = bodies.length - 1; i >= 0; i--) removeBodyAt(i);
    sparks.length = 0;
    if (labelsEl) labelsEl.innerHTML = '';
    labelPool = {};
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
    turnCrank: triggerCrankTurn,
    resetCamera: resetCamera,
    reset: resetScene,
    closeCard: closeCard
  };

  if (window.__HOME_MODES && typeof window.__HOME_MODES.register === 'function') {
    window.__HOME_MODES.register('capsule', {
      order: 1,
      code: '01',
      label: '3D 作品扭蛋机',
      shortLabel: '3D 扭蛋机',
      hasReset: true,
      mount: mount,
      unmount: unmount
    });
    window.__HOME_MODES.boot();
  }
})();
