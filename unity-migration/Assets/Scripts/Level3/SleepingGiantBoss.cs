using System;
using UnityEngine;

namespace MindDoodlers.Level3
{
    public enum GiantBossAction
    {
        Idle,
        WindupSweep,
        Sweep,
        WindupSlam,
        Slam,
        ArmExposed,
        WindupRing,
        ShockwaveRing,
        SummonWeights,
        Staggered,
        Defeated
    }

    [Serializable]
    public struct OrbitalDroneState
    {
        public bool active;
        public float angle;
        public float radius;
        public float fireTimer;
        public Transform visualTransform;
    }

    /// <summary>
    /// Native Unity C# controller for Level 3 — The Sleeping Giant.
    /// Direct 1-to-1 port of src/game/level3/level3Logic.ts:
    ///  - 3 Phases (180 -> 120 -> 60 -> 0 HP)
    ///  - >= 0.65s telegraphed Pendulum Sweep, Colossus Slam, Jumpable Shockwave Ring (y >= 0.72m clears!)
    ///  - 2 Orbital Gear Drones unlocking in Phase 2 & Phase 3
    ///  - Gravity Anchor / Gravity Pulse overload stagger exposing Sapphire Heart Core for 2.5x criticals
    /// </summary>
    public class SleepingGiantBoss : MonoBehaviour
    {
        public const float MaxHp = 180f;
        public const float ArenaRadius = 14.5f;

        [Header("References")]
        [SerializeField] private Transform playerTransform;
        [SerializeField] private Transform shockwaveRingMesh;
        [SerializeField] private Animator giantAnimator;
        [SerializeField] private OrbitalDroneState[] drones = new OrbitalDroneState[2];

        public event Action<int> OnPhaseChanged;
        public event Action<string> OnAlertTelegraph;
        public event Action<string> OnPlayerDamaged;
        public event Action<Vector3> OnSpawnClockWeight;
        public event Action OnGiantPacified;

        public float CurrentHp { get; private set; } = MaxHp;
        public int CurrentPhase { get; private set; } = 1;
        public GiantBossAction Action { get; private set; } = GiantBossAction.Idle;
        public bool IsWeakPointExposed => Action == GiantBossAction.Staggered || Action == GiantBossAction.ArmExposed;

        private float _actionTimer = 1.35f;
        private float _sweepAngleRad;
        private float _shockwaveRadius = -1f;
        private bool _shockwaveHitPlayer;
        private bool _damagedThisAction;
        private int _weightsToDrop;
        private float _weightSpawnTimer;

        public void ResetBoss()
        {
            CurrentHp = MaxHp;
            CurrentPhase = 1;
            Action = GiantBossAction.Idle;
            _actionTimer = 1.35f;
            _shockwaveRadius = -1f;
            _shockwaveHitPlayer = false;
            _damagedThisAction = false;
            for (int i = 0; i < drones.Length; i++)
            {
                drones[i].active = false;
                drones[i].angle = i * Mathf.PI;
                drones[i].radius = 7.4f;
                drones[i].fireTimer = 2.8f + i * 1.7f;
                if (drones[i].visualTransform != null) drones[i].visualTransform.gameObject.SetActive(false);
            }
            if (shockwaveRingMesh != null) shockwaveRingMesh.gameObject.SetActive(false);
        }

        public void TriggerGravityStagger(float durationSec = 4.6f)
        {
            if (Action == GiantBossAction.Defeated) return;
            Action = GiantBossAction.Staggered;
            _actionTimer = durationSec;
            OnAlertTelegraph?.Invoke("CORE EXPOSED! STRIKE NOW!");
            giantAnimator?.SetTrigger("Stagger");
        }

        public float TakePlayerStrike(Vector3 attackerPos, float baseDamage = 12f)
        {
            if (Action == GiantBossAction.Defeated) return 0f;
            float flatDist = Vector2.Distance(
                new Vector2(attackerPos.x, attackerPos.z),
                new Vector2(transform.position.x, transform.position.z));
            if (flatDist > 7.4f) return 0f;

            float mult = Action == GiantBossAction.Staggered ? 2.5f : (Action == GiantBossAction.ArmExposed ? 1.65f : 0.75f);
            float dealt = Mathf.Max(4f, Mathf.Round(baseDamage * mult));
            CurrentHp = Mathf.Max(0f, CurrentHp - dealt);

            if (CurrentHp <= 0f)
            {
                Action = GiantBossAction.Defeated;
                _shockwaveRadius = -1f;
                if (shockwaveRingMesh != null) shockwaveRingMesh.gameObject.SetActive(false);
                for (int i = 0; i < drones.Length; i++)
                {
                    drones[i].active = false;
                    if (drones[i].visualTransform != null) drones[i].visualTransform.gameObject.SetActive(false);
                }
                giantAnimator?.SetTrigger("Pacified");
                OnGiantPacified?.Invoke();
            }
            return dealt;
        }

