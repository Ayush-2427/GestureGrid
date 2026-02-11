import React, { useEffect, useRef, useCallback } from "react";
import { Hands } from "@mediapipe/hands";
import { Camera } from "@mediapipe/camera_utils";
import { GestureData, Point, AppState } from "../types";
import { PINCH_THRESHOLD } from "../constants";

interface HandTrackerProps {
  onGestureUpdate: (data: GestureData | null) => void;
  appState: AppState;
}

const MOVING_AVG_WINDOW = 5;

const HandTracker: React.FC<HandTrackerProps> = ({
  onGestureUpdate,
  appState,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const handsRef = useRef<Hands | null>(null);
  const cameraRef = useRef<Camera | null>(null);

  const cursorHistoryRef = useRef<Point[]>([]);
  const fingersHistoryRef = useRef<number[]>([]);

  const onResults = useCallback(
    (results: any) => {
      if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
        onGestureUpdate(null);
        cursorHistoryRef.current = [];
        fingersHistoryRef.current = [];
        return;
      }

      const landmarks = results.multiHandLandmarks[0];

      const indexTip = landmarks[8];
      const thumbTip = landmarks[4];

      const distance = Math.hypot(
        indexTip.x - thumbTip.x,
        indexTip.y - thumbTip.y
      );

      const targetX = 1 - indexTip.x;
      const targetY = indexTip.y;

      // --- Cursor smoothing ---
      cursorHistoryRef.current.push({ x: targetX, y: targetY });
      if (cursorHistoryRef.current.length > MOVING_AVG_WINDOW)
        cursorHistoryRef.current.shift();

      const avgX =
        cursorHistoryRef.current.reduce((sum, p) => sum + p.x, 0) /
        cursorHistoryRef.current.length;

      const avgY =
        cursorHistoryRef.current.reduce((sum, p) => sum + p.y, 0) /
        cursorHistoryRef.current.length;

      // --- Finger counting ---
      const tips = [8, 12, 16, 20];
      const joints = [6, 10, 14, 18];
      let fingerCount = 0;

      tips.forEach((tip, i) => {
        if (landmarks[tip].y < landmarks[joints[i]].y - 0.04) {
          fingerCount++;
        }
      });

      if (Math.abs(landmarks[4].x - landmarks[2].x) > 0.08) {
        fingerCount++;
      }

      fingersHistoryRef.current.push(fingerCount);
      if (fingersHistoryRef.current.length > 10)
        fingersHistoryRef.current.shift();

      const counts: Record<number, number> = {};
      fingersHistoryRef.current.forEach(
        (v) => (counts[v] = (counts[v] || 0) + 1)
      );

      const stableFingers = Number(
        Object.keys(counts).reduce((a, b) =>
          counts[Number(a)] > counts[Number(b)] ? a : b
        )
      );

      onGestureUpdate({
        cursor: { x: avgX, y: avgY },
        isPinching: distance < PINCH_THRESHOLD,
        pinchStrength: 1 - Math.min(distance / PINCH_THRESHOLD, 1),
        fingersUp: stableFingers,
        rawLandmarks: landmarks,
      });
    },
    [onGestureUpdate]
  );

  useEffect(() => {
    if (!videoRef.current) return;

    let mounted = true;

    const init = async () => {
      try {
        const hands = new Hands({
          locateFile: (file) =>
            `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.7,
          minTrackingConfidence: 0.7,
        });

        hands.onResults(onResults);
        handsRef.current = hands;

        const camera = new Camera(videoRef.current!, {
          onFrame: async () => {
            if (!mounted) return;
            if (handsRef.current && videoRef.current) {
              await handsRef.current.send({
                image: videoRef.current,
              });
            }
          },
          width: 1280,
          height: 720,
        });

        cameraRef.current = camera;
        await camera.start();

        console.log("✅ MediaPipe Camera Started");
      } catch (err) {
        console.error("❌ MediaPipe Initialization Failed:", err);
      }
    };

    init();

    return () => {
      mounted = false;
      cameraRef.current?.stop();
      handsRef.current?.close();
    };
  }, [onResults]);

  const isCaptureMode = appState === "CAMERA_CAPTURE";
  const isPlaying = appState === "PLAYING";

  return (
    <div className="fixed inset-0 pointer-events-none z-0">
      <video
        ref={videoRef}
        className="w-full h-full object-cover scale-x-[-1]"
        playsInline
        muted
        autoPlay
      />

      <div
        className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/80"
        style={{ opacity: isCaptureMode ? 0.2 : 0.8 }}
      />
    </div>
  );
};

export default HandTracker;
