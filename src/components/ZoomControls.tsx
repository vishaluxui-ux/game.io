import { Maximize, Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Camera } from '../game/camera';
import { MAX_ZOOM, MIN_ZOOM } from '../game/camera';

const STEP = 1.2;

const ZoomButton = ({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    className="grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-white/15 disabled:cursor-default disabled:opacity-35"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
  >
    {children}
  </button>
);

export function ZoomControls({ camera }: { camera: Camera }) {
  const [zoom, setZoom] = useState(camera.zoom);

  useEffect(() => {
    camera.onZoom = setZoom;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.target instanceof HTMLInputElement) return;
      if (event.key === '+' || event.key === '=') camera.zoomBy(STEP);
      if (event.key === '-') camera.zoomBy(1 / STEP);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      camera.onZoom = () => {};
      window.removeEventListener('keydown', onKey);
    };
  }, [camera]);

  return (
    <div className="glass flex items-center gap-1 p-1 text-sm">
      <ZoomButton label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => camera.zoomBy(1 / STEP)}>
        <Minus size={16} />
      </ZoomButton>
      <span className="w-11 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
      <ZoomButton label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => camera.zoomBy(STEP)}>
        <Plus size={16} />
      </ZoomButton>
      <ZoomButton label="Center the room" onClick={() => camera.reset()}>
        <Maximize size={16} />
      </ZoomButton>
    </div>
  );
}
