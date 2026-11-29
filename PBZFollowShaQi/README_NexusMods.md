# Nexus Mods Publishing Copy — PBZFollowShaQi v1.0.0

## Metadata
- **Mod Name**: `PBZFollowShaQi - Character Sha-Qi Gauge (Ring & Vertical Bar)`
- **Category**: `User Interface`
- **Version**: `1.0.0`
- **Requirements**: `PBZ Mods Menu` (Zero UE4SS required)

## Short Description (≤ 240 UTF-8 bytes)
```
Pure PBZModsMenu JS mod: adds a customizable Circular Ring or Thin Vertical Bar Sha-Qi gauge beside your character. Gold-yellow normally, turns vivid red on guard-break. Event-driven with zero idle FPS overhead.
```

## File Upload Description (≤ 220 UTF-8 bytes)
```
v1.0.0 Pure PBZModsMenu JS release (Zero UE4SS). Static or 3D-follow Sha-Qi ring/vertical bar beside your character, turning red on guard-break.
```

## File Upload Changelog (≤ 220 UTF-8 bytes)
```
v1.0.0 Initial release: Circular Ring and Thin Vertical Bar Sha-Qi gauge beside your character, static/3D-follow modes, yellow-to-red guard-break alert, event-driven zero-idle-overhead design.
```

## Generative AI Disclosure
- **Mod Content**: `AI Assisted`
- **Media**: `Not AI-Generated` (or `AI-Generated` if you upload an AI cover banner; in-game screenshots are captured manually)
- **Note**: `Human designed requirements, layout, positioning, and performed all in-game testing and screenshots; AI assisted with Puerts JS scripting and documentation.`

---

## Main Description (BBCode — Paste in BBCode / Source Mode)

