// flight-physics.js - the courier plane's flight model: throttle and drag,
// pitch / roll / yaw discipline, stall, fuel burn, ground roll, landing
// quality and hull damage. Pure state stepping; drawing lives elsewhere.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});
  var World = SB.World;

  var KNOTS_TO_MS = 0.5144;
  var STALL_SPEED_KT = 58;
  var MAX_SPEED_KT = 215;

  function createPlane() {
    return {
      x: 0, y: 300, z: -2600,
      heading: 0, pitch: 0, roll: 0,
      speedKt: 122, throttle: 0.68,
      fuel: 100, hull: 100,
      verticalSpeed: 0, onGround: false, stalled: false,
      gearDown: true, crashed: false, shake: 0
    };
  }

  function resetPlaneOnRunway(plane) {
    plane.x = World.RUNWAY.centerX;
    plane.z = -620;
    plane.y = World.RUNWAY.elevation + 3;
    plane.heading = 0; plane.pitch = 0; plane.roll = 0;
    plane.speedKt = 0; plane.throttle = 0;
    plane.onGround = true; plane.stalled = false; plane.crashed = false;
  }

  function placePlaneAirborne(plane, x, y, z, heading, speedKt) {
    plane.x = x; plane.y = y; plane.z = z;
    plane.heading = heading; plane.pitch = 0; plane.roll = 0;
    plane.speedKt = speedKt; plane.throttle = 0.68;
    plane.onGround = false; plane.stalled = false; plane.crashed = false;
  }

  // input: {pitch -1..1 (positive nose up), roll -1..1, yaw -1..1,
  //         throttleDelta per second, throttleSet or null}
  // events: array the caller drains ('stall', 'touchdown', 'crash', ...)
  function stepPlane(plane, input, dt, events) {
    if (plane.crashed) return;
    dt = Math.min(dt, 0.05);

    if (input.throttleSet !== null && input.throttleSet !== undefined) {
      plane.throttle = clamp(input.throttleSet, 0, 1);
    } else {
      plane.throttle = clamp(plane.throttle + input.throttleDelta * dt, 0, 1);
    }
    if (plane.fuel <= 0) plane.throttle = 0;

    var authority = clamp(plane.speedKt / 95, 0.25, 1.15);
    if (!plane.onGround) {
      plane.pitch += input.pitch * 0.85 * authority * dt;
      plane.pitch -= plane.pitch * 0.22 * dt; // gentle stability
      plane.pitch = clamp(plane.pitch, -0.72, 0.62);
      plane.roll += input.roll * 2.4 * authority * dt;
      plane.roll -= plane.roll * (input.roll === 0 ? 1.7 : 0.25) * dt;
      plane.roll = clamp(plane.roll, -1.25, 1.25);
      var turnRate = Math.sin(plane.roll) * 0.62 * clamp(105 / Math.max(plane.speedKt, 55), 0.55, 1.5);
      plane.heading = World.wrapAngle(plane.heading + (turnRate + input.yaw * 0.22 * authority) * dt);
    } else {
      plane.roll *= Math.max(0, 1 - 6 * dt);
      plane.pitch = plane.speedKt > 62 ? clamp(plane.pitch + input.pitch * 0.7 * dt, 0, 0.34) : 0;
      plane.heading = World.wrapAngle(plane.heading + input.yaw * 0.35 * clamp(plane.speedKt / 40, 0, 1) * dt);
    }

    // Thrust versus drag, with gravity trading speed for height.
    var thrust = plane.throttle * 42;
    var drag = 0.00155 * plane.speedKt * plane.speedKt + Math.abs(plane.roll) * 3.2;
    var gravityAlongPath = -Math.sin(plane.pitch) * 58;
    plane.speedKt = clamp(plane.speedKt + (thrust - drag + gravityAlongPath) * dt, 0, MAX_SPEED_KT);
    if (plane.onGround) plane.speedKt = Math.max(0, plane.speedKt - 4.5 * dt);

    // Fuel is a decision: full throttle climbs fast and empties the tank.
    if (plane.throttle > 0.02) {
      plane.fuel = Math.max(0, plane.fuel - dt * (0.16 + plane.throttle * plane.throttle * 0.62));
    }

    var speedMs = plane.speedKt * KNOTS_TO_MS;
    var wasStalled = plane.stalled;
    plane.stalled = !plane.onGround && plane.speedKt < STALL_SPEED_KT;
    if (plane.stalled && !wasStalled) events.push({ type: 'stall-start' });
    if (!plane.stalled && wasStalled) events.push({ type: 'stall-end' });

    var liftSink = 0;
    if (plane.stalled) {
      liftSink = (STALL_SPEED_KT - plane.speedKt) * 0.34;
      plane.pitch -= 0.55 * dt; // nose drops: dive to recover
      plane.shake = Math.min(1, plane.shake + dt * 3);
    } else {
      plane.shake = Math.max(0, plane.shake - dt * 2.2);
    }

    var forward = Math.cos(plane.pitch) * speedMs;
    plane.x += Math.sin(plane.heading) * forward * dt;
    plane.z += Math.cos(plane.heading) * forward * dt;
    plane.verticalSpeed = Math.sin(plane.pitch) * speedMs - liftSink;
    if (!plane.onGround) plane.y += plane.verticalSpeed * dt;
    plane.y = Math.min(plane.y, 2400);

    // Keep the courier inside the archipelago with a soft turn-back warning.
    var range = Math.sqrt(plane.x * plane.x + plane.z * plane.z);
    if (range > 12500) events.push({ type: 'edge-of-chart' });

    resolveGroundContact(plane, dt, events);
  }

  function resolveGroundContact(plane, dt, events) {
    var ground = Math.max(World.terrainHeight(plane.x, plane.z), World.SEA_LEVEL);
    var gearHeight = 3;
    if (plane.y > ground + gearHeight) {
      if (plane.onGround && plane.pitch > 0.05 && plane.speedKt > 64) {
        plane.onGround = false;
        events.push({ type: 'takeoff' });
      }
      return;
    }
    plane.y = ground + gearHeight;
    if (plane.onGround) {
      // Rolling: refuel and repair slowly at the home airfield.
      if (World.isOnRunway(plane.x, plane.z, 30) && plane.speedKt < 6) {
        plane.fuel = Math.min(100, plane.fuel + dt * 9);
        plane.hull = Math.min(100, plane.hull + dt * 4);
      }
      if (!World.isOnRunway(plane.x, plane.z, 8) && plane.speedKt > 26) {
        damagePlane(plane, dt * 9, events, 'rough ground');
      }
      return;
    }

    var onRunway = World.isOnRunway(plane.x, plane.z, 4);
    var headingError = Math.abs(World.wrapAngle(plane.heading));
    var aligned = headingError < 0.22 || Math.abs(Math.abs(World.wrapAngle(plane.heading)) - Math.PI) < 0.22;
    var gentle = plane.verticalSpeed > -6.5;
    var slowEnough = plane.speedKt < 118;
    if (onRunway && aligned && gentle && slowEnough && Math.abs(plane.roll) < 0.3) {
      plane.onGround = true;
      plane.pitch = 0; plane.roll = 0;
      events.push({
        type: 'touchdown',
        centerlineError: Math.abs(plane.x - World.RUNWAY.centerX),
        zoneError: Math.abs(plane.z - World.RUNWAY.touchdownZ),
        sinkRate: plane.verticalSpeed,
        speedKt: plane.speedKt
      });
    } else if (plane.verticalSpeed > -3.2 && plane.speedKt < 82 && ground > World.SEA_LEVEL + 1) {
      // A survivable belly arrival on a beach or field, at a hull cost.
      plane.onGround = true;
      plane.pitch = 0; plane.roll = 0;
      damagePlane(plane, 16, events, 'off-field landing');
      events.push({ type: 'rough-touchdown' });
    } else {
      plane.crashed = true;
      plane.hull = 0;
      events.push({ type: 'crash', reason: ground <= World.SEA_LEVEL + 0.5 ? 'ditched in the sea' : 'flew into the island' });
    }
  }

  function damagePlane(plane, amount, events, reason) {
    if (plane.crashed) return;
    plane.hull = Math.max(0, plane.hull - amount);
    plane.shake = Math.min(1, plane.shake + 0.55);
    events.push({ type: 'damage', amount: amount, reason: reason });
    if (plane.hull <= 0) {
      plane.crashed = true;
      events.push({ type: 'crash', reason: 'the airframe gave up (' + reason + ')' });
    }
  }

  function clamp(value, lo, hi) { return Math.min(hi, Math.max(lo, value)); }

  SB.Physics = {
    STALL_SPEED_KT: STALL_SPEED_KT,
    createPlane: createPlane,
    resetPlaneOnRunway: resetPlaneOnRunway,
    placePlaneAirborne: placePlaneAirborne,
    stepPlane: stepPlane,
    damagePlane: damagePlane,
    clamp: clamp
  };
})();
