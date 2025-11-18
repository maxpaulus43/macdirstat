import { useRef, useEffect, useState } from 'react';
import { Rectangle } from '../types/directory';
import { drawTreemap } from '../utils/treemap';
import { SpatialGrid } from '../utils/spatialGrid';
import { formatSize } from '../utils/formatters';
import { Node } from '@bindings';

export interface TreemapProps {
  data: Node | null;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}

export function Treemap({ data, selectedPath, onSelect }: TreemapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spatialGridRef = useRef<SpatialGrid | null>(null);
  const pathToRectangleMapRef = useRef<Map<string, Rectangle>>(new Map());
  const rafIdRef = useRef<number | null>(null);

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    content: string;
  }>({
    visible: false,
    x: 0,
    y: 0,
    content: ''
  });

  // Render treemap when data changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Create offscreen canvas if needed
    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas');
      offscreenCanvasRef.current.width = canvas.width;
      offscreenCanvasRef.current.height = canvas.height;
    }

    const offscreenCtx = offscreenCanvasRef.current.getContext('2d');
    if (!offscreenCtx) return;

    // Initialize spatial grid
    spatialGridRef.current = new SpatialGrid(canvas.width, canvas.height, 50);

    // Clear both canvases
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    offscreenCtx.clearRect(0, 0, canvas.width, canvas.height);

    // Clear old rectangle data
    pathToRectangleMapRef.current.clear();

    // Draw treemap to offscreen canvas
    if (data.Size > 0) {
      drawTreemap(
        data,
        0,
        0,
        canvas.width,
        canvas.height,
        0,
        offscreenCtx,
        0,
        spatialGridRef.current,
        pathToRectangleMapRef.current
      );
    }

    // Copy offscreen to visible canvas
    ctx.drawImage(offscreenCanvasRef.current, 0, 0);
  }, [data]);

  // Update selection highlight
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !offscreenCanvasRef.current) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear and copy from offscreen canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(offscreenCanvasRef.current, 0, 0);

    // Draw selection highlight if there is one
    if (selectedPath) {
      const rect = pathToRectangleMapRef.current.get(selectedPath);
      if (rect) {
        ctx.strokeStyle = '#000000ff';
        ctx.lineWidth = 4;
        ctx.strokeRect(rect.x1 + 2, rect.y1 + 2, rect.x2 - rect.x1 - 4, rect.y2 - rect.y1 - 4);
      }
    }
  }, [selectedPath]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !spatialGridRef.current) return;

    if (rafIdRef.current) return;

    rafIdRef.current = requestAnimationFrame(() => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const candidates = spatialGridRef.current!.query(x, y);

      let found = false;
      for (let i = candidates.length - 1; i >= 0; i--) {
        const r = candidates[i];
        if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) {
          setTooltip({
            visible: true,
            x: e.clientX + 10,
            y: e.clientY + 10,
            content: `${r.path}\nSize: ${formatSize(r.size)}`
          });
          found = true;
          break;
        }
      }

      if (!found) {
        setTooltip(prev => ({ ...prev, visible: false }));
      }

      rafIdRef.current = null;
    });
  };

  const handleMouseLeave = () => {
    setTooltip(prev => ({ ...prev, visible: false }));
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !spatialGridRef.current) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const candidates = spatialGridRef.current.query(x, y);

    for (let i = candidates.length - 1; i >= 0; i--) {
      const r = candidates[i];
      if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) {
        onSelect(r.path);
        break;
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col border border-[#ccc] rounded-[5px] p-2.5 bg-white/5">
      <h3 className="m-0 mb-2.5 text-[1.2em]">Treemap</h3>
      <canvas
        ref={canvasRef}
        className="border border-[#ccc] cursor-pointer"
        width={800}
        height={600}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        style={{ display: data ? 'block' : 'none' }}
      />
      {tooltip.visible && (
        <div
          className="fixed bg-black/80 text-white py-1.5 px-2.5 rounded-[3px] text-xs pointer-events-none whitespace-pre-line"
          style={{
            left: `${tooltip.x}px`,
            top: `${tooltip.y}px`,
          }}
        >
          {tooltip.content}
        </div>
      )}
    </div>
  );
}
