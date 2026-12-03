"use strict";

// PBZWeatherControl v1.0.0
// Full-map Weather & Lighting Control Mod for Phantom Blade Zero
// Compatible with PBZModsMenu (live switching, per-map snapshot & restore)

const UE = require("ue");
const puerts = require("puerts");

const MOD_ID = "PBZWeatherControl";
const VERSION = "1.2.0";
const SETTINGS_FILE = MOD_ID + ".txt";
const LOG_FILE = MOD_ID + ".log";

const UDW_CLASS_PATH = "/Weather/UltraDynamicSky/Blueprints/Ultra_Dynamic_Weather.Ultra_Dynamic_Weather_C";
const UDW_CHILD_CLASS_PATH = "/Weather/OurWeather/Blueprints/Ultra_Dynamic_Weather_Child.Ultra_Dynamic_Weather_Child_C";
const UDS_CLASS_PATH = "/Weather/UltraDynamicSky/Blueprints/Ultra_Dynamic_Sky.Ultra_Dynamic_Sky_C";
const UDS_CHILD_CLASS_PATH = "/Weather/OurWeather/Blueprints/Ultra_Dynamic_Sky_Child.Ultra_Dynamic_Sky_Child_C";
const UDS_FUNCS_PATH = "/Weather/UltraDynamicSky/Blueprints/Functions/UltraDynamicSky_Functions.UltraDynamicSky_Functions_C";
const UDW_FUNCS_PATH = "/Weather/UltraDynamicSky/Blueprints/Functions/UltraDynamicWeather_Functions.UltraDynamicWeather_Functions_C";
const WEATHER_UTIL_PATH = "/Weather/OurWeather/Blueprints/BPF_WeatherUtilities.BPF_WeatherUtilities_C";

const PRESET_BASE = "/Weather/UltraDynamicSky/Blueprints/Weather_Effects/Weather_Presets/";

// Wwise audio assets for stopping/restoring persistent rain ambience
const WWISE_RTPC_RAIN = "/Game/Wwise/Game_Parameters/Amb/Weather/Rain.Rain";
const WWISE_RTPC_RAIN_PLAYING = "/Game/Wwise/Game_Parameters/Amb/Weather/Rain_Playing.Rain_Playing";
const WWISE_RTPC_AMB_VOL = "/Game/Wwise/Game_Parameters/Amb/Weather/Amb_Weather_Volume.Amb_Weather_Volume";
const WWISE_STATE_RAIN_NONE = "/Game/Wwise/States/Amb/Weather_Rain/Weather_Rain-None.Weather_Rain-None";
const WWISE_STATE_RAIN_OUTSIDE = "/Game/Wwise/States/Amb/Weather_Rain/Weather_Rain-Outside.Weather_Rain-Outside";
const WWISE_EVENT_RAIN_STOP = "/Game/Wwise/Events/Stop/Amb/Weather/SFX_AMB_Weathe_Rain_Loop_Stop.SFX_AMB_Weathe_Rain_Loop_Stop";

// Built-in UDS_Weather_Settings presets + fallback manual override profiles
const WEATHER_PRESETS = {
    Clear_Skies:       { asset: "Clear_Skies",       rain: 0.0, snow: 0.0, dust: 0.0, cloud: 0.15, fog: 0.0,  wind: 0.4, wet: 0.0, matSnow: 0.0,  matDust: 0.0,  dry: true  },
    Partly_Cloudy:     { asset: "Partly_Cloudy",     rain: 0.0, snow: 0.0, dust: 0.0, cloud: 1.0,  fog: 0.05, wind: 0.7, wet: 0.0, matSnow: 0.0,  matDust: 0.0,  dry: true  },
    Cloudy:            { asset: "Cloudy",            rain: 0.0, snow: 0.0, dust: 0.0, cloud: 2.8,  fog: 0.15, wind: 1.0, wet: 0.0, matSnow: 0.0,  matDust: 0.0,  dry: true  },
    Overcast:          { asset: "Overcast",          rain: 0.0, snow: 0.0, dust: 0.0, cloud: 4.8,  fog: 0.35, wind: 1.2, wet: 0.1, matSnow: 0.0,  matDust: 0.0,  dry: true  },
    Foggy:             { asset: "Foggy",             rain: 0.0, snow: 0.0, dust: 0.0, cloud: 3.0,  fog: 1.2,  wind: 0.4, wet: 0.2, matSnow: 0.0,  matDust: 0.0,  dry: true  },
    Rain_Light:        { asset: "Rain_Light",        rain: 1.0, snow: 0.0, dust: 0.0, cloud: 4.5,  fog: 0.4,  wind: 1.5, wet: 0.5, matSnow: 0.0,  matDust: 0.0,  dry: false },
    Rain:              { asset: "Rain",              rain: 2.5, snow: 0.0, dust: 0.0, cloud: 5.5,  fog: 0.7,  wind: 2.5, wet: 0.8, matSnow: 0.0,  matDust: 0.0,  dry: false },
    Rain_Thunderstorm: { asset: "Rain_Thunderstorm", rain: 4.5, snow: 0.0, dust: 0.0, cloud: 7.0,  fog: 1.0,  wind: 4.0, wet: 1.0, matSnow: 0.0,  matDust: 0.0,  dry: false },
    Snow_Light:        { asset: "Snow_Light",        rain: 0.0, snow: 1.5, dust: 0.0, cloud: 4.0,  fog: 0.35, wind: 1.0, wet: 0.0, matSnow: 0.45, matDust: 0.0,  dry: true  },
    Snow:              { asset: "Snow",              rain: 0.0, snow: 3.0, dust: 0.0, cloud: 5.5,  fog: 0.6,  wind: 2.0, wet: 0.0, matSnow: 0.8,  matDust: 0.0,  dry: true  },
    Snow_Blizzard:     { asset: "Snow_Blizzard",     rain: 0.0, snow: 5.0, dust: 0.0, cloud: 7.0,  fog: 1.1,  wind: 4.5, wet: 0.0, matSnow: 1.0,  matDust: 0.0,  dry: true  },
    Sand_Dust_Calm:    { asset: "Sand_Dust_Calm",    rain: 0.0, snow: 0.0, dust: 1.5, cloud: 1.5,  fog: 0.5,  wind: 2.0, wet: 0.0, matSnow: 0.0,  matDust: 0.4,  dry: true  },
    Sand_Dust_Storm:   { asset: "Sand_Dust_Storm",   rain: 0.0, snow: 0.0, dust: 4.5, cloud: 4.5,  fog: 1.2,  wind: 4.5, wet: 0.0, matSnow: 0.0,  matDust: 0.85, dry: true  },
};

const DEFAULT_CONFIG = {
    enabled: true,
    weatherPreset: "default",
    timePreset: "default",
    sunIntensity: 1.0,
    skyIntensity: 1.0,
    fogScale: 1.0,
    saturation: 1.0,
    dryGround: true,
    sunAngleOffset: 0,
};

let config = { ...DEFAULT_CONFIG };

// Per-map original snapshot so we can restore cleanly anytime
let currentLevelKey = "";
let currentUdw = null;
let currentUds = null;
let origUdwState = null;
let origUdsState = null;
let origGlobalWeatherProps = null;
let dripActorsHidden = false;
let hasOverridden = false;

let pollTimer = null;
let lastAppliedSig = "";
const logLines = [];

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function safeCall(fn, fb = undefined) {
    try { return fn(); } catch (_) { return fb; }
}

function isValid(o) {
    if (!o) return false;
    try { return !!UE.KismetSystemLibrary.IsValid(o); } catch (_) { return true; }
}

function getSavedDir() {
    try { return String(UE.KismetSystemLibrary.GetProjectSavedDirectory()); }
    catch (_) { return "C:/Users/baige/AppData/Local/ProjectPBZ/Saved/"; }
}

function getSettingsPath() {
    try { return String(UE.KismetSystemLibrary.GetProjectContentDirectory()) + "Paks/~mods/" + SETTINGS_FILE; }
    catch (_) { return ""; }
}

function log(msg) {
    const line = `[${new Date().toISOString()}] [${MOD_ID}] ${msg}`;
    logLines.push(line);
    if (logLines.length > 300) logLines.shift();
    console.warn(line);
    try {
        UE.EasyCsv.SaveStringToFileWithFullPath(logLines.join("\n") + "\n", getSavedDir() + LOG_FILE);
    } catch (_) {}
}

function parseBool(v, fb) {
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    const s = String(v || "").trim().toLowerCase();
    if (s === "on" || s === "true" || s === "1" || s === "yes") return true;
    if (s === "off" || s === "false" || s === "0" || s === "no") return false;
    return fb;
}

function parseNum(v, fb, min, max) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.max(min, Math.min(max, n));
}

