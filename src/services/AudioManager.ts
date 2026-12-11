// src/services/AudioManager.ts

import * as Tone from 'tone';
import { playPluckedGuitarChord, type PluckedGuitarNote } from '../utils/pluckedGuitarChord';
import { parseChord } from '../utils/chordMath';
import { applyGain, equalizeLevels, measureLevel, type SampleLevel } from './sampleLevels';
import {
  getSoundScheme,
  readStoredSoundSchemeId,
  storeSoundSchemeId,
  type SampleSet,
  type SoundScheme,
} from './soundSchemes';

export type GuitarSoundMode = 'samples' | 'synth';

/** Канал микшера, в котором играет набор образцов. */
type SampleChannel = 'guitar' | 'chords' | 'bass' | 'drums';

/** Роль инструмента, сыгравшего ноту. */
export type NoteRole = 'guitar' | 'chords' | 'bass' | 'drums';

/**
 * Событие ноты — для анимации вибрания струн.
 *
 * Интерфейсу не нужен сам звук, а факт: какая нота зазвучала, насколько
 * сильно и когда.  По этому струны на грифе начинают вибрировать.
 */
export interface NoteEvent {
  /** Нота с октавой: «E2», «A4». */
  note: string;
  /** Частота, Гц. */
  frequency: number;
  /** Сила удара, 0…1. */
  velocity: number;
  /** Длительность, с. */
  duration: number;
  /** Роль инструмента. */
  role: NoteRole;
  /** Когда нота зазвучала (время Tone.js). */
  time: Tone.Unit.Time;
  /** Через сколько секунд нота реально зазвучит. */
  delay: number;
}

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
  /** Сэмплер аккордов: в схеме №1 он тот же, что у гитары, в №2 — бридж. */
  public chordSampler: Tone.Sampler | null = null;

  private samplerPromises = new Map<string, Promise<void>>();
  private samplersByKey = new Map<string, Tone.Sampler>();
  /** Наборы образцов, которые загрузились и готовы к игре. */
  private readyBanks = new Set<string>();
  /** Текущая звуковая схема: набор образцов для каждого инструмента. */
  private scheme: SoundScheme = getSoundScheme(readStoredSoundSchemeId());

  // 🎚️ Микшерные каналы
  private channels: Record<string, Tone.Volume> = {};

  // 🎚️ EQ фильтры (3-полосный эквалайзер на мастер-канале)
  private eqLow: Tone.BiquadFilter | null = null;
  private eqMid: Tone.BiquadFilter | null = null;
  private eqHigh: Tone.BiquadFilter | null = null;

  // 📊 Ссылки на осцилляторы для Web Audio API
  private oscillators: OscillatorNode[] = [];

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
      chords: new Tone.Volume(6), // Аккорды: раньше играли в гитарном канале (+6 дБ),
                                  // теперь у них свой канал — с тем же уровнем,
                                  // чтобы микс не изменился.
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
  /**
   * Создать сэмплер для набора образцов.
   *
   * Сэмплеры кэшируются по папке И каналу: в схеме №1 гитара и аккорды
   * берут образцы из одной папки, но играют в разных каналах микшера —
   * значит, нужны два экземпляра, иначе аккорды слышно в гитарном канале.
   *
   * Файлы грузим сами (см. loadSamples), а не отдаём их Tone.Sampler:
   * только так можно замерить громкость записей и выровнять их между
   * собой до того, как образец попадёт в микс.
   */
  private ensureSamplerFor(set: SampleSet, channel: Tone.Volume, channelKey: string): Tone.Sampler {
    const key = `${set.folder}|${channelKey}`;
    const existing = this.samplersByKey.get(key);
    if (existing) return existing;

    const sampler = new Tone.Sampler({ urls: {} }).connect(channel);
    this.samplersByKey.set(key, sampler);

    let resolveReady!: () => void;
    const ready = new Promise<void>(resolve => { resolveReady = resolve; });
    this.samplerPromises.set(key, ready);

    void this.loadSamples(sampler, set, key).then(resolveReady, resolveReady);
    // Страховка: если образцы не пришли, ждать дальше бессмысленно —
    // играем синтезатором.
    window.setTimeout(() => resolveReady(), 10000);
    return sampler;
  }

  /**
   * Загрузить образцы набора в сэмплер.
   *
   * Файлы скачиваются и декодируются здесь, а не внутри Tone.Sampler:
   * так можно замерить громкость каждой записи и выровнять образцы между
   * собой (см. sampleLevels) — записи двенадцатого лада сделаны в
   * несколько раз тише открытых струн, и без выравнивания верхние ноты
   * на грифе почти не слышно.
   */
  private async loadSamples(sampler: Tone.Sampler, set: SampleSet, key: string): Promise<void> {
    const notes = Object.keys(set.files);
    const loaded = await Promise.all(notes.map(async note => {
      try {
        const url = `./samples/${encodeURIComponent(set.folder)}/${set.files[note]}`;
        const buffer = await Tone.ToneAudioBuffer.load(url);
        return { note, buffer };
      } catch {
        // Файл не пришёл — этой ноты просто не будет в сэмплере.
        return null;
      }
    }));

    const levels: Record<string, SampleLevel> = {};
    loaded.forEach(entry => {
      if (entry) levels[entry.note] = measureLevel(entry.buffer);
    });
    const gains = set.equalizeLevels ? equalizeLevels(levels) : {};

    loaded.forEach(entry => {
      if (!entry) return;
      applyGain(entry.buffer, gains[entry.note] ?? 1);
      sampler.add(entry.note as Tone.Unit.Note, entry.buffer);
    });

    this.readyBanks.add(key);
  }

  /** Ключ набора образцов для канала микшера. */
  private bankKey(channelKey: SampleChannel): string {
    const set = channelKey === 'guitar' ? this.scheme.guitar
      : channelKey === 'chords' ? this.scheme.chords
      : channelKey === 'bass' ? this.scheme.bass
      : this.scheme.drums;
    return `${set.folder}|${channelKey}`;
  }

  /**
   * Готовы ли образцы канала к игре.
   *
   * У Tone.Sampler признак готовности — общий, по всем буферам сразу, а
   * у нас образцы добавляются в сэмплер по мере загрузки. Поэтому
   * готовность считаем сами.
   */
  private isBankReady(channelKey: SampleChannel): boolean {
    return this.readyBanks.has(this.bankKey(channelKey));
  }

  /** Создать сэмплеры по текущей звуковой схеме и дождаться их загрузки. */
  private async ensureSamplers(): Promise<void> {
    const scheme = this.scheme;
    this.guitarSampler = this.ensureSamplerFor(scheme.guitar, this.channels.guitar, 'guitar');
    // Аккорды — в свой канал: иначе фейдер CHORDS в микшере ничего не
    // делает, а аккорды завязаны с соло-гитарой.
    this.chordSampler = this.ensureSamplerFor(scheme.chords, this.channels.chords, 'chords');
    this.bassSampler = this.ensureSamplerFor(scheme.bass, this.channels.bass, 'bass');
    this.drumSampler = this.ensureSamplerFor(scheme.drums, this.channels.drums, 'drums');

    await Promise.all([
      `${scheme.guitar.folder}|guitar`,
      `${scheme.chords.folder}|chords`,
      `${scheme.bass.folder}|bass`,
      `${scheme.drums.folder}|drums`,
    ].map(key => this.samplerPromises.get(key)));
  }

  /** Освободить сэмплеры — нужно при смене звуковой схемы. */
  private disposeSamplers(): void {
    this.samplersByKey.forEach(sampler => {
      try { sampler.dispose(); } catch { /* сэмплер мог быть уже освобождён */ }
    });
    this.samplersByKey.clear();
    this.samplerPromises.clear();
    this.readyBanks.clear();
    this.guitarSampler = null;
    this.chordSampler = null;
    this.bassSampler = null;
    this.drumSampler = null;
  }

  /**
   * Переключить звуковую схему.
   *
   * Схема действует на все звуки сайта: образцы пересоздаются, и гриф,
   * соло-генератор, тренажёр слуха и легендарные соли начинают звучать
   * по-новому.
   */
  public async setSoundScheme(id: string): Promise<void> {
    const next = getSoundScheme(id);
    if (next.id === this.scheme.id) return;
    this.scheme = next;
    storeSoundSchemeId(next.id);
    this.disposeSamplers();
    await this.init();
  }

  /** Текущая звуковая схема. */
  public get soundScheme(): SoundScheme {
    return this.scheme;
  }

  // ============================================
  // 🎜 СОБЫТИЯ НОТ (ДЛЯ ВИБРАЦИИ СТРУН)
  // ============================================
  private noteListeners = new Set<(event: NoteEvent) => void>();

  /**
   * Подписаться на ноты.
   *
   * Возвращает отписку: интерфейс подписывается, когда гриф появился, и
   * отписывается, когда он ушёл.
   */
  public onNote(listener: (event: NoteEvent) => void): () => void {
    this.noteListeners.add(listener);
    return () => { this.noteListeners.delete(listener); };
  }

  /** Сообщить подписчикам о ноте. */
  private emitNote(event: Omit<NoteEvent, 'delay'>): void {
    // Нота может быть запланирована на будущее: вибрация должна начаться
    // ровно в момент звука, а не в момент планирования.
    const delay = Math.max(0, Tone.Time(event.time).toSeconds() - Tone.now());
    this.noteListeners.forEach(listener => {
      try {
        listener({ ...event, delay });
      } catch {
        // Слушатель не должен ломать звук.
      }
    });
  }


  // ============================================
  // 🎸 ВОСПРОИЗВЕДЕНИЕ ГИТАРЫ (ИСПРАВЛЕНО)
  // ============================================
  public playGuitarNote(noteOrFreq: string | number, duration: Tone.Unit.Time, time?: Tone.Unit.Time, velocity: number = 0.85) {
    const t = time || Tone.now();
    const noteName = typeof noteOrFreq === 'number' ? Tone.Frequency(noteOrFreq).toNote() : noteOrFreq;
    this.emitNote({
      note: noteName,
      frequency: typeof noteOrFreq === 'number' ? noteOrFreq : Tone.Frequency(noteOrFreq).toFrequency(),
      velocity,
      duration: Tone.Time(duration).toSeconds(),
      role: 'guitar',
      time: t,
    });

    // Если сэмплер загружен
    if (this.isBankReady('guitar')) {
      // ИСПРАВЛЕНИЕ: Конвертируем частоту (number) в строку-ноту, чтобы Sampler мог её проиграть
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

  /**
   * Ноты фразы: приложение владеет ими само, поэтому их можно снять.
   *
   * Сэмплер для этого не годится: в Tone.js у него конец ноты
   * запланирован заранее, и второй stop() игнорируется — такую ноту
   * прервать нельзя. Своя нота останавливается как угодно.
   */
  private phraseNotes: PluckedGuitarNote[] = [];

  /**
   * Нота фразы.
   *
   * Тот же plucked-гитар, каким играет аккордовая подложка, но у ноты
   * свой узел: её можно снять до того, как она зазвучала.
   */
  public playPhraseNote(pitch: string, durationSeconds: number, time: number, velocity: number = 0.75): void {
    this.prunePhraseNotes();

    this.emitNote({
      note: pitch,
      frequency: Tone.Frequency(pitch).toFrequency(),
      velocity,
      duration: durationSeconds,
      role: 'guitar',
      time,
    });

    const notes = playPluckedGuitarChord({
      context: this.getAudioContext(),
      frequencies: [Tone.Frequency(pitch).toFrequency()],
      startTime: time,
      duration: durationSeconds,
      velocity,
      strumDelay: 0,
      connect: gain => Tone.connect(gain as any, this.channels.guitar),
    });
    this.phraseNotes.push(...notes);
  }

  /**
   * Снять ноты фразы: и те, что уже звучат, и те, что запланированы
   * на будущее.
   *
   * Важно снимать только ноты фразы: весь гитарный канал трогать нельзя —
   * там же играет аккордовая подложка и ноты, выбранные на грифе.
   */
  public stopPhraseNotes(time?: Tone.Unit.Time): void {
    const now = time !== undefined ? Tone.Time(time).toSeconds() : Tone.now();
    const notes = this.phraseNotes.splice(0);
    notes.forEach(note => {
      try {
        if (note.startTime <= now) {
          // Нота уже звучит — гасим её мягко.
          const param = note.gain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
          if (typeof param.cancelAndHoldAtTime === 'function') {
            param.cancelAndHoldAtTime(now);
          } else {
            param.cancelScheduledValues(now);
            param.setValueAtTime(param.value, now);
          }
          param.exponentialRampToValueAtTime(0.0001, now + 0.06);
          note.oscillator.stop(now + 0.08);
        } else {
          // Нота ещё не началась — отменяем её совсем.
          note.oscillator.stop(now);
        }
      } catch { /* узел мог уже завершиться */ }
    });
  }

  /** Убрать ноты фразы, которые уже отзвучали. */
  private prunePhraseNotes(): void {
    const now = Tone.now();
    this.phraseNotes = this.phraseNotes.filter(note => note.endTime > now);
  }

  /**
   * Проигрывание ноты солиста.
   *
   * Приёмов (бенд, слайд, вибрато, хаммер-он) здесь нет: семпл гитары их
   * не передаёт, а синтетическая имитация звучала не как гитара. Нота звучит
   * как нота — высота, длительность, динамика.
   */
  public playGuitarNoteAt(
    freq: number,
    duration: number,
    time: number,
    velocity: number,
    soundMode: GuitarSoundMode = 'samples',
  ): void {
    this.emitNote({
      note: Tone.Frequency(freq).toNote(),
      frequency: freq,
      velocity,
      duration,
      role: 'guitar',
      time,
    });

    if (soundMode === 'synth') {
      this.playWebAudioGuitarNote(freq, duration, time, velocity, 'electro-lead');
      return;
    }

    if (this.isBankReady('guitar')) {
      this.guitarSampler.triggerAttackRelease(
        Tone.Frequency(freq).toNote(),
        duration,
        time,
        velocity,
      );
      return;
    }

    this.playWebAudioGuitarNote(freq, duration, time, velocity);
  }

  public playGuitarChord(notes: string[], duration: number, time?: number, velocity: number = 0.2): void {
    try {
      const startTime = time ?? Tone.now() + 0.05;

      // Аккорд — это полифония: каждая нота тянет свою струну.
      notes.forEach((note, index) => {
        this.emitNote({
          note,
          frequency: Tone.Frequency(note).toFrequency(),
          velocity,
          duration: Tone.Time(duration).toSeconds(),
          role: 'chords',
          time: startTime + index * 0.025,
        });
      });

      if (this.isBankReady('chords')) {
        notes.forEach((note, index) => {
          this.chordSampler?.triggerAttackRelease(note, duration, startTime + index * 0.025, velocity);
        });
        return;
      }

      const plucked = playPluckedGuitarChord({
        context: this.getAudioContext(),
        frequencies: notes.map(note => Tone.Frequency(note).toFrequency()),
        startTime,
        duration,
        velocity,
        strumDelay: 0.05,
        connect: gain => Tone.connect(gain as any, this.channels.chords),
      });
      plucked.forEach(note => this.trackOscillator(note.oscillator));
    } catch (error) {
      console.error('Ошибка воспроизведения гитарного аккорда:', error);
    }
  }

  public playWebAudioGuitarNote(
    freq: number,
    duration: number,
    startTime?: number,
    velocity: number = 0.85,
    voice: 'guitar' | 'electro-lead' = 'guitar',
  ): void {
    const ctx = this.getAudioContext();
    // ✅ FIX: Используем Tone.now() вместо ctx.currentTime (рассинхрон!)
    const time = startTime ?? Tone.now() + 0.05;

    try {
      const audibleDuration = duration;
      const isElectroLead = voice === 'electro-lead';
      const oscillatorSpecs: { frequencyMultiplier: number; level: number; detuneCents: number }[] = isElectroLead
        ? [
            { frequencyMultiplier: 1, level: 0.72, detuneCents: -8 },
            { frequencyMultiplier: 1, level: 0.72, detuneCents: 8 },
            { frequencyMultiplier: 2, level: 0.16, detuneCents: 0 },
          ]
        : [
            { frequencyMultiplier: 1, level: 0.95, detuneCents: 0 },
            { frequencyMultiplier: 2, level: 0.3, detuneCents: 0 },
            { frequencyMultiplier: 1.25, level: 0.2, detuneCents: 0 },
          ];

      oscillatorSpecs.forEach((spec, index) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteEnd = time + audibleDuration * (isElectroLead ? 1 : index === 0 ? 1 : index === 1 ? 0.8 : 0.6);
        const attackDuration = Math.min(0.01, audibleDuration * 0.2);
        const baseFrequency = freq * spec.frequencyMultiplier;

        oscillator.type = isElectroLead ? 'sawtooth' : index === 0 ? 'triangle' : index === 1 ? 'sawtooth' : 'sine';
        oscillator.detune.setValueAtTime(spec.detuneCents, time);
        oscillator.frequency.setValueAtTime(baseFrequency, time);

        gain.gain.setValueAtTime(0, time);
        const peakGain = velocity * spec.level;
        gain.gain.linearRampToValueAtTime(peakGain, time + attackDuration);
        const releaseDuration = Math.min(0.12, audibleDuration * 0.25);
        const releaseStart = noteEnd - releaseDuration;
        if (isElectroLead && releaseStart > time + attackDuration) {
          gain.gain.setValueAtTime(peakGain, releaseStart);
        }
        gain.gain.exponentialRampToValueAtTime(0.001, noteEnd);
        oscillator.connect(gain);
        Tone.connect(gain as any, this.channels.guitar);
        oscillator.start(time);
        oscillator.stop(noteEnd + 0.05);
        this.trackOscillator(oscillator);
      });
    } catch (err) {
      console.error('Ошибка воспроизведения гитарной ноты:', err);
    }
  }

  // ============================================
  // 🎸 СЛУЖЕБНЫЕ ЗВУКИ (ГРИФ, ГАММЫ, АККОРДЫ)
  // ============================================

  /**
   * Загрузить гитарные образцы заранее.
   *
   * Контекст Tone запускается только после жеста пользователя, а образцы
   * грузить можно и раньше. Без этого первый клик по грифу играл бы
   * синтезом, а не гитарой.
   *
   * Образцы не только создаются, но и записываются в `guitarSampler` и
   * `chordSampler`: служебные звуки играют именно через них, и без этого
   * они уходили бы в синтез-фолбэк, пока образцы грузятся.
   */
  public preloadGuitarSamples(): void {
    const scheme = this.scheme;
    this.guitarSampler = this.ensureSamplerFor(scheme.guitar, this.channels.guitar, 'guitar');
    this.chordSampler = this.ensureSamplerFor(scheme.chords, this.channels.chords, 'chords');
  }

  /**
   * Запустить контекст Tone, если он ещё спит.
   *
   * Браузеры не пускают звук без жеста пользователя, а служебные звуки
   * играются по клику — значит контекст надо поднимать прямо здесь, иначе
   * первый звук пропадёт.
   */
  private ensureContextRunning(): void {
    if (Tone.getContext().state === 'suspended') {
      void Tone.start();
    }
  }

  /**
   * Служебная нота: образец гитары текущей схемы на точной высоте.
   *
   * Высота всегда точная: Tone.js переносит образец на нужную ноту сам —
   * берёт ближайший сэмпл и меняет скорость воспроизведения (playbackRate)
   * так, чтобы получилась ровно запрошенная высота, а не приблизительная.
   *
   * Событие ноты не отправляется: служебный звук не должен дёргать вибрацию
   * струн — гриф и так дрожит той струной, которую нажали.
   */
  public playServiceNote(freq: number, duration: number, velocity = 0.2, time?: number): void {
    this.ensureContextRunning();
    const when = time ?? Tone.now() + 0.02;

    if (this.isBankReady('guitar')) {
      this.guitarSampler.triggerAttackRelease(
        Tone.Frequency(freq).toNote(),
        duration,
        when,
        velocity,
      );
      return;
    }

    // Образцы ещё не пришли — играем синтезом, но подтягиваем загрузку,
    // чтобы следующий звук уже был гитарой.
    this.preloadGuitarSamples();
    this.playWebAudioGuitarNote(freq, duration, when, velocity);
  }

  /**
   * Служебная последовательность нот — гамма или арпеджио.
   */
  public playServiceSequence(
    freqs: number[],
    noteDuration: number,
    velocity = 0.12,
    spacing = 0.15,
  ): void {
    const start = Tone.now() + 0.02;
    freqs.forEach((freq, index) => {
      this.playServiceNote(freq, noteDuration, velocity, start + index * spacing);
    });
  }

  /**
   * Служебный аккорд: образцы аккордов схемы на точной высоте.
   *
   * В схеме №2 это электрогитара у бриджа, в №1 — акустическая гитара.
   */
  public playServiceChord(freqs: number[], duration: number, velocity = 0.2, time?: number): void {
    this.ensureContextRunning();
    const when = time ?? Tone.now() + 0.02;

    if (this.isBankReady('chords')) {
      freqs.forEach((freq, index) => {
        this.chordSampler?.triggerAttackRelease(
          Tone.Frequency(freq).toNote(),
          duration,
          when + index * 0.025,
          velocity,
        );
      });
      return;
    }

    this.preloadGuitarSamples();
    const plucked = playPluckedGuitarChord({
      context: this.getAudioContext(),
      frequencies: freqs,
      startTime: when,
      duration,
      velocity,
      strumDelay: 0.05,
      connect: gain => Tone.connect(gain as any, this.channels.chords),
    });
    plucked.forEach(note => this.trackOscillator(note.oscillator));
  }

  // ============================================
  // 🎻 ВОСПРОИЗВЕДЕНИЕ БАСА
  // ============================================
  public playBassNote(note: string | number, duration: Tone.Unit.Time, time?: Tone.Unit.Time, velocity: number = 0.9) {
    const t = time || Tone.now();
    if (this.isBankReady('bass')) {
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
    if (this.isBankReady('drums')) {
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
    try { this.chordSampler?.releaseAll(); } catch { /* уже освобождён */ }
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
  }

  /**
   * Подготовить звук.
   *
   * `waitForSamples: false` — не ждать образцы: фразе они не нужны, и
   * ожидание загрузки делало первое нажатие «Слушать» пустым.
   */
  public async init(options: { waitForSamples?: boolean } = {}) {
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
    const samples = this.ensureSamplers()
      .then(() => { console.log('✅ Все сэмплы загружены (гитара, бас, барабаны)'); })
      .catch(err => { console.warn('⚠️ Некоторые сэмплы не загрузились, используем фоллбек:', err); });
    if (options.waitForSamples === false) return;
    await samples;
    
    console.log('✅ AudioManager инициализирован и подключен к микшеру');
  }
}

export const audioManager = AudioManager.getInstance();