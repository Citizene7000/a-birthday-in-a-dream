import { describe, expect, it } from 'vitest';
import {
  TRANSITIONS,
  experienceReducer,
  initialExperience,
  type ExperienceEvent,
  type ExperienceState,
  type ExperienceStatus,
} from './experienceMachine';

const events: ExperienceEvent[] = ['OPEN', 'FLAP_OPENED', 'LETTER_SETTLED', 'LETTER_FINISHED', 'CELEBRATION_COMPLETE', 'REPLAY'];
const order: ExperienceStatus[] = ['CLOSED', 'OPENING', 'LETTER_EMERGING', 'READING', 'CELEBRATING', 'FINISHED'];

const play = (...sequence: ExperienceEvent[]) => sequence.reduce(experienceReducer, initialExperience);

describe('experience state machine', () => {
  it('starts closed', () => {
    expect(initialExperience).toEqual({ status: 'CLOSED', run: 0 });
  });

  it('walks the whole story in order', () => {
    const seen: ExperienceStatus[] = [];
    let state: ExperienceState = initialExperience;
    for (const event of ['OPEN', 'FLAP_OPENED', 'LETTER_SETTLED', 'LETTER_FINISHED', 'CELEBRATION_COMPLETE'] as const) {
      state = experienceReducer(state, event);
      seen.push(state.status);
    }
    expect(seen).toEqual(order.slice(1));
  });

  it('ignores every event that is not a legal move from the current state', () => {
    for (const status of order) {
      for (const event of events) {
        const state: ExperienceState = { status, run: 3 };
        const next = experienceReducer(state, event);
        if (TRANSITIONS[status][event]) expect(next.status).toBe(TRANSITIONS[status][event]);
        else expect(next).toBe(state); // same object: nothing happened
      }
    }
  });

  it('offers exactly one way forward from each state', () => {
    for (const status of order) expect(Object.keys(TRANSITIONS[status])).toHaveLength(1);
  });

  it('survives rapid repeated clicks: only the first OPEN counts', () => {
    const state = play('OPEN', 'OPEN', 'OPEN', 'OPEN');
    expect(state.status).toBe('OPENING');
    expect(play('OPEN', 'OPEN', 'FLAP_OPENED', 'OPEN').status).toBe('LETTER_EMERGING');
  });

  it('cannot skip ahead', () => {
    expect(play('LETTER_FINISHED').status).toBe('CLOSED');
    expect(play('OPEN', 'LETTER_SETTLED').status).toBe('OPENING');
    expect(play('CELEBRATION_COMPLETE').status).toBe('CLOSED');
  });

  it('replays only from the end, back to CLOSED, with a fresh run number', () => {
    expect(play('REPLAY').run).toBe(0);
    expect(play('OPEN', 'REPLAY').status).toBe('OPENING');
    const finished = play('OPEN', 'FLAP_OPENED', 'LETTER_SETTLED', 'LETTER_FINISHED', 'CELEBRATION_COMPLETE');
    expect(finished.status).toBe('FINISHED');
    const again = experienceReducer(finished, 'REPLAY');
    expect(again).toEqual({ status: 'CLOSED', run: 1 });
    expect(experienceReducer(experienceReducer(again, 'OPEN'), 'REPLAY').run).toBe(1);
  });
});
