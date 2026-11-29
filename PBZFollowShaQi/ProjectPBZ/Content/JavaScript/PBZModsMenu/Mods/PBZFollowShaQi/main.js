"use strict";

// ============================================================================
// PBZFollowShaQi v1.0.0 (Ultra-Low Overhead / Event-Driven)
// Pure PBZModsMenu JS Mod (Zero UE4SS) for Phantom Blade Zero (影之刃零)
//
// Performance architecture:
// - Event-driven GAS subscriptions (AbilityAsync_WaitAttributeChanged &
//   AbilityAsync_WaitGameplayTagCountChanged): ZERO per-frame attribute/tag polling!
// - Zero-tick idle sleep: when hidden (full Sha-Qi & out of combat / menu /
//   cutscene / dead), the follow timer is completely stopped (0 FPS overhead).
// - Reusable UE struct scratchpads & dirty-checked UMG writes: minimizes
//   Puerts FFI calls and V8 GC allocations during active combat.
// ============================================================================

const UE = require("ue");
const puerts = require("puerts");

const MOD_ID = "PBZFollowShaQi";
const VERSION = "1.0.0";
const SETTINGS_FILE = "PBZFollowShaQi.txt";
const LOG_FILE = "PBZFollowShaQi.log";

const WATCHDOG_INTERVAL_MS = 1200; // Low-frequency pawn/HUD/viewport check
const SETTINGS_POLL_MS = 4000;     // Fallback sync if settings file edited externally

const GAUGE_PARAM_CD_RATIO = "CD_Ratio";
const GAUGE_PARAM_COLOR_FG = "Color_FG";

const FADE_OUT_DELAY_MS = 1200;
const FADE_IN_SPEED = 10.0;       // alpha / sec
const FADE_OUT_SPEED = 2.6;       // alpha / sec
const TRAIL_CATCHUP_SPEED = 1.6;  // ratio / sec
const POS_EPSILON_PX = 0.35;      // skip SetPosition when movement is sub-pixel

// Color palette (LinearColor)
const COLOR_NORMAL = { R: 1.00, G: 0.80, B: 0.14, A: 0.98 };       // Warm gold-yellow (正常杀气)
const COLOR_LOW = { R: 1.00, G: 0.52, B: 0.06, A: 0.98 };          // Amber warning (<25%)
const COLOR_BROKEN = { R: 1.00, G: 0.10, B: 0.10, A: 1.00 };       // Vivid crimson red (破防)
const COLOR_BROKEN_PULSE = { R: 1.00, G: 0.24, B: 0.18, A: 1.00 }; // Break pulse peak
const COLOR_TRAIL = { R: 1.00, G: 0.92, B: 0.68, A: 0.55 };        // Subtle drain trail
const COLOR_RING_BG = { R: 0.04, G: 0.04, B: 0.05, A: 0.68 };      // Dark ring track
const COLOR_BAR_FRAME = { R: 0.03, G: 0.03, B: 0.04, A: 0.72 };    // Dark bar frame
const COLOR_TEXT_NORMAL = { R: 1.00, G: 0.96, B: 0.82, A: 0.96 };
const COLOR_TEXT_BROKEN = { R: 1.00, G: 0.28, B: 0.24, A: 1.00 };

const defaults = {
    enabled: true,
    positionMode: "static",   // "static" (fixed near screen center, zero motion sickness) | "follow" (3D track)
    style: "ring",            // "ring" | "bar"
    visibilityMode: "smart",  // "smart" | "notFull" | "combat" | "always"
    refreshRate: "native",    // "native" (match game FPS) | "60" | "30" (0 Hz when hidden/idle!)
    ringSize: 44,             // px
    barWidth: 7,              // px
    barHeight: 64,            // px
    offsetX: 40,              // px (+ right of center/character, - left)
    offsetY: -36,             // px (- up, + down)
    worldHeight: 40,          // cm above actor origin (only used in follow mode)
    opacity: 0.95,            // 0.2 .. 1.0
    showPercent: false,       // center % or 破 glyph
    smoothFollow: true,       // exponential smoothing (only used in follow mode)
};

const config = { ...defaults };

// Lifecycle & timers
let stopped = false;
let followTimer = undefined;   // ONLY runs while gauge is visible or fading!
let followTimerMs = 0;
let watchdogTimer = undefined; // 1.2s low-frequency lifecycle & viewport check
let settingsTimer = undefined;

// Persistence & logging
let settingsPath = "";
let settingsCreated = false;
let lastSettingsText = "";
let logPath = "";
const logLines = [];
let flushedCount = 0;

// Cached GAS attributes & tags (initialized once)
let staticsReady = false;
let shachiAttr = null;
let shachiMaxAttr = null;
let breakTag = null;
let noShachiTag = null;
let combatTag = null;
let deadTag = null;
let cachedIsChinese = null;

// Cached radial ring material (MI_UI_CdBar_Debuff_001)
let cachedCircleMaterial = null;
let circleMatSearchLogged = false;

// Cached live references (updated by 1.2s watchdog, NOT per-frame)
let cachedPC = null;
let cachedPawn = null;
let cachedPawnPath = "";
let cachedPlayerHud = null;
let cachedRouterBase = null;
let cachedUiMgr = null;
let cachedVpW = 1920;
let cachedVpH = 1080;
let cachedUseWidgetProj = null; // null = auto-detect once, true = WidgetLayoutLibrary, false = PC fallback

// Event-driven state (updated by GAS AbilityAsync & UI delegates — ZERO per-frame polling!)
let stateShachi = 100;
let stateShachiMax = 100;
let stateBroken = false;
let stateNoShachi = false;
let stateInCombat = false;
let stateDead = false;
let stateMenuOpen = false;
let statePaused = false;
let stateUiSuppressed = false; // refreshed by watchdog (PV hide / HUD hidden / cutscene)

// Bound GAS & UI event handles (for clean teardown on pawn change or stop())
let boundPawn = null;
let shachiTask = null;
let shachiHandler = null;
let shachiMaxTask = null;
let shachiMaxHandler = null;
let breakTask = null;
let breakHandler = null;
let noShachiTask = null;
let noShachiHandler = null;
let combatTask = null;
let combatHandler = null;
let deadTask = null;
let deadHandler = null;
let endPlayHandler = null;

let boundRouterBase = null;
let inputModeHandler = null;
let boundPC = null;
let pauseChangedHandler = null;

// Mounted HUD widget state
let mount = null;

// Reusable scratch structs (ZERO per-frame UE struct allocations!)
let scratchWorldPos = null;
let scratchScreenRef = null;
let scratchPos2D = null;
let scratchScale2D = null;
let scratchColor = null;

// Live animation & dirty-check cache
let lastTickMs = 0;
let smoothX = null;
let smoothY = null;
let currentAlpha = 0;
let lastActiveMs = 0;
let trailRatio = 1.0;

let lastAppliedVisible = false;
let lastAppliedAlpha = -1;
let lastAppliedPosX = -99999;
let lastAppliedPosY = -99999;
let lastAppliedPulseScale = -1;
let lastAppliedRatio = -1;
let lastAppliedTrail = -1;
let lastAppliedBroken = null;
let lastAppliedStyle = "";
let lastAppliedText = "";
let lastColorKey = "";
let firstProjectionLogged = false;

// ============================================================================
// Utilities & Logging
// ============================================================================

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function makeLinearColor(c) {
    return new UE.LinearColor(c.R, c.G, c.B, c.A);
}

function setScratchColor(r, g, b, a) {
    if (!scratchColor) scratchColor = new UE.LinearColor(r, g, b, a);
    else {
        scratchColor.R = r;
        scratchColor.G = g;
        scratchColor.B = b;
        scratchColor.A = a;
    }
    return scratchColor;
}

function makeSlateColor(c) {
    const sc = new UE.SlateColor();
    sc.SpecifiedColor = makeLinearColor(c);
    return sc;
}

function toFText(str) {
    try {
        if (UE.KismetTextLibrary && typeof UE.KismetTextLibrary.Conv_StringToText === "function") {
            return UE.KismetTextLibrary.Conv_StringToText(String(str));
        }
    } catch (_) {}
    return String(str);
}

function isAlive(obj) {
    if (!obj) return false;
    try {
        return UE.KismetSystemLibrary.IsValid(obj);
    } catch (_) {
        return false;
    }
}

function getPathSafe(obj) {
    if (!isAlive(obj)) return "";
    try {
        return String(UE.KismetSystemLibrary.GetPathName(obj));
    } catch (_) {
        return "";
    }
}

function getClassPathSafe(obj) {
    if (!isAlive(obj)) return "";
    try {
        const cls = obj.GetClass();
        return isAlive(cls) ? String(UE.KismetSystemLibrary.GetPathName(cls)) : "";
    } catch (_) {
        return "";
    }
}

function getTsHelper() {
    try {
        const m = require("Library/TsHelper");
        return m && m.default ? m.default : m;
    } catch (_) {
        return null;
    }
}

function getGameInstance() {
    try {
        const gi = puerts.argv && puerts.argv.getByName ? puerts.argv.getByName("GameInstance") : null;
        return isAlive(gi) ? gi : null;
    } catch (_) {
        return null;
    }
}

