import { deploymentOrigin } from "../../../src/shared/deployment-origin.js";

export const gatewayOrigin = deploymentOrigin(import.meta.env?.VITE_WEBSPEAK_GATEWAY_ORIGIN);
export const gatewayCredentials: RequestCredentials = gatewayOrigin ? "include" : "same-origin";

/** Only API routes move. Static files and worklets stay on the page origin. */
export function gatewayUrl(path: string): string {
  return path.startsWith("/api/") ? gatewayOrigin + path : path;
}
