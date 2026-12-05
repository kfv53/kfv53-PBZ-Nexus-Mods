"use strict";

// ============================================================================
// PBZCenterBars v1.0.4 (100% Native Widget Relocation — Zero Redraw, Zero FPS Cost)
// Pure PBZModsMenu JS Mod (Zero UE4SS) for Phantom Blade Zero (影之刃零)
//
// Architecture:
// - Moves the ACTUAL live native PBZ bar widgets (AnimBreakmeterBar,
//   image_shachibarbg, image_shachibarredglow, AnimHPBar_1, image_hpbg) directly
//   to the bottom-center of the screen — 100% authentic game art, frames,
//   shadows, native red guard-break animation, and zero bottom-left duplicates!
// - Leaves parent WB_PlayerHPBar_82 untouched so HUD fade-in / cutscene
//   animations never fight or snap the bars back to bottom-left.
// - Overlays crisp, event-driven value / percentage TextBlocks centered cleanly
//   inside each native bar.
// - ZERO per-frame loops! Updates ONLY via native GAS AbilityAsync callbacks.
// ============================================================================

const UE = require("ue");
const puerts = require("puerts");

const MOD_ID = "PBZCenterBars";
const VERSION = "1.0.4";
const SETTINGS_FILE = "PBZCenterBars.txt";
const LOG_FILE = "PBZCenterBars.log";

const WATCHDOG_FAST_MS = 100;      // Fast attach on startup / map load (avoids initial flash at bottom-left)
const WATCHDOG_IDLE_MS = 250;      // Lightweight drift & state guard (zero per-frame loop)
const SETTINGS_POLL_MS = 4000;     // Fallback sync if settings file edited externally

const COLOR_TEXT_NORMAL = { R: 0.98, G: 0.96, B: 0.92, A: 0.98 };
const COLOR_TEXT_BROKEN = { R: 1.00, G: 0.34, B: 0.30, A: 1.00 };

const defaults = {
    enabled: true,
    centerShaQiBar: true,      // Move native Sha-Qi bar to bottom-center
    centerHpBar: false,        // Also move native HP bar to bottom-center (moves both native bar groups)
    hideSplitShadow: true,     // Hide shared dark left-cap/shadow (image_overallbg) when relocated
    alwaysShowHud: false,      // Keep playerhud visible out of combat (still hides cleanly in cutscenes/menus)
    textMode: "none",          // "none" (default) | "value" | "percent" | "both"
    barScale: 1.15,            // 0.70 .. 1.60 native widget scale
    offsetX: 0,                // px from screen horizontal center
    offsetY: 95,               // px from bottom of screen
    fontSize: 11,              // pt (crisp centered text inside the native bar)
};

const config = { ...defaults };

// Lifecycle & timers (ZERO per-frame timers!)
let stopped = false;
let watchdogTimer = undefined;
let followUpTimer = undefined;
let settingsTimer = undefined;

// Persistence & logging
let settingsPath = "";
let settingsCreated = false;
let lastSettingsText = "";
let logPath = "";
const logLines = [];
let flushedCount = 0;

// Cached GAS attributes & tags
let staticsReady = false;
let shachiAttr = null;
let shachiMaxAttr = null;
let healthAttr = null;
let healthMaxAttr = null;
let breakTag = null;
let noShachiTag = null;
let deadTag = null;

// Cached live references
let cachedPC = null;
let cachedPawn = null;
let cachedPawnPath = "";
let cachedPlayerHud = null;
let cachedRouterBase = null;
let cachedUiMgr = null;

// Event-driven gameplay state (updated ONLY via GAS / UI delegates!)
let stateShachi = 100;
let stateShachiMax = 100;
let stateHp = 100;
let stateHpMax = 100;
let stateBroken = false;
let stateNoShachi = false;
let stateDead = false;
let stateMenuOpen = false;
let statePaused = false;
let stateUiSuppressed = false;

// Bound GAS & UI handles
let boundPawn = null;
let shachiTask = null; let shachiHandler = null;
let shachiMaxTask = null; let shachiMaxHandler = null;
let hpTask = null; let hpHandler = null;
let hpMaxTask = null; let hpMaxHandler = null;
let breakTask = null; let breakHandler = null;
let noShachiTask = null; let noShachiHandler = null;
let deadTask = null; let deadHandler = null;
let endPlayHandler = null;

let boundRouterBase = null; let inputModeHandler = null;
let boundPC = null; let pauseChangedHandler = null;

// Native WB_PlayerHPBar_82 handles, saved original transforms & baseline geometry
let hudRef = null;             // { hudLayout, hudPath, playerHpWidget, animHp, animSq, imgOverallBg, imgHpBg, imgSqBg, imgSqFlash, fx1, fx2, origTransforms }
let origBaseline = null;       // { hpWidgetX, hpWidgetY, sqX, sqY, hpX, hpY, sqH, hpH }
let expectedTransforms = [];   // [{ widget, tx, ty, sx, sy, px, py }] for cutscene/animation drift recovery
let textMount = null;          // { ownsCanvas, canvasPanel, sqBox, sqText, sqSlot, hpBox, hpText, hpSlot }
let lastVpW = 0;
let lastVpH = 0;
let lastTransformKey = "";
let lastSqText = "";
let lastHpText = "";
let lastBrokenVisual = null;
let diagLoggedPath = "";
let textShownLogged = false;
let driftFixCount = 0;
let hudForcedVisible = false;