function isChineseCulture() {
    if (cachedIsChinese !== null) return cachedIsChinese;
    try {
        if (UE.KismetInternationalizationLibrary && typeof UE.KismetInternationalizationLibrary.GetCurrentCulture === "function") {
            const c = String(UE.KismetInternationalizationLibrary.GetCurrentCulture() || "").toLowerCase();
            cachedIsChinese = c.startsWith("zh");
            return cachedIsChinese;
        }
    } catch (_) {}
    return true;
}

function log(msg) {
    const line = "[" + MOD_ID + "] " + String(msg);
    try { console.log(line); } catch (_) {}
    logLines.push(line);
    if (logLines.length > 250) {
        logLines.shift();
        flushedCount = 0;
    }
}

function flushLog() {
    if (flushedCount === logLines.length) return;
    try {
        if (!logPath && UE.KismetSystemLibrary) {
            const dir = UE.KismetSystemLibrary.GetProjectSavedDirectory();
            logPath = UE.KismetSystemLibrary.ConvertToAbsolutePath(
                dir + (/[\\/]$/.test(dir) ? "" : "/") + LOG_FILE
            );
        }
        if (logPath && UE.EasyCsv) {
            UE.EasyCsv.SaveStringToFileWithFullPath(logLines.join("\r\n") + "\r\n", logPath);
            flushedCount = logLines.length;
        }
    } catch (_) {}
}

function ensureScratchObjects() {
    if (!scratchWorldPos) scratchWorldPos = new UE.Vector(0, 0, 0);
    if (!scratchScreenRef) scratchScreenRef = puerts.$ref(new UE.Vector2D(0, 0));
    if (!scratchPos2D) scratchPos2D = new UE.Vector2D(0, 0);
    if (!scratchScale2D) scratchScale2D = new UE.Vector2D(1, 1);
    if (!scratchColor) scratchColor = new UE.LinearColor(1, 1, 1, 1);
}

// ============================================================================
// GAS Statics & Event-Driven Subscriptions (Zero Per-Frame Polling!)
// ============================================================================

function constructTag(tagName) {
    const TH = getTsHelper();
    if (TH && typeof TH.constructGameplayTag === "function") {
        return TH.constructGameplayTag(tagName);
    }
    const tag = new UE.GameplayTag();
    tag.TagName = tagName;
    return tag;
}

function ensureGASStatics() {
    if (staticsReady) return true;
    try {
        if (!UE.PBZBlueprintFunctionLibrary || !UE.BasicAttributeSet) return false;
        const attrClass = UE.BasicAttributeSet.StaticClass();
        if (!attrClass) return false;

        shachiAttr = UE.PBZBlueprintFunctionLibrary.MakeAttribute("Shachi", attrClass);
        shachiMaxAttr = UE.PBZBlueprintFunctionLibrary.MakeAttribute("Shachi_Max", attrClass);
        breakTag = constructTag("CharacterState.Stand.Break");
        noShachiTag = constructTag("CharacterState.Stand.NoShachi");
        combatTag = constructTag("CharacterState.InCombat");
        deadTag = constructTag("CharacterState.Dead");

        staticsReady = !!(shachiAttr && shachiMaxAttr);
        if (staticsReady) {
            log("GAS statics ready (event-driven Shachi + Stand.Break)");
            flushLog();
        }
        return staticsReady;
    } catch (e) {
        log("ensureGASStatics err: " + String(e));
        return false;
    }
}

function readCharacterAttr(pawn, attr) {
    try {
        if (UE.AttributeUtils && typeof UE.AttributeUtils.GetCharacterAttributeValue === "function") {
            return Number(UE.AttributeUtils.GetCharacterAttributeValue(pawn, attr));
        }
    } catch (_) {}
    try {
        if (UE.PBZBlueprintFunctionLibrary && typeof UE.PBZBlueprintFunctionLibrary.GetAttributeFromCharacter === "function") {
            return Number(UE.PBZBlueprintFunctionLibrary.GetAttributeFromCharacter(pawn, attr));
        }
    } catch (_) {}
    return NaN;
}

function unbindPawnListeners() {
    const cancelAttr = (task, handler) => {
        if (!task) return;
        try { if (handler && task.Changed) task.Changed.Remove(handler); } catch (_) {}
        try { task.Cancel(); } catch (_) {}
    };
    const cancelTag = (task, handler) => {
        if (!task) return;
        try { if (handler && task.TagCountChanged) task.TagCountChanged.Remove(handler); } catch (_) {}
        try { if (typeof task.EndAction === "function") task.EndAction(); else task.Cancel(); } catch (_) {}
    };

    cancelAttr(shachiTask, shachiHandler);
    cancelAttr(shachiMaxTask, shachiMaxHandler);
    cancelTag(breakTask, breakHandler);
    cancelTag(noShachiTask, noShachiHandler);
    cancelTag(combatTask, combatHandler);
    cancelTag(deadTask, deadHandler);

    if (boundPawn && endPlayHandler) {
        try {
            if (isAlive(boundPawn) && boundPawn.OnEndPlay) {
                boundPawn.OnEndPlay.Remove(endPlayHandler);
            }
        } catch (_) {}
    }

    shachiTask = null; shachiHandler = null;
    shachiMaxTask = null; shachiMaxHandler = null;
    breakTask = null; breakHandler = null;
    noShachiTask = null; noShachiHandler = null;
    combatTask = null; combatHandler = null;
    deadTask = null; deadHandler = null;
    endPlayHandler = null;
    boundPawn = null;
    cachedPawnPath = "";
}

function unbindUIListeners() {
    if (boundRouterBase && inputModeHandler) {
        try {
            if (isAlive(boundRouterBase) && boundRouterBase.ChangeUIInputMode) {
                boundRouterBase.ChangeUIInputMode.Remove(inputModeHandler);
            }
        } catch (_) {}
    }
    if (boundPC && pauseChangedHandler) {
        try {
            if (isAlive(boundPC) && boundPC.OnGamePausedChanged) {
                boundPC.OnGamePausedChanged.Remove(pauseChangedHandler);
            }
        } catch (_) {}
    }
    boundRouterBase = null;
    inputModeHandler = null;
    boundPC = null;
    pauseChangedHandler = null;
}

function bindPawnListeners(pawn) {
    if (!isAlive(pawn) || !ensureGASStatics()) return;
    const pPath = getPathSafe(pawn);
    if (boundPawn && cachedPawnPath === pPath && isAlive(boundPawn)) return;

    unbindPawnListeners();

    // Seed initial attribute & tag values once
    const cur = readCharacterAttr(pawn, shachiAttr);
    const mx = readCharacterAttr(pawn, shachiMaxAttr);
    stateShachi = Number.isFinite(cur) ? cur : 100;
    stateShachiMax = Number.isFinite(mx) && mx > 0 ? mx : 100;
    trailRatio = clamp01(stateShachi / stateShachiMax);

    let asc = null;
    try { asc = UE.AbilitySystemBlueprintLibrary.GetAbilitySystemComponent(pawn); } catch (_) {}
    if (isAlive(asc)) {
        try { stateBroken = !!asc.HasMatchingGameplayTag(breakTag); } catch (_) { stateBroken = false; }
        try { stateNoShachi = !!asc.HasMatchingGameplayTag(noShachiTag); } catch (_) { stateNoShachi = false; }
        try { stateInCombat = !!asc.HasMatchingGameplayTag(combatTag); } catch (_) { stateInCombat = false; }
        try { stateDead = !!asc.HasMatchingGameplayTag(deadTag); } catch (_) { stateDead = false; }
    } else {
        stateBroken = false;
        stateNoShachi = false;
        stateInCombat = false;
        stateDead = false;
    }

    // Bind native GAS AttributeChanged listeners (zero polling!)
    try {
        shachiTask = UE.AbilityAsync_WaitAttributeChanged.WaitForAttributeChanged(pawn, shachiAttr, false);
        if (shachiTask) {
            shachiHandler = (_attr, newVal, _oldVal) => {
                if (stopped) return;
                if (Number.isFinite(newVal)) {
                    stateShachi = newVal;
                    onGameplayStateChanged();
                }
            };
            shachiTask.Changed.Add(shachiHandler);
            shachiTask.Activate();
        }
    } catch (e) {
        log("bind shachiTask err: " + String(e));
    }

    try {
        shachiMaxTask = UE.AbilityAsync_WaitAttributeChanged.WaitForAttributeChanged(pawn, shachiMaxAttr, false);
        if (shachiMaxTask) {
            shachiMaxHandler = (_attr, newVal, _oldVal) => {
                if (stopped) return;
                if (Number.isFinite(newVal) && newVal > 0) {
                    stateShachiMax = newVal;
                    onGameplayStateChanged();
                }
            };
            shachiMaxTask.Changed.Add(shachiMaxHandler);
            shachiMaxTask.Activate();
        }
    } catch (e) {
        log("bind shachiMaxTask err: " + String(e));
    }

    // Bind native GAS GameplayTagCountChanged listeners (Break / NoShachi / Combat / Dead)
    const bindTag = (tag, onCount) => {
        try {
            const t = UE.AbilityAsync_WaitGameplayTagCountChanged.WaitGameplayTagCountChangedOnActor(pawn, tag);
            if (!t) return [null, null];
            const h = (count) => {
                if (stopped) return;
                onCount(count > 0);
                onGameplayStateChanged();
            };
            t.TagCountChanged.Add(h);
            t.Activate();
            return [t, h];
        } catch (_) {
            return [null, null];
        }
    };

    [breakTask, breakHandler] = bindTag(breakTag, (v) => { stateBroken = v; });
    [noShachiTask, noShachiHandler] = bindTag(noShachiTag, (v) => { stateNoShachi = v; });
    [combatTask, combatHandler] = bindTag(combatTag, (v) => { stateInCombat = v; });
    [deadTask, deadHandler] = bindTag(deadTag, (v) => { stateDead = v; });

    try {
        endPlayHandler = () => {
            unbindPawnListeners();
            sleepFollowLoop(true);
        };
        pawn.OnEndPlay.Add(endPlayHandler);
    } catch (_) {}

    boundPawn = pawn;
    cachedPawnPath = pPath;
    log("Bound GAS listeners to pawn: " + pPath + " (Shachi=" + Math.round(stateShachi) + "/" + Math.round(stateShachiMax) + ")");
    flushLog();
    onGameplayStateChanged();
}

