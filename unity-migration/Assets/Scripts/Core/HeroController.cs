using System;
using UnityEngine;

namespace MindDoodlers.Core
{
    /// <summary>
    /// Native Unity CharacterController for MindDoodlers Hero across Levels 1, 2 & 3.
    /// Supports:
    ///  - Camera-relative 360° walk/sprint
    ///  - Normal (-1) & Inverted (+1) Gravity (Level 1) with smooth visual roll
    ///  - Coyote time (0.14s) & Jump input buffering (0.14s)
    ///  - Combat Dodge dash with i-frames (0.32s invulnerability, 0.85s cooldown)
    ///  - Melee Attack trigger
    ///  - 3-Second Gravity Pulse Protective Shield (30s cooldown, auto-refreshed on AdMob revive)
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class HeroController : MonoBehaviour
    {
        public const float PulseActiveDuration = 3.0f;
        public const float PulseCooldownDuration = 30.0f;

        [Header("Movement Tuning")]
        [SerializeField] private float walkSpeed = 6.2f;
        [SerializeField] private float sprintSpeed = 8.4f;
        [SerializeField] private float jumpSpeed = 9.2f;
        [SerializeField] private float gravityMagnitude = 24.0f;
        [SerializeField] private float coyoteDuration = 0.14f;
        [SerializeField] private float jumpBufferDuration = 0.14f;

        [Header("Combat & Shield")]
        [SerializeField] private float dodgeSpeed = 13.0f;
        [SerializeField] private float dodgeDuration = 0.24f;
        [SerializeField] private float dodgeCooldown = 0.85f;
        [SerializeField] private float attackCooldown = 0.38f;
        [SerializeField] private Transform visualRoot;
        [SerializeField] private GameObject gravityShieldVfx;

        public event Action OnAttackTriggered;
        public event Action OnGravityPulseActivated;
        public event Action<int> OnGravityFlipped;

        public int GravityDir { get; private set; } = -1; // -1 = normal downward, +1 = inverted upward
        public bool IsGrounded { get; private set; }
        public bool IsPulseShieldActive => _pulseActiveSec > 0f;
        public float PulseActiveRemaining => Mathf.Max(0f, _pulseActiveSec);
        public float PulseCooldownRemaining => Mathf.Max(0f, _pulseCooldownSec);
        public bool IsInvulnerable => _invulnTimer > 0f || IsPulseShieldActive;
        public bool IsDodging => _dodgeTimer > 0f;

        private CharacterController _cc;
        private Vector3 _velocity;
        private float _coyoteTimer;
        private float _jumpBufferTimer;
        private float _dodgeTimer;
        private float _dodgeCooldownTimer;
        private Vector3 _dodgeDir;
        private float _attackCooldownTimer;
        private float _invulnTimer;
        private float _pulseActiveSec;
        private float _pulseCooldownSec;
        private float _visualRoll;

        // Input state written by mobile TouchHUD or keyboard/gamepad
        public Vector2 MoveInput { get; set; }
        public bool SprintHeld { get; set; }

        private void Awake()
        {
            _cc = GetComponent<CharacterController>();
        }

        public void QueueJump() => _jumpBufferTimer = jumpBufferDuration;

        public void TriggerDodge(Transform cameraTransform)
        {
            if (_dodgeCooldownTimer > 0f || _dodgeTimer > 0f) return;
            _dodgeTimer = dodgeDuration;
            _dodgeCooldownTimer = dodgeCooldown;
            _invulnTimer = Mathf.Max(_invulnTimer, 0.34f);

            Vector3 dir = GetCameraRelativeDir(cameraTransform);
            _dodgeDir = dir.sqrMagnitude > 0.04f ? dir.normalized : transform.forward;
        }

        public bool TriggerAttack()
        {
            if (_attackCooldownTimer > 0f) return false;
            _attackCooldownTimer = attackCooldown;
            OnAttackTriggered?.Invoke();
            return true;
        }

        public bool TriggerGravityPulse()
        {
            if (_pulseActiveSec > 0f || _pulseCooldownSec > 0f) return false;
            _pulseActiveSec = PulseActiveDuration;
            _pulseCooldownSec = PulseCooldownDuration;
            if (gravityShieldVfx != null) gravityShieldVfx.SetActive(true);
            OnGravityPulseActivated?.Invoke();
            return true;
        }

        public void ResetPulseReadyAfterAdRevive()
        {
            _pulseActiveSec = 0f;
            _pulseCooldownSec = 0f;
            _invulnTimer = 2.2f;
            if (gravityShieldVfx != null) gravityShieldVfx.SetActive(false);
        }

        public void SetGravityDirection(int dir)
        {
            int normalized = dir > 0 ? 1 : -1;
            if (GravityDir == normalized) return;
            GravityDir = normalized;
            _velocity.y = normalized * 2.2f;
            IsGrounded = false;
            OnGravityFlipped?.Invoke(GravityDir);
        }

        public void GrantInvulnerability(float seconds)
        {
            _invulnTimer = Mathf.Max(_invulnTimer, seconds);
        }

        public void ApplyVerticalBoost(float boostVelocityY)
        {
            _velocity.y = boostVelocityY;
            IsGrounded = false;
        }

        public void TeleportTo(Vector3 pos, float yawDeg, int gravDir = -1)
        {
            _cc.enabled = false;
            transform.position = pos;
            transform.rotation = Quaternion.Euler(0f, yawDeg, 0f);
            _velocity = Vector3.zero;
            GravityDir = gravDir > 0 ? 1 : -1;
            _visualRoll = GravityDir > 0 ? 180f : 0f;
            _cc.enabled = true;
        }

        private void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, 0.05f);
            if (dt <= 0f) return;

