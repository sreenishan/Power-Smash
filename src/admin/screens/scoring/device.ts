// What the scorer needs from the phone itself: a time limit on every request, the screen kept awake, and a stop before the page is left
// while taps still wait. No React here, and every browser object is passed in, so Vitest tests it in Node.
import { failResult, type StoreResult } from '../../../lib/admin/types';

/** A tap: short, because it is sent again by itself with the same key. */
export const TAP_TIMEOUT_MS = 10_000;
/** Loading, starting, ending and confirming. */
export const CALL_TIMEOUT_MS = 20_000;

/**
 * The answer, or "no connection" (BACKEND_ERROR without a sentence) when none came in time or the call broke. The request itself is not
 * cancelled: a tap that still arrives late is stored once, because it carries its own key.
 */
export function withTimeout<T>(call: () => Promise<StoreResult<T>>, ms: number): Promise<StoreResult<T>> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(failResult('BACKEND_ERROR')), ms);
    const done = (r: StoreResult<T>) => {
      clearTimeout(timer);
      resolve(r);
    };
    void (async () => call())().then(done, () => done(failResult('BACKEND_ERROR')));
  });
}

/** No answer came back: it is not known whether the server did it. */
export const noAnswer = (r: StoreResult<unknown>): boolean => !r.ok && r.code === 'BACKEND_ERROR' && !r.errors?.form;

// ----------------------------------------------------------------------------- the screen stays awake

export interface WakeSentinel {
  release: () => Promise<void>;
}
export interface WakeDeps {
  /** navigator.wakeLock, or undefined where the browser does not have it (then nothing happens). */
  wakeLock: { request: (type: 'screen') => Promise<WakeSentinel> } | undefined;
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
}

/** Keeps the screen on until the returned function is called. The browser drops the lock when the page is hidden, so it is asked again. */
export function keepAwake({ wakeLock, doc }: WakeDeps): () => void {
  if (!wakeLock) return () => undefined;
  let stopped = false;
  let held: WakeSentinel | null = null;
  const drop = (s: WakeSentinel | null) => void s?.release().catch(() => undefined);
  const ask = async () => {
    if (stopped || doc.visibilityState !== 'visible') return;
    try {
      const s = await wakeLock.request('screen');
      if (stopped) drop(s);
      else {
        drop(held);
        held = s;
      }
    } catch {
      // refused (for example battery saver): the phone sleeps as usual
    }
  };
  const again = () => void ask();
  doc.addEventListener('visibilitychange', again);
  void ask();
  return () => {
    stopped = true;
    doc.removeEventListener('visibilitychange', again);
    drop(held);
    held = null;
  };
}

// ----------------------------------------------------------------------------- leaving while taps wait

export type GuardWindow = Pick<Window, 'addEventListener' | 'removeEventListener'> & { location: Pick<Location, 'hash'>; history: Pick<History, 'pushState'> };

export interface LeaveGuard {
  /** Go where the person wanted to go after all. */
  go: (hash: string) => void;
  remove: () => void;
}

/**
 * Stops the phone's Back button and every link inside the admin while taps wait: the address is put back and `ask` gets the address the
 * person wanted. It listens in the capture phase, so the screens' own listeners never see the move. Closing or reloading the page shows
 * the browser's own question.
 */
export function guardLeaving(win: GuardWindow, ask: (wanted: string) => void): LeaveGuard {
  const own = win.location.hash;
  const onHash = (e: Event) => {
    const wanted = win.location.hash;
    if (wanted === own) return;
    e.stopImmediatePropagation();
    win.history.pushState(null, '', own);
    ask(wanted);
  };
  const onUnload = (e: Event) => {
    e.preventDefault();
    // older browsers ask only when this is set
    (e as BeforeUnloadEvent).returnValue = true;
  };
  win.addEventListener('hashchange', onHash, true);
  win.addEventListener('beforeunload', onUnload);
  const remove = () => {
    win.removeEventListener('hashchange', onHash, true);
    win.removeEventListener('beforeunload', onUnload);
  };
  return {
    remove,
    go: (hash) => {
      remove();
      win.location.hash = hash;
    },
  };
}
