import { migrateLegacySkinChoice, skinKeys } from "../services/skin-preferences.js";
import { preferenceStorage } from "../services/preference-storage.js";
import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import { getBundledSkin, isBuiltinSkinId, RETIRED_KAAK_ID } from "../../../src/shared/skin-catalog.js";
import { canUseSkin, setInstanceAuthorization, thirdPartyAllowed } from "../services/instance-authorization.js";
import { listInstalledSkins, loadLocalPreferences, saveInstalledSkin, saveLocalPreferences } from "../services/local-persistence.js";
import { BUILTIN_SKIN_CATALOG, getPublicDefaultSkinId, isInstanceSkinDisabled, listPublicSkins, type SkinCatalogEntry } from "../services/skin-catalog.js";
import { activateSkin, BUILTIN_DARK_SKIN, BUILTIN_LIGHT_SKIN, clearCustomSkinStyle, getStoredSkinId, storeSkinId } from "../services/skin-runtime.js";
import { createSkinOperation } from "../services/skin-operation.js";
import { setSkinHostChromeParts, setHostChromeActiveSkin, hostBuiltInSkinRequests } from "../services/host-chrome.js";
import { applyTheme, getThemePreference, hostTheme, resolveLegacySystemTheme, saveTheme, type ThemeMode } from "../services/theme.js";
import type { InstalledSkin } from "../services/skin-pack.js";

interface PublicSkinOptions {
  activeSkin?: Ref<InstalledSkin | null>;
  appVersion?: () => string;
  timeoutMs?: number;
}

const retiredClassicId = "community.ts3-classic-console";
const builtInId = (theme = hostTheme.value) => theme === "dark" ? BUILTIN_DARK_SKIN : BUILTIN_LIGHT_SKIN;
const themeForId = (id: string): ThemeMode => id === BUILTIN_DARK_SKIN ? "dark" : "light";
function storeChoice(id?: string) {
  if (id) preferenceStorage.setItem(skinKeys.choice, id);
  else preferenceStorage.removeItem(skinKeys.choice);
}

