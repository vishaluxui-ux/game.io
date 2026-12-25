import type { FloorType, Partition, PlacedItem, RoomLayout } from '../game/types';
import raw from './starterRoom.json';

const legend = raw.legend as Record<string, FloorType>;

/** A fresh copy each time, so editing one save never changes the starter layout. */
export function createStarterRoom(): RoomLayout {
  return {
    size: raw.size,
    floor: raw.floor.map((row) =>
      [...row].map((letter) => {
        const type = legend[letter];
        if (!type) throw new Error(`Unknown floor letter: ${letter}`);
        return type;
      }),
    ),
    partitions: raw.partitions.map((entry) => ({ ...entry }) as Partition),
    spawn: { ...raw.spawn },
    items: raw.items.map((entry) => ({ ...entry }) as PlacedItem),
  };
}
