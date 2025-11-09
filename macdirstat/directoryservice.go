package main

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
)

type DirectoryService struct {
	// We can add state here if needed
	app *application.App
}

type Size int64

type Node struct {
	Size     Size
	Path     string
	Children []*Node
}

func (ds *DirectoryService) WalkDirectory() *Node {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		panic(err)
	}
	dir := filepath.Join(homeDir, "c")
	root := walkPath(dir, ds.app)
	return root
}

func walkPath(path string, app *application.App) *Node {
	root := &Node{Path: path, Size: 0, Children: []*Node{}}

	buildTreeConcurrent(path, root, app)

	// Sort the entire tree after building
	sortTree(root)

	return root
}

func buildTreeConcurrent(path string, currNode *Node, app *application.App) Size {
	childFiles, err := os.ReadDir(path)
	if err != nil {
		// Handle error gracefully instead of panicking
		return 0
	}

	// Pre-allocate children slice if we know the size
	currNode.Children = make([]*Node, 0, len(childFiles))

	// Separate directories and files
	var dirs []struct {
		node *Node
		path string
	}
	var totalSize Size

	for _, file := range childFiles {
		childPath := filepath.Join(path, file.Name())
		childNode := &Node{Path: childPath, Size: 0, Children: []*Node{}}
		currNode.Children = append(currNode.Children, childNode)

		if file.IsDir() {
			dirs = append(dirs, struct {
				node *Node
				path string
			}{childNode, childPath})
		} else {
			// Process files synchronously
			stat, err := os.Lstat(childPath)
			if err != nil {
				continue
			}
			if file.Type() == fs.ModeSymlink {
				continue
			}
			childNode.Size = Size(stat.Size())
			totalSize += childNode.Size
		}
	}

	// Process directories with limited concurrency
	if len(dirs) > 0 {
		maxWorkers := runtime.NumCPU() * 2
		semaphore := make(chan struct{}, maxWorkers)
		var wg sync.WaitGroup
		var mu sync.Mutex

		for _, dir := range dirs {
			wg.Add(1)
			semaphore <- struct{}{} // Acquire before spawning

			go func(node *Node, p string) {
				defer wg.Done()
				defer func() { <-semaphore }() // Release after completion

				size := buildTreeConcurrent(p, node, app)

				mu.Lock()
				totalSize += size
				mu.Unlock()
			}(dir.node, dir.path)
		}

		wg.Wait()
	}

	currNode.Size = totalSize
	return currNode.Size
}

// sortTree sorts the entire tree after it's been built
func sortTree(node *Node) {
	if len(node.Children) == 0 {
		return
	}

	// Sort children by size (largest first)
	slices.SortFunc(node.Children, func(a *Node, b *Node) int {
		return int(b.Size - a.Size)
	})

	// Recursively sort all children
	for _, child := range node.Children {
		sortTree(child)
	}
}

// Legacy function kept for compatibility (now calls concurrent version)
func buildTreeDfs(path string, currNode *Node, app *application.App) Size {
	return buildTreeConcurrent(path, currNode, app)
}

const oneByte = 1000

func (s Size) String() string {
	if s < oneByte {
		return fmt.Sprintf("%.1fB", float64(s))
	} else if s < oneByte*oneByte {
		return fmt.Sprintf("%.1fKB", float64(s)/oneByte)
	} else if s < oneByte*oneByte*oneByte {
		return fmt.Sprintf("%.1fMB", float64(s)/oneByte/oneByte)
	} else {
		return fmt.Sprintf("%.1fGB", float64(s)/oneByte/oneByte/oneByte)
	}
}

func (n *Node) String() string {
	return buildNodeString(n, 0)
}
func buildNodeString(n *Node, level int) string {
	builder := strings.Builder{}
	indent := ""
	for range level {
		indent += "    "
	}
	builder.WriteString(fmt.Sprintf("%v%v %v\n", indent, n.Path, n.Size))
	for _, child := range n.Children {
		builder.WriteString(buildNodeString(child, level+1))
	}
	return builder.String()
}
