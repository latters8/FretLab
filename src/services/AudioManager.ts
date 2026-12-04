// src/services/AudioManager.ts

import * as Tone from 'tone';
import { playPluckedGuitarChord } from '../utils/pluckedGuitarChord';
import { parseChord } from '../utils/chordMath';
import type { GuitarTechnique } from '../types/song';
import { getGuitarPitchMotion } from '../music/guitarPitchMotion';

export type GuitarSoundMode = 'samples' | 'synth';

class AudioManager {
  private static instance: AudioManager;

  // 🎹 Ленивые поля (инициализация при первом обращении)
  private _metronomeSynth: Tone.MembraneSynth | null = null;
  private _guitarSynth: Tone.PolySynth | null = null;
  private _bassSynth: Tone.MonoSynth | null = null;
  private _stringsSynth: Tone.PolySynth | null = null;
  private _pianoSynth: Tone.PolySynth | null = null;
  private _drumKick: Tone.MembraneSynth | null = null;
  private _drumSnare: Tone.NoiseSynth | null = null;
  private _drumHihat: Tone.NoiseSynth | null = null;
  private _drumCrash: Tone.NoiseSynth | null = null;
  private _drumRide: Tone.MetalSynth | null = null;
  private _drumTom: Tone.MembraneSynth | null = null;

  // 🥁 Сэмплеры (ленивая инициализация)
  public drumSampler: Tone.Sampler | null = null;
  public guitarSampler: Tone.Sampler | null = null;
  public bassSampler: Tone.Sampler | null = null;
  
  private drumSamplerPromise: Promise<Tone.Sampler> | null = null;
  private guitarSamplerPromise: Promise<void> | null = null;

  // 🎚️ Микшерные каналы
  private channels: Record<string, Tone.Volume> = {};

  // 🎚️ EQ фильтры (3-полосный эквалайзер на мастер-канале)
  private eqLow: Tone.BiquadFilter | null = null;
  private eqMid: Tone.BiquadFilter | null = null;
  private eqHigh: Tone.BiquadFilter | null = null;

  // 📊 Ссылки на осцилляторы для Web Audio API
  private oscillators: OscillatorNode[] = [];
  private filters: BiquadFilterNode[] = [];
  private timeouts: number[] = [];

// 📋 Очередь отложенных EQ команд (накапливаем до старта контекста)
  private pendingEQ: { band: 'low' | 'mid' | 'high'; value: number }[] = [];

  // 🔇 Защита от залипания mute-операции: кэшируем «хорошую» громкость до rampTo(-Infinity)
  private lastKnownMasterVolume: number = 0;
  private masterMuteTimer: number | null = null;
  private backingTrackTimer: number | null = null;
  private backingTrackGeneration = 0;

