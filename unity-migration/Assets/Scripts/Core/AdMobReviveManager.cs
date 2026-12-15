using System;
using UnityEngine;
#if ADMOB_SDK_INSTALLED
using GoogleMobileAds.Api;
#endif

namespace MindDoodlers.Core
{
    /// <summary>
    /// Native Android Google Mobile Ads (AdMob) Rewarded Interstitial Manager.
    /// Preloads your production Ad Unit ID asynchronously and grants +3 hearts ONLY
    /// after AdMob emits the official Reward completion callback.
    ///
    /// Install the official Google Mobile Ads Unity Plugin and define ADMOB_SDK_INSTALLED
    /// in Project Settings -> Player -> Scripting Define Symbols.
    /// </summary>
    public class AdMobReviveManager : MonoBehaviour
    {
        public static AdMobReviveManager Instance { get; private set; }

        [Header("Google AdMob Production IDs (MindDoodlers)")]
        [SerializeField] private string androidAppId = "ca-app-pub-2620094529158311~7387793473";
        [SerializeField] private string androidRewardedInterstitialUnitId = "ca-app-pub-2620094529158311/3498191917";
        [SerializeField] private bool useGoogleTestUnitInEditor = true;

        private const string GoogleTestRewardedInterstitialId = "ca-app-pub-3940256099942544/5354046379";

        public bool IsAdReady { get; private set; }

#if ADMOB_SDK_INSTALLED
        private RewardedInterstitialAd _rewardedInterstitialAd;
#endif

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }

        private void Start()
        {
            InitializeSdk();
        }

        private string ActiveAdUnitId =>
            (Application.isEditor || Debug.isDebugBuild) && useGoogleTestUnitInEditor
                ? GoogleTestRewardedInterstitialId
                : androidRewardedInterstitialUnitId;

        public void InitializeSdk()
        {
#if ADMOB_SDK_INSTALLED
            MobileAds.RaiseAdEventsOnUnityMainThread = true;
            MobileAds.Initialize(_ =>
            {
                PreloadRewardedInterstitial();
            });
#else
            IsAdReady = true;
            Debug.Log($"[MindDoodlers AdMob] Ready in offline/editor mode (App ID: {androidAppId}).");
#endif
        }

        public void PreloadRewardedInterstitial()
        {
#if ADMOB_SDK_INSTALLED
            if (_rewardedInterstitialAd != null)
            {
                _rewardedInterstitialAd.Destroy();
                _rewardedInterstitialAd = null;
            }
            IsAdReady = false;

            var request = new AdRequest();
            RewardedInterstitialAd.Load(ActiveAdUnitId, request, (ad, error) =>
            {
                if (error != null || ad == null)
                {
                    IsAdReady = false;
                    Debug.LogWarning($"[MindDoodlers AdMob] Preload failed (offline or no fill): {error}");
                    return;
                }

                _rewardedInterstitialAd = ad;
                IsAdReady = true;

                ad.OnAdFullScreenContentClosed += () => PreloadRewardedInterstitial();
                ad.OnAdFullScreenContentFailed += _ => PreloadRewardedInterstitial();
            });
#endif
        }

        /// <summary>
        /// Displays the Rewarded Interstitial Ad and invokes onRewardGranted ONLY when AdMob confirms completion.
        /// Never auto-resumes gameplay until the player taps "Let's Continue".
        /// </summary>
        public void ShowReviveAd(Action onRewardGranted, Action<string> onFailedOrDismissed)
        {
#if ADMOB_SDK_INSTALLED
            if (_rewardedInterstitialAd != null && _rewardedInterstitialAd.CanShowAd())
            {
                bool earned = false;
                _rewardedInterstitialAd.Show(reward =>
                {
                    earned = true;
                    PlayerProgressStorage.ClaimAdReviveHearts();
                    onRewardGranted?.Invoke();
                });

                _rewardedInterstitialAd.OnAdFullScreenContentClosed += () =>
                {
                    if (!earned) onFailedOrDismissed?.Invoke("Ad closed before reward completed.");
                };
                return;
            }

            PreloadRewardedInterstitial();
            onFailedOrDismissed?.Invoke("No internet connection or ad not ready yet. You can restart this level free!");
#else
            // Editor preview fallback before importing the Google Mobile Ads package
            PlayerProgressStorage.ClaimAdReviveHearts();
            onRewardGranted?.Invoke();
#endif
        }
    }
}
