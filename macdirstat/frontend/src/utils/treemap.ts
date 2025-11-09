import { DirectoryNode, Rectangle } from '../types/directory';
import { getColor } from './formatters';
import { SpatialGrid } from './spatialGrid';

export function drawTreemap(
  node: DirectoryNode,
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
  const validChildren = node.Children.filter(child => child && child.Size > 0);

  if (validChildren.length === 0) {
    return;
  }

  // Calculate width/height along the current axis
  const width = axis === 0 ? (x2 - x1) : (y2 - y1);

  // Current position along the axis
  let currentPos = axis === 0 ? x1 : y1;

  // Process each child
  for (let i = 0; i < validChildren.length; i++) {
    const child = validChildren[i];

    // Calculate the size of this partition
    const childRatio = child.Size / node.Size;
    const partitionSize = childRatio * width;

    // Calculate next position
    const nextPos = currentPos + partitionSize;

    // Create rectangle for this child (rotated 90 degrees)
    let childX1: number, childY1: number, childX2: number, childY2: number;

    if (axis === 0) {
      // Vertical partitioning
      childX1 = currentPos;
      childY1 = y1;
      childX2 = nextPos;
      childY2 = y2;
    } else {
      // Horizontal partitioning
      childX1 = x1;
      childY1 = currentPos;
      childX2 = x2;
      childY2 = nextPos;
    }

    // Recurse with flipped axis
    drawTreemap(child, childX1, childY1, childX2, childY2, 1 - axis, ctx, depth + 1, spatialGrid, pathToRectangleMap);

    // Move to next position
    currentPos = nextPos;
  }
}

function paintRectangle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  ctx: CanvasRenderingContext2D,
  node: DirectoryNode,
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