// ============================================================================
// Utilities & Logging
// ============================================================================

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function makeLinearColor(c) {
    return new UE.LinearColor(c.R, c.G, c.B, c.A);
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

function log(msg) {
    const line = "[" + MOD_ID + "] " + String(msg);
    try { console.log(line); } catch (_) {}
    logLines.push(line);
    if (logLines.length > 200) {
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
        healthAttr = UE.PBZBlueprintFunctionLibrary.MakeAttribute("Health", attrClass);
        healthMaxAttr = UE.PBZBlueprintFunctionLibrary.MakeAttribute("Health_Max", attrClass);
        breakTag = constructTag("CharacterState.Stand.Break");
        noShachiTag = constructTag("CharacterState.Stand.NoShachi");
        deadTag = constructTag("CharacterState.Dead");

        staticsReady = !!(shachiAttr && shachiMaxAttr && healthAttr && healthMaxAttr);
        if (staticsReady) {
            log("GAS statics ready (100% event-driven, zero per-frame loop)");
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
    cancelAttr(hpTask, hpHandler);
    cancelAttr(hpMaxTask, hpMaxHandler);
    cancelTag(breakTask, breakHandler);
    cancelTag(noShachiTask, noShachiHandler);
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
    hpTask = null; hpHandler = null;
    hpMaxTask = null; hpMaxHandler = null;
    breakTask = null; breakHandler = null;
    noShachiTask = null; noShachiHandler = null;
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
    boundRouterBase = null; inputModeHandler = null;
    boundPC = null; pauseChangedHandler = null;
}

function bindPawnListeners(pawn) {
    if (!isAlive(pawn) || !ensureGASStatics()) return;
    const pPath = getPathSafe(pawn);
    if (boundPawn && cachedPawnPath === pPath && isAlive(boundPawn)) return;

    unbindPawnListeners();

    const sCur = readCharacterAttr(pawn, shachiAttr);
    const sMax = readCharacterAttr(pawn, shachiMaxAttr);
    const hCur = readCharacterAttr(pawn, healthAttr);
    const hMax = readCharacterAttr(pawn, healthMaxAttr);
    stateShachi = Number.isFinite(sCur) ? sCur : 100;
    stateShachiMax = Number.isFinite(sMax) && sMax > 0 ? sMax : 100;
    stateHp = Number.isFinite(hCur) ? hCur : 100;
    stateHpMax = Number.isFinite(hMax) && hMax > 0 ? hMax : 100;

    let asc = null;
    try { asc = UE.AbilitySystemBlueprintLibrary.GetAbilitySystemComponent(pawn); } catch (_) {}
    if (isAlive(asc)) {
        try { stateBroken = !!asc.HasMatchingGameplayTag(breakTag); } catch (_) { stateBroken = false; }
        try { stateNoShachi = !!asc.HasMatchingGameplayTag(noShachiTag); } catch (_) { stateNoShachi = false; }
        try { stateDead = !!asc.HasMatchingGameplayTag(deadTag); } catch (_) { stateDead = false; }
    } else {
        stateBroken = false;
        stateNoShachi = false;
        stateDead = false;
    }

    const bindAttr = (attr, onVal, relayout) => {
        try {
            const t = UE.AbilityAsync_WaitAttributeChanged.WaitForAttributeChanged(pawn, attr, false);
            if (!t) return [null, null];
            const h = (_a, newVal, _oldVal) => {
                if (stopped) return;
                if (Number.isFinite(newVal)) {
                    onVal(newVal);
                    if (relayout) {
                        lastTransformKey = "";
                        applyRelocationAndText();
                    } else {
                        updateTextOnly();
                    }
                }
            };
            t.Changed.Add(h);
            t.Activate();
            return [t, h];
        } catch (_) {
            return [null, null];
        }
    };

    const bindTag = (tag, onCount) => {
        try {
            const t = UE.AbilityAsync_WaitGameplayTagCountChanged.WaitGameplayTagCountChangedOnActor(pawn, tag);
            if (!t) return [null, null];
            const h = (count) => {
                if (stopped) return;
                onCount(count > 0);
                updateTextOnly();
            };
            t.TagCountChanged.Add(h);
            t.Activate();
            return [t, h];
        } catch (_) {
            return [null, null];
        }
    };

    [shachiTask, shachiHandler] = bindAttr(shachiAttr, (v) => { stateShachi = v; }, false);
    [shachiMaxTask, shachiMaxHandler] = bindAttr(shachiMaxAttr, (v) => { if (v > 0) stateShachiMax = v; }, true);
    [hpTask, hpHandler] = bindAttr(healthAttr, (v) => { stateHp = v; }, false);
    [hpMaxTask, hpMaxHandler] = bindAttr(healthMaxAttr, (v) => { if (v > 0) stateHpMax = v; }, true);

    [breakTask, breakHandler] = bindTag(breakTag, (v) => { stateBroken = v; });
    [noShachiTask, noShachiHandler] = bindTag(noShachiTag, (v) => { stateNoShachi = v; });
    [deadTask, deadHandler] = bindTag(deadTag, (v) => { stateDead = v; });

    try {
        endPlayHandler = () => {
            unbindPawnListeners();
            hideTextOverlays();
        };
        pawn.OnEndPlay.Add(endPlayHandler);
    } catch (_) {}

    boundPawn = pawn;
    cachedPawnPath = pPath;
    log("Bound GAS listeners: Shachi=" + Math.round(stateShachi) + "/" + Math.round(stateShachiMax) +
        ", HP=" + Math.round(stateHp) + "/" + Math.round(stateHpMax));
    flushLog();
    keepPlayerHudVisibleIfEnabled();
    updateTextOnly();
}

function scheduleFollowUpCheck() {
    if (stopped) return;
    if (followUpTimer !== undefined) {
        clearTimeout(followUpTimer);
        followUpTimer = undefined;
    }
    followUpTimer = setTimeout(() => {
        followUpTimer = undefined;
        if (!stopped) applyRelocationAndText();
    }, 150);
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
                    if (!statePaused) {
                        applyRelocationAndText();
                        scheduleFollowUpCheck();
                    } else {
                        updateTextOnly();
                    }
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
                    if (!stateMenuOpen) {
                        applyRelocationAndText();
                        scheduleFollowUpCheck();
                    } else {
                        updateTextOnly();
                    }
                };
                routerBase.ChangeUIInputMode.Add(inputModeHandler);
            }
        }
    } catch (_) {}
}

// ============================================================================
// Native WB_PlayerHPBar_82 Discovery, Restoration & Relocation
// ============================================================================

function collectPanelLeaves(panel, depth, outList) {
    if (!isAlive(panel) || depth > 4) return;
    if (typeof panel.GetChildrenCount !== "function" || typeof panel.GetChildAt !== "function") return;
    const count = panel.GetChildrenCount();
    for (let i = 0; i < count; i++) {
        let child = null;
        try { child = panel.GetChildAt(i); } catch (_) {}
        if (!isAlive(child)) continue;
        outList.push(child);
        const cls = getClassPathSafe(child);
        if (!cls.includes("AnimProgressBar") && !cls.includes("UserWidget") &&
            typeof child.GetChildrenCount === "function" && child.GetChildrenCount() > 0) {
            collectPanelLeaves(child, depth + 1, outList);
        }
    }
}

function getViewportSize(pc) {
    try {
        if (UE.WidgetLayoutLibrary && typeof UE.WidgetLayoutLibrary.GetViewportSize === "function") {
            const raw = UE.WidgetLayoutLibrary.GetViewportSize(pc);
            let scale = 1.0;
            if (typeof UE.WidgetLayoutLibrary.GetViewportScale === "function") {
                const s = UE.WidgetLayoutLibrary.GetViewportScale(pc);
                if (s > 0.01) scale = s;
            }
            if (raw && raw.X > 10 && raw.Y > 10) {
                return { w: raw.X / scale, h: raw.Y / scale };
            }
        }
    } catch (_) {}
    return { w: 1920, h: 1080 };
}

function getWidgetViewportRect(pc, widget) {
    if (!isAlive(pc) || !isAlive(widget)) return null;
    try {
        if (!UE.SlateBlueprintLibrary) return null;
        const geo = widget.GetCachedGeometry();
        if (!geo) return null;
        const localSize = UE.SlateBlueprintLibrary.GetLocalSize(geo);
        if (!localSize || (localSize.X < 1 && localSize.Y < 1)) return null;

        const pxRef = puerts.$ref(new UE.Vector2D(0, 0));
        const vpRef = puerts.$ref(new UE.Vector2D(0, 0));
        UE.SlateBlueprintLibrary.LocalToViewport(pc, geo, new UE.Vector2D(0, 0), pxRef, vpRef);
        const vpPos = puerts.$unref(vpRef);
        if (!vpPos || !Number.isFinite(vpPos.X) || !Number.isFinite(vpPos.Y)) return null;
        return { x: vpPos.X, y: vpPos.Y, w: localSize.X, h: localSize.Y };
    } catch (_) {
        return null;
    }
}

