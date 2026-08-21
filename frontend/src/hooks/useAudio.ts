/**
 * useAudio hook - manages audio recording from the microphone.
 *
 * Uses the MediaRecorder API to capture audio chunks
 * and provides base64-encoded data for WebSocket streaming.
 *
 * Features:
 * - Configurable chunk duration
 * - Automatic chunk splitting
 * - Audio level monitoring
 * - Start/stop/pause controls
 */

import { useCallback, useEffect, useRef, useState } from "react";

// ===== Types =====

export type RecordingState = "idle" | "recording" | "paused" | "error";

export interface UseAudioOptions {
  /** Audio chunk duration in milliseconds (default: 5000) */
  chunkDuration?: number;
  /** MIME type for recording (default: audio/webm;codecs=opus) */
  mimeType?: string;
  /** Callback fired when an audio chunk is ready */
  onChunk: (base64Data: string, timestamp: number) => void;
  /** Callback fired on recording errors */
  onError?: (error: Error) => void;
}

export interface UseAudioReturn {
  /** Current recording state */
  state: RecordingState;
  /** Start recording */
  start: () => Promise<void>;
  /** Stop recording */
  stop: () => void;
  /** Pause/resume recording */
  togglePause: () => void;
  /** Current audio level (0.0 - 1.0) for visualization */
  audioLevel: number;
  /** Total recording duration in seconds */
  duration: number;
  /** Error message if state is 'error' */
  error: string | null;
}

const DEFAULT_MIME_TYPE = "audio/webm;codecs=opus";

export function useAudio(options: UseAudioOptions): UseAudioReturn {
  const { chunkDuration = 5000, mimeType = DEFAULT_MIME_TYPE, onChunk, onError } =
    options;

  const [state, setState] = useState<RecordingState>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chunkTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const mountedRef = useRef(true);

  // Audio level monitoring
  const monitorAudioLevel = useCallback(() => {
    if (!analyserRef.current || !mountedRef.current) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(dataArray);

    // Calculate RMS level
    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
      sum += (dataArray[i] ?? 0) / 255;
    }
    const rms = sum / dataArray.length;
    setAudioLevel(Math.min(1, rms * 2));

    animationFrameRef.current = requestAnimationFrame(monitorAudioLevel);
  }, []);

  const cleanupRecording = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (chunkTimerRef.current) {
      clearInterval(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    analyserRef.current = null;
    chunksRef.current = [];
  }, []);

  const processChunk = useCallback(
    (chunks: Blob[]) => {
      if (chunks.length === 0) return;

      const blob = new Blob(chunks, { type: mimeType });
      const timestamp = (Date.now() - startTimeRef.current) / 1000;

      // Convert to base64
      const reader = new FileReader();
      reader.onloadend = () => {
        if (!mountedRef.current) return;
        const result = reader.result;
        if (typeof result === "string") {
          // Remove data URL prefix (data:audio/webm;codecs=opus;base64,)
          const base64 = result.split(",")[1] ?? "";
          if (base64) {
            onChunk(base64, timestamp);
          }
        }
      };
      reader.readAsDataURL(blob);
    },
    [mimeType, onChunk]
  );

  const start = useCallback(async () => {
    try {
      setError(null);
      chunksRef.current = [];

      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
        },
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      // Set up audio analyser for level monitoring
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Set up MediaRecorder
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        processChunk(chunksRef.current);
        chunksRef.current = [];
      };

      recorder.onerror = (event) => {
        const error = new Error(
          `MediaRecorder error: ${(event as ErrorEvent).message || "Unknown error"}`
        );
        setError(error.message);
        setState("error");
        cleanupRecording();
        onError?.(error);
      };

      // Start recording
      recorder.start(chunkDuration);
      startTimeRef.current = Date.now();
      setState("recording");

      // Start audio level monitoring
      monitorAudioLevel();

      // Set up chunk timer
      chunkTimerRef.current = setInterval(() => {
        if (
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state === "recording"
        ) {
          mediaRecorderRef.current.requestData();
          // Process accumulated chunks
          processChunk(chunksRef.current);
          chunksRef.current = [];
        }
      }, chunkDuration);

      // Set up duration timer
      durationTimerRef.current = setInterval(() => {
        if (mountedRef.current) {
          setDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }
      }, 1000);
    } catch (err) {
      const error =
        err instanceof Error ? err : new Error("Failed to start recording");
      setError(error.message);
      setState("error");
      cleanupRecording();
      onError?.(error);
    }
  }, [
    chunkDuration,
    mimeType,
    onChunk,
    onError,
    processChunk,
    monitorAudioLevel,
    cleanupRecording,
  ]);

  const stop = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    cleanupRecording();
    setState("idle");
    setAudioLevel(0);
    setDuration(0);
  }, [cleanupRecording]);

  const togglePause = useCallback(() => {
    if (!mediaRecorderRef.current) return;

    if (state === "recording") {
      mediaRecorderRef.current.pause();
      setState("paused");
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    } else if (state === "paused") {
      mediaRecorderRef.current.resume();
      setState("recording");
      monitorAudioLevel();
    }
  }, [state, monitorAudioLevel]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupRecording();
    };
  }, [cleanupRecording]);

  return {
    state,
    start,
    stop,
    togglePause,
    audioLevel,
    duration,
    error,
  };
}
