declare module '@bindings/changeme' {
  import { DirectoryNode } from './directory';

  export namespace DirectoryService {
    function WalkDirectory(): Promise<DirectoryNode>;
  }
}
