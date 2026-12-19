import { useEffect, useRef, useState } from 'react';
import { candidateApi } from '../api';
import type { ProctorEvent, ProctorEventType } from '../api/types';

/**
 * FR-18: reports proctoring events for an open section. Events are batched and sent every few
 * seconds, and flushed when the page is hidden. Counting is done by the server, never here.
 * Nothing here ends the test: flags are for staff review only (FR-20).
 */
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
      else { record('TabVisible'); setNotice('You left the test page. Leaving the page is recorded for the reviewers.'); }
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

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize);
    document.addEventListener('copy', onClipboard);
    document.addEventListener('cut', onClipboard);
    document.addEventListener('paste', onClipboard);
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('fullscreenchange', onFullScreen);
    window.addEventListener('beforeunload', onBeforeUnload);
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
    };
  }, [attemptSectionId, active]);

  const enterFullScreen = () => document.documentElement.requestFullscreen?.().catch(() => undefined);
  return { fullScreen, enterFullScreen, notice, clearNotice: () => setNotice(undefined) };
}
