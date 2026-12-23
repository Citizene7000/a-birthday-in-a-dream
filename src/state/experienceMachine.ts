export type ExperienceStatus =
  | 'CLOSED'
  | 'OPENING'
  | 'LETTER_EMERGING'
  | 'READING'
  | 'CELEBRATING'
  | 'FINISHED';

export type ExperienceEvent =
  | 'OPEN'
  | 'FLAP_OPENED'
  | 'LETTER_SETTLED'
  | 'LETTER_FINISHED'
  | 'CELEBRATION_COMPLETE'
  | 'REPLAY';

export interface ExperienceState {
  status: ExperienceStatus;
  /** Increases on every replay; used as a React key so scenes remount clean. */
  run: number;
}

/** The complete list of legal moves. Anything not listed here is ignored. */
export const TRANSITIONS: Record<
  ExperienceStatus,
  Partial<Record<ExperienceEvent, ExperienceStatus>>
> = {
  CLOSED: { OPEN: 'OPENING' },
  OPENING: { FLAP_OPENED: 'LETTER_EMERGING' },
  LETTER_EMERGING: { LETTER_SETTLED: 'READING' },
  READING: { LETTER_FINISHED: 'CELEBRATING' },
  CELEBRATING: { CELEBRATION_COMPLETE: 'FINISHED' },
  FINISHED: { REPLAY: 'CLOSED' },
};

export const initialExperience: ExperienceState = { status: 'CLOSED', run: 0 };

export function experienceReducer(
  state: ExperienceState,
  event: ExperienceEvent,
): ExperienceState {
  const next = TRANSITIONS[state.status][event];
  if (!next) return state;
  return { status: next, run: event === 'REPLAY' ? state.run + 1 : state.run };
}
