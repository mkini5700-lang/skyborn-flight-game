// main-loop.js - Skyborn: Island Courier. Wires the world, physics,
// missions, input, audio, renderer, aircraft and HUD into one game loop,
// owns the menu / pause / help / end states, score popups, exhaust
// particles and the falling cargo crate. Deterministic ?shot= scenes
// (cover, cockpit, ring, landing) pose the real game for screenshots.
(function () {
  'use strict';
  var SB = window.Skyborn;
  var World = SB.World;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var statusLine = document.getElementById('status');
  var width = 1280, height = 720;

  var state = {
    plane: SB.Physics.createPlane(),
    mission: SB.Missions.createMissionState(),
    view: 'chase',
    score: 0,
    best: loadBest(),
    paused: false,
    showHelp: false,
    particles: [],
    popups: [],
    cargoDrop: null,
    endHeadline: '',
    camera: null,
    shotMode: null
  };
  var audio = SB.Audio.createAudio();
  var throttlingByMouse = false;

  function loadBest() {
    try { return parseInt(window.localStorage.getItem('skyborn-best') || '0', 10) || 0; }
    catch (err) { return 0; }
  }
  function saveBest() {
    try { window.localStorage.setItem('skyborn-best', String(state.best)); } catch (err) { /* private mode */ }
  }

  function resizeCanvas() {
    var ratio = Math.min(window.devicePixelRatio || 1, 1.25);
    width = window.innerWidth; height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // ---- starting and restarting jobs ----------------------------------------
  function beginMission(number) {
    state.plane.fuel = 100;
    state.plane.hull = 100;
    state.paused = false;
    state.showHelp = false;
    state.cargoDrop = null;
    SB.Missions.startMission(state.mission, number, state.plane);
    announce(SB.Missions.MISSION_NAMES[number] + ' started. ' + state.mission.message);
  }

  function nextMission() {
    state.mission.round++;
    beginMission(state.mission.number % 3 + 1);
  }

  function addScore(points, label) {
    if (!points) return;
    state.score += points;
    if (state.score > state.best) { state.best = state.score; saveBest(); }
    state.popups.push({ text: '+' + points.toLocaleString('en-US') + (label ? '  ' + label : ''), age: 0 });
  }

  function announce(message) { statusLine.textContent = message; }

  // ---- input hooks ----------------------------------------------------------
  var input = SB.Input.createInput(canvas, {
    onKeyTap: function (key) {
      SB.Audio.ensureAudioStarted(audio);
      if (key === 'c') state.view = state.view === 'chase' ? 'cockpit' : 'chase';
      else if (key === 'p' && state.mission.phase === 'flying') state.paused = !state.paused;
      else if (key === 'h') state.showHelp = !state.showHelp;
      else if (key === 'm') audio.muted = !audio.muted;
      else if (key === '1' || key === '2' || key === '3') beginMission(parseInt(key, 10));
      else if (key === 'r' && state.mission.phase !== 'menu') beginMission(state.mission.number);
      else if (key === 'enter') {
        if (state.mission.phase === 'menu') beginMission(1);
        else if (state.mission.phase === 'complete') nextMission();
        else if (state.mission.phase === 'failed') beginMission(state.mission.number);
      }
    },
    onPointerDown: function (x, y) {
      SB.Audio.ensureAudioStarted(audio);
      if (state.mission.phase === 'menu') {
        var cards = SB.HUD.missionCardRects(width, height);
        for (var i = 0; i < cards.length; i++) {
          var card = cards[i];
          if (x >= card.x && x <= card.x + card.w && y >= card.y && y <= card.y + card.h) {
            beginMission(i + 1);
            return;
          }
        }
        return;
      }
      var rect = SB.HUD.throttleBarRect(width, height);
      if (state.view === 'chase' && x >= rect.x - 14 && x <= rect.x + rect.w + 14
          && y >= rect.y - 16 && y <= rect.y + rect.h + 16) {
        throttlingByMouse = true;
        input.throttleSet = clamp01((x - rect.x) / rect.w);
      }
    },
    onPointerDrag: function (x) {
      if (!throttlingByMouse) return false;
      var rect = SB.HUD.throttleBarRect(width, height);
      input.throttleSet = clamp01((x - rect.x) / rect.w);
      return true;
    },
    onPointerUp: function () { throttlingByMouse = false; },
    onWheel: function (delta) {
      SB.Audio.ensureAudioStarted(audio);
      state.plane.throttle = clamp01(state.plane.throttle + delta);
    }
  });

  function clamp01(value) { return Math.min(1, Math.max(0, value)); }

  // ---- events from physics and missions ------------------------------------
  function handleEvents(events) {
    for (var i = 0; i < events.length; i++) {
      var event = events[i];
      if (event.type === 'ring') {
        SB.Audio.playRingChime(audio, event.accuracy);
        announce('Ring ' + event.index + ' clean.');
      } else if (event.type === 'delivery') {
        SB.Audio.playDeliveryChime(audio);
        state.cargoDrop = { x: state.plane.x, y: state.plane.y - 6, z: state.plane.z, vy: -4 };
        announce('Cargo delivered. Land home on runway 36.');
      } else if (event.type === 'touchdown') {
        SB.Audio.playTouchdownThump(audio, event.sinkRate < -4.5);
        addScore(SB.Missions.onTouchdown(state.mission, event, events), 'landing');
        announce('Touchdown: ' + state.mission.lastLandingGrade + '.');
      } else if (event.type === 'rough-touchdown') {
        SB.Audio.playTouchdownThump(audio, true);
        SB.Missions.say(state.mission, 'Rough arrival. Hull took a knock; taxi gently.');
      } else if (event.type === 'takeoff') {
        SB.Missions.say(state.mission, 'Airborne. Gear is fixed down - mind the drag at speed.');
      } else if (event.type === 'damage' && event.amount >= 8) {
        SB.Missions.say(state.mission, 'Hull damage: ' + event.reason + '.');
      } else if (event.type === 'denied') {
        SB.Audio.playDenied(audio);
      } else if (event.type === 'edge-of-chart') {
        if (!state.edgeWarnedAt || performance.now() - state.edgeWarnedAt > 9000) {
          state.edgeWarnedAt = performance.now();
          SB.Missions.say(state.mission, 'Edge of the chart - turn back toward the islands.');
        }
      } else if (event.type === 'crash') {
        SB.Audio.playCrash(audio);
        state.mission.phase = 'failed';
        state.endHeadline = 'Down: ' + event.reason;
        announce(state.endHeadline);
      } else if (event.type === 'mission-complete') {
        SB.Audio.playMissionFanfare(audio);
        state.endHeadline = event.headline;
        announce(event.headline);
      } else if (event.type === 'mission-failed') {
        state.endHeadline = 'Job failed: ' + event.reason;
        announce(state.endHeadline);
      }
    }
  }

  // ---- particles and cargo ---------------------------------------------------
  function emitParticles(dt) {
    var plane = state.plane;
    if (!plane.crashed && plane.throttle > 0.08 && state.mission.phase === 'flying') {
      var backX = plane.x - Math.sin(plane.heading) * 16;
      var backZ = plane.z - Math.cos(plane.heading) * 16;
      state.particles.push({
        x: backX + (Math.random() - 0.5) * 3, y: plane.y - 1.5,
        z: backZ + (Math.random() - 0.5) * 3,
        life: 0.85, size: 2.6 + plane.throttle * 3
      });
      if (Math.abs(plane.roll) > 0.72) {
        var sideX = Math.cos(plane.heading), sideZ = -Math.sin(plane.heading);
        for (var s = -1; s <= 1; s += 2) {
          state.particles.push({
            x: plane.x + sideX * s * 17, y: plane.y + 1, z: plane.z + sideZ * s * 17,
            life: 0.6, size: 1.8
          });
        }
      }
    }
    for (var i = state.particles.length - 1; i >= 0; i--) {
      state.particles[i].life -= dt * 0.85;
      state.particles[i].y += dt * 2.2;
      state.particles[i].size += dt * 5;
      if (state.particles[i].life <= 0) state.particles.splice(i, 1);
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
    if (state.cargoDrop) {
      var drop = state.cargoDrop;
      drop.vy = Math.max(drop.vy - dt * 3.2, -11);
      drop.y += drop.vy * dt;
      drop.x += Math.sin(performance.now() * 0.001) * dt * 4;
      if (drop.y <= Math.max(World.terrainHeight(drop.x, drop.z), 0) + 3) state.cargoDrop = null;
    }
  }

  function drawPopups(dt) {
    for (var i = state.popups.length - 1; i >= 0; i--) {
      var popup = state.popups[i];
      popup.age += dt;
      if (popup.age > 2.1) { state.popups.splice(i, 1); continue; }
      var alpha = Math.max(0, 1 - popup.age / 2.1);
      ctx.fillStyle = 'rgba(255,196,0,' + alpha + ')';
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 8;
      ctx.fillText(popup.text, width / 2, height * 0.3 - popup.age * 42);
      ctx.shadowBlur = 0;
    }
  }

  // ---- menu demo flight -------------------------------------------------------
  function poseMenuFlight(time) {
    var angle = time * 0.045;
    var radius = 2650;
    state.plane.x = Math.cos(angle) * radius;
    state.plane.z = Math.sin(angle) * radius - 300;
    state.plane.y = 400 + Math.sin(time * 0.3) * 26;
    state.plane.heading = World.wrapAngle(Math.atan2(-Math.sin(angle), Math.cos(angle)) + Math.PI);
    state.plane.roll = 0.34;
    state.plane.pitch = 0.02;
    state.plane.speedKt = 128;
    state.plane.throttle = 0.7;
  }

  // ---- deterministic screenshot poses -----------------------------------------
  function poseShotScene(name) {
    state.shotMode = name;
    state.mission.phase = 'flying';
    state.mission.messageTime = 99;
    if (name === 'cover') {
      state.mission.number = 1; state.mission.ringIndex = 0;
      state.score = 2450; state.mission.timeLeft = 132;
      SB.Physics.placePlaneAirborne(state.plane, -330, 332, -1500, 0.27, 138);
      state.plane.throttle = 0.72; state.plane.fuel = 78; state.plane.hull = 96;
      state.plane.roll = 0.3; state.plane.pitch = 0.05;
      state.mission.message = 'Gold ring ahead - thread it, then bank for ring 2.';
    } else if (name === 'cockpit') {
      state.view = 'cockpit';
      state.mission.number = 1; state.mission.ringIndex = 2;
      state.score = 5120; state.mission.timeLeft = 104;
      SB.Physics.placePlaneAirborne(state.plane, 1050, 458, 1050, 0.86, 134);
      state.plane.throttle = 0.74; state.plane.fuel = 71; state.plane.hull = 92;
      state.plane.roll = 0.22; state.plane.pitch = 0.04;
      state.mission.message = 'Ring 3 over the east ridge - instruments lit, power set.';
    } else if (name === 'ring') {
      state.mission.number = 1; state.mission.ringIndex = 5;
      state.score = 6980; state.mission.timeLeft = 78;
      SB.Physics.placePlaneAirborne(state.plane, -2050, 442, 985, -2.57, 146);
      state.plane.throttle = 0.8; state.plane.fuel = 64; state.plane.hull = 88;
      state.plane.roll = -0.3; state.plane.pitch = -0.02;
      state.mission.message = 'Ring 6 of 8 - line up the gold hoop, mind the ridge.';
    } else if (name === 'landing') {
      state.mission.number = 3; state.mission.ringIndex = 0;
      state.score = 8340; state.mission.timeLeft = 96;
      SB.Physics.placePlaneAirborne(state.plane, 172, 58, -1180, -0.09, 86);
      state.plane.throttle = 0.38; state.plane.fuel = 57; state.plane.hull = 94;
      state.plane.roll = -0.14; state.plane.pitch = -0.05;
      state.mission.message = 'Runway 36 ahead - two white, two red PAPI means on slope.';
    }
    if (state.score > state.best) state.best = state.score;
  }

  var shotParam = new URLSearchParams(window.location.search).get('shot');
  if (shotParam && ['cover', 'cockpit', 'ring', 'landing'].indexOf(shotParam) >= 0) {
    poseShotScene(shotParam);
  }

  // ---- the loop ----------------------------------------------------------------
  var lastTimestamp = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - lastTimestamp) / 1000);
    lastTimestamp = now;
    var time = now / 1000;
    var mission = state.mission;

    if (state.shotMode) {
      // Posed scene: the real renderer and HUD, physics held still.
    } else if (mission.phase === 'menu') {
      poseMenuFlight(time);
      emitParticles(dt);
    } else if (!state.paused && !state.showHelp && mission.phase === 'flying') {
      var events = [];
      var controls = SB.Input.sampleControls(input);
      SB.Physics.stepPlane(state.plane, controls, dt, events);
      var gained = SB.Missions.updateMission(mission, state.plane, dt, events, input.dropPressed);
      if (gained) addScore(gained, mission.number === 1 ? 'ring' : 'delivery');
      input.dropPressed = false;
      handleEvents(events);
      emitParticles(dt);
    }

    SB.Audio.updateEngineSound(audio, state.plane, time);
    state.camera = SB.Renderer.makeCamera(state.plane, state.view, width, height);
    SB.Renderer.drawScene(ctx, width, height, state, time);
    SB.Aircraft.drawFallingCargo(ctx, state.camera, state.cargoDrop);
    if (state.view === 'cockpit') {
      SB.Aircraft.drawCockpitFrame(ctx, width, height, state.plane, time);
    } else {
      SB.Aircraft.drawChasePlane(ctx, width, height, state.plane, mission, time);
    }

    if (mission.phase === 'menu') {
      SB.HUD.drawMenu(ctx, width, height, state);
    } else {
      SB.HUD.drawHud(ctx, width, height, state, time);
      drawPopups(state.paused ? 0 : dt);
      if (mission.phase === 'complete' || mission.phase === 'failed') {
        SB.HUD.drawEndOverlay(ctx, width, height, state);
      } else if (state.paused) {
        SB.HUD.drawPauseOverlay(ctx, width, height);
      }
    }
    if (state.showHelp) SB.HUD.drawHelpOverlay(ctx, width, height);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
