/*
 * Calm Agent Sounds: the recipes.
 *
 * Two packs share every recipe and differ in their instruments and room:
 *   - calm-studio: marimba, felt and kalimba in a warm room
 *   - calm-glass:  glass, celesta and bell in a larger, airy room
 * One key (D major pentatonic), two variants per category, so repeated events don't sound mechanical.
 * Loudness (LUFS, ITU-R BS.1770) follows how much attention an event deserves: input.required is the clearest,
 * task.progress barely there.
 *
 * Categories follow CESP v1.0 (https://github.com/PeonPing/openpeon). There is no user.spam sound:
 * a calm pack does not scold.
 */
import { buffer, hz, strike, tone } from './engine.mjs';

export const PACKS = {
  'calm-studio': {
    displayName: 'Calm Studio',
    description: 'Quiet, warm notification sounds for long coding sessions: marimba, felt and kalimba. Original, synthesized in code.',
    tags: ['calm', 'minimal', 'instrumental', 'original', 'marimba'],
    lead: 'marimba',
    pad: 'felt',
    chime: 'kalimba',
    dull: 'felt',
    bright: 0.7,
    space: { mix: 0.16, room: 0.7, damp: 0.5 },
  },
  'calm-glass': {
    displayName: 'Calm Glass',
    description: 'Quiet, airy notification sounds for long coding sessions: glass, celesta and bell. Original, synthesized in code.',
    tags: ['calm', 'minimal', 'instrumental', 'original', 'glass'],
    lead: 'glass',
    pad: 'celesta',
    chime: 'bell',
    dull: 'marimba',
    bright: 1,
    space: { mix: 0.2, room: 0.78, damp: 0.3 },
  },
};

const N = hz;

function shot(seconds, draw) {
  return (p) => {
    const out = buffer(seconds + 1.2);
    draw(out, p);
    return out;
  };
}

/** Notes struck one after another: [note, time, gain, length] */
function notes(o, p, instrument, list, bright = p.bright) {
  list.forEach(([note, at, gain, length], i) => strike(o, { at, freq: N(note), instrument, gain, length, bright, seed: i + 1 }));
}

export const CATEGORIES = {
  'session.start': {
    lufs: -20,
    variants: [
      {
        label: 'Four rising notes',
        render: shot(1.2, (o, p) => {
          notes(o, p, p.lead, [['D5', 0, 0.5, 0.5], ['F#5', 0.09, 0.5, 0.5], ['A5', 0.18, 0.55, 0.5], ['D6', 0.27, 0.7, 1]]);
          strike(o, { at: 0.27, freq: N('D4'), instrument: p.pad, gain: 0.25, length: 1, bright: p.bright, seed: 9 });
        }),
      },
      {
        label: 'Four rising chimes',
        render: shot(1.2, (o, p) => notes(o, p, p.chime, [['A4', 0, 0.45, 0.6], ['D5', 0.1, 0.5, 0.6], ['E5', 0.2, 0.5, 0.6], ['A5', 0.3, 0.7, 1]])),
      },
    ],
  },
  'task.acknowledge': {
    lufs: -24,
    variants: [
      { label: 'One short chime', render: shot(0.4, (o, p) => notes(o, p, p.chime, [['A5', 0, 0.8, 0.3]])) },
      { label: 'One short note', render: shot(0.4, (o, p) => notes(o, p, p.lead, [['D6', 0, 0.8, 0.3]])) },
    ],
  },
  'task.complete': {
    lufs: -18,
    variants: [
      {
        label: 'Three rising chimes over a low note',
        render: shot(1.4, (o, p) => {
          notes(o, p, p.chime, [['D6', 0, 0.5, 0.5], ['F#6', 0.07, 0.5, 0.5], ['A6', 0.14, 0.7, 1.2]]);
          strike(o, { at: 0.14, freq: N('D5'), instrument: p.pad, gain: 0.3, length: 0.9, bright: p.bright, seed: 9 });
        }),
      },
      {
        label: 'Three rising notes and a sparkle',
        render: shot(1.4, (o, p) => {
          notes(o, p, p.lead, [['A5', 0, 0.5, 0.5], ['D6', 0.07, 0.55, 0.5], ['F#6', 0.14, 0.7, 1.1]]);
          strike(o, { at: 0.32, freq: N('B6'), instrument: p.chime, gain: 0.2, length: 0.6, bright: p.bright, seed: 9 });
        }),
      },
    ],
  },
  'task.error': {
    lufs: -20,
    variants: [
      {
        label: 'Two low falling notes',
        render: shot(0.9, (o, p) => {
          notes(o, p, p.dull, [['E5', 0, 0.7, 0.5], ['C5', 0.12, 0.8, 0.8]], p.bright * 0.8);
          tone(o, { at: 0, dur: 0.1, freq: 190, to: 120, attack: 0.003, release: 0.07, gain: 0.25 });
        }),
      },
      {
        label: 'A falling, unresolved pair',
        render: shot(0.9, (o, p) => notes(o, p, p.dull, [['D5', 0, 0.7, 0.5], ['Bb4', 0.13, 0.8, 0.8]], p.bright * 0.8)),
      },
    ],
  },
  'input.required': {
    lufs: -17,
    variants: [
      {
        label: 'Two calls of two notes',
        render: shot(1.3, (o, p) => notes(o, p, p.chime, [['A5', 0, 0.6, 0.4], ['D6', 0.11, 0.7, 0.5], ['A5', 0.42, 0.6, 0.4], ['D6', 0.53, 0.75, 0.9]])),
      },
      {
        label: 'A call that rises like a question',
        render: shot(1.3, (o, p) => notes(o, p, p.chime, [['D6', 0, 0.6, 0.4], ['F#6', 0.11, 0.65, 0.5], ['D6', 0.42, 0.6, 0.4], ['A6', 0.53, 0.75, 0.9]])),
      },
    ],
  },
  'resource.limit': {
    lufs: -21,
    variants: [
      { label: 'The same low note twice', render: shot(0.9, (o, p) => notes(o, p, p.dull, [['A4', 0, 0.7, 0.5], ['A4', 0.18, 0.6, 0.7]], p.bright * 0.7)) },
      { label: 'A deep note twice', render: shot(0.9, (o, p) => notes(o, p, p.dull, [['D4', 0, 0.7, 0.6], ['D4', 0.2, 0.6, 0.8]], p.bright * 0.7)) },
    ],
  },
  'session.end': {
    lufs: -21,
    variants: [
      { label: 'Four falling notes', render: shot(1.2, (o, p) => notes(o, p, p.lead, [['D6', 0, 0.55, 0.5], ['A5', 0.1, 0.55, 0.5], ['F#5', 0.2, 0.55, 0.5], ['D5', 0.3, 0.65, 1]])) },
      { label: 'Three falling chimes', render: shot(1.2, (o, p) => notes(o, p, p.chime, [['A5', 0, 0.55, 0.6], ['E5', 0.12, 0.55, 0.6], ['D5', 0.24, 0.65, 1]])) },
    ],
  },
  'task.progress': {
    lufs: -26,
    variants: [
      { label: 'A soft double tick', render: shot(0.3, (o, p) => notes(o, p, 'wood', [['B5', 0, 0.6, 0.3], ['E6', 0.06, 0.5, 0.3]])) },
      { label: 'A soft single note', render: shot(0.4, (o, p) => notes(o, p, p.pad, [['F#5', 0, 0.7, 0.35]])) },
    ],
  },
};

/** File name of a variant, e.g. task.complete, 0 -> task-complete-1.wav */
export const fileName = (category, index) => `${category.replace('.', '-')}-${index + 1}.wav`;
