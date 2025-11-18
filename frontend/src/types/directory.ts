export interface Rectangle {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  path: string;
  size: number;
}

export interface SelectionState {
  selectedPath: string | null;
  pathToElementMap: Map<string, HTMLDivElement>;
  pathToRectangleMap: Map<string, Rectangle>;
}