function loadSettingsFromDisk() {
    const path = getSettingsPath();
    if (!path) return;
    if (!safeCall(() => UE.BlueprintPathsLibrary.FileExists(path), false)) return;
    const outRef = puerts.$ref("");
    if (!safeCall(() => UE.EasyCsv.LoadStringFromLocalFile(path, outRef), false)) return;
    const text = String(puerts.$unref(outRef) || "").replace(/^\uFEFF/, "");
    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.replace(/[;#].*$/, "").trim();
        if (!line) continue;
        const idx = line.indexOf("=");
        if (idx <= 0) continue;
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        applyConfigValue(k, v);
    }
}

function applyConfigValue(key, value) {
    switch (key) {
        case "enabled":
            config.enabled = parseBool(value, DEFAULT_CONFIG.enabled);
            break;
        case "weatherPreset": {
            const s = String(value || "default").trim();
            config.weatherPreset = (s === "default" || WEATHER_PRESETS[s]) ? s : "default";
            break;
        }
        case "timePreset":
            config.timePreset = String(value || "default").trim();
            break;
        case "sunIntensity":
            config.sunIntensity = parseNum(value, DEFAULT_CONFIG.sunIntensity, 0, 4);
            break;
        case "skyIntensity":
            config.skyIntensity = parseNum(value, DEFAULT_CONFIG.skyIntensity, 0, 4);
            break;
        case "fogScale":
            config.fogScale = parseNum(value, DEFAULT_CONFIG.fogScale, 0, 2);
            break;
        case "saturation":
            config.saturation = parseNum(value, DEFAULT_CONFIG.saturation, 0.2, 2);
            break;
        case "dryGround":
            config.dryGround = parseBool(value, DEFAULT_CONFIG.dryGround);
            break;
        case "sunAngleOffset":
            config.sunAngleOffset = parseNum(value, DEFAULT_CONFIG.sunAngleOffset, -180, 180);
            break;
    }
}

function getWorldContext() {
    const gi = safeCall(() => puerts.argv && puerts.argv.getByName ? puerts.argv.getByName("GameInstance") : null, null);
    if (!gi || !isValid(gi)) return null;
    const pawn = safeCall(() => UE.GameplayStatics.GetPlayerCharacter(gi, 0), null);
    if (pawn && isValid(pawn)) return pawn;
    const pc = safeCall(() => UE.GameplayStatics.GetPlayerController(gi, 0), null);
    if (pc && isValid(pc)) return pc;
    return null;
}

function getAllActorsOfClass(ctx, cls) {
    if (!cls) return [];
    const outRef = puerts.$ref(UE.NewArray(UE.Actor));
    safeCall(() => UE.GameplayStatics.GetAllActorsOfClass(ctx, cls, outRef));
    const arr = puerts.$unref(outRef);
    const res = [];
    if (arr && typeof arr.Num === "function") {
        for (let i = 0; i < arr.Num(); i++) {
            const a = safeCall(() => arr.Get(i), null);
            if (a && isValid(a)) res.push(a);
        }
    }
    return res;
}

// ---------------------------------------------------------------------------
// Finding UDW & UDS in any map
// ---------------------------------------------------------------------------

function findUdwAndUds(ctx) {
    let udw = null;
    let uds = null;

    // 1. Try WeatherSubsystem.GlobelWeatherObjects first (fastest & zero-alloc)
    const TsHelper = safeCall(() => require("Library/TsHelper").default, null);
    const wsCls = safeCall(() => UE.WeatherSubsystem.StaticClass(), null);
    if (wsCls) {
        const ws = (TsHelper && safeCall(() => TsHelper.getWorldSubsystem(ctx, wsCls), null))
            || safeCall(() => UE.SubsystemBlueprintLibrary.GetWorldSubsystem(ctx, wsCls), null);
        if (ws && ws.GlobelWeatherObjects && safeCall(() => ws.GlobelWeatherObjects.Num(), 0) > 0) {
            const cand = safeCall(() => ws.GlobelWeatherObjects.Get(0), null);
            if (cand && isValid(cand)) udw = cand;
        }
    }

    // 2. Fallback: GetAllActorsOfClass for UDW
    if (!udw) {
        for (const p of [UDW_CHILD_CLASS_PATH, UDW_CLASS_PATH]) {
            const cls = safeCall(() => UE.Class.Load(p), null);
            const found = getAllActorsOfClass(ctx, cls);
            if (found.length > 0) { udw = found[0]; break; }
        }
    }

    // 3. Try UDS reference on UDW
    if (udw && isValid(udw)) {
        for (const prop of ["UDS", "Ultra Dynamic Sky", "Ultra_Dynamic_Sky", "Target UDS"]) {
            const cand = safeCall(() => udw[prop], null);
            if (cand && isValid(cand)) { uds = cand; break; }
        }
    }

    // 4. Fallback: GetAllActorsOfClass for UDS
    if (!uds) {
        for (const p of [UDS_CHILD_CLASS_PATH, UDS_CLASS_PATH]) {
            const cls = safeCall(() => UE.Class.Load(p), null);
            const found = getAllActorsOfClass(ctx, cls);
            if (found.length > 0) { uds = found[0]; break; }
        }
    }

    return { udw, uds };
}

// ---------------------------------------------------------------------------
// Snapshot & Restore
// ---------------------------------------------------------------------------

const UDW_SNAPSHOT_PROPS = [
    "Cloud Coverage",
    "Cloud Coverage - Manual Override",
    "Fog",
    "Fog - Manual Override",
    "Rain",
    "Rain - Manual Override",
    "Snow",
    "Snow - Manual Override",
    "Dust",
    "Dust - Manual Override",
    "Wind Intensity",
    "Wind Intensity - Manual Override",
    "Thunder/Lightning - Manual Override",
    "Material Wetness",
    "Material Wetness - Manual Override",
    "Material Snow Coverage",
    "Material Snow Coverage - Manual Override",
    "Material Dust Coverage",
    "Material Dust Coverage - Manual Override",
    "Base Wetness when Clear",
    "Base Wetness when Raining",
    "Render Raindrop Decals",
    "Rain Volume",
    "RainAudio",
    "Enable Rain Sounds",
    "Close Thunder Volume",
    "Distant Thunder Volume",
    "Wind Volume",
    "LastRtpcValue_Rain",
    "Enable Rain Particles",
    "Enable Snow Particles",
    "Enable Dust Particles",
    "Enable Wind Debris",
    "Enable Post Process Wind Fog",
    "Max Material Wetness",
    "Max Material Snow Coverage",
    "Max Dust Coverage",
];

const UDS_SNAPSHOT_PROPS = [
    "Time of Day",
    "Sun Light Intensity",
    "Sky Light Intensity",
    "Overall Intensity",
    "Moon Light Intensity",
    "Night Brightness",
    "Scale Total Fog Density",
    "Scale Fog Density",
    "Height Fog Density",
    "Saturation",
    "North Yaw",
    "Sun Yaw",
    "Cloud Coverage",
    "Weather Cloud Coverage",
    "Weather Fog",
    "Only Fully Update Active Parameters When Cloud Coverage Changes",
];

function captureSimpleProps(obj) {
    if (!obj || !isValid(obj)) return null;
    const snap = {};
    let proto = obj;
    let d = 0;
    while (proto && d < 10) {
        if (proto === Object.prototype || proto === UE.Object?.prototype) break;
        for (const k of safeCall(() => Object.getOwnPropertyNames(proto), [])) {
            if (k === "constructor" || k.startsWith("__") || k === "StaticClass" || k in snap) continue;
            const desc = safeCall(() => Object.getOwnPropertyDescriptor(proto, k), null);
            if (!desc || typeof desc.get !== "function") continue;
            const v = safeCall(() => obj[k], undefined);
            const t = typeof v;
            if (t === "number" || t === "boolean" || t === "string") {
                snap[k] = v;
            }
        }
        proto = safeCall(() => Object.getPrototypeOf(proto), null);
        d++;
    }
    return snap;
}

function captureSnapshot(udw, uds) {
    origUdwState = null;
    origUdsState = null;
    origGlobalWeatherProps = null;
    if (udw && isValid(udw)) {
        origUdwState = {};
        for (const p of UDW_SNAPSHOT_PROPS) {
            const v = safeCall(() => udw[p], undefined);
            if (v !== undefined) origUdwState[p] = v;
        }
        const gws = safeCall(() => udw["Global Weather State"], null);
        if (gws && isValid(gws)) {
            origGlobalWeatherProps = captureSimpleProps(gws);
        }
    }
    if (uds && isValid(uds)) {
        origUdsState = {};
        for (const p of UDS_SNAPSHOT_PROPS) {
            const v = safeCall(() => uds[p], undefined);
            if (v !== undefined) origUdsState[p] = v;
        }
    }
    log(`Captured snapshot for ${currentLevelKey}: UDW=${!!origUdwState} (Rain=${origUdwState?.Rain}, Fog=${origUdwState?.Fog}, Cloud=${origUdwState?.["Cloud Coverage"]}, GWSProps=${origGlobalWeatherProps ? Object.keys(origGlobalWeatherProps).length : 0}), UDS=${!!origUdsState} (ToD=${origUdsState?.["Time of Day"]}, Sun=${origUdsState?.["Sun Light Intensity"]}, Sky=${origUdsState?.["Sky Light Intensity"]})`);
}

function setProp(obj, prop, val) {
    if (!obj || !isValid(obj) || val === undefined) return;
    safeCall(() => { obj[prop] = val; });
}

function refreshUdw(udw) {
    if (!udw || !isValid(udw)) return;
    setProp(udw, "Cloud Coverage Update Needed", true);
    setProp(udw, "Fog Update Needed", true);
    setProp(udw, "Rain Update Needed", true);
    setProp(udw, "Snow Update Needed", true);
    setProp(udw, "Dust Update Needed", true);
    setProp(udw, "Wind Intensity Update Needed", true);
    setProp(udw, "Material Wetness Update Needed", true);
    setProp(udw, "Material Snow Update Needed", true);
    setProp(udw, "Material Dust Update Needed", true);
    setProp(udw, "Current Weather State Changed", true);
    setProp(udw, "Global Weather Updated", true);
    setProp(udw, "Local Weather Updated", true);

    safeCall(() => udw["Set All Update Checks"]());
    safeCall(() => udw["Apply Manual State Override Values"]());
    safeCall(() => udw["Apply Current / Local Weather"]());
    safeCall(() => udw["Apply Current / Local Weather Src"]());
    safeCall(() => udw["Apply Max to Material Effects"]());
    safeCall(() => udw["Static Properties - Material Effects"]());
    safeCall(() => udw["Update Active Variables"]());
    safeCall(() => udw["Update Active Rain Parameters"]());
    safeCall(() => udw["Update Active Snow Parameters"]());
    safeCall(() => udw["Update Active Snow Parameters Src"]());
    safeCall(() => udw["Update Active Dust Parameters"]());
    safeCall(() => udw["Update Active Dust Parameters Src"]());
    safeCall(() => udw["Update Active Wind Debris Parameters"]());
    safeCall(() => udw["Update Active Wind Debris Parameters Src"]());
    safeCall(() => udw["Update Fog Particle Parameters"]());
    safeCall(() => udw["Update Fog Particle Parameters Src"]());
    safeCall(() => udw["Instant Sound Update"]());
}

function refreshUds(uds) {
    if (!uds || !isValid(uds)) return;
    // Safely rebuild UDS lighting/cloud cache without calling Hard Reset Cache or raw render-thread calls
    setProp(uds, "Only Fully Update Active Parameters When Cloud Coverage Changes", false);
    setProp(uds, "ForceUpdateCache", true);

    safeCall(() => uds["Cache Sun and Moon Orientation"]());
    safeCall(() => uds["Cache Properties"]());
    safeCall(() => uds["Set Cache Alpha"](1.0));

    safeCall(() => uds["Update Directional Light Rotations"]());
    safeCall(() => uds["Update Variables Controlled By Weather"]());
    safeCall(() => uds["Update Active Variables"]());
    safeCall(() => uds["Update Forced Active Variables"]());
    safeCall(() => uds["Update High Priority Properties"]());
    safeCall(() => uds["Update Low Priority Properties"]());
    safeCall(() => uds["Update Non-Cached Active Properties"]());
    safeCall(() => uds["Update Dynamic Sky Light Multiplier"]());
    safeCall(() => uds["Update Global Volumetric Fog Material"]());
    safeCall(() => uds["Update Current Volumetric Clouds MID"]());
    safeCall(() => uds["ForceSkyTick"]());

    // Only recapture the primary active SkyLight if it is registered & active
    const sl = safeCall(() => uds["SkyLightComponent"], null);
    if (sl && isValid(sl) && safeCall(() => sl.IsActive(), false)) {
        safeCall(() => sl.RecaptureSky());
    }

    // Also call BPF_WeatherUtilities.ForceUpdateUDSCache if available
    const utilCls = safeCall(() => UE.Class.Load(WEATHER_UTIL_PATH), null);
    if (utilCls) {
        const jsUtil = safeCall(() => puerts.blueprint.tojs(utilCls), null);
        if (jsUtil && typeof jsUtil.ForceUpdateUDSCache === "function") {
            safeCall(() => jsUtil.ForceUpdateUDSCache(uds));
        }
    }
}

function syncWwiseRainAudio(ctx, rainAmount, thunderActive) {
    const ak = safeCall(() => UE.AkGameplayStatics, null);
    if (!ak) return;

    const rtpcRain = safeCall(() => UE.Object.Load(WWISE_RTPC_RAIN), null);
    const rtpcPlaying = safeCall(() => UE.Object.Load(WWISE_RTPC_RAIN_PLAYING), null);
    const rtpcAmbVol = safeCall(() => UE.Object.Load(WWISE_RTPC_AMB_VOL), null);

    if (rainAmount <= 0.001) {
        // Silence Wwise rain RTPCs & state safely (no raw PostEventAtLocation to avoid C++ signature crashes)
        if (rtpcRain && isValid(rtpcRain)) safeCall(() => ak.SetRTPCValue(rtpcRain, 0.0, 200, null, "Rain"));
        if (rtpcPlaying && isValid(rtpcPlaying)) safeCall(() => ak.SetRTPCValue(rtpcPlaying, 0.0, 200, null, "Rain_Playing"));
        if (rtpcAmbVol && isValid(rtpcAmbVol)) safeCall(() => ak.SetRTPCValue(rtpcAmbVol, 0.0, 200, null, "Amb_Weather_Volume"));
        const stNone = safeCall(() => UE.Object.Load(WWISE_STATE_RAIN_NONE), null);
        if (stNone && isValid(stNone)) safeCall(() => ak.SetState(stNone, "Weather_Rain", "None"));
    } else {
        const rtpcVal = Math.min(100.0, Math.max(10.0, rainAmount * 15.0));
        if (rtpcAmbVol && isValid(rtpcAmbVol)) safeCall(() => ak.SetRTPCValue(rtpcAmbVol, 100.0, 200, null, "Amb_Weather_Volume"));
        if (rtpcRain && isValid(rtpcRain)) safeCall(() => ak.SetRTPCValue(rtpcRain, rtpcVal, 200, null, "Rain"));
        if (rtpcPlaying && isValid(rtpcPlaying)) safeCall(() => ak.SetRTPCValue(rtpcPlaying, 1.0, 200, null, "Rain_Playing"));
        const stOut = safeCall(() => UE.Object.Load(WWISE_STATE_RAIN_OUTSIDE), null);
        if (stOut && isValid(stOut)) safeCall(() => ak.SetState(stOut, "Weather_Rain", "Outside"));
    }
}

function syncUdwAudio(ctx, udw, rainAmount, windAmount, isThunder) {
    if (!udw || !isValid(udw)) return;
    const isRaining = rainAmount > 0.001;
    setProp(udw, "Enable Rain Sounds", isRaining);
    setProp(udw, "Rain Volume", isRaining ? 1.0 : 0.0);
    setProp(udw, "RainAudio", isRaining ? 1.0 : 0.0);
    setProp(udw, "LastRtpcValue_Rain", isRaining ? Math.min(100, rainAmount * 15) : 0.0);
    setProp(udw, "Close Thunder Volume", isThunder ? 1.0 : 0.0);
    setProp(udw, "Distant Thunder Volume", isThunder ? 1.0 : 0.0);
    setProp(udw, "Wind Volume", windAmount > 1.2 ? 1.0 : 0.35);

    safeCall(() => udw["Apply Sound Effects Volume Levels"]());
    safeCall(() => udw["Update Sounds With Weather State"]());
    safeCall(() => udw["Instant Sound Update"]());
    safeCall(() => udw["Audio Update"]());

    syncWwiseRainAudio(ctx, rainAmount, isThunder);
}

function setRainDripActorsHidden(ctx, hidden) {
    if (dripActorsHidden === hidden) return;
    const allActors = getAllActorsOfClass(ctx, UE.Actor.StaticClass());
    let count = 0;
    for (const a of allActors) {
        const cls = safeCall(() => String(a.GetClass().GetName()), "");
        if (cls.includes("RainDrip") || cls.includes("Rain_Drip")) {
            safeCall(() => a.SetActorHiddenInGame(hidden));
            count++;
        }
    }
    dripActorsHidden = hidden;
    if (count > 0) {
        log(`${hidden ? "Hid" : "Restored"} ${count} rain drip actor(s)`);
    }
}

function restoreUdwOriginal(ctx, udw, uds) {
    if (!udw || !isValid(udw) || !origUdwState) return;

    // 1. Restore original Global Weather State object fields and trigger instant Change Weather back to it
    const gws = safeCall(() => udw["Global Weather State"], null);
    if (gws && isValid(gws) && origGlobalWeatherProps) {
        for (const [k, v] of Object.entries(origGlobalWeatherProps)) {
            setProp(gws, k, v);
        }
        safeCall(() => udw["Change Weather"](gws, 0.0));
        setProp(udw, "Transition Active", false);
        setProp(udw, "Transition Alpha", 1.0);
    }

    // 2. Restore all snapshot UDW properties (including manual overrides, rain/snow/dust, wetness, caps)
    for (const [k, v] of Object.entries(origUdwState)) {
        setProp(udw, k, v);
    }

    // 3. Restore particle components visibility/activation to match original weather
    const origRain = Number(origUdwState["Rain"] || 0);
    const origSnow = Number(origUdwState["Snow"] || 0);
    const origDust = Number(origUdwState["Dust"] || 0);
    if (origRain <= 0) {
        setProp(udw, "Rain System Spawning", false);
        deactivateAllMatchingNiagara(udw, "Rain_Particles", ["rain"]);
    } else {
        setProp(udw, "Enable Rain Particles", true);
        setProp(udw, "Rain System Spawning", true);
        ensureNiagaraParticleActive(
            udw, "Rain_Particles",
            "/Weather/OurWeather/Pariticles/Rain.Rain",
            "Rain Particle Niagara System",
            "Make Rain Component", "Static Properties - Rain",
            "Rain System Spawning"
        );
    }
    if (origSnow <= 0) {
        setProp(udw, "Snow System Spawning", false);
        deactivateAllMatchingNiagara(udw, "Snow_Particles", ["snow"]);
    } else {
        setProp(udw, "Enable Snow Particles", true);
        setProp(udw, "Snow System Spawning", true);
        ensureNiagaraParticleActive(
            udw, "Snow_Particles",
            "/Weather/OurWeather/Pariticles/Snow.Snow",
            "Snow Particle Niagara System",
            "Make Snow Component", "Static Properties - Snow",
            "Snow System Spawning"
        );
    }
    if (origDust <= 0) {
        setProp(udw, "Dust System Spawning", false);
        deactivateAllMatchingNiagara(udw, "Dust_Particles", ["dust", "debris"]);
    } else {
        setProp(udw, "Enable Dust Particles", true);
        setProp(udw, "Dust System Spawning", true);
        ensureNiagaraParticleActive(
            udw, "Dust_Particles",
            "/Weather/OurWeather/Pariticles/Dust.Dust",
            "Dust Particle Niagara System",
            "Make Dust Component", "Static Properties - Dust",
            "Dust System Spawning"
        );
    }

    // Restore UDS weather cloud/fog fields too
    if (uds && isValid(uds) && origUdsState) {
        if (origUdsState["Cloud Coverage"] !== undefined) {
            setProp(uds, "Cloud Coverage", origUdsState["Cloud Coverage"]);
        }
        if (origUdsState["Weather Cloud Coverage"] !== undefined) {
            setProp(uds, "Weather Cloud Coverage", origUdsState["Weather Cloud Coverage"]);
        }
        if (origUdsState["Weather Fog"] !== undefined) {
            setProp(uds, "Weather Fog", origUdsState["Weather Fog"]);
        }
    }

    // Restore original Wwise & UDW rain audio
    syncWwiseRainAudio(ctx, origRain, false);
    safeCall(() => udw["Apply Sound Effects Volume Levels"]());
    safeCall(() => udw["Update Sounds With Weather State"]());
    safeCall(() => udw["Instant Sound Update"]());

    refreshUdw(udw);
    if (ctx) {
        setRainDripActorsHidden(ctx, false);
    }
}

function restoreOriginal(ctx) {
    restoreUdwOriginal(ctx, currentUdw, currentUds);
    if (currentUds && isValid(currentUds) && origUdsState) {
        for (const [k, v] of Object.entries(origUdsState)) {
            setProp(currentUds, k, v);
        }
        const origTod = origUdsState["Time of Day"];
        if (origTod !== undefined) {
            setProp(currentUds, "Internal Time of Day", origTod);
            setProp(currentUds, "Replicated Time of Day", origTod);
            const udsFuncsCls = safeCall(() => UE.Class.Load(UDS_FUNCS_PATH), null);
            if (udsFuncsCls) {
                const jsFuncs = safeCall(() => puerts.blueprint.tojs(udsFuncsCls), null);
                const setTodFn = jsFuncs && jsFuncs["Set Time of Day · 𝖴𝖣𝖲"];
                if (typeof setTodFn === "function") {
                    safeCall(() => setTodFn(currentUds, origTod));
                }
            }
        }
        refreshUds(currentUds);
    }
    log(`Restored original weather & lighting for ${currentLevelKey}`);
}

// ---------------------------------------------------------------------------
// Applying Weather & Lighting
// ---------------------------------------------------------------------------

function deactivateAllMatchingNiagara(udw, compProp, keywords) {
    if (!udw || !isValid(udw)) return;
    const stopComp = (c) => {
        if (!c || !isValid(c)) return;
        safeCall(() => {
            c.Deactivate();
            c.SetVisibility(false, true);
            c.SetHiddenInGame(true, true);
        });
    };

    if (compProp) {
        stopComp(safeCall(() => udw[compProp], null));
    }

    // Also sweep ALL NiagaraComponents on UDW so any dynamically created duplicate/orphan
    // Rain/Snow/Dust components (e.g. from Make*Component) are guaranteed to stop!
    const comps = safeCall(() => udw.K2_GetComponentsByClass(UE.NiagaraComponent.StaticClass()), null);
    if (comps && typeof comps.Num === "function") {
        for (let i = 0; i < comps.Num(); i++) {
            const c = safeCall(() => comps.Get(i), null);
            if (!c || !isValid(c)) continue;
            const cName = safeCall(() => String(c.GetName()).toLowerCase(), "");
            const asset = safeCall(() => c.GetAsset(), null);
            const aName = asset && isValid(asset) ? safeCall(() => String(asset.GetName()).toLowerCase(), "") : "";
            if (keywords.some((kw) => cName.includes(kw) || aName.includes(kw))) {
                stopComp(c);
            }
        }
    }
}

function ensureNiagaraParticleActive(udw, compProp, assetPath, fallbackAssetProp, makeFnName, staticFnName, spawnFlagProp) {
    let comp = safeCall(() => udw[compProp], null);
    let curAsset = comp && isValid(comp) ? safeCall(() => comp.GetAsset(), null) : null;

    // CRITICAL: Only call Make*Component when the component or its asset is genuinely missing!
    // Calling Make*Component repeatedly spawns duplicate orphan NiagaraComponents that never stop!
    if (!comp || !isValid(comp) || !curAsset || !isValid(curAsset)) {
        if (spawnFlagProp) setProp(udw, spawnFlagProp, false);
        if (makeFnName) safeCall(() => udw[makeFnName]());
        comp = safeCall(() => udw[compProp], null);
        curAsset = comp && isValid(comp) ? safeCall(() => comp.GetAsset(), null) : null;
    }

    if (!comp || !isValid(comp)) {
        log(`Particle component ${compProp} not found after ${makeFnName}`);
        return;
    }

    if (!curAsset || !isValid(curAsset)) {
        let sys = (fallbackAssetProp && safeCall(() => udw[fallbackAssetProp], null)) || null;
        if (!sys || !isValid(sys)) {
            sys = safeCall(() => UE.NiagaraSystem.Load(assetPath), null)
                || safeCall(() => UE.Object.Load(assetPath), null);
        }
        if (sys && isValid(sys)) {
            safeCall(() => comp.SetAsset(sys, true));
            curAsset = safeCall(() => comp.GetAsset(), null);
        }
    }

    safeCall(() => udw["Static Properties - Shared Particles"]());
    if (staticFnName) safeCall(() => udw[staticFnName]());
    safeCall(() => udw["Set Shared Weather Particle Parameters"]());

    safeCall(() => {
        comp.SetComponentTickEnabled(true);
        comp.SetVisibility(true, true);
        comp.SetHiddenInGame(false, true);
        if (!comp.IsActive()) comp.Activate(true);
    });
    log(`Activated ${compProp}: asset=${curAsset ? safeCall(() => String(curAsset.GetName()), "?") : "null"}, active=${safeCall(() => comp.IsActive(), "?")}`);
}

function deactivateNiagaraParticle(udw, compProp) {
    const comp = safeCall(() => udw[compProp], null);
    if (comp && isValid(comp)) {
        safeCall(() => {
            comp.Deactivate();
            comp.SetVisibility(false, true);
            comp.SetHiddenInGame(true, true);
        });
    }
}

function applyWeather(ctx, udw, uds) {
    if (!udw || !isValid(udw)) return;

    if (config.weatherPreset === "default") {
        // Restore only weather fields & Global Weather State to original
        restoreUdwOriginal(ctx, udw, uds);
        return;
    }

    const preset = WEATHER_PRESETS[config.weatherPreset];
    if (!preset) return;

    // 1. Load official UDS_Weather_Settings asset & call INSTANT Change Weather (0.0s)
    //    Using 0.0s prevents lingering UDW transition timers from locking weather back into heavy rain!
    const assetPath = `${PRESET_BASE}${preset.asset}.${preset.asset}`;
    const presetObj = safeCall(() => UE.Object.Load(assetPath), null);
    if (presetObj && isValid(presetObj)) {
        setProp(udw, "Override with New Changes", true);
        safeCall(() => udw["Change Weather"](presetObj, 0.0));
        setProp(udw, "Transition Active", false);
        setProp(udw, "Transition Alpha", 1.0);
        setProp(udw, "Transition Timer", 0.0);
    }

    // 2. Override manual state flags so map-specific manual overrides (like Pangzhen's Fog=1 / Cloud=5)
    //    never lock the weather back to overcast/rainy!
    setProp(udw, "Cloud Coverage - Manual Override", true);
    setProp(udw, "Cloud Coverage", preset.cloud);

    setProp(udw, "Fog - Manual Override", true);
    setProp(udw, "Fog", preset.fog * config.fogScale);

    setProp(udw, "Rain - Manual Override", true);
    setProp(udw, "Rain", preset.rain);

    setProp(udw, "Snow - Manual Override", true);
    setProp(udw, "Snow", preset.snow);

    setProp(udw, "Dust - Manual Override", true);
    setProp(udw, "Dust", preset.dust);

    setProp(udw, "Wind Intensity - Manual Override", true);
    setProp(udw, "Wind Intensity", preset.wind);

    setProp(udw, "Thunder/Lightning - Manual Override", true);

    // 3. Clear stale material coverage (e.g. leftover snow when switching Blizzard -> Sandstorm)
    safeCall(() => udw["Clear All Material Parameters to Zero Coverage"]());

    // 4. Enable required particle systems & sweep/deactivate any inactive ones cleanly
    if (preset.rain > 0) {
        setProp(udw, "Enable Rain Particles", true);
        setProp(udw, "Max Material Wetness", Math.max(origUdwState?.["Max Material Wetness"] ?? 0.7, 1.0));
        ensureNiagaraParticleActive(
            udw, "Rain_Particles",
            "/Weather/OurWeather/Pariticles/Rain.Rain",
            "Rain Particle Niagara System",
            "Make Rain Component", "Static Properties - Rain",
            "Rain System Spawning"
        );
    } else {
        setProp(udw, "Enable Rain Particles", false);
        setProp(udw, "Rain System Spawning", false);
        setProp(udw, "Old Rain", 0.0);
        deactivateAllMatchingNiagara(udw, "Rain_Particles", ["rain"]);
    }

    if (preset.snow > 0) {
        setProp(udw, "Enable Snow Particles", true);
        setProp(udw, "Max Material Snow Coverage", 1.0);
        setProp(udw, "Material Snow Coverage - Manual Override", true);
        setProp(udw, "Material Snow Coverage", preset.matSnow);
        ensureNiagaraParticleActive(
            udw, "Snow_Particles",
            "/Weather/OurWeather/Pariticles/Snow.Snow",
            "Snow Particle Niagara System",
            "Make Snow Component", "Static Properties - Snow",
            "Snow System Spawning"
        );
    } else {
        setProp(udw, "Enable Snow Particles", false);
        setProp(udw, "Snow System Spawning", false);
        setProp(udw, "Old Snow", 0.0);
        setProp(udw, "Max Material Snow Coverage", 0.0);
        setProp(udw, "Material Snow Coverage - Manual Override", true);
        setProp(udw, "Material Snow Coverage", 0.0);
        setProp(udw, "Shared Material Parameter Snowy", 0.0);
        setProp(udw, "Dynamic Snow/Dust", 0.0);
        setProp(udw, "NeedToUpdateSnowNormal", true);
        deactivateAllMatchingNiagara(udw, "Snow_Particles", ["snow"]);
    }

    if (preset.dust > 0) {
        setProp(udw, "Enable Dust Particles", true);
        setProp(udw, "Max Dust Coverage", 1.0);
        setProp(udw, "Enable Wind Debris", true);
        setProp(udw, "Enable Post Process Wind Fog", true);
        setProp(udw, "Material Dust Coverage - Manual Override", true);
        setProp(udw, "Material Dust Coverage", preset.matDust);
        ensureNiagaraParticleActive(
            udw, "Dust_Particles",
            "/Weather/OurWeather/Pariticles/Dust.Dust",
            "Dust Particle Niagara System",
            "Make Dust Component", "Static Properties - Dust",
            "Dust System Spawning"
        );
    } else {
        setProp(udw, "Enable Dust Particles", false);
        setProp(udw, "Dust System Spawning", false);
        setProp(udw, "Wind Debris System Spawning", false);
        setProp(udw, "Max Dust Coverage", 0.0);
        setProp(udw, "Material Dust Coverage - Manual Override", true);
        setProp(udw, "Material Dust Coverage", 0.0);
        setProp(udw, "Shared Material Parameter Dusty", 0.0);
        if (origUdwState && origUdwState["Enable Post Process Wind Fog"] !== undefined) {
            setProp(udw, "Enable Post Process Wind Fog", origUdwState["Enable Post Process Wind Fog"]);
        }
        deactivateAllMatchingNiagara(udw, "Dust_Particles", ["dust", "debris"]);
    }

    // 5. Dry ground / wetness handling
    if (preset.dry && config.dryGround) {
        setProp(udw, "Material Wetness - Manual Override", true);
        setProp(udw, "Material Wetness", 0.0);
        setProp(udw, "Base Wetness when Clear", 0.0);
        setProp(udw, "Render Raindrop Decals", false);
        setProp(udw, "Rain Volume", 0.0);
        setRainDripActorsHidden(ctx, true);
    } else {
        setProp(udw, "Material Wetness - Manual Override", true);
        setProp(udw, "Material Wetness", preset.wet);
        setProp(udw, "Render Raindrop Decals", !preset.dry);
        setProp(udw, "Rain Volume", preset.dry ? 0.0 : 1.0);
        setRainDripActorsHidden(ctx, preset.dry);
    }

    // Also sync UDS cloud coverage & fog directly so Clear/Partly Cloudy/Cloudy/Overcast visibly change clouds
    if (uds && isValid(uds)) {
        // UDS legacy cloud coverage range is 0..3; UDW cloud coverage is 0..10
        const udsCloud = Math.min(3.0, Math.max(0.0, (preset.cloud / 10.0) * 3.0));
        setProp(uds, "Cloud Coverage", udsCloud);
        setProp(uds, "Weather Cloud Coverage", udsCloud);
        setProp(uds, "Weather Fog", preset.fog * config.fogScale);
    }

    // Sync UDW + Wwise rain/thunder audio so rain sound stops cleanly in sunny/dry weather
    syncUdwAudio(ctx, udw, preset.rain, preset.wind, preset.asset === "Rain_Thunderstorm");

    refreshUdw(udw);
}

function applyLighting(uds) {
    if (!uds || !isValid(uds) || !origUdsState) return;

    // 1. Time of Day
    let targetTod = origUdsState["Time of Day"];
    if (config.timePreset !== "default") {
        const parsed = Number(config.timePreset);
        if (Number.isFinite(parsed)) targetTod = parsed;
    }

    if (targetTod !== undefined) {
        setProp(uds, "Time of Day", targetTod);
        setProp(uds, "Internal Time of Day", targetTod);
        setProp(uds, "Replicated Time of Day", targetTod);
        const udsFuncsCls = safeCall(() => UE.Class.Load(UDS_FUNCS_PATH), null);
        if (udsFuncsCls) {
            const jsFuncs = safeCall(() => puerts.blueprint.tojs(udsFuncsCls), null);
            const setTodFn = jsFuncs && jsFuncs["Set Time of Day · 𝖴𝖣𝖲"];
            if (typeof setTodFn === "function") {
                safeCall(() => setTodFn(uds, targetTod));
            }
        }
    }

    // 2. Sun & Sky Light Intensity multipliers
    if (origUdsState["Sun Light Intensity"] !== undefined) {
        setProp(uds, "Sun Light Intensity", origUdsState["Sun Light Intensity"] * config.sunIntensity);
    }
    if (origUdsState["Sky Light Intensity"] !== undefined) {
        setProp(uds, "Sky Light Intensity", origUdsState["Sky Light Intensity"] * config.skyIntensity);
    }
    if (origUdsState["Overall Intensity"] !== undefined) {
        // Gentle blend with sun/sky average so overall lighting responds naturally
        const avgMul = (config.sunIntensity + config.skyIntensity) * 0.5;
        setProp(uds, "Overall Intensity", origUdsState["Overall Intensity"] * avgMul);
    }

    // 3. Fog density scale
    if (origUdsState["Scale Total Fog Density"] !== undefined) {
        setProp(uds, "Scale Total Fog Density", origUdsState["Scale Total Fog Density"] * config.fogScale);
    }
    if (origUdsState["Scale Fog Density"] !== undefined) {
        setProp(uds, "Scale Fog Density", origUdsState["Scale Fog Density"] * config.fogScale);
    }
    if (origUdsState["Height Fog Density"] !== undefined) {
        setProp(uds, "Height Fog Density", origUdsState["Height Fog Density"] * config.fogScale);
    }

    // 4. Saturation
    if (origUdsState["Saturation"] !== undefined) {
        setProp(uds, "Saturation", origUdsState["Saturation"] * config.saturation);
    }

    // 5. Sun angle / North yaw offset
    if (origUdsState["North Yaw"] !== undefined) {
        setProp(uds, "North Yaw", origUdsState["North Yaw"] + config.sunAngleOffset);
    }

    refreshUds(uds);
}

function isAllDefault() {
    return (
        config.weatherPreset === "default" &&
        config.timePreset === "default" &&
        Math.abs(config.sunIntensity - 1.0) < 0.001 &&
        Math.abs(config.skyIntensity - 1.0) < 0.001 &&
        Math.abs(config.fogScale - 1.0) < 0.001 &&
        Math.abs(config.saturation - 1.0) < 0.001 &&
        Math.abs(config.sunAngleOffset) < 0.001
    );
}

function hasStateDrifted(udw, uds) {
    if (!config.enabled || isAllDefault()) return false;
    if (udw && isValid(udw) && config.weatherPreset !== "default") {
        const preset = WEATHER_PRESETS[config.weatherPreset];
        if (preset) {
            const curRain = safeCall(() => Number(udw["Rain"]), preset.rain);
            const curSnow = safeCall(() => Number(udw["Snow"]), preset.snow);
            const curDust = safeCall(() => Number(udw["Dust"]), preset.dust);
            const curCloud = safeCall(() => Number(udw["Cloud Coverage"]), preset.cloud);
            if (Math.abs(curRain - preset.rain) > 0.25 ||
                Math.abs(curSnow - preset.snow) > 0.25 ||
                Math.abs(curDust - preset.dust) > 0.25 ||
                Math.abs(curCloud - preset.cloud) > 0.4) {
                return true;
            }
        }
    }
    if (uds && isValid(uds) && config.timePreset !== "default") {
        const targetTod = Number(config.timePreset);
        const curTod = safeCall(() => Number(uds["Time of Day"]), targetTod);
        if (Number.isFinite(targetTod) && Math.abs(curTod - targetTod) > 15) {
            return true;
        }
    }
    return false;
}

function getConfigSig() {
    return JSON.stringify(config);
}

function applyAll(force = false) {
    const ctx = getWorldContext();
    if (!ctx) return;

    const levelName = safeCall(() => String(UE.GameplayStatics.GetCurrentLevelName(ctx, false)), "");
    if (!levelName || /Entry|Login|Title|Start|MainMenu/i.test(levelName)) return;

    const { udw, uds } = findUdwAndUds(ctx);
    if (!udw && !uds) return;

    const udwPath = udw ? safeCall(() => String(UE.KismetSystemLibrary.GetPathName(udw)), "") : "";
    const udsPath = uds ? safeCall(() => String(UE.KismetSystemLibrary.GetPathName(uds)), "") : "";
    const levelKey = `${levelName}|${udwPath}|${udsPath}`;

    if (levelKey !== currentLevelKey) {
        currentLevelKey = levelKey;
        currentUdw = udw;
        currentUds = uds;
        dripActorsHidden = false;
        hasOverridden = false;
        captureSnapshot(udw, uds);
        lastAppliedSig = "";
        force = true;
    } else {
        currentUdw = udw;
        currentUds = uds;
    }

    const sig = getConfigSig();
    if (!force && sig === lastAppliedSig) {
        // Drift Guard: if a map trigger or UDW transition pushed rain/clouds/time back, re-apply!
        if (hasStateDrifted(udw, uds)) {
            log(`Drift detected on ${levelName} (likely map weather trigger); re-applying user settings`);
        } else {
            return;
        }
    }
    lastAppliedSig = sig;

    if (!config.enabled || isAllDefault()) {
        if (hasOverridden) {
            restoreOriginal(ctx);
            hasOverridden = false;
        }
        return;
    }

    applyWeather(ctx, udw, uds);
    applyLighting(uds);
    hasOverridden = true;
    log(`Applied settings on ${levelName}: weather=${config.weatherPreset}, time=${config.timePreset}, sun=${config.sunIntensity}x, sky=${config.skyIntensity}x, fog=${config.fogScale}x, sat=${config.saturation}x, dry=${config.dryGround}, yaw=${config.sunAngleOffset}`);
}

// ---------------------------------------------------------------------------
// PBZModsMenu Registration (Full 15-Locale Game Language Support)
// Supported PBZModsMenu locales:
// en, zh-Hans, zh-Hant, es-ES, es-419, de, fr, it, ja, ko, pt-BR, pt-PT, ru, th, vi
// ---------------------------------------------------------------------------

function loc(t) {
    return {
        en: t.en,
        "zh-Hans": t.zhHans,
        "zh-Hant": t.zhHant,
        "es-ES": t.es,
        "es-419": t.es,
        de: t.de,
        fr: t.fr,
        it: t.it,
        ja: t.ja,
        ko: t.ko,
        "pt-BR": t.pt,
        "pt-PT": t.pt,
        ru: t.ru,
        th: t.th,
        vi: t.vi,
    };
}

const T = {
    title: loc({
        en: "Weather & Lighting",
        zhHans: "天气与光照控制",
        zhHant: "天氣與光照控制",
        es: "Clima e Iluminación",
        de: "Wetter & Beleuchtung",
        fr: "Météo et Éclairage",
        it: "Meteo e Illuminazione",
        ja: "天候とライティング",
        ko: "날씨 및 조명 제어",
        pt: "Clima e Iluminação",
        ru: "Погода и освещение",
        th: "สภาพอากาศและแสง",
        vi: "Thời tiết & Ánh sáng",
    }),
    desc: loc({
        en: "Change weather, time of day, sunlight, sky light, and fog in any map in real time.",
        zhHans: "在任意当前地图实时切换天气、时间段、阳光/环境光照、雾效与地面湿度，支持随时恢复地图原版。",
        zhHant: "在任意目前地圖即時切換天氣、時段、陽光/環境光照、霧效與地面濕度，支援隨時恢復地圖原版。",
        es: "Cambia el clima, la hora del día, la luz solar, la luz ambiental y la niebla en tiempo real en cualquier mapa.",
        de: "Ändere Wetter, Tageszeit, Sonnenlicht, Himmelslicht und Nebel in Echtzeit auf jeder Karte.",
        fr: "Modifiez la météo, l'heure du jour, la lumière du soleil, la lumière ambiante et le brouillard en temps réel sur n'importe quelle carte.",
        it: "Cambia meteo, ora del giorno, luce solare, luce ambientale e nebbia in tempo reale in qualsiasi mappa.",
        ja: "任意のマップで天候・時間帯・太陽光・環境光・霧をリアルタイムに変更し、いつでも元の状態に戻せます。",
        ko: "어느 맵에서나 날씨, 시간대, 태양광, 환경광, 안개를 실시간으로 변경하고 언제든 기본값으로 복원할 수 있습니다.",
        pt: "Altere o clima, hora do dia, luz solar, luz ambiente e névoa em tempo real em qualquer mapa.",
        ru: "Меняйте погоду, время суток, солнечный свет, освещение неба и туман в реальном времени на любой карте.",
        th: "เปลี่ยนสภาพอากาศ ช่วงเวลา แสงแดด แสงท้องฟ้า และหมอกแบบเรียลไทม์ในทุกแผนที่",
        vi: "Thay đổi thời tiết, thời gian trong ngày, ánh nắng, ánh sáng môi trường và sương mù theo thời gian thực ở mọi bản đồ.",
    }),
    enabledLabel: loc({
        en: "Enable Weather Control",
        zhHans: "启用天气与光照覆盖",
        zhHant: "啟用天氣與光照覆蓋",
        es: "Activar control de clima",
        de: "Wettersteuerung aktivieren",
        fr: "Activer le contrôle météo",
        it: "Attiva controllo meteo",
        ja: "天候・ライティング制御を有効化",
        ko: "날씨 및 조명 제어 활성화",
        pt: "Ativar controle de clima",
        ru: "Включить управление погодой",
        th: "เปิดใช้งานการควบคุมสภาพอากาศ",
        vi: "Bật điều khiển thời tiết",
    }),
    enabledHelp: loc({
        en: "Turn off to immediately restore the current map's original weather and lighting.",
        zhHans: "关闭后立即无损恢复当前地图的原版天气与光照。",
        zhHant: "關閉後立即無損恢復目前地圖的原版天氣與光照。",
        es: "Desactívalo para restaurar inmediatamente el clima y la iluminación originales del mapa actual.",
        de: "Deaktivieren, um das ursprüngliche Wetter und die Beleuchtung der aktuellen Karte sofort wiederherzustellen.",
        fr: "Désactivez pour restaurer immédiatement la météo et l'éclairage d'origine de la carte actuelle.",
        it: "Disattiva per ripristinare immediatamente il meteo e l'illuminazione originali della mappa attuale.",
        ja: "オフにすると現在のマップの元の天候とライティングに即座に戻ります。",
        ko: "끄면 현재 맵의 원래 날씨와 조명으로 즉시 복원됩니다.",
        pt: "Desative para restaurar imediatamente o clima e a iluminação originais do mapa atual.",
        ru: "Отключите, чтобы мгновенно вернуть исходную погоду и освещение текущей карты.",
        th: "ปิดเพื่อคืนค่าสภาพอากาศและแสงดั้งเดิมของแผนที่ปัจจุบันทันที",
        vi: "Tắt để khôi phục ngay thời tiết và ánh sáng gốc của bản đồ hiện tại.",
    }),
    weatherLabel: loc({
        en: "Weather Preset",
        zhHans: "天气预设",
        zhHant: "天氣預設",
        es: "Ajuste de clima",
        de: "Wetter-Voreinstellung",
        fr: "Préréglage météo",
        it: "Preimpostazione meteo",
        ja: "天候プリセット",
        ko: "날씨 프리셋",
        pt: "Predefinição de clima",
        ru: "Пресет погоды",
        th: "พรีเซ็ตสภาพอากาศ",
        vi: "Mẫu thời tiết",
    }),
    weatherHelp: loc({
        en: "Switch the current map's weather in real time (e.g. Clear Skies in Pangzhen).",
        zhHans: "实时切换当前地图天气（例如将庞镇改为晴空万里或飘雪）。",
        zhHant: "即時切換目前地圖天氣（例如將龐鎮改為晴空萬里或飄雪）。",
        es: "Cambia el clima del mapa actual en tiempo real (por ejemplo, cielo despejado en Pangzhen).",
        de: "Wechsle das Wetter der aktuellen Karte in Echtzeit (z. B. klarer Himmel in Pangzhen).",
        fr: "Changez la météo de la carte actuelle en temps réel (par ex. ciel dégagé à Pangzhen).",
        it: "Cambia il meteo della mappa attuale in tempo reale (es. cielo sereno a Pangzhen).",
        ja: "現在のマップの天候をリアルタイムで切り替えます（例：龐鎮を快晴や雪に変更）。",
        ko: "현재 맵의 날씨를 실시간으로 전환합니다 (예: 방진을 맑음 또는 눈으로 변경).",
        pt: "Altere o clima do mapa atual em tempo real (ex.: céu limpo em Pangzhen).",
        ru: "Переключайте погоду на текущей карте в реальном времени (например, ясное небо в Панчжэне).",
        th: "เปลี่ยนสภาพอากาศของแผนที่ปัจจุบันแบบเรียลไทม์ (เช่น เปลี่ยนเมืองผางเจิ้นเป็นท้องฟ้าแจ่มใส)",
        vi: "Chuyển đổi thời tiết bản đồ hiện tại theo thời gian thực (ví dụ: trời quang ở Bàng Trấn).",
    }),
    mapDefault: loc({
        en: "Map Default",
        zhHans: "地图原版",
        zhHant: "地圖原版",
        es: "Predeterminado del mapa",
        de: "Kartenstandard",
        fr: "Défaut de la carte",
        it: "Predefinito mappa",
        ja: "マップ標準",
        ko: "맵 기본값",
        pt: "Padrão do mapa",
        ru: "По умолчанию карты",
        th: "ค่าเริ่มต้นของแผนที่",
        vi: "Mặc định bản đồ",
    }),
    clearSkies: loc({
        en: "Clear Skies",
        zhHans: "晴空万里",
        zhHant: "晴空萬里",
        es: "Cielo despejado",
        de: "Klarer Himmel",
        fr: "Ciel dégagé",
        it: "Cielo sereno",
        ja: "快晴",
        ko: "맑음",
        pt: "Céu limpo",
        ru: "Ясное небо",
        th: "ท้องฟ้าแจ่มใส",
        vi: "Trời quang mây tạnh",
    }),
    partlyCloudy: loc({
        en: "Partly Cloudy",
        zhHans: "晴间多云",
        zhHant: "晴間多雲",
        es: "Parcialmente nublado",
        de: "Teilweise bewölkt",
        fr: "Partiellement nuageux",
        it: "Parzialmente nuvoloso",
        ja: "晴れ時々曇り",
        ko: "구름 조금",
        pt: "Parcialmente nublado",
        ru: "Переменная облачность",
        th: "มีเมฆบางส่วน",
        vi: "Nắng xen mây",
    }),
    cloudy: loc({
        en: "Cloudy",
        zhHans: "多云",
        zhHant: "多雲",
        es: "Nublado",
        de: "Bewölkt",
        fr: "Nuageux",
        it: "Nuvoloso",
        ja: "曇り",
        ko: "구름 많음",
        pt: "Nublado",
        ru: "Облачно",
        th: "มีเมฆมาก",
        vi: "Nhiều mây",
    }),
    overcast: loc({
        en: "Overcast",
        zhHans: "阴天",
        zhHant: "陰天",
        es: "Cubierto",
        de: "Bedeckt",
        fr: "Couvert",
        it: "Coperto",
        ja: "厚い雲（曇天）",
        ko: "흐림",
        pt: "Encoberto",
        ru: "Пасмурно",
        th: "ฟ้าครึ้ม",
        vi: "Âm u",
    }),
    foggy: loc({
        en: "Foggy",
        zhHans: "浓雾",
        zhHant: "濃霧",
        es: "Niebla densa",
        de: "Nebelig",
        fr: "Brouillard",
        it: "Nebbioso",
        ja: "濃霧",
        ko: "짙은 안개",
        pt: "Neblina",
        ru: "Туман",
        th: "หมอกหนา",
        vi: "Sương mù dày",
    }),
    rainLight: loc({
        en: "Light Rain",
        zhHans: "小雨",
        zhHant: "小雨",
        es: "Lluvia ligera",
        de: "Leichter Regen",
        fr: "Pluie légère",
        it: "Pioggia leggera",
        ja: "小雨",
        ko: "가랑비",
        pt: "Chuva fraca",
        ru: "Небольшой дождь",
        th: "ฝนตกปรอยๆ",
        vi: "Mưa nhỏ",
    }),
    rain: loc({
        en: "Rain",
        zhHans: "中雨",
        zhHant: "中雨",
        es: "Lluvia",
        de: "Regen",
        fr: "Pluie",
        it: "Pioggia",
        ja: "雨",
        ko: "비",
        pt: "Chuva",
        ru: "Дождь",
        th: "ฝนตก",
        vi: "Mưa vừa",
    }),
    thunderstorm: loc({
        en: "Thunderstorm",
        zhHans: "雷暴雨",
        zhHant: "雷暴雨",
        es: "Tormenta eléctrica",
        de: "Gewitter",
        fr: "Orage",
        it: "Temporale",
        ja: "雷雨",
        ko: "뇌우",
        pt: "Tempestade",
        ru: "Гроза",
        th: "พายุฝนฟ้าคะนอง",
        vi: "Mưa giông",
    }),
    snowLight: loc({
        en: "Light Snow",
        zhHans: "小雪",
        zhHant: "小雪",
        es: "Nieve ligera",
        de: "Leichter Schnee",
        fr: "Neige légère",
        it: "Neve leggera",
        ja: "小雪",
        ko: "진눈깨비 / 약한 눈",
        pt: "Neve fraca",
        ru: "Небольшой снег",
        th: "หิมะตกเบาๆ",
        vi: "Tuyết nhẹ",
    }),
    snow: loc({
        en: "Snow",
        zhHans: "大雪",
        zhHant: "大雪",
        es: "Nieve",
        de: "Schnee",
        fr: "Neige",
        it: "Neve",
        ja: "大雪",
        ko: "눈",
        pt: "Neve",
        ru: "Снег",
        th: "หิมะตกหนัก",
        vi: "Tuyết rơi dày",
    }),
    blizzard: loc({
        en: "Blizzard",
        zhHans: "暴风雪",
        zhHant: "暴風雪",
        es: "Ventisca",
        de: "Schneesturm",
        fr: "Blizzard",
        it: "Bufera di neve",
        ja: "吹雪",
        ko: "눈보라",
        pt: "Nevasca",
        ru: "Метель",
        th: "พายุหิมะ",
        vi: "Bão tuyết",
    }),
    dusty: loc({
        en: "Dusty",
        zhHans: "扬沙",
        zhHant: "揚沙",
        es: "Polvo en suspensión",
        de: "Staubig",
        fr: "Poussiéreux",
        it: "Polveroso",
        ja: "砂塵",
        ko: "황사",
        pt: "Poeira",
        ru: "Пыльная мгла",
        th: "ฝุ่นฟุ้ง",
        vi: "Bụi cát",
    }),
    sandstorm: loc({
        en: "Sandstorm",
        zhHans: "沙尘暴",
        zhHant: "沙塵暴",
        es: "Tormenta de arena",
        de: "Sandsturm",
        fr: "Tempête de sable",
        it: "Tempesta di sabbia",
        ja: "砂嵐",
        ko: "모래폭풍",
        pt: "Tempestade de areia",
        ru: "Песчаная буря",
        th: "พายุทราย",
        vi: "Bão cát",
    }),
    timeLabel: loc({
        en: "Time of Day / Lighting",
        zhHans: "时间段 / 光照氛围",
        zhHant: "時段 / 光照氛圍",
        es: "Hora del día / Iluminación",
        de: "Tageszeit / Beleuchtung",
        fr: "Heure du jour / Éclairage",
        it: "Ora del giorno / Illuminazione",
        ja: "時間帯 / ライティング",
        ko: "시간대 / 조명 분위기",
        pt: "Hora do dia / Iluminação",
        ru: "Время суток / Освещение",
        th: "ช่วงเวลา / บรรยากาศแสง",
        vi: "Thời gian / Ánh sáng",
    }),
    timeHelp: loc({
        en: "Quickly switch sun elevation and lighting mood for the current map.",
        zhHans: "一键切换当前地图的太阳高度与整体光照氛围。",
        zhHant: "一鍵切換目前地圖的太陽高度與整體光照氛圍。",
        es: "Cambia rápidamente la altura del sol y el ambiente luminoso del mapa actual.",
        de: "Wechsle schnell Sonnenstand und Lichtstimmung für die aktuelle Karte.",
        fr: "Changez rapidement la hauteur du soleil et l'ambiance lumineuse de la carte actuelle.",
        it: "Cambia rapidamente l'altezza del sole e l'atmosfera luminosa della mappa attuale.",
        ja: "現在のマップの太陽高度と全体的な光の雰囲気をワンタッチで切り替えます。",
        ko: "현재 맵의 태양 고도와 전체 조명 분위기를 빠르게 전환합니다.",
        pt: "Altere rapidamente a altura do sol e o clima luminoso do mapa atual.",
        ru: "Быстро меняйте высоту солнца и атмосферу освещения текущей карты.",
        th: "สลับมุมดวงอาทิตย์และบรรยากาศแสงของแผนที่ปัจจุบันอย่างรวดเร็ว",
        vi: "Chuyển nhanh độ cao mặt trời và bầu không khí ánh sáng cho bản đồ hiện tại.",
    }),
    dawn: loc({
        en: "Dawn (05:48)",
        zhHans: "黎明破晓 (05:48)",
        zhHant: "黎明破曉 (05:48)",
        es: "Amanecer (05:48)",
        de: "Morgendämmerung (05:48)",
        fr: "Aube (05:48)",
        it: "Alba (05:48)",
        ja: "夜明け (05:48)",
        ko: "새벽 (05:48)",
        pt: "Amanhecer (05:48)",
        ru: "Рассвет (05:48)",
        th: "รุ่งสาง (05:48)",
        vi: "Bình minh (05:48)",
    }),
    morning: loc({
        en: "Morning (08:00)",
        zhHans: "清晨阳光 (08:00)",
        zhHant: "清晨陽光 (08:00)",
        es: "Mañana (08:00)",
        de: "Morgen (08:00)",
        fr: "Matin (08:00)",
        it: "Mattina (08:00)",
        ja: "朝 (08:00)",
        ko: "아침 (08:00)",
        pt: "Manhã (08:00)",
        ru: "Утро (08:00)",
        th: "เช้า (08:00)",
        vi: "Buổi sáng (08:00)",
    }),
    noon: loc({
        en: "Noon (12:00)",
        zhHans: "正午烈日 (12:00)",
        zhHant: "正午烈日 (12:00)",
        es: "Mediodía (12:00)",
        de: "Mittag (12:00)",
        fr: "Midi (12:00)",
        it: "Mezzogiorno (12:00)",
        ja: "正午 (12:00)",
        ko: "정오 (12:00)",
        pt: "Meio-dia (12:00)",
        ru: "Полдень (12:00)",
        th: "เที่ยงวัน (12:00)",
        vi: "Giữa trưa (12:00)",
    }),
    afternoon: loc({
        en: "Afternoon (15:30)",
        zhHans: "午后暖阳 (15:30)",
        zhHant: "午後暖陽 (15:30)",
        es: "Tarde (15:30)",
        de: "Nachmittag (15:30)",
        fr: "Après-midi (15:30)",
        it: "Pomeriggio (15:30)",
        ja: "午後 (15:30)",
        ko: "오후 (15:30)",
        pt: "Tarde (15:30)",
        ru: "День (15:30)",
        th: "บ่าย (15:30)",
        vi: "Buổi chiều (15:30)",
    }),
    sunset: loc({
        en: "Sunset (17:36)",
        zhHans: "黄昏夕阳 (17:36)",
        zhHant: "黃昏夕陽 (17:36)",
        es: "Atardecer (17:36)",
        de: "Sonnenuntergang (17:36)",
        fr: "Coucher du soleil (17:36)",
        it: "Tramonto (17:36)",
        ja: "夕暮れ (17:36)",
        ko: "노을 / 해질녘 (17:36)",
        pt: "Pôr do sol (17:36)",
        ru: "Закат (17:36)",
        th: "พระอาทิตย์ตก (17:36)",
        vi: "Hoàng hôn (17:36)",
    }),
    dusk: loc({
        en: "Dusk (19:00)",
        zhHans: "暮色微光 (19:00)",
        zhHant: "暮色微光 (19:00)",
        es: "Crepúsculo (19:00)",
        de: "Abenddämmerung (19:00)",
        fr: "Crépuscule (19:00)",
        it: "Crepuscolo (19:00)",
        ja: "黄昏 (19:00)",
        ko: "황혼 (19:00)",
        pt: "Crepúsculo (19:00)",
        ru: "Сумерки (19:00)",
        th: "พลบค่ำ (19:00)",
        vi: "Chạng vạng (19:00)",
    }),
    night: loc({
        en: "Night (22:30)",
        zhHans: "深夜月光 (22:30)",
        zhHant: "深夜月光 (22:30)",
        es: "Noche (22:30)",
        de: "Nacht (22:30)",
        fr: "Nuit (22:30)",
        it: "Notte (22:30)",
        ja: "深夜 (22:30)",
        ko: "한밤중 (22:30)",
        pt: "Noite (22:30)",
        ru: "Ночь (22:30)",
        th: "กลางคืน (22:30)",
        vi: "Đêm khuya (22:30)",
    }),
    sunLabel: loc({
        en: "Sunlight Intensity",
        zhHans: "阳光强度倍率",
        zhHant: "陽光強度倍率",
        es: "Intensidad solar",
        de: "Sonnenlicht-Intensität",
        fr: "Intensité du soleil",
        it: "Intensità luce solare",
        ja: "太陽光強度倍率",
        ko: "태양광 강도 배율",
        pt: "Intensidade solar",
        ru: "Яркость солнца",
        th: "ความเข้มแสงแดด",
        vi: "Cường độ ánh nắng",
    }),
    sunHelp: loc({
        en: "Multiplier on the map's directional sunlight intensity (1.0 = default).",
        zhHans: "调节主阳光亮度倍率（1.0 = 地图原版，调高更通透明亮）。",
        zhHant: "調節主陽光亮度倍率（1.0 = 地圖原版，調高更通透明亮）。",
        es: "Multiplicador de la intensidad de la luz solar direccional del mapa (1.0 = predeterminado).",
        de: "Multiplikator für die gerichtete Sonnenlichtintensität der Karte (1.0 = Standard).",
        fr: "Multiplicateur de l'intensité de la lumière solaire directionnelle (1.0 = par défaut).",
        it: "Moltiplicatore dell'intensità della luce solare direzionale (1.0 = predefinito).",
        ja: "マップの太陽光強度の倍率を調整します（1.0 = 標準）。",
        ko: "맵의 주 태양광 밝기 배율을 조절합니다 (1.0 = 기본값).",
        pt: "Multiplicador da intensidade da luz solar direcional do mapa (1.0 = padrão).",
        ru: "Множитель яркости направленного солнечного света (1.0 = по умолчанию).",
        th: "ตัวคูณความสว่างแสงแดดหลักของแผนที่ (1.0 = ค่าเริ่มต้น)",
        vi: "Hệ số nhân cường độ ánh nắng chính của bản đồ (1.0 = mặc định).",
    }),
    skyLabel: loc({
        en: "Sky / Ambient Light",
        zhHans: "环境天光倍率",
        zhHant: "環境天光倍率",
        es: "Luz ambiental / cielo",
        de: "Himmels- / Umgebungslicht",
        fr: "Lumière du ciel / ambiante",
        it: "Luce cielo / ambientale",
        ja: "環境光（スカイライト）倍率",
        ko: "환경광 / 하늘빛 배율",
        pt: "Luz do céu / ambiente",
        ru: "Свет неба / Окружение",
        th: "แสงท้องฟ้า / แสงแวดล้อม",
        vi: "Ánh sáng bầu trời / Môi trường",
    }),
    skyHelp: loc({
        en: "Multiplier on ambient sky light intensity (brightens dark shadows).",
        zhHans: "调节环境天光倍率（1.0 = 地图原版，调高可提亮阴影暗部）。",
        zhHant: "調節環境天光倍率（1.0 = 地圖原版，調高可提亮陰影暗部）。",
        es: "Multiplicador de la luz ambiental del cielo (ilumina las sombras oscuras).",
        de: "Multiplikator für das Umgebungslicht des Himmels (hellt dunkle Schatten auf).",
        fr: "Multiplicateur de la lumière ambiante du ciel (éclaircit les ombres sombres).",
        it: "Moltiplicatore della luce ambientale del cielo (schiarisce le ombre scure).",
        ja: "環境光の倍率を調整します（上げると影の暗部が明るくなります）。",
        ko: "하늘 환경광 배율을 조절합니다 (높이면 어두운 그림자가 밝아집니다).",
        pt: "Multiplicador da luz ambiente do céu (clareia sombras escuras).",
        ru: "Множитель рассеянного света неба (осветляет тёмные тени).",
        th: "ตัวคูณแสงแวดล้อมจากท้องฟ้า (ปรับเพิ่มเพื่อช่วยให้เงามืดสว่างขึ้น)",
        vi: "Hệ số nhân ánh sáng môi trường (tăng để làm sáng các vùng bóng tối).",
    }),
    fogLabel: loc({
        en: "Fog Density Scale",
        zhHans: "雾效浓度倍率",
        zhHant: "霧效濃度倍率",
        es: "Densidad de niebla",
        de: "Nebeldichte-Skalierung",
        fr: "Densité du brouillard",
        it: "Densità nebbia",
        ja: "霧の濃さ倍率",
        ko: "안개 농도 배율",
        pt: "Densidade da névoa",
        ru: "Плотность тумана",
        th: "ความหนาแน่นของหมอก",
        vi: "Mật độ sương mù",
    }),
    fogHelp: loc({
        en: "0.0 removes heavy fog for clear visibility; 1.0 keeps default fog density.",
        zhHans: "设为 0.0 可去除浓雾让远景通透，1.0 为原版浓度。",
        zhHant: "設為 0.0 可去除濃霧讓遠景通透，1.0 為原版濃度。",
        es: "0.0 elimina la niebla densa para máxima visibilidad; 1.0 mantiene la densidad predeterminada.",
        de: "0.0 entfernt dichten Nebel für klare Sicht; 1.0 behält die Standarddichte bei.",
        fr: "0.0 supprime le brouillard épais pour une visibilité nette ; 1.0 conserve la densité par défaut.",
        it: "0.0 rimuove la nebbia fitta per una visibilità nitida; 1.0 mantiene la densità predefinita.",
        ja: "0.0 にすると濃い霧を消して遠景をクリアにします（1.0 = 標準）。",
        ko: "0.0으로 설정하면 짙은 안개를 제거하여 시야가 선명해집니다 (1.0 = 기본값).",
        pt: "0.0 remove a névoa densa para melhor visibilidade; 1.0 mantém o padrão.",
        ru: "0.0 убирает густой туман для ясной видимости; 1.0 оставляет плотность по умолчанию.",
        th: "ตั้งเป็น 0.0 เพื่อลบหมอกหนาให้มองเห็นไกลชัดเจน (1.0 = ค่าเริ่มต้น)",
        vi: "Đặt 0.0 để xóa sương mù dày cho tầm nhìn rõ nét; 1.0 giữ nguyên mặc định.",
    }),
    satLabel: loc({
        en: "Color Saturation",
        zhHans: "色彩饱和度",
        zhHant: "色彩飽和度",
        es: "Saturación de color",
        de: "Farbsättigung",
        fr: "Saturation des couleurs",
        it: "Saturazione colore",
        ja: "色彩の彩度",
        ko: "색상 채도",
        pt: "Saturação de cor",
        ru: "Насыщенность цвета",
        th: "ความอิ่มตัวของสี",
        vi: "Độ bão hòa màu",
    }),
    satHelp: loc({
        en: "Adjusts UDS lighting color saturation (1.0 = default).",
        zhHans: "调节天气光照色彩饱和度（1.0 = 原版）。",
        zhHant: "調節天氣光照色彩飽和度（1.0 = 原版）。",
        es: "Ajusta la saturación de color de la iluminación climática (1.0 = predeterminado).",
        de: "Passt die Farbsättigung der Wetterbeleuchtung an (1.0 = Standard).",
        fr: "Ajuste la saturation des couleurs de l'éclairage météo (1.0 = par défaut).",
        it: "Regola la saturazione del colore dell'illuminazione meteo (1.0 = predefinito).",
        ja: "天候ライティングの彩度を調整します（1.0 = 標準）。",
        ko: "날씨 조명의 색상 채도를 조절합니다 (1.0 = 기본값).",
        pt: "Ajusta a saturação de cor da iluminação climática (1.0 = padrão).",
        ru: "Регулирует насыщенность цветов освещения погоды (1.0 = по умолчанию).",
        th: "ปรับความอิ่มตัวของสีแสงสภาพอากาศ (1.0 = ค่าเริ่มต้น)",
        vi: "Điều chỉnh độ bão hòa màu của ánh sáng thời tiết (1.0 = mặc định).",
    }),
    dryLabel: loc({
        en: "Dry Ground in Clear Weather",
        zhHans: "晴朗天气自动烘干地面",
        zhHant: "晴朗天氣自動烘乾地面",
        es: "Secar suelo en clima despejado",
        de: "Trockener Boden bei klarem Wetter",
        fr: "Sol sec par temps clair",
        it: "Suolo asciutto con bel tempo",
        ja: "晴れ時に地面を自動で乾かす",
        ko: "맑은 날씨에 지면 자동 건조",
        pt: "Solo seco em clima limpo",
        ru: "Сухая земля в ясную погоду",
        th: "ทำให้พื้นแห้งเมื่ออากาศแจ่มใส",
        vi: "Làm khô mặt đất khi trời quang",
    }),
    dryHelp: loc({
        en: "Removes ground wetness and hides eaves rain-drip particles when switching to non-rainy weather.",
        zhHans: "切换至晴天/多云等无雨天气时，同步消除地面潮湿反光并隐藏房檐滴水粒子。",
        zhHant: "切換至晴天/多雲等無雨天氣時，同步消除地面潮濕反光並隱藏房簷滴水粒子。",
        es: "Elimina la humedad del suelo y oculta las gotas de los tejados al cambiar a clima sin lluvia.",
        de: "Entfernt Bodennässe und blendet Dachtropfen-Partikel bei regenfreiem Wetter aus.",
        fr: "Supprime l'humidité du sol et masque les gouttes de toit par temps sec.",
        it: "Rimuove l'umidità del suolo e nasconde le gocce dai tetti quando non piove.",
        ja: "雨以外の天候に切り替えた際、地面の濡れ反射と軒先の雨だれを消去します。",
        ko: "비가 오지 않는 날씨로 전환 시 지면 젖음 효과와 처마 물방울을 제거합니다.",
        pt: "Remove a umidade do solo e oculta gotas dos telhados em climas sem chuva.",
        ru: "Убирает влажность земли и скрывает капли с крыш при переключении на сухую погоду.",
        th: "ลบความเปียกชื้นบนพื้นและซ่อนหยดน้ำจากชายคาเมื่อเปลี่ยนเป็นอากาศไม่มีฝน",
        vi: "Xóa độ ướt mặt đất và ẩn giọt nước mái hiên khi chuyển sang thời tiết không mưa.",
    }),
    yawLabel: loc({
        en: "Sun Direction Offset (°)",
        zhHans: "太阳方位角偏移（度）",
        zhHant: "太陽方位角偏移（度）",
        es: "Desplazamiento dirección solar (°)",
        de: "Sonnenrichtung-Versatz (°)",
        fr: "Décalage direction du soleil (°)",
        it: "Offset direzione sole (°)",
        ja: "太陽方位角オフセット（度）",
        ko: "태양 방위각 오프셋 (°)",
        pt: "Deslocamento da direção solar (°)",
        ru: "Смещение направления солнца (°)",
        th: "ปรับมุมทิศทางดวงอาทิตย์ (°)",
        vi: "Góc lệch hướng mặt trời (°)",
    }),
    yawHelp: loc({
        en: "Rotates sun direction horizontally to change shadow and rim-lighting angles.",
        zhHans: "水平旋转太阳光照方向，改变建筑投影与逆光/顺光角度。",
        zhHant: "水平旋轉太陽光線方向，改變建築投影與逆光/順光角度。",
        es: "Rota la dirección del sol horizontalmente para cambiar el ángulo de las sombras y la iluminación.",
        de: "Dreht die Sonnenrichtung horizontal, um Schatten- und Gegenlichtwinkel zu ändern.",
        fr: "Fait pivoter la direction du soleil horizontalement pour modifier l'angle des ombres.",
        it: "Ruota orizzontalmente la direzione del sole per cambiare l'angolazione delle ombre.",
        ja: "太陽の向きを水平に回転させ、影や逆光の角度を変えます。",
        ko: "태양 방향을 수평으로 회전시켜 그림자와 역광 각도를 변경합니다.",
        pt: "Gira a direção do sol horizontalmente para alterar o ângulo das sombras.",
        ru: "Поворачивает направление солнца по горизонтали для изменения угла теней.",
        th: "หมุนทิศทางดวงอาทิตย์ในแนวนอนเพื่อเปลี่ยนมุมเงาและแสงย้อน",
        vi: "Xoay hướng mặt trời theo chiều ngang để thay đổi góc đổ bóng và ánh sáng.",
    }),
};

function registerMenu() {
    const menu = globalThis.PBZModsMenu || (globalThis.PBZModsMenu = []);
    menu.push({
        id: MOD_ID,
        title: T.title,
        description: T.desc,
        version: VERSION,
        file: SETTINGS_FILE,
        settings: [
            {
                key: "enabled",
                type: "toggle",
                label: T.enabledLabel,
                default: DEFAULT_CONFIG.enabled,
                help: T.enabledHelp,
            },
            {
                key: "weatherPreset",
                type: "choice",
                label: T.weatherLabel,
                default: DEFAULT_CONFIG.weatherPreset,
                options: [
                    { value: "default",           label: T.mapDefault },
                    { value: "Clear_Skies",       label: T.clearSkies },
                    { value: "Partly_Cloudy",     label: T.partlyCloudy },
                    { value: "Cloudy",            label: T.cloudy },
                    { value: "Overcast",          label: T.overcast },
                    { value: "Foggy",             label: T.foggy },
                    { value: "Rain_Light",        label: T.rainLight },
                    { value: "Rain",              label: T.rain },
                    { value: "Rain_Thunderstorm", label: T.thunderstorm },
                    { value: "Snow_Light",        label: T.snowLight },
                    { value: "Snow",              label: T.snow },
                    { value: "Snow_Blizzard",     label: T.blizzard },
                    { value: "Sand_Dust_Calm",    label: T.dusty },
                    { value: "Sand_Dust_Storm",   label: T.sandstorm },
                ],
                help: T.weatherHelp,
            },
            {
                key: "timePreset",
                type: "choice",
                label: T.timeLabel,
                default: DEFAULT_CONFIG.timePreset,
                options: [
                    { value: "default", label: T.mapDefault },
                    { value: "580",     label: T.dawn },
                    { value: "800",     label: T.morning },
                    { value: "1200",    label: T.noon },
                    { value: "1550",    label: T.afternoon },
                    { value: "1760",    label: T.sunset },
                    { value: "1900",    label: T.dusk },
                    { value: "2250",    label: T.night },
                ],
                help: T.timeHelp,
            },
            {
                key: "sunIntensity",
                type: "number",
                label: T.sunLabel,
                min: 0,
                max: 4,
                step: 0.1,
                default: DEFAULT_CONFIG.sunIntensity,
                help: T.sunHelp,
            },
            {
                key: "skyIntensity",
                type: "number",
                label: T.skyLabel,
                min: 0,
                max: 4,
                step: 0.1,
                default: DEFAULT_CONFIG.skyIntensity,
                help: T.skyHelp,
            },
            {
                key: "fogScale",
                type: "number",
                label: T.fogLabel,
                min: 0,
                max: 2,
                step: 0.1,
                default: DEFAULT_CONFIG.fogScale,
                help: T.fogHelp,
            },
            {
                key: "saturation",
                type: "number",
                label: T.satLabel,
                min: 0.2,
                max: 2.0,
                step: 0.05,
                default: DEFAULT_CONFIG.saturation,
                help: T.satHelp,
            },
            {
                key: "dryGround",
                type: "toggle",
                label: T.dryLabel,
                default: DEFAULT_CONFIG.dryGround,
                help: T.dryHelp,
            },
            {
                key: "sunAngleOffset",
                type: "number",
                label: T.yawLabel,
                min: -180,
                max: 180,
                step: 15,
                default: DEFAULT_CONFIG.sunAngleOffset,
                help: T.yawHelp,
            },
        ],
        onChange: (key, value) => {
            applyConfigValue(key, value);
            applyAll(true);
        },
    });
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

function stop() {
    if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
    const ctx = getWorldContext();
    if (ctx) {
        safeCall(() => restoreOriginal(ctx));
    }
    exports.ready = false;
}

exports.stop = stop;
exports.ready = false;

log(`=== ${MOD_ID} ${VERSION} starting ===`);
loadSettingsFromDisk();
registerMenu();

pollTimer = setInterval(() => {
    try { applyAll(false); } catch (e) { log("Poll error: " + e); }
}, 1500);

exports.ready = true;
