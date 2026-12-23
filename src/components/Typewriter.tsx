/**
 * One piece of typed text. The untyped part is present but invisible, so lines
 * never re-wrap and the paper never changes height while writing.
 */
export function Typewriter({
  characters,
  revealed,
  cursor,
}: {
  characters: readonly string[];
  revealed: number;
  cursor: boolean;
}) {
  const typed = characters.slice(0, revealed).join('');
  const rest = characters.slice(revealed).join('');
  return (
    <>
      <span className="typed">{typed}</span>
      {cursor && <span className="type-cursor" data-testid="type-cursor" />}
      {rest && <span className="untyped">{rest}</span>}
    </>
  );
}
