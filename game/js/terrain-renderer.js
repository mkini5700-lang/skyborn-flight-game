// terrain-renderer.js - Skyborn's own little 3D renderer on canvas 2D.
// A faceted heightfield archipelago (islands, sea, beaches, snow peaks),
// the home runway with markings and PAPI lights, a harbour town, pine
// forest, clouds, glowing mission rings and the delivery beacon.
// No library: points are projected through a hand-built camera basis.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});
  var World = SB.World;

  var SUN_AZIMUTH = 0.85;   // sun hangs over the north-east shoulder
  var SUN_ELEVATION = 0.62;
  var HORIZON = [207, 238, 246];

  // ---- camera -------------------------------------------------------------
  function makeCamera(plane, view, width, height) {
    var heading = plane.heading;
    var pitch = view === 'cockpit' ? plane.pitch : plane.pitch * 0.62 - 0.045;
    var roll = view === 'cockpit' ? plane.roll : plane.roll * 0.55;
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var forward = { x: Math.sin(heading) * cp, y: sp, z: Math.cos(heading) * cp };
    var right0 = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
    var up0 = { x: -Math.sin(heading) * sp, y: cp, z: -Math.cos(heading) * sp };
    var cr = Math.cos(roll), sr = Math.sin(roll);
    var right = {
      x: right0.x * cr + up0.x * sr,
      y: right0.y * cr + up0.y * sr,
      z: right0.z * cr + up0.z * sr
    };
    var up = {
      x: up0.x * cr - right0.x * sr,
      y: up0.y * cr - right0.y * sr,
      z: up0.z * cr - right0.z * sr
    };
    var pos;
    if (view === 'cockpit') {
      pos = { x: plane.x + forward.x * 4, y: plane.y + 2.4, z: plane.z + forward.z * 4 };
    } else {
      pos = {
        x: plane.x - Math.sin(heading) * 46,
        y: plane.y + 13.5,
        z: plane.z - Math.cos(heading) * 46
      };
    }
    return {
      pos: pos, forward: forward, right: right, up: up,
      heading: heading, pitch: pitch, roll: roll,
      focal: height * 1.02, cx: width / 2, cy: height / 2
    };
  }

  function projectPoint(cam, x, y, z) {
    var dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
    var depth = dx * cam.forward.x + dy * cam.forward.y + dz * cam.forward.z;
    if (depth < 2) return null;
    var side = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
    var rise = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
    return {
      x: cam.cx + (side / depth) * cam.focal,
      y: cam.cy - (rise / depth) * cam.focal,
      depth: depth,
      scale: cam.focal / depth
    };
  }

  // ---- colour helpers -----------------------------------------------------
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function css(c, alpha) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (alpha === undefined ? 1 : alpha) + ')';
  }
  function shade(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }

  var PALETTE = {
    deepSea: [10, 74, 116], shallowSea: [30, 148, 176], foam: [225, 246, 248],
    sand: [238, 211, 145], grass: [86, 172, 84], meadow: [128, 196, 92],
    forest: [38, 116, 66], rock: [138, 124, 108], snow: [246, 250, 252]
  };

  function terrainColour(height, slope, sparkle) {
    var c;
    if (height < 0.6) {
      var t = Math.min(1, Math.max(0, (height + 30) / 31));
      c = mix(PALETTE.deepSea, PALETTE.shallowSea, t);
      if (sparkle > 0.93) c = mix(c, PALETTE.foam, 0.45);
      else if (sparkle > 0.86) c = mix(c, PALETTE.foam, 0.16);
    } else if (height < 5) c = PALETTE.sand;
    else if (height < 70) c = mix(PALETTE.meadow, PALETTE.grass, height / 70);
    else if (height < 210) c = mix(PALETTE.grass, PALETTE.forest, (height - 70) / 140);
    else if (height < 360) c = mix(PALETTE.forest, PALETTE.rock, (height - 210) / 150);
    else c = mix(PALETTE.rock, PALETTE.snow, Math.min(1, (height - 360) / 130));
    if (slope > 0.55 && height > 12) c = mix(c, PALETTE.rock, Math.min(0.75, slope - 0.35));
    return c;
  }

  // ---- sky, sun, clouds ---------------------------------------------------
  function drawSky(ctx, width, height, cam) {
    var grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#1d63bd');
    grad.addColorStop(0.42, '#5aa9e6');
    grad.addColorStop(0.72, '#a8dcf2');
    grad.addColorStop(1, css(HORIZON));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    var sunDir = {
      x: Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
      y: Math.sin(SUN_ELEVATION),
      z: Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION)
    };
    var sun = projectPoint(cam,
      cam.pos.x + sunDir.x * 9000, cam.pos.y + sunDir.y * 9000, cam.pos.z + sunDir.z * 9000);
    if (sun && sun.x > -300 && sun.x < width + 300 && sun.y > -300 && sun.y < height) {
      var glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 260);
      glow.addColorStop(0, 'rgba(255,250,214,0.95)');
      glow.addColorStop(0.18, 'rgba(255,238,170,0.55)');
      glow.addColorStop(1, 'rgba(255,238,170,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 260, sun.y - 260, 520, 520);
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2); ctx.fill();
    }
  }

  var CLOUDS = [];
  (function seedClouds() {
    for (var i = 0; i < 46; i++) {
      var angle = World.hash2(i, 7) * Math.PI * 2;
      var radius = 1800 + World.hash2(i, 13) * 9500;
      CLOUDS.push({
        x: Math.cos(angle) * radius, z: Math.sin(angle) * radius,
        y: 680 + World.hash2(i, 21) * 380,
        size: 240 + World.hash2(i, 33) * 420
      });
    }
  })();

  function drawClouds(ctx, cam, time) {
    var drift = (time * 7) % 24000;
    for (var i = 0; i < CLOUDS.length; i++) {
      var cloud = CLOUDS[i];
      var x = cloud.x + drift; if (x > 12000) x -= 24000;
      var p = projectPoint(cam, x, cloud.y, cloud.z);
      if (!p || p.depth > 15000) continue;
      var w = cloud.size * p.scale;
      if (w < 8 || p.x < -w || p.x > cam.cx * 2 + w) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      puff(ctx, p.x, p.y, w * 0.42, w * 0.2);
      puff(ctx, p.x - w * 0.3, p.y + w * 0.05, w * 0.3, w * 0.15);
      puff(ctx, p.x + w * 0.32, p.y + w * 0.06, w * 0.32, w * 0.16);
      puff(ctx, p.x - w * 0.08, p.y - w * 0.09, w * 0.3, w * 0.17);
      ctx.fillStyle = 'rgba(196,224,242,0.5)';
      puff(ctx, p.x, p.y + w * 0.13, w * 0.4, w * 0.1);
    }
  }
  function puff(ctx, x, y, rx, ry) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  // ---- terrain mesh -------------------------------------------------------
  var ROW_DISTANCES = [];
  (function seedRows() {
    var d = 26;
    while (d < 16000) { ROW_DISTANCES.push(d); d *= 1.135; }
    ROW_DISTANCES.push(17500);
  })();
  var COLUMNS = 65;

  function drawTerrain(ctx, cam) {
    var fx = Math.sin(cam.heading), fz = Math.cos(cam.heading);
    var rx = Math.cos(cam.heading), rz = -Math.sin(cam.heading);
    var rows = [];
    for (var r = 0; r < ROW_DISTANCES.length; r++) {
      var dist = ROW_DISTANCES[r];
      var halfWidth = 130 + dist * 1.42;
      var row = [];
      for (var c = 0; c < COLUMNS; c++) {
        var lateral = (c / (COLUMNS - 1) * 2 - 1) * halfWidth;
        var wx = cam.pos.x + fx * dist + rx * lateral;
        var wz = cam.pos.z + fz * dist + rz * lateral;
        var h = World.terrainHeight(wx, wz);
        var renderY = Math.max(h, World.SEA_LEVEL);
        row.push({ wx: wx, wz: wz, h: h, p: projectPoint(cam, wx, renderY, wz) });
      }
      rows.push(row);
    }
    // Painter's order: far rows first, so nearer ground covers them.
    for (var rr = rows.length - 2; rr >= 0; rr--) {
      var near = rows[rr], far = rows[rr + 1];
      var distMid = ROW_DISTANCES[rr];
      var fog = 1 - Math.exp(-distMid / 9800);
      for (var cc = 0; cc < COLUMNS - 1; cc++) {
        var a = near[cc], b = near[cc + 1], c2 = far[cc + 1], d2 = far[cc];
        if (!a.p || !b.p || !c2.p || !d2.p) continue;
        var avgH = (a.h + b.h + c2.h + d2.h) / 4;
        var cell = Math.max(30, ROW_DISTANCES[rr + 1] - ROW_DISTANCES[rr]);
        var slope = Math.abs(c2.h - a.h) / cell + Math.abs(b.h - a.h) / cell;
        var sparkle = distMid > 2400 ? 0.5
          : World.hash2(Math.round(a.wx / 90), Math.round(a.wz / 90));
        var colour = terrainColour(avgH, slope, sparkle);
        var light = 0.965 + Math.min(0.09, Math.max(-0.075, (a.h - c2.h) / (cell * 4.2)));
        colour = shade(colour, light * (0.988 + sparkle * 0.024));
        colour = mix(colour, HORIZON, fog * 0.68);
        ctx.fillStyle = css(colour);
        ctx.strokeStyle = css(colour);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
        ctx.lineTo(c2.p.x, c2.p.y); ctx.lineTo(d2.p.x, d2.p.y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }

  // ---- runway, town, forest ----------------------------------------------
  function groundQuad(ctx, cam, x1, z1, x2, z2, y, fill) {
    var pts = [
      projectPoint(cam, x1, y, z1), projectPoint(cam, x2, y, z1),
      projectPoint(cam, x2, y, z2), projectPoint(cam, x1, y, z2)
    ];
    for (var i = 0; i < 4; i++) if (!pts[i]) return;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var j = 1; j < 4; j++) ctx.lineTo(pts[j].x, pts[j].y);
    ctx.closePath(); ctx.fill();
  }

  function drawRunway(ctx, cam, plane, time) {
    var R = World.RUNWAY;
    var y = R.elevation + 0.6;
    var half = R.width / 2, halfLen = R.length / 2;
    if (World.distance2D(plane.x, plane.z, 0, 0) > 9000) return;
    // Apron and strip, in slices so perspective stays honest.
    groundQuad(ctx, cam, -half - 26, -halfLen - 30, half + 26, halfLen + 30, y - 0.4, '#7d8a7a');
    for (var z = -halfLen; z < halfLen; z += 100) {
      groundQuad(ctx, cam, -half, z, half, z + 100, y, (z / 100) % 2 === 0 ? '#3d434c' : '#414852');
    }
    // Edge lines, centreline dashes, threshold keys, touchdown marks.
    groundQuad(ctx, cam, -half + 1, -halfLen, -half + 3, halfLen, y + 0.15, '#eef3f6');
    groundQuad(ctx, cam, half - 3, -halfLen, half - 1, halfLen, y + 0.15, '#eef3f6');
    for (var dz = -halfLen + 60; dz < halfLen - 60; dz += 90) {
      groundQuad(ctx, cam, -1.4, dz, 1.4, dz + 42, y + 0.15, '#f6f9fb');
    }
    for (var key = -3; key <= 3; key++) {
      if (key === 0) continue;
      groundQuad(ctx, cam, key * 6 - 1.8, -halfLen + 18, key * 6 + 1.8, -halfLen + 78, y + 0.15, '#f6f9fb');
      groundQuad(ctx, cam, key * 6 - 1.8, halfLen - 78, key * 6 + 1.8, halfLen - 18, y + 0.15, '#f6f9fb');
    }
    groundQuad(ctx, cam, -13, R.touchdownZ - 26, -7, R.touchdownZ + 26, y + 0.15, '#ffd34d');
    groundQuad(ctx, cam, 7, R.touchdownZ - 26, 13, R.touchdownZ + 26, y + 0.15, '#ffd34d');
    // Edge and approach lights.
    for (var lz = -halfLen; lz <= halfLen; lz += 125) {
      lightDot(ctx, cam, -half - 5, y + 2, lz, '#ffe9a8', 3.2);
      lightDot(ctx, cam, half + 5, y + 2, lz, '#ffe9a8', 3.2);
    }
    for (var az = 1; az <= 6; az++) {
      var blink = (Math.floor(time * 2.2) % 6) === (6 - az);
      lightDot(ctx, cam, 0, y + 2, -halfLen - az * 95, blink ? '#ffffff' : '#9fd8ff', blink ? 5 : 3);
    }
    drawPapiLights(ctx, cam, plane);
  }

  function lightDot(ctx, cam, x, y, z, colour, size) {
    var p = projectPoint(cam, x, y, z);
    if (!p) return;
    var r = Math.max(1.4, Math.min(7, size * p.scale * 0.55));
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Four PAPI boxes left of the touchdown zone: white = above glidepath,
  // red = below. Two and two means you are on the slope.
  function drawPapiLights(ctx, cam, plane) {
    var R = World.RUNWAY;
    var distanceToZone = Math.max(60, R.touchdownZ - plane.z);
    var idealAlt = R.elevation + distanceToZone * 0.052;
    var error = plane.y - idealAlt;
    for (var i = 0; i < 4; i++) {
      var white = error > (i - 1.5) * 16;
      lightDot(ctx, cam, -R.width / 2 - 14 - i * 7, R.elevation + 3, R.touchdownZ,
        white ? '#ffffff' : '#ff3b30', 5.5);
    }
  }

  var BUILDINGS = [];
  (function seedTown() {
    // Harbour town east of the runway, village on Tern Island, hangars west.
    for (var i = 0; i < 42; i++) {
      var gx = 260 + (i % 7) * 105 + World.hash2(i, 41) * 40;
      var gz = -560 + Math.floor(i / 7) * 190 + World.hash2(i, 43) * 60;
      BUILDINGS.push({ x: gx, z: gz, w: 34 + World.hash2(i, 47) * 30,
        d: 34 + World.hash2(i, 53) * 30, h: 22 + World.hash2(i, 59) * 68,
        hue: World.hash2(i, 61) });
    }
    for (var j = 0; j < 16; j++) {
      BUILDINGS.push({ x: 5050 + (j % 4) * 130, z: 6050 + Math.floor(j / 4) * 150,
        w: 36, d: 36, h: 20 + World.hash2(j, 67) * 34, hue: World.hash2(j, 71) });
    }
    BUILDINGS.push({ x: -190, z: -320, w: 120, d: 70, h: 26, hue: 0.55, hangar: true });
    BUILDINGS.push({ x: -190, z: -120, w: 120, d: 70, h: 26, hue: 0.62, hangar: true });
    BUILDINGS.push({ x: -210, z: 260, w: 26, d: 26, h: 95, hue: 0.1, tower: true });
  })();

  function drawBuildings(ctx, cam, plane) {
    var sorted = BUILDINGS.slice().sort(function (a, b) {
      return World.distance2D(plane.x, plane.z, b.x, b.z)
           - World.distance2D(plane.x, plane.z, a.x, a.z);
    });
    for (var i = 0; i < sorted.length; i++) {
      var b = sorted[i];
      if (World.distance2D(plane.x, plane.z, b.x, b.z) > 7500) continue;
      drawBuilding(ctx, cam, b);
    }
  }

  function drawBuilding(ctx, cam, b) {
    var base = Math.max(World.terrainHeight(b.x, b.z), 4);
    var hw = b.w / 2, hd = b.d / 2, top = base + b.h;
    var corners = [];
    var offsets = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    for (var i = 0; i < 4; i++) {
      corners.push(projectPoint(cam, b.x + offsets[i][0], base, b.z + offsets[i][1]));
      corners.push(projectPoint(cam, b.x + offsets[i][0], top, b.z + offsets[i][1]));
    }
    for (var k = 0; k < 8; k++) if (!corners[k]) return;
    var wall = b.tower ? [232, 238, 244] : mix([238, 224, 200], [196, 150, 128], b.hue);
    var roof = b.hangar ? [74, 110, 138] : mix([176, 74, 58], [120, 70, 92], b.hue);
    // Side faces then roof, each a projected quad.
    for (var f = 0; f < 4; f++) {
      var a = f * 2, next = ((f + 1) % 4) * 2;
      ctx.fillStyle = css(shade(wall, f % 2 === 0 ? 0.88 : 0.72));
      quadPath(ctx, corners[a], corners[next], corners[next + 1], corners[a + 1]);
      ctx.fill();
      if (b.h > 34 && corners[a].depth < 2600) drawWindows(ctx, corners[a], corners[next], corners[next + 1], corners[a + 1]);
    }
    ctx.fillStyle = css(b.tower ? [40, 90, 130] : roof);
    quadPath(ctx, corners[1], corners[3], corners[5], corners[7]);
    ctx.fill();
    if (b.tower) lightDot(ctx, cam, b.x, top + 6, b.z, '#ff5040', 4);
  }

  function quadPath(ctx, a, b, c, d) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath();
  }

  function drawWindows(ctx, a, b, c, d) {
    ctx.fillStyle = 'rgba(255,236,170,0.85)';
    for (var row = 0.18; row < 0.9; row += 0.2) {
      for (var col = 0.16; col < 0.9; col += 0.2) {
        var x = a.x + (b.x - a.x) * col + (d.x - a.x) * row;
        var y = a.y + (b.y - a.y) * col + (d.y - a.y) * row;
        ctx.fillRect(x - 1.6, y - 2.2, 3.2, 4.4);
      }
    }
  }

  function drawForest(ctx, cam, plane) {
    var cell = 115, radius = 2500;
    var trees = [];
    var startX = Math.floor((plane.x - radius) / cell), endX = Math.floor((plane.x + radius) / cell);
    var startZ = Math.floor((plane.z - radius) / cell), endZ = Math.floor((plane.z + radius) / cell);
    for (var gx = startX; gx <= endX; gx++) {
      for (var gz = startZ; gz <= endZ; gz++) {
        var roll = World.hash2(gx, gz);
        if (roll < 0.52) continue;
        var x = gx * cell + World.hash2(gx, gz + 99) * cell;
        var z = gz * cell + World.hash2(gx + 99, gz) * cell;
        var h = World.terrainHeight(x, z);
        if (h < 9 || h > 250) continue;
        if (World.isOnRunway(x, z, 90)) continue;
        if (x > 190 && x < 1050 && z > -700 && z < 700) continue; // town plots
        var dist = World.distance2D(plane.x, plane.z, x, z);
        if (dist > radius) continue;
        trees.push({ x: x, z: z, h: h, dist: dist, size: 15 + roll * 16 });
      }
    }
    trees.sort(function (a, b) { return b.dist - a.dist; });
    var limit = Math.min(trees.length, 240);
    for (var i = 0; i < limit; i++) {
      var tree = trees[i];
      var base = projectPoint(cam, tree.x, tree.h, tree.z);
      var tip = projectPoint(cam, tree.x, tree.h + tree.size, tree.z);
      if (!base || !tip) continue;
      var w = Math.max(1.5, tree.size * 0.34 * base.scale);
      ctx.fillStyle = tree.dist > 1500 ? 'rgba(34,96,58,0.75)' : '#1f6b3e';
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(base.x - w, base.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(20,74,42,0.9)';
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y + (base.y - tip.y) * 0.35);
      ctx.lineTo(base.x - w * 0.72, base.y - (base.y - tip.y) * 0.28);
      ctx.lineTo(base.x + w * 0.72, base.y - (base.y - tip.y) * 0.28);
      ctx.closePath(); ctx.fill();
    }
  }

  // ---- rings, beacon, shadow, particles ----------------------------------
  function drawRings(ctx, cam, mission, time) {
    var course = SB.Missions.RING_COURSE;
    for (var i = course.length - 1; i >= 0; i--) {
      var ring = course[i];
      // Ring plane faces the approach leg, so it reads as a hoop head-on.
      var prev = i === 0 ? { x: 0, z: -2700 } : course[i - 1];
      var dirX = ring.x - prev.x, dirZ = ring.z - prev.z;
      var len = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
      dirX /= len; dirZ /= len;
      var sideX = dirZ, sideZ = -dirX; // horizontal axis of the ring plane
      var isNext = mission.number === 1 && i === mission.ringIndex;
      var done = mission.number === 1 && i < mission.ringIndex;
      var pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
      var pts = [];
      for (var s = 0; s <= 42; s++) {
        var angle = (s / 42) * Math.PI * 2;
        var px = ring.x + sideX * Math.cos(angle) * ring.radius * pulse;
        var pz = ring.z + sideZ * Math.cos(angle) * ring.radius * pulse;
        var py = ring.y + Math.sin(angle) * ring.radius * pulse;
        pts.push(projectPoint(cam, px, py, pz));
      }
      var centre = projectPoint(cam, ring.x, ring.y, ring.z);
      if (!centre) continue;
      var lineWidth = Math.max(2, Math.min(17, ring.radius * 0.085 * centre.scale));
      ctx.save();
      ctx.lineJoin = 'round';
      if (isNext) {
        ctx.shadowColor = 'rgba(255,196,0,0.95)';
        ctx.shadowBlur = 26;
        ctx.strokeStyle = '#ffc400';
        ctx.fillStyle = 'rgba(255,196,0,0.10)';
      } else if (done) {
        ctx.strokeStyle = 'rgba(90,220,140,0.4)';
        ctx.fillStyle = 'rgba(90,220,140,0.04)';
      } else {
        ctx.shadowColor = 'rgba(60,200,255,0.8)';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = 'rgba(80,210,255,0.78)';
        ctx.fillStyle = 'rgba(80,210,255,0.05)';
      }
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      var started = false;
      for (var q = 0; q < pts.length; q++) {
        if (!pts[q]) { started = false; continue; }
        if (!started) { ctx.moveTo(pts[q].x, pts[q].y); started = true; }
        else ctx.lineTo(pts[q].x, pts[q].y);
      }
      ctx.fill(); ctx.stroke();
      ctx.restore();
      // Beacon studs around the next ring so it reads at a glance.
      if (isNext) {
        for (var stud = 0; stud < 8; stud++) {
          var a2 = (stud / 8) * Math.PI * 2 + time * 1.4;
          lightDot(ctx, cam,
            ring.x + sideX * Math.cos(a2) * ring.radius,
            ring.y + Math.sin(a2) * ring.radius,
            ring.z + sideZ * Math.cos(a2) * ring.radius,
            '#fff3b0', 6);
        }
      }
    }
  }

  function drawDeliveryBeacon(ctx, cam, mission, time) {
    if (mission.number !== 2 || mission.delivered) return;
    var zone = SB.Missions.DELIVERY_ZONE;
    var ground = Math.max(World.terrainHeight(zone.x, zone.z), 2);
    // Ground target circle.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,196,0,0.9)';
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(255,196,0,0.9)'; ctx.shadowBlur = 14;
    ctx.beginPath();
    var started = false;
    for (var s = 0; s <= 44; s++) {
      var angle = (s / 44) * Math.PI * 2;
      var p = projectPoint(cam,
        zone.x + Math.cos(angle) * zone.radius, ground + 4,
        zone.z + Math.sin(angle) * zone.radius);
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
    // Light column so the island is findable from far away.
    var base = projectPoint(cam, zone.x, ground, zone.z);
    var top = projectPoint(cam, zone.x, ground + 900, zone.z);
    if (base && top) {
      var grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
      grad.addColorStop(0, 'rgba(255,210,60,0.5)');
      grad.addColorStop(1, 'rgba(255,210,60,0)');
      ctx.fillStyle = grad;
      var w = Math.max(3, 26 * base.scale);
      ctx.beginPath();
      ctx.moveTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y);
      ctx.lineTo(top.x + w * 0.4, top.y); ctx.lineTo(top.x - w * 0.4, top.y);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawPlaneShadow(ctx, cam, plane) {
    var ground = Math.max(World.terrainHeight(plane.x, plane.z), World.SEA_LEVEL);
    var heightAbove = plane.y - ground;
    if (heightAbove > 650) return;
    var p = projectPoint(cam, plane.x + heightAbove * 0.18, ground + 1, plane.z - heightAbove * 0.1);
    if (!p) return;
    var rx = Math.max(4, 17 * p.scale);
    ctx.fillStyle = 'rgba(8,30,40,' + Math.max(0.08, 0.4 - heightAbove / 1600) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, rx * 0.32, -plane.roll * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles(ctx, cam, particles) {
    for (var i = 0; i < particles.length; i++) {
      var particle = particles[i];
      var p = projectPoint(cam, particle.x, particle.y, particle.z);
      if (!p) continue;
      var r = Math.max(1, particle.size * p.scale);
      ctx.fillStyle = 'rgba(255,255,255,' + (particle.life * 0.4) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawScene(ctx, width, height, state, time) {
    var cam = state.camera;
    drawSky(ctx, width, height, cam);
    drawClouds(ctx, cam, time);
    drawTerrain(ctx, cam);
    drawRunway(ctx, cam, state.plane, time);
    drawBuildings(ctx, cam, state.plane);
    drawForest(ctx, cam, state.plane);
    drawDeliveryBeacon(ctx, cam, state.mission, time);
    drawRings(ctx, cam, state.mission, time);
    drawPlaneShadow(ctx, cam, state.plane);
    drawParticles(ctx, cam, state.particles);
  }

  SB.Renderer = {
    makeCamera: makeCamera,
    projectPoint: projectPoint,
    drawScene: drawScene
  };
})();
