import { uiText } from '../config/uiText';
import { Flower } from './Artwork';

export function ConfigErrorScreen({ details, onRetry }: { details: string[]; onRetry: () => void }) {
  return (
    <section className="scene message-scene" data-testid="config-error">
      <div className="message-card" role="alert">
        <Flower className="message-flower" />
        <h1>{uiText.error.title}</h1>
        <p>{uiText.error.body}</p>
        <button type="button" className="button button-primary" onClick={onRetry}>
          {uiText.error.retry}
        </button>
        <details>
          <summary>{uiText.error.owner}</summary>
          <ul>
            {details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
