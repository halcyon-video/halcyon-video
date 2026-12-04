// Feet per Meshy unit, fitted to the existing 6 ft sale-table top.
export const TABLE_SCALE = 6 / 1.9031713;
export const TABLE_FLOOR = -.4795857;
// Six full VHS bays per tier. The narrow space beyond the rightmost fin
// is the end margin. Coordinates are in the delivered mesh's local axes.
export const SALE_TIERS = [
  { y: -.011, z: .19, edges: [-.924, -.624, -.314, .002, .31, .616, .875] },
  { y: .267, z: -.18, edges: [-.924, -.627, -.336, -.031, .266, .554, .856] },
];
