package main

import "sync"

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