        public void StepBoss(float dt, bool playerInvulnerable)
        {
            if (Action == GiantBossAction.Defeated || playerTransform == null) return;

            int nextPhase = CurrentHp <= 60f ? 3 : (CurrentHp <= 120f ? 2 : 1);
            if (nextPhase != CurrentPhase)
            {
                CurrentPhase = nextPhase;
                OnPhaseChanged?.Invoke(CurrentPhase);
                if (drones.Length >= 2)
                {
                    drones[0].active = CurrentPhase >= 2;
                    drones[1].active = CurrentPhase == 3;
                    for (int i = 0; i < drones.Length; i++)
                    {
                        if (drones[i].visualTransform != null)
                            drones[i].visualTransform.gameObject.SetActive(drones[i].active);
                    }
                }
            }

            Vector3 delta = playerTransform.position - transform.position;
            float distToGiant = Mathf.Sqrt(delta.x * delta.x + delta.z * delta.z);
            float angleToPlayer = Mathf.Atan2(delta.x, delta.z);
            float playerY = playerTransform.position.y;

            if (Action != GiantBossAction.Sweep && Action != GiantBossAction.Staggered && distToGiant > 0.1f)
            {
                Quaternion targetRot = Quaternion.LookRotation(new Vector3(delta.x, 0f, delta.z).normalized, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, 1f - Mathf.Exp(-3.2f * dt));
            }

            // Update orbital Gear Drones (Phase 2 & 3)
            float droneSpeed = CurrentPhase == 3 ? 0.95f : 0.68f;
            for (int i = 0; i < drones.Length; i++)
            {
                if (!drones[i].active) continue;
                drones[i].angle += dt * droneSpeed;
                Vector3 pos = transform.position + new Vector3(
                    Mathf.Sin(drones[i].angle) * drones[i].radius,
                    2.8f,
                    Mathf.Cos(drones[i].angle) * drones[i].radius);
                if (drones[i].visualTransform != null) drones[i].visualTransform.position = pos;

                if (Action != GiantBossAction.Staggered)
                {
                    drones[i].fireTimer -= dt;
                    if (drones[i].fireTimer <= 0f)
                    {
                        drones[i].fireTimer = CurrentPhase == 3 ? 4.4f : 5.6f;
                        OnSpawnClockWeight?.Invoke(playerTransform.position);
                    }
                }
            }

            // Expand Jumpable Shockwave Ring (y >= 0.72 clears safely!)
            if (_shockwaveRadius >= 0f)
            {
                float ringSpeed = CurrentPhase == 3 ? 11.2f : 9.4f;
                _shockwaveRadius += ringSpeed * dt;
                if (shockwaveRingMesh != null)
                {
                    shockwaveRingMesh.gameObject.SetActive(true);
                    shockwaveRingMesh.localScale = new Vector3(_shockwaveRadius, 1f, _shockwaveRadius);
                }

                if (!_shockwaveHitPlayer && !playerInvulnerable && playerY < 0.72f && Mathf.Abs(distToGiant - _shockwaveRadius) < 0.85f)
                {
                    _shockwaveHitPlayer = true;
                    OnPlayerDamaged?.Invoke("Caught by the Giant's Shockwave Ring! Jump over it!");
                }

                if (_shockwaveRadius > ArenaRadius + 2.5f)
                {
                    _shockwaveRadius = -1f;
                    if (shockwaveRingMesh != null) shockwaveRingMesh.gameObject.SetActive(false);
                }
            }

            _actionTimer -= dt;
            StepActionStateMachine(dt, distToGiant, angleToPlayer, playerY, playerInvulnerable);
        }

