import { Node } from '@bindings';
import { Rectangle } from '../types/directory';
import { getColor } from './formatters';
import { SpatialGrid } from './spatialGrid';

/**
 * Calculate the worst (maximum) aspect ratio for a row of rectangles
 * Based on the formula from the paper:
 * worst(R, w) = max(w² * r_max / s², s² / (w² * r_min))
 */
function worst(row: Node[], width: number): number {
  if (row.length === 0) return Infinity;

  const sum = row.reduce((acc, node) => acc + node.Size, 0);
  const rMin = Math.min(...row.map(node => node.Size));
  const rMax = Math.max(...row.map(node => node.Size));

  const w2 = width * width;
  const s2 = sum * sum;

  return Math.max((w2 * rMax) / s2, s2 / (w2 * rMin));
}

/**
 * Layout a row of rectangles along the shortest side
 */
function layoutRow(
  row: Node[],
  x: number,
  y: number,
  width: number,
  height: number,
  ctx: CanvasRenderingContext2D,
  depth: number,
  spatialGrid: SpatialGrid,
  pathToRectangleMap: Map<string, Rectangle>
): { x: number; y: number; width: number; height: number } {
  const sum = row.reduce((acc, node) => acc + node.Size, 0);

  // Determine if we're laying out horizontally or vertically
  // If width is the shortest side, we lay out vertically (rectangles stack in the y direction)
  // If height is the shortest side, we lay out horizontally (rectangles stack in the x direction)
  const layoutVertically = width <= height;

  let offset = 0;

  for (const node of row) {
    const ratio = node.Size / sum;

    let x1: number, y1: number, x2: number, y2: number;

    if (layoutVertically) {
      // Layout vertically - rectangles span the width and stack in height
      const rectHeight = ratio * height;
      x1 = x;
      y1 = y + offset;
      x2 = x + width;
      y2 = y + offset + rectHeight;
      offset += rectHeight;
    } else {
      // Layout horizontally - rectangles span the height and stack in width
      const rectWidth = ratio * width;
      x1 = x + offset;
      y1 = y;
      x2 = x + offset + rectWidth;
      y2 = y + height;
      offset += rectWidth;
    }

    // Paint this rectangle
    const color = getColor(depth, node.Path);
    paintRectangle(x1, y1, x2, y2, color, ctx, node, spatialGrid, pathToRectangleMap);

    // Recursively draw children if any
    if (node.Children && node.Children.length > 0) {
      const validChildren = node.Children.filter((child): child is Node => child !== null && child.Size > 0);
      if (validChildren.length > 0) {
        squarify(validChildren, [], x1, y1, x2 - x1, y2 - y1, ctx, depth + 1, spatialGrid, pathToRectangleMap);
      }
    }
  }

  // Return the remaining rectangle (not used in current implementation)
  return { x: 0, y: 0, width: 0, height: 0 };
}

/**
 * Squarified treemap algorithm
 * Recursively subdivides a rectangle to minimize aspect ratios
 */
function squarify(
  children: Node[],
  row: Node[],
  x: number,
  y: number,
  width: number,
  height: number,
  ctx: CanvasRenderingContext2D,
  depth: number,
  spatialGrid: SpatialGrid,
  pathToRectangleMap: Map<string, Rectangle>
): void {
  if (children.length === 0) {
    if (row.length > 0) {
      // Layout remaining row
      layoutRow(row, x, y, width, height, ctx, depth, spatialGrid, pathToRectangleMap);
    }
    return;
  }

  const shortestSide = Math.min(width, height);
  const child = children[0];

  if (row.length === 0) {
    // Start new row with first child
    squarify(children.slice(1), [child], x, y, width, height, ctx, depth, spatialGrid, pathToRectangleMap);
  } else {
    const currentWorst = worst(row, shortestSide);
    const newRow = [...row, child];
    const newWorst = worst(newRow, shortestSide);

    if (currentWorst >= newWorst) {
      // Adding child improves or maintains aspect ratio, add to current row
      squarify(children.slice(1), newRow, x, y, width, height, ctx, depth, spatialGrid, pathToRectangleMap);
    } else {
      // Adding child worsens aspect ratio, layout current row and start new one
      const rowSum = row.reduce((acc, node) => acc + node.Size, 0);
      const totalSum = children.reduce((acc, node) => acc + node.Size, rowSum);
      const rowRatio = rowSum / totalSum;

      const layoutVertically = width <= height;

      if (layoutVertically) {
        // Layout vertically - row takes up some height, remaining rectangle is below
        const rowHeight = rowRatio * height;
        layoutRow(row, x, y, width, rowHeight, ctx, depth, spatialGrid, pathToRectangleMap);
        // Continue with remaining rectangle below
        squarify(children, [], x, y + rowHeight, width, height - rowHeight, ctx, depth, spatialGrid, pathToRectangleMap);
      } else {
        // Layout horizontally - row takes up some width, remaining rectangle is to the right
        const rowWidth = rowRatio * width;
        layoutRow(row, x, y, rowWidth, height, ctx, depth, spatialGrid, pathToRectangleMap);
        // Continue with remaining rectangle to the right
        squarify(children, [], x + rowWidth, y, width - rowWidth, height, ctx, depth, spatialGrid, pathToRectangleMap);
      }
    }
  }
}

export function drawTreemap(
  node: Node,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  axis: number,
  ctx: CanvasRenderingContext2D,
  depth: number,
  spatialGrid: SpatialGrid,
  pathToRectangleMap: Map<string, Rectangle>
): void {
  if (!node || node.Size <= 0) return;

  // Get color for this node
  const color = getColor(depth, node.Path);

  // Paint the rectangle
  paintRectangle(x1, y1, x2, y2, color, ctx, node, spatialGrid, pathToRectangleMap);

  // If no children, we're done
  if (!node.Children || node.Children.length === 0) {
    return;
  }

  // Filter out null children and children with zero size
  const validChildren = node.Children.filter((child): child is Node => child !== null && child.Size > 0);

  if (validChildren.length === 0) {
    return;
  }

  // Use squarified algorithm to layout children
  squarify(
    validChildren,
    [],
    x1,
    y1,
    x2 - x1,
    y2 - y1,
    ctx,
    depth + 1,
    spatialGrid,
    pathToRectangleMap
  );
}

function paintRectangle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  ctx: CanvasRenderingContext2D,
  node: Node,
  spatialGrid: SpatialGrid,
  pathToRectangleMap: Map<string, Rectangle>
): void {
  // Fill rectangle
  ctx.fillStyle = color;
  ctx.fillRect(x1, y1, x2 - x1, y2 - y1);

  // Store rectangle data for tooltip and selection
  const rectData: Rectangle = {
    x1,
    y1,
    x2,
    y2,
    path: node.Path,
    size: node.Size
  };

  // Add to spatial grid for fast lookup
  spatialGrid.insert(rectData);

  // Store in global map for selection
  pathToRectangleMap.set(node.Path, rectData);
}