function bindUIListeners(pc) {
    if (!isAlive(pc)) return;
    if (boundPC !== pc) {
        if (boundPC && pauseChangedHandler) {
            try {
                if (isAlive(boundPC) && boundPC.OnGamePausedChanged) {
                    boundPC.OnGamePausedChanged.Remove(pauseChangedHandler);
                }
            } catch (_) {}
        }
        boundPC = pc;
        try {
            if (pc.OnGamePausedChanged) {
                pauseChangedHandler = (isPaused) => {
                    if (stopped) return;
                    statePaused = !!isPaused;
                    onGameplayStateChanged();
                };
                pc.OnGamePausedChanged.Add(pauseChangedHandler);
            }
            if (UE.GameplayStatics && typeof UE.GameplayStatics.IsGamePaused === "function") {
                statePaused = !!UE.GameplayStatics.IsGamePaused(pc);
            }
        } catch (_) {}
    }

    try {
        const TH = getTsHelper();
        const routerBase = TH && typeof TH.getlocalPlayerSubsystem === "function"
            ? TH.getlocalPlayerSubsystem(pc, UE.PBZUIActionRouterBase.StaticClass())
            : null;
        if (isAlive(routerBase) && boundRouterBase !== routerBase) {
            if (boundRouterBase && inputModeHandler) {
                try {
                    if (isAlive(boundRouterBase) && boundRouterBase.ChangeUIInputMode) {
                        boundRouterBase.ChangeUIInputMode.Remove(inputModeHandler);
                    }
                } catch (_) {}
            }
            boundRouterBase = routerBase;
            cachedRouterBase = routerBase;
            stateMenuOpen = routerBase.GetActiveInputMode() === UE.ECommonInputMode.Menu;
            if (routerBase.ChangeUIInputMode) {
                inputModeHandler = (mode) => {
                    if (stopped) return;
                    stateMenuOpen = (mode === UE.ECommonInputMode.Menu);
                    onGameplayStateChanged();
                };
                routerBase.ChangeUIInputMode.Add(inputModeHandler);
            }
        }
    } catch (_) {}
}

// ============================================================================
// Native Circular Radial Ring Material Discovery (Runs ONCE until found)
// ============================================================================

function extractMaterialFromBuffIcon(iconWidget) {
    if (!isAlive(iconWidget)) return null;
    try {
        const circle = iconWidget.Circle;
        if (!isAlive(circle)) return null;
        if (circle.Brush && isAlive(circle.Brush.ResourceObject)) {
            const res = circle.Brush.ResourceObject;
            // Only unwrap MaterialInstanceDynamic -> Parent; keep MaterialInstanceConstant intact!
            const cpath = getClassPathSafe(res);
            if (cpath.includes("MaterialInstanceDynamic") && res.Parent && isAlive(res.Parent)) {
                return res.Parent;
            }
            return res;
        }
        const mid = typeof circle.GetDynamicMaterial === "function" ? circle.GetDynamicMaterial() : null;
        if (isAlive(mid)) {
            if (mid.Parent && isAlive(mid.Parent)) return mid.Parent;
            return mid;
        }
    } catch (_) {}
    return null;
}

function tryAcquireCircleMaterial() {
    if (isAlive(cachedCircleMaterial)) return cachedCircleMaterial;

    const gi = getGameInstance();
    if (!isAlive(gi) || !UE.WidgetBlueprintLibrary) return null;

    try {
        const outRef = puerts.$ref(UE.NewArray(UE.UserWidget));
        UE.WidgetBlueprintLibrary.GetAllWidgetsOfClass(gi, outRef, UE.UserWidget.StaticClass(), false);
        const allWidgets = puerts.$unref(outRef);
        if (!allWidgets) return null;

        const n = allWidgets.Num();
        for (let i = 0; i < n; i++) {
            const w = allWidgets.Get(i);
            if (!isAlive(w)) continue;
            const cpath = getClassPathSafe(w);

            if (cpath.includes("BuffIcon") || (w.Circle && w.Icon)) {
                const mat = extractMaterialFromBuffIcon(w);
                if (isAlive(mat)) {
                    cachedCircleMaterial = mat;
                    log("Acquired radial ring material from BuffIcon: " + getPathSafe(mat));
                    flushLog();
                    return cachedCircleMaterial;
                }
            }

            if (cpath.includes("BuffBar") || w.DeBuffEntryBox || w.BuffEntryBox) {
                const boxes = [w.DeBuffEntryBox, w.BuffEntryBox];
                for (const box of boxes) {
                    if (!isAlive(box)) continue;
                    try {
                        const entries = box.GetAllEntries();
                        if (entries && entries.Num() > 0) {
                            const mat = extractMaterialFromBuffIcon(entries.Get(0));
                            if (isAlive(mat)) {
                                cachedCircleMaterial = mat;
                                log("Acquired radial ring material from BuffBar entry: " + getPathSafe(mat));
                                flushLog();
                                return cachedCircleMaterial;
                            }
                        }
                    } catch (_) {}

                    try {
                        const entryCls = box.EntryWidgetClass;
                        if (isAlive(entryCls)) {
                            const tempIcon = UE.WidgetBlueprintLibrary.Create(w, entryCls, cachedPC);
                            if (isAlive(tempIcon)) {
                                const mat = extractMaterialFromBuffIcon(tempIcon);
                                if (isAlive(mat)) {
                                    cachedCircleMaterial = mat;
                                    log("Acquired radial ring material from temp BuffIcon: " + getPathSafe(mat));
                                    flushLog();
                                    return cachedCircleMaterial;
                                }
                            }
                        }
                    } catch (_) {}
                }
            }
        }
    } catch (e) {
        if (!circleMatSearchLogged) log("tryAcquireCircleMaterial err: " + String(e));
    }

    if (!circleMatSearchLogged) {
        circleMatSearchLogged = true;
        log("Radial ring material not ready yet; using vertical bar fallback until HUD loads");
        flushLog();
    }
    return null;
}

// ============================================================================
// HUD Mounting & Gauge Widget Construction
// ============================================================================

function resetDirtyCaches() {
    smoothX = null;
    smoothY = null;
    lastAppliedVisible = false;
    lastAppliedAlpha = -1;
    lastAppliedPosX = -99999;
    lastAppliedPosY = -99999;
    lastAppliedPulseScale = -1;
    lastAppliedRatio = -1;
    lastAppliedTrail = -1;
    lastAppliedBroken = null;
    lastAppliedStyle = "";
    lastAppliedText = "";
    lastColorKey = "";
}

function unmountGauge() {
    sleepFollowLoop(false);
    if (mount) {
        try {
            if (mount.ownsCanvas && isAlive(mount.canvasPanel)) {
                mount.canvasPanel.RemoveFromParent();
            } else if (isAlive(mount.gaugeRoot)) {
                mount.gaugeRoot.RemoveFromParent();
            }
        } catch (_) {}
        mount = null;
    }
    currentAlpha = 0;
    resetDirtyCaches();
}

function applyLabelFont(label, sizePx) {
    try {
        const font = label.Font;
        if (font) {
            font.Size = Math.max(9, Math.round(sizePx * 0.30));
            label.SetFont(font);
        }
    } catch (_) {}
}

