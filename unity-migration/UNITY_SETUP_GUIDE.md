# MindDoodlers: The Broken World — Native Android (Unity 6 URP) Production Guide

This folder (`/unity-migration`) contains the production **C# Core Engine, Boss State Machines, AdMob Manager, Performance Governor, and Custom URP Toon + Ink Shader** ported directly from MindDoodlers' verified Levels 1–3 gameplay.

---

## 1. Create the Native Unity Project (10 Minutes)

1. Open **Unity Hub** → Install **Unity 6 LTS** with the **Android Build Support** module (Android SDK, NDK, OpenJDK).
2. Create a new project using the **Universal 3D (URP — Mobile)** template named `MindDoodlersNative`.
3. Copy the entire `unity-migration/Assets/` folder into your Unity project's `Assets/` folder.
4. Copy your opening voiceover `public/audio/opening_vo.mp3` into `Assets/Audio/opening_vo.mp3`.

---

## 2. Exact Android Production Settings (Zero Lag, Play Store Ready)

Open **Edit → Project Settings → Player → Android**:
- **Package Name:** `com.minddoodlers.brokenworld`
- **Orientation:** `Landscape Left` + `Landscape Right` (Auto-Rotation enabled for landscape only)
- **Scripting Backend:** `IL2CPP`
- **Target Architectures:** Check **ARM64** (required by Google Play)
- **Graphics APIs:** `Vulkan` (primary), `OpenGLES3` (fallback)
- **Minimum API Level:** Android 7.0 (API 24)
- **Target API Level:** Android 15 (API 35)
- **Optimized Frame Pacing:** **Enabled** (eliminates frame jitter on 60Hz/90Hz/120Hz phones)
- **Texture Compression Format:** **ASTC** (6×6 for characters/props, 8×8 for terrain/sky)

Open **Edit → Project Settings → Graphics (URP Mobile Asset)**:
- **HDR:** Off (cuts mobile GPU bandwidth in half!)
- **MSAA:** Disabled on Low/Balanced, `2x` on High
- **Main Light Shadows:** Enabled (`1024×1024`, 1 Cascade, `26m` Shadow Distance)
- **Additional Lights:** Disabled (use **Baked Lightmaps** for all static world lighting!)

---

## 3. Google AdMob Native Android Integration

1. Import the official **Google Mobile Ads Unity Plugin** (`.unitypackage`) from GitHub (`googleads/googleads-mobile-unity`).
2. In **Assets → Google Mobile Ads → Settings**, enter your Android App ID:
   - `ca-app-pub-2620094529158311~7387793473`
3. In **Player Settings → Scripting Define Symbols**, add `ADMOB_SDK_INSTALLED`.
4. Attach `AdMobReviveManager.cs` to your persistent `GameRoot` object — it already points to your Rewarded Interstitial Ad Unit ID (`ca-app-pub-2620094529158311/3498191917`).

---

## 4. Scene Streaming Hierarchy (Single-Zone Memory Budget)

Create these 9 scenes and add them to **File → Build Profiles → Scene List**:
1. `00_PersistentCore` — Holds `PerformanceGovernor`, `AdMobReviveManager`, `HeroController`, Cinemachine Camera Rig, Touch HUD Canvas, Audio Manager.
2. `01_Title_OpeningStory` — Title screen + 70s Unity Timeline opening cutscene synced to `opening_vo.mp3`.
3. `02_Level1_Forest` — Glowing Blue Flower, Gravity Inversion ceiling slabs, 3 Memory Orbs, Ancient Tower cutscene.
4. `03_Level2_Town` — Town Square, NPCs, Well Portal, Crimson Clock Tower vista.
5. `04_Level2_TunnelChase` — Uses `TunnelChaseLogic.cs` with an object pool of 6 tunnel ring prefabs & 4 biome obstacle sets.
6. `05_Level2_BunkerBoss` — Thief Confrontation + `BurrowGuardianBoss.cs` + Elevator Escape.
7. `06_Level3_Courtyard` — 2 Pendulum Relays + Fractured Gravity Bridge + Colossal Clock Tower.
8. `07_Level3_ClockworkAscent` — 3-tier vertical shaft, rotating gears, 3 swinging pendulums, Gravity Lift Pads.
9. `08_Level3_SkyBelfryBoss` — `SleepingGiantBoss.cs`, 2 Gravity Anchor Pillars, 2 Orbital Gear Drones, World Restored finale.

`PerformanceGovernor.Instance.SwitchZoneScene("08_Level3_SkyBelfryBoss")` automatically unloads the previous scene and frees VRAM before loading the next zone.

---

## 5. Blender 3D Asset & Polygon Budget Checklist

Assign `Assets/Shaders/MindDoodlersToonURP.shader` to all materials below for MindDoodlers' signature 2-band cel look + crisp ink outline:

| Asset | Max Triangles (LOD0) | Texture Size (ASTC 6×6) | Required Animations |
| :--- | :---: | :---: | :--- |
| **Hero Doodle** | 3,500 | 1024×1024 | Idle, Walk, Run, Jump, Fall, DuckSlide, Dodge, Attack, Point, Celebrate |
| **Shadow Thief** | 3,500 | 1024×1024 | Sprint, SlideLeft/Right, Duck, Jump, LookBack, Stumble, Surrender |
| **Burrow Guardian (L2 Boss)** | 8,500 | 1024×1024 | Idle, WindupCharge, Charge, WindupSlam, Slam, LevitatedStagger, Defeat |
| **The Sleeping Giant (L3 Boss)** | 12,000 | 2048×2048 (Atlas) | Awakening, Idle, WindupSweep, Sweep, WindupSlam, Slam, CoreStagger, Pacified |
| **Orbital Gear Drone** | 1,200 | 512×512 | Spin, TelegraphCharge |
| **Environment Props (Trees, Rocks, Gears, Relays)** | 300–1,500 | Shared 1024×1024 Atlas | Static + GPU Instanced (`Enable GPU Instancing` checked on material!) |

---

## 6. Build & Profile Your Production `.aab`

1. Bake lightmaps for every static scene (**Window → Rendering → Lighting → Generate Lighting**, Progressive GPU, `512px` max atlas size, Directional Mode: Non-Directional).
2. Enable **Static** flags (`Contribute GI`, `Batching Static`, `Occluder/Occludee Static`) on all non-moving buildings, floors, and walls, then bake **Occlusion Culling**.
3. Open **File → Build Profiles → Android**, check **Build App Bundle (Google Play)**, attach your release keystore, and click **Build**.
4. Verify on a real mid-range Android phone in **Airplane Mode**:
   - Frame time locked at **≤ 33.3 ms (30 FPS)** over a 25-minute session.
   - Draw calls **≤ 100** per frame in Unity Profiler.
   - Total RAM **< 450 MB** across repeated `Level 1 → Level 2 → Level 3 → Title` transitions.
