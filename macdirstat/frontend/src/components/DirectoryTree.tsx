import { useRef, useEffect } from 'react';
import { DirectoryTreeProps, DirectoryNode } from '../types/directory';
import { formatSize } from '../utils/formatters';

export function DirectoryTree({ data, selectedPath, onSelect }: DirectoryTreeProps) {
  const pathToElementMapRef = useRef<Map<string, HTMLDivElement>>(new Map());

  // Scroll to selected item when selection changes
  useEffect(() => {
    if (selectedPath) {
      const element = pathToElementMapRef.current.get(selectedPath);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        expandParentFolders(element);
      }
    }
  }, [selectedPath]);

  const expandParentFolders = (element: HTMLElement) => {
    let parent = element.parentElement;
    while (parent) {
      if (parent.tagName === 'LI' && parent.classList.contains('tree-collapsed')) {
        const toggle = parent.querySelector('.tree-toggle');
        if (toggle) {
          parent.classList.remove('tree-collapsed');
          parent.classList.add('tree-expanded');
          toggle.textContent = '▼';
        }
      }
      parent = parent.parentElement;
    }
  };

  const toggleFolder = (
    li: HTMLLIElement,
    toggle: HTMLSpanElement,
    node: DirectoryNode
  ) => {
    if (li.classList.contains('tree-collapsed')) {
      // Expanding - render children if not already rendered
      if (!li.dataset.childrenRendered && node.Children) {
        const childUl = li.querySelector('ul');
        if (childUl) {
          const validChildren = node.Children.filter(child => child && child.Size > 0);

          // Sort children: folders first, then by size
          validChildren.sort((a, b) => {
            const aIsFolder = a.Children && a.Children.length > 0;
            const bIsFolder = b.Children && b.Children.length > 0;

            if (aIsFolder && !bIsFolder) return -1;
            if (!aIsFolder && bIsFolder) return 1;
            return b.Size - a.Size;
          });

          validChildren.forEach(child => {
            renderTreeNode(child, childUl, false);
          });
          li.dataset.childrenRendered = 'true';
        }
      }

      li.classList.remove('tree-collapsed');
      li.classList.add('tree-expanded');
      toggle.textContent = '▼';
    } else {
      // Collapsing
      li.classList.remove('tree-expanded');
      li.classList.add('tree-collapsed');
      toggle.textContent = '▶';
    }
  };

  const renderTreeNode = (
    node: DirectoryNode,
    parentElement: HTMLElement,
    isRoot: boolean = false
  ) => {
    if (!node) return;

    const hasChildren = node.Children && node.Children.length > 0;
    const isFolder = hasChildren;

    const li = document.createElement('li');
    if (isFolder) {
      li.className = isRoot ? 'tree-expanded' : 'tree-collapsed';
    }

    const itemDiv = document.createElement('div');
    itemDiv.className = 'tree-item';
    itemDiv.dataset.path = node.Path;

    // Add selected class if this is the selected path
    if (node.Path === selectedPath) {
      itemDiv.classList.add('tree-item-selected');
    }

    // Store reference for selection
    pathToElementMapRef.current.set(node.Path, itemDiv);

    // Add toggle for folders
    if (isFolder) {
      const toggle = document.createElement('span');
      toggle.className = 'tree-toggle';
      toggle.textContent = isRoot ? '▼' : '▶';
      toggle.onclick = (e) => {
        e.stopPropagation();
        toggleFolder(li, toggle, node);
      };
      itemDiv.appendChild(toggle);
    } else {
      // Add spacing for files
      const spacer = document.createElement('span');
      spacer.className = 'tree-toggle';
      spacer.textContent = ' ';
      itemDiv.appendChild(spacer);
    }

    // Add name
    const nameSpan = document.createElement('span');
    nameSpan.className = `tree-item-name ${isFolder ? 'tree-folder' : 'tree-file'}`;
    const pathParts = node.Path.split('/');
    nameSpan.textContent = pathParts[pathParts.length - 1] || node.Path;
    itemDiv.appendChild(nameSpan);

    // Add size
    const sizeSpan = document.createElement('span');
    sizeSpan.className = 'tree-item-size';
    sizeSpan.textContent = formatSize(node.Size);
    itemDiv.appendChild(sizeSpan);

    // Add click handler for selection
    itemDiv.onclick = (e) => {
      e.stopPropagation();
      onSelect(node.Path);
    };

    li.appendChild(itemDiv);

    // Lazy rendering: only render children for root or when expanded
    if (hasChildren) {
      if (isRoot) {
        // Render root children immediately
        const childUl = document.createElement('ul');
        const validChildren = node.Children!.filter(child => child && child.Size > 0);

        // Sort children: folders first, then by size
        validChildren.sort((a, b) => {
          const aIsFolder = a.Children && a.Children.length > 0;
          const bIsFolder = b.Children && b.Children.length > 0;

          if (aIsFolder && !bIsFolder) return -1;
          if (!aIsFolder && bIsFolder) return 1;
          return b.Size - a.Size;
        });

        validChildren.forEach(child => {
          renderTreeNode(child, childUl, false);
        });
        li.appendChild(childUl);
        li.dataset.childrenRendered = 'true';
      } else {
        // Create empty ul as placeholder
        const childUl = document.createElement('ul');
        li.appendChild(childUl);
      }
    }

    parentElement.appendChild(li);
  };

  useEffect(() => {
    const directoryElement = document.getElementById('directory');
    if (!directoryElement || !data) return;

    // Clear previous content
    directoryElement.innerHTML = '';
    pathToElementMapRef.current.clear();

    const ul = document.createElement('ul');
    ul.className = 'directory-tree';

    renderTreeNode(data, ul, true);
    directoryElement.appendChild(ul);
  }, [data, selectedPath]);

  return (
    <div className="flex-[0_0_400px] flex flex-col border border-[#ccc] rounded-[5px] p-2.5 bg-white/5">
      <h3 className="m-0 mb-2.5 text-[1.2em]">Directory Tree</h3>
      <div id="directory" className="flex-1 overflow-y-auto max-h-[600px] text-left select-text"></div>
    </div>
  );
}
