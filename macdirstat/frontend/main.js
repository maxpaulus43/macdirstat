import { DirectoryService } from "./bindings/changeme";

const resultElement = document.getElementById('result');
const directoryElement = document.getElementById('directory');
const timeElement = document.getElementById('time');

// Global state for selections
let currentSelectedPath = null;
let pathToElementMap = new Map();
let pathToRectangleMap = new Map();
let rootNode = null; // Store root for redrawing

// Offscreen canvas for performance
let offscreenCanvas = null;
let offscreenCtx = null;

// Spatial grid for fast hit detection
let spatialGrid = null;

// Mouse event throttling
let rafId = null;
let lastMousePos = { x: 0, y: 0 };

// Spatial Grid class for O(1) hit detection
class SpatialGrid {
    constructor(width, height, cellSize = 50) {
        this.cellSize = cellSize;
        this.cols = Math.ceil(width / cellSize);
        this.rows = Math.ceil(height / cellSize);
        this.grid = Array(this.rows).fill(null).map(() =>
            Array(this.cols).fill(null).map(() => [])
        );
    }

    insert(rect) {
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

    query(x, y) {
        const col = Math.floor(x / this.cellSize);
        const row = Math.floor(y / this.cellSize);

        if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
            return this.grid[row][col];
        }
        return [];
    }

    clear() {
        for (let row = 0; row < this.rows; row++) {
            for (let col = 0; col < this.cols; col++) {
                this.grid[row][col] = [];
            }
        }
    }
}

// Hash function for path-based colors
function hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash = hash & hash;
    }
    return Math.abs(hash);
}