function bindRingMaterials(m) {
    if (!m || (m.ringMatBound && isAlive(m.ringFgMid) && isAlive(m.ringBgMid))) return true;
    if (!isAlive(cachedCircleMaterial) || !isAlive(m.hudLayout)) return false;

    try {
        const bgMid = UE.KismetMaterialLibrary.CreateDynamicMaterialInstance(
            m.hudLayout,
            cachedCircleMaterial,
            "FollowShaQi_Bg"
        );
        const trailMid = UE.KismetMaterialLibrary.CreateDynamicMaterialInstance(
            m.hudLayout,
            cachedCircleMaterial,
            "FollowShaQi_Trail"
        );
        const fgMid = UE.KismetMaterialLibrary.CreateDynamicMaterialInstance(
            m.hudLayout,
            cachedCircleMaterial,
            "FollowShaQi_Fg"
        );
        if (!isAlive(bgMid) || !isAlive(fgMid)) return false;

        bgMid.SetScalarParameterValue(GAUGE_PARAM_CD_RATIO, 1.0);
        bgMid.SetVectorParameterValue(GAUGE_PARAM_COLOR_FG, makeLinearColor(COLOR_RING_BG));

        if (isAlive(trailMid)) {
            trailMid.SetScalarParameterValue(GAUGE_PARAM_CD_RATIO, 1.0);
            trailMid.SetVectorParameterValue(GAUGE_PARAM_COLOR_FG, makeLinearColor(COLOR_TRAIL));
            m.ringTrailImg.SetBrushFromMaterial(trailMid);
            m.ringTrailImg.SetVisibility(UE.ESlateVisibility.HitTestInvisible);
        }

        fgMid.SetScalarParameterValue(GAUGE_PARAM_CD_RATIO, 1.0);
        fgMid.SetVectorParameterValue(GAUGE_PARAM_COLOR_FG, makeLinearColor(COLOR_NORMAL));

        m.ringBgImg.SetBrushFromMaterial(bgMid);
        m.ringBgImg.SetVisibility(UE.ESlateVisibility.HitTestInvisible);
        m.ringFgImg.SetBrushFromMaterial(fgMid);
        m.ringFgImg.SetVisibility(UE.ESlateVisibility.HitTestInvisible);

        m.ringBgMid = bgMid;
        m.ringTrailMid = isAlive(trailMid) ? trailMid : null;
        m.ringFgMid = fgMid;
        m.ringMatBound = true;
        lastAppliedStyle = "";
        return true;
    } catch (e) {
        log("bindRingMaterials err: " + String(e));
        return false;
    }
}

function buildGaugeWidgets(hudLayout) {
    const gaugeRoot = UE.NewObject(UE.Overlay.StaticClass(), hudLayout);
    gaugeRoot.SetVisibility(UE.ESlateVisibility.Collapsed);
    gaugeRoot.SetRenderOpacity(0);

    // ---- 1. Circular Ring Container ----
    const ringSizeBox = UE.NewObject(UE.SizeBox.StaticClass(), hudLayout);
    ringSizeBox.SetWidthOverride(config.ringSize);
    ringSizeBox.SetHeightOverride(config.ringSize);
    ringSizeBox.SetVisibility(UE.ESlateVisibility.Collapsed);

    const ringOverlay = UE.NewObject(UE.Overlay.StaticClass(), hudLayout);
    ringSizeBox.AddChild(ringOverlay);

    const ringBgImg = UE.NewObject(UE.Image.StaticClass(), hudLayout);
    ringBgImg.SetVisibility(UE.ESlateVisibility.Collapsed);
    const bgSlot = ringOverlay.AddChildToOverlay(ringBgImg);
    if (bgSlot) {
        bgSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Fill);
        bgSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Fill);
    }

    const ringTrailImg = UE.NewObject(UE.Image.StaticClass(), hudLayout);
    ringTrailImg.SetVisibility(UE.ESlateVisibility.Collapsed);
    const trailSlot = ringOverlay.AddChildToOverlay(ringTrailImg);
    if (trailSlot) {
        trailSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Fill);
        trailSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Fill);
    }

    const ringFgImg = UE.NewObject(UE.Image.StaticClass(), hudLayout);
    ringFgImg.SetVisibility(UE.ESlateVisibility.Collapsed);
    const fgSlot = ringOverlay.AddChildToOverlay(ringFgImg);
    if (fgSlot) {
        fgSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Fill);
        fgSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Fill);
    }

    const ringText = UE.NewObject(UE.TextBlock.StaticClass(), hudLayout);
    ringText.SetText(toFText(""));
    ringText.SetColorAndOpacity(makeSlateColor(COLOR_TEXT_NORMAL));
    applyLabelFont(ringText, config.ringSize);
    try {
        ringText.SetJustification(UE.ETextJustify.Center);
        ringText.SetShadowOffset(new UE.Vector2D(1, 1));
        ringText.SetShadowColorAndOpacity(new UE.LinearColor(0, 0, 0, 0.92));
    } catch (_) {}
    ringText.SetVisibility(UE.ESlateVisibility.Collapsed);
    const ringTextSlot = ringOverlay.AddChildToOverlay(ringText);
    if (ringTextSlot) {
        ringTextSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Center);
        ringTextSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Center);
    }

    const rRootSlot = gaugeRoot.AddChildToOverlay(ringSizeBox);
    if (rRootSlot) {
        rRootSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Center);
        rRootSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Center);
    }

    // ---- 2. Sleek Thin Vertical Bar Container ----
    const barOuterBox = UE.NewObject(UE.SizeBox.StaticClass(), hudLayout);
    barOuterBox.SetWidthOverride(config.barWidth + 2);
    barOuterBox.SetHeightOverride(config.barHeight + 2);
    barOuterBox.SetVisibility(UE.ESlateVisibility.Collapsed);

    const barFrame = UE.NewObject(UE.Border.StaticClass(), hudLayout);
    barFrame.SetBrushColor(makeLinearColor(COLOR_BAR_FRAME));
    barFrame.SetPadding(new UE.Margin(1, 1, 1, 1));
    barOuterBox.AddChild(barFrame);

    const barOverlay = UE.NewObject(UE.Overlay.StaticClass(), hudLayout);
    barFrame.AddChild(barOverlay);

    const barTrack = UE.NewObject(UE.Image.StaticClass(), hudLayout);
    barTrack.SetColorAndOpacity(new UE.LinearColor(0.08, 0.08, 0.10, 0.55));
    const btSlot = barOverlay.AddChildToOverlay(barTrack);
    if (btSlot) {
        btSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Fill);
        btSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Fill);
    }

    const barTrail = UE.NewObject(UE.Image.StaticClass(), hudLayout);
    barTrail.SetColorAndOpacity(makeLinearColor(COLOR_TRAIL));
    barTrail.SetRenderTransformPivot(new UE.Vector2D(0.5, 1.0));
    barTrail.SetRenderScale(new UE.Vector2D(1.0, 1.0));
    const btrSlot = barOverlay.AddChildToOverlay(barTrail);
    if (btrSlot) {
        btrSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Fill);
        btrSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Fill);
    }

    const barFill = UE.NewObject(UE.Image.StaticClass(), hudLayout);
    barFill.SetColorAndOpacity(makeLinearColor(COLOR_NORMAL));
    barFill.SetRenderTransformPivot(new UE.Vector2D(0.5, 1.0));
    barFill.SetRenderScale(new UE.Vector2D(1.0, 1.0));
    const bfSlot = barOverlay.AddChildToOverlay(barFill);
    if (bfSlot) {
        bfSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Fill);
        bfSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Fill);
    }

    const bRootSlot = gaugeRoot.AddChildToOverlay(barOuterBox);
    if (bRootSlot) {
        bRootSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Center);
        bRootSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Center);
    }

    return {
        gaugeRoot,
        ringSizeBox,
        ringOverlay,
        ringBgImg,
        ringTrailImg,
        ringFgImg,
        ringText,
        ringBgMid: null,
        ringTrailMid: null,
        ringFgMid: null,
        ringMatBound: false,
        barOuterBox,
        barFrame,
        barTrack,
        barTrail,
        barFill,
        currentRingSize: config.ringSize,
        currentBarW: config.barWidth,
        currentBarH: config.barHeight,
    };
}

function tryMountToHUD(worldCtx) {
    if (!isAlive(worldCtx)) return false;

    let hudLayout = null;
    try {
        if (UE.PBZHUDLayout && typeof UE.PBZHUDLayout.GetHUDLayout === "function") {
            hudLayout = UE.PBZHUDLayout.GetHUDLayout(worldCtx);
        }
    } catch (_) {}
    if (!isAlive(hudLayout)) return false;

    const hudPath = getPathSafe(hudLayout);
    if (mount && isAlive(mount.hudLayout) && mount.hudPath === hudPath && isAlive(mount.gaugeRoot)) {
        if (!mount.ringMatBound && isAlive(cachedCircleMaterial)) {
            bindRingMaterials(mount);
        }
        return true;
    }

    unmountGauge();

    const rootCandidates = [];
    try {
        if (hudLayout.WidgetTree && isAlive(hudLayout.WidgetTree.RootWidget)) {
            rootCandidates.push(hudLayout.WidgetTree.RootWidget);
        }
    } catch (_) {}
    try {
        if (hudLayout.WB_PlayerHPBar_82 && typeof hudLayout.WB_PlayerHPBar_82.GetParent === "function") {
            const p = hudLayout.WB_PlayerHPBar_82.GetParent();
            if (isAlive(p) && !rootCandidates.includes(p)) rootCandidates.push(p);
        }
    } catch (_) {}

    const widgets = buildGaugeWidgets(hudLayout);
    let canvasPanel = null;
    let ownsCanvas = false;
    let canvasSlot = null;
    let attachDesc = "";

    for (const parent of rootCandidates) {
        const pClass = getClassPathSafe(parent);
        try {
            if (typeof parent.AddChildToCanvas === "function") {
                canvasPanel = parent;
                ownsCanvas = false;
                canvasSlot = parent.AddChildToCanvas(widgets.gaugeRoot);
                attachDesc = "DirectCanvas(" + pClass + ")";
                break;
            }
            if (typeof parent.AddChildToOverlay === "function") {
                canvasPanel = UE.NewObject(UE.CanvasPanel.StaticClass(), hudLayout);
                canvasPanel.SetVisibility(UE.ESlateVisibility.SelfHitTestInvisible);
                const ovSlot = parent.AddChildToOverlay(canvasPanel);
                if (ovSlot) {
                    ovSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Fill);
                    ovSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Fill);
                }
                ownsCanvas = true;
                canvasSlot = canvasPanel.AddChildToCanvas(widgets.gaugeRoot);
                attachDesc = "OverlayCanvas(" + pClass + ")";
                break;
            }
        } catch (e) {
            log("Mount candidate failed (" + pClass + "): " + String(e));
        }
    }

    if (!isAlive(canvasSlot)) return false;

    try {
        const anchors = new UE.Anchors(new UE.Vector2D(0.0, 0.0), new UE.Vector2D(0.0, 0.0));
        canvasSlot.SetAnchors(anchors);
        canvasSlot.SetAlignment(new UE.Vector2D(0.5, 0.5));
        canvasSlot.SetAutoSize(true);
        if (typeof canvasSlot.SetZOrder === "function") {
            canvasSlot.SetZOrder(50);
        }
        canvasSlot.SetPosition(new UE.Vector2D(-500, -500));
    } catch (_) {}

    mount = {
        hudLayout,
        hudPath,
        ownsCanvas,
        canvasPanel,
        canvasSlot,
        ...widgets,
    };

    if (isAlive(cachedCircleMaterial)) {
        bindRingMaterials(mount);
    }

    log("Mounted FollowShaQi via " + attachDesc + " on " + hudPath);
    flushLog();
    return true;
}

