"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type Ref } from "react";
import { pickSlowRate } from "@/lib/listening";
import styles from "./listening.module.css";

/** The part of the YouTube IFrame Player API this app uses. */
type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
  getAvailablePlaybackRates(): number[];
  unloadModule(name: string): void;
  destroy(): void;
};
type YTApi = {
  Player: new (
    el: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, string | number>;
      events: { onReady(): void; onStateChange(e: { data: number }): void; onError(): void };
    },
  ) => YTPlayer;
};
type YTWindow = Window & { YT?: YTApi; onYouTubeIframeAPIReady?: () => void };

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

let api: Promise<YTApi> | null = null;
function loadApi(): Promise<YTApi> {
  return (api ??= new Promise((resolve, reject) => {
    const w = window as YTWindow;
    if (w.YT?.Player) return resolve(w.YT);
    w.onYouTubeIframeAPIReady = () => resolve(w.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = null; // let the next player try again
      script.remove();
      reject(new Error("YouTube API did not load"));
    };
    document.head.append(script);
  }));
}

export type Range = { startMs: number; endMs: number };
/** Until "ready", play() does nothing, so the buttons that call it stay disabled. */
export type PlayerStatus = "loading" | "ready" | "failed";
export type PlayerHandle = {
  /** Plays one range, then stops and calls onEnd. Works only after a real click or key press. */
  play(range: Range): void;
  pause(): void;
  /** Moves to a position without playing, so the next play starts at once. */
  cue(ms: number): void;
  nowMs(): number;
};

/**
 * YouTube player that can play one sentence at a time. YouTube's terms: always visible, at least
 * 200x200, nothing on top of it, no playing in the background.
 */
