import { useRef, useEffect, useState, useMemo } from 'react';
import { formatSize } from '../utils/formatters';
import { Node } from '@bindings';

interface TreeNodeProps {
  node: Node;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  expandedPaths: Set<string>;
  onToggle: (path: string) => void;
  isRoot?: boolean;
}

function TreeNode({ node, selectedPath, onSelect, expandedPaths, onToggle, isRoot = false }: TreeNodeProps) {
  const itemRef = useRef<HTMLDivElement>(null);
  const hasChildren = node.Children && node.Children.length > 0;
  const isExpanded = expandedPaths.has(node.Path);
  const isSelected = node.Path === selectedPath;

  // Sort and filter children
  const sortedChildren = useMemo(() => {
    if (!node.Children) return [];

    const validChildren = node.Children.filter(child => child && child.Size > 0);

    return validChildren.sort((a, b) => {
      if (!a || !b) return 0;
      const aIsFolder = a.Children && a.Children.length > 0;
      const bIsFolder = b.Children && b.Children.length > 0;

      if (aIsFolder && !bIsFolder) return -1;
      if (!aIsFolder && bIsFolder) return 1;
      return b.Size - a.Size;
    });
  }, [node.Children]);

  // Scroll into view when selected
  useEffect(() => {
    if (isSelected && itemRef.current) {
      itemRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isSelected]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggle(node.Path);
  };

  const handleSelect = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(node.Path);
  };

  const pathParts = node.Path.split('/');
  const displayName = pathParts[pathParts.length - 1] || node.Path;

  return (
    <li className={hasChildren ? (isExpanded ? 'tree-expanded' : 'tree-collapsed') : ''}>
      <div
        ref={itemRef}
        className={`tree-item ${isSelected ? 'tree-item-selected' : ''}`}
        data-path={node.Path}
        onClick={handleSelect}
      >
        {hasChildren ? (
          <span className="tree-toggle" onClick={handleToggle}>
            {isExpanded ? '▼' : '▶'}
          </span>
        ) : (
          <span className="tree-toggle"> </span>
        )}
        <span className={`tree-item-name ${hasChildren ? 'tree-folder' : 'tree-file'}`}>
          {displayName}
        </span>
        <span className="tree-item-size">{formatSize(node.Size)}</span>
      </div>
      {hasChildren && isExpanded && (
        <ul>
          {sortedChildren.map((child) => (
            child && <TreeNode
              key={child.Path}
              node={child}
              selectedPath={selectedPath}
              onSelect={onSelect}
              expandedPaths={expandedPaths}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export interface DirectoryTreeProps {
  data: Node | null;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}

export function DirectoryTree({ data, selectedPath, onSelect }: DirectoryTreeProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());

  // Initialize root as expanded
  useEffect(() => {
    if (data) {
      setExpandedPaths(new Set([data.Path]));
    }
  }, [data]);

  // Expand parent folders when selection changes
  useEffect(() => {
    if (selectedPath && data) {
      const pathsToExpand = new Set(expandedPaths);

      // Find all parent paths
      const parts = selectedPath.split('/');
      let currentPath = '';

      for (const part of parts) {
        currentPath = currentPath ? `${currentPath}/${part}` : part;
        if (currentPath && currentPath !== selectedPath) {
          pathsToExpand.add(currentPath);
        }
      }

      setExpandedPaths(pathsToExpand);
    }
  }, [selectedPath, data]);

  const handleToggle = (path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  if (!data) return null;

  return (
    <div className="flex-[0_0_400px] flex flex-col border border-[#ccc] rounded-[5px] p-2.5 bg-white/5">
      <h3 className="m-0 mb-2.5 text-[1.2em]">Directory Tree</h3>
      <div className="flex-1 overflow-y-auto max-h-[600px] text-left select-text">
        <ul className="directory-tree">
          <TreeNode
            node={data}
            selectedPath={selectedPath}
            onSelect={onSelect}
            expandedPaths={expandedPaths}
            onToggle={handleToggle}
            isRoot={true}
          />
        </ul>
      </div>
    </div>
  );
}
