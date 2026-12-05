// Native Android layer (Capacitor). On the website every function here is a safe no-op,
// so the same game code runs on both.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Browser } from '@capacitor/browser';
import { AdMob, BannerAdPosition, BannerAdSize, BannerAdPluginEvents, InterstitialAdPluginEvents, RewardAdPluginEvents, AdmobConsentStatus } from '@capacitor-community/admob';

// LR_FORCE_APP lets automated browser tests render the app shell.
export const isNative = Capacitor.isNativePlatform() || !!window.LR_FORCE_APP;
export const platform = Capacitor.getPlatform();
const log = (...a) => console.log('[native]', ...a);

// ---------- app shell ----------
export async function init({ onBack, onPause, onResume }) {
  if (!isNative) return;
  document.documentElement.classList.add('app');
  try { await StatusBar.setStyle({ style: Style.Dark }); } catch (e) { /* older Android */ }
  App.addListener('backButton', () => onBack());
  App.addListener('appStateChange', ({ isActive }) => (isActive ? onResume() : onPause()));
  // external links (policies, website) open in an in-app browser tab, never inside the game view
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="http"]');
    if (!a) return;
    e.preventDefault(); openUrl(a.href);
  }, true);
  Network.addListener('networkStatusChange', (s) => { netOnline = s.connected; });
  try { netOnline = (await Network.getStatus()).connected; } catch (e) { /* ignore */ }
}
let netOnline = true;
export const online = () => (isNative ? netOnline : navigator.onLine !== false);
export async function ready() { if (isNative) try { await SplashScreen.hide({ fadeOutDuration: 250 }); } catch (e) { /* ignore */ } }
export function exitApp() { if (isNative) App.exitApp(); }
export async function openUrl(url) {
  if (isNative) { try { await Browser.open({ url, toolbarColor: '#140b07' }); return; } catch (e) { /* fall through */ } }
  window.open(url, '_blank', 'noopener');
}