// ============================================================================
// Zero-Tick Idle Sleep / Wake Controller
// ============================================================================

function computeShouldBeActive() {
    if (stopped || !config.enabled) return false;
    if (stateDead || stateMenuOpen || statePaused || stateUiSuppressed) return false;
    if (!mount || !cachedPawn || !cachedPC) return false;
    if (stateShachiMax <= 0.001) return false;

    const isBroken = stateBroken || stateNoShachi;
    const ratio = clamp01(stateShachi / stateShachiMax);
    const isNotFull = ratio < 0.995;

    if (config.visibilityMode === "always") return true;
    if (config.visibilityMode === "combat") return stateInCombat || isBroken || isNotFull;
    if (config.visibilityMode === "notFull") return isNotFull || isBroken;
    return isNotFull || isBroken || stateInCombat; // "smart"
}

function hideGaugeImmediate() {
    currentAlpha = 0;
    smoothX = null;
    smoothY = null;
    if (mount && isAlive(mount.gaugeRoot)) {
        try {
            if (lastAppliedVisible) {
                mount.gaugeRoot.SetVisibility(UE.ESlateVisibility.Collapsed);
                lastAppliedVisible = false;
            }
            if (lastAppliedAlpha !== 0) {
                mount.gaugeRoot.SetRenderOpacity(0);
                lastAppliedAlpha = 0;
            }
        } catch (_) {}
    }
}

function sleepFollowLoop(hideNow) {
    if (followTimer !== undefined) {
        clearInterval(followTimer);
        followTimer = undefined;
        followTimerMs = 0;
    }
    if (hideNow) hideGaugeImmediate();
}

function wakeFollowLoop() {
    if (stopped || !config.enabled) return;
    // "native" uses 1ms interval so UE's ticker fires exactly once per game frame (100fps -> 100Hz, 144fps -> 144Hz)
    let intervalMs = 1;
    if (config.refreshRate === "60") intervalMs = 16;
    else if (config.refreshRate === "30") intervalMs = 33;

    if (followTimer !== undefined && followTimerMs === intervalMs) return;
    if (followTimer !== undefined) {
        clearInterval(followTimer);
        followTimer = undefined;
    }
    lastTickMs = Date.now();
    followTimerMs = intervalMs;
    followTimer = setInterval(tickFollowGauge, intervalMs);
}

function onGameplayStateChanged() {
    if (stopped) return;
    if (!config.enabled || stateDead || stateMenuOpen || statePaused || stateUiSuppressed) {
        sleepFollowLoop(true);
        return;
    }
    if (computeShouldBeActive()) {
        lastActiveMs = Date.now();
        wakeFollowLoop();
    } else if (currentAlpha > 0.005) {
        // Need to run fade-out hold & fade animation, then auto-sleep
        wakeFollowLoop();
    }
}

// ============================================================================
// Ultra-Lean Hot Follow Tick (Runs ONLY When Gauge Is Visible/Fading!)
// ============================================================================

function syncWidgetDimensions() {
    if (!mount) return;
    if (mount.currentRingSize !== config.ringSize) {
        mount.currentRingSize = config.ringSize;
        try {
            mount.ringSizeBox.SetWidthOverride(config.ringSize);
            mount.ringSizeBox.SetHeightOverride(config.ringSize);
            applyLabelFont(mount.ringText, config.ringSize);
        } catch (_) {}
    }
    if (mount.currentBarW !== config.barWidth || mount.currentBarH !== config.barHeight) {
        mount.currentBarW = config.barWidth;
        mount.currentBarH = config.barHeight;
        try {
            mount.barOuterBox.SetWidthOverride(config.barWidth + 2);
            mount.barOuterBox.SetHeightOverride(config.barHeight + 2);
        } catch (_) {}
    }
}

function projectCharacterFast(pc, pawn) {
    ensureScratchObjects();
    let loc;
    try {
        loc = pawn.K2_GetActorLocation();
    } catch (_) {
        return null;
    }
    if (!loc) return null;

    scratchWorldPos.X = loc.X;
    scratchWorldPos.Y = loc.Y;
    scratchWorldPos.Z = loc.Z + config.worldHeight;

    if (cachedUseWidgetProj !== false) {
        try {
            if (cachedUseWidgetProj === null) {
                cachedUseWidgetProj = !!(UE.WidgetLayoutLibrary && typeof UE.WidgetLayoutLibrary.ProjectWorldLocationToWidgetPosition === "function");
            }
            if (cachedUseWidgetProj) {
                const ok = UE.WidgetLayoutLibrary.ProjectWorldLocationToWidgetPosition(pc, scratchWorldPos, scratchScreenRef, false);
                if (!ok) return null;
                const pos = puerts.$unref(scratchScreenRef);
                if (pos && Number.isFinite(pos.X) && Number.isFinite(pos.Y)) {
                    return pos;
                }
                return null;
            }
        } catch (_) {
            cachedUseWidgetProj = false;
        }
    }

    // Fallback: ProjectWorldLocationToScreen
    try {
        const ok = pc.ProjectWorldLocationToScreen(scratchWorldPos, scratchScreenRef, false);
        if (!ok) return null;
        const pos = puerts.$unref(scratchScreenRef);
        if (pos && Number.isFinite(pos.X) && Number.isFinite(pos.Y)) {
            let scale = 1.0;
            try {
                const s = UE.WidgetLayoutLibrary.GetViewportScale(pc);
                if (s > 0.01) scale = s;
            } catch (_) {}
            scratchPos2D.X = pos.X / scale;
            scratchPos2D.Y = pos.Y / scale;
            return scratchPos2D;
        }
    } catch (_) {}
    return null;
}

