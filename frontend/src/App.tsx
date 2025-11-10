import { useState } from 'react';
import { DirectoryTree } from './components/DirectoryTree';
import { Treemap } from './components/Treemap';
import { DirectoryNode } from './types/directory';
import { DirectoryService } from '@bindings/github.com/maxpaulus43/macdirstat';

export function App() {
  const [data, setData] = useState<DirectoryNode | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const treeMap = await DirectoryService.WalkDirectory();
      setData(treeMap);
      setSelectedPath(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      console.error('Error scanning directory:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelect = (path: string) => {
    setSelectedPath(path);
  };

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="max-w-[1280px] mx-auto p-8 text-center">
        <button
          className="w-[60px] h-[30px] leading-[30px] rounded-[3px] border-none ml-5 px-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-[#f9f9f9] hover:bg-gradient-to-t hover:from-[#cfd9df] hover:to-[#e2ebf0] text-[#333333]"
          onClick={handleScan}
          disabled={isLoading}
        >
          {isLoading ? 'Scanning...' : 'Scan'}
        </button>

        {error && (
          <div className="text-red-500 mt-2.5">
            Error: {error}
          </div>
        )}

        {data && (
          <div className="flex gap-5 mt-5 w-full max-w-[1600px]">
            <DirectoryTree
              data={data}
              selectedPath={selectedPath}
              onSelect={handleSelect}
            />
            <Treemap
              data={data}
              selectedPath={selectedPath}
              onSelect={handleSelect}
            />
          </div>
        )}
      </div>
    </div>
  );
}
