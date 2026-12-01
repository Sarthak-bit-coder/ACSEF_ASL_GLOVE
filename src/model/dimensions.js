// Every proportion of the robot, in millimetres. Retune here.
// Axes: +Y up, +Z is the robot's front, the robot's RIGHT side is -X. y = 0 is the table top.
export const DIM = {
  sceneScale: 0.01, // model is built in mm, then the whole scene is scaled once

  print: { clearance: 0.3, minWall: 2.4, insertM3: { dia: 4.2, depth: 6 } },

  base: { width: 610, depth: 305, thickness: 18, clampInset: 40 },
  table: { width: 900, depth: 460, thickness: 30 },

  torso: {
    z: 62, // torso centre plane; leaves room for the PSU behind it on the base
    height: 380, // pelvis + shell
    pelvisHeight: 30,
    wall: 3.2,
    // [height above shell bottom, half width, half depth]
    profile: [
      [0, 128, 76],
      [40, 122, 74],
      [100, 124, 77],
      [180, 140, 83],
      [240, 149, 85],
      [295, 150, 81],
      [320, 142, 71],
      [338, 112, 59],
      [347, 76, 50],
      [350, 44, 44],
    ],
    squareness: 3, // superellipse exponent (2 = ellipse)
    roundTopFrom: 312, // above this the section blends back to a circle
    seamTabHeights: [45, 160, 255],
    pelvisScrew: { y: 10, z: 40 },
    pelvisBolts: { x: 85, z: 40 }, // M4 into the plywood
    shoulder: { y: 295, hornHole: 34, padSize: 66 },
    hatch: { width: 160, y0: 60, y1: 230, radius: 14, thickness: 5.4, ledge: 14 },
    cableNotch: { width: 60, height: 20 },
  },

  // Used from Phase 3 on
  arm: { upper: 230, forearm: 210, hand: 150, palmWidth: 75, shoulderHalfSpan: 170 },

  neck: {
    boreRadius: 22,
    spigotRadius: 28,
    // closed lathe profile [radius, height above torso top]; the bore is added automatically
    profile: [
      [43.6, -12], [43.6, 0], [54, 0], [54, 5], [40, 10], [33, 30],
      [31, 60], [31, 76], [28, 78], [28, 106], [26.5, 108],
    ],
  },

  head: {
    height: 190,
    width: 150, // including ears
    depth: 170,
    wall: 3.2,
    chinGap: 55, // chin height above the torso top
    zOffset: 14, // head centre in front of the neck axis
    splitZ: 14, // front (face) / back (skull) seam, head coordinates
    screwAngles: [90, 202, 338], // degrees in the face plane
    collarRadius: 35,
    collarTop: -40,
    eye: { x: 27, y: 0, radius: 12.5 },
    ear: { y: -10, z: -11, height: 50, depth: 30, tilt: 12 },
  },
};

// Derived heights (world y)
export const Y = {
  baseTop: DIM.base.thickness,
  shellBottom: DIM.base.thickness + DIM.torso.pelvisHeight,
  torsoTop: DIM.base.thickness + DIM.torso.height,
};
Y.shoulder = Y.shellBottom + DIM.torso.shoulder.y;
Y.headCentre = Y.torsoTop + DIM.head.chinGap + DIM.head.height / 2;
