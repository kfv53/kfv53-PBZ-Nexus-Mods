<div align="center">

# Phantom Blade Zero — Personal Nexus Mods (`kfv53-PBZ-Nexus-Mods`)

[简体中文](README.md) | **English**

</div>

Welcome to my personal **Phantom Blade Zero (PBZ)** open-source Nexus Mods repository.
This repository hosts and tracks all of my personal mods published on **Nexus Mods**. Every mod folder shares the **exact same name as its Nexus Mods release**, and all mods are pure native Puerts JavaScript extensions powered by **PBZ Mods Menu** (zero `.pak` conflicts, no vanilla files overwritten).

---

## Mod List

| Mod Name (Matches Nexus Mods) | Current Version | Description | Changelog |
| :--- | :---: | :--- | :---: |
| [**PBZDetailedWeaponDesc**](./PBZDetailedWeaponDesc) | `v1.5.1` | **Detailed Weapon & Shadow Weapon Descriptions (Standard)**: Expands all 48 weapons & Shadow Weapons with engine-verified move multipliers, combo variants, status buildup, and 100 exact upgrade/passive values (including locked preview tiers) using 100% native UI styles, auto EN/ZH/KO/RU i18n, and native dynamic `<InputAction/>` button icons (auto Xbox/PS/KB+M/custom keybinds). Zero stutter. | [CHANGELOG](./PBZDetailedWeaponDesc/CHANGELOG.md) |
| [**PBZDetailedWeaponDesc_Dynamic**](./PBZDetailedWeaponDesc_Dynamic) | `v1.5.1-Dynamic` | **Detailed Weapon & Shadow Weapon Descriptions (Dynamic Mod-Compat Optional)**: Nexus Mods Optional File replacing the main file. Lazily reads live `BulletData` & upgrade values for third-party weapon/rebalance mods, defers appending bottom move tables so custom weapon mod descriptions are never overwritten, and supports auto EN/ZH/KO/RU i18n & native dynamic button icons. | [CHANGELOG](./PBZDetailedWeaponDesc_Dynamic/CHANGELOG.md) |
| [**PBZEnemyStatusBars**](./PBZEnemyStatusBars) | `v1.3.4` | **Enemy & Boss Status Buildup & DoT Gauges**: Displays native 270° circular radial buildup gauges and active DoT countdown rings above enemy and Boss HP bars for all 7 status effects (Bleed, Poison, Ignite, Frost, Electrified, Water, Chaos) with full per-status toggles and sizing in Mods Menu. | [CHANGELOG](./PBZEnemyStatusBars/CHANGELOG.md) |
| [**PBZExtraAccessorySlots**](./PBZExtraAccessorySlots) | `v1.4.3` | **Extra Accessory Slots**: Appends 0–60 extra unlocked accessory slots (with native ScrollBox viewport and optional same-type cap removal) after vanilla Slots 1–6 while keeping your natural vanilla unlock progression intact. Features 100% native 3-column grid layout & controller/keyboard navigation, real GAS GameplayEffect application, independent JSON persistence, and safe auto-unequip. | [CHANGELOG](./PBZExtraAccessorySlots/CHANGELOG.md) |
| [**PBZWeatherControl**](./PBZWeatherControl) | `v1.2.0` | **Weather & Lighting Control**: Real-time weather and lighting controller for any map powered by the game's native UDS/UDW system. Switch between 13 weather presets (Clear Skies, Heavy Snow, Blizzard, Sandstorm, Rain, etc.), 7 time-of-day moods, sunlight/sky/fog/saturation sliders, sun angle offset, and automatic dry ground — with full per-map snapshot and lossless restore. | [CHANGELOG](./PBZWeatherControl/CHANGELOG.md) |
| [**PBZFreeRevert**](./PBZFreeRevert) | `v1.0.0` | **Free Revert for Weapons, Shadow Weapons, Accessories & Medicines (1.03+ Pure JS)**: Revert main weapons & Shadow Weapons to Lv.1 without consuming Reforge Talismans (and skip breakthrough warnings), plus adds a native Revert key (`T` / `Y`) on the Accessories & Medicines tabs with localized confirmation dialogs, 100% Dust & material refund, and safe worn-accessory re-equip. Zero UE4SS hook conflicts. | [CHANGELOG](./PBZFreeRevert/CHANGELOG.md) |
| [**PBZFollowShaQi**](./PBZFollowShaQi) | `v1.0.0` | **Character Sha-Qi Gauge (Pure JS, Zero UE4SS)**: Displays a customizable Circular Ring or Thin Vertical Bar Sha-Qi gauge beside your character (Static anti-motion-sickness mode by default, or 3D Follow). Turns from gold-yellow to vivid pulsing red on guard-break; event-driven GAS architecture with 0 Hz idle sleep for near-zero FPS impact. | [CHANGELOG](./PBZFollowShaQi/CHANGELOG.md) |
| [**PBZCenterBars**](./PBZCenterBars) | `v1.0.4` | **Centered Native Sha-Qi & HP Bars (Pure JS, Zero FPS Cost)**: Directly relocates PBZ's actual native Sha-Qi bar (and optionally the native HP bar) to bottom-center — 100% authentic game art, frames, and red guard-break flash with cutscene/startup drift recovery, clean bottom-left shadow removal, optional Always Show HUD (Out of Combat) toggle, optional centered value/percentage text, and zero per-frame loops. | [CHANGELOG](./PBZCenterBars/CHANGELOG.md) |

---

## Installation

1. Install the required framework **[PBZ Mods Menu]** from Nexus Mods first.
2. Open the desired mod folder in this repository and copy/merge its `ProjectPBZ` folder into your Phantom Blade Zero game root directory (e.g., `...\steamapps\common\PBZ\`).
3. Launch the game and configure options live inside **Mods Menu**.
   > **Note**: Choose **either** `PBZDetailedWeaponDesc` (Standard) **or** `PBZDetailedWeaponDesc_Dynamic` (Optional Mod-Compat) — do not install both simultaneously.

---

## Disclaimer & Personal Learning Notice

- All mods and scripts in this repository are created strictly for **personal learning and technical study** (exploring Unreal Engine 5, Puerts JS scripting, and Gameplay Ability System architecture). **Commercial use, resale, or paid redistribution is strictly prohibited.**
- All mods are single-player client-side extensions only. As with any third-party mod, backing up your save games before use is always recommended.
- *Phantom Blade Zero* and all associated names, assets, data, and trademarks belong to S-GAME.
