import type { ActionId, CatalogItem, FurnitureCategory } from '../game/types';

type Extra = Partial<Pick<CatalogItem, 'layer' | 'hasSurface' | 'actions'>>;

const item = (
  id: string,
  name: string,
  category: FurnitureCategory,
  price: number,
  size: readonly [number, number],
  height: number,
  color: string,
  extra: Extra = {},
): CatalogItem => ({ id, name, category, price, size, height, color, layer: 'solid', actions: [], ...extra });

const does = (...actions: ActionId[]): Extra => ({ actions });

/** Everything that can stand in the room. The Build/Buy catalog shows this same list. */
export const FURNITURE: readonly CatalogItem[] = [
  item('desk', 'Oak Desk', 'desk', 220, [3, 1], 1.15, '#B98050', { hasSurface: true }),
  item('computer', 'Studio Computer', 'desk', 650, [2, 1], 1.05, '#2B3440', { layer: 'top', ...does('work') }),
  item('desk-chair', 'Desk Chair', 'desk', 120, [1, 1], 1.85, '#3A4350'),
  item('bookshelf', 'Tall Bookshelf', 'desk', 180, [1, 1], 2.9, '#A8713F', does('read')),
  item('guitar', 'Acoustic Guitar', 'desk', 260, [1, 1], 1.7, '#D08A3E', does('guitar')),

  item('sofa', 'Three-Seat Sofa', 'living', 420, [3, 1], 1.35, '#C4824A', does('relax')),
  item('armchair', 'Reading Armchair', 'living', 240, [1, 1], 1.35, '#2F7F79', does('relax')),
  item('coffee-table', 'Coffee Table', 'living', 110, [2, 1], 0.65, '#B77B45', { hasSurface: true }),
  item('tv', 'TV on Stand', 'living', 540, [2, 1], 1.8, '#262C35', does('relax')),
  item('rug', 'Woven Rug', 'living', 90, [4, 3], 0.02, '#E6DAC0', { layer: 'rug' }),

  item('fridge', 'Steel Fridge', 'kitchen', 480, [1, 1], 2.7, '#AEBAC2', does('snack')),
  item('stove', 'Gas Stove', 'kitchen', 390, [1, 1], 1.3, '#A9B2B9', does('cook')),
  item('counter', 'Kitchen Counter', 'kitchen', 140, [1, 1], 1.3, '#1F7A74', { hasSurface: true }),
  item('kitchen-sink', 'Kitchen Sink', 'kitchen', 190, [1, 1], 1.3, '#1F7A74', does('wash')),
  item('island', 'Kitchen Island', 'kitchen', 320, [3, 1], 1.35, '#1F7A74', { hasSurface: true, ...does('eat') }),
  item('stool', 'Bar Stool', 'kitchen', 60, [1, 1], 1.05, '#A8713F'),
  item('coffee-maker', 'Coffee Maker', 'kitchen', 150, [1, 1], 0.75, '#C23B32', { layer: 'top', ...does('coffee') }),

  item('bed', 'Double Bed', 'bedroom', 600, [2, 3], 1.5, '#B77B45', does('sleep')),
  item('nightstand', 'Nightstand', 'bedroom', 80, [1, 1], 0.85, '#B77B45', { hasSurface: true }),
  item('wardrobe', 'Wardrobe', 'bedroom', 300, [2, 1], 2.9, '#B77B45'),
  item('phone', 'Bedside Phone & Lamp', 'bedroom', 200, [1, 1], 0.9, '#E9D9B8', { layer: 'top', ...does('socialize') }),

  item('shower', 'Glass Shower', 'bathroom', 520, [2, 2], 3.2, '#BFE3EC', does('shower')),
  item('sink', 'Bathroom Sink', 'bathroom', 160, [1, 1], 1.3, '#F4F6F7', does('wash')),
  item('toilet', 'Toilet', 'bathroom', 190, [1, 1], 1.45, '#F4F6F7', does('toilet')),

  item('plant', 'Monstera Plant', 'decor', 45, [1, 1], 2, '#3E8A4F'),
  item('floor-lamp', 'Floor Lamp', 'decor', 75, [1, 1], 2.5, '#F6D98A'),
];

const byId = new Map(FURNITURE.map((entry) => [entry.id, entry]));

export function getFurniture(id: string): CatalogItem {
  const found = byId.get(id);
  if (!found) throw new Error(`Unknown furniture: ${id}`);
  return found;
}

export const isFurnitureId = (id: string) => byId.has(id);