  private constructor() {
    // 🎛️ Инициализация EQ фильтров (на мастер-канале)
    this.eqLow = new Tone.BiquadFilter({
      type: 'lowshelf',
      frequency: 60,
      gain: 0,
    });
    this.eqMid = new Tone.BiquadFilter({
      type: 'peaking',
      frequency: 1000,
      Q: 1,
      gain: 0,
    });
    this.eqHigh = new Tone.BiquadFilter({
      type: 'highshelf',
      frequency: 8000,
      gain: 0,
    });

    // Соединяем EQ последовательно: eqLow → eqMid → eqHigh → Destination
    this.eqLow.connect(this.eqMid);
    this.eqMid.connect(this.eqHigh);
    this.eqHigh.toDestination();

    // 🎛️ Инициализация микшера
    this.channels = {
      master: new Tone.Volume(0).connect(this.eqLow), // мастер теперь идет через EQ
      guitar: new Tone.Volume(6), // +6 dB по умолчанию для гитары
      bass: new Tone.Volume(0),
      drums: new Tone.Volume(0),
      chords: new Tone.Volume(-9), // Уровень аккордовой подложки по умолчанию
    };

    // Подключаем все каналы в мастер-шину
    this.channels.guitar.connect(this.channels.master);
    this.channels.bass.connect(this.channels.master);
    this.channels.drums.connect(this.channels.master);
    this.channels.chords.connect(this.channels.master);
  }

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) AudioManager.instance = new AudioManager();
    return AudioManager.instance;
  }

  // ============================================
  // 🎚️ УПРАВЛЕНИЕ МИКШЕРОМ (Volume & Mute)
  // ============================================
  public setVolume(channel: 'master' | 'guitar' | 'bass' | 'drums' | 'chords', db: number) {
    if (this.channels[channel]) {
      this.channels[channel].volume.rampTo(db, 0.05);
      if (channel === 'master') {
        this.lastKnownMasterVolume = db;
      }
    }
  }

  public setMute(channel: 'master' | 'guitar' | 'bass' | 'drums' | 'chords', muted: boolean) {
    if (this.channels[channel]) {
      this.channels[channel].mute = muted;
    }
  }

  // ============================================
  // 🎚️ УПРАВЛЕНИЕ EQ (3-полосный эквалайзер)
  // ============================================
  public setEQ(band: 'low' | 'mid' | 'high', value: number) {
    // value от -12 до +12 dB
    try {
      const filterMap = {
        low: this.eqLow,
        mid: this.eqMid,
        high: this.eqHigh,
      };
      const filter = filterMap[band];
      if (filter) {
        // Проверяем, что Tone.js контекст запущен (rampTo может падать если контекст suspended)
        const ctx = Tone.getContext();
        if (ctx.state === 'suspended') {
          // Сохраняем в очередь — применим после init()
          this.pendingEQ.push({ band, value });
        } else {
          filter.gain.rampTo(value, 0.05);
        }
      }
    } catch (err) {
      console.warn(`🎚️ EQ setEQ failed for ${band}:`, err);
    }
  }

  // ============================================
  // 🎹 ЛЕНИВЫЕ ГЕТТЕРЫ ДЛЯ СИНТЕЗАТОРОВ (Fallback)
  // ============================================
  get metronomeSynth(): Tone.MembraneSynth {
    if (!this._metronomeSynth) {
      this._metronomeSynth = new Tone.MembraneSynth({
        pitchDecay: 0.05,
        octaves: 2,
        oscillator: { type: 'sine' as any },
        envelope: { attack: 0.001, decay: 0.1, sustain: 0.01, release: 0.01 }
      } as any).toDestination();
      this._metronomeSynth.volume.value = -12;
    }
    return this._metronomeSynth;
  }

  get guitarSynth(): Tone.PolySynth {
    if (!this._guitarSynth) {
      this._guitarSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'square' as any },
        envelope: { attack: 0.01, decay: 0.2, sustain: 0.2, release: 1 }
      } as any).connect(this.channels.guitar);
    }
    return this._guitarSynth;
  }

  get bassSynth(): Tone.MonoSynth {
    if (!this._bassSynth) {
      this._bassSynth = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' as any },
        filter: { Q: 1, type: 'lowpass', rolloff: -24 },
        envelope: { attack: 0.01, decay: 0.2, sustain: 0.4, release: 1 },
        filterEnvelope: { attack: 0.01, decay: 0.2, sustain: 0.4, release: 1, baseFrequency: 100, octaves: 3 }
      } as any).connect(this.channels.bass);
    }
    return this._bassSynth;
  }

  get stringsSynth(): Tone.PolySynth {
    if (!this._stringsSynth) {
      this._stringsSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'sawtooth' as any },
        envelope: { attack: 1, decay: 0.5, sustain: 0.8, release: 2 }
      } as any).connect(this.channels.chords);
    }
    return this._stringsSynth;
  }

  get pianoSynth(): Tone.PolySynth {
    if (!this._pianoSynth) {
      this._pianoSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'square' as any },
        envelope: { attack: 0.01, decay: 0.5, sustain: 0.5, release: 1.5 }
      } as any).connect(this.channels.chords);
    }
    return this._pianoSynth;
  }

  get drumKick(): Tone.MembraneSynth {
    if (!this._drumKick) {
      this._drumKick = new Tone.MembraneSynth({
        pitchDecay: 0.05,
        octaves: 5,
        oscillator: { type: 'sine' as any },
        envelope: { attack: 0.001, decay: 0.4, sustain: 0.01, release: 1.4, attackCurve: 'exponential' }
      } as any).connect(this.channels.drums);
    }
    return this._drumKick;
  }

  get drumSnare(): Tone.NoiseSynth {
    if (!this._drumSnare) {
      this._drumSnare = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.2 }
      } as any).connect(this.channels.drums);
    }
    return this._drumSnare;
  }

  get drumHihat(): Tone.NoiseSynth {
    if (!this._drumHihat) {
      this._drumHihat = new Tone.NoiseSynth({
        noise: { type: 'pink' },
        envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 }
      } as any).connect(this.channels.drums);
    }
    return this._drumHihat;
  }

  get drumCrash(): Tone.NoiseSynth {
    if (!this._drumCrash) {
      this._drumCrash = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.01, decay: 1.5, sustain: 0, release: 1.5 }
      } as any).connect(this.channels.drums);
    }
    return this._drumCrash;
  }

  get drumRide(): Tone.MetalSynth {
    if (!this._drumRide) {
      this._drumRide = new Tone.MetalSynth({
        envelope: { attack: 0.001, decay: 1.4, release: 0.2 },
        harmonicity: 5.1,
        modulationIndex: 32,
        resonance: 4000,
        octaves: 1.5
      } as any).connect(this.channels.drums);
    }
    return this._drumRide;
  }

  get drumTom(): Tone.MembraneSynth {
    if (!this._drumTom) {
      this._drumTom = new Tone.MembraneSynth({
        pitchDecay: 0.05,
        octaves: 4,
        oscillator: { type: 'sine' as any },
        envelope: { attack: 0.001, decay: 0.4, sustain: 0.01, release: 1.4 }
      } as any).connect(this.channels.drums);
    }
    return this._drumTom;
  }

  // ✅ FIX: Не создаём отдельный AudioContext, используем Tone.js контекст
  private getAudioContext(): AudioContext {
    return Tone.getContext().rawContext as AudioContext;
  }

  private trackOscillator(oscillator: OscillatorNode): void {
    this.oscillators.push(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      const index = this.oscillators.indexOf(oscillator);
      if (index !== -1) this.oscillators.splice(index, 1);
    };
  }

  // ============================================
  // 📦 ЛЕНИВАЯ ИНИЦИАЛИЗАЦИЯ СЭМПЛЕРОВ (ИСПРАВЛЕНО)
  // ============================================
  private async ensureDrumSampler(): Promise<Tone.Sampler> {
    if (this.drumSampler) return this.drumSampler;
    if (this.drumSamplerPromise) return this.drumSamplerPromise;

    this.drumSamplerPromise = new Promise((resolve) => {
      // ИСПРАВЛЕНИЕ: Передаем единый объект настроек
      const sampler = new Tone.Sampler({
        urls: {
          C1: 'kick.mp3',
          D1: 'snare.mp3',
          'F#1': 'hihat.mp3',
          A1: 'crash.mp3',
          E1: 'ride.wav',
          G1: 'tom.mp3',
        },
        baseUrl: './samples/drums/',
        onload: () => {
          console.log('✅ Drum sampler loaded into mixer');
          resolve(sampler);
        }
      }).connect(this.channels.drums);
      
      this.drumSampler = sampler;
    });

    return this.drumSamplerPromise;
  }

  private async ensureGuitarAndBassSamplers(): Promise<void> {
    if (this.guitarSampler && this.bassSampler) return;
    if (this.guitarSamplerPromise) return;

    this.guitarSamplerPromise = new Promise((resolve) => {
      let loadedCount = 0;
      const checkDone = () => {
        loadedCount++;
        if (loadedCount >= 2) resolve();
      };

      // 🎸 Гитарные сэмплы
      this.guitarSampler = new Tone.Sampler({
        urls: { "E2": "E2.mp3", "A2": "A2.mp3", "D3": "D3.mp3", "G3": "G3.mp3", "B3": "B3.mp3", "E4": "E4.mp3" },
        baseUrl: "./samples/guitar/",
        onload: () => {
          console.log("🎸 Реальные гитарные сэмплы подключены!");
          checkDone();
        }
      }).connect(this.channels.guitar);

      // 🎸 Басовые сэмплы (исправлен путь на ./samples/bass/ + корректные имена файлов)
      this.bassSampler = new Tone.Sampler({
        urls: { "E1": "E1.mp3", "A1": "A1.mp3", "D2": "D1.mp3", "G1": "G1.mp3" },
        baseUrl: "./samples/bass/",
        onload: () => {
          console.log("🎛️ Басовые сэмплы подключены!");
          checkDone();
        }
      }).connect(this.channels.bass);
    });
  }

  // ============================================
  // 🎸 ВОСПРОИЗВЕДЕНИЕ ГИТАРЫ (ИСПРАВЛЕНО)
  // ============================================
  public playGuitarNote(noteOrFreq: string | number, duration: Tone.Unit.Time, time?: Tone.Unit.Time, velocity: number = 0.85) {
    const t = time || Tone.now();
    
    // Если сэмплер загружен
    if (this.guitarSampler && this.guitarSampler.loaded) {
      // ИСПРАВЛЕНИЕ: Конвертируем частоту (number) в строку-ноту, чтобы Sampler мог её проиграть
      const noteName = typeof noteOrFreq === 'number' ? Tone.Frequency(noteOrFreq).toNote() : noteOrFreq;
      this.guitarSampler.triggerAttackRelease(noteName, duration, t, velocity);
      return;
    }

    // Fallback на синтезаторы
    if (typeof noteOrFreq === 'number') {
      this.playWebAudioGuitarNote(noteOrFreq, Tone.Time(duration).toSeconds(), t as number, velocity);
    } else {
      this.guitarSynth.triggerAttackRelease(noteOrFreq, duration, t, velocity);
    }
  }

  public playGuitarNoteWithTechniques(
    freq: number,
    duration: number,
    time: number,
    velocity: number,
    techniques: GuitarTechnique[],
    soundMode: GuitarSoundMode = 'samples',
  ): void {
    if (soundMode === 'synth') {
      this.playWebAudioGuitarNote(freq, duration, time, velocity, techniques, 'electro-lead');
      return;
    }

    if (techniques.length === 0) {
      this.playGuitarNote(freq, duration, time, velocity);
      return;
    }

    if (this.guitarSampler?.loaded) {
      const harmonic = techniques.find((item): item is Extract<GuitarTechnique, { type: 'harmonic' }> =>
        item.type === 'harmonic',
      );
      const slide = techniques.find((item): item is Extract<GuitarTechnique, { type: 'slide' }> =>
        item.type === 'slide',
      );
      const bend = techniques.find((item): item is Extract<GuitarTechnique, { type: 'bend' }> =>
        item.type === 'bend',
      );
      const vibrato = techniques.find((item): item is Extract<GuitarTechnique, { type: 'vibrato' }> =>
        item.type === 'vibrato',
      );
      const isPalmMuted = techniques.some(item => item.type === 'palm-mute');
      const isLegato = techniques.some(item =>
        item.type === 'hammer-on' || item.type === 'pull-off' || item.type === 'legato',
      );
      const sampleFrequency = slide
        ? 440 * Math.pow(2, (slide.toMidi - 69) / 12)
        : harmonic?.semitoneOffset === undefined
          ? freq
          : freq * Math.pow(2, harmonic.semitoneOffset / 12);
      const sampleDuration = isPalmMuted ? Math.max(0.04, duration * 0.55) : duration;

      if (slide || bend) {
        // На семпле высоту изменить нельзя: если играть и семпл, и
        // синтез одновременно, слышно две разные ноты. Для бенда и слайда
        // оставляем только синтезированный голос с движением высоты.
        const pitchMotion = techniques.filter(technique =>
          technique.type === 'bend' || technique.type === 'slide',
        );
        this.playWebAudioGuitarNote(sampleFrequency, duration, time, velocity, pitchMotion);
        return;
      }

      this.guitarSampler.triggerAttackRelease(
        Tone.Frequency(sampleFrequency).toNote(),
        sampleDuration,
        time,
        velocity * (isLegato ? 0.85 : 1),
      );

      if (vibrato) {
        // Вибрато — модуляция, а не переход: семпл даёт атаку щипка,
        // синтезированный голос — саму вибрацию.
        this.playWebAudioGuitarNote(sampleFrequency, duration, time, velocity * 0.45, [vibrato]);
      }
      return;
    }

    this.playWebAudioGuitarNote(freq, duration, time, velocity, techniques);
  }

  public playGuitarChord(notes: string[], duration: number, time?: number, velocity: number = 0.2): void {
    try {
      const startTime = time ?? Tone.now() + 0.05;
      if (this.guitarSampler?.loaded) {
        notes.forEach((note, index) => {
          this.guitarSampler?.triggerAttackRelease(note, duration, startTime + index * 0.025, velocity);
        });
        return;
      }

      const oscillators = playPluckedGuitarChord({
        context: this.getAudioContext(),
        frequencies: notes.map(note => Tone.Frequency(note).toFrequency()),
        startTime,
        duration,
        velocity,
        strumDelay: 0.05,
        connect: gain => Tone.connect(gain as any, this.channels.chords),
      });
      oscillators.forEach(oscillator => this.trackOscillator(oscillator));
    } catch (error) {
      console.error('Ошибка воспроизведения гитарного аккорда:', error);
    }
  }

  public playWebAudioGuitarNote(
    freq: number,
    duration: number,
    startTime?: number,
    velocity: number = 0.85,
    techniques: GuitarTechnique[] = [],
    voice: 'guitar' | 'electro-lead' = 'guitar',
  ): void {
    const ctx = this.getAudioContext();
    // ✅ FIX: Используем Tone.now() вместо ctx.currentTime (рассинхрон!)
    const time = startTime ?? Tone.now() + 0.05;

    try {
      const vibrato = techniques.find((item): item is Extract<GuitarTechnique, { type: 'vibrato' }> =>
        item.type === 'vibrato',
      );
      const harmonic = techniques.find((item): item is Extract<GuitarTechnique, { type: 'harmonic' }> =>
        item.type === 'harmonic',
      );
      const isHarmonic = techniques.some(item => item.type === 'harmonic');
      const isPalmMuted = techniques.some(item => item.type === 'palm-mute');
      const isLegato = techniques.some(item =>
        item.type === 'hammer-on' || item.type === 'pull-off' || item.type === 'legato',
      );
      const audibleDuration = isPalmMuted ? Math.max(0.04, duration * 0.55) : duration;
      const transitionDuration = Math.min(0.08, audibleDuration * 0.3);
      const harmonicFrequency = harmonic?.semitoneOffset === undefined
        ? freq
        : freq * Math.pow(2, harmonic.semitoneOffset / 12);
      const pitchMotion = getGuitarPitchMotion(harmonicFrequency, techniques, audibleDuration);
      const { startFrequency, targetFrequency } = pitchMotion;
      const outputFilter = isPalmMuted ? ctx.createBiquadFilter() : null;

      if (outputFilter) {
        outputFilter.type = 'lowpass';
        outputFilter.frequency.setValueAtTime(1100, time);
        outputFilter.Q.setValueAtTime(0.7, time);
        Tone.connect(outputFilter as any, this.channels.guitar);
        this.filters.push(outputFilter);
      }

      const isElectroLead = voice === 'electro-lead';
      const oscillatorSpecs: { frequencyMultiplier: number; level: number; detuneCents: number }[] = isElectroLead
        ? [
            { frequencyMultiplier: 1, level: 0.72, detuneCents: -8 },
            { frequencyMultiplier: 1, level: 0.72, detuneCents: 8 },
            { frequencyMultiplier: 2, level: 0.16, detuneCents: 0 },
          ]
        : [
            { frequencyMultiplier: 1, level: isHarmonic ? 0.28 : 0.95, detuneCents: 0 },
            { frequencyMultiplier: 2, level: isHarmonic ? 0.45 : 0.3, detuneCents: 0 },
            { frequencyMultiplier: isHarmonic ? 3 : 1.25, level: 0.2, detuneCents: 0 },
          ];

      oscillatorSpecs.forEach((spec, index) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteEnd = time + audibleDuration * (isElectroLead ? 1 : index === 0 ? 1 : index === 1 ? 0.8 : 0.6);
        const attackDuration = Math.min(isLegato ? 0.003 : 0.01, audibleDuration * 0.2);
        const baseFrequency = startFrequency * spec.frequencyMultiplier;
        const endFrequency = targetFrequency * spec.frequencyMultiplier;

        oscillator.type = isHarmonic ? 'sine' : isElectroLead ? 'sawtooth' : index === 0 ? 'triangle' : index === 1 ? 'sawtooth' : 'sine';
        oscillator.detune.setValueAtTime(spec.detuneCents, time);
        oscillator.frequency.setValueAtTime(baseFrequency, time);
        const hasPitchMove = Math.abs(baseFrequency - endFrequency) > 0.01;
        const riseDuration = Math.min(pitchMotion.riseDuration, audibleDuration * 0.6);
        if (hasPitchMove) {
          // Тяга высоты: бенд звучит как медленный подъём, а не как
          // мгновенный скачок вверх.
          oscillator.frequency.linearRampToValueAtTime(endFrequency, time + riseDuration);
          if (pitchMotion.release) {
            // bend-and-release: тянем вверх, держим и отпускаем обратно
            const releaseDuration = Math.min(0.16, audibleDuration * 0.3);
            const releaseStart = Math.max(time + riseDuration, noteEnd - releaseDuration);
            if (releaseStart < noteEnd - 0.01) {
              oscillator.frequency.setValueAtTime(endFrequency, releaseStart);
              oscillator.frequency.linearRampToValueAtTime(baseFrequency, noteEnd);
            }
          }
        }
        if (vibrato && !hasPitchMove) {
          const vibratoStart = time + transitionDuration;
          const vibratoDuration = Math.max(0.01, noteEnd - vibratoStart);
          const depth = Math.max(0, Math.min(2, vibrato.depth));
          const rate = Math.max(1, Math.min(10, vibrato.rate));
          const curve = new Float32Array(128);
          for (let sample = 0; sample < curve.length; sample++) {
            const progress = sample / (curve.length - 1);
            const semitones = Math.sin(progress * vibratoDuration * rate * Math.PI * 2) * depth / 12;
            curve[sample] = endFrequency * Math.pow(2, semitones);
          }
          oscillator.frequency.setValueAtTime(endFrequency, vibratoStart);
          oscillator.frequency.setValueCurveAtTime(curve, vibratoStart, vibratoDuration);
        }

        gain.gain.setValueAtTime(0, time);
        const peakGain = velocity * spec.level * (isLegato ? 0.85 : 1);
        gain.gain.linearRampToValueAtTime(peakGain, time + attackDuration);
        const releaseDuration = Math.min(0.12, audibleDuration * 0.25);
        const releaseStart = noteEnd - releaseDuration;
        if (isElectroLead && releaseStart > time + attackDuration) {
          gain.gain.setValueAtTime(peakGain, releaseStart);
        }
        gain.gain.exponentialRampToValueAtTime(0.001, noteEnd);
        oscillator.connect(gain);
        if (outputFilter) {
          gain.connect(outputFilter);
        } else {
          Tone.connect(gain as any, this.channels.guitar);
        }
        oscillator.start(time);
        oscillator.stop(noteEnd + 0.05);
        this.trackOscillator(oscillator);
      });

      if (outputFilter) {
        const disconnectDelay = Math.max(0, (time + audibleDuration + 0.1 - Tone.now()) * 1000);
        const timeout = window.setTimeout(() => {
          outputFilter.disconnect();
          const filterIndex = this.filters.indexOf(outputFilter);
          if (filterIndex !== -1) this.filters.splice(filterIndex, 1);
          const timeoutIndex = this.timeouts.indexOf(timeout);
          if (timeoutIndex !== -1) this.timeouts.splice(timeoutIndex, 1);
        }, disconnectDelay);
        this.timeouts.push(timeout);
      }
    } catch (err) {
      console.error('Ошибка воспроизведения гитарной ноты:', err);
    }
  }

  // ============================================
  // 🎻 ВОСПРОИЗВЕДЕНИЕ БАСА
  // ============================================
  public playBassNote(note: string | number, duration: Tone.Unit.Time, time?: Tone.Unit.Time, velocity: number = 0.9) {
    const t = time || Tone.now();
    if (this.bassSampler && this.bassSampler.loaded) {
      this.bassSampler.triggerAttackRelease(note, duration, t, velocity);
    } else {
      this.bassSynth.triggerAttackRelease(note, duration, t, velocity);
    }
  }

  // ============================================
  // 🥁 ВОСПРОИЗВЕДЕНИЕ БАРАБАНОВ
  // ============================================
  public playDrumHit(type: 'kick' | 'snare' | 'hihat' | 'crash' | 'ride' | 'tom', time?: Tone.Unit.Time, velocity?: number) {
    const vel = velocity || 0.8;
    const t = (time ?? Tone.now()) as number;
    const defaultTime = Math.max(t, Tone.now() + 0.0001);

    const noteMap: Record<string, string> = {
      kick: 'C1', snare: 'D1', hihat: 'F#1', crash: 'A1', ride: 'E1', tom: 'G1'
    };

    // Если сэмплер загружен — используем его
    if (this.drumSampler && this.drumSampler.loaded) {
      const note = noteMap[type];
      if (note) {
        this.drumSampler.triggerAttackRelease(note, 0.2, defaultTime, vel);
        return;
      }
    }

    // Fallback на синтезаторы
    switch (type) {
      case 'kick': this.drumKick.triggerAttackRelease(60, 0.2, defaultTime, vel); break;
      case 'snare': this.drumSnare.triggerAttackRelease(0.15, defaultTime, vel); break;
      case 'hihat': this.drumHihat.triggerAttackRelease(0.05, defaultTime, vel * 0.6); break;
      case 'crash': this.drumCrash.triggerAttackRelease(0.4, defaultTime, vel * 0.7); break;
      case 'ride': this.drumRide.triggerAttackRelease(0.2, defaultTime, vel * 0.8); break;
      case 'tom': this.drumTom.triggerAttackRelease(80, 0.15, defaultTime, vel * 0.9); break;
    }
  }

