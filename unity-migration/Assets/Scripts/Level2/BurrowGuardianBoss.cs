using System;
using UnityEngine;

namespace MindDoodlers.Level2
{
    public enum GuardianAction
    {
        Idle,
        WindupCharge,
        Charge,
        WindupSlam,
        Slam,
        LevitatedStagger,
        Defeated
    }

    /// <summary>
    /// Native Unity C# controller for Level 2's 3-Phase Burrow Guardian Boss.
    /// Phase 1 (100-67 HP): Telegraphed Charge & Claw Slam
    /// Phase 2 (66-34 HP): Faster combos + Gravity Device levitation stagger
    /// Phase 3 (33-0 HP): Overdrive slam shockwave + 2.5x critical weak-point belly exposure
    /// </summary>
    public class BurrowGuardianBoss : MonoBehaviour
    {
        public const float MaxHp = 100f;

        [Header("References")]
        [SerializeField] private Transform playerTransform;
        [SerializeField] private Animator animator;

        public event Action<int> OnPhaseChanged;
        public event Action<string> OnAlertTelegraph;
        public event Action<string> OnPlayerDamaged;
        public event Action OnDefeated;

        public float CurrentHp { get; private set; } = MaxHp;
        public int CurrentPhase { get; private set; } = 1;
        public GuardianAction Action { get; private set; } = GuardianAction.Idle;
        public bool IsStaggered => Action == GuardianAction.LevitatedStagger;

        private float _actionTimer = 1.4f;
        private bool _damagedThisAction = false;
        private Vector3 _chargeDir;

        public void ResetBoss()
        {
            CurrentHp = MaxHp;
            CurrentPhase = 1;
            Action = GuardianAction.Idle;
            _actionTimer = 1.4f;
            _damagedThisAction = false;
        }

        public void TriggerGravityDeviceStagger(float duration = 4.2f)
        {
            if (Action == GuardianAction.Defeated) return;
            Action = GuardianAction.LevitatedStagger;
            _actionTimer = duration;
            OnAlertTelegraph?.Invoke("WEAK POINT EXPOSED! ATTACK NOW!");
            animator?.SetTrigger("Stagger");
        }

        public float TakePlayerStrike(Vector3 attackerPos, float baseDamage = 10f)
        {
            if (Action == GuardianAction.Defeated) return 0f;
            if (Vector3.Distance(attackerPos, transform.position) > 5.2f) return 0f;

            float mult = IsStaggered ? 2.5f : 0.8f;
            float dealt = Mathf.Round(baseDamage * mult);
            CurrentHp = Mathf.Max(0f, CurrentHp - dealt);

            int nextPhase = CurrentHp <= 33f ? 3 : (CurrentHp <= 66f ? 2 : 1);
            if (nextPhase != CurrentPhase)
            {
                CurrentPhase = nextPhase;
                OnPhaseChanged?.Invoke(CurrentPhase);
            }

            if (CurrentHp <= 0f)
            {
                Action = GuardianAction.Defeated;
                animator?.SetTrigger("Defeat");
                OnDefeated?.Invoke();
            }
            return dealt;
        }

        public void StepBoss(float dt, bool playerInvulnerable)
        {
            if (Action == GuardianAction.Defeated || playerTransform == null) return;

            _actionTimer -= dt;
            Vector3 toPlayer = playerTransform.position - transform.position;
            toPlayer.y = 0f;
            float dist = toPlayer.magnitude;

            if (Action != GuardianAction.Charge && Action != GuardianAction.LevitatedStagger && dist > 0.1f)
            {
                Quaternion look = Quaternion.LookRotation(toPlayer.normalized, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-5f * dt));
            }

            switch (Action)
            {
                case GuardianAction.LevitatedStagger:
                    if (_actionTimer <= 0f)
                    {
                        Action = GuardianAction.Idle;
                        _actionTimer = 0.9f;
                    }
                    break;

                case GuardianAction.Idle:
                    if (_actionTimer <= 0f)
                    {
                        _damagedThisAction = false;
                        if (dist > 6.5f)
                        {
                            Action = GuardianAction.WindupCharge;
                            _actionTimer = CurrentPhase == 3 ? 0.65f : 0.85f;
                            _chargeDir = toPlayer.normalized;
                            OnAlertTelegraph?.Invoke("GUARDIAN CHARGE! DODGE SIDEWAYS!");
                            animator?.SetTrigger("WindupCharge");
                        }
                        else
                        {
                            Action = GuardianAction.WindupSlam;
                            _actionTimer = CurrentPhase == 3 ? 0.65f : 0.85f;
                            OnAlertTelegraph?.Invoke("GROUND SLAM! JUMP OR DODGE!");
                            animator?.SetTrigger("WindupSlam");
                        }
                    }
                    break;

                case GuardianAction.WindupCharge:
                    if (_actionTimer <= 0f)
                    {
                        Action = GuardianAction.Charge;
                        _actionTimer = 0.72f;
                    }
                    break;

                case GuardianAction.Charge:
                    float spd = CurrentPhase == 3 ? 13.5f : 10.5f;
                    transform.position += _chargeDir * (spd * dt);
                    if (!_damagedThisAction && !playerInvulnerable && dist < 2.6f)
                    {
                        _damagedThisAction = true;
                        OnPlayerDamaged?.Invoke("Ramming hit from the Burrow Guardian!");
                    }
                    if (_actionTimer <= 0f)
                    {
                        Action = GuardianAction.Idle;
                        _actionTimer = CurrentPhase == 3 ? 0.75f : 1.15f;
                    }
                    break;

                case GuardianAction.WindupSlam:
                    if (_actionTimer <= 0f)
                    {
                        Action = GuardianAction.Slam;
                        _actionTimer = 0.35f;
                    }
                    break;

                case GuardianAction.Slam:
                    if (!_damagedThisAction && !playerInvulnerable && dist < 4.5f && playerTransform.position.y < 1.1f)
                    {
                        _damagedThisAction = true;
                        OnPlayerDamaged?.Invoke("Caught in the Burrow Guardian's Slam!");
                    }
                    if (_actionTimer <= 0f)
                    {
                        Action = GuardianAction.Idle;
                        _actionTimer = CurrentPhase == 3 ? 0.8f : 1.2f;
                    }
                    break;
            }
        }
    }
}
