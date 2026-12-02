export interface BarreAssignment {
  fret: number;
  strings: number[];
}

export interface FingeringAssignment {
  fingers: number[];
  barre?: BarreAssignment;
  mutedStrings: number[];
  playable: boolean;
}

export function assignFingering(frets: readonly (number | null | 'x')[]): FingeringAssignment {
  const fingers = Array<number>(frets.length).fill(0);
  const mutedStrings = frets.flatMap((fret, string) => fret === null || fret === 'x' ? [string] : []);

  const played = frets
    .map((fret, string) => ({ fret, string }))
    .filter((item): item is { fret: number; string: number } =>
      typeof item.fret === 'number' && item.fret > 0,
    );
  if (played.length === 0) {
    return { fingers, barre: undefined, mutedStrings, playable: true };
  }

  const lowestFret = Math.min(...played.map(item => item.fret));
  const lowestStrings = played.filter(item => item.fret === lowestFret).map(item => item.string);

  let barre: BarreAssignment | undefined;
  if (lowestStrings.length >= 2) {
    const sortedStrings = [...lowestStrings].sort((left, right) => left - right);
    const firstString = sortedStrings[0];
    const lastString = sortedStrings[sortedStrings.length - 1];
    const canSpanHigherFrets = Array.from(
      { length: lastString - firstString + 1 },
      (_, index) => firstString + index,
    ).every(string => typeof frets[string] === 'number');

    if (canSpanHigherFrets) {
      barre = { fret: lowestFret, strings: Array.from(
        { length: lastString - firstString + 1 },
        (_, index) => firstString + index,
      ) };
    } else {
      const contiguousRuns: number[][] = [];
      sortedStrings.forEach(string => {
        const current = contiguousRuns[contiguousRuns.length - 1];
        if (current && current[current.length - 1] === string - 1) current.push(string);
        else contiguousRuns.push([string]);
      });
      const longestRun = contiguousRuns.sort((left, right) => right.length - left.length)[0];
      if (longestRun.length >= 2) barre = { fret: lowestFret, strings: longestRun };
    }

    if (barre) {
      lowestStrings
        .filter(string => barre?.strings.includes(string))
        .forEach(string => { fingers[string] = 1; });
    }
  }

  const assignedStrings = new Set(
    barre
      ? played
        .filter(item => item.fret === lowestFret && barre?.strings.includes(item.string))
        .map(item => item.string)
      : [],
  );
  const remaining = played
    .filter(item => !assignedStrings.has(item.string))
    .sort((left, right) => left.fret - right.fret || left.string - right.string);

  let nextFinger = barre ? 2 : 1;
  let playable = true;
  for (const item of remaining) {
    if (fingers[item.string] !== 0) continue;
    if (nextFinger > 4) {
      playable = false;
      break;
    }
    fingers[item.string] = nextFinger++;
  }

  return {
    fingers,
    barre: barre ? { fret: barre.fret, strings: barre.strings } : undefined,
    mutedStrings,
    playable,
  };
}