public playMetronome(time: Tone.Unit.Time, isAccent: boolean = false) {
    const freq = isAccent ? 1000 : 800;
    this.metronomeSynth.triggerAttackRelease(freq, 0.05, time, 0.5);
  }

public async playBackingTrack(
  progression: string[],
  bpm: number,
  options: { loop?: boolean; backingLevel?: number; onBarChange?: (bar: number) => void } = {},
): Promise<void> {
  if (progression.length === 0) throw new Error('Backing track needs at least one chord.');
  if (!Number.isFinite(bpm) || bpm <= 0) throw new RangeError('Backing track BPM must be a positive number.');
  const chords = progression.map(chord => this.getBackingChord(chord));
  const loop = options.loop ?? true;
  const backingLevel = Math.max(0, Math.min(1, options.backingLevel ?? 0.3));
  const backingVelocity = backingLevel * 0.7;
  const guitarVelocity = Math.min(1, backingLevel * 1.15);
  this.stopBackingTrack();
  const generation = this.backingTrackGeneration;
  await this.init();
  if (generation !== this.backingTrackGeneration) return;
  const beatSeconds = 60 / bpm;
  let bar = 0;
  const playBar = () => {
    if (generation !== this.backingTrackGeneration) return;
    if (!loop && bar >= chords.length) {
      this.backingTrackTimer = null;
      return;
    }

    const chord = chords[bar % chords.length];
    const startTime = Tone.now() + 0.03;
    options.onBarChange?.(bar % chords.length);
    const chordNotes = chord.intervals.map(interval => Tone.Frequency(`${chord.rootName}3`).transpose(interval).toNote());
    this.playBassNote(`${chord.rootName}2`, `${beatSeconds * 1.8}s`, startTime, backingVelocity);
    this.playBassNote(
      Tone.Frequency(`${chord.rootName}2`).transpose(7).toNote(),
      `${beatSeconds * 1.8}s`,
      startTime + beatSeconds * 2,
      backingVelocity,
    );
    for (const beat of [0, 2]) {
      this.playGuitarChord(chordNotes, beatSeconds * 1.65, startTime + beatSeconds * beat, guitarVelocity);
    }
    for (let beat = 0; beat < 4; beat++) {
      this.playMetronome(startTime + beat * beatSeconds, beat === 0);
    }

    bar++;
    this.backingTrackTimer = window.setTimeout(playBar, beatSeconds * 4 * 1000);
  };

  playBar();
}