function getNativeBarVisibleWidth(animBar, fallbackW) {
    if (!isAlive(animBar)) return fallbackW;
    try {
        // S-GAME's exact formula from PlayerHpBar.js: desiredSize = 32 * ImageBar.RenderTransform.Scale.X
        if (isAlive(animBar.ImageBar) && animBar.ImageBar.RenderTransform && animBar.ImageBar.RenderTransform.Scale) {
            const fullW = 32.0 * animBar.ImageBar.RenderTransform.Scale.X;
            const showUp = Number(animBar.CachedShowUp);
            if (fullW > 40 && Number.isFinite(showUp) && showUp > 0.05) {
                return fullW * showUp;
            }
        }
    } catch (_) {}
    try {
        const bx = Number(animBar.BarX);
        if (Number.isFinite(bx) && bx > 40) return bx;
    } catch (_) {}
    return fallbackW;
}

function snapshotWidgetTransform(w) {
    const snap = { tx: 0, ty: 0, sx: 1, sy: 1, px: 0.5, py: 0.5 };
    if (!isAlive(w)) return snap;
    try {
        const rt = w.RenderTransform;
        if (rt) {
            if (rt.Translation) {
                if (Number.isFinite(rt.Translation.X)) snap.tx = rt.Translation.X;
                if (Number.isFinite(rt.Translation.Y)) snap.ty = rt.Translation.Y;
            }
            if (rt.Scale) {
                if (Number.isFinite(rt.Scale.X)) snap.sx = rt.Scale.X;
                if (Number.isFinite(rt.Scale.Y)) snap.sy = rt.Scale.Y;
            }
        }
        if (w.RenderTransformPivot) {
            if (Number.isFinite(w.RenderTransformPivot.X)) snap.px = w.RenderTransformPivot.X;
            if (Number.isFinite(w.RenderTransformPivot.Y)) snap.py = w.RenderTransformPivot.Y;
        }
    } catch (_) {}
    return snap;
}

function resetNativeWidgetTransforms(ref) {
    if (!ref || !ref.origTransforms) return;
    for (const entry of ref.origTransforms) {
        const w = entry.widget;
        if (!isAlive(w)) continue;
        const s = entry.snap;
        try { w.SetRenderTransformPivot(new UE.Vector2D(s.px, s.py)); } catch (_) {}
        try { w.SetRenderScale(new UE.Vector2D(s.sx, s.sy)); } catch (_) {}
        try { w.SetRenderTranslation(new UE.Vector2D(s.tx, s.ty)); } catch (_) {}
    }
    if (isAlive(ref.imgOverallBg)) {
        try { ref.imgOverallBg.SetRenderOpacity(1); } catch (_) {}
    }
    if (isAlive(ref.fx1)) {
        try { ref.fx1.SetRenderOpacity(1); } catch (_) {}
    }
    if (isAlive(ref.fx2)) {
        try { ref.fx2.SetRenderOpacity(1); } catch (_) {}
    }
}

function getOrigSnap(ref, w) {
    if (!ref || !ref.origTransforms) return { tx: 0, ty: 0, sx: 1, sy: 1, px: 0.5, py: 0.5 };
    for (const e of ref.origTransforms) {
        if (e.widget === w) return e.snap;
    }
    return { tx: 0, ty: 0, sx: 1, sy: 1, px: 0.5, py: 0.5 };
}

function unmountTextOverlays() {
    if (!textMount) return;
    try {
        if (textMount.ownsCanvas && isAlive(textMount.canvasPanel)) {
            textMount.canvasPanel.RemoveFromParent();
        } else {
            if (isAlive(textMount.sqBox)) textMount.sqBox.RemoveFromParent();
            if (isAlive(textMount.hpBox)) textMount.hpBox.RemoveFromParent();
        }
    } catch (_) {}
    textMount = null;
    lastSqText = "";
    lastHpText = "";
    lastBrokenVisual = null;
    textShownLogged = false;
}

function applyTextFont(label, fontSize) {
    try {
        const font = label.Font;
        if (font) {
            font.Size = Math.max(8, Math.round(fontSize));
            label.SetFont(font);
        }
    } catch (_) {}
}

function ensureTextOverlays(hudLayout) {
    if (!isAlive(hudLayout)) return false;
    if (textMount && isAlive(textMount.sqText) && isAlive(textMount.hpText)) return true;

    unmountTextOverlays();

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

    let canvasPanel = null;
    let ownsCanvas = false;

    for (const parent of rootCandidates) {
        try {
            if (typeof parent.AddChildToCanvas === "function") {
                canvasPanel = parent;
                ownsCanvas = false;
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
                break;
            }
        } catch (_) {}
    }

    if (!isAlive(canvasPanel)) return false;

    const makeLabel = () => {
        // Wrap TextBlock in SizeBox + Overlay (avoids UE5 CanvasPanel AutoSize(0,0) caching on bare Collapsed TextBlock)
        const box = UE.NewObject(UE.SizeBox.StaticClass(), hudLayout);
        box.SetWidthOverride(260);
        box.SetHeightOverride(24);
        box.SetVisibility(UE.ESlateVisibility.Collapsed);

        const ov = UE.NewObject(UE.Overlay.StaticClass(), hudLayout);
        box.AddChild(ov);

        const lbl = UE.NewObject(UE.TextBlock.StaticClass(), hudLayout);
        lbl.SetText(toFText(""));
        lbl.SetColorAndOpacity(makeSlateColor(COLOR_TEXT_NORMAL));
        applyTextFont(lbl, config.fontSize);
        try {
            lbl.SetJustification(UE.ETextJustify.Center);
            lbl.SetShadowOffset(new UE.Vector2D(1.0, 1.0));
            lbl.SetShadowColorAndOpacity(new UE.LinearColor(0, 0, 0, 0.96));
        } catch (_) {}
        const ovSlot = ov.AddChildToOverlay(lbl);
        if (ovSlot) {
            ovSlot.SetHorizontalAlignment(UE.EHorizontalAlignment.HAlign_Center);
            ovSlot.SetVerticalAlignment(UE.EVerticalAlignment.VAlign_Center);
        }

        const slot = canvasPanel.AddChildToCanvas(box);
        if (slot) {
            slot.SetAnchors(new UE.Anchors(new UE.Vector2D(0.5, 1.0), new UE.Vector2D(0.5, 1.0)));
            slot.SetAlignment(new UE.Vector2D(0.5, 0.5));
            slot.SetAutoSize(true);
            if (typeof slot.SetZOrder === "function") slot.SetZOrder(60);
        }
        return [box, lbl, slot];
    };

    const [sqBox, sqText, sqSlot] = makeLabel();
    const [hpBox, hpText, hpSlot] = makeLabel();

    textMount = { ownsCanvas, canvasPanel, sqBox, sqText, sqSlot, hpBox, hpText, hpSlot };
    return true;
}

