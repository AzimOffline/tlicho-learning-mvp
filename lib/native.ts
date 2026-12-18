"use client";

import { Capacitor } from "@capacitor/core";

/**
 * Thin bridge to native iOS/Android features. Every helper is a no-op in a
 * regular browser, so web code can call them unconditionally.
 */
export const isNativeApp = () => Capacitor.isNativePlatform();

type Feedback = "correct" | "incorrect" | "success" | "tap";

export const hapticFeedback = async (kind: Feedback) => {
  if (!isNativeApp()) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } =
      await import("@capacitor/haptics");
    if (kind === "tap") {
      await Haptics.impact({ style: ImpactStyle.Light });
    } else {
      await Haptics.notification({
        type:
          kind === "incorrect"
            ? NotificationType.Error
            : NotificationType.Success,
      });
    }
  } catch {
    // Haptics are a nicety; never let them break a lesson.
  }
};

export const configureNativeChrome = async () => {
  if (!isNativeApp()) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.setStyle({ style: Style.Light });
  } catch {
    // Status bar plugin unavailable (e.g. older shell); keep defaults.
  }
  try {
    const { SplashScreen } = await import("@capacitor/splash-screen");
    await SplashScreen.hide({ fadeOutDuration: 250 });
  } catch {
    // Splash screen already hidden.
  }
};
