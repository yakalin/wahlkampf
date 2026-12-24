import { expect, test, type Page } from '@playwright/test';
import { coreTheses, escapeRegex, loadBundle } from './helpers';

async function clickAdvance(host: Page): Promise<void> {
  const button = host.getByRole('button', { name: 'Weiter →', exact: true });
  await expect(button).toBeEnabled();
  await button.click();
}

test('Gruppe: Host + 3 Teilnehmende spielen eine Session mit Wahlkampf und Summary', async ({
  browser,
  page: host,
}) => {
  test.setTimeout(180_000);
  await host.emulateMedia({ reducedMotion: 'reduce' });
  const bundle = loadBundle();
  const topic = bundle.topics[0]!;
  const played = coreTheses(bundle, topic);
  const thesisById = new Map(bundle.theses.map((t) => [t.id, t]));
  const topicQuizzes = topic.quiz
    .map((id) => bundle.quiz.find((q) => q.id === id))
    .filter((q): q is NonNullable<typeof q> => !!q);
  const nicknames = ['Anna Eins', 'Bert Zwei', 'Cem Drei'];
  const contexts = [];

  try {
    /* ------------------------------ Host-Setup ------------------------------ */
    await host.goto('/host');
    await expect(host.getByRole('heading', { name: 'Wahlkampf-Session einrichten' })).toBeVisible();

    // Live-Zeitschätzung ist sichtbar, neue Defaults sind gesetzt
    await expect(host.getByText(/^≈ \d+ min$/)).toBeVisible();
    await expect(host.getByRole('radio', { name: /Kernthesen/ })).toBeChecked();
    await expect(host.getByRole('checkbox', { name: /Zweitabstimmung/ })).not.toBeChecked();
    await expect(host.locator('#discussion-seconds')).toHaveValue('60');

    // Nur einen Raum auswählen
    for (const t of bundle.topics.slice(1)) {
      const checkbox = host.getByRole('checkbox', { name: new RegExp(escapeRegex(t.title)) });
      if (await checkbox.isChecked()) await checkbox.uncheck();
    }

    // Mindestgruppengröße auf 3 (damit Verteilungen nicht unterdrückt werden)
    await host.locator('#min-group-size').evaluate((el) => {
      const input = el as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '3');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(host.locator('output[for="min-group-size"]')).toHaveText('3');

    await host.getByRole('button', { name: 'Session erstellen' }).click();

    const codeEl = host.locator('[aria-label^="Session-Code:"]');
    await expect(codeEl).toBeVisible();
    const code = (await codeEl.innerText()).replace(/\s+/g, '').toUpperCase();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    const origin = new URL(host.url()).origin;

    /* --------------------------- Teilnehmende treten bei --------------------- */
    const players: Page[] = [];
    for (let i = 0; i < nicknames.length; i++) {
      const ctx = await browser.newContext({ reducedMotion: 'reduce' });
      contexts.push(ctx);
      const page = await ctx.newPage();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`${origin}/join/${code}`);
      await expect(page.getByRole('heading', { name: 'Session beitreten' })).toBeVisible();
      await page.getByLabel('Nickname').fill(nicknames[i]!);
      await page.getByRole('button', { name: 'Beitreten' }).click();
      await expect(page).toHaveURL(/\/play$/);
      await expect(page.getByText('Warte auf Start')).toBeVisible();
      players.push(page);
    }
    for (const nickname of nicknames) {
      await expect(host.getByRole('button', { name: new RegExp(`^${escapeRegex(nickname)}`) })).toBeVisible();
    }

    /* -------------------------------- Session ------------------------------- */
    await host.getByRole('button', { name: 'Session starten' }).click();

    // Intro: „Weiter“ blättert erst durch alle Szenen, nach der letzten geht es zur nächsten Phase
    await expect(host.getByText('Themenraum', { exact: true }).first()).toBeVisible();
    const sceneCount = topic.intro.scenes.length;
    for (let i = 1; i < sceneCount; i++) {
      await clickAdvance(host);
      await expect(host.getByText(new RegExp(`Szene ${i + 1} von ${sceneCount}`, 'i')).first()).toBeVisible();
    }
    await clickAdvance(host);

    // Quiz + Auflösung (ohne Teilnehmerantworten, Host schaltet weiter)
    for (let i = 0; i < topicQuizzes.length; i++) {
      await expect(host.locator('p').filter({ hasText: /^Quizfrage/ })).toBeVisible();
      await clickAdvance(host);
      await expect(host.locator('p').filter({ hasText: /^Auflösung/ }).first()).toBeVisible();
      await clickAdvance(host);
    }

    // Thesen beantworten
    for (let i = 0; i < played.length; i++) {
      const thesisId = played[i]!;
      const thesis = thesisById.get(thesisId);
      expect(thesis).toBeTruthy();
      const statement = thesis!.statement;

      await expect(host.getByText(/^These ·/)).toBeVisible();
      await expect(host.getByRole('heading', { name: statement })).toBeVisible();

      for (const player of players) {
        await expect(player.getByText(`These ${i + 1} von ${played.length}`)).toBeVisible();
        await expect(player.getByRole('heading', { name: statement })).toBeVisible();
        await player.getByRole('radio', { name: 'Stimme voll zu' }).click();
        await expect(player.getByText('Antwort gespeichert ✓')).toBeVisible();
      }

      // Verteilung erscheint auf dem Host
      await clickAdvance(host);
      await expect(host.getByText(/^Ergebnis ·/)).toBeVisible();
      await expect(host.getByText(new RegExp(`Basis: ${players.length} Antworten`))).toBeVisible();

      // Datenschutz: keine Nicknames im Host-DOM
      const revealText = await host.locator('body').innerText();
      for (const nickname of nicknames) expect(revealText).not.toContain(nickname);

      // Diskussion (Host schaltet direkt weiter)
      await clickAdvance(host);
      await expect(host.locator('p').filter({ hasText: /^Diskussion ·/ })).toBeVisible();
      await clickAdvance(host);
    }

    /* ------------------------------- Showdown ------------------------------- */
    await expect(host).toHaveURL(/\/host$/);
    await expect(host.getByRole('heading', { name: 'Auf in den Plenarsaal!' })).toBeVisible();
    await host.getByRole('button', { name: 'Einzug starten →' }).click();

    // Wahlkampf-Bühne (Vollbild) lässt sich überspringen
    // (im Headless-Test kann die Show je nach Fallback schon vorbei sein, bevor der Button erscheint)
    const skip = host.getByRole('button', { name: 'Wahlkampf überspringen' });
    const done = host.getByRole('heading', { name: 'Weiter zur Auswertung' });
    await expect(skip.or(done).first()).toBeVisible();
    if (await skip.isVisible()) await skip.click();
    await expect(done).toBeVisible();
    await host.getByRole('button', { name: 'Weiter zur Auswertung →' }).click();

    /* -------------------------------- Summary ------------------------------- */
    await expect(host.getByRole('heading', { name: 'So kam das Ergebnis zustande' })).toBeVisible();
    await expect(host.getByRole('progressbar').first()).toBeVisible();
    await expect(host.getByRole('table')).toBeVisible();
    await expect(host.getByText('Keine Wahlempfehlung').first()).toBeVisible();

    const summaryText = await host.locator('body').innerText();
    for (const nickname of nicknames) expect(summaryText).not.toContain(nickname);

    // Persönliches Ergebnis der Teilnehmenden (nur Thesen der Session)
    for (const player of players) {
      await expect(player.getByRole('heading', { name: 'Dein Ergebnis' })).toBeVisible();
      await expect(player.getByText(/Nur du siehst das/)).toBeVisible();
      await expect(
        player.getByText(new RegExp(`Grundlage: ${played.length} deiner Antworten`)),
      ).toBeVisible();
    }

    // Session beenden → Teilnehmende sehen weiterhin ihr persönliches Ergebnis
    await clickAdvance(host);
    await expect(host.getByRole('heading', { name: 'Vielen Dank fürs Mitmachen!' })).toBeVisible();
    for (const player of players) {
      await expect(player.getByRole('heading', { name: 'Danke fürs Mitmachen!' })).toBeVisible();
      await expect(
        player.getByText(new RegExp(`Grundlage: ${played.length} deiner Antworten`)),
      ).toBeVisible();
    }
  } finally {
    for (const ctx of contexts) {
      await ctx.close().catch(() => undefined);
    }
  }
});
