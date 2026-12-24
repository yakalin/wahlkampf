/**
 * Verbindet den Intro-Player des Host-Bildschirms mit der Host-Tastatur/„Weiter“-Leiste:
 * → / Leertaste / „Weiter“ blättern im Intro erst durch alle Szenen und schalten erst
 * nach der letzten Szene die Session weiter (eine Taste für alles).
 */
import type { IntroPlayerController } from '../intro-player/IntroPlayer';

export const hostIntroController: { current: IntroPlayerController | null } = { current: null };