/** The host owns activation and revokes every stage of a retired request. */
export function usePublicSkin(options: PublicSkinOptions = {}) {
  const activeSkin = options.activeSkin ?? shallowRef<InstalledSkin | null>(null);
  const activeSkinId = ref<string>(builtInId());
  // Give a warm release chunk a short head start. A slow directory or
  // download must never hide the connection form for the full timeout.
  const skinReady = ref(!document.documentElement.style?.backgroundColor);
  const paintTimer = skinReady.value ? undefined : setTimeout(clearPaintHint, 150);
  const skinLoadError = shallowRef<{ skinId: string } | null>(null);
  const installedSkins = ref<InstalledSkin[]>([]);
  const catalogSkins = ref<SkinCatalogEntry[]>([...BUILTIN_SKIN_CATALOG]);
  let current: ReturnType<typeof createSkinOperation> | undefined;
  let directoryOperation: ReturnType<typeof createSkinOperation> | undefined;
  let directoryReady = Promise.resolve();
  let inventoryReady = Promise.resolve();
  let disposed = false;

  const owns = (operation: ReturnType<typeof createSkinOperation>) => !disposed && current === operation;
  function cancel() { current?.cancel(); current = undefined; }
  function begin(timeoutMs = options.timeoutMs) {
    cancel();
    return current = createSkinOperation({ timeoutMs });
  }
  function showBuiltIn(theme = hostTheme.value) {
    clearCustomSkinStyle();
    activeSkin.value = null;
    activeSkinId.value = builtInId(theme);
    applyTheme(theme);
    storeSkinId(activeSkinId.value);
  }

  function clearPaintHint() {
    clearTimeout(paintTimer);
    skinReady.value = true;
    document.documentElement.style?.removeProperty("background-color");
  }
  onScopeDispose(() => {
    disposed = true;
    cancel();
    directoryOperation?.cancel();
    clearPaintHint();
    clearCustomSkinStyle();
    setHostChromeActiveSkin(undefined);
  });
  watch(activeSkin, (skin) => setSkinHostChromeParts(skin?.chromeData), { immediate: true, flush: "sync" });
  watch(activeSkinId, (id) => setHostChromeActiveSkin(id), { immediate: true, flush: "sync" });
  watch(hostTheme, theme => { if (!activeSkin.value) activeSkinId.value = builtInId(theme); }, { flush: "sync" });

  const eligible = (id: string) => catalogSkins.value.some(skin => skin.id === id)
    || (!isInstanceSkinDisabled(id) && installedSkins.value.some(skin => skin.id === id && skin.source === "local"));

  async function applyCustom(id: string, operation: ReturnType<typeof createSkinOperation>, remember: boolean) {
    operation.check();
    if (!canUseSkin(id) || !eligible(id)) throw new Error("The selected skin is unavailable.");
    const entry = catalogSkins.value.find(skin => skin.id === id);
    const skin = await operation.wait(activateSkin(id, entry?.version, options.appVersion?.(), { signal: operation.signal, timeoutMs: operation.timeoutMs }));
    if (!owns(operation) || !canUseSkin(id)) return;
    if (!skin) throw new Error("The selected skin could not be activated.");
    activeSkin.value = skin;
    activeSkinId.value = skin.id;
    skinLoadError.value = null;
    if (remember) storeChoice(skin.id);
  }

  function recover(operation: ReturnType<typeof createSkinOperation>, id: string, error: unknown) {
    if (!owns(operation) || (error as { name?: string })?.name === "AbortError") return;
    skinLoadError.value = { skinId: id };
    storeChoice();
    showBuiltIn();
  }

  function refreshDirectory() {
    directoryOperation?.cancel();
    const operation = directoryOperation = createSkinOperation({ timeoutMs: options.timeoutMs });
    catalogSkins.value = BUILTIN_SKIN_CATALOG;
    installedSkins.value = [];
    const available = listPublicSkins({ signal: operation.signal }).then(entries => {
      operation.check();
      catalogSkins.value = entries;
    });
    // A local package may share an ID with a disabled instance entry. Publish
    // it only after this directory refresh has established that policy.
    const installed = thirdPartyAllowed.value
      ? operation.wait(Promise.all([listInstalledSkins(), available])).then(([entries]) => {
        if (!operation.signal.aborted && thirdPartyAllowed.value) installedSkins.value = entries;
      })
      : Promise.resolve();
    // Keep both lists alive across manual choices, even if neither is on the
    // critical path for the initial appearance.
    directoryReady = available;
    inventoryReady = Promise.allSettled([available, installed]).then(() => {
      operation.finish();
      if (directoryOperation === operation) directoryOperation = undefined;
    });
    return { available, installed };
  }

  async function initialize() {
    if (disposed) return;
    const operation = begin();
    let choice: string | null = null;
    try {
      migrateLegacySkinChoice();
      const previousSkin = getStoredSkinId();
      if (previousSkin === RETIRED_KAAK_ID || previousSkin === retiredClassicId) storeSkinId(builtInId());
      const { available, installed } = refreshDirectory();
      const savedChoice = preferenceStorage.getItem(skinKeys.choice);
      if (savedChoice && getBundledSkin(savedChoice)) {
        choice = savedChoice;
        await applyCustom(choice, operation, false);
        return;
      }
      const [preferences] = await operation.wait(Promise.all([loadLocalPreferences(), available]));
      const preference = getThemePreference();
      const migrated = preferences.theme === "system" ? resolveLegacySystemTheme() : preferences.theme;
      const defaultId = getPublicDefaultSkinId();
      if (!preference && migrated) {
        saveTheme(migrated, { preserveCustomSkins: true });
        void saveLocalPreferences({ schemaVersion: 1, theme: migrated }, operation.signal).catch(() => undefined);
      }
      showBuiltIn(preference ?? migrated ?? themeForId(defaultId));
      if (savedChoice && thirdPartyAllowed.value) {
        if (!catalogSkins.value.some(entry => entry.id === savedChoice)) await operation.wait(installed);
        choice = savedChoice;
        await applyCustom(choice, operation, false);
      } else if (!preference && !migrated && getBundledSkin(defaultId)) {
        choice = defaultId;
        await applyCustom(defaultId, operation, false);
      }
    } catch (error) {
      if (choice) recover(operation, choice, error);
    } finally {
      if (owns(operation)) clearPaintHint();
      operation.finish();
    }
  }

  async function select(id: string) {
    if (disposed) return;
    clearPaintHint();
    const operation = begin(options.timeoutMs ?? 25_000);
    try {
      if (id === BUILTIN_LIGHT_SKIN || id === BUILTIN_DARK_SKIN) {
        const theme = themeForId(id);
        skinLoadError.value = null;
        storeChoice();
        showBuiltIn(theme);
        saveTheme(theme);
        void saveLocalPreferences({ schemaVersion: 1, theme, skinId: id }, operation.signal).catch(() => undefined);
      } else {
        if (!canUseSkin(id)) return;
        // A reauthorization may still display the previous directory.
        if (!isBuiltinSkinId(id)) await operation.wait(directoryReady);
        await applyCustom(id, operation, true);
      }
    } catch (error) { recover(operation, id, error); }
    finally { operation.finish(); }
  }

  async function importLocal(file: File) {
    if (disposed || !thirdPartyAllowed.value) return;
    const operation = begin();
    try {
      const { importSkinPack } = await operation.wait(import("../services/skin-pack.js"));
      const skin = { ...await operation.wait(importSkinPack(file)), source: "local" as const };
      if (skin.id.startsWith("builtin.") || isBuiltinSkinId(skin.id)) throw new Error("Built-in IDs are reserved.");
      // A stale storage snapshot must not replace a newly imported entry.
      await operation.wait(inventoryReady);
      await operation.wait(saveInstalledSkin(skin, operation.signal));
      if (!owns(operation) || !thirdPartyAllowed.value) return;
      installedSkins.value = [...installedSkins.value.filter(item => item.id !== skin.id), skin];
      return skin.id;
    } finally { operation.finish(); }
  }

  async function reset() {
    if (disposed) return;
    cancel();
    storeChoice();
    skinLoadError.value = null;
    if (thirdPartyAllowed.value) setInstanceAuthorization(false);
    showBuiltIn("light");
    await initialize();
  }
  const switchToBuiltIn = () => select(builtInId());
  const switchToBuiltInAfterLoadError = () => skinLoadError.value ? switchToBuiltIn() : Promise.resolve();

  watch(thirdPartyAllowed, allowed => {
    if (disposed) return;
    if (allowed) { void initialize(); return; }
    cancel();
    directoryOperation?.cancel();
    installedSkins.value = [];
    if (activeSkin.value && isBuiltinSkinId(activeSkin.value.id)) return;
    const choice = preferenceStorage.getItem(skinKeys.choice);
    if (choice && !isBuiltinSkinId(choice)) storeChoice();
    skinLoadError.value = null;
    showBuiltIn();
  }, { flush: "sync" });
  watch(hostBuiltInSkinRequests, () => { if (!disposed) void switchToBuiltIn(); }, { flush: "sync" });
  return { activeSkin, activeSkinId, skinReady, skinLoadError, importLocal,
    installedSkins: computed(() => thirdPartyAllowed.value ? installedSkins.value.filter(skin => skin.source === "local") : []),
    catalogSkins: computed(() => thirdPartyAllowed.value ? catalogSkins.value : BUILTIN_SKIN_CATALOG),
    initialize, select, cancel, reset, switchToBuiltIn, switchToBuiltInAfterLoadError };
}
