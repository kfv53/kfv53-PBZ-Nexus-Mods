# Nexus Mods Publishing Copy — PBZCenterBars v1.0.4

## Metadata
- **Mod Name**: `PBZCenterBars - Centered Native Sha-Qi and HP Bars`
- **Category**: `User Interface`
- **Version**: `1.0.4`
- **Requirements**: `PBZ Mods Menu` (Zero UE4SS required)

## Short Description (≤ 240 UTF-8 bytes)
```
Pure PBZModsMenu JS mod: relocates PBZ's actual native Sha-Qi bar (and optionally HP bar) to bottom-center. 100% original game art and red guard-break flash, optional centered numbers, zero per-frame loops, zero FPS cost.
```

## File Upload Description (≤ 220 UTF-8 bytes)
```
v1.0.4 Pure PBZModsMenu JS release (Zero UE4SS). Relocates native Sha-Qi and optional HP bars to bottom-center, startup-synced and cutscene-proof, with zero FPS impact.
```

## File Upload Changelog (≤ 220 UTF-8 bytes)
```
v1.0.4 Fix HP bar staying on the left on game launch (sync directly with PBZModsMenu + full baseline check); add optional Always Show HUD (Out of Combat) toggle.
```

## Generative AI Disclosure
- **Mod Content**: `AI Assisted`
- **Media**: `Not AI-Generated` (in-game screenshots captured manually; update if you add an AI cover banner)
- **Note**: `Human designed requirements, layout, and performed all in-game testing and screenshots; AI assisted with Puerts JS scripting and documentation.`

---

## Main Description (BBCode — Paste in BBCode / Source Mode)

