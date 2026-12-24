/** Radius of a turn. */
const CORNER = 6;
/** Half of the 12px gap between two team cards. */
const COLUMN_GAP = 6;
/** Half of the 8px gap between two cards of the pool. */
export const POOL_GAP = 4;

type Point = [number, number];

/** Where a card sits in the window. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** One end of a thread. */
export interface ThreadEnd {
  /** The member card */
  box: Box;
  /** Left edge of the team card holding it, null for a card in the pool or off the grid */
  teamLeft: number | null;
  /** Height of the empty strip just above its team's first slot, or above the card in the pool */
  channel: number;
}

/** A thread ready to draw: the SVG path and the two points where it plugs into the cards. */
export interface ThreadRoute {
  d: string;
  start: Point;
  end: Point;
}

/** The vertical gap left of a card, where a thread may run without crossing a name. */
const gutterOf = ({ box, teamLeft }: ThreadEnd) =>
  teamLeft === null ? box.left - POOL_GAP : teamLeft - COLUMN_GAP;

function waypoints(from: ThreadEnd, to: ThreadEnd, gridRight: number): Point[] {
  // Drawn from the team end, so the pool cases are written once.
  if (from.teamLeft === null && to.teamLeft !== null) {
    return waypoints(to, from, gridRight).reverse();
  }

  const y1 = from.box.top + from.box.height / 2;
  const y2 = to.box.top + to.box.height / 2;
  const x1 = gutterOf(from);
  const x2 = gutterOf(to);
  const start: Point[] = [
    [from.box.left, y1],
    [x1, y1],
  ];
  const end: Point[] = [
    [x2, y2],
    [to.box.left, y2],
  ];

  // Pool beside the grid (focus mode): cross on the team's own channel, then walk down the seam.
  if (to.teamLeft === null && to.box.left > gridRight) {
    const seam = gridRight + COLUMN_GAP;
    return [
      ...start,
      [x1, from.channel],
      [seam, from.channel],
      [seam, to.channel],
      [x2, to.channel],
      ...end,
    ];
  }
  return [...start, [x1, to.channel], [x2, to.channel], ...end];
}

/** The point a corner's radius away from `[x, y]` toward `[tx, ty]`. */
function toward([x, y]: Point, [tx, ty]: Point): Point {
  const length = Math.hypot(tx - x, ty - y);
  if (length === 0) return [x, y];
  const step = Math.min(CORNER, length / 2) / length;
  return [x + (tx - x) * step, y + (ty - y) * step];
}

/**
 * An orthogonal, round-cornered thread between the left edges of two cards, running only through the
 * gaps between cards so it never covers a name.
 * @param from - End the thread starts at
 * @param to - End the thread leads to
 * @param gridRight - Right edge of the team grid, to tell a pool beside it from a pool below it
 * @returns The path and its two plug points
 */
export function routeThread(
  from: ThreadEnd,
  to: ThreadEnd,
  gridRight: number
): ThreadRoute {
  const points = waypoints(from, to, gridRight);
  const corners = points.slice(1, -1).map((corner, index) => {
    const enter = toward(corner, points[index]);
    const leave = toward(corner, points[index + 2]);
    return `L${enter.join(" ")}Q${corner.join(" ")} ${leave.join(" ")}`;
  });
  const start = points[0];
  const end = points[points.length - 1];

  return {
    d: `M${start.join(" ")}${corners.join("")}L${end.join(" ")}`,
    start,
    end,
  };
}
