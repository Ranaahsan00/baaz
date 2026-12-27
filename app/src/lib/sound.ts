let ctx: AudioContext | null = null;

/** Two soft notes, up for good news and down for bad. */
export function chime(kind: "done" | "failed") {
  try {
    ctx ??= new AudioContext();
    const notes = kind === "done" ? [659.25, 987.77] : [392, 293.66];
    notes.forEach((f, i) => {
      const at = ctx!.currentTime + i * 0.13;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(at);
      osc.stop(at + 0.55);
    });
  } catch {
    /* no audio device */
  }
}
