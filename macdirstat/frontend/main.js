import { DirectoryService } from "./bindings/changeme";

const resultElement = document.getElementById('result');
const directoryElement = document.getElementById('directory');
const timeElement = document.getElementById('time');

// Global state for selections
let currentSelectedPath = null;
let pathToElementMap = new Map();
let pathToRectangleMap = new Map();
let rootNode = null; // Store root for redrawing

window.walkDirectory = () => {
    DirectoryService.WalkDirectory().then((treeMap) => {
        // Clear previous state
        currentSelectedPath = null;
        pathToElementMap.clear();
        pathToRectangleMap.clear();

        // Store root node for redrawing
        rootNode = treeMap;

        // Show visualization container
        document.getElementById('visualization-container').style.display = 'flex';

        // Render both views
        renderDirectoryTree(treeMap);
        renderTreemap(treeMap);
    }).catch((err) => { alert(`${err}`) })
}

// Directory tree rendering functions
function renderDirectoryTree(root) {
    directoryElement.innerHTML = '';
    pathToElementMap.clear();

    const ul = document.createElement('ul');
    ul.className = 'directory-tree';

    renderTreeNode(root, ul, true);
    directoryElement.appendChild(ul);
}

function renderTreeNode(node, parentElement, isRoot = false) {
    if (!node) return;

    // Determine if it's a folder or file first
    const hasChildren = node.Children && node.Children.length > 0;
    const isFolder = hasChildren;

    const li = document.createElement('li');
    // Only add collapse/expand classes to folders
    if (isFolder) {
        li.className = isRoot ? 'tree-expanded' : 'tree-collapsed';
    }

    const itemDiv = document.createElement('div');
    itemDiv.className = 'tree-item';
    itemDiv.dataset.path = node.Path;

    // Store reference for selection
    pathToElementMap.set(node.Path, itemDiv);

    // Add toggle for folders
    if (isFolder) {
        const toggle = document.createElement('span');
        toggle.className = 'tree-toggle';
        toggle.textContent = isRoot ? '▼' : '▶';
        toggle.onclick = (e) => {
            e.stopPropagation();
            toggleFolder(li, toggle);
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
        selectFromTree(node.Path);
    };

    li.appendChild(itemDiv);

    // Add children
    if (hasChildren) {
        const childUl = document.createElement('ul');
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

        li.appendChild(childUl);
    }

    parentElement.appendChild(li);
}

function toggleFolder(li, toggle) {
    if (li.classList.contains('tree-collapsed')) {
        li.classList.remove('tree-collapsed');
        li.classList.add('tree-expanded');
        toggle.textContent = '▼';
    } else {
        li.classList.remove('tree-expanded');
        li.classList.add('tree-collapsed');
        toggle.textContent = '▶';
    }
}

// Treemap visualization functions
function renderTreemap(root) {
    const canvas = document.getElementById('treemap');
    const ctx = canvas.getContext('2d');

    // Show canvas
    canvas.style.display = 'block';

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw treemap starting with vertical partitioning (axis = 0)
    if (root && root.Size > 0) {
        drawTreemap(root, 0, 0, canvas.width, canvas.height, 0, ctx, 0);
    }

    // Add mouse move listener for tooltips
    setupTooltips(canvas, root);
}

function drawTreemap(node, x1, y1, x2, y2, axis, ctx, depth) {
    if (!node || node.Size <= 0) return;

    // Get color for this node
    const color = getColor(depth, node.Path);

    // Paint the rectangle
    paintRectangle(x1, y1, x2, y2, color, ctx, node);

    // If no children, we're done
    if (!node.Children || node.Children.length === 0) {
        return;
    }

    // Filter out null children and children with zero size
    const validChildren = node.Children.filter(child => child && child.Size > 0);

    if (validChildren.length === 0) {
        return;
    }

    // Sort children by size (descending) to group larger rectangles together
    // validChildren.sort((a, b) => b.Size - a.Size);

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
        let childX1, childY1, childX2, childY2;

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
        drawTreemap(child, childX1, childY1, childX2, childY2, 1 - axis, ctx, depth + 1);

        // Move to next position
        currentPos = nextPos;
    }
}

