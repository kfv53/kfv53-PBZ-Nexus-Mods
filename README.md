<div align="center">

# 影之刃零 · 个人 Nexus Mods 仓库 (`kfv53-PBZ-Nexus-Mods`)

**简体中文** | [English](README_EN.md)

</div>

欢迎来到我的 **《影之刃零》（Phantom Blade Zero）个人 Nexus Mods 开源仓库**。
本仓库用于集中管理与维护我个人发布在 **Nexus Mods** 上的全部《影之刃零》模组，所有模组文件夹名称与 **Nexus Mods 页面同名**，均为基于 **PBZ Mods Menu** 的纯原生 Puerts JavaScript 模组（零 `.pak` 冲突、不覆盖游戏原文件）。

---

## 模组一览

| 模组名称（与 N 网同名） | 当前版本 | 功能简介 | 更新记录 |
| :--- | :---: | :--- | :---: |
| [**PBZDetailedWeaponDesc**](./PBZDetailedWeaponDesc) | `v1.5.1` | **武器与影之武装详细倍率扩展（标准版）**：以 100% 游戏原生字体与富文本配色，为全 48 把武器与影之武装补全引擎实读的招式倍率、派生变招、异常积累倍率及 100 条升级/异化精确数值（含未解锁预览），支持简/繁/英/韩/俄五语自动跟随与原生动态按键图标（自动适配手柄/键鼠/自定义改键），切换武器 0 卡顿。 | [CHANGELOG](./PBZDetailedWeaponDesc/CHANGELOG.md) |
| [**PBZDetailedWeaponDesc_Dynamic**](./PBZDetailedWeaponDesc_Dynamic) | `v1.5.1-Dynamic` | **武器与影之武装详细倍率扩展（动态兼容可选版）**：N 网 Optional File，替代主文件使用。专为安装第三方武器/平衡修改 Mod 的玩家设计：按需实时读取内存中的 `BulletData` 与升级数值，并延迟追加底部出招表，避免覆盖其他武器 Mod 的自定义词条，同样支持简/繁/英/韩/俄五语与原生动态按键图标。 | [CHANGELOG](./PBZDetailedWeaponDesc_Dynamic/CHANGELOG.md) |
| [**PBZEnemyStatusBars**](./PBZEnemyStatusBars) | `v1.3.4` | **敌人与 Boss 异常状态积累与倒计时指示环**：在普通敌人和 Boss 血条上方以游戏原生 270° 圆形进度环与图标实时展示 7 种异常状态（流血、中毒、燃烧、冰冻、感电、潮湿、混沌）的积累进度与 DoT 剩余时间，支持 Mod 菜单逐项自定义开关与尺寸。 | [CHANGELOG](./PBZEnemyStatusBars/CHANGELOG.md) |
| [**PBZExtraAccessorySlots**](./PBZExtraAccessorySlots) | `v1.4.3` | **额外饰品栏扩展**：在保留原版 1~6 号饰品栏自然解锁进度的前提下，在后续追加 0~60 个额外解锁饰品栏（带原生 ScrollBox 滚动视口与可选解除同类 3 个上限）；完整支持原生 3 列网格排版、手柄/键鼠导航、真实 GAS 词条效果与精炼等级、独立 JSON 持久化及安全自动卸下。 | [CHANGELOG](./PBZExtraAccessorySlots/CHANGELOG.md) |
| [**PBZWeatherControl**](./PBZWeatherControl) | `v1.2.0` | **全地图天气与光照控制**：基于游戏原生 UDS/UDW 系统，在任意当前地图实时切换 13 种天气预设（晴空万里、大雪、暴风雪、沙尘暴、大雨等）、7 种时间段光照氛围、阳光/天光/雾效/饱和度/太阳方位角与晴天地面烘干，支持进图原版快照与一键无损恢复。 | [CHANGELOG](./PBZWeatherControl/CHANGELOG.md) |
| [**PBZFreeRevert**](./PBZFreeRevert) | `v1.0.0` | **武器/影之武装/饰品/药品免费回退重置（1.03+ 纯 JS 兼容版）**：主武器与影之武装免重铸符直接回退 Lv.1 并全额返还材料与残渣，跳过突破符箓弹窗；饰品与药品强化页新增原生回退键（T / Y）及中英文确认框，全额返还残渣与材料并自动重装刷新词条，零 UE4SS 钩子冲突。 | [CHANGELOG](./PBZFreeRevert/CHANGELOG.md) |
| [**PBZFollowShaQi**](./PBZFollowShaQi) | `v1.0.0` | **角色身旁杀气指示器（纯 JS 无 UE4SS）**：在角色身旁显示可实时切换的圆环或极简细竖条杀气条（支持静态固定防眩晕与 3D 跟随两种模式），正常金黄、破防瞬间变红闪烁；基于原生 GAS 事件驱动、空闲 0 Hz 休眠，几乎零帧数开销，支持 PBZ Mods Menu 全面自定义。 | [CHANGELOG](./PBZFollowShaQi/CHANGELOG.md) |
| [**PBZCenterBars**](./PBZCenterBars) | `v1.0.4` | **原版杀气条与血条居中（纯 JS 零帧数开销）**：直接无损平移游戏真实的原版杀气条（支持同时将原版血条一并居中）至屏幕底部居中，100% 保留原版水墨外框与破防变红闪烁、防过场重置与进图漂移自检、自动清理左下角残留灰影，支持可选居中数值/百分比显示、脱战常驻显示 HUD（默认关闭）、缩放与位置微调，零每帧循环真正 0 性能损耗。 | [CHANGELOG](./PBZCenterBars/CHANGELOG.md) |

---

## 安装方法

1. 请先确保已安装前置框架 **[PBZ Mods Menu]**（Nexus Mods 上获取）。
2. 进入本仓库对应的模组目录，将其中的 `ProjectPBZ` 文件夹复制合并至《影之刃零》游戏根目录（如 `...\steamapps\common\PBZ\`）。
3. 启动游戏后，即可在游戏内 **Mods Menu** 中实时开关与调整各项配置。
   > **注意**：`PBZDetailedWeaponDesc`（标准版）与 `PBZDetailedWeaponDesc_Dynamic`（动态兼容版）请**二选一安装**，切勿同时启用。

---

## 免责声明 / 个人学习用途说明

- 本仓库中的所有模组与脚本代码均系**个人学习与技术交流用途**（用于学习 Unreal Engine 5 / Puerts / Gameplay Ability System 机制），**严禁用于任何商业用途或倒卖**。
- 所有模组均为纯单机客户端本地扩展，不涉及任何联机作弊或破坏游戏平衡的商业分发；但使用任何第三方模组前，仍建议自行备份游戏存档。
- 《影之刃零》（Phantom Blade Zero）及其所有游戏名称、美术资源、数据与商标均归灵游坊（S-GAME）所有。
