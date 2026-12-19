// world-terrain.js - the Skyborn archipelago: island heightfield, sea level,
// the home runway, delivery island and deterministic scatter helpers.
// World units are metres. x grows east, z grows north, y is altitude.
// Heading 0 faces north (+z); heading grows clockwise seen from above.
(function () {
  'use strict';
  var SB = (window.Skyborn = window.Skyborn || {});

  var SEA_LEVEL = 0;
  var RUNWAY = {
    centerX: 0, centerZ: 0, heading: 0, // runway 36, pointing north
    length: 1500, width: 48, elevation: 7,
    touchdownZ: -430 // ideal touchdown point, south of centre
  };

  // Each island is a sum of smooth gaussian peaks over a broad base.
  var ISLANDS = [
    { name: 'Home Island', x: 0, z: 0, peaks: [
      { x: 0, z: 0, amp: 52, sigma: 2500 },
      { x: -1500, z: 900, amp: 330, sigma: 1150 },
      { x: 1750, z: -1500, amp: 380, sigma: 1250 },
      { x: -2100, z: -1900, amp: 240, sigma: 1000 },
      { x: 1500, z: 1900, amp: 210, sigma: 950 }
    ]},
    { name: 'Tern Island', x: 5400, z: 6400, peaks: [
      { x: 5400, z: 6400, amp: 150, sigma: 1700 },
      { x: 4900, z: 7000, amp: 360, sigma: 900 },
      { x: 6100, z: 5800, amp: 250, sigma: 800 }
    ]},
    { name: 'Gull Rock', x: -5200, z: 5200, peaks: [
      { x: -5200, z: 5200, amp: 120, sigma: 1400 },
      { x: -5600, z: 5800, amp: 420, sigma: 850 }
    ]},
    { name: 'South Cay', x: -2600, z: -5600, peaks: [
      { x: -2600, z: -5600, amp: 90, sigma: 1500 },
      { x: -3000, z: -5000, amp: 230, sigma: 750 }
    ]},
    { name: 'East Spit', x: 6800, z: -2600, peaks: [
      { x: 6800, z: -2600, amp: 110, sigma: 1500 },
      { x: 7300, z: -3200, amp: 300, sigma: 800 }
    ]}
  ];

  function ridgeNoise(x, z) {
    // Cheap layered sine ridges so slopes are not perfectly smooth cones.
    return Math.sin(x * 0.0016 + z * 0.0009) * 14
         + Math.sin(x * -0.0007 + z * 0.0021) * 10
         + Math.sin((x + z) * 0.0042) * 4;
  }

  function rawIslandHeight(x, z) {
    var h = -26; // sea floor
    for (var i = 0; i < ISLANDS.length; i++) {
      var peaks = ISLANDS[i].peaks;
      for (var j = 0; j < peaks.length; j++) {
        var p = peaks[j];
        var dx = x - p.x, dz = z - p.z;
        var d2 = dx * dx + dz * dz;
        var s2 = p.sigma * p.sigma;
        if (d2 < s2 * 9) h += p.amp * Math.exp(-d2 / (2 * s2));
      }
    }
    if (h > 4) h += ridgeNoise(x, z) * Math.min(1, h / 160);
    return h;
  }

  function smoothstep(edge0, edge1, value) {
    var t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  // Height of the ground (or sea floor) at a world point. The airfield
  // apron around the runway is flattened so takeoffs and landings are fair.
  function terrainHeight(x, z) {
    var h = rawIslandHeight(x, z);
    var along = Math.abs(z - RUNWAY.centerZ);
    var across = Math.abs(x - RUNWAY.centerX);
    var flat = smoothstep(1500, 850, along) * smoothstep(620, 300, across);
    if (flat > 0) h = h * (1 - flat) + RUNWAY.elevation * flat;
    // Approach and departure corridor along the runway axis, so final
    // approach is not blocked by the island dome.
    var corridor = smoothstep(2900, 1600, along) * smoothstep(720, 330, across);
    if (corridor > 0) {
      var cap = RUNWAY.elevation + Math.max(0, along - 760) * 0.016;
      if (h > cap) h = h * (1 - corridor) + cap * corridor;
    }
    // Harbour town terrace east of the runway: buildings sit on a shelf.
    var town = smoothstep(1450, 950, Math.abs(x - 620)) * smoothstep(1150, 680, Math.abs(z));
    if (town > 0) h = h * (1 - town) + 17 * town;
    return h;
  }

  function isOnRunway(x, z, margin) {
    margin = margin || 0;
    return Math.abs(x - RUNWAY.centerX) <= RUNWAY.width / 2 + margin
        && Math.abs(z - RUNWAY.centerZ) <= RUNWAY.length / 2 + margin;
  }

  // Deterministic 0..1 hash for scatter (trees, houses, wave sparkle).
  function hash2(a, b) {
    var n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function distance2D(ax, az, bx, bz) {
    var dx = ax - bx, dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // Bearing from one point to another, in radians of heading.
  function bearingTo(ax, az, bx, bz) {
    return Math.atan2(bx - ax, bz - az);
  }

  function wrapAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  SB.World = {
    SEA_LEVEL: SEA_LEVEL,
    RUNWAY: RUNWAY,
    ISLANDS: ISLANDS,
    terrainHeight: terrainHeight,
    isOnRunway: isOnRunway,
    hash2: hash2,
    distance2D: distance2D,
    bearingTo: bearingTo,
    wrapAngle: wrapAngle,
    smoothstep: smoothstep
  };
})();
