// controls-input.js - keyboard and mouse flight controls.
// Arrows / A,D pitch and roll, Q,E rudder, W,S or Shift/Ctrl throttle,
// mouse drag steers, wheel trims throttle, Space drops cargo, C camera,
// P pause, H help, M mute, R restart, 1/2/3 pick a mission.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});

  function createInput(canvas, hooks) {
    var input = {
      keys: {}, pitch: 0, roll: 0, yaw: 0,
      throttleDelta: 0, throttleSet: null,
      dropPressed: false, dragging: false,
      dragPitch: 0, dragRoll: 0, lastX: 0, lastY: 0
    };

    window.addEventListener('keydown', function (event) {
      var key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(key) >= 0) event.preventDefault();
      if (!input.keys[key]) hooks.onKeyTap(key);
      input.keys[key] = true;
      if (key === ' ') input.dropPressed = true;
    });
    window.addEventListener('keyup', function (event) {
      input.keys[event.key.toLowerCase()] = false;
    });
    window.addEventListener('blur', function () { input.keys = {}; });

    canvas.addEventListener('pointerdown', function (event) {
      input.dragging = true;
      input.lastX = event.clientX; input.lastY = event.clientY;
      hooks.onPointerDown(event.clientX, event.clientY);
    });
    window.addEventListener('pointermove', function (event) {
      if (!input.dragging) return;
      var dx = event.clientX - input.lastX;
      var dy = event.clientY - input.lastY;
      input.lastX = event.clientX; input.lastY = event.clientY;
      if (hooks.onPointerDrag(event.clientX, event.clientY)) return;
      input.dragRoll = clamp(input.dragRoll + dx * 0.006, -1, 1);
      input.dragPitch = clamp(input.dragPitch - dy * 0.005, -1, 1);
    });
    window.addEventListener('pointerup', function () {
      input.dragging = false;
      hooks.onPointerUp();
    });
    canvas.addEventListener('wheel', function (event) {
      event.preventDefault();
      hooks.onWheel(event.deltaY < 0 ? 0.06 : -0.06);
    }, { passive: false });

    return input;
  }

  // Fold held keys and mouse drag into one control sample per frame.
  function sampleControls(input) {
    var k = input.keys;
    var pitch = (k['arrowup'] ? 1 : 0) - (k['arrowdown'] ? 1 : 0);
    var roll = (k['arrowright'] || k['d'] ? 1 : 0) - (k['arrowleft'] || k['a'] ? 1 : 0);
    var yaw = (k['e'] ? 1 : 0) - (k['q'] ? 1 : 0);
    var throttleDelta = 0;
    if (k['w'] || k['shift']) throttleDelta += 0.55;
    if (k['s'] || k['control']) throttleDelta -= 0.55;
    if (pitch === 0) pitch = input.dragPitch;
    if (roll === 0) roll = input.dragRoll;
    input.dragPitch *= 0.94;
    input.dragRoll *= 0.94;
    var sample = {
      pitch: pitch, roll: roll, yaw: yaw,
      throttleDelta: throttleDelta,
      throttleSet: input.throttleSet
    };
    input.throttleSet = null;
    return sample;
  }

  function clamp(value, lo, hi) { return Math.min(hi, Math.max(lo, value)); }

  SB.Input = { createInput: createInput, sampleControls: sampleControls };
})();
