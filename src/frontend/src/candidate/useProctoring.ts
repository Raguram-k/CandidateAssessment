import { useEffect, useRef, useState } from 'react';
import { candidateApi } from '../api';
import type { ProctorEvent, ProctorEventType } from '../api/types';

/**
 * FR-18: reports proctoring events for an open section. Events are batched and sent every few
 * seconds, and flushed when the page is hidden. Counting is done by the server, never here.
 * Nothing here ends the test: flags are for staff review only (FR-20).
 */
const clearClipboard = () => { navigator.clipboard?.writeText('').catch(() => undefined); };

/** True when the clipboard holds an image. Only asks when clipboard reading was allowed, so it never prompts mid-test. */
async function clipboardHasImage(): Promise<boolean> {
  try {
    if (!navigator.clipboard?.read || !document.hasFocus()) return false;
    const state = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
    if (state.state !== 'granted') return false;
    const items = await navigator.clipboard.read();
    return items.some((i) => i.types.some((t) => t.startsWith('image/')));
  } catch {
    return false; // Firefox and Safari don't offer this; nothing to check
  }
}

/**
 * Asks the browser for clipboard reading before the test, from a click, so screenshots can be
 * detected (see checkClipboard). Declining is allowed: the other proctoring signals still work.
 */
export async function askClipboardAccess(): Promise<void> {
  try {
    if (!navigator.clipboard?.read) return;
    const state = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName }).catch(() => null);
    if (state && state.state !== 'prompt') return;
    await navigator.clipboard.read();
  } catch { /* declined or not supported */ }
}

export function useProctoring(attemptSectionId: number | undefined, active: boolean) {
  const queue = useRef<ProctorEvent[]>([]);
  const [fullScreen, setFullScreen] = useState(() => !!document.fullscreenElement);
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    if (!attemptSectionId || !active) return;
    const record = (type: ProctorEventType, detail?: string) =>
      queue.current.push({ type, occurredAt: new Date().toISOString(), detail });
    const flush = () => {
      if (!queue.current.length) return;
      const batch = queue.current.splice(0);
      candidateApi.sendEvents(attemptSectionId, batch).catch(() => { queue.current.unshift(...batch); });
    };

    const onVisibility = () => {
      if (document.hidden) { record('TabHidden'); flush(); }
      else { record('TabVisible'); setNotice('You left the test page. Leaving the page is recorded for the reviewers.'); checkClipboard(); }
    };
    let resizeTimer: number | undefined;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => record('WindowResized', `${window.innerWidth}x${window.innerHeight}`), 600);
    };
    const onClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      record('CopyPaste', e.type);
      setNotice('Copy and paste are turned off during the test.');
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    // Going back is not allowed (FR-11): keep a history entry in front and record the try.
    history.pushState({ guard: true }, '');
    const onPopState = () => {
      history.pushState({ guard: true }, '');
      record('BackNavigation');
      setNotice('Going back is not allowed during the test.');
    };
    const onFullScreen = () => {
      const on = !!document.fullscreenElement;
      setFullScreen(on);
      if (!on) record('FullScreenExit');
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => { flush(); e.preventDefault(); };

    // Screenshots: a browser can't see the screen being captured, so record what it can see.
    // The Print Screen key (Windows sends only its key-up) and the Mac / Windows capture shortcuts,
    // when the system passes them to the page. The captured image is replaced on the clipboard.
    let lastShot = 0;
    const SHOT_NOTICE = 'Screenshots are not allowed during the test. The attempt is recorded for the reviewers.';
    const onScreenshotKey = (key: string) => {
      const t = Date.now();
      if (t - lastShot < 1500) return; // one press can arrive as both key-down and key-up
      lastShot = t;
      record('ScreenshotKey', key);
      clearClipboard();
      setNotice(SHOT_NOTICE);
    };

    // Windows keeps Print Screen and Win+Shift+S to itself, and its snipping overlay hides the
    // browser, so the page only sees "left the tab". But every capture lands on the clipboard:
    // on return, an image there (one that was not there when the section opened) is a screenshot.
    let checking = false;
    const checkClipboard = () => window.setTimeout(async () => {
      if (checking || document.hidden || !document.hasFocus()) return;
      checking = true;
      try {
        if (await clipboardHasImage()) {
          clearClipboard();
          // Already recorded from the key itself a moment ago: just clear the image.
          if (Date.now() - lastShot > 60_000) { lastShot = Date.now(); record('ScreenshotKey', 'image found on the clipboard'); }
          setNotice(SHOT_NOTICE);
        }
      } finally { checking = false; }
    }, 300);
    // An image copied before the section opened is not counted: clear it quietly.
    clipboardHasImage().then((img) => { if (img) clearClipboard(); });
    const shortcut = (e: KeyboardEvent): string | undefined => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') return 'Print Screen';
      const k = e.key.toLowerCase();
      if (e.metaKey && e.shiftKey && k === 's') return 'Win+Shift+S';
      if (e.metaKey && e.shiftKey && ['3', '4', '5', '6'].includes(k)) return `Cmd+Shift+${k}`;
      return undefined;
    };
    const onKeyDown = (e: KeyboardEvent) => { const s = shortcut(e); if (s) { e.preventDefault(); onScreenshotKey(s); } };
    const onKeyUp = (e: KeyboardEvent) => { const s = shortcut(e); if (s) onScreenshotKey(s); };

    // Leaving the window without leaving the tab: a snipping overlay (Win+Shift+S, Snipping Tool,
    // Print Screen on Windows 11), another app or a second monitor. Tab switches are already
    // recorded as TabHidden, so a blur that turns into a hidden page is not counted twice.
    let blurTimer: number | undefined;
    let blurredAt = 0;
    const onBlur = () => {
      clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (document.hidden || document.hasFocus()) return;
        blurredAt = Date.now() - 400;
      }, 400);
    };
    const onFocus = () => {
      clearTimeout(blurTimer);
      checkClipboard();
      if (!blurredAt || document.hidden) { blurredAt = 0; return; }
      const away = Math.max(1, Math.round((Date.now() - blurredAt) / 1000));
      // Recorded on return, stamped with the time the window was left, so it carries how long.
      queue.current.push({ type: 'FocusLost', occurredAt: new Date(blurredAt).toISOString(), detail: `away ${away}s` });
      blurredAt = 0;
      setNotice('You left the test window. Leaving the window is recorded for the reviewers.');
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize);
    document.addEventListener('copy', onClipboard);
    document.addEventListener('cut', onClipboard);
    document.addEventListener('paste', onClipboard);
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('fullscreenchange', onFullScreen);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(flush, 5000);

    return () => {
      flush();
      clearInterval(timer);
      clearTimeout(resizeTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('copy', onClipboard);
      document.removeEventListener('cut', onClipboard);
      document.removeEventListener('paste', onClipboard);
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('fullscreenchange', onFullScreen);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      clearTimeout(blurTimer);
    };
  }, [attemptSectionId, active]);

  const enterFullScreen = () => document.documentElement.requestFullscreen?.().catch(() => undefined);
  return { fullScreen, enterFullScreen, notice, clearNotice: () => setNotice(undefined) };
}