function discoverNativeHud(worldCtx) {
    if (!isAlive(worldCtx)) return false;
    let hudLayout = null;
    try {
        if (UE.PBZHUDLayout && typeof UE.PBZHUDLayout.GetHUDLayout === "function") {
            hudLayout = UE.PBZHUDLayout.GetHUDLayout(worldCtx);
        }
    } catch (_) {}
    if (!isAlive(hudLayout)) return false;

    const playerHpWidget = hudLayout.WB_PlayerHPBar_82;
    if (!isAlive(playerHpWidget)) return false;

    const hudPath = getPathSafe(hudLayout);
    if (hudRef && hudRef.hudPath === hudPath && isAlive(hudRef.playerHpWidget)) {
        return true;
    }

    // Reset old HUD if any
    if (hudRef) resetNativeWidgetTransforms(hudRef);
    unmountTextOverlays();
    origBaseline = null;
    expectedTransforms = [];
    lastTransformKey = "";

    let imgOverallBg = null;
    let imgHpBg = null;
    let imgSqBg = null;
    let imgSqFlash = null;

    const leaves = [];
    try {
        if (playerHpWidget.WidgetTree && isAlive(playerHpWidget.WidgetTree.RootWidget)) {
            collectPanelLeaves(playerHpWidget.WidgetTree.RootWidget, 0, leaves);
        }
    } catch (_) {}

    for (const w of leaves) {
        const wName = (getPathSafe(w).split(".").pop() || "").toLowerCase();
        if (wName.includes("overallbg")) imgOverallBg = w;
        else if (wName.includes("hpbg")) imgHpBg = w;
        else if (wName.includes("redglow") || wName.includes("shachiflash")) imgSqFlash = w;
        else if (wName.includes("shachibarbg")) imgSqBg = w;
    }

    // NOTE: We intentionally do NOT track or transform playerHpWidget (WB_PlayerHPBar_82) itself!
    // W_FrontEndHUDLayout animates WB_PlayerHPBar_82's RenderTransform on startup and cutscenes;
    // moving only the child bar widgets keeps them immune to parent animation overrides while
    // still inheriting native HUD fade-in / fade-out opacity cleanly.
    const tracked = [
        playerHpWidget.AnimHPBar_1,
        playerHpWidget.AnimBreakmeterBar,
        imgOverallBg,
        imgHpBg,
        imgSqBg,
        imgSqFlash,
    ];
    const origTransforms = [];
    for (const w of tracked) {
        if (isAlive(w)) {
            origTransforms.push({ widget: w, snap: snapshotWidgetTransform(w) });
        }
    }

    hudRef = {
        hudLayout,
        hudPath,
        playerHpWidget,
        animHp: playerHpWidget.AnimHPBar_1,
        animSq: playerHpWidget.AnimBreakmeterBar,
        imgOverallBg,
        imgHpBg,
        imgSqBg,
        imgSqFlash,
        fx1: playerHpWidget.NS_UI_ShaChiBar_Full_001,
        fx2: playerHpWidget.NS_UI_ShaChiBar_Full_002,
        origTransforms,
    };

    ensureTextOverlays(hudLayout);
    // Re-sync with PBZModsMenu in case PBZModsMenu initialized after this mod at startup
    syncFromModsMenu();
    readSettings();

    if (diagLoggedPath !== hudPath) {
        diagLoggedPath = hudPath;
        log("Attached to native WB_PlayerHPBar_82: animHp=" + isAlive(hudRef.animHp) +
            ", animSq=" + isAlive(hudRef.animSq) +
            ", overallBg=" + isAlive(imgOverallBg) +
            ", hpBg=" + isAlive(imgHpBg) +
            ", sqBg=" + isAlive(imgSqBg) +
            ", sqFlash=" + isAlive(imgSqFlash));
        flushLog();
    }
    return true;
}

function captureOriginalBaseline(pc) {
    if (!hudRef || !isAlive(pc)) return false;
    if (origBaseline) return true;

    // Ensure original child transforms while measuring baseline coordinates
    resetNativeWidgetTransforms(hudRef);

    const wRect = getWidgetViewportRect(pc, hudRef.playerHpWidget);
    const sqRect = getWidgetViewportRect(pc, hudRef.animSq);
    const hpRect = getWidgetViewportRect(pc, hudRef.animHp);

    // Require BOTH animSq and animHp to have valid laid-out geometry before locking baseline
    // (avoids falling back hpX to wRect.x on the first frame after loading a save).
    if (!wRect || !sqRect || !hpRect) return false;
    if (sqRect.w < 4 || hpRect.w < 4) return false;

    // Subtract any live parent WB_PlayerHPBar_82 slide-in animation translation so baseline is exact
    let parentTx = 0;
    let parentTy = 0;
    try {
        const prt = hudRef.playerHpWidget.RenderTransform;
        if (prt && prt.Translation) {
            if (Number.isFinite(prt.Translation.X)) parentTx = prt.Translation.X;
            if (Number.isFinite(prt.Translation.Y)) parentTy = prt.Translation.Y;
        }
    } catch (_) {}

    origBaseline = {
        hpWidgetX: wRect.x - parentTx,
        hpWidgetY: wRect.y - parentTy,
        sqX: sqRect.x - parentTx,
        sqY: sqRect.y - parentTy,
        sqH: sqRect.h > 4 ? sqRect.h : 12,
        hpX: hpRect.x - parentTx,
        hpY: hpRect.y - parentTy,
        hpH: hpRect.h > 4 ? hpRect.h : 16,
    };

    log("Captured native baseline: sq=(" + Math.round(origBaseline.sqX) + "," + Math.round(origBaseline.sqY) +
        ",h=" + Math.round(origBaseline.sqH) + "), hp=(" + Math.round(origBaseline.hpX) + "," + Math.round(origBaseline.hpY) +
        ",h=" + Math.round(origBaseline.hpH) + ")");
    flushLog();
    return true;
}

function formatBarText(cur, max) {
    if (config.textMode === "none") return "";
    const c = Math.max(0, Math.round(cur));
    const m = Math.max(1, Math.round(max));
    const pct = Math.round(clamp01(cur / max) * 100);
    if (config.textMode === "percent") return pct + "%";
    if (config.textMode === "both") return c + " / " + m + " (" + pct + "%)";
    return c + " / " + m;
}

function hideTextOverlays() {
    if (!textMount) return;
    try {
        if (isAlive(textMount.sqBox)) textMount.sqBox.SetVisibility(UE.ESlateVisibility.Collapsed);
        if (isAlive(textMount.hpBox)) textMount.hpBox.SetVisibility(UE.ESlateVisibility.Collapsed);
    } catch (_) {}
}

