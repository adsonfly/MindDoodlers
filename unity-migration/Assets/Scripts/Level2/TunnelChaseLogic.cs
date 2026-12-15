using System;
using UnityEngine;

namespace MindDoodlers.Level2
{
    public enum TunnelZoneId
    {
        EarthTunnel = 0,
        InsectNest = 1,
        CrystalCavern = 2,
        BunkerApproach = 3
    }

    public enum ObstacleLane
    {
        Left = -1,
        Center = 0,
        Right = 1,
        All = 99
    }

    [Flags]
    public enum AvoidanceSolution
    {
        None = 0,
        Left = 1 << 0,
        Center = 1 << 1,
        Right = 1 << 2,
        Jump = 1 << 3,
        Duck = 1 << 4,
        GravityPulse = 1 << 5
    }

    [Serializable]
    public readonly struct TunnelObstacleSpec
    {
        public readonly int Index;
        public readonly string Id;
        public readonly string Name;
        public readonly TunnelZoneId Zone;
        public readonly float Distance;
        public readonly ObstacleLane Lane;
        public readonly AvoidanceSolution Solutions;
        public readonly int ThiefTargetLane;

        public TunnelObstacleSpec(int index, string id, string name, TunnelZoneId zone, float distance, ObstacleLane lane, AvoidanceSolution solutions, int thiefTargetLane)
        {
            Index = index;
            Id = id;
            Name = name;
            Zone = zone;
            Distance = distance;
            Lane = lane;
            Solutions = solutions;
            ThiefTargetLane = thiefTargetLane;
        }
    }

    /// <summary>
    /// Complete native C# port of Level 2's 24-Obstacle Underground Pursuit & Recycling Window.
    /// Keeps ONLY obstacles within [playerDist - 12m, playerDist + 85m] mounted & simulated.
    /// </summary>
    public static class TunnelChaseLogic
    {
        public const float LaneWidth = 2.05f;
        public const float TunnelHalfWidth = 3.35f;
        public const float TunnelLength = 560f;
        public const float ActiveBehindWindow = 12f;
        public const float ActiveAheadWindow = 85f;

        public static readonly float[] CheckpointDistances = { 0f, 152f, 288f, 426f };

        public static readonly TunnelObstacleSpec[] Obstacles =
        {
            // Zone 1: Earth Tunnel (1-6)
            new(1,  "L2_OBS_001", "Small Central Rock",         TunnelZoneId.EarthTunnel,    32f,  ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Right, -1),
            new(2,  "L2_OBS_002", "Low Tree Root",              TunnelZoneId.EarthTunnel,    54f,  ObstacleLane.All,    AvoidanceSolution.Duck, 0),
            new(3,  "L2_OBS_003", "Fallen Wooden Beam",         TunnelZoneId.EarthTunnel,    76f,  ObstacleLane.All,    AvoidanceSolution.Jump, 0),
            new(4,  "L2_OBS_004", "Two Staggered Stones",       TunnelZoneId.EarthTunnel,    98f,  ObstacleLane.Left,   AvoidanceSolution.Right, 1),
            new(5,  "L2_OBS_005", "Mud Patch & Rock",           TunnelZoneId.EarthTunnel,    120f, ObstacleLane.Right,  AvoidanceSolution.Left | AvoidanceSolution.Jump, -1),
            new(6,  "L2_OBS_006", "Narrow Curved Passage",      TunnelZoneId.EarthTunnel,    142f, ObstacleLane.Center, AvoidanceSolution.Center, 0),
            // Zone 2: Insect Nest (7-12)
            new(7,  "L2_OBS_007", "Giant Crawling Beetle",      TunnelZoneId.InsectNest,     168f, ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Right, 1),
            new(8,  "L2_OBS_008", "Hanging Spiderweb",          TunnelZoneId.InsectNest,     190f, ObstacleLane.All,    AvoidanceSolution.Duck | AvoidanceSolution.Left, -1),
            new(9,  "L2_OBS_009", "Two Moving Insects",         TunnelZoneId.InsectNest,     212f, ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Center | AvoidanceSolution.Right, -1),
            new(10, "L2_OBS_010", "Burrowing Insect Emerging",  TunnelZoneId.InsectNest,     234f, ObstacleLane.Left,   AvoidanceSolution.Center | AvoidanceSolution.Right, 1),
            new(11, "L2_OBS_011", "Falling Soil Chunks",        TunnelZoneId.InsectNest,     256f, ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Right, -1),
            new(12, "L2_OBS_012", "Beetle Swarm Corridor",      TunnelZoneId.InsectNest,     278f, ObstacleLane.Right,  AvoidanceSolution.Right, 1),
            // Zone 3: Crystal Cavern (13-18)
            new(13, "L2_OBS_013", "Crystal Spike Cluster",      TunnelZoneId.CrystalCavern,  306f, ObstacleLane.Left,   AvoidanceSolution.Left, -1),
            new(14, "L2_OBS_014", "Rolling Boulder",            TunnelZoneId.CrystalCavern,  328f, ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Right, -1),
            new(15, "L2_OBS_015", "Broken Underground Rail",    TunnelZoneId.CrystalCavern,  350f, ObstacleLane.All,    AvoidanceSolution.Jump, 0),
            new(16, "L2_OBS_016", "Swinging Stone Pendulum",    TunnelZoneId.CrystalCavern,  372f, ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Center | AvoidanceSolution.Right, 1),
            new(17, "L2_OBS_017", "Collapsing Tunnel Ceiling",  TunnelZoneId.CrystalCavern,  394f, ObstacleLane.Right,  AvoidanceSolution.Left | AvoidanceSolution.Center, -1),
            new(18, "L2_OBS_018", "Crystal Barrier",            TunnelZoneId.CrystalCavern,  416f, ObstacleLane.All,    AvoidanceSolution.GravityPulse, 0),
            // Zone 4: Bunker Approach (19-24)
            new(19, "L2_OBS_019", "Broken Metal Pipe",          TunnelZoneId.BunkerApproach, 444f, ObstacleLane.All,    AvoidanceSolution.Duck, 0),
            new(20, "L2_OBS_020", "Rotating Ventilation Fan",   TunnelZoneId.BunkerApproach, 465f, ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Right | AvoidanceSolution.Duck, -1),
            new(21, "L2_OBS_021", "Moving Security Gate",       TunnelZoneId.BunkerApproach, 486f, ObstacleLane.Center, AvoidanceSolution.Left | AvoidanceSolution.Center | AvoidanceSolution.Right, 1),
            new(22, "L2_OBS_022", "Electrical Floor Hazard",    TunnelZoneId.BunkerApproach, 507f, ObstacleLane.Center, AvoidanceSolution.Jump | AvoidanceSolution.Right, 1),
            new(23, "L2_OBS_023", "Rapid Debris Sequence",      TunnelZoneId.BunkerApproach, 528f, ObstacleLane.All,    AvoidanceSolution.Duck | AvoidanceSolution.Left, -1),
            new(24, "L2_OBS_024", "Collapsing Bunker Entrance", TunnelZoneId.BunkerApproach, 548f, ObstacleLane.Center, AvoidanceSolution.Center | AvoidanceSolution.Duck, 0),
        };

