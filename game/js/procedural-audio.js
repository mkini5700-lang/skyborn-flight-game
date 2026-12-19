// procedural-audio.js - every sound is synthesized with WebAudio:
// engine hum that follows throttle and airspeed, wind rush, ring chimes,
// stall warning, touchdown thump and mission fanfare. Nothing is loaded,
// and nothing starts until the player first presses a key or clicks.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});

  function createAudio() {
    return { ctx: null, engineOsc: null, engineGain: null, windGain: null, muted: false, alarmAt: 0 };
  }

  function ensureAudioStarted(audio) {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = new AC();
    audio.ctx = ctx;

    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 2;
    var gain = ctx.createGain(); gain.gain.value = 0;
    var oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 62;
    var oscB = ctx.createOscillator(); oscB.type = 'square'; oscB.frequency.value = 31;
    var gainB = ctx.createGain(); gainB.gain.value = 0.5;
    oscA.connect(filter); oscB.connect(gainB); gainB.connect(filter);
    filter.connect(gain); gain.connect(ctx.destination);
    oscA.start(); oscB.start();
    audio.engineOsc = oscA; audio.engineOscB = oscB;
    audio.engineGain = gain; audio.engineFilter = filter;

    var noise = ctx.createBufferSource();
    var buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer; noise.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    var windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
    noise.start();
    audio.windGain = windGain;
  }

  function updateEngineSound(audio, plane, time) {
    if (!audio.ctx) return;
    var t = audio.ctx.currentTime;
    var level = audio.muted ? 0 : 0.028 + plane.throttle * 0.075;
    audio.engineGain.gain.setTargetAtTime(plane.crashed ? 0 : level, t, 0.09);
    var rpm = 52 + plane.throttle * 88 + plane.speedKt * 0.12;
    audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    audio.engineOscB.frequency.setTargetAtTime(rpm / 2, t, 0.06);
    audio.engineFilter.frequency.setTargetAtTime(380 + plane.throttle * 900, t, 0.1);
    audio.windGain.gain.setTargetAtTime(audio.muted ? 0 : Math.min(0.05, plane.speedKt * 0.00032), t, 0.15);
    if (plane.stalled && !audio.muted && time > audio.alarmAt) {
      audio.alarmAt = time + 0.55;
      beep(audio, 880, 0.14, 'square', 0.05);
    }
  }

  function beep(audio, frequency, seconds, type, volume, delay) {
    if (!audio.ctx || audio.muted) return;
    var ctx = audio.ctx;
    var start = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume || 0.08, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(start); osc.stop(start + seconds + 0.02);
  }

  function playRingChime(audio, accuracy) {
    beep(audio, 784, 0.22, 'sine', 0.1);
    beep(audio, 1175, 0.3, 'sine', 0.1, 0.09);
    if (accuracy > 0.7) beep(audio, 1568, 0.38, 'sine', 0.09, 0.18);
  }

  function playDeliveryChime(audio) {
    beep(audio, 659, 0.2, 'triangle', 0.11);
    beep(audio, 880, 0.24, 'triangle', 0.11, 0.12);
    beep(audio, 1319, 0.4, 'triangle', 0.11, 0.24);
  }

  function playTouchdownThump(audio, firm) {
    beep(audio, firm ? 74 : 96, 0.22, 'sine', 0.16);
    beep(audio, 440, 0.1, 'sine', 0.04, 0.05);
  }

  function playCrash(audio) {
    beep(audio, 55, 0.8, 'sawtooth', 0.18);
    beep(audio, 38, 1.1, 'square', 0.14, 0.08);
  }

  function playMissionFanfare(audio) {
    var notes = [523, 659, 784, 1047];
    for (var i = 0; i < notes.length; i++) beep(audio, notes[i], 0.34, 'triangle', 0.11, i * 0.13);
  }

  function playDenied(audio) { beep(audio, 196, 0.18, 'square', 0.06); }

  SB.Audio = {
    createAudio: createAudio,
    ensureAudioStarted: ensureAudioStarted,
    updateEngineSound: updateEngineSound,
    playRingChime: playRingChime,
    playDeliveryChime: playDeliveryChime,
    playTouchdownThump: playTouchdownThump,
    playCrash: playCrash,
    playMissionFanfare: playMissionFanfare,
    playDenied: playDenied
  };
})();
