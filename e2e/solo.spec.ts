import { expect, test } from '@playwright/test';
import { escapeRegex, loadBundle } from './helpers';

test('Solo: Landing → Tour → einen Raum durchspielen → Raum abgeschlossen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const bundle = loadBundle();
  const topic = bundle.topics[0]!;
  const quizzes = topic.quiz
    .map((id) => bundle.quiz.find((q) => q.id === id))
    .filter((q): q is NonNullable<typeof q> => !!q);
  const theses = topic.theses
    .map((id) => bundle.theses.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Politik nicht nur lesen/i })).toBeVisible();
  await page.getByRole('link', { name: /Rundgang starten/i }).click();
  await expect(page).toHaveURL(/\/tour$/);

  await page.getByRole('link', { name: new RegExp(`^${escapeRegex(topic.title)} – `) }).click();
  await expect(page).toHaveURL(new RegExp(`/raum/${escapeRegex(topic.id)}$`));

  // Einführung (3D/2D-Fallback wegen reduced motion) überspringen
  await page.getByRole('button', { name: 'Intro überspringen' }).click();

  // Quizfragen beantworten
  for (const quiz of quizzes) {
    await expect(page.getByRole('heading', { name: quiz.question })).toBeVisible();
    if (quiz.type === 'choice') {
      const correct = quiz.options?.[quiz.correct ?? 0] ?? quiz.options?.[0] ?? '';
      await page.getByRole('button', { name: new RegExp(escapeRegex(correct)) }).click();
    }
    // estimate: Standardwert des Reglers wird übernommen
    await page
      .getByRole('button', { name: quiz.type === 'choice' ? 'Antwort prüfen' : 'Schätzung prüfen' })
      .click();
    await page.getByRole('button', { name: /^Weiter/ }).click();
  }

  // Thesen beantworten
  for (let i = 0; i < theses.length; i++) {
    await expect(page.getByText(`These ${i + 1} von ${theses.length}`)).toBeVisible();
    await page.getByRole('radio', { name: 'Stimme voll zu' }).click();
    const nextLabel = i === theses.length - 1 ? /Zur Gewichtung/ : /Nächste These/;
    await page.getByRole('button', { name: nextLabel }).click();
  }

  // Gewichtung → Raum abschließen
  await expect(page.getByRole('heading', { name: 'Themengewichtung' })).toBeVisible();
  await page.getByRole('button', { name: /Raum abschließen/ }).click();
  await expect(page.getByText('Raum abgeschlossen', { exact: true })).toBeVisible();

  // Zurück zur Eingangshalle: Raum ist als abgeschlossen markiert
  await page.getByRole('link', { name: /Zurück in die Halle/ }).click();
  await expect(page).toHaveURL(/\/tour$/);
  await expect(
    page.getByRole('link', { name: new RegExp(`^${escapeRegex(topic.title)} – abgeschlossen$`) }),
  ).toBeVisible();
});
