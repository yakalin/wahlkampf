import { QUIZ_MAX_POINTS } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { Card, cx } from '../../ui';
import { formatNumber } from './format';

/**
 * Zeigt die Wissensquiz-Punkte getrennt von der Parteien-Übereinstimmung an.
 * Klar gekennzeichnet: Die Quizpunkte haben keinen Einfluss auf das Ergebnis.
 */
export function QuizSummary({
  quizPoints,
  className,
}: {
  quizPoints: Record<string, number>;
  className?: string;
}) {
  const { bundle, quiz: findQuiz, topic: findTopic } = useContent();

  const entries = bundle.quiz
    .map((quiz) => ({ quiz, points: quizPoints[quiz.id] }))
    .filter((x): x is { quiz: (typeof bundle.quiz)[number]; points: number } => x.points !== undefined);

  const total = entries.reduce((sum, x) => sum + x.points, 0);
  const maxTotal = entries.length * QUIZ_MAX_POINTS;

  return (
    <Card className={className}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-2xl">Wissensquiz</h2>
          <p className="mt-1 text-sm text-muted">
            Getrennt von deinem Parteien-Vergleich: Deine Quizpunkte haben <strong className="text-ink">keinen Einfluss auf dein Ergebnis</strong>.
          </p>
        </div>
        {entries.length > 0 && (
          <div className="rounded-xl bg-surface-2 px-4 py-2 text-right ring-1 ring-line">
            <p className="text-xs uppercase tracking-wider text-muted">Punkte gesamt</p>
            <p className="font-display text-2xl font-semibold tabular-nums">
              {formatNumber(total)}
              <span className="text-sm font-normal text-muted"> / {formatNumber(maxTotal)}</span>
            </p>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Du hast noch keine Quizfragen beantwortet.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {entries.map(({ quiz, points }) => (
            <li key={quiz.id} className={cx('rounded-xl bg-surface-2/60 px-4 py-3 ring-1 ring-line/70')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-medium">{quiz.question}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {formatNumber(points)}
                  <span className="font-normal text-muted"> / {formatNumber(QUIZ_MAX_POINTS)}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">{findTopic(quiz.topic)?.title ?? quiz.topic}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
