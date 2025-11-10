import { Node } from "@bindings/"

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

export interface TreemapProps {
  data: Node | null;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}

export interface DirectoryTreeProps {
  data: Node | null;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}
