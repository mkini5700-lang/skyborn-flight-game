// hud-instruments.js - everything the pilot reads: altitude, speed and
// heading tapes, compass, artificial horizon, throttle / fuel / hull
// bars, mission objective with distance and bearing arrow, minimap,
// warnings, and the menu / help / end-of-mission panels. In cockpit view
// the same data becomes a row of lit round gauges on the panel.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});
  var World = SB.World;
  var roundRect = SB.Aircraft.roundRect;

  var INK = '#f2f9ff';
  var CYAN = '#5fe3ff';
  var AMBER = '#ffc400';
  var PANEL = 'rgba(7,24,40,0.72)';
  var PANEL_LINE = 'rgba(110,205,240,0.65)';

  function panel(ctx, x, y, w, h, radius) {
    ctx.fillStyle = PANEL;
    roundRect(ctx, x, y, w, h, radius || 12);
    ctx.fill();
    ctx.strokeStyle = PANEL_LINE;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  function text(ctx, value, x, y, size, colour, align, weight) {
    ctx.fillStyle = colour || INK;
    ctx.font = (weight || 700) + ' ' + size + 'px system-ui, sans-serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y);
  }

  function headingDegrees(plane) {
    var deg = Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360);
    return deg === 0 ? 360 : deg;
  }

  function formatTime(seconds) {
    seconds = Math.max(0, Math.ceil(seconds));
    var m = Math.floor(seconds / 60), s = seconds % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function formatDistance(metres) {
    return metres >= 1000 ? (metres / 1000).toFixed(1) + ' km' : Math.round(metres) + ' m';
  }

  // ---- top bar: title, compass tape, score and clock ----------------------
  function drawTopBar(ctx, width, state) {
    var plane = state.plane, mission = state.mission;
    panel(ctx, 16, 14, 252, 58, 14);
    text(ctx, 'SKYBORN', 32, 36, 27, '#ffffff', 'left', 900);
    text(ctx, SB.Missions.MISSION_NAMES[mission.number] + '  ·  Round ' + mission.round,
      32, 59, 15, CYAN, 'left', 700);

    var tapeW = Math.min(430, width * 0.36), tapeX = width / 2 - tapeW / 2;
    panel(ctx, tapeX, 14, tapeW, 58, 14);
    drawCompassTape(ctx, tapeX + 10, 37, tapeW - 20, plane);
    text(ctx, 'HDG ' + pad3(headingDegrees(plane)) + '°', width / 2, 62, 17, AMBER, 'center', 900);

    panel(ctx, width - 268, 14, 252, 58, 14);
    text(ctx, 'SCORE ' + state.score.toLocaleString('en-US'), width - 32, 36, 24, '#ffffff', 'right', 900);
    var clockColour = mission.timeLeft < 30 ? '#ff5a4d' : CYAN;
    text(ctx, 'TIME ' + formatTime(mission.timeLeft) + '   BEST ' + state.best.toLocaleString('en-US'),
      width - 32, 59, 15, clockColour, 'right', 700);
  }

  function pad3(n) { return (n < 100 ? (n < 10 ? '00' : '0') : '') + n; }

  function drawCompassTape(ctx, x, y, w, plane) {
    var centreDeg = headingDegrees(plane);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y - 18, w, 32); ctx.clip();
    for (var tick = Math.floor((centreDeg - 70) / 10) * 10; tick <= centreDeg + 70; tick += 10) {
      var offset = tick - centreDeg;
      var deg = ((tick % 360) + 360) % 360;
      var px = x + w / 2 + offset * (w / 130);
      var major = deg % 30 === 0;
      ctx.strokeStyle = major ? '#ffffff' : 'rgba(180,220,240,0.6)';
      ctx.lineWidth = major ? 2.4 : 1.4;
      ctx.beginPath(); ctx.moveTo(px, y + 8); ctx.lineTo(px, y + (major ? -4 : 1)); ctx.stroke();
      if (major) {
        var label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
        text(ctx, label, px, y - 11, 14, deg % 90 === 0 ? AMBER : INK, 'center', 900);
      }
    }
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 7, y + 13); ctx.lineTo(x + w / 2 + 7, y + 13);
    ctx.lineTo(x + w / 2, y + 4); ctx.closePath(); ctx.fill();
  }

  // ---- mission objective pill ---------------------------------------------
  function drawObjective(ctx, width, state) {
    var mission = state.mission, plane = state.plane;
    var objective = SB.Missions.currentObjective(mission, plane);
    var dist = SB.Missions.objectiveDistance(mission, plane);
    var bearing = World.bearingTo(plane.x, plane.z, objective.x, objective.z);
    var relative = World.wrapAngle(bearing - plane.heading);
    var label = objective.label + '   ' + formatDistance(dist);
    ctx.font = '800 19px system-ui, sans-serif';
    var w = ctx.measureText(label).width + 86;
    var x = width / 2 - w / 2, y = 84;
    panel(ctx, x, y, w, 40, 20);
    // Bearing arrow: points where to turn to face the objective.
    ctx.save();
    ctx.translate(x + 28, y + 20);
    ctx.rotate(relative);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, label, x + 48, y + 21, 19, '#ffffff', 'left', 800);
  }

  // ---- side tapes: speed and altitude -------------------------------------
  function drawSideTapes(ctx, width, height, state) {
    var plane = state.plane;
    tapeBox(ctx, 16, height * 0.34, 118, 128, 'SPD', Math.round(plane.speedKt), 'kt',
      plane.stalled ? '#ff5a4d' : '#ffffff');
    var agl = Math.max(0, plane.y - Math.max(World.terrainHeight(plane.x, plane.z), 0));
    tapeBox(ctx, width - 134, height * 0.34, 118, 128, 'ALT', Math.round(plane.y * 3.281), 'ft',
      '#ffffff');
    panel(ctx, width - 134, height * 0.34 + 136, 118, 52, 12);
    text(ctx, 'AGL ' + Math.round(agl) + ' m', width - 75, height * 0.34 + 152, 15, CYAN, 'center', 800);
    var vs = Math.round(plane.verticalSpeed * 196.85);
    text(ctx, (vs >= 0 ? '▲ ' : '▼ ') + Math.abs(vs) + ' fpm', width - 75,
      height * 0.34 + 174, 15, vs < -700 ? '#ff5a4d' : CYAN, 'center', 800);
    if (plane.stalled) {
      text(ctx, 'STALL', 75, height * 0.34 + 146, 19, '#ff5a4d', 'center', 900);
    }
  }

  function tapeBox(ctx, x, y, w, h, label, value, unit, colour) {
    panel(ctx, x, y, w, h, 14);
    text(ctx, label, x + w / 2, y + 24, 16, CYAN, 'center', 900);
    text(ctx, String(value), x + w / 2, y + 68, 44, colour, 'center', 900);
    text(ctx, unit, x + w / 2, y + 104, 16, CYAN, 'center', 800);
  }

  // ---- bottom-left bars: throttle (draggable), fuel, hull -----------------
  function throttleBarRect(width, height) {
    var scale = hudScale(width);
    return { x: 92 * scale, y: (height / scale - 118) * scale, w: 196 * scale, h: 20 * scale };
  }

  function drawBars(ctx, width, height, state) {
    var plane = state.plane;
    panel(ctx, 16, height - 138, 300, 122, 14);
    var rect = throttleBarRect(width, height);
    barRow(ctx, 'THR', rect.x, rect.y, rect.w, plane.throttle, '#ffb02e',
      Math.round(plane.throttle * 100) + '%');
    barRow(ctx, 'FUEL', rect.x, rect.y + 36, rect.w, plane.fuel / 100,
      plane.fuel < 22 ? '#ff5a4d' : '#37d67a', Math.round(plane.fuel) + '%');
    barRow(ctx, 'HULL', rect.x, rect.y + 72, rect.w, plane.hull / 100,
      plane.hull < 35 ? '#ff5a4d' : '#5fe3ff', Math.round(plane.hull) + '%');
  }

  function barRow(ctx, label, x, y, w, fraction, colour, value) {
    text(ctx, label, x - 12, y + 10, 16, CYAN, 'right', 900);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, x, y, w, 20, 9); ctx.fill();
    ctx.fillStyle = colour;
    if (fraction > 0.01) { roundRect(ctx, x, y, Math.max(14, w * fraction), 20, 9); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, 20, 9); ctx.stroke();
    text(ctx, value, x + w + 10, y + 11, 16, '#ffffff', 'left', 900);
  }

  // ---- minimap -------------------------------------------------------------
  function drawMinimap(ctx, width, height, state) {
    var plane = state.plane, mission = state.mission;
    var cx = width - 102, cy = height - 102, radius = 84;
    var scale = radius / 7800;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(13,84,120,0.88)';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    for (var i = 0; i < World.ISLANDS.length; i++) {
      var island = World.ISLANDS[i];
      ctx.fillStyle = 'rgba(92,184,96,0.95)';
      ctx.beginPath();
      ctx.ellipse(cx + island.x * scale, cy - island.z * scale,
        1950 * scale, 1950 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Runway tick and ring course.
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 750 * scale); ctx.lineTo(cx, cy - 750 * scale); ctx.stroke();
    var course = SB.Missions.RING_COURSE;
    for (var r = 0; r < course.length; r++) {
      ctx.fillStyle = mission.number === 1 && r === mission.ringIndex ? AMBER
        : mission.number === 1 && r < mission.ringIndex ? '#37d67a' : 'rgba(95,227,255,0.8)';
      ctx.beginPath();
      ctx.arc(cx + course[r].x * scale, cy - course[r].z * scale, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    var objective = SB.Missions.currentObjective(mission, plane);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx + objective.x * scale, cy - objective.z * scale, 9, 0, Math.PI * 2);
    ctx.stroke();
    // The plane as a heading arrow.
    ctx.translate(cx + plane.x * scale, cy - plane.z * scale);
    ctx.rotate(plane.heading);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0a2c44'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
    text(ctx, 'N', cx, cy - radius + 13, 15, AMBER, 'center', 900);
  }

  // ---- centre reticle, objective marker, warnings --------------------------
  function drawReticleAndMarker(ctx, width, height, state, scale) {
    var plane = state.plane;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 34, height / 2); ctx.lineTo(width / 2 - 12, height / 2);
    ctx.moveTo(width / 2 + 12, height / 2); ctx.lineTo(width / 2 + 34, height / 2);
    ctx.moveTo(width / 2, height / 2 - 22); ctx.lineTo(width / 2, height / 2 - 10);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(width / 2, height / 2, 3.4, 0, Math.PI * 2); ctx.fill();

    var objective = SB.Missions.currentObjective(state.mission, plane);
    var p = SB.Renderer.projectPoint(state.camera, objective.x, objective.y, objective.z);
    var mx, my;
    // projectPoint speaks real screen pixels; the HUD draws in scaled
    // layout units, so convert before placing the marker.
    if (p && p.x / scale > 30 && p.x / scale < width - 30
        && p.y / scale > 130 && p.y / scale < height - 40) {
      mx = p.x / scale; my = p.y / scale;
    } else {
      var bearing = World.bearingTo(plane.x, plane.z, objective.x, objective.z);
      var relative = World.wrapAngle(bearing - plane.heading);
      mx = width / 2 + Math.sin(relative) * width * 0.4;
      my = height * 0.3 + Math.abs(Math.sin(relative)) * 30;
      mx = Math.max(44, Math.min(width - 44, mx));
    }
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4;
    ctx.shadowColor = 'rgba(255,196,0,0.9)'; ctx.shadowBlur = 10;
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    text(ctx, formatDistance(SB.Missions.objectiveDistance(state.mission, plane)),
      mx, my + 34, 16, AMBER, 'center', 900);
  }

  function drawWarnings(ctx, width, height, state, time) {
    var plane = state.plane;
    var ground = Math.max(World.terrainHeight(plane.x, plane.z), 0);
    var warning = '';
    if (plane.stalled) warning = 'STALL - NOSE DOWN, ADD POWER';
    else if (!plane.onGround && plane.y - ground < 65 && plane.verticalSpeed < -4) warning = 'PULL UP';
    else if (plane.fuel < 14 && plane.fuel > 0) warning = 'LOW FUEL - LAND AND REFUEL';
    else if (plane.fuel <= 0 && !plane.onGround) warning = 'ENGINE OUT - GLIDE TO THE RUNWAY';
    if (warning && Math.floor(time * 2.6) % 2 === 0) {
      ctx.font = '900 27px system-ui, sans-serif';
      var w = ctx.measureText(warning).width + 52;
      ctx.fillStyle = 'rgba(150,18,10,0.82)';
      roundRect(ctx, width / 2 - w / 2, height * 0.2, w, 48, 14); ctx.fill();
      text(ctx, warning, width / 2, height * 0.2 + 25, 27, '#ffffff', 'center', 900);
    }
    if (state.mission.messageTime > 0 && state.mission.message) {
      ctx.font = '800 20px system-ui, sans-serif';
      var mw = ctx.measureText(state.mission.message).width + 48;
      var messageY = state.view === 'cockpit' ? height * 0.635 : height - 112;
      panel(ctx, width / 2 - mw / 2, messageY, mw, 42, 21);
      text(ctx, state.mission.message, width / 2, messageY + 22, 20, '#ffffff', 'center', 800);
    }
  }

  // ---- cockpit gauges -------------------------------------------------------
  function drawCockpitGauges(ctx, width, height, state) {
    var plane = state.plane;
    var cy = height * 0.845, radius = Math.min(74, height * 0.104);
    var centres = [0.185, 0.315, 0.445, 0.575, 0.705, 0.825];
    gaugeDial(ctx, width * centres[0], cy, radius, 'SPD kt');
    needle(ctx, width * centres[0], cy, radius, -2.25 + clamp01(plane.speedKt / 220) * 4.5, '#ffffff');
    text(ctx, String(Math.round(plane.speedKt)), width * centres[0], cy + radius * 0.52, 24, '#ffffff', 'center', 900);

    drawArtificialHorizon(ctx, width * centres[1], cy, radius, plane);

    gaugeDial(ctx, width * centres[2], cy, radius, 'ALT ft');
    needle(ctx, width * centres[2], cy, radius,
      -2.25 + clamp01((plane.y * 3.281) / 8000) * 4.5, '#ffffff');
    text(ctx, String(Math.round(plane.y * 3.281)), width * centres[2], cy + radius * 0.52, 22, '#ffffff', 'center', 900);

    gaugeDial(ctx, width * centres[3], cy, radius, '');
    drawHeadingCard(ctx, width * centres[3], cy, radius, plane);
    text(ctx, 'HDG', width * centres[3], cy + radius * 0.16, 15, CYAN, 'center', 900);
    text(ctx, pad3(headingDegrees(plane)) + '°', width * centres[3], cy + radius * 0.55, 22, AMBER, 'center', 900);

    gaugeDial(ctx, width * centres[4], cy, radius, 'VSI');
    needle(ctx, width * centres[4], cy, radius,
      clamp(plane.verticalSpeed / 16, -1, 1) * 2.1, CYAN);
    text(ctx, String(Math.round(plane.verticalSpeed * 197)), width * centres[4], cy + radius * 0.52, 20, '#ffffff', 'center', 900);

    gaugeDial(ctx, width * centres[5], cy, radius, 'THR / FUEL');
    needle(ctx, width * centres[5], cy, radius, -2.25 + plane.throttle * 4.5, '#ffb02e');
    ctx.strokeStyle = plane.fuel < 22 ? '#ff5a4d' : '#37d67a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(width * centres[5], cy, radius * 0.8, Math.PI * 0.75,
      Math.PI * 0.75 + clamp01(plane.fuel / 100) * Math.PI * 1.5);
    ctx.stroke();
    text(ctx, Math.round(plane.throttle * 100) + '%', width * centres[5], cy + radius * 0.52, 22, '#ffffff', 'center', 900);
  }

  function gaugeDial(ctx, cx, cy, radius, label) {
    var grad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.35, radius * 0.15, cx, cy, radius);
    grad.addColorStop(0, '#24455e');
    grad.addColorStop(1, '#0a1a29');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,220,250,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (var i = 0; i <= 10; i++) {
      var angle = -Math.PI / 2 - 2.25 + i * 0.45;
      ctx.strokeStyle = i % 5 === 0 ? '#ffffff' : 'rgba(190,225,245,0.6)';
      ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * radius * 0.84, cy + Math.sin(angle) * radius * 0.84);
      ctx.lineTo(cx + Math.cos(angle) * radius * 0.95, cy + Math.sin(angle) * radius * 0.95);
      ctx.stroke();
    }
    text(ctx, label, cx, cy - radius * 0.52, 15, CYAN, 'center', 900);
  }

  function needle(ctx, cx, cy, radius, sweep, colour) {
    var angle = -Math.PI / 2 + sweep;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(angle) * radius * 0.16, cy - Math.sin(angle) * radius * 0.16);
    ctx.lineTo(cx + Math.cos(angle) * radius * 0.78, cy + Math.sin(angle) * radius * 0.78);
    ctx.stroke();
    ctx.fillStyle = '#e8f4fb';
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
  }

  function drawArtificialHorizon(ctx, cx, cy, radius, plane) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-plane.roll);
    var pitchPx = plane.pitch * radius * 1.5;
    ctx.fillStyle = '#3f9be0';
    ctx.fillRect(-radius, -radius * 1.4 + pitchPx, radius * 2, radius * 1.4);
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-radius, pitchPx, radius * 2, radius * 1.4);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-radius, pitchPx); ctx.lineTo(radius, pitchPx); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    for (var step = -2; step <= 2; step++) {
      if (step === 0) continue;
      var y = pitchPx - step * radius * 0.26;
      ctx.beginPath(); ctx.moveTo(-radius * 0.3, y); ctx.lineTo(radius * 0.3, y); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(150,220,250,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
    // Fixed aircraft symbol.
    ctx.strokeStyle = AMBER; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.62, cy); ctx.lineTo(cx - radius * 0.18, cy);
    ctx.lineTo(cx - radius * 0.18, cy + radius * 0.13);
    ctx.moveTo(cx + radius * 0.62, cy); ctx.lineTo(cx + radius * 0.18, cy);
    ctx.lineTo(cx + radius * 0.18, cy + radius * 0.13);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'HORIZON', cx, cy + radius * 0.68, 13, '#ffffff', 'center', 900);
  }

  function drawHeadingCard(ctx, cx, cy, radius, plane) {
    var deg = headingDegrees(plane);
    for (var value = 0; value < 360; value += 30) {
      var offset = ((value - deg + 540) % 360) - 180;
      var angle = -Math.PI / 2 + offset * Math.PI / 180;
      var label = value === 0 ? 'N' : value === 90 ? 'E' : value === 180 ? 'S' : value === 270 ? 'W' : String(value / 10);
      text(ctx, label, cx + Math.cos(angle) * radius * 0.68,
        cy + Math.sin(angle) * radius * 0.68, 16,
        value % 90 === 0 ? AMBER : INK, 'center', 900);
    }
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - radius * 0.98); ctx.lineTo(cx + 7, cy - radius * 0.98);
    ctx.lineTo(cx, cy - radius * 0.84); ctx.closePath(); ctx.fill();
  }

  function clamp(value, lo, hi) { return Math.min(hi, Math.max(lo, value)); }
  function clamp01(value) { return clamp(value, 0, 1); }

  // ---- whole HUD ------------------------------------------------------------
  // The HUD is laid out for a 1280-wide window and scaled down as one
  // piece on narrower windows, so panels never overlap each other.
  function hudScale(width) { return Math.min(1, Math.max(0.68, width / 1280)); }

  function drawHud(ctx, width, height, state, time) {
    var scale = hudScale(width);
    var vw = width / scale, vh = height / scale;
    ctx.save();
    ctx.scale(scale, scale);
    drawTopBar(ctx, vw, state);
    drawObjective(ctx, vw, state);
    drawReticleAndMarker(ctx, vw, vh, state, scale);
    if (state.view === 'cockpit') {
      drawCockpitGauges(ctx, vw, vh, state);
    } else {
      drawSideTapes(ctx, vw, vh, state);
      drawBars(ctx, vw, vh, state);
      drawMinimap(ctx, vw, vh, state);
      drawArtificialHorizon(ctx, vw - 75, vh * 0.34 - 62, 46, state.plane);
    }
    drawWarnings(ctx, vw, vh, state, time);
    ctx.restore();
  }

  // ---- menu, help, end panels ----------------------------------------------
  function missionCardRects(width, height) {
    var cardW = Math.min(330, width * 0.3), cardH = 168;
    var gap = 22, total = cardW * 3 + gap * 2;
    var x = width / 2 - total / 2, y = height * 0.47;
    return [0, 1, 2].map(function (i) {
      return { x: x + i * (cardW + gap), y: y, w: cardW, h: cardH };
    });
  }

  function drawMenu(ctx, width, height, state) {
    ctx.fillStyle = 'rgba(4,20,38,0.42)';
    ctx.fillRect(0, 0, width, height);
    text(ctx, 'SKYBORN', width / 2, height * 0.15, 84, '#ffffff', 'center', 900);
    text(ctx, 'I S L A N D   C O U R I E R', width / 2, height * 0.15 + 58, 27, AMBER, 'center', 900);
    text(ctx, 'Thread the rings. Haul the mail. Grease the landing.',
      width / 2, height * 0.15 + 98, 21, INK, 'center', 700);
    var cards = missionCardRects(width, height);
    var blurbs = [
      ['1 · RING RUN', 'Eight glowing rings over', 'Home Island, in order,', 'against the clock.'],
      ['2 · TERN DELIVERY', 'Take off with the mail,', 'drop it on Tern Island,', 'land home on fumes.'],
      ['3 · GREASED LANDING', 'One precision approach.', 'Zone, centreline, sink', 'rate and speed scored.']
    ];
    for (var i = 0; i < 3; i++) {
      var card = cards[i];
      panel(ctx, card.x, card.y, card.w, card.h, 18);
      text(ctx, blurbs[i][0], card.x + card.w / 2, card.y + 36, 24, AMBER, 'center', 900);
      for (var line = 1; line < 4; line++) {
        text(ctx, blurbs[i][line], card.x + card.w / 2, card.y + 62 + line * 27, 18, INK, 'center', 600);
      }
    }
    text(ctx, 'Press 1, 2 or 3 - or click a job.  Arrows fly · W/S throttle · drag mouse to steer · C camera · H help',
      width / 2, height * 0.47 + 216, 19, '#ffffff', 'center', 800);
  }

  function drawHelpOverlay(ctx, width, height) {
    ctx.fillStyle = 'rgba(4,20,38,0.62)';
    ctx.fillRect(0, 0, width, height);
    var w = Math.min(720, width * 0.86), h = 470;
    var x = width / 2 - w / 2, y = height / 2 - h / 2;
    panel(ctx, x, y, w, h, 20);
    text(ctx, 'HOW TO FLY', width / 2, y + 44, 34, AMBER, 'center', 900);
    var lines = [
      ['↑ / ↓', 'pitch nose up / down'],
      ['← → or A / D', 'bank and turn (bank turns you, rudder trims)'],
      ['Q / E', 'rudder yaw'],
      ['W / S or Shift / Ctrl', 'throttle up / down (or drag the THR bar, or wheel)'],
      ['Mouse drag', 'steer pitch and roll'],
      ['Space', 'drop the cargo inside the gold circle'],
      ['C', 'chase / cockpit camera'],
      ['P · H · M · R', 'pause · help · mute · restart job'],
      ['Landing', 'runway 36, gear down, under 118 kt, gentle sink;'],
      ['', 'two white + two red PAPI lights = on glidepath'],
      ['Refuel', 'stop on the runway: fuel and hull mend themselves'],
      ['Stall', 'below 58 kt the wing quits: nose down, add power']
    ];
    for (var i = 0; i < lines.length; i++) {
      text(ctx, lines[i][0], x + 210, y + 92 + i * 30, 18, CYAN, 'right', 900);
      text(ctx, lines[i][1], x + 232, y + 92 + i * 30, 18, INK, 'left', 600);
    }
    text(ctx, 'Press H to close', width / 2, y + h - 28, 17, AMBER, 'center', 800);
  }

  function drawEndOverlay(ctx, width, height, state) {
    var mission = state.mission;
    ctx.fillStyle = 'rgba(4,20,38,0.5)';
    ctx.fillRect(0, 0, width, height);
    var w = Math.min(640, width * 0.86), h = 300;
    var x = width / 2 - w / 2, y = height / 2 - h / 2;
    panel(ctx, x, y, w, h, 20);
    var headline = state.endHeadline || 'Job done';
    text(ctx, headline, width / 2, y + 62, 38,
      mission.phase === 'complete' ? '#37d67a' : '#ff5a4d', 'center', 900);
    text(ctx, 'Score ' + state.score.toLocaleString('en-US') + '   ·   Best ' + state.best.toLocaleString('en-US'),
      width / 2, y + 118, 24, '#ffffff', 'center', 900);
    if (mission.lastLandingGrade) {
      text(ctx, 'Landing: ' + mission.lastLandingGrade, width / 2, y + 156, 20, CYAN, 'center', 800);
    }
    text(ctx, mission.phase === 'complete'
      ? 'Enter: next job (round ' + (mission.round + 1) + ' gets tighter)    R: fly it again'
      : 'R: try the job again    1 / 2 / 3: pick another job',
      width / 2, y + 212, 19, INK, 'center', 800);
    text(ctx, 'Fuel and hull are restored for the next job.',
      width / 2, y + 248, 16, CYAN, 'center', 600);
  }

  function drawPauseOverlay(ctx, width, height) {
    ctx.fillStyle = 'rgba(4,20,38,0.45)';
    ctx.fillRect(0, 0, width, height);
    text(ctx, 'PAUSED', width / 2, height / 2 - 16, 54, '#ffffff', 'center', 900);
    text(ctx, 'P to resume · H for help', width / 2, height / 2 + 34, 20, CYAN, 'center', 800);
  }

  SB.HUD = {
    drawHud: drawHud,
    drawMenu: drawMenu,
    drawHelpOverlay: drawHelpOverlay,
    drawEndOverlay: drawEndOverlay,
    drawPauseOverlay: drawPauseOverlay,
    throttleBarRect: throttleBarRect,
    missionCardRects: missionCardRects,
    formatTime: formatTime
  };
})();