function updateTextOnly() {
    if (!textMount) return;
    const hideAll = stopped || !config.enabled || config.textMode === "none" ||
                    stateDead || stateMenuOpen || statePaused || stateUiSuppressed;
    if (hideAll) {
        hideTextOverlays();
        return;
    }

    const isBroken = stateBroken || stateNoShachi;

    // Sha-Qi centered text
    if (config.centerShaQiBar && isAlive(textMount.sqBox) && isAlive(textMount.sqText)) {
        const txt = formatBarText(stateShachi, stateShachiMax);
        try {
            textMount.sqBox.SetVisibility(UE.ESlateVisibility.HitTestInvisible);
            if (txt !== lastSqText) {
                textMount.sqText.SetText(toFText(txt));
                lastSqText = txt;
            }
            if (lastBrokenVisual !== isBroken) {
                textMount.sqText.SetColorAndOpacity(makeSlateColor(isBroken ? COLOR_TEXT_BROKEN : COLOR_TEXT_NORMAL));
                lastBrokenVisual = isBroken;
            }
            if (!textShownLogged) {
                textShownLogged = true;
                log("Text overlay active: mode=" + config.textMode + ", sq=\"" + txt + "\"");
                flushLog();
            }
        } catch (_) {}
    } else if (isAlive(textMount.sqBox)) {
        try { textMount.sqBox.SetVisibility(UE.ESlateVisibility.Collapsed); } catch (_) {}
    }

    // HP centered text
    if (config.centerHpBar && isAlive(textMount.hpBox) && isAlive(textMount.hpText)) {
        const txt = formatBarText(stateHp, stateHpMax);
        try {
            textMount.hpBox.SetVisibility(UE.ESlateVisibility.HitTestInvisible);
            if (txt !== lastHpText) {
                textMount.hpText.SetText(toFText(txt));
                lastHpText = txt;
            }
        } catch (_) {}
    } else if (isAlive(textMount.hpBox)) {
        try { textMount.hpBox.SetVisibility(UE.ESlateVisibility.Collapsed); } catch (_) {}
    }
}

function applyExpectedToGroup(widgets, dx, dy, scale, pivot) {
    for (const w of widgets) {
        if (!isAlive(w)) continue;
        const s = getOrigSnap(hudRef, w);
        const tx = s.tx + dx;
        const ty = s.ty + dy;
        const sx = s.sx * scale;
        const sy = s.sy * scale;
        expectedTransforms.push({ widget: w, tx, ty, sx, sy, px: pivot.X, py: pivot.Y });
        try {
            w.SetRenderTransformPivot(pivot);
            w.SetRenderScale(new UE.Vector2D(sx, sy));
            w.SetRenderTranslation(new UE.Vector2D(tx, ty));
        } catch (_) {}
    }
}

function applyAuxVisibility() {
    if (!hudRef) return;
    if (config.hideSplitShadow && isAlive(hudRef.imgOverallBg)) {
        try { hudRef.imgOverallBg.SetRenderOpacity(0); } catch (_) {}
    }
    if (config.centerShaQiBar) {
        if (isAlive(hudRef.fx1)) { try { hudRef.fx1.SetRenderOpacity(0); } catch (_) {} }
        if (isAlive(hudRef.fx2)) { try { hudRef.fx2.SetRenderOpacity(0); } catch (_) {} }
    }
}

function hasTransformDrifted() {
    if (!hudRef || expectedTransforms.length === 0) return false;
    for (const exp of expectedTransforms) {
        if (!isAlive(exp.widget)) return true;
        try {
            const rt = exp.widget.RenderTransform;
            if (!rt || !rt.Translation || !rt.Scale) return true;
            if (Math.abs(rt.Translation.X - exp.tx) > 1.5 ||
                Math.abs(rt.Translation.Y - exp.ty) > 1.5 ||
                Math.abs(rt.Scale.X - exp.sx) > 0.02 ||
                Math.abs(rt.Scale.Y - exp.sy) > 0.02) {
                return true;
            }
        } catch (_) {
            return true;
        }
    }
    if (config.hideSplitShadow && isAlive(hudRef.imgOverallBg)) {
        try {
            if (hudRef.imgOverallBg.GetRenderOpacity() > 0.05) return true;
        } catch (_) {}
    }
    if (config.centerShaQiBar) {
        try {
            if (isAlive(hudRef.fx1) && hudRef.fx1.GetRenderOpacity() > 0.05) return true;
            if (isAlive(hudRef.fx2) && hudRef.fx2.GetRenderOpacity() > 0.05) return true;
        } catch (_) {}
    }
    return false;
}

function reapplyExpectedTransforms() {
    for (const exp of expectedTransforms) {
        if (!isAlive(exp.widget)) continue;
        try {
            exp.widget.SetRenderTransformPivot(new UE.Vector2D(exp.px, exp.py));
            exp.widget.SetRenderScale(new UE.Vector2D(exp.sx, exp.sy));
            exp.widget.SetRenderTranslation(new UE.Vector2D(exp.tx, exp.ty));
        } catch (_) {}
    }
    applyAuxVisibility();
}

function isPlayerInCombat() {
    try {
        const TH = getTsHelper();
        if (TH && typeof TH.isInCombat === "function" && isAlive(cachedPawn)) {
            return !!TH.isInCombat(cachedPawn);
        }
    } catch (_) {}
    try {
        if (isAlive(cachedPawn)) {
            const asc = UE.AbilitySystemBlueprintLibrary.GetAbilitySystemComponent(cachedPawn);
            if (isAlive(asc)) {
                return !!asc.HasMatchingGameplayTag(constructTag("CharacterState.InCombat"));
            }
        }
    } catch (_) {}
    return false;
}

function restoreAutoHideIfNeeded() {
    if (!hudForcedVisible) return;
    // Wait until the player has actually closed the Mods Menu / unpaused before firing native hide
    if (stateMenuOpen || statePaused || stateUiSuppressed) return;
    if (!hudRef || !isAlive(hudRef.hudLayout)) return;
    hudForcedVisible = false;
    if (isPlayerInCombat()) return;
    try {
        const layout = hudRef.hudLayout;
        // First try native "Need To Show" -> "Force To Hide" so BP's internal hidden flag stays in sync;
        // also trigger hudhide animation directly if playerhud is still visible.
        if (typeof layout["Need To Show"] === "function") {
            try { layout["Need To Show"](); } catch (_) {}
        }
        if (typeof layout["Force To Hide"] === "function") {
            try { layout["Force To Hide"](); } catch (_) {}
        }
        if (layout.hudhide && typeof layout.PlayAnimation === "function") {
            try { layout.PlayAnimation(layout.hudhide, 0, 1, 0, 1.0); } catch (_) {}
        } else if (isAlive(layout.playerhud)) {
            try { layout.playerhud.SetRenderOpacity(0); } catch (_) {}
        }
    } catch (_) {}
}

function keepPlayerHudVisibleIfEnabled() {
    if (!config.enabled || !config.alwaysShowHud) {
        restoreAutoHideIfNeeded();
        return;
    }
    if (stateUiSuppressed || stateMenuOpen || statePaused || stateDead) return;
    if (!hudRef || !isAlive(hudRef.hudLayout)) return;
    try {
        const layout = hudRef.hudLayout;
        if (layout.hudhide && typeof layout.IsAnimationPlaying === "function" && layout.IsAnimationPlaying(layout.hudhide)) {
            if (typeof layout.StopAnimation === "function") {
                layout.StopAnimation(layout.hudhide);
                hudForcedVisible = true;
            }
        }
        const group = layout.playerhud;
        if (isAlive(group)) {
            if (typeof group.GetRenderOpacity === "function" && group.GetRenderOpacity() < 0.99) {
                group.SetRenderOpacity(1.0);
                hudForcedVisible = true;
            }
            if (typeof group.IsVisible === "function" && !group.IsVisible()) {
                group.SetVisibility(UE.ESlateVisibility.SelfHitTestInvisible);
                hudForcedVisible = true;
            }
        }
        if (isAlive(hudRef.playerHpWidget)) {
            if (typeof hudRef.playerHpWidget.GetRenderOpacity === "function" && hudRef.playerHpWidget.GetRenderOpacity() < 0.99) {
                hudRef.playerHpWidget.SetRenderOpacity(1.0);
                hudForcedVisible = true;
            }
            if (typeof hudRef.playerHpWidget.IsVisible === "function" && !hudRef.playerHpWidget.IsVisible()) {
                hudRef.playerHpWidget.SetVisibility(UE.ESlateVisibility.SelfHitTestInvisible);
                hudForcedVisible = true;
            }
        }
    } catch (_) {}
}