public stopBackingTrack(): void {
  this.backingTrackGeneration++;
  if (this.backingTrackTimer !== null) {
    window.clearTimeout(this.backingTrackTimer);
    this.backingTrackTimer = null;
  }
}

private getBackingChord(chordName: string): { rootName: string; intervals: number[] } {
  const chord = parseChord(chordName);
  if (!chord) throw new Error(`Unsupported backing-track chord: ${chordName}`);
  return { rootName: chord.rootName, intervals: chord.intervals };
}

// ============================================
  // ⏹ АВАРИЙНАЯ ОСТАНОВКА
  // ============================================
  public stopAll() {
  this.stopBackingTrack();
    Tone.Transport.stop();
    Tone.Transport.cancel(0);

    try { this.guitarSynth.releaseAll(); } catch(_) {}
    try { this.bassSynth.triggerRelease(Tone.now()); } catch(_) {}
    try { this.stringsSynth.releaseAll(); } catch(_) {}
    try { this.pianoSynth.releaseAll(); } catch(_) {}
    try { this.drumSampler?.releaseAll(); } catch(_) {}
    try { this.guitarSampler?.releaseAll(); } catch(_) {}
    try { this.bassSampler?.releaseAll(); } catch(_) {}
    try { this.drumKick.triggerRelease(Tone.now()); } catch(_) {}
    try { this.drumSnare.triggerRelease(Tone.now()); } catch(_) {}
    try { this.drumHihat.triggerRelease(Tone.now()); } catch(_) {}
    try { this.drumCrash.triggerRelease(Tone.now()); } catch(_) {}
    try { this.drumRide.triggerRelease(Tone.now()); } catch(_) {}
    try { this.drumTom.triggerRelease(Tone.now()); } catch(_) {}

    // 🔥 Аварийное глушение master-канала: прибиваем уже запланированные
    // через Web Audio API ноты кратковременным отключением звука
    // (rampTo -Infinity, потом обратно к 0 через 100ms)
    // ⚠️ FIX: не читаем currentVol после rampTo(-Infinity) — иначе при повторных
    // вызовах stopAll в течение 100мс rampTo вернёт громкость к -Infinity и звук
    // залипнет навсегда. Кэшируем «хорошую» громкость заранее в setMasterVolume.
    try {
      const masterVol = this.channels.master;
      if (masterVol) {
        const restoreVol = this.lastKnownMasterVolume ?? 0; // 0 dB — дефолт в Tone
        masterVol.volume.rampTo(-Infinity, 0.01);
        if (this.masterMuteTimer) clearTimeout(this.masterMuteTimer);
        this.masterMuteTimer = window.setTimeout(() => {
          try {
            masterVol.volume.rampTo(restoreVol, 0.05);
          } catch(_) {}
        }, 100);
      }
    } catch(_) {}

    this.oscillators.forEach(osc => {
      try { osc.stop(); osc.disconnect(); } catch(_) {}
    });
    this.oscillators = [];

    this.filters.forEach(filter => {
      try { filter.disconnect(); } catch (_) {}
    });
    this.filters = [];

    this.timeouts.forEach(clearTimeout);
    this.timeouts = [];
  }

  public async init() {
    await Tone.start();
    
    // 🔥 Flush отложенных EQ команд (накопленных пока контекст был suspended)
    if (this.pendingEQ.length > 0) {
      const filterMap = {
        low: this.eqLow,
        mid: this.eqMid,
        high: this.eqHigh,
      };
      for (const cmd of this.pendingEQ) {
        const filter = filterMap[cmd.band];
        if (filter) {
          try {
            filter.gain.rampTo(cmd.value, 0.05);
          } catch (_) {}
        }
      }
      this.pendingEQ = [];
      console.log('🎚️ Applied pending EQ settings');
    }

    // ⏳ Ждём загрузки сэмплов, чтобы гитара играла сэмплами, а не синтезатором
    try {
      await Promise.all([
        this.ensureDrumSampler(),
        this.ensureGuitarAndBassSamplers()
      ]);
      console.log('✅ Все сэмплы загружены (гитара, бас, барабаны)');
    } catch (err) {
      console.warn('⚠️ Некоторые сэмплы не загрузились, используем фоллбек:', err);
    }
    
    console.log('✅ AudioManager инициализирован и подключен к микшеру');
  }
}

export const audioManager = AudioManager.getInstance();