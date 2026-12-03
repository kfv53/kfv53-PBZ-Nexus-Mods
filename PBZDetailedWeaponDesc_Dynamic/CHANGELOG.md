# Changelog — PBZDetailedWeaponDesc_Dynamic (Optional Mod-Compatible Edition)

## v1.5.1-Dynamic
- Added missing Snap-Soul override key `Weapon_Function_112_15` (**炽刃 Lv15 横扫刀劲**), `Weapon_Function_012_25` (**风回云卷**), **红妆鬼斩 Lv25** (`Weapon_Function_017_25`), and **荡寇凶刃 Lv15 / Lv25** (`Weapon_Function_019_15` / `019_25`) — bringing total exact patches to **110 entries**.

## v1.5.0-Dynamic
- Fixed Snap-Soul ("脱胎换骨") transformed weapons showing their pre-Snap-Soul bottom move table in both static fallback and live reader: now detects `MainWeaponInfos.Get(weaponID).bAlreadySnapSoul` and switches automatically (**黑伤 → 黑魔伤**, **长形黑伤 → 炽刃**, **黑伤双刃 → 绝影**, **乱莺剑 → 天邈·乱莺**, **痴者残剑 → 痴者醉剑**).
- Added full 5-language skill & buff multipliers for **炽刃** (`焰波`, `燧断`), **黑魔伤** (`血脉觉醒`, `魔浪滔天`), **天邈·乱莺** (`邈影连莺声`), merged **绝影** base + Shadow/Crow combos, and fixed **长形黑伤 / 炽刃** Lv5 (`旋风斩击`) vs Lv15 (`【刀劲】`) mapping.

## v1.4.0-Dynamic
- Added full authentic **Russian (`ru`)** localization aligned strictly with official `ru/Game.locres` terminology across `weapon_data.js`, `live_reader.js`, and `PBZ Mods Menu` labels.
- Added **Native Dynamic Button Icons (`<InputAction/>`)** for all combo sequences, automatically adapting in real time to Xbox, PlayStation, PC Keyboard+Mouse, and **custom keybindings**, with a live `Use Native Button Icons` toggle in `PBZ Mods Menu` (default ON).

## v1.3.1-Dynamic
- Fixed a bullet-name parser bug in both `weapon_data.js` and `live_reader.js` where `"B"` in `WEAPON_NAME_TOKENS` accidentally stripped the standalone Heavy 1 (`Y`) move (`重1 (Y)` / `Heavy 1 (Y)` / `강공격 1 (Y)`) and the `B_` prefix on Sprint Heavy / Draw Heavy / Dodge Heavy moves.

## v1.3.0-Dynamic
- Added full authentic **Korean (`ko`)** localization automatically following the game's active UI language (`GetCurrentCulture()`), aligned strictly with official *Phantom Blade Zero* Korean terminology extracted from `ko/Game.locres` — covering both the static fallback (`weapon_data.js`), the live memory reader (`live_reader.js`), and `PBZ Mods Menu` labels.

## v1.2.1-Dynamic
- Deferred appending bottom combo/variant move tables by 350ms (with weapon-switch generation guard) so polling-based third-party weapon UI mods (such as `PBZCrimsonVow` / True GuiTouBlade) can inject their custom descriptions after the native last entry without being overwritten.

## v1.2.0-Dynamic
- Initial optional release forked from `PBZDetailedWeaponDesc v1.2.0`.
- Added lazy on-demand runtime reader (`live_reader.js`) that reads live `BulletData.DamageData` and `UpLevelData.GEUIDataArray` directly from game memory when viewing a weapon, caching results per session and falling back seamlessly to static `weapon_data.js`.
- Added `Dynamic Live Read (Mod Compat)` and `Refresh Live Cache` toggles in `PBZ Mods Menu`.
