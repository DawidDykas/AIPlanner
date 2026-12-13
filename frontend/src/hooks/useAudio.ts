/**
 * useAudio hook - manages microphone recording from the browser.
 *
 * Each audio chunk is recorded as a complete, standalone segment via
 * {@link ChunkRecorder}, so Whisper receives decodable files and no audio is
 * lost when recording stops. The AudioContext is always closed on stop/unmount.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { ChunkRecorder } from "@/lib/chunkRecorder";

export type RecordingState = "idle" | "recording" | "paused" | "error";

export type AudioErrorCode =
  | "insecure-context"
  | "unsupported"
  | "permission-denied"
  | "no-device"
  | "unknown";

function classifyAudioError(err: unknown): AudioErrorCode {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "insecure-context";
  }
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "permission-denied";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "no-device";
  }
  return "unknown";
}

export interface UseAudioOptions {
  /** Audio chunk duration in milliseconds (default: 10000) */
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
  /** Start recording; resolves false when the microphone is unavailable */
  start: () => Promise<boolean>;
  /** Stop recording; the optional callback fires once the final chunk is sent. */
  stop: (onStopped?: () => void) => void;
  /** Pause/resume recording */
  togglePause: () => void;
  /** Current audio level (0.0 - 1.0) for visualization */
  audioLevel: number;
  /** Total recording duration in seconds */
  duration: number;
  /** Error message if state is 'error' */
  error: string | null;
  /** Machine-readable reason for the error */
  errorCode: AudioErrorCode | null;
}

const DEFAULT_MIME_TYPE = "audio/webm;codecs=opus";

export function useAudio(options: UseAudioOptions): UseAudioReturn {
  const { chunkDuration = 10000, mimeType = DEFAULT_MIME_TYPE, onChunk, onError } = options;

  const [state, setState] = useState<RecordingState>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<AudioErrorCode | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunkRecorderRef = useRef<ChunkRecorder | null>(null);
  const startTimeRef = useRef(0);
  const mountedRef = useRef(true);
  // Number of chunk sends still in flight (FileReader -> WebSocket).
  const pendingSendsRef = useRef(0);
  // Set while stopping; runs once every in-flight send has been delivered.
  const stopCallbackRef = useRef<(() => void) | null>(null);

  // Keep callbacks stable without forcing consumers to memoize them.
  const onChunkRef = useRef(onChunk);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onChunkRef.current = onChunk;
  }, [onChunk]);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const monitorAudioLevel = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser || !mountedRef.current) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(dataArray);

    let sum = 0;
    for (let i = 0; i < dataArray.length; i += 1) {
      sum += (dataArray[i] ?? 0) / 255;
    }
    const rms = sum / dataArray.length;
    setAudioLevel(Math.min(1, rms * 2));

    animationFrameRef.current = requestAnimationFrame(monitorAudioLevel);
  }, []);

  const maybeFinishStop = useCallback(() => {
    if (pendingSendsRef.current > 0 || !stopCallbackRef.current) return;
    const callback = stopCallbackRef.current;
    stopCallbackRef.current = null;
    callback();
  }, []);

  const sendChunk = useCallback(
    (blob: Blob, timestamp: number) => {
      pendingSendsRef.current += 1;
      const reader = new FileReader();
      reader.onloadend = () => {
        try {
          if (!mountedRef.current) return;
          const result = reader.result;
          if (typeof result !== "string") return;
          const base64 = result.split(",")[1] ?? "";
          if (base64) {
            onChunkRef.current(base64, timestamp);
          }
        } finally {
          pendingSendsRef.current = Math.max(0, pendingSendsRef.current - 1);
          maybeFinishStop();
        }
      };
      reader.readAsDataURL(blob);
    },
    [maybeFinishStop]
  );

  const cleanup = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (durationTimerRef.current !== null) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (chunkRecorderRef.current) {
      chunkRecorderRef.current.stop();
      chunkRecorderRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  const start = useCallback(async () => {
    try {
      setError(null);
      setErrorCode(null);
      cleanup();

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        const code: AudioErrorCode =
          typeof window !== "undefined" && !window.isSecureContext
            ? "insecure-context"
            : "unsupported";
        setErrorCode(code);
        setError("Microphone API is unavailable");
        setState("error");
        onErrorRef.current?.(new Error("Microphone API is unavailable"));
        return false;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
        },
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      streamRef.current = stream;

      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      void audioContext.resume();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const chunkRecorder = new ChunkRecorder({
        createRecorder: () => new MediaRecorder(stream, { mimeType }),
        chunkDurationMs: chunkDuration,
        mimeType,
        now: () => Date.now(),
        onChunk: sendChunk,
      });
      chunkRecorderRef.current = chunkRecorder;

      startTimeRef.current = Date.now();
      chunkRecorder.start();
      setState("recording");
      monitorAudioLevel();

      durationTimerRef.current = setInterval(() => {
        if (mountedRef.current) {
          setDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }
      }, 1000);
      return true;
    } catch (err) {
      const recordingError =
        err instanceof Error ? err : new Error("Failed to start recording");
      setErrorCode(classifyAudioError(err));
      setError(recordingError.message);
      setState("error");
      cleanup();
      onErrorRef.current?.(recordingError);
      return false;
    }
  }, [chunkDuration, cleanup, mimeType, monitorAudioLevel, sendChunk]);

  const stop = useCallback(
    (onStopped?: () => void) => {
      const chunkRecorder = chunkRecorderRef.current;
      chunkRecorderRef.current = null;
      // Hold the session open until the final chunk's FileReader has actually
      // delivered the audio_chunk over the WebSocket.
      stopCallbackRef.current = onStopped ?? null;
      if (chunkRecorder) {
        chunkRecorder.stop(maybeFinishStop);
      } else {
        maybeFinishStop();
      }
      cleanup();
      setState("idle");
      setAudioLevel(0);
      setDuration(0);
    },
    [cleanup, maybeFinishStop]
  );

  const togglePause = useCallback(() => {
    const chunkRecorder = chunkRecorderRef.current;
    if (!chunkRecorder) return;

    if (state === "recording") {
      chunkRecorder.pause();
      setState("paused");
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    } else if (state === "paused") {
      chunkRecorder.resume();
      setState("recording");
      monitorAudioLevel();
    }
  }, [state, monitorAudioLevel]);

  // Cleanup on unmount.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanup();
    };
  }, [cleanup]);

  return {
    state,
    start,
    stop,
    togglePause,
    audioLevel,
    duration,
    error,
    errorCode,
  };
}
