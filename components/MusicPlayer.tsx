
import React, { useState, useEffect, useRef } from 'react';
import { MUSIC_TRACKS } from '../constants';
import { Play, Pause, SkipBack, SkipForward, Volume2, Music } from 'lucide-react';

const MusicPlayer: React.FC = () => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [volume, setVolume] = useState(0.4);
  const audioRef = useRef<HTMLAudioElement>(null);
  const currentTrack = MUSIC_TRACKS[currentTrackIndex];

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const togglePlay = () => {
    if (isPlaying) {
      audioRef.current?.pause();
    } else {
      audioRef.current?.play().catch(e => console.log('Audio wait for user interaction'));
    }
    setIsPlaying(!isPlaying);
  };

  const skip = (direction: number) => {
    let next = currentTrackIndex + direction;
    if (next < 0) next = MUSIC_TRACKS.length - 1;
    if (next >= MUSIC_TRACKS.length) next = 0;
    setCurrentTrackIndex(next);
    setIsPlaying(true);
    // Use timeout to ensure state update happened
    setTimeout(() => audioRef.current?.play(), 100);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-right duration-700">
      <div className="glass p-3 rounded-2xl flex items-center gap-4 border border-white/10 group hover:border-cyan-500/20 transition-all">
        <div className="w-10 h-10 bg-cyan-500/10 rounded-xl flex items-center justify-center relative overflow-hidden">
           {isPlaying && (
             <div className="absolute bottom-1 flex gap-0.5 items-end h-4">
               {[1, 2, 3, 4].map(i => (
                 <div key={i} className={`w-0.5 bg-cyan-400 animate-pulse`} style={{ height: `${Math.random() * 100}%`, animationDelay: `${i * 0.1}s` }}></div>
               ))}
             </div>
           )}
           <Music className={`w-5 h-5 text-cyan-400 ${isPlaying ? 'animate-bounce' : 'opacity-40'}`} />
        </div>

        <div className="flex flex-col min-w-[120px]">
           <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-0.5">Now Playing</div>
           <div className="text-sm font-bold truncate max-w-[150px] animate-in fade-in transition-all" key={currentTrack.name}>{currentTrack.name}</div>
        </div>

        <div className="flex items-center gap-1">
          <button onClick={() => skip(-1)} className="p-1.5 hover:bg-white/10 rounded-lg transition-colors text-gray-400 hover:text-white">
            <SkipBack className="w-4 h-4" />
          </button>
          <button onClick={togglePlay} className="p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-all hover:scale-105 active:scale-95">
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-white" />}
          </button>
          <button onClick={() => skip(1)} className="p-1.5 hover:bg-white/10 rounded-lg transition-colors text-gray-400 hover:text-white">
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="h-8 w-[1px] bg-white/10 mx-1 hidden md:block"></div>

        <div className="items-center gap-3 px-2 hidden md:flex">
          <Volume2 className="w-4 h-4 text-gray-500" />
          <input 
            type="range" 
            min="0" max="1" step="0.01" 
            value={volume} 
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-20 h-1 bg-white/10 rounded-full appearance-none cursor-pointer accent-cyan-400"
          />
        </div>
      </div>
      
      <audio 
        ref={audioRef} 
        src={currentTrack.url} 
        loop 
        onEnded={() => skip(1)}
      />
    </div>
  );
};

export default MusicPlayer;
