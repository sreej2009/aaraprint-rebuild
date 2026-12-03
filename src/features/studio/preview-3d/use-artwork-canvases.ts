import { useCallback, useState } from 'react';

/**
 * The artwork canvases a 3D preview has received so far (Phase 4 M7, shared since Drinkware V1):
 * one per side, null while a side can't be read back, and the sides drawn (for `data-artwork`).
 */
export function useArtworkCanvases(): { art: Record<string, HTMLCanvasElement | null>; onArt(id: string, canvas: HTMLCanvasElement | null): void; drawn: string } {
  const [art, setArt] = useState<Record<string, HTMLCanvasElement | null>>({});
  const onArt = useCallback((id: string, canvas: HTMLCanvasElement | null) => setArt((current) => (current[id] === canvas ? current : { ...current, [id]: canvas })), []);
  const drawn = Object.keys(art)
    .filter((id) => art[id])
    .sort()
    .join(' ');
  return { art, onArt, drawn };
}