function tickFollowGauge() {
    if (stopped || !config.enabled || !mount || !cachedPawn || !cachedPC) {
        sleepFollowLoop(true);
        return;
    }

    if (stateDead || stateMenuOpen || statePaused || stateUiSuppressed) {
        sleepFollowLoop(true);
        return;
    }

    ensureScratchObjects();

    const nowMs = Date.now();
    if (lastTickMs > 0 && (nowMs - lastTickMs) < 2) return; // Never run twice in the same frame
    const dt = lastTickMs > 0 ? clamp((nowMs - lastTickMs) / 1000.0, 0.001, 0.1) : 0.010;
    lastTickMs = nowMs;

    const isBroken = stateBroken || stateNoShachi;
    const ratio = stateShachiMax > 0.001 ? clamp01(stateShachi / stateShachiMax) : 1.0;
    const wantActive = computeShouldBeActive();

    if (wantActive) {
        lastActiveMs = nowMs;
    }

    const withinHold = (nowMs - lastActiveMs) < FADE_OUT_DELAY_MS;
    const targetAlpha = (wantActive || withinHold) ? config.opacity : 0.0;

    if (targetAlpha > currentAlpha) {
        currentAlpha = Math.min(targetAlpha, currentAlpha + FADE_IN_SPEED * dt);
    } else if (targetAlpha < currentAlpha) {
        currentAlpha = Math.max(targetAlpha, currentAlpha - FADE_OUT_SPEED * dt);
    }

    // Fully faded out -> go completely to sleep (0 FPS overhead!)
    if (currentAlpha <= 0.005 && !wantActive) {
        sleepFollowLoop(true);
        return;
    }

    // 1. Compute target screen position (Static fixed near center OR 3D character projection)
    const pad = 28;
    let targetX;
    let targetY;

    if (config.positionMode === "static") {
        targetX = clamp(cachedVpW * 0.5 + config.offsetX, pad, Math.max(pad, cachedVpW - pad));
        targetY = clamp(cachedVpH * 0.5 + config.offsetY, pad, Math.max(pad, cachedVpH - pad));
        smoothX = targetX;
        smoothY = targetY;
        if (!firstProjectionLogged) {
            firstProjectionLogged = true;
            log("First static draw ok: (" + Math.round(targetX) + ", " + Math.round(targetY) + "), vp=" + Math.round(cachedVpW) + "x" + Math.round(cachedVpH) + ", Shachi=" + Math.round(stateShachi) + "/" + Math.round(stateShachiMax));
            flushLog();
        }
    } else {
        const proj = projectCharacterFast(cachedPC, cachedPawn);
        if (!proj) {
            if (lastAppliedVisible) {
                try { mount.gaugeRoot.SetVisibility(UE.ESlateVisibility.Collapsed); } catch (_) {}
                lastAppliedVisible = false;
            }
            return;
        }

        if (!firstProjectionLogged) {
            firstProjectionLogged = true;
            log("First projection ok: (" + Math.round(proj.X) + ", " + Math.round(proj.Y) + "), Shachi=" + Math.round(stateShachi) + "/" + Math.round(stateShachiMax));
            flushLog();
        }

        targetX = clamp(proj.X + config.offsetX, pad, Math.max(pad, cachedVpW - pad));
        targetY = clamp(proj.Y + config.offsetY, pad, Math.max(pad, cachedVpH - pad));

        if (!config.smoothFollow || smoothX === null || smoothY === null) {
            smoothX = targetX;
            smoothY = targetY;
        } else {
            const a = 1.0 - Math.exp(-26.0 * dt);
            smoothX = lerp(smoothX, targetX, a);
            smoothY = lerp(smoothY, targetY, a);
        }
    }

    // 2. Update drain trail
    if (isBroken || ratio >= trailRatio) {
        trailRatio = ratio;
    } else {
        trailRatio = Math.max(ratio, trailRatio - TRAIL_CATCHUP_SPEED * dt);
    }

    // 3. Switch style if needed (dirty-checked)
    const effectiveStyle = (config.style === "ring" && mount.ringMatBound) ? "ring" : "bar";
    if (lastAppliedStyle !== effectiveStyle) {
        lastAppliedStyle = effectiveStyle;
        try {
            mount.ringSizeBox.SetVisibility(
                effectiveStyle === "ring" ? UE.ESlateVisibility.HitTestInvisible : UE.ESlateVisibility.Collapsed
            );
            mount.barOuterBox.SetVisibility(
                effectiveStyle === "bar" ? UE.ESlateVisibility.HitTestInvisible : UE.ESlateVisibility.Collapsed
            );
        } catch (_) {}
        lastAppliedRatio = -1;
        lastAppliedTrail = -1;
        lastColorKey = "";
    }

    // 4. Compute color & break pulse
    let fillR, fillG, fillB, fillA;
    let pulseScale = 1.0;
    let colorKey;

    if (isBroken) {
        const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.022);
        fillR = lerp(COLOR_BROKEN.R, COLOR_BROKEN_PULSE.R, pulse);
        fillG = lerp(COLOR_BROKEN.G, COLOR_BROKEN_PULSE.G, pulse);
        fillB = lerp(COLOR_BROKEN.B, COLOR_BROKEN_PULSE.B, pulse);
        fillA = 1.0;
        pulseScale = 1.0 + 0.07 * pulse;
        colorKey = "b" + Math.round(pulse * 10);
    } else if (ratio < 0.25) {
        const t = clamp01((0.25 - ratio) / 0.25);
        fillR = lerp(COLOR_NORMAL.R, COLOR_LOW.R, t);
        fillG = lerp(COLOR_NORMAL.G, COLOR_LOW.G, t);
        fillB = lerp(COLOR_NORMAL.B, COLOR_LOW.B, t);
        fillA = COLOR_NORMAL.A;
        colorKey = "l" + Math.round(t * 8);
    } else {
        fillR = COLOR_NORMAL.R;
        fillG = COLOR_NORMAL.G;
        fillB = COLOR_NORMAL.B;
        fillA = COLOR_NORMAL.A;
        colorKey = "n";
    }

    // 5. Dirty-checked UMG writes (only call C++ when values actually changed!)
    try {
        if (!lastAppliedVisible) {
            mount.gaugeRoot.SetVisibility(UE.ESlateVisibility.HitTestInvisible);
            lastAppliedVisible = true;
        }
        if (Math.abs(lastAppliedAlpha - currentAlpha) >= 0.008) {
            mount.gaugeRoot.SetRenderOpacity(currentAlpha);
            lastAppliedAlpha = currentAlpha;
        }
        if (Math.abs(lastAppliedPulseScale - pulseScale) >= 0.004) {
            scratchScale2D.X = pulseScale;
            scratchScale2D.Y = pulseScale;
            mount.gaugeRoot.SetRenderScale(scratchScale2D);
            lastAppliedPulseScale = pulseScale;
        }
        if (Math.abs(lastAppliedPosX - smoothX) >= POS_EPSILON_PX || Math.abs(lastAppliedPosY - smoothY) >= POS_EPSILON_PX) {
            scratchPos2D.X = smoothX;
            scratchPos2D.Y = smoothY;
            mount.canvasSlot.SetPosition(scratchPos2D);
            lastAppliedPosX = smoothX;
            lastAppliedPosY = smoothY;
        }
    } catch (_) {
        // Widget became invalid mid-transition; watchdog will remount
        sleepFollowLoop(false);
        return;
    }

    const ratioChanged = Math.abs(lastAppliedRatio - ratio) >= 0.002;
    const trailChanged = Math.abs(lastAppliedTrail - trailRatio) >= 0.003;
    const colorChanged = lastColorKey !== colorKey;
    const brokenChanged = lastAppliedBroken !== isBroken;

    if (effectiveStyle === "ring") {
        if (ratioChanged && mount.ringFgMid) {
            try { mount.ringFgMid.SetScalarParameterValue(GAUGE_PARAM_CD_RATIO, ratio); } catch (_) {}
            lastAppliedRatio = ratio;
        }
        if (trailChanged && mount.ringTrailMid) {
            try { mount.ringTrailMid.SetScalarParameterValue(GAUGE_PARAM_CD_RATIO, trailRatio); } catch (_) {}
            lastAppliedTrail = trailRatio;
        }
        if (colorChanged && mount.ringFgMid) {
            try { mount.ringFgMid.SetVectorParameterValue(GAUGE_PARAM_COLOR_FG, setScratchColor(fillR, fillG, fillB, fillA)); } catch (_) {}
            lastColorKey = colorKey;
        }

        if (config.showPercent) {
            const textStr = isBroken ? (isChineseCulture() ? "破" : "!") : String(Math.round(ratio * 100));
            try {
                if (lastAppliedText === "__hidden__" || lastAppliedText === "") {
                    mount.ringText.SetVisibility(UE.ESlateVisibility.HitTestInvisible);
                }
                if (textStr !== lastAppliedText) {
                    mount.ringText.SetText(toFText(textStr));
                    lastAppliedText = textStr;
                }
                if (brokenChanged) {
                    mount.ringText.SetColorAndOpacity(makeSlateColor(isBroken ? COLOR_TEXT_BROKEN : COLOR_TEXT_NORMAL));
                }
            } catch (_) {}
        } else if (lastAppliedText !== "__hidden__") {
            lastAppliedText = "__hidden__";
            try { mount.ringText.SetVisibility(UE.ESlateVisibility.Collapsed); } catch (_) {}
        }
    } else {
        if (ratioChanged && mount.barFill) {
            try {
                scratchScale2D.X = 1.0;
                scratchScale2D.Y = ratio;
                mount.barFill.SetRenderScale(scratchScale2D);
            } catch (_) {}
            lastAppliedRatio = ratio;
        }
        if (trailChanged && mount.barTrail) {
            try {
                scratchScale2D.X = 1.0;
                scratchScale2D.Y = trailRatio;
                mount.barTrail.SetRenderScale(scratchScale2D);
            } catch (_) {}
            lastAppliedTrail = trailRatio;
        }
        if (colorChanged && mount.barFill) {
            try { mount.barFill.SetColorAndOpacity(setScratchColor(fillR, fillG, fillB, fillA)); } catch (_) {}
            lastColorKey = colorKey;
        }
    }

    lastAppliedBroken = isBroken;

    // In static mode, sleep completely once fade/trail/break-pulse settles (ZERO per-frame work even while visible!)
    if (config.positionMode === "static") {
        const fading = Math.abs(targetAlpha - currentAlpha) > 0.005;
        const holdingBeforeFade = !wantActive && withinHold;
        const trailing = Math.abs(trailRatio - ratio) > 0.003;
        if (!fading && !holdingBeforeFade && !trailing && !isBroken) {
            sleepFollowLoop(false);
        }
    }
}

// ============================================================================
// Low-Frequency Watchdog (1.2s) — Handles Map Loads, Respawn, Resize & Cutscenes
// ============================================================================