            if (_invulnTimer > 0f) _invulnTimer = Mathf.Max(0f, _invulnTimer - dt);
            if (_dodgeCooldownTimer > 0f) _dodgeCooldownTimer = Mathf.Max(0f, _dodgeCooldownTimer - dt);
            if (_attackCooldownTimer > 0f) _attackCooldownTimer = Mathf.Max(0f, _attackCooldownTimer - dt);
            if (_jumpBufferTimer > 0f) _jumpBufferTimer = Mathf.Max(0f, _jumpBufferTimer - dt);

            if (_pulseActiveSec > 0f)
            {
                _pulseActiveSec = Mathf.Max(0f, _pulseActiveSec - dt);
                if (_pulseActiveSec <= 0f && gravityShieldVfx != null)
                {
                    gravityShieldVfx.SetActive(false);
                }
            }
            else if (_pulseCooldownSec > 0f)
            {
                _pulseCooldownSec = Mathf.Max(0f, _pulseCooldownSec - dt);
            }

            // Ground / ceiling contact probe depending on gravity direction
            bool touchingSupport = GravityDir < 0
                ? _cc.isGrounded
                : (_cc.collisionFlags & CollisionFlags.Above) != 0;

            IsGrounded = touchingSupport;
            if (IsGrounded)
            {
                _coyoteTimer = coyoteDuration;
                if ((GravityDir < 0 && _velocity.y < -1.5f) || (GravityDir > 0 && _velocity.y > 1.5f))
                {
                    _velocity.y = GravityDir * 1.5f;
                }
            }
            else
            {
                _coyoteTimer = Mathf.Max(0f, _coyoteTimer - dt);
            }

            Vector3 horizMove;
            if (_dodgeTimer > 0f)
            {
                _dodgeTimer = Mathf.Max(0f, _dodgeTimer - dt);
                horizMove = _dodgeDir * dodgeSpeed;
            }
            else
            {
                Vector3 moveDir = GetCameraRelativeDir(Camera.main != null ? Camera.main.transform : null);
                float spd = SprintHeld ? sprintSpeed : walkSpeed;
                horizMove = moveDir * spd;

                if (moveDir.sqrMagnitude > 0.02f)
                {
                    Quaternion targetRot = Quaternion.LookRotation(moveDir, Vector3.up);
                    transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, 1f - Mathf.Exp(-12f * dt));
                }
            }

            if (_jumpBufferTimer > 0f && _coyoteTimer > 0f)
            {
                _velocity.y = -GravityDir * jumpSpeed;
                _jumpBufferTimer = 0f;
                _coyoteTimer = 0f;
                IsGrounded = false;
            }

            _velocity.y += GravityDir * gravityMagnitude * dt;
            _velocity.y = Mathf.Clamp(_velocity.y, -28f, 28f);

            Vector3 motion = new Vector3(horizMove.x, _velocity.y, horizMove.z) * dt;
            _cc.Move(motion);

            if (visualRoot != null)
            {
                float targetRoll = GravityDir > 0 ? 180f : 0f;
                _visualRoll = Mathf.Lerp(_visualRoll, targetRoll, 1f - Mathf.Exp(-9f * dt));
                visualRoot.localRotation = Quaternion.Euler(0f, 0f, _visualRoll);
            }
        }

        private Vector3 GetCameraRelativeDir(Transform cam)
        {
            if (MoveInput.sqrMagnitude < 0.002f) return Vector3.zero;
            if (cam == null) return new Vector3(MoveInput.x, 0f, MoveInput.y).normalized * Mathf.Clamp01(MoveInput.magnitude);

            Vector3 fwd = cam.forward;
            fwd.y = 0f;
            fwd.Normalize();
            Vector3 right = cam.right;
            right.y = 0f;
            right.Normalize();
            Vector3 combined = right * MoveInput.x + fwd * MoveInput.y;
            return combined.magnitude > 1f ? combined.normalized : combined;
        }
    }
}
