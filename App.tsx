import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AppState, PuzzleMode, GameRecord, GestureData, ViewfinderRect } from './types';
import { NATURE_IMAGES } from './constants';
import HandTracker from './components/HandTracker';
import MusicPlayer from './components/MusicPlayer';
import PuzzleBoard from './components/PuzzleBoard';
import { Play, History, X, Camera, Image as ImageIcon, Check, ChevronLeft, Save, Trash2, Maximize } from 'lucide-react';

const CONFIRM_DURATION = 1000; // 1 second
const HANDLE_PROXIMITY = 0.05; // 5% of screen
const MIN_VIEWFINDER_SIZE = 0.15;
const MAX_VIEWFINDER_SIZE = 0.8;

// Fix for missing formatTime helper
/**
 * Formats a duration in seconds into MM:SS format.
 * @param seconds The duration in seconds.
 * @returns A formatted string.
 */
const formatTime = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>('LANDING');
  const [mode, setMode] = useState<PuzzleMode | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [gridSize, setGridSize] = useState<number>(3);
  const [history, setHistory] = useState<GameRecord[]>([]);
  const [gesture, setGesture] = useState<GestureData | null>(null);
  const [timer, setTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [gameResult, setGameResult] = useState<{ time: number; gridSize: number; mode: PuzzleMode } | null>(null);

  // Intent Confirmation States - CONVERTED TO REFS
  const confirmTargetRef = useRef<any>(null);
  const confirmStartTimeRef = useRef<number | null>(null);
  const [confirmProgress, setConfirmProgress] = useState(0); // Keep as state for UI

  // Viewfinder State (normalized coordinates relative to screen dimensions)
  const [viewfinder, setViewfinder] = useState<ViewfinderRect>({ x: 0.5, y: 0.5, size: 0.4 });
  const [resizingHandle, setResizingHandle] = useState<string | null>(null);

  // Transitions
  const transitionLockoutRef = useRef(0);

  // Timer interval logic to increment the game clock
  useEffect(() => {
    let interval: any;
    if (isTimerRunning) {
      interval = setInterval(() => {
        setTimer(t => t + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  useEffect(() => {
    const saved = localStorage.getItem('puzzle_history');
    if (saved) setHistory(JSON.parse(saved));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleEsc();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appState, gameResult]);

  const transitionTo = useCallback((newState: AppState) => {
    setAppState(newState);
    transitionLockoutRef.current = Date.now();
    confirmTargetRef.current = null;
    confirmStartTimeRef.current = null;
    setConfirmProgress(0);
    setResizingHandle(null);
    if (newState !== 'PLAYING') setGameResult(null);
  }, []);

  const handleEsc = useCallback(() => {
    if (appState === 'LANDING') return;
    if (appState === 'PLAYING' && !gameResult) {
      transitionTo('CONFIRM_QUIT');
    } else {
      setIsTimerRunning(false);
      transitionTo('LANDING');
    }
  }, [appState, gameResult, transitionTo]);

  const captureFrame = useCallback(() => {
    const video = document.querySelector('video');
    const canvas = document.createElement('canvas');
    if (video) {
      canvas.width = 1000;
      canvas.height = 1000;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        
        // Map viewfinder (normalized screen) to video pixels
        const sSize = viewfinder.size * vh; 
        const sx = (viewfinder.x * vw) - (sSize / 2);
        const sy = (viewfinder.y * vh) - (sSize / 2);

        ctx.drawImage(video, sx, sy, sSize, sSize, 0, 0, 1000, 1000);
        setCapturedImage(canvas.toDataURL('image/png'));
        transitionTo('GRID_SELECT');
      }
    }
  }, [viewfinder, transitionTo]);

  const startGame = useCallback(() => {
    setTimer(0);
    setIsTimerRunning(true);
    transitionTo('PLAYING');
  }, [transitionTo]);

  const onGameComplete = useCallback(() => {
    setIsTimerRunning(false);
    if (mode) {
      setGameResult({
        time: timer,
        gridSize: gridSize,
        mode: mode,
      });
    }
  }, [timer, gridSize, mode]);

  /**
   * Saves a new game record to local history.
   */
  const saveToHistory = useCallback((record: Omit<GameRecord, 'id' | 'timestamp'>) => {
    const newRecord: GameRecord = {
      ...record,
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
    };
    setHistory(prev => {
      const updated = [newRecord, ...prev].slice(0, 50);
      localStorage.setItem('puzzle_history', JSON.stringify(updated));
      return updated;
    });
  }, []);

  /**
   * Deletes a game record from history.
   */
  const deleteHistoryItem = useCallback((id: string) => {
    setHistory(prev => {
      const updated = prev.filter(h => h.id !== id);
      localStorage.setItem('puzzle_history', JSON.stringify(updated));
      return updated;
    });
  }, []);

  // Main interaction logic loop
  useEffect(() => {
    if (!gesture || Date.now() - transitionLockoutRef.current < 1500) {
      confirmTargetRef.current = null;
      confirmStartTimeRef.current = null;
      setConfirmProgress(0);
      return;
    }

    let targetValue: any = null;

    if (appState === 'LANDING') {
      if (gesture.isPinching) {
        if (gesture.cursor.y > 0.45 && gesture.cursor.y < 0.65) {
          targetValue = gesture.cursor.x < 0.5 ? 'START' : 'HISTORY';
        }
      }
    } else if (appState === 'MODE_SELECT') {
      if (gesture.fingersUp === 1) targetValue = 'CAMERA';
      else if (gesture.fingersUp === 2) targetValue = 'NATURE';
    } else if (appState === 'GRID_SELECT') {
      if (gesture.fingersUp >= 2 && gesture.fingersUp <= 5) targetValue = gesture.fingersUp;
    } else if (appState === 'CAMERA_CAPTURE') {
      // HANDLE RESIZING LOGIC
      const handles = {
        tl: { x: viewfinder.x - (viewfinder.size * (window.innerHeight / window.innerWidth)) / 2, y: viewfinder.y - viewfinder.size / 2 },
        tr: { x: viewfinder.x + (viewfinder.size * (window.innerHeight / window.innerWidth)) / 2, y: viewfinder.y - viewfinder.size / 2 },
        bl: { x: viewfinder.x - (viewfinder.size * (window.innerHeight / window.innerWidth)) / 2, y: viewfinder.y + viewfinder.size / 2 },
        br: { x: viewfinder.x + (viewfinder.size * (window.innerHeight / window.innerWidth)) / 2, y: viewfinder.y + viewfinder.size / 2 },
      };

      if (gesture.isPinching) {
        if (!resizingHandle) {
          // Check for handle proximity to start a resize lock
          let foundHandle = null;
          for (const [id, pos] of Object.entries(handles)) {
            const dist = Math.sqrt(Math.pow(gesture.cursor.x - pos.x, 2) + Math.pow(gesture.cursor.y - pos.y, 2));
            if (dist < HANDLE_PROXIMITY) {
              foundHandle = id;
              break;
            }
          }
          if (foundHandle) {
            setResizingHandle(foundHandle);
            return;
          }

          // Trigger Zone logic: Snap Trigger is at the bottom center to avoid hand in frame
          const isInSnapZone = gesture.cursor.y > 0.7 && gesture.cursor.y < 0.95 && gesture.cursor.x > 0.35 && gesture.cursor.x < 0.65;
          if (isInSnapZone) {
            targetValue = 'CAPTURE';
          }
        } else {
          // Locked Resizing
          const distY = Math.abs(gesture.cursor.y - viewfinder.y) * 2;
          const distX = Math.abs(gesture.cursor.x - viewfinder.x) * 2 * (window.innerWidth / window.innerHeight);
          const newSize = Math.max(MIN_VIEWFINDER_SIZE, Math.min(MAX_VIEWFINDER_SIZE, Math.max(distX, distY)));
          setViewfinder(prev => ({ ...prev, size: newSize }));
          return;
        }
      } else {
        if (resizingHandle) setResizingHandle(null);
      }
    } else if (appState === 'CONFIRM_QUIT') {
      if (gesture.isPinching) {
        if (gesture.cursor.y > 0.45 && gesture.cursor.y < 0.65) {
          targetValue = gesture.cursor.x < 0.5 ? 'QUIT' : 'CANCEL';
        }
      }
    }

    // Process Confirmations (1-second hold)
    if (targetValue !== null && !resizingHandle) {
      if (confirmTargetRef.current === targetValue) {
        const elapsed = Date.now() - (confirmStartTimeRef.current || 0);
        const progress = Math.min(1, elapsed / CONFIRM_DURATION);
        setConfirmProgress(progress);
        if (progress >= 1) {
          if (targetValue === 'START') transitionTo('MODE_SELECT');
          else if (targetValue === 'HISTORY') transitionTo('HISTORY');
          else if (targetValue === 'CAMERA') { setMode('CAMERA'); transitionTo('CAMERA_CAPTURE'); }
          else if (targetValue === 'NATURE') { 
            setMode('NATURE'); 
            setCapturedImage(NATURE_IMAGES[Math.floor(Math.random() * NATURE_IMAGES.length)].url);
            transitionTo('GRID_SELECT'); 
          }
          else if (typeof targetValue === 'number') { setGridSize(targetValue); startGame(); }
          else if (targetValue === 'CAPTURE') captureFrame();
          else if (targetValue === 'QUIT') { setIsTimerRunning(false); transitionTo('LANDING'); }
          else if (targetValue === 'CANCEL') transitionTo('PLAYING');
        }
      } else {
        confirmTargetRef.current = targetValue;
        confirmStartTimeRef.current = Date.now();
        setConfirmProgress(0);
      }
} else {
    confirmTargetRef.current = null;
    confirmStartTimeRef.current = null;
    if (confirmProgress !== 0) {
      setConfirmProgress(0);
    }
  }
  }, [gesture, appState, resizingHandle, transitionTo, startGame]);
// Removed captureFrame - it's invoked directly and uses current viewfinder state
// Removed viewfinder - it's read but not a trigger dependency

  const ringStyle = useMemo(() => ({
    strokeDasharray: '283',
    strokeDashoffset: (283 - (confirmProgress * 283)).toString(),
    transition: 'stroke-dashoffset 0.1s linear'
  }), [confirmProgress]);

  const saveToHistoryAndGo = () => {
    saveToHistory({ mode: mode!, gridSize, timeTaken: timer, thumbnail: capturedImage! }); 
    transitionTo('HISTORY');
  };

  return (
    <div className="relative w-screen h-screen bg-[#0a0a0c] overflow-hidden text-white select-none">
      <HandTracker onGestureUpdate={setGesture} appState={appState} />

      {/* Global ESC Button */}
      <button 
        onClick={handleEsc}
        className={`fixed top-12 right-12 z-[100] w-14 h-14 flex items-center justify-center rounded-full glass transition-all group ${appState === 'LANDING' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      >
        <X className="w-6 h-6 text-gray-400 group-hover:text-white group-hover:scale-110" />
        <div className="absolute inset-0 rounded-full group-hover:neon-glow opacity-0 group-hover:opacity-100"></div>
      </button>

      {/* Confirmation Progress Overlay */}
      {confirmProgress > 0 && (
        <div 
          className="fixed pointer-events-none z-[1000] flex items-center justify-center"
          style={{ 
            left: `${gesture?.cursor.x ? gesture.cursor.x * 100 : 50}vw`, 
            top: `${gesture?.cursor.y ? gesture.cursor.y * 100 : 50}vh`,
            transform: 'translate(-50%, -50%)' 
          }}
        >
          <svg className="w-24 h-24 transform -rotate-90">
            <circle cx="48" cy="48" r="45" stroke="rgba(34, 211, 238, 0.2)" strokeWidth="4" fill="transparent" />
            <circle cx="48" cy="48" r="45" stroke="#22d3ee" strokeWidth="4" fill="transparent" style={ringStyle} />
          </svg>
          <div className="absolute bg-cyan-500/10 text-cyan-400 text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded">Hold...</div>
        </div>
      )}

      <main className="w-full h-full flex flex-col items-center justify-center px-8 relative z-10">
        
        {appState === 'LANDING' && (
          <div className="flex flex-col items-center animate-in fade-in zoom-in duration-700">
            <h1 className="text-8xl font-black mb-4 tracking-tighter neon-text">GESTURE<span className="text-cyan-400">PUZZLE</span></h1>
            <p className="text-gray-500 text-xl mb-16 font-light">Elegance in Motion.</p>
            <div className="grid grid-cols-2 gap-8 w-full max-w-2xl">
              <button 
                onClick={() => transitionTo('MODE_SELECT')}
                className={`group h-32 rounded-[2rem] glass flex flex-col items-center justify-center transition-all border-2 ${confirmTargetRef.current === 'START' ? 'border-cyan-400 scale-105' : 'border-transparent'}`}
              >
                <Play className="w-8 h-8 text-cyan-400 mb-2" />
                <span className="text-xl font-bold">Start Experience</span>
              </button>
              <button 
                onClick={() => transitionTo('HISTORY')}
                className={`group h-32 rounded-[2rem] glass flex flex-col items-center justify-center transition-all border-2 ${confirmTargetRef.current === 'HISTORY' ? 'border-pink-400 scale-105' : 'border-transparent'}`}
              >
                <History className="w-8 h-8 text-pink-400 mb-2" />
                <span className="text-xl font-bold">Game History</span>
              </button>
            </div>
          </div>
        )}

        {appState === 'MODE_SELECT' && (
          <div className="flex flex-col items-center animate-in slide-in-from-bottom duration-500">
            <h2 className="text-5xl font-black mb-16">Choose Mode</h2>
            <div className="grid grid-cols-2 gap-12">
              <div className={`p-12 glass rounded-[3rem] border-2 transition-all flex flex-col items-center ${confirmTargetRef.current === 'CAMERA' ? 'border-cyan-400 bg-cyan-500/5 scale-105' : 'border-transparent'}`}>
                <Camera className="w-16 h-16 text-cyan-400 mb-6" />
                <h3 className="text-3xl font-bold">Lens</h3>
                <p className="text-gray-500 text-sm mt-4">1 Finger to Select</p>
              </div>
              <div className={`p-12 glass rounded-[3rem] border-2 transition-all flex flex-col items-center ${confirmTargetRef.current === 'NATURE' ? 'border-pink-400 bg-pink-500/5 scale-105' : 'border-transparent'}`}>
                <ImageIcon className="w-16 h-16 text-pink-400 mb-6" />
                <h3 className="text-3xl font-bold">Nature</h3>
                <p className="text-gray-500 text-sm mt-4">2 Fingers to Select</p>
              </div>
            </div>
          </div>
        )}

        {appState === 'CAMERA_CAPTURE' && (
          <div className="fixed inset-0 z-10 flex flex-col items-center justify-center animate-in fade-in">
            {/* Viewfinder UI */}
            <div 
              className={`absolute border-4 rounded-lg shadow-[0_0_100px_rgba(34,211,238,0.2)] transition-all ease-out ${resizingHandle ? 'border-cyan-400 scale-[1.02] ring-8 ring-cyan-500/10' : 'border-cyan-400/50'}`}
              style={{
                left: `${viewfinder.x * 100}vw`,
                top: `${viewfinder.y * 100}vh`,
                width: `${viewfinder.size * 100}vh`, 
                height: `${viewfinder.size * 100}vh`,
                transform: 'translate(-50%, -50%)'
              }}
            >
              {['tl', 'tr', 'bl', 'br'].map(h => (
                <div 
                  key={h} 
                  className={`absolute w-8 h-8 bg-cyan-400 rounded-full shadow-lg transition-transform hover:scale-150 ${resizingHandle === h ? 'scale-150 ring-4 ring-cyan-200' : 'scale-100'} ${
                    h === 'tl' ? '-top-4 -left-4' : h === 'tr' ? '-top-4 -right-4' : h === 'bl' ? '-bottom-4 -left-4' : '-bottom-4 -right-4'
                  }`}
                />
              ))}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className={`text-cyan-400 font-bold uppercase tracking-widest text-xs transition-all ${resizingHandle ? 'opacity-100' : 'opacity-20'}`}>
                  {resizingHandle ? 'Resizing...' : 'SQUARE CROP'}
                </div>
              </div>
            </div>

            {/* SNAP TRIGGER ZONE - Outside the box */}
            <div 
              className={`absolute bottom-16 w-80 h-32 glass rounded-[2.5rem] flex flex-col items-center justify-center transition-all border-2 ${confirmTargetRef.current === 'CAPTURE' ? 'border-cyan-400 bg-cyan-500/10 scale-105' : 'border-white/10'}`}
            >
               <Camera className={`w-8 h-8 mb-2 ${confirmTargetRef.current === 'CAPTURE' ? 'text-cyan-400' : 'text-white/40'}`} />
               <div className="text-sm font-bold tracking-widest uppercase">Pinch Here to Snap</div>
               <div className="text-[10px] text-gray-500 mt-1 uppercase font-bold tracking-tighter">Hands will stay out of frame</div>
               {confirmTargetRef.current === 'CAPTURE' && (
                 <div className="absolute inset-0 rounded-[2.5rem] neon-glow animate-pulse"></div>
               )}
            </div>

            <div className="absolute top-24 z-20 glass px-6 py-2 rounded-full flex gap-6">
               <div className="flex items-center gap-2 text-gray-400 text-xs font-bold uppercase tracking-widest">
                 <Maximize className="w-3 h-3" /> Adjust corners
               </div>
            </div>
          </div>
        )}

        {appState === 'GRID_SELECT' && (
          <div className="flex flex-col items-center animate-in zoom-in">
            <h2 className="text-4xl font-bold mb-4">Set Complexity</h2>
            <p className="text-gray-500 mb-16">Hold 2-5 Fingers to Choose</p>
            <div className="grid grid-cols-4 gap-8">
              {[2, 3, 4, 5].map(s => (
                <div key={s} className={`p-8 glass rounded-[2rem] border-2 flex flex-col items-center transition-all ${confirmTargetRef.current === s ? 'border-cyan-400 scale-110 bg-cyan-500/10' : 'border-transparent'}`}>
                  <div className="text-6xl font-black">{s}x{s}</div>
                  <div className="mt-4 text-[10px] font-bold tracking-widest text-gray-500 uppercase">{s*s} Tiles</div>
                </div>
              ))}
            </div>
            <div className="mt-20 glass p-4 rounded-3xl flex items-center gap-6">
               <div className="w-20 h-20 rounded-2xl overflow-hidden border border-white/20">
                 {capturedImage && <img src={capturedImage} className="w-full h-full object-cover" />}
               </div>
               <div>
                  <div className="font-bold text-lg">Detected: {gesture?.fingersUp || 0} Fingers</div>
                  <div className="text-xs text-cyan-400 uppercase tracking-widest font-bold">Stable Detection Required</div>
               </div>
            </div>
          </div>
        )}

        {appState === 'PLAYING' && capturedImage && (
          <div className="relative w-full h-full flex flex-col items-center justify-center animate-in fade-in">
            <div className="absolute top-10 glass px-8 py-3 rounded-full flex items-center gap-8">
               <div className="text-3xl font-mono text-cyan-400">{formatTime(timer)}</div>
               <div className="text-xs font-bold uppercase tracking-widest text-gray-500">{mode} • {gridSize}x{gridSize}</div>
            </div>
            <PuzzleBoard 
              image={capturedImage}
              gridSize={gridSize}
              gesture={gesture}
              onComplete={onGameComplete}
            />
            {gameResult && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-xl">
                 <div className="p-16 glass rounded-[4rem] text-center max-w-lg border-t border-white/20">
                    <div className="w-24 h-24 bg-cyan-500/20 rounded-full flex items-center justify-center mx-auto mb-10"><Check className="w-12 h-12 text-cyan-400" /></div>
                    <h2 className="text-5xl font-black mb-4">COMPLETED!</h2>
                    <div className="grid grid-cols-2 gap-4 mb-12">
                      <div className="bg-white/5 p-6 rounded-3xl">
                        <div className="text-xs text-gray-500 mb-1">TIME</div>
                        <div className="text-3xl font-bold">{formatTime(timer)}</div>
                      </div>
                      <div className="bg-white/5 p-6 rounded-3xl">
                        <div className="text-xs text-gray-500 mb-1">SIZE</div>
                        <div className="text-3xl font-bold">{gridSize}x{gridSize}</div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-4">
                      <button onClick={saveToHistoryAndGo} className="w-full py-5 bg-white text-black font-black rounded-3xl hover:bg-cyan-400 transition-colors">SAVE ACHIEVEMENT</button>
                      <button onClick={() => transitionTo('LANDING')} className="w-full py-5 glass font-black rounded-3xl">MENU</button>
                    </div>
                 </div>
              </div>
            )}
          </div>
        )}

        {appState === 'HISTORY' && (
          <div className="w-full max-w-5xl h-[70vh] flex flex-col animate-in slide-in-from-top">
            <div className="flex items-center justify-between mb-10">
              <h2 className="text-5xl font-black">History</h2>
              <button onClick={() => transitionTo('LANDING')} className="glass px-8 py-2 rounded-full font-bold">Back</button>
            </div>
            <div className="flex-1 overflow-y-auto pr-4 custom-scrollbar space-y-4">
              {history.length === 0 ? <p className="text-center text-gray-500 mt-20">No achievements yet.</p> : history.map(h => (
                <div key={h.id} className="glass p-6 rounded-[2rem] flex items-center gap-8 group">
                  <div className="w-24 h-24 rounded-2xl overflow-hidden border border-white/10"><img src={h.thumbnail} className="w-full h-full object-cover" /></div>
                  <div className="flex-1">
                    <div className="text-xs text-gray-500 mb-1">{new Date(h.timestamp).toLocaleDateString()} • {h.mode}</div>
                    <div className="text-2xl font-bold">{h.gridSize}x{h.gridSize} Sliced</div>
                    <div className="text-cyan-400 font-mono">{formatTime(h.timeTaken)}</div>
                  </div>
                  <button onClick={() => deleteHistoryItem(h.id)} className="w-12 h-12 flex items-center justify-center rounded-2xl bg-red-500/10 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 className="w-6 h-6" /></button>
                </div>
              ))}
            </div>
          </div>
        )}

        {appState === 'CONFIRM_QUIT' && (
          <div className="fixed inset-0 z-[300] bg-black/80 flex items-center justify-center animate-in fade-in">
             <div className="p-16 glass rounded-[3rem] text-center border-2 border-red-500/20 max-w-sm">
                <h3 className="text-3xl font-black mb-8">Quit Game?</h3>
                <div className="grid grid-cols-2 gap-4">
                   <div className={`p-8 glass rounded-[2rem] border-2 transition-all ${confirmTargetRef.current === 'QUIT' ? 'border-red-500 bg-red-500/10 scale-105' : 'border-transparent'}`}>
                      <X className="mx-auto mb-2 text-red-500" />
                      <div className="text-sm font-bold">YES</div>
                   </div>
                   <div className={`p-8 glass rounded-[2rem] border-2 transition-all ${confirmTargetRef.current === 'CANCEL' ? 'border-cyan-500 bg-cyan-500/10 scale-105' : 'border-transparent'}`}>
                      <Check className="mx-auto mb-2 text-cyan-500" />
                      <div className="text-sm font-bold">NO</div>
                   </div>
                </div>
                <p className="mt-8 text-xs text-gray-500 uppercase tracking-widest font-bold">Pinch to Confirm Choice</p>
             </div>
          </div>
        )}

      </main>

      <MusicPlayer />

      {gesture && (
        <div 
          className="fixed pointer-events-none z-[1100] transition-transform duration-75 ease-out flex items-center justify-center"
          style={{ left: `${gesture.cursor.x * 100}vw`, top: `${gesture.cursor.y * 100}vh`, transform: 'translate(-50%, -50%)' }}
        >
          <div className={`absolute w-12 h-12 rounded-full border-2 border-white/20 ${gesture.isPinching ? 'scale-75 border-cyan-400' : 'scale-100'} transition-all`}></div>
          <div className={`w-3 h-3 rounded-full ${gesture.isPinching ? 'bg-cyan-400 scale-150 shadow-[0_0_20px_#22d3ee]' : 'bg-white shadow-[0_0_10px_white]'} transition-all`}></div>
        </div>
      )}
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 10px; }
      `}</style>
    </div>
  );
};

export default App;