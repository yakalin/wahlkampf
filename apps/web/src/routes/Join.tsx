import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Nickname, SessionCode } from '@wk/protocol';
import { Button, Card, Page } from '../ui';
import { usePlayerStore } from '../features/group-player/playerStore';

export default function Join() {
  const params = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const init = usePlayerStore((s) => s.init);
  const join = usePlayerStore((s) => s.join);

  const initialCode = (params.code ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 6);
  const [code, setCode] = useState(initialCode);
  const [nickname, setNickname] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [nickError, setNickError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const codeId = useId();
  const codeErrId = useId();
  const nickId = useId();
  const nickErrId = useId();

  useEffect(() => {
    init(false);
  }, [init]);

  useEffect(() => {
    if (params.code) {
      setCode(params.code.replace(/\s+/g, '').toUpperCase().slice(0, 6));
    }
  }, [params.code]);

  const validateCode = (raw: string): string | null => {
    const parsed = SessionCode.safeParse(raw);
    if (parsed.success) return null;
    if (raw.trim().length === 0) return 'Bitte gib den Session-Code ein.';
    if (raw.trim().length !== 6) return 'Der Session-Code besteht aus 6 Zeichen.';
    return 'Ungültiger Code. Hinweis: 0, O, 1 und I kommen im Code nicht vor.';
  };

  const validateNickname = (raw: string): string | null => {
    const parsed = Nickname.safeParse(raw);
    if (parsed.success) return null;
    const issue = parsed.error.issues[0];
    if (raw.trim().length < 2) return 'Der Nickname braucht mindestens 2 Zeichen.';
    if (raw.trim().length > 20) return 'Der Nickname darf höchstens 20 Zeichen haben.';
    return issue?.message ?? 'Bitte prüfe deinen Nickname.';
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const cErr = validateCode(code);
    const nErr = validateNickname(nickname);
    setCodeError(cErr);
    setNickError(nErr);
    if (cErr || nErr) return;

    const parsedCode = SessionCode.parse(code);
    const parsedNick = Nickname.parse(nickname);
    const store = usePlayerStore.getState();
    if (store.status === 'joined' && store.code !== null) store.leave();
    setSubmitting(true);
    const res = await join(parsedCode, parsedNick);
    setSubmitting(false);
    if (res.ok) {
      void navigate('/play');
    } else {
      const msg = res.error;
      if (/session nicht gefunden/i.test(msg)) {
        setSubmitError('Diese Session wurde nicht gefunden. Bitte prüfe den Session-Code.');
      } else if (/nickname/i.test(msg) && /vergeben|bereits/i.test(msg)) {
        setNickError('Dieser Nickname ist bereits vergeben. Bitte wähle einen anderen.');
      } else if (/nickname/i.test(msg)) {
        setNickError(msg);
      } else if (/code/i.test(msg)) {
        setSubmitError(msg);
      } else {
        setSubmitError(msg || 'Beitritt fehlgeschlagen. Bitte versuche es erneut.');
      }
    }
  };

  return (
    <Page>
      <div className="mx-auto max-w-lg py-8">
        <header className="mb-6 text-center">
          <p className="mb-2 inline-flex items-center gap-2 text-[0.68rem] font-bold uppercase tracking-[0.22em] text-accent">
            <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
            Gruppenmodus · Teilnehmende
          </p>
          <h1 className="mt-1 text-4xl sm:text-5xl">Session beitreten</h1>
          <p className="mt-3 text-muted">
            Gib den Code vom großen Bildschirm ein und wähle einen Nickname für die Runde.
          </p>
        </header>

        <Card>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-5">
            <div>
              <label htmlFor={codeId} className="mb-1.5 block font-semibold">
                Session-Code
              </label>
              <input
                id={codeId}
                name="code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\s+/g, '').toUpperCase().slice(0, 6));
                  if (codeError) setCodeError(null);
                }}
                onBlur={() => setCodeError(validateCode(code))}
                placeholder="ABC234"
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                maxLength={6}
                aria-invalid={!!codeError}
                aria-describedby={codeError ? codeErrId : undefined}
                className={`w-full rounded-xl border-2 bg-surface px-4 py-4 text-center font-display text-3xl uppercase tracking-[0.28em] text-ink shadow-[inset_2px_2px_0_0_rgba(26,20,14,0.08)] transition placeholder:text-muted/80 ${
                  codeError ? 'border-kind-demand' : 'border-ink/55 focus:border-accent'
                }`}
              />
              {codeError && (
                <p id={codeErrId} role="alert" className="mt-1.5 text-sm text-kind-demand">
                  {codeError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={nickId} className="mb-1.5 block font-semibold">
                Nickname
              </label>
              <input
                id={nickId}
                name="nickname"
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (nickError) setNickError(null);
                }}
                onBlur={() => setNickError(validateNickname(nickname))}
                placeholder="z. B. Kuppelkind"
                autoComplete="nickname"
                maxLength={20}
                aria-invalid={!!nickError}
                aria-describedby={nickError ? nickErrId : undefined}
                className={`w-full rounded-xl border-2 bg-surface px-4 py-4 text-lg font-semibold text-ink shadow-[inset_2px_2px_0_0_rgba(26,20,14,0.08)] transition placeholder:text-muted/80 ${
                  nickError ? 'border-kind-demand' : 'border-ink/55 focus:border-accent'
                }`}
              />
              <div className="mt-1 flex items-center justify-between text-xs text-muted">
                <span>2 bis 20 Zeichen</span>
                <span className="tabular-nums">{nickname.trim().length}/20</span>
              </div>
              {nickError && (
                <p id={nickErrId} role="alert" className="mt-1.5 text-sm text-kind-demand">
                  {nickError}
                </p>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl bg-kind-demand/15 p-3 text-sm text-kind-demand ring-1 ring-kind-demand/40"
              >
                {submitError}
              </div>
            )}

            <Button type="submit" size="lg" disabled={submitting} className="w-full text-lg">
              {submitting ? 'Trete bei …' : 'Beitreten'}
            </Button>
          </form>
        </Card>

        <aside className="wk-bubble mt-5 p-4 pl-5 text-sm leading-relaxed text-muted">
          <p className="mb-1 font-bold uppercase tracking-[0.12em] text-ink">Dein Datenschutz</p>
          <p>
            Deine Meinungsantworten bleiben anonym – niemand sieht, wie du geantwortet hast. Dein Nickname wird
            nie mit deinen Antworten verknüpft. Es gibt kein Konto; die Session wird am Ende gelöscht.
          </p>
        </aside>
      </div>
    </Page>
  );
}