function watchdogTick() {
    if (stopped) return;

    const gi = getGameInstance();
    if (!isAlive(gi)) {
        cachedPC = null;
        cachedPawn = null;
        sleepFollowLoop(true);
        return;
    }

    let pc = null;
    try { pc = UE.GameplayStatics.GetPlayerController(gi, 0); } catch (_) {}
    if (!isAlive(pc)) {
        cachedPC = null;
        cachedPawn = null;
        sleepFollowLoop(true);
        return;
    }
    cachedPC = pc;

    let pawn = null;
    try { pawn = UE.PBZBlueprintFunctionLibrary.GetPBZLocalCharacter(pc); } catch (_) {}
    if (!isAlive(pawn)) {
        try { pawn = pc.K2_GetPawn(); } catch (_) {}
    }
    if (!isAlive(pawn)) {
        cachedPawn = null;
        sleepFollowLoop(true);
        return;
    }
    cachedPawn = pawn;

    // Bind UI & GAS event listeners if new PC / pawn
    bindUIListeners(pc);
    bindPawnListeners(pawn);

    // Acquire radial ring material ONCE (never scans widgets again once found!)
    if (!isAlive(cachedCircleMaterial)) {
        tryAcquireCircleMaterial();
    }

    // Mount (or verify mount) on active PBZHUDLayout
    tryMountToHUD(pawn);

    // Refresh cached viewport dimensions (once per 1.2s, never per-frame!)
    try {
        if (UE.WidgetLayoutLibrary && typeof UE.WidgetLayoutLibrary.GetViewportSize === "function") {
            const raw = UE.WidgetLayoutLibrary.GetViewportSize(pc);
            let scale = 1.0;
            if (typeof UE.WidgetLayoutLibrary.GetViewportScale === "function") {
                const s = UE.WidgetLayoutLibrary.GetViewportScale(pc);
                if (s > 0.01) scale = s;
            }
            if (raw && raw.X > 10 && raw.Y > 10) {
                const newW = raw.X / scale;
                const newH = raw.Y / scale;
                if (Math.abs(newW - cachedVpW) > 1 || Math.abs(newH - cachedVpH) > 1) {
                    cachedVpW = newW;
                    cachedVpH = newH;
                    lastAppliedPosX = -99999;
                    lastAppliedPosY = -99999;
                }
            }
        }
    } catch (_) {}

    // Check cutscene / PV-Hide / HUD-hidden state (once per 1.2s)
    let suppressed = false;
    try {
        const TH = getTsHelper();
        if (!isAlive(cachedUiMgr) && TH && typeof TH.getGameInstanceSubsystem === "function") {
            cachedUiMgr = TH.getGameInstanceSubsystem(pc, UE.PBZUIManagerSubsystem.StaticClass());
        }
        if (isAlive(cachedUiMgr) && typeof cachedUiMgr.IsHideUIForPV === "function" && cachedUiMgr.IsHideUIForPV()) {
            suppressed = true;
        }
    } catch (_) {}

    if (!suppressed) {
        try {
            if (!mount || !isAlive(mount.hudLayout)) {
                suppressed = true;
            } else if ((typeof mount.hudLayout.IsActivated === "function" && !mount.hudLayout.IsActivated()) ||
                       (typeof mount.hudLayout.IsVisible === "function" && !mount.hudLayout.IsVisible())) {
                suppressed = true;
            } else {
                if (!isAlive(cachedPlayerHud) && typeof pc.GetHUD === "function") {
                    cachedPlayerHud = pc.GetHUD();
                }
                if (isAlive(cachedPlayerHud) && cachedPlayerHud.bShowHUD === false) {
                    suppressed = true;
                }
            }
        } catch (_) {}
    }

    // Re-sync pause & menu state defensively
    try {
        if (UE.GameplayStatics && typeof UE.GameplayStatics.IsGamePaused === "function") {
            statePaused = !!UE.GameplayStatics.IsGamePaused(pc);
        }
        if (isAlive(cachedRouterBase)) {
            stateMenuOpen = cachedRouterBase.GetActiveInputMode() === UE.ECommonInputMode.Menu;
        }
    } catch (_) {}

    stateUiSuppressed = suppressed;

    // Wake or sleep the follow loop based on current state
    onGameplayStateChanged();
}

// ============================================================================
// Settings & PBZModsMenu Integration
// ============================================================================

function parseBool(v, fallback) {
    if (typeof v === "boolean") return v;
    const s = String(v || "").trim().toLowerCase();
    if (s === "on" || s === "true" || s === "1" || s === "yes") return true;
    if (s === "off" || s === "false" || s === "0" || s === "no") return false;
    return fallback;
}

function parseNum(v, lo, hi, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return clamp(n, lo, hi);
}

function applySetting(key, rawValue) {
    switch (key) {
        case "enabled":
            config.enabled = parseBool(rawValue, defaults.enabled);
            onGameplayStateChanged();
            break;
        case "positionMode": {
            const s = String(rawValue || "").trim().toLowerCase();
            if (s === "static" || s === "follow") {
                config.positionMode = s;
                smoothX = null;
                smoothY = null;
                lastAppliedPosX = -99999;
                lastAppliedPosY = -99999;
                onGameplayStateChanged();
            }
            break;
        }
        case "style": {
            const s = String(rawValue || "").trim().toLowerCase();
            if (s === "ring" || s === "bar") {
                config.style = s;
                lastAppliedStyle = "";
                onGameplayStateChanged();
            }
            break;
        }
        case "visibilityMode": {
            const s = String(rawValue || "").trim();
            if (s === "smart" || s === "notFull" || s === "combat" || s === "always") {
                config.visibilityMode = s;
                onGameplayStateChanged();
            }
            break;
        }
        case "refreshRate": {
            const s = String(rawValue || "").trim().toLowerCase();
            if (s === "native" || s === "auto" || s === "game" || s === "0") {
                config.refreshRate = "native";
            } else if (s === "60" || s === "30") {
                config.refreshRate = s;
            } else {
                const n = Number(s);
                if (Number.isFinite(n) && n > 0) {
                    config.refreshRate = n <= 40 ? "30" : (n <= 75 ? "60" : "native");
                }
            }
            if (followTimer !== undefined) wakeFollowLoop();
            break;
        }
        case "ringSize":
            config.ringSize = Math.round(parseNum(rawValue, 24, 80, defaults.ringSize));
            syncWidgetDimensions();
            break;
        case "barWidth":
            config.barWidth = Math.round(parseNum(rawValue, 4, 20, defaults.barWidth));
            syncWidgetDimensions();
            break;
        case "barHeight":
            config.barHeight = Math.round(parseNum(rawValue, 32, 140, defaults.barHeight));
            syncWidgetDimensions();
            break;
        case "offsetX":
            config.offsetX = Math.round(parseNum(rawValue, -600, 600, defaults.offsetX));
            lastAppliedPosX = -99999;
            onGameplayStateChanged();
            break;
        case "offsetY":
            config.offsetY = Math.round(parseNum(rawValue, -600, 600, defaults.offsetY));
            lastAppliedPosY = -99999;
            onGameplayStateChanged();
            break;
        case "worldHeight":
            config.worldHeight = Math.round(parseNum(rawValue, -40, 120, defaults.worldHeight));
            lastAppliedPosY = -99999;
            onGameplayStateChanged();
            break;
        case "opacity":
            config.opacity = Number(parseNum(rawValue, 0.2, 1.0, defaults.opacity).toFixed(2));
            lastAppliedAlpha = -1;
            onGameplayStateChanged();
            break;
        case "showPercent":
            config.showPercent = parseBool(rawValue, defaults.showPercent);
            lastAppliedText = "";
            onGameplayStateChanged();
            break;
        case "smoothFollow":
            config.smoothFollow = parseBool(rawValue, defaults.smoothFollow);
            break;
        default:
            break;
    }
}