        private void StepActionStateMachine(float dt, float distToGiant, float angleToPlayer, float playerY, bool playerInvulnerable)
        {
            switch (Action)
            {
                case GiantBossAction.Staggered:
                    if (_actionTimer <= 0f) { Action = GiantBossAction.Idle; _actionTimer = 0.9f; }
                    break;

                case GiantBossAction.Idle:
                    if (_actionTimer > 0f) break;
                    _damagedThisAction = false;
                    if (CurrentPhase == 1)
                    {
                        if (distToGiant < 7.8f) { StartSweep(angleToPlayer, 0.82f); }
                        else { StartSlam(0.85f); }
                    }
                    else if (CurrentPhase == 2)
                    {
                        if (distToGiant < 6.8f) { StartSweep(angleToPlayer, 0.72f); }
                        else if (_shockwaveRadius < 0f) { StartRing(0.82f); }
                        else { Action = GiantBossAction.SummonWeights; _actionTimer = 1.9f; _weightsToDrop = 3; _weightSpawnTimer = 0.2f; OnAlertTelegraph?.Invoke("FALLING CLOCK-WEIGHTS! KEEP MOVING!"); }
                    }
                    else
                    {
                        if (_shockwaveRadius < 0f && distToGiant > 5.5f) { StartRing(0.72f); }
                        else if (distToGiant < 7.5f) { StartSweep(angleToPlayer, 0.65f); }
                        else { StartSlam(0.70f); }
                    }
                    break;

                case GiantBossAction.WindupSweep:
                    if (_actionTimer <= 0f) { Action = GiantBossAction.Sweep; _actionTimer = 0.52f; _damagedThisAction = false; }
                    break;

                case GiantBossAction.Sweep:
                    if (!_damagedThisAction && !playerInvulnerable && distToGiant < 7.2f && playerY < 1.55f)
                    {
                        float angDiff = Mathf.DeltaAngle(_sweepAngleRad * Mathf.Rad2Deg, angleToPlayer * Mathf.Rad2Deg) * Mathf.Deg2Rad;
                        if (Mathf.Abs(angDiff) < 1.15f)
                        {
                            _damagedThisAction = true;
                            OnPlayerDamaged?.Invoke("Swept by the Giant's Pendulum Arm!");
                        }
                    }
                    if (_actionTimer <= 0f) { Action = GiantBossAction.ArmExposed; _actionTimer = CurrentPhase == 3 ? 1.55f : 2.1f; OnAlertTelegraph?.Invoke("WRIST CRYSTAL EXPOSED! ATTACK!"); }
                    break;

                case GiantBossAction.WindupSlam:
                    if (_actionTimer <= 0f)
                    {
                        Action = GiantBossAction.Slam;
                        _actionTimer = 0.35f;
                        _damagedThisAction = false;
                        if (CurrentPhase >= 2) OnSpawnClockWeight?.Invoke(playerTransform.position);
                    }
                    break;

                case GiantBossAction.Slam:
                    Vector3 slamPoint = transform.position + transform.forward * 6.2f;
                    if (!_damagedThisAction && !playerInvulnerable && Vector2.Distance(
                            new Vector2(playerTransform.position.x, playerTransform.position.z),
                            new Vector2(slamPoint.x, slamPoint.z)) < 3.4f && playerY < 1.2f)
                    {
                        _damagedThisAction = true;
                        OnPlayerDamaged?.Invoke("Crushed by the Sleeping Giant's Slam!");
                    }
                    if (_actionTimer <= 0f) { Action = GiantBossAction.ArmExposed; _actionTimer = CurrentPhase == 3 ? 1.7f : 2.3f; OnAlertTelegraph?.Invoke("WRIST CRYSTAL EXPOSED! ATTACK!"); }
                    break;

                case GiantBossAction.ArmExposed:
                    if (_actionTimer <= 0f) { Action = GiantBossAction.Idle; _actionTimer = CurrentPhase == 3 ? 0.65f : 1.05f; }
                    break;

                case GiantBossAction.WindupRing:
                    if (_actionTimer <= 0f) { Action = GiantBossAction.ShockwaveRing; _actionTimer = 0.75f; _shockwaveRadius = 2.6f; _shockwaveHitPlayer = false; }
                    break;

                case GiantBossAction.ShockwaveRing:
                    if (_actionTimer <= 0f) { Action = GiantBossAction.Idle; _actionTimer = CurrentPhase == 3 ? 0.85f : 1.25f; }
                    break;

                case GiantBossAction.SummonWeights:
                    _weightSpawnTimer -= dt;
                    if (_weightsToDrop > 0 && _weightSpawnTimer <= 0f)
                    {
                        _weightsToDrop--;
                        _weightSpawnTimer = 0.55f;
                        OnSpawnClockWeight?.Invoke(playerTransform.position);
                    }
                    if (_actionTimer <= 0f) { Action = GiantBossAction.Idle; _actionTimer = 1.0f; }
                    break;
            }
        }

        private void StartSweep(float angleRad, float windup)
        {
            Action = GiantBossAction.WindupSweep;
            _actionTimer = windup;
            _sweepAngleRad = angleRad;
            OnAlertTelegraph?.Invoke("PENDULUM SWEEP! DODGE BACK!");
            giantAnimator?.SetTrigger("WindupSweep");
        }

        private void StartSlam(float windup)
        {
            Action = GiantBossAction.WindupSlam;
            _actionTimer = windup;
            OnAlertTelegraph?.Invoke("COLOSSUS SLAM! DODGE!");
            giantAnimator?.SetTrigger("WindupSlam");
        }

        private void StartRing(float windup)
        {
            Action = GiantBossAction.WindupRing;
            _actionTimer = windup;
            OnAlertTelegraph?.Invoke("SHOCKWAVE RING! JUMP!");
            giantAnimator?.SetTrigger("WindupRing");
        }

        /// <summary>Clockwork Ascent tier lookup & pendulum bob kinematics (y = 0..24m).</summary>
        public static int GetAscentTierForY(float playerY) => playerY >= 15.0f ? 3 : (playerY >= 7.0f ? 2 : 1);

        public static Vector3 ComputePendulumBobPosition(float pivotY, float z, float armLength, float speed, float phase, float maxAngle, float simClock)
        {
            float angle = Mathf.Sin(simClock * speed + phase) * maxAngle;
            return new Vector3(Mathf.Sin(angle) * armLength, pivotY - Mathf.Cos(angle) * armLength, z);
        }
    }
}