```bbcode
[size=4][b]Description[/b][/size]

Tired of glancing down at the bottom-right HUD to check your Sha-Qi (杀气) mid-fight?
[b]PBZFollowShaQi[/b] is a pure [b]PBZ Mods Menu[/b] native Puerts JavaScript mod (no UE4SS, no .pak conflicts) that places a clean [b]Circular Ring[/b] or [b]Thin Vertical Bar[/b] Sha-Qi gauge right beside your character.

[list]
[*][b]Clear Guard-Break Alert[/b]: Warm gold-yellow during normal combat (with subtle amber warning below 25%), instantly turning vivid crimson [b]Red[/b] with a pulse when guard-broken, then returning to gold once recovered.
[*][b]Two Visual Styles[/b]: Switch live between a native-material [b]Circular Ring[/b] (with optional center percentage / break glyph) and a sleek [b]Thin Vertical Bar[/b], both featuring a smooth drain trail.
[*][b]Static or 3D Follow[/b]: Defaults to a rock-steady [b]Static Screen Position[/b] beside your character to avoid camera motion sickness, or switch to [b]3D Follow Character[/b] anytime in Mods Menu.
[*][b]Event-Driven & Ultra-Low Overhead[/b]: Driven by native UE5 GAS attribute and tag events (zero per-frame attribute/tag polling). Completely sleeps at 0 Hz when hidden or settled, with zero FPS impact.
[*][b]Smart Auto-Hide[/b]: Automatically fades out when Sha-Qi is full out of combat, and hides cleanly during menus, pause, cutscenes, or photo/PV hide-UI mode.
[/list]

[line]

[size=4][b]PBZ Mods Menu Settings (Live Adjustable)[/b][/size]

Open [b]Settings -> Mods Menu -> Character Sha-Qi Gauge[/b] in-game to customize everything live:
[list]
[*][b]Enable Mod[/b] (Default: On) — Master toggle.
[*][b]Position Mode[/b] (Default: Static Screen Position) — Static beside screen center (anti-motion-sickness) or 3D Follow Character.
[*][b]Gauge Style[/b] (Default: Circular Ring) — Circular Ring or Thin Vertical Bar.
[*][b]Visibility Mode[/b] (Default: Smart) — Smart (Combat or Spent) / Only When Spent / Combat Only / Always Show.
[*][b]Follow Refresh Rate[/b] (Default: Match Game FPS) — Match Game FPS (e.g. 100fps = 100Hz), 60 Hz Cap, or 30 Hz Cap (always 0 Hz when hidden).
[*][b]Size & Position[/b] — Ring Size (default 44 px), Bar Width (7 px), Bar Height (64 px), Horizontal Offset (40 px), Vertical Offset (-36 px), Character Anchor Height (40 cm), Opacity (0.95).
[*][b]Show Center Text[/b] (Default: Off) — Displays Sha-Qi % (or break mark) inside the circular ring.
[*][b]Smooth Following[/b] (Default: On) — Gentle smoothing in 3D Follow mode.
[/list]

[line]

[size=4][b]Requirements[/b][/size]
[list]
[*][b]PBZ Mods Menu[/b] (Required)
[*]Zero UE4SS dependency — works purely with native Puerts JS.
[/list]

[line]

[size=4][b]Installation & Safe Uninstallation[/b][/size]
[list]
[*][b]Install[/b]: Extract [b]PBZFollowShaQi_v1.0.0.zip[/b] directly into your Phantom Blade Zero game root directory (so [b]ProjectPBZ\Content\JavaScript\PBZModsMenu\Mods\PBZFollowShaQi\main.js[/b] is in place), or install with Vortex.
[*][b]Uninstall[/b]: Simply delete the [b]PBZFollowShaQi[/b] folder from [b]ProjectPBZ\Content\JavaScript\PBZModsMenu\Mods\[/b] (and optionally [b]ProjectPBZ\Content\Paks\~mods\PBZFollowShaQi.txt[/b]).
[*][b]Save Safety[/b]: This mod is 100% HUD-only and never modifies save files, inventory, or gameplay balance.
[/list]

[line]

[size=4][b]中文说明 / Chinese Description[/b][/size]

觉得原版右下角杀气条在激烈战斗中不好看？
[b]PBZFollowShaQi（角色身旁杀气指示器）[/b] 是一款纯 [b]PBZ Mods Menu[/b] 原生 JS 模组（无需 UE4SS、零 .pak 冲突），在角色身旁直接显示清爽的 [b]圆环[/b] 或 [b]极简细竖条[/b] 杀气指示器。

[list]
[*][b]破防变红提示[/b]：正常为金黄色（低于 25% 偏橙预警），破防瞬间立刻转为醒目 [b]猩红色[/b] 并轻微脉冲闪烁，恢复后自动变回金黄。
[*][b]双样式实时切换[/b]：支持复用原版径向材质的 [b]圆环[/b]（可选中心显示百分比 / 破防「破」字）以及 [b]极简细竖条[/b]，均带消耗残影拖尾。
[*][b]静态固定 / 3D 跟随[/b]：默认采用 [b]静态固定位置[/b]（稳稳停在角色右肩外侧，防眩晕），也可在菜单切换为 [b]3D 实时跟随角色[/b]。
[*][b]事件驱动、几乎零帧数开销[/b]：底层全部走 UE5 原生 GAS 属性与标签事件监听（零每帧轮询），隐藏或静止时彻底休眠在 0 Hz。
[*][b]智能显隐[/b]：默认满杀气脱战自动淡出；打开菜单、暂停、过场或隐藏 UI 时自动收起，绝不遮挡画面。
[/list]

[size=3][b]安装与卸载[/b][/size]
[list]
[*][b]前置需求[/b]：仅需安装 [b]PBZ Mods Menu[/b]（无需 UE4SS）。
[*][b]安装[/b]：将 [b]PBZFollowShaQi_v1.0.0.zip[/b] 解压至游戏根目录合并 [b]ProjectPBZ[/b] 文件夹即可，进游戏在 [b]设置 -> 模组菜单 -> 角色身旁杀气指示器[/b] 中实时微调位置与样式。
[*][b]存档安全[/b]：纯 HUD 显示模组，不触碰任何存档与游戏数值，随时删除模组文件夹即可无损卸载。
[/list]

[line]

[size=4][b]Changelog[/b][/size]
[list]
[*][b]v1.0.0[/b] — Initial release: Circular Ring & Thin Vertical Bar Sha-Qi gauge beside your character, Static & 3D Follow modes, gold-to-red guard-break alert, event-driven zero-idle-overhead architecture, and full bilingual PBZModsMenu settings.
[/list]
```
