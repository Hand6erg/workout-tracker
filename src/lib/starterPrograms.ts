import type { StarterProgram, TemplateExercise } from './types';

/** Kort skrivemåde: øvelse, sæt og evt. rep-interval */
function x(exerciseId: string, sets: number, repMin?: number, repMax?: number): TemplateExercise {
  return repMin !== undefined && repMax !== undefined ? { exerciseId, sets, repMin, repMax } : { exerciseId, sets };
}

/** Færdige programmer (#423) – kun indbyggede øvelser */
export const STARTER_PROGRAMS: StarterProgram[] = [
  {
    id: 'fullbody-2',
    name: 'Helkrop 2 dage',
    description: 'god til begyndere og en travl uge',
    daysPerWeek: 2,
    workouts: [
      { name: 'A', exercises: [x('squat', 3, 5, 8), x('bench', 3, 6, 10), x('row', 3, 8, 12), x('lateral', 2, 12, 15), x('plank', 3)] },
      { name: 'B', exercises: [x('deadlift', 3, 5, 8), x('ohp', 3, 6, 10), x('lat-pulldown', 3, 8, 12), x('lunge', 3, 8, 12), x('curl', 2, 10, 15)] },
    ],
  },
  {
    id: 'fullbody-3',
    name: 'Helkrop 3 dage',
    description: 'god til begyndere',
    daysPerWeek: 3,
    workouts: [
      { name: 'A', exercises: [x('squat', 3, 5, 8), x('bench', 3, 6, 10), x('row', 3, 8, 12), x('face-pull', 2, 12, 15), x('plank', 3)] },
      { name: 'B', exercises: [x('deadlift', 3, 5, 8), x('ohp', 3, 6, 10), x('lat-pulldown', 3, 8, 12), x('lunge', 2, 8, 12), x('curl', 2, 10, 15)] },
      { name: 'C', exercises: [x('leg-press', 3, 10, 12), x('incline-db', 3, 8, 12), x('pullup', 3, 5, 10), x('rdl', 3, 8, 12), x('pushdown', 2, 10, 15)] },
    ],
  },
  {
    id: 'upper-lower-4',
    name: 'Over/under 4 dage',
    description: 'mere volumen til øvede',
    daysPerWeek: 4,
    workouts: [
      { name: 'Overkrop A', exercises: [x('bench', 4, 5, 8), x('row', 4, 6, 10), x('ohp', 3, 8, 10), x('lat-pulldown', 3, 10, 12), x('pushdown', 2, 10, 15), x('curl', 2, 10, 15)] },
      { name: 'Underkrop A', exercises: [x('squat', 4, 5, 8), x('rdl', 3, 8, 10), x('leg-curl', 3, 10, 12), x('calf', 3, 10, 15), x('plank', 3)] },
      { name: 'Overkrop B', exercises: [x('ohp', 4, 5, 8), x('pullup', 4, 5, 10), x('incline-db', 3, 8, 12), x('face-pull', 3, 12, 15), x('lateral', 3, 12, 15), x('hammer', 2, 10, 12)] },
      { name: 'Underkrop B', exercises: [x('deadlift', 3, 3, 6), x('leg-press', 3, 10, 12), x('lunge', 3, 8, 12), x('leg-ext', 3, 10, 15), x('crunch', 3, 10, 15)] },
    ],
  },
  {
    id: 'ppl-6',
    name: 'Push/pull/ben 6 dage',
    description: 'for øvede, der vil træne meget',
    daysPerWeek: 6,
    workouts: [
      { name: 'Push A', exercises: [x('bench', 4, 5, 8), x('ohp', 3, 6, 10), x('incline-db', 3, 8, 12), x('lateral', 3, 12, 15), x('pushdown', 3, 10, 12)] },
      { name: 'Pull A', exercises: [x('deadlift', 3, 3, 6), x('pullup', 3, 5, 10), x('row', 3, 8, 10), x('face-pull', 3, 12, 15), x('curl', 3, 10, 12)] },
      { name: 'Ben A', exercises: [x('squat', 4, 5, 8), x('rdl', 3, 8, 10), x('leg-press', 3, 10, 12), x('leg-curl', 3, 10, 12), x('calf', 4, 10, 15)] },
      { name: 'Push B', exercises: [x('ohp', 4, 5, 8), x('incline-db', 3, 8, 10), x('dips', 3, 6, 12), x('cable-fly', 3, 12, 15), x('skullcrusher', 3, 10, 12)] },
      { name: 'Pull B', exercises: [x('row', 4, 6, 8), x('lat-pulldown', 3, 8, 12), x('face-pull', 3, 12, 15), x('hammer', 3, 10, 12), x('dead-hang', 2)] },
      { name: 'Ben B', exercises: [x('leg-press', 4, 8, 12), x('lunge', 3, 8, 12), x('leg-ext', 3, 12, 15), x('leg-curl', 3, 12, 15), x('calf', 4, 10, 15)] },
    ],
  },
];
