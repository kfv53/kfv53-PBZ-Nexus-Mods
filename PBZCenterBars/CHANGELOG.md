# Changelog — PBZCenterBars

## v1.0.4 (2026-12-05)
- **Fixed HP Bar Not Centering on Game Launch**: Added direct startup and HUD-attach synchronization with `PBZModsMenu.values()` and `PBZModsMenu.settingsPath()` (plus UTF-8 BOM stripping and change-only `applySetting` updates), ensuring saved `centerHpBar=On` settings always apply on game launch without needing to reopen the Mods Menu.
- **Fixed Incomplete Startup Baseline Capture**: `captureOriginalBaseline()` now requires valid laid-out geometry for both `AnimBreakmeterBar` and `AnimHPBar_1` before locking baseline coordinates, preventing the HP bar from ever falling back to the parent container's left edge on frame 0.
- **New Optional Setting — Always Show HUD (Out of Combat)** (`alwaysShowHud`, default: `Off`): Prevents `W_FrontEndHUDLayout`'s `playerhud` group (HP, Sha-Qi, weapon, medicine, buffs) from auto-hiding outside combat while still hiding cleanly during cutscenes, pause, and menus.

## v1.0.3 (2026-12-03)
- **Fixed HP Bar Resetting to Default Position on Game Launch**: When both HP and Sha-Qi centering are enabled, PBZCenterBars now relocates the native child bar groups (`AnimHPBar_1` + `image_hpbg` and `AnimBreakmeterBar` + `image_shachibarbg` + `image_shachibarredglow`) directly instead of transforming parent `WB_PlayerHPBar_82`, eliminating the bottom-left intro animation clash and teleport flash while preserving native HUD fade-in/out.
- **Fixed Bars Returning to Original Position After Cutscenes**: Added a lightweight live `RenderTransform` & backdrop-opacity drift guard (`250ms` steady / `100ms` fast startup attach + immediate recovery on pause/menu/cutscene exit) so any external animation reset is healed seamlessly without flicker and with zero per-frame loop.
- **Fixed Legacy Config Override**: Explicit `centerHpBar` / `centerShaQiBar` keys in `PBZCenterBars.txt` now take precedence over legacy `showHpBar` / `showShaQiBar` entries regardless of line order.

## v1.0.2 (2026-11-29)
- **Fixed Optional Number Overlay Visibility**: Wrapped centered `UTextBlock` labels in `SizeBox + Overlay` (preventing UE5 `CanvasPanel` zero-size caching) and removed a false `WB_PlayerHPBar_82.IsVisible()` suppression check so optional `Current / Max`, `Percentage`, and `Value + Percent` text displays reliably when enabled.

## v1.0.0 (2026-11-29)
- **Initial Release (Pure PBZModsMenu JS — Zero UE4SS, Zero FPS Cost)**
  - **100% Native Widget Relocation (Zero Redraw)**: Directly relocates PBZ's actual live native Sha-Qi bar (`AnimBreakmeterBar`, `image_shachibarbg`, `image_shachibarredglow`) — and optionally the full native HP + Sha-Qi bar unit (`WB_PlayerHPBar_82`) — to the bottom-center of the screen. Preserves 100% of the original game's ink-brush art, slanted frames, drain animations, and native red guard-break flash.
  - **Clean Split Layout**: Preserves original `RenderTransform.Scale` / `Translation` on every relocated widget and hides the shared bottom-left backdrop (`image_overallbg`) when moved, leaving zero duplicate bars or residual grey shadows at the bottom-left.
  - **Optional Centered Numbers**: Hidden by default to keep the pure vanilla look; optionally toggle `Current / Max` (`800 / 800`), `Percentage` (`100%`), or `Value + Percent` centered inside the relocated bar(s).
  - **Zero Per-Frame Loop**: Pure event-driven GAS `AbilityAsync_WaitAttributeChanged` & `AbilityAsync_WaitGameplayTagCountChanged` callbacks — zero per-frame timers and literally zero FPS impact.
  - **Live PBZModsMenu Customization**: Toggle Sha-Qi / HP centering, adjust bar scale (`0.70–1.60`), X/Y position, and font size live in-game; disabling restores the vanilla bottom-left HUD instantly.
