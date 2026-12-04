// All business logic as pure functions + the reducer, split by area into src/lib/logic/*.ts.
// Import from here (`./logic`) – this file re-exports everything.

export * from './logic/core';
export * from './logic/format';
export * from './logic/records';
export * from './logic/summary';
export * from './logic/calendar';
export * from './logic/breaks';
export * from './logic/yearReview';
export * from './logic/milestones';
export * from './logic/muscles';
export * from './logic/plates';
export * from './logic/rest';
export * from './logic/progression';
export * from './logic/weightStep';
export * from './logic/stats';
export * from './logic/exercises';
export * from './logic/goals';
export * from './logic/feeling';
export * from './logic/order';
export * from './logic/reducer';
export * from './logic/sync';
export * from './logic/storage';
export * from './logic/interval';
export * from './logic/repMax';
export * from './logic/balance';
export * from './logic/text';
export * from './logic/typos';
export * from './logic/forgotten';
export * from './logic/bodyTrend';
export * from './logic/backOff';
export * from './logic/importCsv';
export * from './logic/importMatch';
export * from './logic/variations';
export * from './logic/photos';
export * from './logic/gyms';
export * from './logic/templateUpdate';
