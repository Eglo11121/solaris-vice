export interface RestartAdDetail {
  reason: 'wreck';
  restart: () => void;
}

type AdFn = () => void | Promise<void>;

interface AndroidAdBridge {
  showRestartAd?: AdFn;
  showInterstitial?: AdFn;
}

function bridge(): AndroidAdBridge | null {
  const w = window as unknown as {
    SolarisAndroidAds?: AndroidAdBridge;
    AndroidAds?: AndroidAdBridge;
  };
  return w.SolarisAndroidAds ?? w.AndroidAds ?? null;
}

function online(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

/**
 * Ask the Android WebView wrapper to show a restart interstitial.
 * Falls through after ~2s, when offline, or when no bridge exists.
 */
export async function requestRestartAd(restart: () => void): Promise<void> {
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    restart();
  };

  (window as unknown as { __solarisRestartAfterAd?: () => void }).__solarisRestartAfterAd = finish;
  window.dispatchEvent(
    new CustomEvent<RestartAdDetail>('solaris:show-restart-ad', {
      detail: { reason: 'wreck', restart: finish },
    }),
  );

  const native = bridge();
  const show = native?.showRestartAd ?? native?.showInterstitial;
  if (!online() || !show) {
    finish();
    return;
  }

  const timeout = window.setTimeout(finish, 2000);
  try {
    await Promise.resolve(show.call(native));
    finish();
  } catch {
    finish();
  } finally {
    window.clearTimeout(timeout);
  }
}
