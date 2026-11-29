# Changelog — PBZCenterBars

## v1.0.2 (2026-11-29)
- **Fixed Optional Number Overlay Visibility**: Wrapped centered `UTextBlock` labels in `SizeBox + Overlay` (preventing UE5 `CanvasPanel` zero-size caching) and removed a false `WB_PlayerHPBar_82.IsVisible()` suppression check so optional `Current / Max`, `Percentage`, and `Value + Percent` text displays reliably when enabled.

## v1.0.0 (2026-11-29)
- **Initial Release (Pure PBZModsMenu JS — Zero UE4SS, Zero FPS Cost)**
  - **100% Native Widget Relocation (Zero Redraw)**: Directly relocates PBZ's actual live native Sha-Qi bar (`AnimBreakmeterBar`, `image_shachibarbg`, `image_shachibarredglow`) — and optionally the full native HP + Sha-Qi bar unit (`WB_PlayerHPBar_82`) — to the bottom-center of the screen. Preserves 100% of the original game's ink-brush art, slanted frames, drain animations, and native red guard-break flash.
  - **Clean Split Layout**: Preserves original `RenderTransform.Scale` / `Translation` on every relocated widget and hides the shared bottom-left backdrop (`image_overallbg`) when moved, leaving zero duplicate bars or residual grey shadows at the bottom-left.
  - **Optional Centered Numbers**: Hidden by default to keep the pure vanilla look; optionally toggle `Current / Max` (`800 / 800`), `Percentage` (`100%`), or `Value + Percent` centered inside the relocated bar(s).
  - **Zero Per-Frame Loop**: Pure event-driven GAS `AbilityAsync_WaitAttributeChanged` & `AbilityAsync_WaitGameplayTagCountChanged` callbacks — zero per-frame timers and literally zero FPS impact.
  - **Live PBZModsMenu Customization**: Toggle Sha-Qi / HP centering, adjust bar scale (`0.70–1.60`), X/Y position, and font size live in-game; disabling restores the vanilla bottom-left HUD instantly.
