import { preferenceStorage } from "./preference-storage.js";
import { getBundledSkin } from "../../../src/shared/skin-catalog.js";

/** Only an explicit choice may override an instance default. The active ID
 * is a runtime snapshot and can also reflect a temporary fallback. */
export const skinKeys = {
  theme: "webspeak:theme",
  active: "webspeak:active-skin",
  legacy: "webspeak:skin-choice",
  choice: "webspeak:third-party-skin:v2",
} as const;

/** Adopt only release packages. Old third-party choices predate instance consent. */
export function migrateLegacySkinChoice(): void {
  const previous = preferenceStorage.getItem(skinKeys.legacy);
  if (!previous || previous === "builtin.light" || previous === "builtin.dark") return;
  if (!preferenceStorage.getItem(skinKeys.choice) && getBundledSkin(previous)) {
    preferenceStorage.setItem(skinKeys.choice, previous);
  }
  preferenceStorage.removeItem(skinKeys.legacy);
}
