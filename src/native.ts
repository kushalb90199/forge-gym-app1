import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Configure native Android behavior when running inside the Capacitor APK shell.
 * No-ops gracefully on regular web browsers.
 */
export function initNativeShell(isLight: boolean): void {
  if (!Capacitor.isNativePlatform()) return;

  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
  void StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark }).catch(() => undefined);
  void SplashScreen.hide({ fadeOutDuration: 280 }).catch(() => undefined);
}

export function syncNativeStatusBar(isLight: boolean): void {
  if (!Capacitor.isNativePlatform()) return;
  void StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark }).catch(() => undefined);
}

export function attachNativeBackButton(onBackFallback: () => boolean): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;

  let removed = false;
  const listenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBackFallback();
    if (handled) return;
    if (canGoBack) {
      window.history.back();
    } else {
      void CapApp.minimizeApp();
    }
  });

  return () => {
    removed = true;
    void listenerPromise.then(handle => {
      if (removed) {
        void handle.remove();
      }
    });
  };
}
