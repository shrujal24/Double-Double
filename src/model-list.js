// Which models exist, which ones the start needs, and how far each level of detail is used.
// lods: [share of triangles, use up to N metres] · view: not drawn beyond N metres.
const small = { lods: [[1, 28], [0.4, Infinity]], view: 170 };
const mid = { lods: [[1, 40], [0.35, Infinity]], view: 320 };
const bldg = { lods: [[1, 70], [0.4, Infinity]], shadow: false };
const leafy = { lods: [[1, 70], [1, Infinity]] };
const car = { lods: [[1, 15], [0.4, 45], [0.12, Infinity]] };
export const MODEL_DEFS = {
  open_car: { raw: true }, pony: { raw: true },
  owdy: car, bmeh: car, mersay: car, moosetang: car,
  traffic: { pack: true, lods: [[1, 15], [0.4, 45], [0.12, Infinity]] },
  plow: { lods: [[1, 25], [0.35, 70], [0.1, Infinity]] }, scooter: { raw: true }, cruiser: { raw: true }, sportbike: { raw: true },
  truck: { raw: true }, truck_wheel: { raw: true },
  street_toronto: { pack: true, lods: [[1, 30], [0.4, 72], [0.12, 200], [0.05, Infinity]], shadow: false, flatFrom: 2 },
  bldg_victorian: bldg, bldg_condo: bldg, bldg_modern: bldg, bldg_greystone: bldg,
  cn_tower: { raw: true }, streetcar: mid, ctrain: mid,
  cone: { lods: [[1, 30], [0.3, Infinity]], view: 260 }, water_barrier: mid, jersey: mid, chevron_sign: mid, barricade: mid, arrow_board: mid, fence: mid, pothole: { lods: [[1, Infinity]], shadow: false },
  bollard: { lods: [[1, 30], [0.4, Infinity]], view: 200 }, street_light: mid, signal_mast: mid, ped_signal: small, bench: small, recycle_bin: small, hydrant: small, bike_rack: small, parking_sign: small,
  goose: mid, raccoon: mid, raccoon_pizza: mid, tree_summer: leafy, tree_fall: leafy, tree_winter: leafy, tree_cherry: leafy, bush: small, planter_box: small, flower_basket: { lods: [[0.7, 12], [0.25, 35], [0.08, Infinity]], view: 200 },
  bicycle: { raw: true }, bixi: { raw: true }, pine: leafy, pine_snow: leafy, lantern_maple: mid, lantern_van: mid, twist_towers: { raw: true }, mall: { raw: true },
};
export const CORE = ['truck', 'truck_wheel', 'traffic', 'scooter', 'cruiser', 'sportbike', 'street_toronto', 'cn_tower',
  'streetcar', 'street_light', 'signal_mast', 'ped_signal', 'bench', 'recycle_bin', 'hydrant', 'bike_rack', 'parking_sign',
  'tree_summer', 'bush', 'planter_box', 'flower_basket', 'lantern_maple', 'bicycle', 'bixi', 'cone', 'bollard', 'mall', 'twist_towers', 'goose', 'raccoon', 'raccoon_pizza', 'arrow_board', 'jersey', 'water_barrier', 'barricade', 'chevron_sign', 'pothole'];