export function YouTubePlayer({
  videoId,
  slow,
  ref,
  onStatus,
  onEnd,
  onStop,
  onFreePlay,
  onDuration,
  onSlowRate,
}: {
  videoId: string;
  slow: boolean;
  ref: Ref<PlayerHandle>;
  onStatus: (status: PlayerStatus) => void;
  /** The range given to play() was heard to its end. */
  onEnd?: () => void;
  /** Playback was stopped from the video's own controls, or the page was hidden. */
  onStop?: () => void;
  /** The learner pressed play on the video itself. */
  onFreePlay?: () => void;
  onDuration?: (ms: number) => void;
  /** This player does not do 0.8x: the slow speed it uses instead, or null for none. */
  onSlowRate?: (rate: number | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const range = useRef<(Range & { inside: boolean }) | null>(null);
  const cued = useRef<number | null>(null);
  const lastCommand = useRef(0);
  const slowRate = useRef<number | null>(0.8);
  const [failed, setFailed] = useState(false);
  const setStatus = useEffectEvent((status: PlayerStatus) => {
    setFailed(status === "failed");
    onStatus(status);
  });

  const ended = useEffectEvent(() => onEnd?.());
  const stopped = useEffectEvent(() => onStop?.());
  const freePlay = useEffectEvent(() => onFreePlay?.());
  const gotDuration = useEffectEvent((ms: number) => onDuration?.(ms));
  const applyRate = useEffectEvent((p: YTPlayer) => p.setPlaybackRate(slow ? (slowRate.current ?? 1) : 1));
  /** 0.8 is not in YouTube's documented list; if the player rounded it away, use the nearest speed it lists. */
  const checkRate = useEffectEvent((p: YTPlayer) => {
    if (!slow || slowRate.current !== 0.8 || !range.current?.inside || p.getPlayerState() !== PLAYING) return;
    if (p.getPlaybackRate() === 0.8) return;
    slowRate.current = pickSlowRate(p.getAvailablePlaybackRates());
    applyRate(p);
    onSlowRate?.(slowRate.current);
  });

  useImperativeHandle(ref, () => ({
    play({ startMs, endMs }) {
      const p = player.current;
      if (!p) return;
      cued.current = null;
      lastCommand.current = Date.now();
      range.current = { startMs, endMs, inside: false };
      if (Math.abs(p.getCurrentTime() * 1000 - startMs) > 50) p.seekTo(startMs / 1000, true);
      p.playVideo();
    },
    pause() {
      range.current = null;
      cued.current = null;
      lastCommand.current = Date.now();
      player.current?.pauseVideo();
    },
    cue(ms) {
      // Seeking in any other state than paused would start playback.
      if (player.current?.getPlayerState() === PAUSED) player.current.seekTo(ms / 1000, true);
      else cued.current = ms;
    },
    nowMs: () => Math.round((player.current?.getCurrentTime() ?? 0) * 1000),
  }));

  useEffect(() => {
    const host = box.current!;
    const mount = document.createElement("div"); // the API replaces this element with its iframe
    host.append(mount);
    let dead = false;
    let tick: ReturnType<typeof setInterval> | undefined;
    let rateCheck: ReturnType<typeof setTimeout> | undefined;
    let duration = 0;

    const finish = (p: YTPlayer) => {
      range.current = null;
      lastCommand.current = Date.now();
      p.pauseVideo();
      ended();
    };

    const onTick = (p: YTPlayer) => {
      const d = Math.round(p.getDuration() * 1000);
      if (d > 0 && d !== duration) gotDuration((duration = d));
      const r = range.current;
      if (!r || p.getPlayerState() !== PLAYING) return;
      const now = p.getCurrentTime() * 1000;
      if (!r.inside) r.inside = now >= r.startMs - 300 && now < r.endMs; // not while the seek is still pending
      else if (now > r.endMs + 2000) {
        range.current = null; // dragged past the end on the video's own bar
        stopped();
      } else if (now >= r.endMs) finish(p);
    };

    const onState = (p: YTPlayer, state: number) => {
      const r = range.current;
      if (state === PLAYING) {
        p.unloadModule("captions"); // YouTube turns its captions back on after every pause
        applyRate(p);
        clearTimeout(rateCheck);
        rateCheck = setTimeout(() => checkRate(p), 800);
        if (!r && Date.now() - lastCommand.current > 500) freePlay();
      } else if (state === PAUSED) {
        if (cued.current !== null) p.seekTo(cued.current / 1000, true);
        cued.current = null;
        if (r?.inside) {
          range.current = null;
          stopped();
        }
      } else if (state === ENDED && r?.inside) finish(p); // a last sentence that ends with the video
    };

    const onHidden = () => {
      if (!document.hidden) return;
      range.current = null;
      lastCommand.current = Date.now();
      player.current?.pauseVideo();
      stopped();
    };

    loadApi().then(
      (YT) => {
        if (dead) return;
        const p = new YT.Player(mount, {
          videoId,
          playerVars: { playsinline: 1, rel: 0, origin: location.origin },
          events: {
            onReady() {
              if (dead) return;
              player.current = p;
              tick = setInterval(() => onTick(p), 15);
              setStatus("ready");
            },
            onStateChange: (e) => !dead && onState(p, e.data),
            onError: () => {
              if (dead) return;
              range.current = null;
              setStatus("failed");
              stopped();
            },
          },
        });
      },
      () => !dead && setStatus("failed"),
    );
    document.addEventListener("visibilitychange", onHidden);

    return () => {
      dead = true;
      clearInterval(tick);
      clearTimeout(rateCheck);
      document.removeEventListener("visibilitychange", onHidden);
      player.current?.destroy();
      player.current = null;
      range.current = null;
      host.replaceChildren();
      setStatus("loading");
      stopped();
    };
  }, [videoId]);

  // A change of speed takes effect in the middle of a sentence.
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    applyRate(p);
    const t = setTimeout(() => checkRate(p), 800);
    return () => clearTimeout(t);
  }, [slow]);

  return (
    <>
      <div className={styles.video} ref={box} hidden={failed} />
      {failed && (
        <div className={styles.failed} role="alert">
          <p>Không phát được video này. Có thể video đã bị gỡ hoặc không cho nhúng.</p>
          <a className="btn gh" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noreferrer">
            Mở trên YouTube
          </a>
        </div>
      )}
    </>
  );
}
