import { describe, expect, it } from 'vitest';
import { initialState, workoutAsText } from './logic';
import type { AppState, SetEntry, Workout, WorkoutExercise } from './types';

const DAY = 86_400_000;
const T0 = new Date(2026, 10, 1, 17).getTime();
const T1 = new Date(2026, 10, 23, 17).getTime();

let n = 0;
function set(weight: string, reps: string, extra: Partial<SetEntry> = {}): SetEntry {
  return { id: `s${n++}`, weight, reps, rpe: '', done: true, ...extra };
}
function ex(exerciseId: string, sets: SetEntry[], extra: Partial<WorkoutExercise> = {}): WorkoutExercise {
  return { id: `e${n++}`, exerciseId, sets, ...extra };
}
function workout(id: string, name: string, at: number, exercises: WorkoutExercise[], extra: Partial<Workout> = {}): Workout {
  return { id, name, startedAt: at, finishedAt: at + 52 * 60_000, exercises, ...extra };
}

function state(): AppState {
  const s = initialState();
  const older = workout('w0', 'Push', T0, [ex('bench', [set('80', '8')]), ex('ohp', [set('40', '10')])]);
  const today = workout(
    'w1',
    'Push',
    T1,
    [
      ex('bench', [set('40', '10', { warmup: true }), set('85', '8'), set('80', '8'), set('80', '8'), set('80', '7', { tag: 'failure', rpe: '9' })], {
        note: 'Sæde 4',
      }),
      ex('ohp', [set('40', '10'), set('40', '10'), set('40', '10'), set('40', '', { done: false })]),
      ex('pullup', [set('10', '8'), set('', '6')]),
    ],
    { note: 'God dag' },
  );
  return { ...s, history: [today, older] };
}

describe('træning som tekst (#409)', () => {
  it('giver en læsbar tekst med sammenslåede sæt, rekord, failure, kropsvægt og note', () => {
    expect(workoutAsText(state(), 'w1')).toBe(
      [
        'Push – 23. nov · 52 min',
        'Bænkpres: 85×8 🏆, 80×8 ×2, 80×7 @9 (F)',
        'Militærpres: 40×10 ×3',
        'Pull-up: KV +10×8, KV×6',
        '',
        'Bænkpres: Sæde 4',
        'Note: God dag',
      ].join('\n'),
    );
  });

  it('viser supersæt på en linje over øvelserne', () => {
    const s = state();
    const w = s.history[0];
    w.exercises[1].supersetId = 'x';
    w.exercises[2].supersetId = 'x';
    const text = workoutAsText(s, 'w1')!;
    expect(text.split('\n').slice(1, 5)).toEqual([
      'Bænkpres: 85×8 🏆, 80×8 ×2, 80×7 @9 (F)',
      'Supersæt: Militærpres + Pull-up',
      'Militærpres: 40×10 ×3',
      'Pull-up: KV +10×8, KV×6',
    ]);
  });

  it('tidssæt viser tiden, og ukendte eller tomme træninger giver null', () => {
    const s = state();
    s.history.push(workout('w2', 'Core', T1 + DAY, [ex('bench', [set('', '', { seconds: '60' })])]));
    s.history.push(workout('w3', 'Tom', T1 + 2 * DAY, [ex('bench', [set('60', '5', { done: false }), set('20', '10', { warmup: true })])]));
    expect(workoutAsText(s, 'w2')).toContain('Bænkpres: 60 sek.');
    expect(workoutAsText(s, 'w3')).toBeNull();
    expect(workoutAsText(s, 'nope')).toBeNull();
  });
});
