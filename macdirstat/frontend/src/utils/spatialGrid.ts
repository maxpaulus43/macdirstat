import { Rectangle } from '../types/directory';

export class SpatialGrid {
  private cellSize: number;
  private cols: number;
  private rows: number;
  private grid: Rectangle[][][];

  constructor(width: number, height: number, cellSize: number = 50) {
    this.cellSize = cellSize;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.grid = Array(this.rows).fill(null).map(() =>
      Array(this.cols).fill(null).map(() => [])
    );
  }

  insert(rect: Rectangle): void {
    // Calculate which cells this rectangle overlaps
    const startCol = Math.floor(rect.x1 / this.cellSize);
    const endCol = Math.floor(rect.x2 / this.cellSize);
    const startRow = Math.floor(rect.y1 / this.cellSize);
    const endRow = Math.floor(rect.y2 / this.cellSize);

    for (let row = startRow; row <= endRow && row < this.rows; row++) {
      for (let col = startCol; col <= endCol && col < this.cols; col++) {
        if (row >= 0 && col >= 0) {
          this.grid[row][col].push(rect);
        }
      }
    }
  }

  query(x: number, y: number): Rectangle[] {
    const col = Math.floor(x / this.cellSize);
    const row = Math.floor(y / this.cellSize);

    if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
      return this.grid[row][col];
    }
    return [];
  }

  clear(): void {
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        this.grid[row][col] = [];
      }
    }
  }
}
