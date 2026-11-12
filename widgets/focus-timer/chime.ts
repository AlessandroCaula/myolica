// The sound at the end of a phase: two short tones, made by the browser (no sound file). Browsers play sound only
// after a click on the page, and a running audio context keeps the sound device busy (a little CPU all day), so the
// sound is switched on by the click that starts a timer and off again when no timer is running: a stopped timer
// costs nothing. After a reload, until the next click, a phase ends silently.

let audio: AudioContext | undefined;
/** The timers that need the sound now (one page can show several). */
const users = new Set<object>();
let suspending: ReturnType<typeof setTimeout> | undefined;

/** Call from a click that starts a timer: `chime` can play until `soundOff`. */
export function soundOn(timer: object) {
  users.add(timer);
  clearTimeout(suspending);
  audio ??= new AudioContext();
  void audio.resume();
}

/** The timer stopped: once no timer needs it, the sound is switched off (after a chime still playing). */
export function soundOff(timer: object) {
  users.delete(timer);
  if (users.size > 0 || !audio) return;
  clearTimeout(suspending);
  suspending = setTimeout(() => void audio?.suspend(), 1_000);
}

export function chime() {
  if (!audio || audio.state !== "running") return;
  const start = audio.currentTime;
  [660, 880].forEach((frequency, i) => {
    const at = start + i * 0.2;
    const tone = audio!.createOscillator();
    const volume = audio!.createGain();
    tone.frequency.value = frequency;
    // A soft attack and fade, so the tone doesn't click.
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.2, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    tone.connect(volume).connect(audio!.destination);
    tone.start(at);
    tone.stop(at + 0.2);
  });
}
