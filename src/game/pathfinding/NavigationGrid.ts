/**
 * A* Grid Pathfinding + Obstacle Avoidance for Together Garden 2D World.
 * Pure TypeScript (zero Phaser dependency) so it is 100% unit-testable.
 * Supports:
 *   - Rect & circular collision obstacles
 *   - Configurable entity clearance padding
 *   - 8-directional movement with corner-cutting prevention
 *   - Nearest-walkable fallback when clicking inside an obstacle or wall
 *   - String-pulling / line-of-sight smoothing for natural cozy movement
 */

export interface GridPoint {
  x: number;
  y: number;
}

export interface WorldCollider {
  id: string;
  x: number; // left
  y: number; // top
  w: number;
  h: number;
  kind?: 'rect' | 'ellipse';
}

export class NavigationGrid {
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  private blocked: Uint8Array;
  private colliders: WorldCollider[] = [];

  constructor(worldWidth: number, worldHeight: number, cellSize = 32) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.cellSize = cellSize;
    this.cols = Math.ceil(worldWidth / cellSize);
    this.rows = Math.ceil(worldHeight / cellSize);
    this.blocked = new Uint8Array(this.cols * this.rows);
  }

  private idx(col: number, row: number): number {
    return row * this.cols + col;
  }

  inBounds(col: number, row: number): boolean {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
  }

  worldToCell(x: number, y: number): GridPoint {
    return {
      x: Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cellSize))),
      y: Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cellSize))),
    };
  }

  cellToWorld(col: number, row: number): GridPoint {
    return {
      x: col * this.cellSize + this.cellSize * 0.5,
      y: row * this.cellSize + this.cellSize * 0.5,
    };
  }

  isCellBlocked(col: number, row: number): boolean {
    if (!this.inBounds(col, row)) return true;
    return this.blocked[this.idx(col, row)] === 1;
  }

  isPointBlocked(x: number, y: number): boolean {
    const c = this.worldToCell(x, y);
    return this.isCellBlocked(c.x, c.y);
  }

  getColliders(): readonly WorldCollider[] {
    return this.colliders;
  }

  rebuild(colliders: WorldCollider[], padding = 10, borderCells = 1): void {
    this.colliders = colliders;
    this.blocked.fill(0);

    // World boundary walls
    if (borderCells > 0) {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (r < borderCells || r >= this.rows - borderCells || c < borderCells || c >= this.cols - borderCells) {
            this.blocked[this.idx(c, r)] = 1;
          }
        }
      }
    }

    for (const colObj of colliders) {
      const left = colObj.x - padding;
      const top = colObj.y - padding;
      const right = colObj.x + colObj.w + padding;
      const bottom = colObj.y + colObj.h + padding;

      const cMin = Math.max(0, Math.floor(left / this.cellSize));
      const cMax = Math.min(this.cols - 1, Math.floor(right / this.cellSize));
      const rMin = Math.max(0, Math.floor(top / this.cellSize));
      const rMax = Math.min(this.rows - 1, Math.floor(bottom / this.cellSize));

      const cx = colObj.x + colObj.w * 0.5;
      const cy = colObj.y + colObj.h * 0.5;
      const rx = colObj.w * 0.5 + padding;
      const ry = colObj.h * 0.5 + padding;

      for (let r = rMin; r <= rMax; r++) {
        for (let c = cMin; c <= cMax; c++) {
          if (colObj.kind === 'ellipse' && rx > 0 && ry > 0) {
            const wx = c * this.cellSize + this.cellSize * 0.5;
            const wy = r * this.cellSize + this.cellSize * 0.5;
            const nx = (wx - cx) / rx;
            const ny = (wy - cy) / ry;
            if (nx * nx + ny * ny <= 1.0) {
              this.blocked[this.idx(c, r)] = 1;
            }
          } else {
            this.blocked[this.idx(c, r)] = 1;
          }
        }
      }
    }
  }

  /**
   * Finds the nearest walkable cell using BFS spiral search.
   */
  findNearestWalkableCell(col: number, row: number, maxRadius = 10): GridPoint | null {
    const startCol = Math.max(0, Math.min(this.cols - 1, col));
    const startRow = Math.max(0, Math.min(this.rows - 1, row));
    if (!this.isCellBlocked(startCol, startRow)) {
      return { x: startCol, y: startRow };
    }

    for (let rad = 1; rad <= maxRadius; rad++) {
      let best: GridPoint | null = null;
      let bestDistSq = Infinity;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
          const nc = startCol + dc;
          const nr = startRow + dr;
          if (!this.inBounds(nc, nr) || this.isCellBlocked(nc, nr)) continue;
          const dSq = dc * dc + dr * dr;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = { x: nc, y: nr };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /**
   * Computes a smooth walkable path between two world coordinates using A*.
   * Returns an array of world-space waypoints (excluding the exact start point).
   */
  findPath(startX: number, startY: number, goalX: number, goalY: number): GridPoint[] {
    const rawStart = this.worldToCell(startX, startY);
    const rawGoal = this.worldToCell(goalX, goalY);

    const startCell = this.findNearestWalkableCell(rawStart.x, rawStart.y, 6);
    const goalCell = this.findNearestWalkableCell(rawGoal.x, rawGoal.y, 10);
    if (!startCell || !goalCell) return [];
    if (startCell.x === goalCell.x && startCell.y === goalCell.y) {
      return [this.cellToWorld(goalCell.x, goalCell.y)];
    }

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total);
    gScore.fill(Infinity);
    const fScore = new Float32Array(total);
    fScore.fill(Infinity);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);
    const inOpen = new Uint8Array(total);

    const startI = this.idx(startCell.x, startCell.y);
    const goalI = this.idx(goalCell.x, goalCell.y);

    gScore[startI] = 0;
    fScore[startI] = this.heuristic(startCell.x, startCell.y, goalCell.x, goalCell.y);

    const open: number[] = [startI];
    inOpen[startI] = 1;

    const dirs: ReadonlyArray<[number, number, number]> = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ];

    let iterations = 0;
    const maxIterations = Math.min(4000, total * 2);

    while (open.length > 0 && iterations++ < maxIterations) {
      // Pick lowest fScore node
      let bestPos = 0;
      let current = open[0]!;
      let bestF = fScore[current]!;
      for (let i = 1; i < open.length; i++) {
        const candidate = open[i]!;
        const cf = fScore[candidate]!;
        if (cf < bestF) {
          bestF = cf;
          current = candidate;
          bestPos = i;
        }
      }

      if (current === goalI) {
        return this.reconstructAndSmooth(cameFrom, current, startI);
      }

      open[bestPos] = open[open.length - 1]!;
      open.pop();
      inOpen[current] = 0;
      closed[current] = 1;

      const cc = current % this.cols;
      const cr = Math.floor(current / this.cols);

      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (!this.inBounds(nc, nr) || this.isCellBlocked(nc, nr)) continue;

        // Prevent diagonal corner cutting through walls/obstacles
        if (dc !== 0 && dr !== 0) {
          if (this.isCellBlocked(cc + dc, cr) || this.isCellBlocked(cc, cr + dr)) continue;
        }

        const ni = this.idx(nc, nr);
        if (closed[ni]) continue;

        const tentativeG = gScore[current]! + cost;
        if (tentativeG < gScore[ni]!) {
          cameFrom[ni] = current;
          gScore[ni] = tentativeG;
          fScore[ni] = tentativeG + this.heuristic(nc, nr, goalCell.x, goalCell.y);
          if (!inOpen[ni]) {
            open.push(ni);
            inOpen[ni] = 1;
          }
        }
      }
    }

    return [];
  }

  private heuristic(c1: number, r1: number, c2: number, r2: number): number {
    // Octile distance (admissible & tighter than Euclidean for 8-way grids)
    const dx = Math.abs(c1 - c2);
    const dy = Math.abs(r1 - r2);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  }

  private reconstructAndSmooth(cameFrom: Int32Array, goalI: number, startI: number): GridPoint[] {
    const raw: GridPoint[] = [];
    let cur = goalI;
    while (cur !== -1 && cur !== startI) {
      const c = cur % this.cols;
      const r = Math.floor(cur / this.cols);
      raw.push(this.cellToWorld(c, r));
      cur = cameFrom[cur]!;
    }
    raw.reverse();
    if (raw.length <= 2) return raw;

    // Greedy line-of-sight smoothing to avoid robotic zigzagging
    const smoothed: GridPoint[] = [];
    let anchor = raw[0]!;
    smoothed.push(anchor);
    let idx = 0;

    while (idx < raw.length - 1) {
      let furthest = idx + 1;
      for (let j = raw.length - 1; j > idx + 1; j--) {
        if (this.hasLineOfSight(anchor.x, anchor.y, raw[j]!.x, raw[j]!.y)) {
          furthest = j;
          break;
        }
      }
      anchor = raw[furthest]!;
      smoothed.push(anchor);
      idx = furthest;
    }

    return smoothed;
  }

  hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return true;
    const step = this.cellSize * 0.35;
    const steps = Math.ceil(dist / step);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (this.isPointBlocked(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }

  getRandomWalkablePoint(
    minX = 0,
    maxX = this.worldWidth,
    minY = 0,
    maxY = this.worldHeight,
    tries = 24
  ): GridPoint | null {
    for (let i = 0; i < tries; i++) {
      const x = minX + Math.random() * Math.max(1, maxX - minX);
      const y = minY + Math.random() * Math.max(1, maxY - minY);
      if (!this.isPointBlocked(x, y)) return { x, y };
    }
    return null;
  }
}