```bbcode
[size=4][b]Description[/b][/size]

Want your Sha-Qi (杀气) bar — and optionally your HP bar — centered at the bottom of the screen without ugly redrawn bars or heavy overlay FPS drops?
[b]PBZCenterBars[/b] is a pure [b]PBZ Mods Menu[/b] native Puerts JavaScript mod (zero UE4SS, zero .pak conflicts) that directly relocates the game's [b]actual native HUD bar widgets[/b] to bottom-center.

[list]
[*][b]100% Authentic Native Game Art[/b]: Moves the real native Sha-Qi bar (including its original slanted frame and native red guard-break flash) — and optionally the native HP bar together with it — directly to bottom-center. Zero fake rectangles, zero texture mismatch.
[*][b]Cutscene & Startup Safe[/b]: Relocates the native child bar widgets directly without interfering with the parent HUD's intro/cutscene fade animations, and includes a lightweight drift guard so bars stay centered after every cutscene or map load.
[*][b]Zero Duplicate Bars or Residual Shadows[/b]: Because the real native widgets move, there are no duplicate bars at the bottom-left, and the shared bottom-left backdrop shadow is cleanly hidden.
[*][b]Literal Zero FPS Impact[/b]: No per-frame render or polling loops at all. UE5 renders the native widgets as usual, and optional numbers update strictly via native GAS attribute events.
[*][b]Optional Value / Percentage Display[/b]: Cleanly hidden by default to preserve the pure vanilla aesthetic, with live options for [b]Current / Max[/b] (e.g. 800 / 800), [b]Percentage[/b] (100%), or [b]Value + Percent[/b] centered inside the bar.
[*][b]Instant Lossless Restore[/b]: Turning off the mod immediately restores the original bottom-left layout with all original transforms intact.
[/list]

[line]

[size=4][b]PBZ Mods Menu Settings (Live Adjustable)[/b][/size]

Open [b]Settings -> Mods Menu -> Centered Native Sha-Qi & HP Bars[/b] in-game:
[list]
[*][b]Enable Mod[/b] (Default: On) — Master toggle; turning Off restores the vanilla bottom-left HUD immediately.
[*][b]Center Native Sha-Qi Bar[/b] (Default: On) — Moves the native Sha-Qi bar, frame, and red break flash to bottom-center.
[*][b]Center Native HP Bar Too[/b] (Default: Off) — Moves the native HP bar together with the Sha-Qi bar to bottom-center.
[*][b]Hide Left Vertical Backdrop Cap[/b] (Default: On) — Hides the leftover dark vertical shadow/backdrop normally tucked behind the bottom-left medicine icon so the moved bars have a clean left edge (recommended: keep On).
[*][b]Always Show HUD (Out of Combat)[/b] (Default: Off) — Keeps the player HUD (HP, Sha-Qi, weapon, medicine, buffs) visible outside combat; still hides cleanly during cutscenes and menus.
[*][b]Number Display (Optional)[/b] (Default: Hidden) — Hidden / Current & Max / Percentage / Value + Percent.
[*][b]Bar Scale[/b] (Default: 1.15) — Cleanly scales the relocated native bar (0.70 to 1.60).
[*][b]Horizontal Offset / Height From Bottom[/b] (Default: 0 px / 95 px) — Fine-tune exact screen placement.
[*][b]Text Font Size[/b] (Default: 11) — Adjust optional centered number size.
[/list]

[line]

[size=4][b]Requirements[/b][/size]
[list]
[*][b]PBZ Mods Menu[/b] (Required)
[*]Zero UE4SS dependency — 100% pure Puerts JS.
[/list]

[line]

[size=4][b]Installation & Safe Uninstallation[/b][/size]
[list]
[*][b]Install[/b]: Extract [b]PBZCenterBars_v1.0.4.zip[/b] directly into your Phantom Blade Zero game root directory (so [b]ProjectPBZ\Content\JavaScript\PBZModsMenu\Mods\PBZCenterBars\main.js[/b] is in place), or install with Vortex.
[*][b]Uninstall[/b]: Delete the [b]PBZCenterBars[/b] folder from [b]ProjectPBZ\Content\JavaScript\PBZModsMenu\Mods\[/b] (and optionally [b]ProjectPBZ\Content\Paks\~mods\PBZCenterBars.txt[/b]).
[*][b]Save Safety[/b]: 100% HUD-only mod — never touches save files, inventory, or gameplay balance.
[/list]

[line]

[size=4][b]中文说明 / Chinese Description[/b][/size]

想要把杀气条（或连同血条一起）放到屏幕底部正中方便观察，又不想忍受重绘假条的违和感或 UE4SS 覆盖层的掉帧开销？
[b]PBZCenterBars（原版杀气条与血条居中）[/b] 是一款纯 [b]PBZ Mods Menu[/b] 原生 JS 模组（无需 UE4SS、零 .pak 冲突），直接无损平移游戏[b]真正的原版 HUD 控件[/b]至屏幕底部居中！

[list]
[*][b]100% 纯正原版质感[/b]：直接移动游戏原版杀气条及其原版斜切外框、原版破防变红闪烁特效（支持一键同步将原版血条也一并居中），零重绘、无任何画风违和感。
[*][b]防过场重置、进图无原位闪现[/b]：直接平移原生子条控件，不与原版 HUD 入场/过场淡入动画冲突，并内置轻量级位置自检，过场动画与切图后依然稳稳居中。
[*][b]无重复共存、无残留灰影[/b]：移动的是真实原版控件本身，左下角不会出现重复条；自动隐藏药瓶后方的公用底板灰影，边缘干干净净。
[*][b]真正零帧数开销[/b]：完全没有任何每帧循环或轮询，由引擎原生渲染条体，可选数值也完全通过原生 GAS 事件驱动更新，高帧率激战 0 掉帧。
[*][b]可选脱战常驻显示 HUD（默认关闭）[/b]：可在模组菜单开启「脱战常驻显示 HUD」，非战斗状态也会保持显示角色 HUD，过场动画与打开菜单时仍会自动隐藏。
[*][b]可选数值 / 百分比显示[/b]：默认不显示文字保持纯原版观感；可在模组菜单随时开启显示 [b]数值（800 / 800）[/b]、[b]百分比（100%）[/b] 或 [b]数值 + 百分比[/b]。
[*][b]随时无损还原[/b]：关闭开关立即完整恢复原版左下角布局。
[/list]

[size=3][b]安装与卸载[/b][/size]
[list]
[*][b]前置需求[/b]：仅需安装 [b]PBZ Mods Menu[/b]（无需 UE4SS）。
[*][b]安装[/b]：将 [b]PBZCenterBars_v1.0.4.zip[/b] 解压至游戏根目录合并 [b]ProjectPBZ[/b] 文件夹即可，进游戏在 [b]设置 -> 模组菜单 -> 原版杀气条与血条居中[/b] 中实时微调缩放、位置与数值开关。
[*][b]存档安全[/b]：纯 HUD 显示模组，不触碰任何存档与游戏数值，随时删除模组文件夹即可无损卸载。
[/list]

[line]

[size=4][b]Changelog[/b][/size]
[list]
[*][b]v1.0.4[/b] — Fixed HP bar staying on the left on game launch even when Center Native HP Bar Too is enabled (syncs directly with PBZModsMenu values/settingsPath and requires full laid-out HP bar geometry before locking baseline). Added optional Always Show HUD (Out of Combat) toggle that keeps the player HUD visible outside combat while still hiding cleanly in cutscenes and menus.
[*][b]v1.0.3[/b] — Fixed HP bar resetting to its default bottom-left position on game launch (eliminating the bottom-left intro flash) and fixed both bars occasionally returning to their original position after cutscenes by relocating child bar groups directly with a lightweight transform drift guard. Also ensured explicit centerHpBar/centerShaQiBar settings always take priority over legacy config keys.
[*][b]v1.0.2[/b] — Fixed optional centered value/percentage text overlay visibility in-game (wrapped in SizeBox + Overlay and removed false HUD suppression check).
[*][b]v1.0.0[/b] — Initial release: 100% native Sha-Qi & optional HP bar centering with original frames and red break flash, clean shadow removal, optional value/percentage text, and zero-FPS-cost event-driven design.
[/list]
```
