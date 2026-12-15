using System.Collections;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace MindDoodlers.Core
{
    public enum GraphicsPreset
    {
        Low = 0,      // Ultra Cool: 0.72x render scale, shadows off, 30 FPS
        Balanced = 1, // Smooth Default: 0.88x render scale, 1 shadow caster, 30 FPS
        High = 2      // Crisp: 1.0x render scale, 1 shadow caster, 60 FPS optional
    }

    /// <summary>
    /// MindDoodlers Native Performance & Streaming Manager.
    /// Implements the full offline mobile optimization plan:
    ///  - 30 FPS thermal-safe baseline (with 60 FPS toggle)
    ///  - Low / Balanced / High URP presets + dynamic resolution scaling (0.65x..1.0x)
    ///  - Single-zone additive scene streaming with full asset & VRAM unloading on transitions
    /// </summary>
    public class PerformanceGovernor : MonoBehaviour
    {
        public static PerformanceGovernor Instance { get; private set; }

        [Header("Adaptive Resolution Governor")]
        [SerializeField] private float minRenderScale = 0.65f;
        [SerializeField] private float stepDownAmount = 0.06f;
        [SerializeField] private float stepUpAmount = 0.04f;
        [SerializeField] private int sampleWindowFrames = 45;

        public GraphicsPreset CurrentPreset { get; private set; } = GraphicsPreset.Balanced;
        public int TargetFps { get; private set; } = 30;
        public string ActiveZoneScene { get; private set; }

        private float _baseRenderScale = 0.88f;
        private float _currentScaleMultiplier = 1.0f;
        private float _accumulatedFrameMs = 0f;
        private int _sampleCount = 0;
        private int _lagStreaks = 0;
        private int _headroomStreaks = 0;
        private bool _isSwitchingScene = false;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);

            var progress = PlayerProgressStorage.Load();
            ApplyPreset((GraphicsPreset)progress.graphicsQuality, progress.targetFpsCap, persist: false);
        }

        public void ApplyPreset(GraphicsPreset preset, int fpsCap, bool persist = true)
        {
            CurrentPreset = preset;
            TargetFps = fpsCap == 60 ? 60 : 30;

            QualitySettings.vSyncCount = 0;
            Application.targetFrameRate = TargetFps;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;

            _baseRenderScale = preset switch
            {
                GraphicsPreset.Low => 0.72f,
                GraphicsPreset.Balanced => 0.88f,
                _ => 1.00f
            };
            _currentScaleMultiplier = 1.0f;
            _accumulatedFrameMs = 0f;
            _sampleCount = 0;
            _lagStreaks = 0;
            _headroomStreaks = 0;

            ApplyUrpSettings(preset, _baseRenderScale);

            if (persist)
            {
                var p = PlayerProgressStorage.Load();
                p.graphicsQuality = (int)preset;
                p.targetFpsCap = TargetFps;
                PlayerProgressStorage.Save(p);
            }
        }

        private void ApplyUrpSettings(GraphicsPreset preset, float renderScale)
        {
            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)
            {
                urp.renderScale = Mathf.Clamp(renderScale, minRenderScale, 1.0f);
                urp.msaaSampleCount = preset == GraphicsPreset.High ? 2 : 1;
                urp.shadowDistance = preset == GraphicsPreset.Low ? 0f : (preset == GraphicsPreset.Balanced ? 26f : 38f);
            }
        }

        private void Update()
        {
            if (Time.timeScale <= 0f || _isSwitchingScene) return;

            float dtMs = Time.unscaledDeltaTime * 1000f;
            if (dtMs > 250f) return; // ignore pause/focus spikes

            _accumulatedFrameMs += dtMs;
            _sampleCount++;

            if (_sampleCount < sampleWindowFrames) return;

            float avgMs = _accumulatedFrameMs / _sampleCount;
            float budgetMs = 1000f / TargetFps;
            _accumulatedFrameMs = 0f;
            _sampleCount = 0;

            if (avgMs > budgetMs * 1.15f)
            {
                _lagStreaks++;
                _headroomStreaks = 0;
                if (_lagStreaks >= 2)
                {
                    _lagStreaks = 0;
                    _currentScaleMultiplier = Mathf.Max(minRenderScale / _baseRenderScale, _currentScaleMultiplier - stepDownAmount);
                    ApplyUrpSettings(CurrentPreset, _baseRenderScale * _currentScaleMultiplier);
                }
            }
            else if (avgMs < budgetMs * 0.82f && _currentScaleMultiplier < 1.0f)
            {
                _headroomStreaks++;
                _lagStreaks = 0;
                if (_headroomStreaks >= 4)
                {
                    _headroomStreaks = 0;
                    _currentScaleMultiplier = Mathf.Min(1.0f, _currentScaleMultiplier + stepUpAmount);
                    ApplyUrpSettings(CurrentPreset, _baseRenderScale * _currentScaleMultiplier);
                }
            }
        }

        /// <summary>
        /// Guarantees ONLY ONE level/zone scene stays resident in RAM & GPU memory at any time.
        /// Cleanly unloads the previous zone before loading the next and triggers asset cleanup.
        /// </summary>
        public void SwitchZoneScene(string targetSceneName, System.Action onLoaded = null)
        {
            if (_isSwitchingScene) return;
            StartCoroutine(SwitchZoneRoutine(targetSceneName, onLoaded));
        }

        private IEnumerator SwitchZoneRoutine(string targetSceneName, System.Action onLoaded)
        {
            _isSwitchingScene = true;

            if (!string.IsNullOrEmpty(ActiveZoneScene) && SceneManager.GetSceneByName(ActiveZoneScene).isLoaded)
            {
                yield return SceneManager.UnloadSceneAsync(ActiveZoneScene);
                yield return Resources.UnloadUnusedAssets();
                System.GC.Collect();
            }

            AsyncOperation loadOp = SceneManager.LoadSceneAsync(targetSceneName, LoadSceneMode.Additive);
            while (loadOp != null && !loadOp.isDone)
            {
                yield return null;
            }

            Scene loaded = SceneManager.GetSceneByName(targetSceneName);
            if (loaded.IsValid())
            {
                SceneManager.SetActiveScene(loaded);
                ActiveZoneScene = targetSceneName;
            }

            _isSwitchingScene = false;
            onLoaded?.Invoke();
        }
    }
}
