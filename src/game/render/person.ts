import type { Character } from '../types';
import type { Ctx } from './kit';
import { INK, shade } from './kit';

/*
 * The character. The origin is the floor between the feet, or the seat when sitting.
 * It is drawn facing down-right (front) or up-right (back) and mirrored for the other two directions.
 */

export type Pose =
  | 'stand'
  | 'walk'
  | 'cook'
  | 'eat'
  | 'reach'
  | 'read'
  | 'phone'
  | 'guitar'
  | 'type'
  | 'sit-type'
  | 'sit'
  | 'shower'
  | 'sleep';

export type Heading = '+x' | '-x' | '+y' | '-y';

export type Look = Pick<Character, 'skinTone' | 'hairStyle' | 'hairColor' | 'topColor' | 'pantsColor' | 'accessories'>;

type Dot = readonly [number, number];

function limb(ctx: Ctx, points: readonly Dot[], width: number, color: string) {
  const trace = () => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 2;
  trace();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  trace();
}

function shape(ctx: Ctx, fill: string, path: () => void, line = 1) {
  ctx.beginPath();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
  }
}

/** Short sleeve, bare forearm and hand. */
function arm(ctx: Ctx, look: Look, shoulder: Dot, elbow: Dot, hand: Dot) {
  limb(ctx, [shoulder, elbow, hand], 5, look.skinTone);
  const cuff: Dot = [shoulder[0] + (elbow[0] - shoulder[0]) * 0.8, shoulder[1] + (elbow[1] - shoulder[1]) * 0.8];
  limb(ctx, [shoulder, cuff], 6.5, look.topColor);
  shape(ctx, look.skinTone, () => ctx.arc(hand[0], hand[1], 3.2, 0, Math.PI * 2), 0.8);
}

function leg(ctx: Ctx, look: Look, points: readonly Dot[]) {
  limb(ctx, points, 7, look.pantsColor);
  const [x, y] = points[points.length - 1]!;
  shape(ctx, '#F1EDE4', () => ctx.ellipse(x + 2, y + 1.5, 5.6, 3, 0.15, 0, Math.PI * 2), 0.9);
}

/** Long hair behind the neck. Painted before the body, with the head's center as the origin. */
export function drawBackHair(ctx: Ctx, { hairStyle, hairColor }: Look) {
  if (hairStyle !== 'long' && hairStyle !== 'bob') return;
  const drop = hairStyle === 'long' ? 24 : 11;
  shape(ctx, shade(hairColor, 0.7), () => {
    ctx.moveTo(-13, -4);
    ctx.bezierCurveTo(-15, 6, -15, drop - 4, -11, drop);
    ctx.lineTo(9, drop);
    ctx.bezierCurveTo(13, drop - 4, 13, 6, 12, -4);
    ctx.closePath();
  });
}

