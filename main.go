package main

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

func main() {
	cwd, _ := os.Getwd()
	dir := cwd + "/macdirstat"
	walkPath(dir)
}
func walkPath(path string) {
	root := &node{path: path, size: 0, children: []*node{}}
	buildTreeDfs(path, root)
	fmt.Print(root)
}
func buildTreeDfs(path string, currNode *node) Size {
	childFiles, err := os.ReadDir(path)
	if err != nil {
		panic(err)
	}
	for _, file := range childFiles {
		childPath := filepath.Join(path, file.Name())
		childNode := &node{path: childPath, size: 0, children: []*node{}}
		currNode.children = append(currNode.children, childNode)
		if file.IsDir() {
			currNode.size += buildTreeDfs(childPath, childNode)
		} else {
			stat, err := os.Lstat(childPath)
			if err != nil {
				panic(err)
			}
			if file.Type() == fs.ModeSymlink {
				continue
			}
			childNode.size = Size(stat.Size())
			currNode.size += childNode.size
		}
	}
	return currNode.size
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

type node struct {
	size     Size
	path     string
	children []*node
}

func (n *node) String() string {
	return buildNodeString(n, 0)
}
func buildNodeString(n *node, level int) string {
	builder := strings.Builder{}
	indent := ""
	for range level {
		indent += "    "
	}
	builder.WriteString(fmt.Sprintf("%v%v %v\n", indent, n.path, n.size))
	for _, child := range n.children {
		builder.WriteString(buildNodeString(child, level+1))
	}
	return builder.String()
}

// type stack struct {
// 	elements []node
// }

// func (s *stack) isEmpty() bool {
// 	return len(s.elements) == 0
// }
// func (s *stack) push(element node) {
// 	s.elements = append(s.elements, element)
// }
// func (s *stack) pop() node {
// 	element := s.elements[len(s.elements)-1]
// 	s.elements = s.elements[:len(s.elements)-1]
// 	return element
// }

// type queue[T any] struct {
// 	elements []T
// }

// func (q *queue[T]) isEmpty() bool {
// 	return len(q.elements) == 0
// }
// func (q *queue[T]) enqueue(element T) {
// 	q.elements = append(q.elements, element)
// }
// func (q *queue[T]) dequeue() T {
// 	element := q.elements[0]
// 	q.elements = q.elements[1:]
// 	return element
// }
