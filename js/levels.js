export const LEVELS = [
  {
    name: 'TUTORIAL: BASALT CAUSEWAY',
    description: 'A controlled first run. Learn the rheostat, manage one cargo lane, and gather the ember cells.',
    difficulty: 'APPRENTICE',
    targetResistance: 4,
    timeLimit: 120,
    requiredCells: 3,
    startPosition: { x: 75, y: 285 },
    tutorial: true,
    ventCycle: 8.5,
    vents: [
      { x: 652, y: 252, phase: 0.6 }
    ],
    obstacles: [
      { x: 278, y: 312, width: 38, height: 32 },
      { x: 532, y: 272, width: 34, height: 28 }
    ],
    rollers: [],
    lavaHazards: [],
    conveyors: [
      { y: 395, direction: 1, width: 724, height: 22 }
    ],
    cargo: [
      { x: 590, y: 395, direction: 1, speedMultiplier: 0.78, width: 20, height: 14 }
    ],
    cells: [
      { x: 154, y: 210 }, { x: 364, y: 385 }, { x: 583, y: 350 }
    ],
    station: { x: 410, y: 270 }
  },
  {
    name: 'CALDERA SWITCHBACK',
    description: 'Two independent belts, split passages, cycling vents, and a shadow close on your trail.',
    difficulty: 'EXPERT',
    targetResistance: 7,
    timeLimit: 58,
    requiredCells: 4,
    startPosition: { x: 72, y: 310 },
    ventCycle: 2.35,
    vents: [
      { x: 195, y: 365, phase: 1.4 },
      { x: 322, y: 190, phase: 0.3 },
      { x: 486, y: 370, phase: 2.2 },
      { x: 623, y: 205, phase: 1.1 }
    ],
    obstacles: [
      { x: 250, y: 285, width: 40, height: 34 },
      { x: 430, y: 228, width: 36, height: 42 },
      { x: 570, y: 306, width: 42, height: 30 },
      { x: 680, y: 370, width: 30, height: 34 }
    ],
    barriers: [
      { x: 356, y: 218, width: 18, height: 76 },
      { x: 356, y: 337, width: 18, height: 66 },
      { x: 466, y: 168, width: 18, height: 66 },
      { x: 466, y: 286, width: 18, height: 82 }
    ],
    rollers: [
      { x: 360, y: 330, minX: 324, maxX: 480, speed: 42, direction: 1, radius: 12, laneId: 'lower' },
      { x: 610, y: 269, minX: 548, maxX: 694, speed: 31, direction: -1, radius: 10, laneId: 'upper' }
    ],
    lavaHazards: [
      { x: 212, y: 226, width: 68, height: 18, phase: 1.2, cycle: 4.7 },
      { x: 539, y: 350, width: 72, height: 20, phase: 2.1, cycle: 4.7 }
    ],
    conveyors: [
      { id: 'upper', initialResistance: 4, targetResistance: 7, y: 177, direction: 1, width: 724, height: 22 },
      { id: 'lower', initialResistance: 6, targetResistance: 8, y: 395, direction: -1, width: 724, height: 22 }
    ],
    cargo: [
      { x: 115, y: 177, direction: 1, speedMultiplier: 1.24, width: 20, height: 14, laneId: 'upper' },
      { x: 465, y: 177, direction: 1, speedMultiplier: 0.78, width: 20, height: 14, laneId: 'upper' },
      { x: 705, y: 395, direction: -1, speedMultiplier: 1.2, width: 20, height: 14, laneId: 'lower' },
      { x: 345, y: 395, direction: -1, speedMultiplier: 0.76, width: 20, height: 14, laneId: 'lower' }
    ],
    cells: [
      { x: 148, y: 360 }, { x: 298, y: 300 }, { x: 504, y: 205 }, { x: 621, y: 355 }
    ],
    stations: [
      { x: 300, y: 266, label: 'UPPER COIL', laneId: 'upper' },
      { x: 610, y: 304, label: 'LOWER COIL', laneId: 'lower' }
    ],
    collisionObjectives: [
      { laneId: 'upper', minimumResistance: 7, safeSeconds: 5 },
      { laneId: 'lower', minimumResistance: 8, safeSeconds: 5 }
    ],
    environment: 'deep-caldera'
  }
];
