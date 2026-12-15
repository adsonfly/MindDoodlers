using System;
using System.IO;
using UnityEngine;

namespace MindDoodlers.Core
{
    /// <summary>
    /// Persistent offline player progression & 3-heart chance lifecycle.
    /// Direct native C# port of src/game/progressStorage.ts:
    ///  - Monotonic level unlock (1 -> 2 -> 3) that never demotes on AdMob decline or restart.
    ///  - Strict 3-heart depletion, +3 hearts rewarded ad revive, and offline JSON storage.
    /// </summary>
    [Serializable]
    public class PlayerProgressData
    {
        public int currentLevel = 1; // 1, 2, or 3
        public bool level1Completed = false;
        public bool level2Completed = false;
        public bool level3Completed = false;
        public int chanceHearts = PlayerProgressStorage.MaxChanceHearts;
        public int totalAdsClaimed = 0;
        public int graphicsQuality = 1; // 0 = Low, 1 = Balanced, 2 = High
        public int targetFpsCap = 30;   // 30 FPS default on Android for zero thermal throttling
    }

    public readonly struct HeartConsumeResult
    {
        public readonly int HeartsRemaining;
        public readonly bool OutOfHearts;

        public HeartConsumeResult(int heartsRemaining, bool outOfHearts)
        {
            HeartsRemaining = heartsRemaining;
            OutOfHearts = outOfHearts;
        }
    }

    public static class PlayerProgressStorage
    {
        public const int MaxChanceHearts = 3;
        public const int AdRewardHearts = 3;
        private const string SaveFileName = "minddoodlers_progress_v1.json";

        private static string SavePath => Path.Combine(Application.persistentDataPath, SaveFileName);
        private static PlayerProgressData _cached;

        public static PlayerProgressData Load()
        {
            if (_cached != null) return _cached;

            try
            {
                if (File.Exists(SavePath))
                {
                    string json = File.ReadAllText(SavePath);
                    var loaded = JsonUtility.FromJson<PlayerProgressData>(json);
                    if (loaded != null)
                    {
                        loaded.currentLevel = Mathf.Clamp(loaded.currentLevel, 1, 3);
                        loaded.chanceHearts = Mathf.Clamp(loaded.chanceHearts, 0, MaxChanceHearts);
                        loaded.targetFpsCap = loaded.targetFpsCap == 60 ? 60 : 30;
                        loaded.graphicsQuality = Mathf.Clamp(loaded.graphicsQuality, 0, 2);
                        _cached = loaded;
                        return _cached;
                    }
                }
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[MindDoodlers] Progress load fallback: {ex.Message}");
            }

            _cached = new PlayerProgressData();
            return _cached;
        }

        public static void Save(PlayerProgressData data)
        {
            if (data == null) return;
            data.currentLevel = Mathf.Clamp(data.currentLevel, 1, 3);
            data.chanceHearts = Mathf.Clamp(data.chanceHearts, 0, MaxChanceHearts);
            _cached = data;

            try
            {
                string json = JsonUtility.ToJson(data, prettyPrint: true);
                File.WriteAllText(SavePath, json);
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[MindDoodlers] Progress save warning: {ex.Message}");
            }
        }

        public static PlayerProgressData UnlockLevel(int level, bool completedPrev = false)
        {
            var data = Load();
            data.currentLevel = Mathf.Clamp(Mathf.Max(data.currentLevel, level), 1, 3);
            if (completedPrev && level == 2) data.level1Completed = true;
            if (completedPrev && level == 3) data.level2Completed = true;
            Save(data);
            return data;
        }

        public static HeartConsumeResult ConsumeHeart()
        {
            var data = Load();
            data.chanceHearts = Mathf.Max(0, data.chanceHearts - 1);
            Save(data);
            return new HeartConsumeResult(data.chanceHearts, data.chanceHearts <= 0);
        }

        public static PlayerProgressData ClaimAdReviveHearts()
        {
            var data = Load();
            data.chanceHearts = AdRewardHearts;
            data.totalAdsClaimed += 1;
            Save(data);
            return data;
        }

        public static PlayerProgressData DeclineAdAndRestartSameLevel(int activeLevel)
        {
            var data = Load();
            data.currentLevel = Mathf.Clamp(Mathf.Max(data.currentLevel, activeLevel), 1, 3);
            data.chanceHearts = MaxChanceHearts;
            Save(data);
            return data;
        }
    }
}
