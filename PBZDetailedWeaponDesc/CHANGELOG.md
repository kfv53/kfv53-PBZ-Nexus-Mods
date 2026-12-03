# Changelog — PBZDetailedWeaponDesc (Standard Edition)

## v1.5.1
- Added missing Snap-Soul override key `Weapon_Function_112_15` (**炽刃 Lv15 横扫刀劲** `1/2/3阶【刀劲】：+13%/+20%/+30% DMG, Lv3 +10% Sha-Chi`) and `Weapon_Function_012_25` (**长形黑伤 / 炽刃 Lv25 风回云卷**).
- Added verified engine multipliers for **红妆鬼斩 Lv25** (`Weapon_Function_017_25`: Giant Blossom & Charged Blink Slash) and **荡寇凶刃 Lv15 / Lv25** (`Weapon_Function_019_15` Blade Waves & `Weapon_Function_019_25` Overcharged Slash), bringing total exact patches to **110 entries**.

## v1.5.0
- Fixed Snap-Soul ("脱胎换骨") transformed weapons showing their pre-Snap-Soul bottom move table: now detects `MainWeaponInfos.Get(weaponID).bAlreadySnapSoul` and automatically switches to the true post-Snap-Soul weapon (**黑伤 → 黑魔伤**, **长形黑伤 → 炽刃**, **黑伤双刃 → 绝影**, **乱莺剑 → 天邈·乱莺**, **痴者残剑 → 痴者醉剑**).
- Added complete engine-verified skill & buff multipliers (all 5 languages) for Snap-Soul transformed weapons: **炽刃** (`焰波`, `燧断` Lv1/2/3 charge & ground fire), **黑魔伤** (`血脉觉醒`, `魔浪滔天`), **天邈·乱莺** (`邈影连莺声` 12-hit finisher), and merged **绝影** base dual-blade combos with its unique Shadow/Crow skills.
- Fixed **长形黑伤 / 炽刃** Lv5 (`旋风斩击` 2 hits: 400% DMG / 550% Sha-Chi) vs Lv15 (`【刀劲】` Lv1/2/3: +13%/+20%/+30% DMG, Lv3 +10% Sha-Chi) milestone mapping.

## v1.4.0
- Added full authentic **Russian (`ru`)** localization aligned strictly with official *Phantom Blade Zero* Russian terminology (`ru/Game.locres`, e.g. `Фантомный коготь`, `Ша-Ци`, `Искра сознания`, `Эрозия Ауры Демона`), automatically following the game's UI language across all 100 upgrade/skill entries, 48 weapons, and `PBZ Mods Menu` labels.
- Added **Native Dynamic Button Icons (`<InputAction/>`)** for all combo sequences (`X` / `Y` → `LightAttack` / `HeavyAttack`), automatically adapting in real time to Xbox controllers, PlayStation controllers, PC Keyboard+Mouse, and **custom keybindings**! Includes a live `Use Native Button Icons` toggle in `PBZ Mods Menu` (default ON; turn OFF to revert to plain `X`/`Y` text).

## v1.3.1
- Fixed a bullet-name parser bug where `"B"` in `WEAPON_NAME_TOKENS` accidentally stripped the standalone Heavy 1 (`Y`) move (`重1 (Y)` / `Heavy 1 (Y)` / `강공격 1 (Y)`) as well as the `B_` prefix on Sprint Heavy / Draw Heavy / Dodge Heavy moves across weapons.

## v1.3.0
- Added full authentic **Korean (`ko`)** localization automatically following the game's active UI language (`GetCurrentCulture()`), aligned strictly with official *Phantom Blade Zero* Korean terminology extracted from `ko/Game.locres` (covering all 100 upgrade/passive/skill patches, all 48 weapons & Shadow Weapons move tables, and `PBZ Mods Menu` labels).

## v1.2.0
- Added all remaining engine-verified `UpLevelData.GEUIDataArray` (SetByCaller) upgrade values across main weapons and Shadow Weapons (bringing total exact upgrade/passive/skill patches to **100 entries**, including Iron Blade Bleed buildup, Shachi Hook status bonus, Snake Dual combo ramp, Brutal Axe charge DR, HuoLiuXing ATK reduction, MiaoShouFeiDao sweet-spot bonus, Lute sound blade bonus, summon durations, etc.).
- Achieved **0 leaked English code tokens** across all 48 weapons & Shadow Weapons in Simplified/Traditional Chinese move tables.

## v1.1.1
- Fixed `loadSettings()` boolean parsing to accept `PBZModsMenu`'s `On` / `Off` format (in addition to `true` / `1`), fixing settings resetting to `false` on subsequent launches.

## v1.1.0
- Added full automatic **i18n** (`zh-Hans` / `zh-Hant` / `en`) following the game's active UI language via `GetCurrentCulture()`.
- Merged dual-wield left/right hand hits (`_L01`/`_R01`) into unified move entries, filtered deprecated `OldTimeline`/`Test` assets, and unified all move names into clean localized terminology.
- Added deep `GEComponents` (`PreTakeModificationGameplayEffectComponent` & `WeaponBuffGameplayEffectComponent`) exact values for main weapons and Shadow Weapons.
- Updated Lv10/20/30 numeric milestones to show expected next-tier and max-tier values even when locked (`<Lv10`).

## v1.0.0
- Initial release: hooks `UIHelper.GetTextByID` and `WeaponDetailList.refreshBasic` using 100% native PBZ RichText tags and UMG widgets.
- Added Style-C parenthetical upgrade values, skill multipliers, and bottom native combo/variant/status multiplier tables for all 48 weapons & Shadow Weapons.
- Integrated live toggles in `PBZ Mods Menu`.