window.walkDirectory = () => {
    DirectoryService.WalkDirectory().then((treeMap) => {
        // Clear previous state
        currentSelectedPath = null;
        pathToElementMap.clear();
        pathToRectangleMap.clear();

        // Clear spatial grid
        if (spatialGrid) {
            spatialGrid.clear();
        }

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
        selectFromTree(node.Path);
    };

    li.appendChild(itemDiv);

    // Lazy rendering: only render children for root or when expanded
    if (hasChildren) {
        // Store node data for lazy rendering
        li.dataset.nodeData = JSON.stringify({
            hasChildren: true,
            childCount: node.Children.length
        });

        if (isRoot) {
            // Render root children immediately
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

            // Use document fragment for better performance
            const fragment = document.createDocumentFragment();
            validChildren.forEach(child => {
                renderTreeNode(child, fragment, false);
            });
            childUl.appendChild(fragment);
            li.appendChild(childUl);
            li.dataset.childrenRendered = 'true';
        } else {
            // Create empty ul as placeholder
            const childUl = document.createElement('ul');
            li.appendChild(childUl);
            // Store children data for lazy rendering
            li._nodeChildren = node.Children;
        }
    }

    parentElement.appendChild(li);
}

function toggleFolder(li, toggle, node) {
    if (li.classList.contains('tree-collapsed')) {
        // Expanding - render children if not already rendered
        if (!li.dataset.childrenRendered && li._nodeChildren) {
            const childUl = li.querySelector('ul');
            if (childUl) {
                const validChildren = li._nodeChildren.filter(child => child && child.Size > 0);

                // Sort children: folders first, then by size
                validChildren.sort((a, b) => {
                    const aIsFolder = a.Children && a.Children.length > 0;
                    const bIsFolder = b.Children && b.Children.length > 0;

                    if (aIsFolder && !bIsFolder) return -1;
                    if (!aIsFolder && bIsFolder) return 1;
                    return b.Size - a.Size;
                });

                // Use document fragment for better performance
                const fragment = document.createDocumentFragment();
                validChildren.forEach(child => {
                    renderTreeNode(child, fragment, false);
                });
                childUl.appendChild(fragment);
                li.dataset.childrenRendered = 'true';

                // Clear stored data to free memory
                delete li._nodeChildren;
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
}

// Treemap visualization functions
function renderTreemap(root) {
    const canvas = document.getElementById('treemap');
    const ctx = canvas.getContext('2d');

    // Show canvas
    canvas.style.display = 'block';

    // Create offscreen canvas if needed
    if (!offscreenCanvas) {
        offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.width = canvas.width;
        offscreenCanvas.height = canvas.height;
        offscreenCtx = offscreenCanvas.getContext('2d');
    }

    // Initialize spatial grid
    spatialGrid = new SpatialGrid(canvas.width, canvas.height, 50);

    // Clear both canvases
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    offscreenCtx.clearRect(0, 0, offscreenCanvas.width, offscreenCanvas.height);

    // Clear old rectangle data
    pathToRectangleMap.clear();

    // Draw treemap to offscreen canvas
    if (root && root.Size > 0) {
        drawTreemap(root, 0, 0, canvas.width, canvas.height, 0, offscreenCtx, 0);
    }

    // Copy offscreen to visible canvas
    ctx.drawImage(offscreenCanvas, 0, 0);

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
    // ctx.strokeStyle = '#333';
    // ctx.lineWidth = 0;
    // ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

    // Store rectangle data for tooltip and selection
    const rectData = {
        x1, y1, x2, y2,
        path: node.Path,
        size: node.Size
    };

    // Add to spatial grid for fast lookup
    if (spatialGrid) {
        spatialGrid.insert(rectData);
    }

    // Store in global map for selection
    pathToRectangleMap.set(node.Path, rectData);
}

function getColor(depth, path) {
    // Hash the path for unique, consistent colors
    const hash = hashString(path);

    // Use hash for hue (0-360) - ensures different paths get different colors
    const hue = hash % 360;

    // Higher saturation for vibrant colors (75-95%)
    const saturation = 75 + (hash % 20);

    // Better lightness distribution (45-70%)
    const baseLightness = 45 + ((hash >> 8) % 25);

    // Files slightly lighter than directories for distinction
    const isFile = path && !path.endsWith('/');
    const lightness = baseLightness + (isFile ? 8 : 0);

    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

function setupTooltips(canvas, root) {
    const tooltip = document.getElementById('tooltip');

    // Throttled mousemove handler using requestAnimationFrame
    canvas.addEventListener('mousemove', (e) => {
        lastMousePos.x = e.clientX;
        lastMousePos.y = e.clientY;

        if (!rafId) {
            rafId = requestAnimationFrame(() => {
                handleMouseMove(lastMousePos.x, lastMousePos.y, canvas, tooltip);
                rafId = null;
            });
        }
    });

    canvas.addEventListener('mouseleave', () => {
        tooltip.style.display = 'none';
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    });

    // Add click handler for treemap selection
    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Use spatial grid for fast lookup
        const candidates = spatialGrid ? spatialGrid.query(x, y) : [];

        // Find which rectangle was clicked
        for (let i = candidates.length - 1; i >= 0; i--) {
            const r = candidates[i];
            if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) {
                selectFromTreemap(r.path);
                break;
            }
        }
    });
}

// Separate mouse move handler for throttling
function handleMouseMove(clientX, clientY, canvas, tooltip) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    // Use spatial grid for O(1) lookup instead of O(n)
    const candidates = spatialGrid ? spatialGrid.query(x, y) : [];

    let found = false;
    for (let i = candidates.length - 1; i >= 0; i--) {
        const r = candidates[i];
        if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) {
            // Show tooltip
            tooltip.style.display = 'block';
            tooltip.style.left = (clientX + 10) + 'px';
            tooltip.style.top = (clientY + 10) + 'px';
            tooltip.innerHTML = `<strong>${r.path}</strong><br>Size: ${formatSize(r.size)}`;
            found = true;
            break;
        }
    }
    if (!found) {
        tooltip.style.display = 'none';
    }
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

    // Clear treemap selection by copying from offscreen canvas (fast!)
    if (offscreenCanvas) {
        const canvas = document.getElementById('treemap');
        const ctx = canvas.getContext('2d');

        // Simply copy the offscreen canvas - no redrawing needed!
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(offscreenCanvas, 0, 0);
    }
}

function highlightTreemapRectangle(path) {
    const canvas = document.getElementById('treemap');
    const ctx = canvas.getContext('2d');

    // First, copy from offscreen canvas to clear any previous highlight
    if (offscreenCanvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(offscreenCanvas, 0, 0);
    }

    const rect = pathToRectangleMap.get(path);
    if (rect) {
        // Draw a thick outline around the selected rectangle
        ctx.strokeStyle = '#000000ff'; // Gold color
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

function formatSize(s) {
    const oneByte = 1000;
    if (s < oneByte) {
        return `${s.toFixed(0)}B`
    } else if (s < oneByte * oneByte) {
        return `${(s / oneByte).toFixed(0)}KB`
    } else if (s < oneByte * oneByte * oneByte) {
        return `${(s / oneByte / oneByte).toFixed(1)}MB`
    } else {
        return `${(s / oneByte / oneByte / oneByte).toFixed(2)}GB`
    }
}
