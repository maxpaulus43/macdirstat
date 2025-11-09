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

// workerPool manages a fixed number of worker goroutines
type workerPool struct {
	taskQueue chan func()
	wg        sync.WaitGroup
}

// NewWorkerPool creates a new worker pool with the specified number of workers
func NewWorkerPool(numWorkers int) *workerPool {
	pool := &workerPool{
		taskQueue: make(chan func()),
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
	go func() { // this goroutine is non-blocking, we can submit as many tasks as we want with no fear of deadlock
		p.taskQueue <- (func() {
			defer p.wg.Done()
			task()
		})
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

type Size int64

type Node struct {
	Size     Size
	Path     string
	Children []*Node
}

func main() {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		panic(err)
	}
	dir := filepath.Join(homeDir, "c")
	root := walkPath(dir)
	fmt.Println(root)
}

func walkPath(path string) *Node {
	root := &Node{Path: path, Size: 0, Children: []*Node{}}

	// Create a global worker pool with a fixed number of workers
	numWorkers := runtime.NumCPU()
	pool := NewWorkerPool(numWorkers)

	// Start the initial scan
	pool.submit(func() {
		buildTreeConcurrent(root, pool)
	})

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

func buildTreeConcurrent(currNode *Node, pool *workerPool) {
	childFiles, err := os.ReadDir(currNode.Path)
	if err != nil {
		// Handle error gracefully instead of panicking
		return
	}

	// Pre-allocate children slice if we know the size
	currNode.Children = make([]*Node, 0, len(childFiles))

	for _, file := range childFiles {
		childPath := filepath.Join(currNode.Path, file.Name())
		childNode := &Node{Path: childPath, Size: 0, Children: []*Node{}}
		currNode.Children = append(currNode.Children, childNode)

		if file.IsDir() {
			pool.submit(func() {
				buildTreeConcurrent(childNode, pool)
			})
		} else {
			// Process files synchronously
			stat, err := os.Lstat(childPath)
			if err != nil || file.Type() == fs.ModeSymlink {
				continue
			}
			childNode.Size = Size(stat.Size())
		}
	}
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

