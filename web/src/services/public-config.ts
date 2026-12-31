import { gatewayCredentials, gatewayOrigin, gatewayUrl } from "./gateway.js";

interface PublicConfig {
  version?: unknown;
  initialized?: unknown;
  mobile?: unknown;
  siteName?: unknown;
  welcomeText?: unknown;
  welcomeTextEn?: unknown;
  welcomeTexts?: unknown;
  accessMode?: unknown;
  target?: unknown;
  targetPrefillBlocked?: unknown;
  visitorNumber?: unknown;
  visitorTotal?: unknown;
  visitorStorage?: unknown;
  accelerationRelays?: unknown;
  hiddenHostParts?: unknown;
}

async function fetchConfig(newVisitor: boolean, signal?: AbortSignal): Promise<PublicConfig | null> {
  const path = newVisitor ? "/api/public-config?visitor=new" : "/api/public-config";
  const response = await fetch(gatewayUrl(path), { credentials: gatewayCredentials, headers: { accept: "application/json" }, signal });
  return response.ok ? await response.json() as PublicConfig : null;
}

const visitorLifetime = 365 * 24 * 60 * 60 * 1000;

async function loadSplitConfig(key: string, signal?: AbortSignal): Promise<PublicConfig | null> {
  let previous: number | undefined;
  try {
    const value = localStorage.getItem(key);
    if (value) {
      const [number, expires] = value.split(":").map(Number);
      if (Number.isSafeInteger(number) && number > 0 && expires > Date.now()) previous = number;
    }
    if (!previous) {
      // Check writability before allocating a new number. Private browsing can deny writes.
      localStorage.setItem(key, "");
      localStorage.removeItem(key);
    }
  } catch {
    return fetchConfig(false, signal);
  }

  const config = await fetchConfig(!previous, signal);
  signal?.throwIfAborted();
  if (config?.visitorStorage !== "frontend") return config;
  try {
    if (previous) {
      if (typeof config.visitorTotal === "number" && previous > config.visitorTotal) localStorage.removeItem(key);
      else config.visitorNumber = previous;
    } else if (typeof config.visitorNumber === "number" && Number.isSafeInteger(config.visitorNumber) && config.visitorNumber > 0) {
      localStorage.setItem(key, `${config.visitorNumber}:${Date.now() + visitorLifetime}`);
    }
  } catch {
    // Storage may have been revoked while loading. The gateway policy still applies.
  }
  return config;
}

export async function fetchPublicConfig(signal?: AbortSignal): Promise<PublicConfig | null> {
  if (!gatewayOrigin || gatewayOrigin === location.origin) return fetchConfig(false, signal);
  // Serialize first visits in simultaneous tabs. The number stays local to this frontend and gateway.
  const key = "webspeak:visitor:" + gatewayOrigin;
  if (navigator.locks) return navigator.locks.request(key, { signal }, () => loadSplitConfig(key, signal));
  return loadSplitConfig(key, signal);
}
