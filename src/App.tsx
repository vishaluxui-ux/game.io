import { useEffect } from 'react';
import { SetupView } from './components/SetupView';
import { startLoop } from './game/loop';
import { useGameStore } from './store/gameStore';

export default function App() {
  useEffect(
    () =>
      startLoop({
        step: (seconds) => {
          const game = useGameStore.getState();
          // Phase 2 walks the character to the furniture before this call. For now they arrive at once.
          game.startNextTask();
          game.tick(seconds);
        },
      }),
    [],
  );
  return <SetupView />;
}
