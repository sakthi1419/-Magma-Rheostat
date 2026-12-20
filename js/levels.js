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
    cells: [
      { x: 148, y: 360 }, { x: 298, y: 300 }, { x: 504, y: 205 }, { x: 621, y: 355 }
    ],
    station: { x: 410, y: 270 }
  }
];
