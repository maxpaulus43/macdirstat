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
)

type DirectoryService struct {
}

// workerPool manages a fixed number of worker goroutines
type workerPool struct {
	taskQueue chan func()
	wg        sync.WaitGroup
	semaphore chan struct{}
}

// newWorkerPool creates a new worker pool with the specified number of workers
func newWorkerPool(numWorkers int) *workerPool {
	pool := &workerPool{
		taskQueue: make(chan func()),
		semaphore: make(chan struct{}, numWorkers),
	}

	// Start worker goroutines
	for i := 0; i < numWorkers; i++ {
		go pool.worker()
	}

	return pool
}

// worker processes tasks from the queue
func (p *workerPool) worker() {
	for task := range p.taskQueue {
		task()
	}
}

// submit adds a task to the worker pool (non-blocking with goroutine)
func (p *workerPool) submit(task func()) {
	p.wg.Add(1)
	go func() {
		p.taskQueue <- task
	}()
}

// wait blocks until all submitted tasks are complete
func (p *workerPool) wait() {
	p.wg.Wait()
}

// shutdown closes the task queue and waits for workers to finish
func (p *workerPool) shutdown() {
	close(p.taskQueue)
}

func main() {
	ds := DirectoryService{}
	root := ds.WalkDirectory()
	fmt.Println(root)
}

func (ds *DirectoryService) WalkDirectory() *Node {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		panic(err)
	}
	dir := filepath.Join(homeDir)
	root := walkPath(dir)
	return root
}

func walkPath(path string) *Node {
	root := &Node{Path: path, Size: 0, Children: []*Node{}}

	// Create a global worker pool with a fixed number of workers
	numWorkers := runtime.NumCPU()
	pool := newWorkerPool(numWorkers)

	// Start the initial scan
	pool.wg.Add(1)
	buildTreeConcurrent(path, root, pool)
	pool.wg.Done()

	// Wait for all tasks to complete
	pool.wait()
	pool.shutdown()

	// Calculate sizes bottom-up after all scanning is complete
	calculateSizes(root)

	// Sort the entire tree after building
	sortTree(root)

	return root
}

// calculateSizes computes directory sizes bottom-up after scanning
func calculateSizes(node *Node) Size {
	var total Size = node.Size // Start with file size

	for _, child := range node.Children {
		total += calculateSizes(child)
	}

	node.Size = total
	return total
}

func buildTreeConcurrent(path string, currNode *Node, pool *workerPool) {
	childFiles, err := os.ReadDir(path)
	if err != nil {
		// Handle error gracefully instead of panicking
		return
	}

	// Pre-allocate children slice if we know the size
	currNode.Children = make([]*Node, 0, len(childFiles))

	// Separate directories and files
	var dirs []*Node
	var fileSize Size

	for _, file := range childFiles {
		childPath := filepath.Join(path, file.Name())
		childNode := &Node{Path: childPath, Size: 0, Children: []*Node{}}
		currNode.Children = append(currNode.Children, childNode)

		if file.IsDir() {
			dirs = append(dirs, childNode)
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
			fileSize += childNode.Size
		}
	}

	// Submit directory processing tasks to the pool
	for _, dir := range dirs {
		node := dir
		pool.submit(func() {
			defer pool.wg.Done()
			buildTreeConcurrent(node.Path, node, pool)
		})
	}

	// Calculate total size after all children are processed
	// This will be done in a separate pass after all scanning is complete
	currNode.Size = fileSize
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
func buildTreeDfs(path string, currNode *Node) Size {
	// Create a temporary worker pool for legacy calls
	numWorkers := runtime.NumCPU()
	pool := newWorkerPool(numWorkers)

	pool.wg.Add(1)
	buildTreeConcurrent(path, currNode, pool)
	pool.wg.Done()

	pool.wait()
	pool.shutdown()

	return calculateSizes(currNode)
}

type Size int64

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

type Node struct {
	Size     Size
	Path     string
	Children []*Node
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