function applyRelocationAndText() {
    if (!hudRef || !isAlive(hudRef.playerHpWidget) || !isAlive(cachedPC)) return;

    if (!config.enabled || (!config.centerShaQiBar && !config.centerHpBar)) {
        resetNativeWidgetTransforms(hudRef);
        expectedTransforms = [];
        hideTextOverlays();
        lastTransformKey = "disabled";
        keepPlayerHudVisibleIfEnabled();
        return;
    }

    if (!captureOriginalBaseline(cachedPC)) return;

    const vp = getViewportSize(cachedPC);
    lastVpW = vp.w;
    lastVpH = vp.h;

    const scale = clamp(config.barScale, 0.70, 1.60);
    const sqW = getNativeBarVisibleWidth(hudRef.animSq, 300);
    const hpW = getNativeBarVisibleWidth(hudRef.animHp, 420);

    const tKey = [
        config.centerShaQiBar ? 1 : 0,
        config.centerHpBar ? 1 : 0,
        config.hideSplitShadow ? 1 : 0,
        scale.toFixed(2),
        config.offsetX,
        config.offsetY,
        config.fontSize,
        Math.round(vp.w),
        Math.round(vp.h),
        Math.round(sqW),
        Math.round(hpW),
    ].join("|");

    if (tKey !== lastTransformKey) {
        lastTransformKey = tKey;
        resetNativeWidgetTransforms(hudRef);
        expectedTransforms = [];

        const pivot = new UE.Vector2D(0.0, 0.5);

        let sqPosX = config.offsetX;
        let sqPosY = -config.offsetY;
        let hpPosX = config.offsetX;
        let hpPosY = -(config.offsetY + Math.round(14 * scale));

        if (config.centerShaQiBar && config.centerHpBar) {
            // Move BOTH native bar child groups directly (NOT WB_PlayerHPBar_82 itself!).
            // This keeps both bars 100% left-aligned with authentic scaled spacing while staying
            // completely immune to W_FrontEndHUDLayout startup/cutscene animations on WB_PlayerHPBar_82.
            const refW = Math.max(hpW, sqW) * scale;
            const targetLeftX = vp.w * 0.5 - refW * 0.5 + config.offsetX;
            const targetSqCenterY = vp.h - config.offsetY;
            const nativeGapY = Math.max(8, (origBaseline.sqY + origBaseline.sqH * 0.5) - (origBaseline.hpY + origBaseline.hpH * 0.5));
            const targetHpCenterY = targetSqCenterY - nativeGapY * scale;
            const hpRelLeftX = (origBaseline.hpX - origBaseline.sqX) * scale;

            const sqDx = targetLeftX - origBaseline.sqX;
            const sqDy = targetSqCenterY - (origBaseline.sqY + origBaseline.sqH * 0.5);
            applyExpectedToGroup([hudRef.imgSqBg, hudRef.imgSqFlash, hudRef.animSq], sqDx, sqDy, scale, pivot);

            const hpDx = (targetLeftX + hpRelLeftX) - origBaseline.hpX;
            const hpDy = targetHpCenterY - (origBaseline.hpY + origBaseline.hpH * 0.5);
            applyExpectedToGroup([hudRef.imgHpBg, hudRef.animHp], hpDx, hpDy, scale, pivot);

            applyAuxVisibility();

            sqPosX = config.offsetX - refW * 0.5 + (sqW * scale) * 0.5;
            sqPosY = -config.offsetY;
            hpPosX = config.offsetX - refW * 0.5 + hpRelLeftX + (hpW * scale) * 0.5;
            hpPosY = -(config.offsetY + Math.round(nativeGapY * scale));
        } else if (config.centerShaQiBar) {
            // Move ONLY the native Sha-Qi bar group (AnimBreakmeterBar + image_shachibarbg + image_shachibarredglow)!
            // CRITICAL: multiply each widget's ORIGINAL RenderTransform.Scale (e.g. image_shachibarbg uses Scale.X ~16 to stretch its 32x32 brush!)
            const targetLeftX = vp.w * 0.5 - (sqW * scale) * 0.5 + config.offsetX;
            const targetCenterY = vp.h - config.offsetY;

            const dx = targetLeftX - origBaseline.sqX;
            const dy = targetCenterY - (origBaseline.sqY + origBaseline.sqH * 0.5);

            applyExpectedToGroup([hudRef.imgSqBg, hudRef.imgSqFlash, hudRef.animSq], dx, dy, scale, pivot);
            applyAuxVisibility();

            sqPosX = config.offsetX;
            sqPosY = -config.offsetY;
        } else if (config.centerHpBar) {
            // Move ONLY the native HP bar group (AnimHPBar_1 + image_hpbg)
            const targetLeftX = vp.w * 0.5 - (hpW * scale) * 0.5 + config.offsetX;
            const targetCenterY = vp.h - config.offsetY;

            const dx = targetLeftX - origBaseline.hpX;
            const dy = targetCenterY - (origBaseline.hpY + origBaseline.hpH * 0.5);

            applyExpectedToGroup([hudRef.imgHpBg, hudRef.animHp], dx, dy, scale, pivot);
            applyAuxVisibility();

            hpPosX = config.offsetX;
            hpPosY = -config.offsetY;
        }

        // Place optional text labels centered inside the relocated native bar(s) using bottom-center (0.5, 1.0) anchor
        if (textMount) {
            try {
                if (isAlive(textMount.sqText) && isAlive(textMount.sqSlot)) {
                    applyTextFont(textMount.sqText, config.fontSize);
                    textMount.sqSlot.SetPosition(new UE.Vector2D(sqPosX, sqPosY));
                }
                if (isAlive(textMount.hpText) && isAlive(textMount.hpSlot)) {
                    applyTextFont(textMount.hpText, config.fontSize);
                    textMount.hpSlot.SetPosition(new UE.Vector2D(hpPosX, hpPosY));
                }
            } catch (_) {}
        }
    } else if (hasTransformDrifted()) {
        // Recover seamlessly if a cutscene or game animation reset a widget's RenderTransform or opacity
        reapplyExpectedTransforms();
        driftFixCount++;
        if (driftFixCount <= 5) {
            log("Recovered native bar transform after external reset (#" + driftFixCount + ")");
            flushLog();
        }
    }

    keepPlayerHudVisibleIfEnabled();
    updateTextOnly();
}

// ============================================================================
// Adaptive Low-Frequency Watchdog — Fast Startup Attach + Cutscene Drift Guard
// ============================================================================

