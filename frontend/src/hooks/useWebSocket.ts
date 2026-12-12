/**
 * useWebSocket hook - manages WebSocket connection to the AI Planner backend.
 *
 * Handles:
 * - Automatic reconnection with exponential backoff
 * - Message routing by type
 * - Typed message handlers
 * - Connection state management
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  WSClientMessage,
  WSServerMessage,
  WSTranscript,
  WSTaskUpdate,
  WSAnalysisProgress,
  WSError,
  WSStatus,
} from "@/types";

// ===== Types =====

export type WSConnectionState = "connecting" | "connected" | "disconnected" | "error";

export interface UseWebSocketOptions {
  /** WebSocket server URL (defaults to ws://localhost:8000/ws) */
  url?: string;
  /** Auto-reconnect on disconnect (default: true) */
  autoReconnect?: boolean;
  /** Maximum reconnection attempts (default: 10) */
  maxRetries?: number;
  /** Callback when transcript is received */
  onTranscript?: (msg: WSTranscript) => void;
  /** Callback when a task update is received */
  onTaskUpdate?: (msg: WSTaskUpdate) => void;
  /** Callback when analysis progress is received */
  onAnalysisProgress?: (msg: WSAnalysisProgress) => void;
  /** Callback when an error is received */
  onError?: (msg: WSError) => void;
  /** Callback when status is received */
  onStatus?: (msg: WSStatus) => void;
  /** Callback when connection state changes */
  onStateChange?: (state: WSConnectionState) => void;
}

export interface UseWebSocketReturn {
  /** Current connection state */
  state: WSConnectionState;
  /** Send a message to the server */
  send: (message: WSClientMessage) => void;
  /** Manually connect/reconnect */
  connect: () => void;
  /** Manually disconnect */
  disconnect: () => void;
  /** Number of reconnection attempts */
  retryCount: number;
  /** Last received transcript */
  lastTranscript: WSTranscript | null;
  /** Last received task update */
  lastTaskUpdate: WSTaskUpdate | null;
  /** Last received analysis progress */
  lastProgress: WSAnalysisProgress | null;
  /** Last received error */
  lastError: WSError | null;
  /** Current session status */
  status: WSStatus | null;
}

const DEFAULT_URL = "ws://localhost:8000/ws";
const RECONNECT_BASE_DELAY = 1000;
const RECONNECT_MAX_DELAY = 30000;

export function useWebSocket(
  options: UseWebSocketOptions = {}
): UseWebSocketReturn {
  const {
    url = DEFAULT_URL,
    autoReconnect = true,
    maxRetries = 10,
    onTranscript,
    onTaskUpdate,
    onAnalysisProgress,
    onError,
    onStatus,
    onStateChange,
  } = options;

  const [state, setState] = useState<WSConnectionState>("disconnected");
  const [retryCount, setRetryCount] = useState(0);
  const [lastTranscript, setLastTranscript] = useState<WSTranscript | null>(null);
  const [lastTaskUpdate, setLastTaskUpdate] = useState<WSTaskUpdate | null>(null);
  const [lastProgress, setLastProgress] = useState<WSAnalysisProgress | null>(null);
  const [lastError, setLastError] = useState<WSError | null>(null);
  const [status, setStatus] = useState<WSStatus | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  // Source of truth for backoff; state mirrors it for the UI but must not be a
  // dependency of `connect`, otherwise every retry rebuilds the callback.
  const retryCountRef = useRef(0);

  // Stable callback refs
  const onTranscriptRef = useRef(onTranscript);
  const onTaskUpdateRef = useRef(onTaskUpdate);
  const onAnalysisProgressRef = useRef(onAnalysisProgress);
  const onErrorRef = useRef(onError);
  const onStatusRef = useRef(onStatus);
  const onStateChangeRef = useRef(onStateChange);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);
  useEffect(() => {
    onTaskUpdateRef.current = onTaskUpdate;
  }, [onTaskUpdate]);
  useEffect(() => {
    onAnalysisProgressRef.current = onAnalysisProgress;
  }, [onAnalysisProgress]);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);
  useEffect(() => {
    onStatusRef.current = onStatus;
  }, [onStatus]);
  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  const updateState = useCallback(
    (newState: WSConnectionState) => {
      if (!mountedRef.current) return;
      setState(newState);
      onStateChangeRef.current?.(newState);
    },
    []
  );

  const handleMessage = useCallback((event: MessageEvent) => {
    if (!mountedRef.current) return;

    try {
      const msg = JSON.parse(event.data) as WSServerMessage;

      switch (msg.type) {
        case "transcript":
          setLastTranscript(msg);
          onTranscriptRef.current?.(msg);
          break;
        case "task_update":
          setLastTaskUpdate(msg);
          onTaskUpdateRef.current?.(msg);
          break;
        case "analysis_progress":
          setLastProgress(msg);
          onAnalysisProgressRef.current?.(msg);
          break;
        case "error":
          setLastError(msg);
          onErrorRef.current?.(msg);
          break;
        case "status":
          setStatus(msg);
          onStatusRef.current?.(msg);
          break;
        case "pong":
          // Keepalive response - no action needed
          break;
      }
    } catch {
      console.error("Failed to parse WebSocket message");
    }
  }, []);

  const connect = useCallback(() => {
    // Clean up existing connection
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    updateState("connecting");

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) return;
        updateState("connected");
        retryCountRef.current = 0;
        setRetryCount(0);
        console.log("WebSocket connected");
      };

      ws.onmessage = handleMessage;

      ws.onclose = (event) => {
        if (!mountedRef.current) return;
        wsRef.current = null;

        if (event.wasClean) {
          updateState("disconnected");
        } else {
          updateState("error");

          // Auto-reconnect with exponential backoff
          if (autoReconnect && retryCountRef.current < maxRetries) {
            const attempt = retryCountRef.current;
            const delay = Math.min(
              RECONNECT_BASE_DELAY * Math.pow(2, attempt),
              RECONNECT_MAX_DELAY
            );
            retryCountRef.current += 1;
            setRetryCount(retryCountRef.current);
            console.log(
              `Reconnecting in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`
            );
            retryTimeoutRef.current = setTimeout(() => {
              if (mountedRef.current) {
                connect();
              }
            }, delay);
          }
        }
      };

      ws.onerror = () => {
        if (!mountedRef.current) return;
        updateState("error");
      };
    } catch {
      updateState("error");
    }
  }, [url, autoReconnect, maxRetries, handleMessage, updateState]);

  const disconnect = useCallback(() => {
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
    retryCountRef.current = 0;
    setRetryCount(0);
    if (wsRef.current) {
      wsRef.current.close(1000, "Client disconnect");
      wsRef.current = null;
    }
    updateState("disconnected");
  }, [updateState]);

  const send = useCallback((message: WSClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    } else {
      console.warn("Cannot send message: WebSocket is not connected");
    }
  }, []);

  // Connect on mount and clean up on unmount. `connect` is stable (it no
  // longer depends on retry state), so this runs exactly once per mount.
  useEffect(() => {
    mountedRef.current = true;
    connect();
    return () => {
      mountedRef.current = false;
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  return {
    state,
    send,
    connect,
    disconnect,
    retryCount,
    lastTranscript,
    lastTaskUpdate,
    lastProgress,
    lastError,
    status,
  };
}
