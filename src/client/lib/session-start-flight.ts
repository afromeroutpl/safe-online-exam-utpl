type SessionStartFlight<T> = {
  result: Promise<T>;
  redirectOnce: (redirect: () => void) => void;
};

function diagnosticId(): string | undefined {
  try {
    return globalThis.crypto?.randomUUID?.();
  } catch {
    return undefined;
  }
}

// One coordinator per loaded session-start module. Keep the settled promise as
// well: an ambiguous failure must not trigger another use of a one-time token.
export function createSessionStartCoordinator<T>() {
  const flights = new Map<string, SessionStartFlight<T>>();
  const pageId = diagnosticId();

  return {
    start(path: string, run: (headers: Record<string, string>) => Promise<T>): SessionStartFlight<T> {
      const existing = flights.get(path);
      if (existing) return existing;

      const requestId = diagnosticId();
      const headers: Record<string, string> = {};
      if (pageId) headers["X-SOE-Session-Page-Id"] = pageId;
      if (requestId) headers["X-SOE-Session-Request-Id"] = requestId;

      let redirected = false;
      const flight: SessionStartFlight<T> = {
        result: Promise.resolve().then(() => run(headers)),
        redirectOnce(redirect) {
          if (redirected) return;
          redirected = true;
          redirect();
        }
      };
      flights.set(path, flight);
      return flight;
    }
  };
}
