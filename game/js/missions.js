// missions.js - three different courier jobs over the same archipelago:
//  1. Ring Run: thread eight glowing rings in order against the clock.
//  2. Tern Delivery: carry cargo to Tern Island, drop it in the beacon
//     zone, then get home and land before the timer and tank run out.
//  3. Greased Landing: one precision approach, scored on touchdown zone,
//     centreline, sink rate and speed.
// Finishing a job banks score and offers the next, harder round.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});
  var World = SB.World;

  var RING_COURSE = [
    { x: 0, y: 300, z: -900, radius: 85 },
    { x: 950, y: 360, z: 250, radius: 80 },
    { x: 1750, y: 470, z: 1650, radius: 78 },
    { x: 350, y: 560, z: 2850, radius: 75 },
    { x: -1400, y: 500, z: 2300, radius: 75 },
    { x: -2250, y: 420, z: 500, radius: 72 },
    { x: -1500, y: 340, z: -1400, radius: 70 },
    { x: -250, y: 290, z: -2350, radius: 68 }
  ];
  var DELIVERY_ZONE = { x: 5400, y: 330, z: 6400, radius: 420 };
  var MISSION_NAMES = ['', 'Ring Run', 'Tern Delivery', 'Greased Landing'];

  function createMissionState() {
    return {
      number: 1, round: 1, phase: 'menu',
      ringIndex: 0, cargoAboard: true, delivered: false,
      timeLeft: 0, elapsed: 0, score: 0, message: '', messageTime: 0,
      lastLandingGrade: ''
    };
  }

  function startMission(mission, number, plane) {
    mission.number = number;
    mission.phase = 'flying';
    mission.ringIndex = 0;
    mission.cargoAboard = number === 2;
    mission.delivered = false;
    mission.elapsed = 0;
    mission.lastLandingGrade = '';
    var tightness = Math.max(0.72, 1 - (mission.round - 1) * 0.09);
    if (number === 1) {
      mission.timeLeft = Math.round(210 * tightness);
      SB.Physics.placePlaneAirborne(plane, 0, 300, -2700, 0, 126);
      say(mission, 'Thread all 8 rings in order. Gold ring is next.');
    } else if (number === 2) {
      mission.timeLeft = Math.round(300 * tightness);
      SB.Physics.resetPlaneOnRunway(plane);
      say(mission, 'Cargo loaded. Throttle up, take off north, deliver to Tern Island.');
    } else {
      mission.timeLeft = Math.round(150 * tightness);
      SB.Physics.placePlaneAirborne(plane, 140, 330, -4300, 0, 108);
      plane.throttle = 0.42;
      say(mission, 'Final approach, runway 36. Grease it onto the touchdown zone.');
    }
  }

  function say(mission, text) {
    mission.message = text;
    mission.messageTime = 6;
  }

  // The current objective as a world point plus a short HUD label.
  function currentObjective(mission, plane) {
    if (mission.number === 1) {
      var ring = RING_COURSE[Math.min(mission.ringIndex, RING_COURSE.length - 1)];
      return { x: ring.x, y: ring.y, z: ring.z, radius: ring.radius,
               label: 'Ring ' + (mission.ringIndex + 1) + ' of ' + RING_COURSE.length };
    }
    if (mission.number === 2 && !mission.delivered) {
      return { x: DELIVERY_ZONE.x, y: DELIVERY_ZONE.y, z: DELIVERY_ZONE.z,
               radius: DELIVERY_ZONE.radius, label: 'Drop zone: Tern Island (Space)' };
    }
    return { x: World.RUNWAY.centerX, y: World.RUNWAY.elevation + 10,
             z: World.RUNWAY.touchdownZ, radius: 120,
             label: mission.number === 2 ? 'Land home on runway 36' : 'Touchdown zone, runway 36' };
  }

  function objectiveDistance(mission, plane) {
    var o = currentObjective(mission, plane);
    var dx = o.x - plane.x, dy = o.y - plane.y, dz = o.z - plane.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  // Returns score gained this step; pushes events for sound and banners.
  function updateMission(mission, plane, dt, events, dropPressed) {
    if (mission.phase !== 'flying') return 0;
    mission.elapsed += dt;
    mission.timeLeft -= dt;
    if (mission.messageTime > 0) mission.messageTime -= dt;
    var gained = 0;

    if (mission.timeLeft <= 0) {
      mission.phase = 'failed';
      events.push({ type: 'mission-failed', reason: 'out of time' });
      return 0;
    }
    if (plane.fuel <= 0 && plane.onGround && plane.speedKt < 3 && !World.isOnRunway(plane.x, plane.z, 40)) {
      mission.phase = 'failed';
      events.push({ type: 'mission-failed', reason: 'stranded with an empty tank' });
      return 0;
    }

    if (mission.number === 1) {
      var ring = RING_COURSE[mission.ringIndex];
      if (ring) {
        var dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
        var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < ring.radius * 0.92) {
          var accuracy = Math.max(0, 1 - dist / ring.radius);
          gained += 400 + Math.round(accuracy * 600);
          mission.ringIndex++;
          events.push({ type: 'ring', accuracy: accuracy, index: mission.ringIndex });
          if (mission.ringIndex >= RING_COURSE.length) {
            gained += Math.round(mission.timeLeft) * 8;
            completeMission(mission, events, 'Ring course clear!');
          } else {
            say(mission, 'Ring ' + mission.ringIndex + ' clean. Next ring lit gold.');
          }
        }
      }
    }

    if (mission.number === 2 && !mission.delivered) {
      var near = World.distance2D(plane.x, plane.z, DELIVERY_ZONE.x, DELIVERY_ZONE.z);
      if (dropPressed && mission.cargoAboard) {
        if (near < DELIVERY_ZONE.radius && plane.y < DELIVERY_ZONE.y + 260 && !plane.onGround) {
          mission.cargoAboard = false;
          mission.delivered = true;
          var centre = Math.max(0, 1 - near / DELIVERY_ZONE.radius);
          gained += 900 + Math.round(centre * 700);
          events.push({ type: 'delivery', accuracy: centre });
          say(mission, 'Cargo away, dead centre. Now get home and land.');
        } else {
          say(mission, 'Too far from the beacon to drop. Get inside the gold circle.');
          events.push({ type: 'denied' });
        }
      }
    }
    return gained;
  }

  // Called by the main loop on a touchdown event: grades the landing and
  // completes landing-based missions.
  function onTouchdown(mission, touchdown, events) {
    var grade = gradeLanding(touchdown);
    mission.lastLandingGrade = grade.label;
    if (mission.phase !== 'flying') return grade.score;
    if (mission.number === 3) {
      completeMission(mission, events, 'Touchdown: ' + grade.label);
      return grade.score + Math.round(Math.max(0, mission.timeLeft)) * 4;
    }
    if (mission.number === 2 && mission.delivered) {
      completeMission(mission, events, 'Home safe. Delivery complete!');
      return grade.score + Math.round(Math.max(0, mission.timeLeft)) * 6;
    }
    say(mission, 'Down safely (' + grade.label + '). Refuelling on the apron.');
    return Math.round(grade.score * 0.25);
  }

  function gradeLanding(t) {
    var centre = Math.max(0, 1 - t.centerlineError / 24);
    var zone = Math.max(0, 1 - t.zoneError / 520);
    var sink = Math.max(0, 1 - Math.abs(t.sinkRate) / 6.5);
    var speed = Math.max(0, 1 - Math.abs(t.speedKt - 78) / 45);
    var score = Math.round(1600 * (centre * 0.3 + zone * 0.3 + sink * 0.25 + speed * 0.15));
    var label = score > 1250 ? 'greased it' : score > 900 ? 'smooth' : score > 550 ? 'firm but fair' : 'a bit agricultural';
    return { score: score, label: label };
  }

  function completeMission(mission, events, headline) {
    mission.phase = 'complete';
    events.push({ type: 'mission-complete', headline: headline });
  }

  SB.Missions = {
    RING_COURSE: RING_COURSE,
    DELIVERY_ZONE: DELIVERY_ZONE,
    MISSION_NAMES: MISSION_NAMES,
    createMissionState: createMissionState,
    startMission: startMission,
    currentObjective: currentObjective,
    objectiveDistance: objectiveDistance,
    updateMission: updateMission,
    onTouchdown: onTouchdown,
    gradeLanding: gradeLanding,
    say: say
  };
})();