function scheduleNextWatchdog() {
    if (stopped) return;
    if (watchdogTimer !== undefined) {
        clearTimeout(watchdogTimer);
        watchdogTimer = undefined;
    }
    const needsFastAttach = !hudRef || !isAlive(hudRef.playerHpWidget) || !origBaseline || stateUiSuppressed;
    const delay = needsFastAttach ? WATCHDOG_FAST_MS : WATCHDOG_IDLE_MS;
    watchdogTimer = setTimeout(() => {
        watchdogTimer = undefined;
        if (stopped) return;
        try { watchdogTick(); } catch (_) {}
        scheduleNextWatchdog();
    }, delay);
}

function watchdogTick() {
    if (stopped) return;

    const gi = getGameInstance();
    if (!isAlive(gi)) {
        cachedPC = null;
        cachedPawn = null;
        hideTextOverlays();
        return;
    }

    let pc = null;
    try { pc = UE.GameplayStatics.GetPlayerController(gi, 0); } catch (_) {}
    if (!isAlive(pc)) {
        cachedPC = null;
        cachedPawn = null;
        hideTextOverlays();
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
        hideTextOverlays();
        return;
    }
    cachedPawn = pawn;

    bindUIListeners(pc);
    bindPawnListeners(pawn);
    discoverNativeHud(pawn);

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
            if (!hudRef || !isAlive(hudRef.hudLayout)) {
                suppressed = true;
            } else if ((typeof hudRef.hudLayout.IsActivated === "function" && !hudRef.hudLayout.IsActivated()) ||
                       (typeof hudRef.hudLayout.IsVisible === "function" && !hudRef.hudLayout.IsVisible())) {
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

    try {
        if (UE.GameplayStatics && typeof UE.GameplayStatics.IsGamePaused === "function") {
            statePaused = !!UE.GameplayStatics.IsGamePaused(pc);
        }
        if (isAlive(cachedRouterBase)) {
            stateMenuOpen = cachedRouterBase.GetActiveInputMode() === UE.ECommonInputMode.Menu;
        }
    } catch (_) {}

    const wasSuppressed = stateUiSuppressed;
    stateUiSuppressed = suppressed;

    // Re-check viewport size in case user resized window
    const vp = getViewportSize(pc);
    if (Math.abs(vp.w - lastVpW) > 1 || Math.abs(vp.h - lastVpH) > 1) {
        origBaseline = null;
        expectedTransforms = [];
        lastTransformKey = "";
    }

    applyRelocationAndText();

    // When returning from a cutscene or hidden-UI state, also schedule a 150ms follow-up check
    if (wasSuppressed && !suppressed) {
        scheduleFollowUpCheck();
    }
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
    let changed = false;
    const setField = (field, nextVal) => {
        if (config[field] !== nextVal) {
            config[field] = nextVal;
            changed = true;
        }
    };
    switch (key) {
        case "enabled":
            setField("enabled", parseBool(rawValue, defaults.enabled));
            break;
        case "centerShaQiBar":
        case "showShaQiBar":
            setField("centerShaQiBar", parseBool(rawValue, defaults.centerShaQiBar));
            break;
        case "centerHpBar":
        case "showHpBar":
            setField("centerHpBar", parseBool(rawValue, defaults.centerHpBar));
            break;
        case "hideSplitShadow":
            setField("hideSplitShadow", parseBool(rawValue, defaults.hideSplitShadow));
            break;
        case "alwaysShowHud":
            setField("alwaysShowHud", parseBool(rawValue, defaults.alwaysShowHud));
            break;
        case "textMode": {
            const s = String(rawValue || "").trim().toLowerCase();
            if (s === "value" || s === "percent" || s === "both" || s === "none") {
                if (config.textMode !== s) {
                    config.textMode = s;
                    lastSqText = "";
                    lastHpText = "";
                    changed = true;
                }
            }
            break;
        }
        case "barScale":
            setField("barScale", Number(parseNum(rawValue, 0.70, 1.60, defaults.barScale).toFixed(2)));
            break;
        case "offsetX":
            setField("offsetX", Math.round(parseNum(rawValue, -600, 600, defaults.offsetX)));
            break;
        case "offsetY":
            setField("offsetY", Math.round(parseNum(rawValue, 20, 500, defaults.offsetY)));
            break;
        case "fontSize":
            setField("fontSize", Math.round(parseNum(rawValue, 8, 18, defaults.fontSize)));
            break;
        default:
            return;
    }
    if (!changed) return;
    lastTransformKey = "";
    applyRelocationAndText();
}

function syncFromModsMenu() {
    try {
        const menu = globalThis.PBZModsMenu;
        if (!menu) return false;
        if (typeof menu.settingsPath === "function") {
            const mp = menu.settingsPath(MOD_ID);
            if (mp && typeof mp === "string" && mp !== settingsPath) {
                settingsPath = mp;
                lastSettingsText = "";
                log("Synced settingsPath from PBZModsMenu: " + settingsPath);
            }
        }
        if (typeof menu.values === "function") {
            const vals = menu.values(MOD_ID);
            if (vals && typeof vals === "object") {
                let changed = false;
                for (const k of Object.keys(vals)) {
                    const prev = config[k];
                    applySetting(k, vals[k]);
                    if (config[k] !== prev) changed = true;
                }
                if (changed) {
                    log("Synced settings from PBZModsMenu.values(): shaqi=" + config.centerShaQiBar + ", hp=" + config.centerHpBar);
                    flushLog();
                }
                return true;
            }
        }
    } catch (_) {}
    return false;
}

function readSettings() {
    if (!UE.KismetSystemLibrary || !UE.BlueprintPathsLibrary || !UE.EasyCsv) return;
    try {
        const menu = globalThis.PBZModsMenu;
        if (menu && typeof menu.settingsPath === "function") {
            const mp = menu.settingsPath(MOD_ID);
            if (mp && typeof mp === "string") settingsPath = mp;
        }
    } catch (_) {}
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
                "; PBZCenterBars settings. Managed by PBZModsMenu.",
                "enabled=" + (defaults.enabled ? "On" : "Off"),
                "centerShaQiBar=" + (defaults.centerShaQiBar ? "On" : "Off"),
                "centerHpBar=" + (defaults.centerHpBar ? "On" : "Off"),
                "hideSplitShadow=" + (defaults.hideSplitShadow ? "On" : "Off"),
                "alwaysShowHud=" + (defaults.alwaysShowHud ? "On" : "Off"),
                "textMode=" + defaults.textMode,
                "barScale=" + String(defaults.barScale),
                "offsetX=" + String(defaults.offsetX),
                "offsetY=" + String(defaults.offsetY),
                "fontSize=" + String(defaults.fontSize),
            ];
            const content = lines.join("\r\n") + "\r\n";
            lastSettingsText = content;
            UE.EasyCsv.SaveStringToFileWithFullPath(content, settingsPath);
        }
        return;
    }

    const out = puerts.$ref("");
    if (!UE.EasyCsv.LoadStringFromLocalFile(settingsPath, out)) return;
    const text = String(puerts.$unref(out)).replace(/^\uFEFF/, "");
    if (text === lastSettingsText) return;
    lastSettingsText = text;

    // Collect key/value pairs first so legacy aliases (showHpBar/showShaQiBar)
    // NEVER overwrite explicit centerHpBar/centerShaQiBar keys regardless of line order.
    const parsed = {};
    for (const line of text.split(/\r?\n/)) {
        const m = /^\s*([A-Za-z0-9_]+)\s*=\s*([^;#]*?)(?:\s*[;#].*)?$/.exec(line);
        if (m) parsed[m[1]] = m[2];
    }
    const keys = Object.keys(parsed);
    for (const k of keys) {
        if (k === "showHpBar" && Object.prototype.hasOwnProperty.call(parsed, "centerHpBar")) continue;
        if (k === "showShaQiBar" && Object.prototype.hasOwnProperty.call(parsed, "centerShaQiBar")) continue;
        applySetting(k, parsed[k]);
    }
}

function registerMenu() {
    const label = (en, zh) => ({ en, "zh-Hans": zh, "zh-Hant": zh });
    const entry = {
        id: MOD_ID,
        title: label("Centered Native Sha-Qi & HP Bars", "原版杀气条与血条居中"),
        description: label(
            "Directly relocates PBZ's actual native Sha-Qi bar (and optionally native HP bar) to the bottom-center of the screen — 100% original game art, frames, red guard-break animation, optional value/percentage text, and literal zero FPS impact.",
            "直接将游戏原版杀气条（支持同时将原版血条）完整移动至屏幕底部居中！100% 原汁原味游戏原版外框、质感与破防变红特效，无重绘、无重复残影、无每帧循环，真正零帧数开销。"
        ),
        version: VERSION,
        file: SETTINGS_FILE,
        settings: [
            {
                key: "enabled",
                type: "toggle",
                label: label("Enable Mod", "启用原版条居中"),
                default: defaults.enabled,
                help: label("Master toggle. Turning Off restores the vanilla bottom-left layout instantly.", "总开关：关闭后立即无损还原左下角原版布局。"),
            },
            {
                key: "centerShaQiBar",
                type: "toggle",
                label: label("Center Native Sha-Qi Bar", "居中原版杀气条"),
                default: defaults.centerShaQiBar,
                help: label("Moves the actual native Sha-Qi bar, frame, and red break flash to bottom-center.", "将游戏原版杀气条及其原版斜切外框、破防红光一并移至屏幕底部居中。"),
            },
            {
                key: "centerHpBar",
                type: "toggle",
                label: label("Center Native HP Bar Too", "同时居中原版血条"),
                default: defaults.centerHpBar,
                help: label("Moves the entire native HP + Sha-Qi bar unit together to bottom-center.", "开启后将原版血条与杀气条作为完整原版整体一并移至屏幕底部居中。"),
            },
            {
                key: "hideSplitShadow",
                type: "toggle",
                label: label("Hide Left Vertical Backdrop Cap", "隐藏左侧竖块/阴影背板"),
                default: defaults.hideSplitShadow,
                help: label("Hides the shared dark backdrop (image_overallbg) that normally tucks behind the medicine icon, removing any black vertical stub on the left.", "隐藏原本藏在药瓶图标后方的公用底板（image_overallbg），消除条左侧多出的黑色竖块和左下角残留灰影。"),
            },
            {
                key: "alwaysShowHud",
                type: "toggle",
                label: label("Always Show HUD (Out of Combat)", "脱战常驻显示 HUD"),
                default: defaults.alwaysShowHud,
                help: label("Prevents the player HUD (HP, Sha-Qi, weapon, medicine, buffs) from auto-hiding outside combat. Still hides cleanly during cutscenes and menus.", "开启后非战斗状态也会常驻显示角色 HUD（血条、杀气条、武器、药瓶与状态栏），过场动画和打开菜单时仍会自动隐藏。"),
            },
            {
                key: "textMode",
                type: "choice",
                label: label("Number Display (Optional)", "数值显示（可选）"),
                default: defaults.textMode,
                options: [
                    { value: "none", label: label("Hidden (Default)", "不展示（默认）") },
                    { value: "value", label: label("Current / Max (800 / 800)", "数值（如 800 / 800）") },
                    { value: "percent", label: label("Percentage (100%)", "百分比（如 100%）") },
                    { value: "both", label: label("Value + Percent", "数值 + 百分比") },
                ],
                help: label("Optional value or percentage overlay centered inside the native bar (Hidden by default).", "默认关闭保持纯原版观感；需要时可随时切换显示具体数值或百分比。"),
            },
            {
                key: "barScale",
                type: "number",
                label: label("Bar Scale", "原版条缩放倍率"),
                min: 0.70,
                max: 1.60,
                step: 0.05,
                default: defaults.barScale,
                help: label("Scales the relocated native bar cleanly (1.0 = vanilla size).", "等比缩放居中后的原版条尺寸（1.0 为原版大小）。"),
            },
            {
                key: "offsetX",
                type: "number",
                label: label("Horizontal Offset (px)", "水平偏移 (px)"),
                min: -600,
                max: 600,
                step: 10,
                default: defaults.offsetX,
                help: label("Horizontal offset from screen center (0 = exact center).", "相对屏幕水平中心的偏移（0 = 绝对居中）。"),
            },
            {
                key: "offsetY",
                type: "number",
                label: label("Height From Bottom (px)", "距屏幕底部高度 (px)"),
                min: 20,
                max: 500,
                step: 5,
                default: defaults.offsetY,
                help: label("Vertical distance from the bottom edge of the screen.", "距离屏幕最底部的高度（数值越大越靠上）。"),
            },
            {
                key: "fontSize",
                type: "number",
                label: label("Text Font Size", "数值字体大小"),
                min: 8,
                max: 18,
                step: 1,
                default: defaults.fontSize,
                help: label("Font size of the centered value / percentage text.", "条内居中数值或百分比的字号大小。"),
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
    if (watchdogTimer !== undefined) {
        clearTimeout(watchdogTimer);
        watchdogTimer = undefined;
    }
    if (followUpTimer !== undefined) {
        clearTimeout(followUpTimer);
        followUpTimer = undefined;
    }
    if (settingsTimer !== undefined) {
        clearInterval(settingsTimer);
        settingsTimer = undefined;
    }
    unbindPawnListeners();
    unbindUIListeners();
    if (hudRef) {
        resetNativeWidgetTransforms(hudRef);
        hudRef = null;
    }
    expectedTransforms = [];
    unmountTextOverlays();
    origBaseline = null;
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
    registerMenu();
    syncFromModsMenu();
    readSettings();
    watchdogTick();
    scheduleNextWatchdog();
    settingsTimer = setInterval(() => {
        if (!stopped) {
            try {
                syncFromModsMenu();
                readSettings();
            } catch (_) {}
        }
    }, SETTINGS_POLL_MS);
    exports.ready = true;
    log(
        "=== " + MOD_ID + " ready (100% native relocation, shaqi=" + config.centerShaQiBar +
        ", hp=" + config.centerHpBar +
        ", text=" + config.textMode +
        ", path=" + settingsPath + ") ==="
    );
    flushLog();
} catch (e) {
    log("Startup failed: " + String(e));
    flushLog();
    stop();
    throw e;
}
