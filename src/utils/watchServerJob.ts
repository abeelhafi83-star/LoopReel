export interface WatchServerJobOptions<T> {
  streamUrl?: string;
  statusUrl: string;
  isCompleted: (data: T) => boolean;
  isFailed: (data: T) => boolean;
  getErrorMessage: (data: T) => string;
  onUpdate: (data: T) => void;
  onReconnecting?: (message: string) => void;
  signal?: AbortSignal;
  pollIntervalMs?: number;
  staleStreamMs?: number;
  maxSseReconnects?: number;
  maxConsecutivePollFailures?: number;
  maxTotalWaitMs?: number;
  /** Optional injection hooks for deterministic unit/stream-drop testing */
  createEventSource?: (url: string) => EventSource;
  fetchImpl?: typeof fetch;
}

/**
 * Watches a long-running server render or Autopilot job via SSE with automatic
 * polling fallback, staleness watchdog, and SSE reconnect backoff.
 *
 * Crucially, if the SSE progress stream drops (e.g. reverse-proxy timeout at 89-91%
 * during heavy FFmpeg encoding), this watcher NEVER aborts the job: it immediately
 * polls `statusUrl` until the server reports terminal Completed or Failed state.
 */
export function watchServerJob<T>(options: WatchServerJobOptions<T>): Promise<T> {
  const {
    streamUrl,
    statusUrl,
    isCompleted,
    isFailed,
    getErrorMessage,
    onUpdate,
    onReconnecting,
    signal,
    pollIntervalMs = 2000,
    staleStreamMs = 15000,
    maxSseReconnects = 3,
    maxConsecutivePollFailures = 20,
    maxTotalWaitMs = 420_000,
    createEventSource,
    fetchImpl = fetch,
  } = options;

  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Render watch cancelled.'));
      return;
    }

    let settled = false;
    let es: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let watchdogTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let hardTimeoutTimer: ReturnType<typeof setTimeout> | null = null;

    let lastEventAt = Date.now();
    let sseReconnectAttempts = 0;
    let consecutivePollFailures = 0;
    let consecutiveNotFound = 0;
    let pollingActive = false;
    let pollInFlight = false;
    let hasNotifiedReconnect = false;

    const cleanup = () => {
      if (es) {
        try {
          es.close();
        } catch {
          // ignore
        }
        es = null;
      }
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (watchdogTimer) {
        clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (hardTimeoutTimer) {
        clearTimeout(hardTimeoutTimer);
        hardTimeoutTimer = null;
      }
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const finishResolve = (data: T) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(data);
    };

    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onAbort = () => {
      finishReject(new Error('Render watch cancelled.'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const handlePayload = (data: T) => {
      if (settled) return;
      lastEventAt = Date.now();
      consecutivePollFailures = 0;
      consecutiveNotFound = 0;
      onUpdate(data);

      if (isCompleted(data)) {
        finishResolve(data);
        return;
      }
      if (isFailed(data)) {
        finishReject(new Error(getErrorMessage(data) || 'Render failed on the server.'));
      }
    };

    const pollOnce = async () => {
      if (settled || pollInFlight) return;
      pollInFlight = true;
      try {
        const res = await fetchImpl(statusUrl, {
          method: 'GET',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (settled) return;

        if (res.ok) {
          const data = (await res.json()) as T;
          handlePayload(data);
          return;
        }

        if (res.status === 404) {
          consecutiveNotFound += 1;
          if (consecutiveNotFound >= 3) {
            finishReject(
              new Error(
                'The render job state could not be found on the server (it may have restarted). Please click Retry.'
              )
            );
          }
          return;
        }

        consecutivePollFailures += 1;
        if (consecutivePollFailures >= maxConsecutivePollFailures) {
          finishReject(
            new Error(
              `Server status check failed (${res.status}) repeatedly while finishing your MP4. Please click Retry.`
            )
          );
        }
      } catch {
        if (settled) return;
        consecutivePollFailures += 1;
        if (consecutivePollFailures >= maxConsecutivePollFailures) {
          finishReject(
            new Error(
              'Lost network connection to the server while finishing your MP4. Please check your connection and click Retry.'
            )
          );
        }
      } finally {
        pollInFlight = false;
      }
    };

    const ensurePolling = (notifyMessage?: string) => {
      if (settled) return;
      if (notifyMessage && !hasNotifiedReconnect) {
        hasNotifiedReconnect = true;
        onReconnecting?.(notifyMessage);
      }
      if (!pollingActive) {
        pollingActive = true;
        void pollOnce();
        pollTimer = setInterval(() => {
          void pollOnce();
        }, pollIntervalMs);
      }
    };

    const connectSse = () => {
      if (settled || !streamUrl) return;
      const factory =
        createEventSource ||
        (typeof EventSource !== 'undefined' ? (url: string) => new EventSource(url) : null);
      if (!factory) {
        ensurePolling('Checking render progress...');
        return;
      }

      if (es) {
        try {
          es.close();
        } catch {
          // ignore
        }
        es = null;
      }

      try {
        const nextEs = factory(streamUrl);
        es = nextEs;

        nextEs.onmessage = (event) => {
          if (settled) return;
          try {
            const parsed = JSON.parse(event.data) as T;
            handlePayload(parsed);
          } catch {
            // Ignore malformed SSE comment/chunk
          }
        };

        nextEs.onerror = () => {
          if (settled) return;
          try {
            nextEs.close();
          } catch {
            // ignore
          }
          if (es === nextEs) {
            es = null;
          }

          // Never abort on SSE drop — immediately switch to server status polling
          ensurePolling('Stream paused — syncing live render progress from server...');

          if (sseReconnectAttempts < maxSseReconnects) {
            sseReconnectAttempts += 1;
            const backoffMs =
              sseReconnectAttempts === 1 ? 3000 : sseReconnectAttempts === 2 ? 6000 : 10000;
            if (reconnectTimer) clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => {
              if (!settled) {
                connectSse();
              }
            }, backoffMs);
          }
        };
      } catch {
        ensurePolling('Syncing live render progress from server...');
      }
    };

    // Start SSE stream (or polling if no SSE URL / unsupported environment)
    if (streamUrl) {
      connectSse();
    } else {
      ensurePolling('Checking render progress...');
    }

    // Staleness watchdog: if SSE is silently frozen by a proxy without firing onerror,
    // kick off status polling automatically after `staleStreamMs`
    watchdogTimer = setInterval(() => {
      if (settled) return;
      if (Date.now() - lastEventAt >= staleStreamMs) {
        ensurePolling('Waiting on MP4 encoding — polling server status...');
      }
    }, Math.max(3000, Math.floor(staleStreamMs / 3)));

    // Hard timeout guard so the UI never hangs indefinitely
    hardTimeoutTimer = setTimeout(() => {
      finishReject(
        new Error(
          'Render took longer than expected without completing. Please click Retry to re-render.'
        )
      );
    }, maxTotalWaitMs);
  });
}
