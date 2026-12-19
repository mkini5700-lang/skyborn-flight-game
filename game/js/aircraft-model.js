// aircraft-model.js - the Skyborn courier plane itself, drawn big in chase
// view (fuselage, swept wing, tail, spinning prop blur, blinking nav
// lights, strapped cargo crate) and the cockpit frame with its nose and
// instrument panel for the pilot's view. All vector art, no images.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});

  var LIVERY = {
    bodyLight: '#f4f8fb', bodyShade: '#b9d2e2', teal: '#0e7c86',
    tealDark: '#0a5a63', orange: '#ff8c2e', orangeDark: '#e06f14',
    canopy: '#123a5e', canopyShine: '#7fd4ff', tyre: '#22282e'
  };

  function drawChasePlane(ctx, width, height, plane, mission, time) {
    var span = width * 0.54;                 // wingspan on screen
    var cx = width / 2;
    var cy = height * 0.665 + Math.sin(time * 2.1) * 2.5
           + plane.shake * Math.sin(time * 47) * 5;
    var squash = 1 - Math.abs(plane.pitch) * 0.22;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.roll * 0.82);
    ctx.scale(1, squash);

    drawPropBlur(ctx, span, plane, time);
    drawMainWing(ctx, span, plane, time);
    drawFuselage(ctx, span, mission);
    drawTail(ctx, span);
    drawFixedGear(ctx, span, plane);
    ctx.restore();
  }

  function drawPropBlur(ctx, span, plane, time) {
    var noseY = -span * 0.205;
    var radius = span * 0.135;
    var spin = plane.throttle * 26 + plane.speedKt * 0.06;
    ctx.save();
    ctx.translate(0, noseY);
    ctx.fillStyle = 'rgba(220,238,248,0.16)';
    ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * 0.92, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(240,250,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * 0.92, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,52,64,0.5)';
    ctx.lineWidth = span * 0.012;
    ctx.lineCap = 'round';
    for (var blade = 0; blade < 3; blade++) {
      var angle = time * spin + blade * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * radius * 0.16, Math.sin(angle) * radius * 0.15);
      ctx.lineTo(Math.cos(angle) * radius * 0.96, Math.sin(angle) * radius * 0.88);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMainWing(ctx, span, plane, time) {
    var half = span / 2;
    var rootY = -span * 0.055;
    for (var side = -1; side <= 1; side += 2) {
      var tipX = side * half;
      var tipY = rootY - span * 0.028;              // gentle dihedral
      var grad = ctx.createLinearGradient(0, rootY, tipX, tipY);
      grad.addColorStop(0, LIVERY.teal);
      grad.addColorStop(0.72, '#12909c');
      grad.addColorStop(1, LIVERY.orange);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * span * 0.045, rootY - span * 0.052);
      ctx.lineTo(tipX, tipY - span * 0.016);
      ctx.quadraticCurveTo(tipX + side * span * 0.012, tipY + span * 0.012, tipX - side * span * 0.02, tipY + span * 0.03);
      ctx.lineTo(side * span * 0.05, rootY + span * 0.058);
      ctx.closePath(); ctx.fill();
      // Aileron hinge line and orange tip band.
      ctx.strokeStyle = 'rgba(6,50,58,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(side * span * 0.2, rootY + span * 0.026);
      ctx.lineTo(tipX - side * span * 0.05, tipY + span * 0.02);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '700 ' + Math.round(span * 0.026) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (side > 0) ctx.fillText('SKYBORN', span * 0.27, rootY + span * 0.012);
      // Navigation lights: red port, green starboard, white strobe blink.
      var blink = (time % 1.1) < 0.09;
      glowDot(ctx, tipX, tipY + span * 0.008, span * 0.014,
        side < 0 ? '#ff2e2e' : '#2eff6a');
      if (blink) glowDot(ctx, tipX, tipY + span * 0.008, span * 0.011, '#ffffff');
    }
  }

  function drawFuselage(ctx, span, mission) {
    var noseY = -span * 0.21, tailY = span * 0.21;
    var grad = ctx.createLinearGradient(-span * 0.07, 0, span * 0.07, 0);
    grad.addColorStop(0, LIVERY.bodyShade);
    grad.addColorStop(0.42, LIVERY.bodyLight);
    grad.addColorStop(0.62, '#ffffff');
    grad.addColorStop(1, LIVERY.bodyShade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, noseY);
    ctx.bezierCurveTo(span * 0.055, noseY + span * 0.05, span * 0.075, -span * 0.06, span * 0.062, span * 0.03);
    ctx.bezierCurveTo(span * 0.05, span * 0.12, span * 0.026, tailY - span * 0.04, 0, tailY);
    ctx.bezierCurveTo(-span * 0.026, tailY - span * 0.04, -span * 0.05, span * 0.12, -span * 0.062, span * 0.03);
    ctx.bezierCurveTo(-span * 0.075, -span * 0.06, -span * 0.055, noseY + span * 0.05, 0, noseY);
    ctx.closePath(); ctx.fill();
    // Teal cheatline down the spine.
    ctx.fillStyle = LIVERY.teal;
    ctx.beginPath();
    ctx.moveTo(-span * 0.018, noseY + span * 0.055);
    ctx.lineTo(span * 0.018, noseY + span * 0.055);
    ctx.lineTo(span * 0.03, span * 0.1);
    ctx.lineTo(-span * 0.03, span * 0.1);
    ctx.closePath(); ctx.fill();
    // Glossy canopy with a sun streak.
    var canopy = ctx.createLinearGradient(-span * 0.04, -span * 0.16, span * 0.04, -span * 0.05);
    canopy.addColorStop(0, LIVERY.canopyShine);
    canopy.addColorStop(0.45, LIVERY.canopy);
    canopy.addColorStop(1, '#0a2440');
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.ellipse(0, -span * 0.108, span * 0.041, span * 0.062, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-span * 0.016, -span * 0.135, span * 0.012, span * 0.03, -0.35, 0, Math.PI * 2);
    ctx.fill();
    // Engine cowling ring at the nose.
    ctx.fillStyle = LIVERY.orange;
    ctx.beginPath();
    ctx.ellipse(0, noseY + span * 0.018, span * 0.034, span * 0.026, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#333c46';
    ctx.beginPath();
    ctx.ellipse(0, noseY + span * 0.012, span * 0.016, span * 0.013, 0, 0, Math.PI * 2);
    ctx.fill();
    // The courier crate, strapped behind the wing while cargo is aboard.
    if (mission.number === 2 && mission.cargoAboard) {
      ctx.fillStyle = '#c98d4b';
      roundRect(ctx, -span * 0.042, span * 0.045, span * 0.084, span * 0.075, 5);
      ctx.fill();
      ctx.strokeStyle = '#8a5a26'; ctx.lineWidth = 2.5;
      ctx.strokeRect(-span * 0.042, span * 0.045, span * 0.084, span * 0.075);
      ctx.beginPath();
      ctx.moveTo(-span * 0.042, span * 0.082); ctx.lineTo(span * 0.042, span * 0.082);
      ctx.moveTo(0, span * 0.045); ctx.lineTo(0, span * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#fff3d6';
      ctx.font = '800 ' + Math.round(span * 0.024) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MAIL', 0, span * 0.074);
    }
  }

  function drawTail(ctx, span) {
    var tailY = span * 0.185;
    // Horizontal stabilizers.
    for (var side = -1; side <= 1; side += 2) {
      ctx.fillStyle = side < 0 ? LIVERY.tealDark : LIVERY.teal;
      ctx.beginPath();
      ctx.moveTo(side * span * 0.02, tailY - span * 0.02);
      ctx.lineTo(side * span * 0.185, tailY + span * 0.012);
      ctx.lineTo(side * span * 0.175, tailY + span * 0.045);
      ctx.lineTo(side * span * 0.02, tailY + span * 0.038);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = LIVERY.orange;
      ctx.beginPath();
      ctx.moveTo(side * span * 0.15, tailY + span * 0.006);
      ctx.lineTo(side * span * 0.185, tailY + span * 0.012);
      ctx.lineTo(side * span * 0.175, tailY + span * 0.045);
      ctx.lineTo(side * span * 0.142, tailY + span * 0.038);
      ctx.closePath(); ctx.fill();
    }
    // Vertical fin with the Skyborn sun roundel.
    var fin = ctx.createLinearGradient(0, span * 0.08, 0, tailY + span * 0.05);
    fin.addColorStop(0, LIVERY.orange);
    fin.addColorStop(1, LIVERY.orangeDark);
    ctx.fillStyle = fin;
    ctx.beginPath();
    ctx.moveTo(-span * 0.016, tailY + span * 0.045);
    ctx.quadraticCurveTo(-span * 0.02, span * 0.1, 0, span * 0.085);
    ctx.quadraticCurveTo(span * 0.02, span * 0.1, span * 0.016, tailY + span * 0.045);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.arc(0, span * 0.145, span * 0.021, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = LIVERY.teal;
    ctx.beginPath(); ctx.arc(0, span * 0.145, span * 0.012, 0, Math.PI * 2); ctx.fill();
  }

  function drawFixedGear(ctx, span, plane) {
    if (plane.speedKt > 150 && !plane.onGround) return;
    ctx.strokeStyle = '#39434e';
    ctx.lineWidth = span * 0.011;
    ctx.lineCap = 'round';
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.moveTo(side * span * 0.055, span * 0.045);
      ctx.lineTo(side * span * 0.1, span * 0.125);
      ctx.stroke();
      ctx.fillStyle = LIVERY.tyre;
      ctx.beginPath();
      ctx.ellipse(side * span * 0.104, span * 0.14, span * 0.018, span * 0.026, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cfd8e0';
      ctx.beginPath(); ctx.arc(side * span * 0.104, span * 0.14, span * 0.008, 0, Math.PI * 2); ctx.fill();
    }
  }

  function glowDot(ctx, x, y, radius, colour) {
    ctx.save();
    ctx.shadowColor = colour;
    ctx.shadowBlur = radius * 2.6;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- cockpit ------------------------------------------------------------
  function drawCockpitFrame(ctx, width, height, plane, time) {
    var panelTop = height * 0.715;
    // Nose cowling ahead, with the prop arc sweeping over it.
    var noseGrad = ctx.createLinearGradient(width * 0.38, 0, width * 0.62, 0);
    noseGrad.addColorStop(0, LIVERY.tealDark);
    noseGrad.addColorStop(0.5, '#17a2ae');
    noseGrad.addColorStop(1, LIVERY.tealDark);
    ctx.fillStyle = noseGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.415, panelTop + 6);
    ctx.quadraticCurveTo(width * 0.46, height * 0.585, width * 0.5, height * 0.575);
    ctx.quadraticCurveTo(width * 0.54, height * 0.585, width * 0.585, panelTop + 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = LIVERY.orange;
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 0.6, width * 0.032, height * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();
    var spin = time * (plane.throttle * 24 + 4);
    ctx.strokeStyle = 'rgba(235,248,255,0.4)';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (var blade = 0; blade < 3; blade++) {
      var angle = spin + blade * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.moveTo(width * 0.5, height * 0.6);
      ctx.lineTo(width * 0.5 + Math.cos(angle) * width * 0.155,
                 height * 0.6 + Math.sin(angle) * height * 0.19);
      ctx.stroke();
    }
    // Canopy pillars and header.
    ctx.fillStyle = '#10222f';
    pillar(ctx, 0, height, width * 0.045, panelTop, width * 0.105);
    pillar(ctx, width, height, width * 0.955, panelTop, width * 0.895);
    ctx.fillRect(0, 0, width, height * 0.035);
    // Instrument panel slab; gauges are drawn by hud-instruments.js.
    var panel = ctx.createLinearGradient(0, panelTop, 0, height);
    panel.addColorStop(0, '#1b2c3a');
    panel.addColorStop(1, '#0c1824');
    ctx.fillStyle = panel;
    ctx.beginPath();
    ctx.moveTo(width * 0.06, height);
    ctx.lineTo(width * 0.1, panelTop);
    ctx.quadraticCurveTo(width * 0.5, panelTop - height * 0.045, width * 0.9, panelTop);
    ctx.lineTo(width * 0.94, height);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,200,230,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width * 0.1, panelTop);
    ctx.quadraticCurveTo(width * 0.5, panelTop - height * 0.045, width * 0.9, panelTop);
    ctx.stroke();
    // Control yoke.
    ctx.strokeStyle = '#0a141e';
    ctx.lineWidth = Math.max(7, width * 0.009);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(width * 0.5, height * 0.985);
    ctx.lineTo(width * 0.5 + plane.roll * width * 0.02, height * 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width * 0.44 + plane.roll * width * 0.02, height * 0.905 + plane.roll * height * 0.018);
    ctx.quadraticCurveTo(width * 0.5 + plane.roll * width * 0.02, height * 0.875,
      width * 0.56 + plane.roll * width * 0.02, height * 0.905 - plane.roll * height * 0.018);
    ctx.stroke();
  }

  function pillar(ctx, outerX, height, innerTopX, panelTop, innerBottomX) {
    ctx.beginPath();
    ctx.moveTo(outerX, 0);
    ctx.lineTo(innerTopX, 0);
    ctx.lineTo(innerBottomX, panelTop + height * 0.05);
    ctx.lineTo(outerX, height);
    ctx.closePath(); ctx.fill();
  }

  // A dropped cargo crate under its little parachute.
  function drawFallingCargo(ctx, cam, drop) {
    if (!drop) return;
    var p = SB.Renderer.projectPoint(cam, drop.x, drop.y, drop.z);
    if (!p) return;
    var s = Math.max(3, 9 * p.scale);
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.arc(p.x, p.y - s * 1.5, s * 1.25, Math.PI, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,40,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x - s * 1.2, p.y - s * 1.5); ctx.lineTo(p.x, p.y);
    ctx.moveTo(p.x + s * 1.2, p.y - s * 1.5); ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = '#c98d4b';
    ctx.fillRect(p.x - s * 0.55, p.y, s * 1.1, s * 1.1);
    ctx.strokeStyle = '#8a5a26';
    ctx.strokeRect(p.x - s * 0.55, p.y, s * 1.1, s * 1.1);
  }

  SB.Aircraft = {
    drawChasePlane: drawChasePlane,
    drawCockpitFrame: drawCockpitFrame,
    drawFallingCargo: drawFallingCargo,
    roundRect: roundRect
  };
})();
