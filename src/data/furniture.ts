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
  item('desk', 'Oak Desk', 'desk', 220, [2, 1], 0.75, '#A9744F', { hasSurface: true }),
  item('computer', 'Studio Computer', 'desk', 650, [1, 1], 0.5, '#334155', { layer: 'top', ...does('work') }),
  item('desk-chair', 'Desk Chair', 'desk', 120, [1, 1], 0.9, '#0F766E'),
  item('bookshelf', 'Tall Bookshelf', 'desk', 180, [1, 1], 1.8, '#8B5E3C', does('read')),
  item('guitar', 'Acoustic Guitar', 'desk', 260, [1, 1], 1.1, '#C2783A', does('guitar')),

  item('sofa', 'Two-Seat Sofa', 'living', 420, [2, 1], 0.8, '#0E7490', does('relax')),
  item('armchair', 'Reading Armchair', 'living', 240, [1, 1], 0.85, '#B45309', does('relax')),
  item('coffee-table', 'Coffee Table', 'living', 110, [2, 1], 0.4, '#B98556', { hasSurface: true }),
  item('tv', 'TV on Stand', 'living', 540, [2, 1], 1.1, '#1F2937', does('relax')),
  item('rug', 'Woven Rug', 'living', 90, [3, 2], 0.02, '#D97757', { layer: 'rug' }),

  item('fridge', 'Retro Fridge', 'kitchen', 480, [1, 1], 1.7, '#7FB5B0', does('snack')),
  item('stove', 'Gas Stove', 'kitchen', 390, [1, 1], 0.9, '#D1D5DB', does('cook')),
  item('counter', 'Kitchen Counter', 'kitchen', 140, [1, 1], 0.9, '#E7D8C3', { hasSurface: true }),
  item('island', 'Kitchen Island', 'kitchen', 320, [2, 1], 0.9, '#C9A27A', { hasSurface: true, ...does('eat') }),
  item('stool', 'Bar Stool', 'kitchen', 60, [1, 1], 0.65, '#92582F'),
  item('coffee-maker', 'Coffee Maker', 'kitchen', 150, [1, 1], 0.4, '#B91C1C', { layer: 'top', ...does('coffee') }),

  item('bed', 'Double Bed', 'bedroom', 600, [2, 3], 0.6, '#E8B04B', does('sleep')),
  item('nightstand', 'Nightstand', 'bedroom', 80, [1, 1], 0.55, '#9A6B45', { hasSurface: true }),
  item('wardrobe', 'Wardrobe', 'bedroom', 300, [1, 1], 1.9, '#7C5236'),
  item('phone', 'Phone', 'bedroom', 200, [1, 1], 0.1, '#22D3EE', { layer: 'top', ...does('socialize') }),

  item('shower', 'Glass Shower', 'bathroom', 520, [1, 1], 2, '#A5D8E6', does('shower')),
  item('sink', 'Bathroom Sink', 'bathroom', 160, [1, 1], 0.85, '#F1F5F9', does('wash')),
  item('toilet', 'Toilet', 'bathroom', 190, [1, 1], 0.8, '#F8FAFC', does('toilet')),

  item('plant', 'Monstera Plant', 'decor', 45, [1, 1], 1.1, '#3F8F5B'),
  item('floor-lamp', 'Floor Lamp', 'decor', 75, [1, 1], 1.6, '#FCD34D'),
];

const byId = new Map(FURNITURE.map((entry) => [entry.id, entry]));

export function getFurniture(id: string): CatalogItem {
  const found = byId.get(id);
  if (!found) throw new Error(`Unknown furniture: ${id}`);
  return found;
}

export const isFurnitureId = (id: string) => byId.has(id);
