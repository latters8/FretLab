interface PluckedGuitarChordOptions {
  context: BaseAudioContext;
  frequencies: readonly number[];
  startTime: number;
  duration: number;
  velocity: number;
  strumDelay: number;
  connect: (gain: GainNode) => void;
}

/**
 * Одна нота plucked-гитары: осциллятор, его громкость и границы звука.
 *
 * Узлы отдаются наружу, чтобы ноту можно было прервать: сэмплер в
 * Tone.js прервать нельзя (у него конец ноты запланирован заранее, и
 * второй stop() игнорируется), а своя нота останавливается как угодно.
 */
export interface PluckedGuitarNote {
  oscillator: OscillatorNode;
  gain: GainNode;
  /** Когда нота начинается, в секундах аудиочасов. */
  startTime: number;
  /** Когда нота затухает. */
  endTime: number;
}

export const playPluckedGuitarChord = ({
  context,
  frequencies,
  startTime,
  duration,
  velocity,
  strumDelay,
  connect,
}: PluckedGuitarChordOptions): PluckedGuitarNote[] => {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(startTime)) return [];

  const notes: PluckedGuitarNote[] = [];
  frequencies.forEach((frequency, index) => {
    if (!Number.isFinite(frequency) || frequency <= 0) return;

    const noteStartTime = startTime + index * strumDelay;
    const noteEndTime = noteStartTime + duration;
    const attackDuration = Math.min(0.01, duration / 2);
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, noteStartTime);
    gain.gain.setValueAtTime(0, noteStartTime);
    gain.gain.linearRampToValueAtTime(velocity, noteStartTime + attackDuration);
    gain.gain.exponentialRampToValueAtTime(0.001, noteEndTime);
    oscillator.connect(gain);
    connect(gain);
    oscillator.start(noteStartTime);
    oscillator.stop(noteEndTime);
    notes.push({ oscillator, gain, startTime: noteStartTime, endTime: noteEndTime });
  });

  return notes;
};
