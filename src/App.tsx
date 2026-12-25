import { useCallback, useRef, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { StatusPanel } from './components/StatusPanel';
import { ZoomControls } from './components/ZoomControls';
import { Camera } from './game/camera';

const MESSAGE_MS = 3500;

export default function App() {
  const [camera] = useState(() => new Camera());
  const [message, setMessage] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showMessage = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(''), MESSAGE_MS);
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden">
      <GameCanvas camera={camera} onMessage={showMessage} />
      <div className="absolute top-4 left-4">
        <StatusPanel />
      </div>
      <div className="absolute right-4 bottom-4">
        <ZoomControls camera={camera} />
      </div>
      <p role="status" className="glass pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 px-4 py-2 text-sm empty:hidden">
        {message}
      </p>
    </main>
  );
}