// ---------- haptics ----------
export function haptic(kind = 'light') {
  if (!isNative) return false;
  const run = kind === 'success' ? Haptics.notification({ type: NotificationType.Success })
    : kind === 'warning' ? Haptics.notification({ type: NotificationType.Warning })
      : kind === 'select' ? Haptics.selectionChanged()
        : Haptics.impact({ style: kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  run.catch(() => {});
  return true;
}

// ---------- share ----------
export async function share(title, text, url) {
  if (!isNative) return false;
  try { await Share.share({ title, text, url, dialogTitle: title }); } catch (e) { /* cancelled */ }
  return true;
}

// ---------- rate the app ----------
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.resiliencetechlabs.ludoroyale';

// ---------- ads (Google AdMob) ----------
// Release IDs for Ludo Royale. A build made with ADS_TEST=1 uses Google's sample ads instead.
const TEST = !!window.LR_ADS_TEST;
const UNITS = TEST
  ? { banner: 'ca-app-pub-3940256099942544/9214589741', interstitial: 'ca-app-pub-3940256099942544/1033173712', rewarded: 'ca-app-pub-3940256099942544/5224354917' }
  : { banner: 'ca-app-pub-3753880887983252/8229219970', interstitial: 'ca-app-pub-3753880887983252/6500371180', rewarded: 'ca-app-pub-3753880887983252/7298622544' };
const AD = { ok: false, canRequest: false, privacyForm: false, banner: false, bannerWanted: false, bannerMargin: 0, inter: false, reward: false, lastInter: 0, sessionStart: Date.now(), busy: false };
export const ads = {
  get enabled() { return AD.ok && AD.canRequest; },
  get privacyOptions() { return AD.privacyForm; },
  get rewardReady() { return AD.ok && AD.canRequest && AD.reward; },
  async init() {
    if (!isNative || AD.ok) return;
    try {
      await AdMob.initialize({ initializeForTesting: TEST, tagForChildDirectedTreatment: false, tagForUnderAgeOfConsent: false });
      // Google's consent form (UMP). Shown only where the law needs it (EEA, UK, Switzerland and some US states).
      // If the consent check itself fails (for example no privacy message is published in AdMob yet),
      // ads still load: Google then serves only what is allowed without consent.
      try {
        let info = await AdMob.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) info = await AdMob.showConsentForm();
        AD.canRequest = info.canRequestAds !== false;
        AD.privacyForm = info.privacyOptionsRequirementStatus === 'REQUIRED';
      } catch (e) { log('consent check failed, continuing', e?.message || e); AD.canRequest = true; }
      AD.ok = true;
      AdMob.addListener(BannerAdPluginEvents.SizeChanged, (s) => document.documentElement.style.setProperty('--ad-h', (s.height || 0) + 'px'));
      AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => document.documentElement.style.setProperty('--ad-h', '0px'));
      AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => { AD.inter = false; setTimeout(loadInter, 5000); });
      AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => { AD.inter = false; setTimeout(loadInter, 60000); });
      AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => { AD.reward = false; setTimeout(loadReward, 60000); });
      if (AD.canRequest) { loadInter(); loadReward(); syncBanner(); }
      log('ads ready', { test: TEST, canRequest: AD.canRequest, privacyForm: AD.privacyForm });
    } catch (e) { log('ads init failed', e?.message || e); }
  },
  // Banner only on the hall screen, above the tab bar. Never over a game, a sheet or a dialog.
  banner(want, marginDp) {
    AD.bannerWanted = want; if (marginDp != null) AD.bannerMargin = Math.round(marginDp);
    syncBanner();
  },
  // Full-screen ad between games: at most every 2nd finished game, 3 minutes apart, never in the first 2 minutes.
  async between(gamesFinished) {
    if (!this.enabled || !AD.inter || AD.busy) return;
    const now = Date.now();
    if (gamesFinished % 2 !== 0 || now - AD.lastInter < 180000 || now - AD.sessionStart < 120000) return;
    AD.busy = true; AD.lastInter = now;
    await fullScreen(() => AdMob.showInterstitial(), [InterstitialAdPluginEvents.Dismissed, InterstitialAdPluginEvents.FailedToShow]);
    AD.busy = false; AD.inter = false;
  },
  // Rewarded video. Resolves true only when the player earned the reward.
  async rewarded() {
    if (!this.rewardReady || AD.busy) return false;
    AD.busy = true; let earned = false;
    const h = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true; });
    await fullScreen(() => AdMob.showRewardVideoAd(), [RewardAdPluginEvents.Dismissed, RewardAdPluginEvents.FailedToShow]);
    h.remove(); AD.busy = false; AD.reward = false; setTimeout(loadReward, 1500);
    return earned;
  },
  async showPrivacyOptions() { try { await AdMob.showPrivacyOptionsForm(); } catch (e) { log('privacy form', e?.message || e); } },
};
// Show a full-screen ad and wait until it is closed (or fails), with a safety timeout.
async function fullScreen(show, endEvents) {
  const hs = [];
  await new Promise((resolve) => {
    let done = false; const end = () => { if (!done) { done = true; resolve(); } };
    Promise.all(endEvents.map((ev) => AdMob.addListener(ev, end))).then((x) => hs.push(...x));
    show().catch((e) => { log('ad show', e?.message || e); end(); });
    setTimeout(end, 120000);
  });
  hs.forEach((h) => h.remove());
}
async function loadInter() { if (!AD.canRequest) return; try { await AdMob.prepareInterstitial({ adId: UNITS.interstitial, isTesting: TEST }); AD.inter = true; } catch (e) { AD.inter = false; } }
async function loadReward() { if (!AD.canRequest) return; try { await AdMob.prepareRewardVideoAd({ adId: UNITS.rewarded, isTesting: TEST }); AD.reward = true; } catch (e) { AD.reward = false; } }
let bannerOp = Promise.resolve();
function syncBanner() {
  if (!AD.ok || !AD.canRequest) return;
  bannerOp = bannerOp.then(async () => {
    try {
      if (AD.bannerWanted && !AD.banner) {
        await AdMob.showBanner({ adId: UNITS.banner, adSize: BannerAdSize.ADAPTIVE_BANNER, position: BannerAdPosition.BOTTOM_CENTER, margin: AD.bannerMargin, isTesting: TEST });
        AD.banner = true; AD.shownMargin = AD.bannerMargin;
      } else if (AD.bannerWanted && AD.banner && AD.shownMargin !== AD.bannerMargin) {
        await AdMob.removeBanner(); AD.banner = false; syncBanner();
      } else if (!AD.bannerWanted && AD.banner) {
        await AdMob.removeBanner(); AD.banner = false; document.documentElement.style.setProperty('--ad-h', '0px');
      }
    } catch (e) { log('banner', e?.message || e); }
  });
}
