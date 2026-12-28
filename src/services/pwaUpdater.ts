import { registerSW } from 'virtual:pwa-register';

export interface PwaUpdateState {
  status: 'idle' | 'checking' | 'update_ready' | 'offline_ready' | 'error';
  message?: string;
  lastCheckedAt?: number;
}

type Listener = (state: PwaUpdateState) => void;

let currentState: PwaUpdateState = { status: 'idle' };
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let registrationRef: ServiceWorkerRegistration | null = null;
let initialized = false;
const listeners = new Set<Listener>();

function emit(next: PwaUpdateState) {
  currentState = next;
  for (const fn of listeners) {
    fn(currentState);
  }
}

function isElectronDesktop(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as { designocreateDesktop?: { isDesktop?: boolean } }).designocreateDesktop?.isDesktop)
  );
}

export function getPwaUpdateState(): PwaUpdateState {
  return currentState;
}

export function subscribePwaUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Registers the service worker in prompt mode on Web/PWA so updated app assets
 * download quietly in the background without interrupting editing or clearing
 * IndexedDB. Inside Electron desktop builds, service worker registration is
 * disabled and any stray registrations are removed so the newly installed
 * desktop bundle is never masked by an outdated cache.
 */
export function initPwaUpdater(): void {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  initialized = true;

  if (isElectronDesktop()) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {
        // Non-fatal
      });
    return;
  }

  try {
    updateSWFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        emit({
          status: 'update_ready',
          message: 'A new web version has finished downloading and is ready to apply safely.',
          lastCheckedAt: Date.now(),
        });
      },
      onOfflineReady() {
        emit({
          status: 'offline_ready',
          message: 'Offline cache is ready.',
          lastCheckedAt: Date.now(),
        });
      },
      onRegisteredSW(_swUrl, registration) {
        registrationRef = registration ?? null;
      },
      onRegisterError(error) {
        emit({
          status: 'error',
          message: error instanceof Error ? error.message : 'Service worker registration failed.',
        });
      },
    });
  } catch (err) {
    emit({
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to initialize offline updater.',
    });
  }
}

export async function triggerPwaUpdateCheck(): Promise<boolean> {
  if (isElectronDesktop() || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  emit({ ...currentState, status: 'checking', lastCheckedAt: Date.now() });
  try {
    const reg = registrationRef ?? (await navigator.serviceWorker.getRegistration());
    if (!reg) {
      emit({ status: 'idle', lastCheckedAt: Date.now() });
      return false;
    }
    registrationRef = reg;
    await reg.update();
    if (reg.waiting) {
      emit({
        status: 'update_ready',
        message: 'A new web version is ready to apply safely.',
        lastCheckedAt: Date.now(),
      });
      return true;
    }
    emit({ status: 'idle', lastCheckedAt: Date.now() });
    return Boolean(reg.installing);
  } catch (err) {
    emit({
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to check for web updates.',
      lastCheckedAt: Date.now(),
    });
    return false;
  }
}

/**
 * Waits for the newly activated service worker to claim control before
 * reloading the page so the browser never reloads into the old cached version.
 */
async function reloadAfterControllerChange(waiting: ServiceWorker): Promise<void> {
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', finish);
      resolve();
    };
    navigator.serviceWorker.addEventListener('controllerchange', finish);
    const timeoutId = window.setTimeout(finish, 4000);
    const origFinish = finish;
    const wrapped = () => {
      window.clearTimeout(timeoutId);
      origFinish();
    };
    navigator.serviceWorker.removeEventListener('controllerchange', finish);
    navigator.serviceWorker.addEventListener('controllerchange', wrapped, { once: true });
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
  window.location.reload();
}

/**
 * Applies the waiting service worker ONLY after the caller has saved and
 * backed up the user's projects safely. Never clears IndexedDB.
 */
export async function applyPreparedPwaUpdate(): Promise<void> {
  if (isElectronDesktop()) {
    window.location.reload();
    return;
  }
  if (updateSWFn) {
    await updateSWFn(true);
    return;
  }
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    const reg = registrationRef ?? (await navigator.serviceWorker.getRegistration());
    if (reg?.waiting) {
      await reloadAfterControllerChange(reg.waiting);
      return;
    }
    window.location.reload();
  }
}
