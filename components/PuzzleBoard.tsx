
import React, { useState, useEffect, useRef } from 'react';
import { Tile, GestureData } from '../types';

interface PuzzleBoardProps {
  image: string;
  gridSize: number;
  gesture: GestureData | null;
  onComplete: () => void;
}

const PuzzleBoard: React.FC<PuzzleBoardProps> = ({ image, gridSize, gesture, onComplete }) => {
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [grabbedTileId, setGrabbedTileId] = useState<number | null>(null);
  const [transparency, setTransparency] = useState(0.2);
  const [shuffling, setShuffling] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const boardSize = 600;

  useEffect(() => {
    const newTiles: Tile[] = [];
    for (let i = 0; i < gridSize * gridSize; i++) {
      newTiles.push({
        id: i,
        correctIndex: i,
        currentIndex: i,
        x: (i % gridSize) * (100 / gridSize),
        y: Math.floor(i / gridSize) * (100 / gridSize)
      });
    }
    
    // Ensure solvability by doing valid swaps if it were a sliding puzzle, 
    // but here it's free swap, so any random shuffle works.
    const shuffled = [...newTiles].sort(() => Math.random() - 0.5);
    shuffled.forEach((tile, index) => {
      tile.currentIndex = index;
      tile.x = (index % gridSize) * (100 / gridSize);
      tile.y = Math.floor(index / gridSize) * (100 / gridSize);
    });
    
    setTiles(shuffled);
    setTimeout(() => setShuffling(false), 1000);
  }, [gridSize]);

  useEffect(() => {
    if (!gesture || !containerRef.current) {
      if (grabbedTileId !== null) setGrabbedTileId(null);
      return;
    }

    const rect = containerRef.current.getBoundingClientRect();
    const gx = (gesture.cursor.x * window.innerWidth - rect.left) / rect.width;
    const gy = (gesture.cursor.y * window.innerHeight - rect.top) / rect.height;

    const isInBoard = gx >= 0 && gx <= 1 && gy >= 0 && gy <= 1;

    if (gesture.isPinching) {
      if (grabbedTileId === null && isInBoard) {
        const tx = gx * 100;
        const ty = gy * 100;
        const size = 100 / gridSize;
        const target = tiles.find(t => tx >= t.x && tx <= t.x + size && ty >= t.y && ty <= t.y + size);
        if (target) setGrabbedTileId(target.id);
      } else if (grabbedTileId !== null) {
        setTiles(prev => prev.map(t => t.id === grabbedTileId ? { ...t, x: gx * 100 - (50 / gridSize), y: gy * 100 - (50 / gridSize) } : t));
      }
    } else if (grabbedTileId !== null) {
      const releasedTile = tiles.find(t => t.id === grabbedTileId);
      if (releasedTile) {
        const targetCol = Math.max(0, Math.min(gridSize - 1, Math.floor((releasedTile.x + (50 / gridSize)) / (100 / gridSize))));
        const targetRow = Math.max(0, Math.min(gridSize - 1, Math.floor((releasedTile.y + (50 / gridSize)) / (100 / gridSize))));
        const targetIndex = targetRow * gridSize + targetCol;

        const tileAtTarget = tiles.find(t => t.currentIndex === targetIndex);
        const originalIndex = releasedTile.currentIndex;

        if (tileAtTarget && tileAtTarget.id !== releasedTile.id) {
          setTiles(prev => prev.map(t => {
            if (t.id === releasedTile.id) return { ...t, currentIndex: targetIndex, x: (targetIndex % gridSize) * (100 / gridSize), y: Math.floor(targetIndex / gridSize) * (100 / gridSize) };
            if (t.id === tileAtTarget.id) return { ...t, currentIndex: originalIndex, x: (originalIndex % gridSize) * (100 / gridSize), y: Math.floor(originalIndex / gridSize) * (100 / gridSize) };
            return t;
          }));
        } else {
          setTiles(prev => prev.map(t => t.id === releasedTile.id ? { ...t, x: (releasedTile.currentIndex % gridSize) * (100 / gridSize), y: Math.floor(releasedTile.currentIndex / gridSize) * (100 / gridSize) } : t));
        }
      }
      setGrabbedTileId(null);
    }
}, [gesture, grabbedTileId, gridSize]);
// Removed tiles - using functional updates (prev => ...) so we always get latest state

  useEffect(() => {
    if (!shuffling && tiles.length > 0 && tiles.every(t => t.currentIndex === t.correctIndex)) onComplete();
  }, [tiles, shuffling, onComplete]);

  useEffect(() => {
     if (!gesture) return;
     const sliderX = 0.85;
     if (Math.abs(gesture.cursor.x - sliderX) < 0.05 && gesture.isPinching) setTransparency(1 - gesture.cursor.y);
  }, [gesture]);

  return (
    <div className="flex items-center gap-16">
      <div 
        ref={containerRef}
        className="relative shadow-[0_0_100px_rgba(34,211,238,0.1)] rounded-[3rem] overflow-hidden border border-white/10 bg-black/40"
        style={{ width: boardSize, height: boardSize }}
      >
        <div className="absolute inset-0 pointer-events-none transition-opacity" style={{ opacity: transparency }}>
           <img src={image} className="w-full h-full object-cover grayscale brightness-50" />
        </div>
        {tiles.map(tile => (
          <div
            key={tile.id}
            className={`absolute transition-all ${grabbedTileId === tile.id ? 'z-50 duration-75 scale-105 shadow-2xl brightness-125' : 'z-10 duration-300'}`}
            style={{
              width: `${100 / gridSize}%`,
              height: `${100 / gridSize}%`,
              left: `${tile.x}%`,
              top: `${tile.y}%`,
              backgroundImage: `url(${image})`,
              backgroundSize: `${gridSize * 100}%`,
              backgroundPosition: `${(tile.correctIndex % gridSize) * (100 / (gridSize - 1))}% ${Math.floor(tile.correctIndex / gridSize) * (100 / (gridSize - 1))}%`,
              boxShadow: grabbedTileId === tile.id ? 'inset 0 0 0 4px #22d3ee' : 'inset 0 0 0 1px rgba(255,255,255,0.05)',
            }}
          />
        ))}
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="h-80 w-3 glass rounded-full relative flex flex-col items-center overflow-hidden border border-white/5">
           <div className="absolute bottom-0 w-full bg-cyan-500/40" style={{ height: `${transparency * 100}%` }}>
             <div className="absolute top-0 w-full h-1 bg-cyan-400 shadow-[0_0_15px_#22d3ee]" />
           </div>
        </div>
        <div className="text-xs font-mono text-cyan-400 font-black tracking-tighter">{Math.round(transparency * 100)}%</div>
      </div>
    </div>
  );
};

export default PuzzleBoard;