function paintRectangle(x1, y1, x2, y2, color, ctx, node) {
    // Fill rectangle
    ctx.fillStyle = color;
    ctx.fillRect(x1, y1, x2 - x1, y2 - y1);

    // Draw border for visual clarity
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

    // Store rectangle data for tooltip and selection (attach to canvas)
    if (!ctx.canvas.rectangles) {
        ctx.canvas.rectangles = [];
    }
    const rectData = {
        x1, y1, x2, y2,
        path: node.Path,
        size: node.Size
    };
    ctx.canvas.rectangles.push(rectData);

    // Store in global map for selection
    pathToRectangleMap.set(node.Path, rectData);
}

function getColor(depth, path) {
    // Generate color based on depth
    // Use HSL for better color distribution
    const hue = (depth * 137.5) % 360; // Golden angle for good distribution
    const saturation = 60 + (depth % 3) * 10; // Vary saturation slightly
    const lightness = 50 + (depth % 2) * 10; // Vary lightness slightly

    // Check if it's a file or directory based on path
    const isFile = path && !path.endsWith('/');
    const lightnessAdjust = isFile ? 10 : 0;

    return `hsl(${hue}, ${saturation}%, ${lightness + lightnessAdjust}%)`;
}

function setupTooltips(canvas, root) {
    const tooltip = document.getElementById('tooltip');

    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Find which rectangle we're hovering over
        if (canvas.rectangles) {
            let found = false;
            for (let i = canvas.rectangles.length - 1; i >= 0; i--) {
                const r = canvas.rectangles[i];
                if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) {
                    // Show tooltip
                    tooltip.style.display = 'block';
                    tooltip.style.left = (e.clientX + 10) + 'px';
                    tooltip.style.top = (e.clientY + 10) + 'px';
                    tooltip.innerHTML = `<strong>${r.path}</strong><br>Size: ${formatSize(r.size)}`;
                    found = true;
                    break;
                }
            }
            if (!found) {
                tooltip.style.display = 'none';
            }
        }
    });

    canvas.addEventListener('mouseleave', () => {
        tooltip.style.display = 'none';
    });

    // Add click handler for treemap selection
    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Find which rectangle was clicked
        if (canvas.rectangles) {
            for (let i = canvas.rectangles.length - 1; i >= 0; i--) {
                const r = canvas.rectangles[i];
                if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) {
                    selectFromTreemap(r.path);
                    break;
                }
            }
        }
    });
}

// Selection functions
function selectFromTree(path) {
    // Clear previous selection
    clearSelections();

    // Set new selection
    currentSelectedPath = path;

    // Highlight tree item
    const treeElement = pathToElementMap.get(path);
    if (treeElement) {
        treeElement.classList.add('tree-item-selected');

        // Scroll into view
        treeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        // Expand parent folders if needed
        expandParentFolders(treeElement);
    }

    // Highlight treemap rectangle
    highlightTreemapRectangle(path);
}

function selectFromTreemap(path) {
    // Clear previous selection
    clearSelections();

    // Set new selection
    currentSelectedPath = path;

    // Highlight tree item
    const treeElement = pathToElementMap.get(path);
    if (treeElement) {
        treeElement.classList.add('tree-item-selected');

        // Scroll into view
        treeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        // Expand parent folders if needed
        expandParentFolders(treeElement);
    }

    // Highlight treemap rectangle
    highlightTreemapRectangle(path);
}

function clearSelections() {
    // Clear tree selection
    if (currentSelectedPath) {
        const prevElement = pathToElementMap.get(currentSelectedPath);
        if (prevElement) {
            prevElement.classList.remove('tree-item-selected');
        }
    }

    // Clear treemap selection by redrawing the entire treemap
    if (rootNode) {
        const canvas = document.getElementById('treemap');
        const ctx = canvas.getContext('2d');

        // Clear and redraw
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.rectangles = []; // Clear rectangle data
        pathToRectangleMap.clear(); // Clear the map

        // Redraw treemap
        drawTreemap(rootNode, 0, 0, canvas.width, canvas.height, 0, ctx, 0);
    }
}

function highlightTreemapRectangle(path) {
    const canvas = document.getElementById('treemap');
    const ctx = canvas.getContext('2d');

    const rect = pathToRectangleMap.get(path);
    if (rect) {
        // Draw a thick outline around the selected rectangle
        ctx.strokeStyle = '#FFD700'; // Gold color
        ctx.lineWidth = 4;
        ctx.strokeRect(rect.x1 + 2, rect.y1 + 2, rect.x2 - rect.x1 - 4, rect.y2 - rect.y1 - 4);
    }
}

function expandParentFolders(element) {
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
}

function formatSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1000;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}
