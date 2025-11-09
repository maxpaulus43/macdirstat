export function formatSize(s: number): string {
  const oneByte = 1000;
  if (s < oneByte) {
    return `${s.toFixed(0)}B`;
  } else if (s < oneByte * oneByte) {
    return `${(s / oneByte).toFixed(0)}KB`;
  } else if (s < oneByte * oneByte * oneByte) {
    return `${(s / oneByte / oneByte).toFixed(1)}MB`;
  } else {
    return `${(s / oneByte / oneByte / oneByte).toFixed(2)}GB`;
  }
}

export function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash);
}

export function getColor(depth: number, path: string): string {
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
