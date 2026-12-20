export const LEVELS = [
  {
    name: 'BASALT CAUSEWAY',
    targetResistance: 4,
    requiredCells: 3,
    shadowSpeed: 38,
    ventCycle: 3.2,
    vents: [
      { x: 255, y: 205, phase: 0.1 },
      { x: 430, y: 375, phase: 1.8 },
      { x: 602, y: 230, phase: 2.5 }
    ],
    obstacles: [
      { x: 284, y: 282, width: 34, height: 30 },
      { x: 543, y: 312, width: 42, height: 34 },
      { x: 686, y: 258, width: 28, height: 38 }
    ],
    cells: [
      { x: 154, y: 210 }, { x: 364, y: 385 }, { x: 583, y: 350 }
    ],
    station: { x: 410, y: 270 }
  },
  {
    name: 'FURNACE RUN',
    targetResistance: 7,
    requiredCells: 4,
    shadowSpeed: 50,
    ventCycle: 2.7,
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
    cells: [
      { x: 148, y: 360 }, { x: 298, y: 300 }, { x: 504, y: 205 }, { x: 621, y: 355 }
    ],
    station: { x: 410, y: 270 }
  }
];
