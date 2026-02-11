
export type AppState = 
  | 'LANDING' 
  | 'MODE_SELECT' 
  | 'CAMERA_CAPTURE' 
  | 'GRID_SELECT' 
  | 'PLAYING' 
  | 'HISTORY'
  | 'CONFIRM_QUIT';

export type PuzzleMode = 'CAMERA' | 'NATURE';

export interface GameRecord {
  id: string;
  timestamp: number;
  mode: PuzzleMode;
  gridSize: number;
  timeTaken: number;
  thumbnail: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface GestureData {
  cursor: Point;
  isPinching: boolean;
  pinchStrength: number;
  fingersUp: number;
  rawLandmarks: any;
}

export interface Tile {
  id: number;
  correctIndex: number;
  currentIndex: number;
  x: number;
  y: number;
}

export interface ViewfinderRect {
  x: number;
  y: number;
  size: number;
}