function readSettings() {
    if (!UE.KismetSystemLibrary || !UE.BlueprintPathsLibrary || !UE.EasyCsv) return;
    if (!settingsPath) {
        const dir = UE.KismetSystemLibrary.GetProjectContentDirectory();
        settingsPath = UE.KismetSystemLibrary.ConvertToAbsolutePath(
            dir + (/[\\/]$/.test(dir) ? "" : "/") + "Paks/~mods/" + SETTINGS_FILE
        );
    }
    if (!UE.BlueprintPathsLibrary.FileExists(settingsPath)) {
        if (!settingsCreated) {
            settingsCreated = true;
            const lines = [
                "; PBZFollowShaQi settings. Managed by PBZModsMenu.",
                "enabled=" + (defaults.enabled ? "On" : "Off"),
                "positionMode=" + defaults.positionMode,
                "style=" + defaults.style,
                "visibilityMode=" + defaults.visibilityMode,
                "refreshRate=" + String(defaults.refreshRate),
                "ringSize=" + String(defaults.ringSize),
                "barWidth=" + String(defaults.barWidth),
                "barHeight=" + String(defaults.barHeight),
                "offsetX=" + String(defaults.offsetX),
                "offsetY=" + String(defaults.offsetY),
                "worldHeight=" + String(defaults.worldHeight),
                "opacity=" + String(defaults.opacity),
                "showPercent=" + (defaults.showPercent ? "On" : "Off"),
                "smoothFollow=" + (defaults.smoothFollow ? "On" : "Off"),
            ];
            const content = lines.join("\r\n") + "\r\n";
            lastSettingsText = content;
            UE.EasyCsv.SaveStringToFileWithFullPath(content, settingsPath);
        }
        return;
    }

    const out = puerts.$ref("");
    if (!UE.EasyCsv.LoadStringFromLocalFile(settingsPath, out)) return;
    const text = String(puerts.$unref(out));
    if (text === lastSettingsText) return; // Skip parsing when unchanged
    lastSettingsText = text;
    for (const line of text.split(/\r?\n/)) {
        const m = /^\s*([A-Za-z0-9_]+)\s*=\s*([^;#]*?)(?:\s*[;#].*)?$/.exec(line);
        if (m) applySetting(m[1], m[2]);
    }
}

function registerMenu() {
    const label = (en, zh) => ({ en, "zh-Hans": zh, "zh-Hant": zh });
    const entry = {
        id: MOD_ID,
        title: label("Character Sha-Qi Gauge", "角色身旁杀气指示器"),
        description: label(
            "Event-driven circular ring or thin vertical Sha-Qi gauge beside your character (static or 3D follow). Zero idle overhead; turns from gold-yellow to vivid red when guard-broken.",
            "事件驱动超低开销杀气指示器（支持圆环 / 极简细竖条，默认静态固定防眩晕），空闲休眠零帧数开销；正常金黄色，破防立即变红闪烁。"
        ),
        version: VERSION,
        file: SETTINGS_FILE,
        settings: [
            {
                key: "enabled",
                type: "toggle",
                label: label("Enable Mod", "启用贴身杀气条"),
                default: defaults.enabled,
                help: label("Master toggle for the Sha-Qi gauge.", "总开关：开启或关闭角色身旁的杀气条。"),
            },
            {
                key: "positionMode",
                type: "choice",
                label: label("Position Mode", "定位模式"),
                default: defaults.positionMode,
                options: [
                    { value: "static", label: label("Static Screen Position (Recommended)", "静态固定位置（默认防眩晕）") },
                    { value: "follow", label: label("3D Follow Character", "3D 实时跟随角色") },
                ],
                help: label("Static locks the gauge cleanly beside screen center (no motion sickness, near-zero CPU). Follow tracks the character in 3D.", "静态固定在屏幕中央偏右位置，不随镜头晃动防眩晕且近乎零开销；3D 跟随则实时追踪角色模型。"),
            },
            {
                key: "style",
                type: "choice",
                label: label("Gauge Style", "外观样式"),
                default: defaults.style,
                options: [
                    { value: "ring", label: label("Circular Ring", "圆环") },
                    { value: "bar", label: label("Thin Vertical Bar", "极简细竖条") },
                ],
                help: label("Switch live between a circular ring and a sleek thin vertical bar.", "实时切换：圆环样式，或紧贴身旁的极简细竖条。"),
            },
            {
                key: "visibilityMode",
                type: "choice",
                label: label("Visibility Mode", "显示时机"),
                default: defaults.visibilityMode,
                options: [
                    { value: "smart", label: label("Smart (Combat or Spent)", "智能显示（战斗中或消耗时）") },
                    { value: "notFull", label: label("Only When Spent", "仅消耗/破防时显示") },
                    { value: "combat", label: label("Combat Only", "仅战斗中显示") },
                    { value: "always", label: label("Always Show", "常驻显示") },
                ],
                help: label("When hidden, the update timer sleeps completely for zero FPS impact.", "控制杀气条何时出现；隐藏期间自动完全休眠，零帧数开销。"),
            },
            {
                key: "refreshRate",
                type: "choice",
                label: label("Follow Refresh Rate", "跟随刷新率"),
                default: defaults.refreshRate,
                options: [
                    { value: "native", label: label("Match Game FPS (Recommended)", "跟随游戏帧率（默认推荐）") },
                    { value: "60", label: label("60 Hz Cap", "限制 60 Hz") },
                    { value: "30", label: label("30 Hz Cap", "限制 30 Hz") },
                ],
                help: label("Match Game FPS updates once per frame (100fps -> 100Hz, zero stutter). Always sleeps at 0 Hz when hidden.", "默认与游戏实际帧率 1:1 同步（如 100 帧即 100Hz，绝无拖拽感）；隐藏时恒为 0 Hz 完全休眠。"),
            },
            {
                key: "ringSize",
                type: "number",
                label: label("Ring Size (px)", "圆环直径 (px)"),
                min: 24,
                max: 80,
                step: 2,
                default: defaults.ringSize,
                help: label("Diameter of the circular ring.", "圆环的直径大小（像素）。"),
            },
            {
                key: "barWidth",
                type: "number",
                label: label("Vertical Bar Width (px)", "细竖条宽度 (px)"),
                min: 4,
                max: 20,
                step: 1,
                default: defaults.barWidth,
                help: label("Width of the vertical Sha-Qi bar.", "细竖条样式的宽度（像素）。"),
            },
            {
                key: "barHeight",
                type: "number",
                label: label("Vertical Bar Height (px)", "细竖条高度 (px)"),
                min: 32,
                max: 140,
                step: 4,
                default: defaults.barHeight,
                help: label("Height of the vertical Sha-Qi bar.", "细竖条样式的高度（像素）。"),
            },
            {
                key: "offsetX",
                type: "number",
                label: label("Horizontal Offset (px)", "水平偏移 (px)"),
                min: -600,
                max: 600,
                step: 4,
                default: defaults.offsetX,
                help: label("Screen X offset from center (Static) or character (Follow). Positive = right, negative = left.", "相对屏幕中心（静态模式）或角色（跟随模式）的水平偏移：正数靠右，负数靠左。"),
            },
            {
                key: "offsetY",
                type: "number",
                label: label("Vertical Offset (px)", "垂直偏移 (px)"),
                min: -600,
                max: 600,
                step: 4,
                default: defaults.offsetY,
                help: label("Screen Y offset from center (Static) or character (Follow). Negative = higher, positive = lower.", "相对屏幕中心（静态模式）或角色（跟随模式）的垂直偏移：负数靠上，正数靠下。"),
            },
            {
                key: "worldHeight",
                type: "number",
                label: label("Character Anchor Height (cm)", "角色锚点高度 (cm)"),
                min: -40,
                max: 120,
                step: 5,
                default: defaults.worldHeight,
                help: label("3D height on the character to track (0 = waist, 40 = shoulder/chest, 90 = head).", "跟踪角色的 3D 高度位置（0=腰部，40=肩胸，90=头顶）。"),
            },
            {
                key: "opacity",
                type: "number",
                label: label("Opacity", "不透明度"),
                min: 0.2,
                max: 1.0,
                step: 0.05,
                default: defaults.opacity,
                help: label("Overall opacity of the Sha-Qi gauge.", "杀气条的整体不透明度。"),
            },
            {
                key: "showPercent",
                type: "toggle",
                label: label("Show Center Text (% / Break)", "圆环中心显示数值/破防字样"),
                default: defaults.showPercent,
                help: label("Shows Sha-Qi percentage (or '破' when guard-broken) inside the circular ring.", "开启后在圆环正中显示杀气百分比，破防时显示红色「破」字。"),
            },
            {
                key: "smoothFollow",
                type: "toggle",
                label: label("Smooth Following", "平滑跟随防抖"),
                default: defaults.smoothFollow,
                help: label("Applies gentle smoothing to screen position to prevent camera jitter.", "开启后对跟随位置做轻量平滑插值，避免镜头快速晃动时抖动。"),
            },
        ],
        onChange: (key, value) => {
            if (!stopped) applySetting(key, value);
        },
    };

    const menu = globalThis.PBZModsMenu;
    if (menu && typeof menu.register === "function") {
        menu.register(entry);
    } else if (menu && typeof menu.push === "function") {
        menu.push(entry);
    } else {
        globalThis.PBZModsMenu = [entry];
    }
}

// ============================================================================
// Lifecycle (Start / Stop)
// ============================================================================

function stop() {
    stopped = true;
    sleepFollowLoop(true);
    if (watchdogTimer !== undefined) {
        clearInterval(watchdogTimer);
        watchdogTimer = undefined;
    }
    if (settingsTimer !== undefined) {
        clearInterval(settingsTimer);
        settingsTimer = undefined;
    }
    unbindPawnListeners();
    unbindUIListeners();
    unmountGauge();
    cachedCircleMaterial = null;
    cachedPC = null;
    cachedPawn = null;
    cachedPlayerHud = null;
    cachedRouterBase = null;
    cachedUiMgr = null;
    flushLog();
    exports.ready = false;
}

exports.stop = stop;
exports.ready = false;

try {
    log("=== " + MOD_ID + " " + VERSION + " starting ===");
    readSettings();
    registerMenu();
    watchdogTick();
    watchdogTimer = setInterval(watchdogTick, WATCHDOG_INTERVAL_MS);
    settingsTimer = setInterval(() => {
        if (!stopped) {
            try { readSettings(); } catch (_) {}
        }
    }, SETTINGS_POLL_MS);
    exports.ready = true;
    log(
        "=== " + MOD_ID + " ready (event-driven, style=" + config.style +
        ", vis=" + config.visibilityMode +
        ", hz=" + config.refreshRate + ") ==="
    );
    flushLog();
} catch (e) {
    log("Startup failed: " + String(e));
    flushLog();
    stop();
    throw e;
}