        public static TunnelZoneId GetZoneForDistance(float dist)
        {
            if (dist < 152f) return TunnelZoneId.EarthTunnel;
            if (dist < 288f) return TunnelZoneId.InsectNest;
            if (dist < 426f) return TunnelZoneId.CrystalCavern;
            return TunnelZoneId.BunkerApproach;
        }

        public static int GetCheckpointIndex(float dist)
        {
            if (dist >= CheckpointDistances[3]) return 3;
            if (dist >= CheckpointDistances[2]) return 2;
            if (dist >= CheckpointDistances[1]) return 1;
            return 0;
        }

        public static float GetTargetSlideSpeed(float dist)
        {
            if (dist < 20f)  return 12.0f + (dist / 20f) * 2.0f;
            if (dist < 152f) return 14.0f + ((dist - 20f) / 132f) * 1.8f;
            if (dist < 288f) return 15.8f + ((dist - 152f) / 136f) * 1.6f;
            if (dist < 426f) return 17.4f + ((dist - 288f) / 138f) * 1.6f;
            return Mathf.Min(20.5f, 19.0f + ((dist - 426f) / 134f) * 1.5f);
        }

        public static bool IsWithinStreamingWindow(float obstacleDist, float playerDist)
        {
            return obstacleDist >= playerDist - ActiveBehindWindow &&
                   obstacleDist <= playerDist + ActiveAheadWindow;
        }

        /// <summary>
        /// Deterministic curved 3D underground tunnel centerline for zero-allocation spline travel.
        /// </summary>
        public static Vector3 EvaluateTunnelCenter(float d)
        {
            float x = Mathf.Sin(d * 0.017f) * 9.5f + Mathf.Sin(d * 0.041f) * 2.8f;
            float y = -d * 0.14f + Mathf.Cos(d * 0.023f) * 1.8f;
            float z = -d;
            return new Vector3(x, y, z);
        }

        public static bool IsObstacleAvoided(TunnelObstacleSpec spec, float playerLateralX, float playerHeightY, bool isDucking, bool pulseShieldActive)
        {
            // Gravity Pulse 3s protective shield shatters ALL 24 obstacles with zero heart loss!
            if (pulseShieldActive) return true;

            if ((spec.Solutions & AvoidanceSolution.Jump) != 0 && playerHeightY >= 0.72f) return true;
            if ((spec.Solutions & AvoidanceSolution.Duck) != 0 && isDucking) return true;
            if ((spec.Solutions & AvoidanceSolution.Left) != 0 && playerLateralX <= -0.95f) return true;
            if ((spec.Solutions & AvoidanceSolution.Right) != 0 && playerLateralX >= 0.95f) return true;
            if ((spec.Solutions & AvoidanceSolution.Center) != 0 && Mathf.Abs(playerLateralX) <= 0.85f) return true;
            return false;
        }
    }
}
