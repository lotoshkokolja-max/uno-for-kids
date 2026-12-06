import { soundEnabled } from "./client";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function unlockSound() {
  audio();
}

export function playCue(kind: "uno" | "penalty" | "play" | "draw" | "win") {
  if (!soundEnabled()) return;
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const now = ac.currentTime;
  const start = kind === "penalty" ? 196 : kind === "draw" ? 330 : kind === "win" ? 523 : kind === "uno" ? 587 : 494;
  osc.type = kind === "penalty" ? "sawtooth" : "triangle";
  osc.frequency.setValueAtTime(start, now);
  if (kind === "uno" || kind === "win") osc.frequency.exponentialRampToValueAtTime(start * 1.5, now + 0.16);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === "win" ? 0.45 : 0.26));
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.5);
}
