package main

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

type DirectoryService struct {
	// We can add state here if needed
	app *application.App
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
	buildTreeDfs(path, root, app)
	return root
	// fmt.Print(root)
}
func buildTreeDfs(path string, currNode *Node, app *application.App) Size {
	childFiles, err := os.ReadDir(path)
	if err != nil {
		panic(err)
	}
	for _, file := range childFiles {
		childPath := filepath.Join(path, file.Name())
		childNode := &Node{Path: childPath, Size: 0, Children: []*Node{}}
		currNode.Children = append(currNode.Children, childNode)
		if file.IsDir() {
			currNode.Size += buildTreeDfs(childPath, childNode, app)
		} else {
			stat, err := os.Lstat(childPath)
			if err != nil {
				panic(err)
			}
			if file.Type() == fs.ModeSymlink {
				continue
			}
			childNode.Size = Size(stat.Size())
			currNode.Size += childNode.Size
		}
	}
	slices.SortFunc(currNode.Children, func(a *Node, b *Node) int {
		return int(b.Size - a.Size)
	})
	return currNode.Size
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
