# Changelog — PBZFollowShaQi

## v1.0.0 (2026-11-29)
- **Initial Release (Pure PBZModsMenu JS — Zero UE4SS)**
  - Displays a clean **Circular Ring** or **Thin Vertical Bar** Sha-Qi (杀气) gauge right beside your character, so you no longer need to glance down to the bottom-right HUD during intense combat.
  - **Guard-Break Visual Alert**: Gold-yellow normally (with a subtle amber warning below 25%), instantly shifting to vivid crimson **Red** with a gentle pulse when guard-broken (`CharacterState.Stand.Break`).
  - **Static & 3D Follow Modes**: Defaults to a rock-steady **Static Screen Position** beside your character (prevents motion sickness), with an optional **3D Follow Character** mode.
  - **Event-Driven & Zero Idle Overhead**: Uses native GAS `AbilityAsync_WaitAttributeChanged` and `AbilityAsync_WaitGameplayTagCountChanged` subscriptions (zero per-frame attribute/tag polling), and completely sleeps at `0 Hz` whenever hidden or idle.
  - **Full PBZModsMenu Customization**: Live bilingual (EN / 简体中文 / 繁體中文) settings for position mode, gauge style, visibility mode, refresh rate (`Match Game FPS` / `60 Hz` / `30 Hz`), ring/bar size, X/Y offset, opacity, and optional center `%` / `破` indicator.