/** Head, hair and accessories, centered on the origin. */
export function drawHead(ctx: Ctx, look: Look, back: boolean, asleep = false) {
  const { skinTone, hairColor, hairStyle } = look;
  const glasses = look.accessories.includes('glasses');
  const headphones = look.accessories.includes('headphones');

  if (hairStyle === 'bun') shape(ctx, hairColor, () => ctx.arc(back ? 0 : -4, -15, 6, 0, Math.PI * 2));

  if (!back) shape(ctx, skinTone, () => ctx.ellipse(-10.5, 1.5, 3, 3.8, 0, 0, Math.PI * 2), 0.9);
  shape(ctx, skinTone, () => ctx.ellipse(0, 0, 11, 12, 0, 0, Math.PI * 2));

  if (back) {
    const long = hairStyle === 'long' ? 24 : hairStyle === 'bob' ? 12 : hairStyle === 'fade' ? 4 : 8;
    shape(ctx, hairColor, () => {
      ctx.moveTo(-11.5, 1);
      ctx.bezierCurveTo(-13, -17, 13, -17, 11.5, 1);
      ctx.bezierCurveTo(12, long * 0.6, 10, long, 7, long);
      ctx.lineTo(-7, long);
      ctx.bezierCurveTo(-10, long, -12, long * 0.6, -11.5, 1);
    });
  } else {
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    for (const x of [0, 7.5]) {
      ctx.beginPath();
      if (asleep) {
        ctx.arc(x, 0.5, 1.9, 0.2, Math.PI - 0.2);
        ctx.stroke();
      } else {
        ctx.ellipse(x, 0.8, 1.3, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(x - 2.2, -3.4);
      ctx.quadraticCurveTo(x, -4.6, x + 2, -3.6);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4.4, 2);
    ctx.quadraticCurveTo(6, 4, 4, 4.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(3.6, 5.4, 3, 0.25, Math.PI - 0.35);
    ctx.stroke();
    if (glasses) {
      ctx.lineWidth = 1.1;
      for (const x of [-0.4, 7.6]) {
        ctx.beginPath();
        ctx.arc(x, 0.8, 3.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-3.9, 0.5);
      ctx.lineTo(-10, -0.5);
      ctx.stroke();
    }

    if (hairStyle === 'curly') {
      for (const [x, y] of [[-10, -3], [-10, -9], [-5, -13], [1, -14], [7, -12], [10.5, -7]] as const) {
        shape(ctx, hairColor, () => ctx.arc(x, y, 5, 0, Math.PI * 2), 0.9);
      }
      shape(ctx, hairColor, () => ctx.ellipse(0, -9, 9, 5, 0, 0, Math.PI * 2), 0);
    } else if (hairStyle === 'fade') {
      shape(ctx, shade(hairColor, 1.15), () => {
        ctx.moveTo(-11, 1);
        ctx.bezierCurveTo(-12.5, -9, -8, -12, -6, -9);
        ctx.lineTo(-8, 0);
        ctx.closePath();
      }, 0);
      shape(ctx, hairColor, () => {
        ctx.moveTo(-9, -6);
        ctx.bezierCurveTo(-10, -17, 10, -18, 10.5, -6);
        ctx.quadraticCurveTo(1, -9.5, -9, -6);
      });
    } else if (hairStyle === 'messy') {
      shape(ctx, hairColor, () => {
        ctx.moveTo(-11.5, 1);
        ctx.bezierCurveTo(-15, -8, -12, -14, -8, -13);
        ctx.lineTo(-6, -17.5);
        ctx.lineTo(-1.5, -14.5);
        ctx.lineTo(2.5, -18);
        ctx.lineTo(5.5, -14);
        ctx.lineTo(10.5, -14.5);
        ctx.quadraticCurveTo(13.5, -8, 11, -3);
        ctx.lineTo(8, -7);
        ctx.lineTo(4, -5);
        ctx.lineTo(1, -8);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-7.5, -6);
        ctx.lineTo(-8.5, 0);
        ctx.closePath();
      });
    } else {
      shape(ctx, hairColor, () => {
        const side = hairStyle === 'bun' ? 0 : 9;
        ctx.moveTo(-11.5, side);
        ctx.bezierCurveTo(-15, -14, -4, -16, 1, -15);
        ctx.bezierCurveTo(9, -16, 13, -9, 11.5, -1);
        ctx.quadraticCurveTo(9, -8, 3, -9);
        ctx.quadraticCurveTo(-5, -8, -8, side);
        ctx.closePath();
      });
    }
  }

  if (headphones) {
    ctx.strokeStyle = '#2B3440';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -1.5, 13.5, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    for (const x of back ? [-11.5, 11.5] : [-10.5]) shape(ctx, '#E4572E', () => ctx.ellipse(x, 1, 3.6, 5, 0, 0, Math.PI * 2));
  }
}

function torso(ctx: Ctx, look: Look, top: number, bottom: number) {
  shape(ctx, look.topColor, () => {
    ctx.moveTo(-8, top);
    ctx.quadraticCurveTo(0, top - 3, 8, top);
    ctx.quadraticCurveTo(11.5, top + 2, 10.5, top + 8);
    ctx.lineTo(8.8, bottom);
    ctx.quadraticCurveTo(0, bottom + 3, -8.8, bottom);
    ctx.lineTo(-10.5, top + 8);
    ctx.quadraticCurveTo(-11.5, top + 2, -8, top);
  });
}

export interface PersonFrame {
  pose: Pose;
  heading: Heading;
  /** Seconds, for the animation. */
  time: number;
}

export function drawPerson(ctx: Ctx, look: Look, { pose, heading, time }: PersonFrame) {
  const back = heading === '-x' || heading === '-y';
  const flip = heading === '+y' || heading === '-x';
  const sitting = pose === 'sit' || pose === 'sit-type';
  ctx.save();
  if (flip) ctx.scale(-1, 1);

  const stride = pose === 'walk' ? Math.sin(time * 9) : 0;
  const bob = pose === 'walk' ? Math.abs(Math.cos(time * 9)) * 1.6 : Math.sin(time * 2) * 0.5;
  const fast = Math.sin(time * 7);
  // Forward on screen: down-right when facing the player, up-right when facing away.
  const fy = back ? -0.5 : 0.5;

  const hip = sitting ? -5 : -37;
  const top = hip - 26 - bob;
  const headY = top - 14;
  const shoulderL: Dot = [-8.5, top + 4];
  const shoulderR: Dot = [8.5, top + 4];

  const legs = () => {
    if (sitting) {
      const knee = (x: number): Dot => [x + 15, hip + 2 + 15 * fy];
      for (const x of back ? [-4, 4] : [4, -4]) leg(ctx, look, [[x, hip], knee(x), [x + 16, hip + 24 + 15 * fy]]);
      return;
    }
    const foot = (x: number, swing: number): Dot => [x + swing * 8, -3 + swing * 8 * fy - Math.max(0, -swing) * 2.5];
    const far = foot(4.5, -stride);
    const near = foot(-4.5, stride);
    leg(ctx, look, [[4, hip], [(4 + far[0]) / 2 + Math.abs(stride) * 2, hip / 2 - 1], far]);
    leg(ctx, look, [[-4, hip], [(-4 + near[0]) / 2 + Math.abs(stride) * 2, hip / 2 - 1], near]);
  };

  type Arms = { far: [Dot, Dot]; near: [Dot, Dot] };
  const arms = (): Arms => {
    switch (pose) {
      case 'walk':
        return {
          far: [[12 + stride * 3, top + 15], [12 + stride * 8, top + 25 + stride * 3 * fy]],
          near: [[-12 - stride * 3, top + 15], [-12 - stride * 8, top + 25 - stride * 3 * fy]],
        };
      case 'cook': {
        const stir = [Math.cos(time * 6) * 3, Math.sin(time * 6) * 1.5] as const;
        return {
          far: [[14, top + 13], [19 + stir[0], top + 14 + 6 * fy + stir[1]]],
          near: [[-10, top + 15], [2, top + 21 + 6 * fy]],
        };
      }
      case 'eat': {
        const bite = (Math.sin(time * 3) + 1) / 2;
        return {
          far: [[14, top + 14], [15, top + 18]],
          near: [[-10, top + 14], [6 - bite * 2, top + 16 - bite * 19]],
        };
      }
      case 'read':
        return { far: [[13, top + 14], [13, top + 10]], near: [[-11, top + 14], [-1, top + 13]] };
      case 'phone':
        return { far: [[14, top + 14], [13, top + 24]], near: [[-14, top + 8], [-10, headY + 4]] };
      case 'guitar':
        return { far: [[16, top + 12], [21, top + 6 + fast]], near: [[-13, top + 13], [-3 + fast * 1.5, top + 19 + fast * 2]] };
      case 'type':
      case 'sit-type':
        return {
          far: [[13, top + 14], [20, top + 15 + 9 * fy + fast * 1.2]],
          near: [[-8, top + 16], [10, top + 18 + 9 * fy - fast * 1.2]],
        };
      case 'reach':
        return { far: [[13, top + 13], [19, top + 13 + 8 * fy + fast]], near: [[-9, top + 15], [10, top + 16 + 8 * fy - fast]] };
      case 'shower':
        return { far: [[15, top + 4], [8, headY - 6 + fast * 2]], near: [[-15, top + 4], [-7, headY - 6 - fast * 2]] };
      case 'sit':
        return { far: [[12, top + 14], [15, hip - 3 + 5 * fy]], near: [[-10, top + 15], [2, hip - 2 + 5 * fy]] };
      default:
        return { far: [[11.5, top + 14], [11, top + 26]], near: [[-11.5, top + 14], [-11, top + 26]] };
    }
  };

  const { far, near } = arms();
  const drawArms = () => {
    if (pose === 'guitar' && !back) drawHeldGuitar(ctx, top);
    arm(ctx, look, shoulderR, ...far);
    if (pose === 'read') drawBook(ctx, top);
    arm(ctx, look, shoulderL, ...near);
    if (pose === 'phone') shape(ctx, '#22323E', () => ctx.roundRect(-13.5, headY - 3, 4, 9, 1), 0.8);
    if (pose === 'eat') limb(ctx, [near[1], [near[1][0] + 4, near[1][1] - 6]], 0.8, '#D5DDE2');
  };

  if (!back) {
    ctx.save();
    ctx.translate(1, headY);
    drawBackHair(ctx, look);
    ctx.restore();
  }
  if (!sitting || back) legs();
  // Facing away, the hands are on the far side of the body.
  if (back) drawArms();
  torso(ctx, look, top, hip + 2);
  shape(ctx, shade(look.skinTone, 0.88), () => ctx.roundRect(-3.5, top - 6, 7, 8, 3), 0.8);
  if (sitting && !back) legs();
  if (!back) drawArms();

  ctx.save();
  ctx.translate(back ? 0 : 1, headY);
  drawHead(ctx, look, back, pose === 'shower');
  ctx.restore();
  ctx.restore();
}

function drawBook(ctx: Ctx, top: number) {
  shape(ctx, '#C0563B', () => {
    ctx.moveTo(-2, top + 3);
    ctx.lineTo(6, top + 6);
    ctx.lineTo(15, top + 1);
    ctx.lineTo(15, top + 12);
    ctx.lineTo(6, top + 17);
    ctx.lineTo(-2, top + 14);
    ctx.closePath();
  });
}

function drawHeldGuitar(ctx: Ctx, top: number) {
  ctx.save();
  ctx.translate(-2, top + 19);
  ctx.rotate(-0.42);
  shape(ctx, '#5A3620', () => ctx.rect(6, -1.8, 30, 3.6));
  shape(ctx, '#D08A3E', () => {
    ctx.ellipse(-5, 0, 9.5, 8.5, 0, 0, Math.PI * 2);
    ctx.ellipse(5, 0, 6.5, 6.5, 0, 0, Math.PI * 2);
  });
  shape(ctx, '#D08A3E', () => ctx.ellipse(-1, 0, 7, 5.5, 0, 0, Math.PI * 2), 0);
  shape(ctx, '#3B2415', () => ctx.arc(2, 0, 2.6, 0, Math.PI * 2), 0);
  ctx.restore();
}
