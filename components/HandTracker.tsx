
import React, { useEffect, useRef, useCallback } from 'react';
import { GestureData, Point, AppState } from '../types';
import { PINCH_THRESHOLD } from '../constants';

interface HandTrackerProps {
  onGestureUpdate: (data: GestureData | null) => void;
  appState: AppState;
}

const MOVING_AVG_WINDOW = 5;

const HandTracker: React.FC<HandTrackerProps> = ({ onGestureUpdate, appState }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const handsRef = useRef<any>(null);
  const cameraRef = useRef<any>(null);
  
  // Smoothing refs
  const cursorHistoryRef = useRef<Point[]>([]);
  const fingersHistoryRef = useRef<number[]>([]);
  const smoothedCursorRef = useRef<Point>({ x: 0.5, y: 0.5 });

  const onResults = useCallback((results: any) => {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      // Always pick the first hand (dominant for 1-hand interaction)
      const landmarks = results.multiHandLandmarks[0];
      
      const indexTip = landmarks[8];
      const thumbTip = landmarks[4];
      
      const distance = Math.sqrt(
        Math.pow(indexTip.x - thumbTip.x, 2) + 
        Math.pow(indexTip.y - thumbTip.y, 2)
      );

      // Raw target (mirroring X for natural feel)
      const targetX = 1 - indexTip.x;
      const targetY = indexTip.y;

      // Update Moving Average
      cursorHistoryRef.current.push({ x: targetX, y: targetY });
      if (cursorHistoryRef.current.length > MOVING_AVG_WINDOW) cursorHistoryRef.current.shift();

      const avgX = cursorHistoryRef.current.reduce((a, b) => a + b.x, 0) / cursorHistoryRef.current.length;
      const avgY = cursorHistoryRef.current.reduce((a, b) => a + b.y, 0) / cursorHistoryRef.current.length;

      smoothedCursorRef.current = { x: avgX, y: avgY };

      // Finger Counting with Noise Filter
      const tips = [8, 12, 16, 20];
      const joints = [6, 10, 14, 18];
      let currentFingers = 0;
      tips.forEach((t, i) => {
        if (landmarks[t].y < landmarks[joints[i]].y - 0.04) currentFingers++;
      });
      // Thumb check
      if (Math.abs(landmarks[4].x - landmarks[2].x) > 0.08) currentFingers++;

      fingersHistoryRef.current.push(currentFingers);
      if (fingersHistoryRef.current.length > 10) fingersHistoryRef.current.shift();
      
      // Mode of finger count to stop jitter
      const counts: any = {};
      fingersHistoryRef.current.forEach(v => counts[v] = (counts[v] || 0) + 1);
      const stableFingers = parseInt(Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b));

      onGestureUpdate({
        cursor: smoothedCursorRef.current,
        isPinching: distance < PINCH_THRESHOLD,
        pinchStrength: 1 - Math.min(distance / PINCH_THRESHOLD, 1),
        fingersUp: stableFingers,
        rawLandmarks: landmarks
      });
    } else {
      onGestureUpdate(null);
      cursorHistoryRef.current = [];
      fingersHistoryRef.current = [];
    }
  }, [onGestureUpdate]);

  useEffect(() => {
    if (typeof (window as any).Hands === 'undefined') return;

    const hands = new (window as any).Hands({
      locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.7,
      minTrackingConfidence: 0.7
    });

    hands.onResults(onResults);
    handsRef.current = hands;

    if (videoRef.current) {
      const camera = new (window as any).Camera(videoRef.current, {
        onFrame: async () => {
          await hands.send({ image: videoRef.current! });
        },
        width: 1280,
        height: 720
      });
      camera.start();
      cameraRef.current = camera;
    }

    return () => {
      cameraRef.current?.stop();
      handsRef.current?.close();
    };
  }, [onResults]);

  const isCaptureMode = appState === 'CAMERA_CAPTURE';
  const isPlaying = appState === 'PLAYING';

  return (
    <div className={`fixed inset-0 pointer-events-none z-0 transition-opacity duration-1000`}>
      {/* Background Cam Feed */}
      <video 
        ref={videoRef} 
        className={`w-full h-full object-cover transform scale-x-[-1] transition-all duration-700`}
        style={{
          opacity: isCaptureMode ? 1.0 : (isPlaying ? 0.15 : 0.3),
          filter: `brightness(1.3) contrast(1.1) saturate(1.2) ${!isCaptureMode ? 'blur(2px)' : 'blur(0px)'}`,
        }}
        playsInline muted
      />
      
      {/* Dark vignette to improve UI legibility */}
      <div 
        className="absolute inset-0 bg-gradient-to-b from-[#0a0a0c]/60 via-[#0a0a0c]/40 to-[#0a0a0c]/80 pointer-events-none transition-opacity duration-700"
        style={{ opacity: isCaptureMode ? 0.2 : 0.8 }}
      />
      
      {/* Accent Light (Top-Left glow) */}
      <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_0%_0%,rgba(34,211,238,0.1)_0%,transparent_50%)] pointer-events-none" />
    </div>
  );
};

export default HandTracker;
