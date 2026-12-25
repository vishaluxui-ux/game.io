/** Game rules run 10 times a second. Drawing runs every frame, so it stays smooth. */
const STEP_SECONDS = 0.1;

/** A tab that was hidden resumes where it stopped. Needs do not drain while nobody is watching. */
const LONGEST_FRAME_SECONDS = 0.5;

export interface LoopHandlers {
  /** Advance the rules by a fixed number of real seconds. */
  step: (seconds: number) => void;
  /** Draw one frame. */
  render?: (frameSeconds: number) => void;
}

/** Starts the loop and returns a function that stops it. It lives outside React. */
export function startLoop({ step, render }: LoopHandlers): () => void {
  let previous = performance.now();
  let waiting = 0;
  let frame = requestAnimationFrame(function run(now) {
    const seconds = Math.min(LONGEST_FRAME_SECONDS, Math.max(0, (now - previous) / 1000));
    previous = now;
    waiting += seconds;
    while (waiting >= STEP_SECONDS) {
      step(STEP_SECONDS);
      waiting -= STEP_SECONDS;
    }
    render?.(seconds);
    frame = requestAnimationFrame(run);
  });
  return () => cancelAnimationFrame(frame);
}
