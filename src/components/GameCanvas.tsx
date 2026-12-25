import { useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';
import { ACTIONS } from '../data/actions';
import { getFurniture } from '../data/furniture';
import { Actor } from '../game/actor';
import type { Camera } from '../game/camera';
import { isWalkable } from '../game/grid';
import type { Point } from '../game/iso';
import { startLoop } from '../game/loop';
import { Renderer } from '../game/render/renderer';
import { useGameStore } from '../store/gameStore';

/** A press that moves less than this many pixels is a click, not a drag. */
const DRAG_THRESHOLD = 5;

interface Props {
  camera: Camera;
  onMessage: (text: string) => void;
}

/** Hosts the canvas. The game loop reads the store directly, so React does not redraw every frame. */
export function GameCanvas({ camera, onMessage }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const world = useRef<{ renderer: Renderer; actor: Actor } | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const dragged = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const actor = new Actor(useGameStore.getState().room);
    const renderer = new Renderer(canvas, camera, actor);
    actor.onMessage = onMessage;
    world.current = { renderer, actor };

    const resize = () => renderer.resize(canvas.clientWidth, canvas.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    // Added by hand because React's wheel listener cannot stop the page from scrolling.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = canvas.getBoundingClientRect();
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      const amount = Math.max(-120, Math.min(120, event.deltaY * lines));
      const speed = event.ctrlKey ? 0.01 : 0.0018;
      camera.zoomBy(Math.exp(-amount * speed), { x: event.clientX - box.left, y: event.clientY - box.top });
    };
    canvas.addEventListener('wheel', wheel, { passive: false });

    const stop = startLoop({
      step: (seconds) => useGameStore.getState().tick(seconds),
      render: (seconds) => {
        if (useGameStore.getState().characterCreated) actor.update(seconds);
        camera.update(seconds);
        renderer.render(useGameStore.getState(), seconds);
      },
    });
    return () => {
      stop();
      observer.disconnect();
      canvas.removeEventListener('wheel', wheel);
      world.current = null;
    };
  }, [camera, onMessage]);

  const local = (event: PointerEvent): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const hover = (point: Point) => {
    const { renderer } = world.current!;
    renderer.hovered = renderer.itemAt(useGameStore.getState().room, camera.toWorld(point));
    const canvas = canvasRef.current!;
    canvas.style.cursor = renderer.hovered ? 'pointer' : 'grab';
    const action = renderer.hovered && getFurniture(renderer.hovered.catalogId).actions[0];
    canvas.title = action ? ACTIONS[action].label : '';
  };

  const click = (point: Point) => {
    const { renderer, actor } = world.current!;
    const game = useGameStore.getState();
    if (!game.characterCreated) return onMessage('Press Start Life to begin.');
    const at = camera.toWorld(point);
    const item = renderer.itemAt(game.room, at);
    const action = item && getFurniture(item.catalogId).actions[0];
    if (item && action) {
      const result = game.queueAction(action, item.uid);
      return onMessage(result.ok ? `${ACTIONS[action].label} added to the queue.` : `${result.reason}.`);
    }
    const tile = renderer.tileAt(game.room, at);
    if (tile && isWalkable(game.room, tile)) actor.walkTo(tile);
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) dragged.current = 0;
    pointers.current.set(event.pointerId, local(event));
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = local(event);
    const before = pointers.current.get(event.pointerId);
    if (!before) return hover(point);

    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      // Two fingers: pinch to zoom around the point between them.
      const was = Math.hypot(before.x - other.x, before.y - other.y);
      const now = Math.hypot(point.x - other.x, point.y - other.y);
      if (was > 0 && now > 0) camera.zoomBy(now / was, { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 });
      dragged.current = DRAG_THRESHOLD;
    } else {
      dragged.current += Math.hypot(point.x - before.x, point.y - before.y);
      if (dragged.current >= DRAG_THRESHOLD) {
        camera.panBy(point.x - before.x, point.y - before.y);
        event.currentTarget.style.cursor = 'grabbing';
      }
    }
    pointers.current.set(event.pointerId, point);
  };

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    event.currentTarget.style.cursor = 'grab';
    if (event.type === 'pointerup' && dragged.current < DRAG_THRESHOLD) click(local(event));
  };

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 size-full touch-none select-none"
      aria-label="Your apartment. Click furniture to use it, or the floor to walk."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        if (world.current) world.current.renderer.hovered = null;
      }}
    />
  );
}
