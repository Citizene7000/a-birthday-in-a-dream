import type { Ref } from 'react';
import { useMemo } from 'react';
import type { TypewriterState } from '../hooks/useTypewriter';
import type { BirthdayConfig } from '../types/birthday';
import { PaperDecor } from './PaperDecor';
import { Typewriter } from './Typewriter';

export interface LetterPart {
  kind: 'title' | 'greeting' | 'paragraph' | 'wish' | 'signature';
  text: string;
}

/** The letter in reading order, without the parts the owner left empty. */
export function useLetterParts(message: BirthdayConfig['message']): LetterPart[] {
  return useMemo(() => {
    const parts: LetterPart[] = [
      { kind: 'title', text: message.title },
      { kind: 'greeting', text: message.greeting },
      ...message.paragraphs.map((text): LetterPart => ({ kind: 'paragraph', text })),
      { kind: 'wish', text: message.finalWish },
      { kind: 'signature', text: message.signature },
    ];
    return parts.filter((part) => part.text !== '');
  }, [message]);
}

export function BirthdayLetter({
  parts,
  typing,
  writing,
  paperRef,
}: {
  parts: LetterPart[];
  typing: TypewriterState;
  /** False while the paper is still settling into place. */
  writing: boolean;
  paperRef: Ref<HTMLElement>;
}) {
  return (
    <article ref={paperRef} className="paper letter" data-testid="letter">
      <PaperDecor />
      {/* Screen readers get the whole letter at once rather than letter by letter. */}
      <div className="sr-only">
        {parts.map((part, index) =>
          part.kind === 'title' ? <h1 key={index}>{part.text}</h1> : <p key={index}>{part.text}</p>,
        )}
      </div>
      <div className="letter-body" aria-hidden="true" data-testid="letter-visible">
        {parts.map((part, index) => {
          const characters = typing.segments[index] ?? [];
          const revealed =
            index < typing.segment ? characters.length : index === typing.segment ? typing.count : 0;
          const started = index < typing.segment || (writing && index === typing.segment);
          return (
            <p key={index} className={`letter-${part.kind}`} data-started={started}>
              <Typewriter
                characters={characters}
                revealed={revealed}
                cursor={writing && !typing.done && index === typing.segment}
              />
            </p>
          );
        })}
      </div>
    </article>
  );
}
