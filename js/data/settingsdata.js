/* =========================================================
   Settings data (Part 13): every setting the game offers, its
   section, type, range/options, default, description and the
   platforms it applies to. SettingsManager validates saved
   values against this schema, SettingsUI draws the menu from
   it, and each entry is applied by the system it names
   (see SettingsManager.apply). Labels are English here; the
   Bangla text comes from LANG (js/data/lang.js) by key.
   ========================================================= */
const SETTINGS_SECTIONS = [
  ['graphics', '🖥', 'Graphics'], ['audio', '🔊', 'Audio'], ['controls', '🎮', 'Controls'], ['camera', '🎥', 'Camera'],
  ['gameplay', '🧭', 'Gameplay'], ['combat', '⚔', 'Combat'], ['accessibility', '♿', 'Accessibility'], ['language', '🌐', 'Language'], ['performance', '⚡', 'Performance'],
];

/* graphics presets — what each quality level sets (resolution scale and anti-aliasing are chosen separately) */
const GRAPHICS_PRESETS = {
  low: { shadowQuality: 'off', lightingQuality: 'low', effectsQuality: 'low', foliageQuality: 'low', viewDistance: 190 },
  medium: { shadowQuality: 'low', lightingQuality: 'medium', effectsQuality: 'medium', foliageQuality: 'medium', viewDistance: 260 },
  high: { shadowQuality: 'medium', lightingQuality: 'high', effectsQuality: 'high', foliageQuality: 'high', viewDistance: 340 },
  ultra: { shadowQuality: 'ultra', lightingQuality: 'high', effectsQuality: 'high', foliageQuality: 'ultra', viewDistance: 460 },
};
const GRAPHICS_KEYS = ['shadowQuality', 'lightingQuality', 'effectsQuality', 'foliageQuality', 'viewDistance'];
/* what each level means to the renderer */
const SHADOW_LEVELS = { off: { on: false, size: 1024, taps: 1 }, low: { on: true, size: 1024, taps: 1 }, medium: { on: true, size: 2048, taps: 4 }, high: { on: true, size: 2048, taps: 9 }, ultra: { on: true, size: 4096, taps: 9 } };
const LIGHT_LEVELS = { low: 1, medium: 2, high: 4 }; // point lights (campfires, torches) lit per frame
const EFFECT_LEVELS = { low: { particles: 0.35, sparks: 0, clouds: 6 }, medium: { particles: 0.7, sparks: 0.5, clouds: 10 }, high: { particles: 1, sparks: 1, clouds: 16 } };
const FOLIAGE_LEVELS = { low: { grass: 1, shrubs: false }, medium: { grass: 2, shrubs: true }, high: { grass: 3, shrubs: true }, ultra: { grass: 4, shrubs: true } }; // grass layers of 4

/* performance presets */
const PERF_PRESETS = {
  quality: { fpsLimit: 0, shadowRate: 1, hudRate: 'normal', menuFps: false },
  balanced: { fpsLimit: 60, shadowRate: 1, hudRate: 'normal', menuFps: true },
  battery: { fpsLimit: 30, shadowRate: 2, hudRate: 'low', menuFps: true },
};
const PERF_KEYS = ['fpsLimit', 'shadowRate', 'hudRate', 'menuFps'];

/* rebindable actions. ctx decides which other actions a key may clash with:
   'global' actions work everywhere, 'foot' while walking, 'build' in Build Mode, 'vehicle' while driving */
const ACTIONS = [
  { id: 'forward', ctx: 'foot', def: 'KeyW', label: 'Move forward', group: 'Movement' },
  { id: 'back', ctx: 'foot', def: 'KeyS', label: 'Move backward', group: 'Movement' },
  { id: 'left', ctx: 'foot', def: 'KeyA', label: 'Move left', group: 'Movement' },
  { id: 'right', ctx: 'foot', def: 'KeyD', label: 'Move right', group: 'Movement' },
  { id: 'jump', ctx: 'foot', def: 'Space', label: 'Jump', group: 'Movement' },
  { id: 'sprint', ctx: 'foot', def: 'ShiftLeft', label: 'Sprint', group: 'Movement', toggle: 'toggleSprint' },
  { id: 'crouch', ctx: 'foot', def: 'KeyC', label: 'Crouch', group: 'Movement', toggle: 'toggleCrouch' },
  { id: 'interact', ctx: 'foot', def: 'KeyE', label: 'Interact / gather', group: 'Actions' },
  { id: 'alt', ctx: 'foot', def: 'KeyQ', label: 'Secondary action', group: 'Actions' },
  { id: 'useItem', ctx: 'foot', def: 'KeyF', label: 'Use item (eat, drink, read)', group: 'Actions' },
  { id: 'holster', ctx: 'foot', def: 'KeyH', label: 'Put away tool', group: 'Actions' },
  { id: 'emote', ctx: 'foot', def: 'KeyG', label: 'Emote wheel', group: 'Actions' },
  { id: 'observe', ctx: 'foot', def: 'KeyV', label: 'Observe wildlife', group: 'Actions', toggle: 'toggleObserve' },
  // Part 21: combat (attack = left mouse button; hold it for a heavy attack; right mouse button also blocks)
  { id: 'block', ctx: 'foot', def: 'KeyR', label: 'Block (or hold right mouse)', group: 'Combat', toggle: 'toggleBlock' },
  { id: 'dodge', ctx: 'foot', def: 'KeyX', label: 'Dodge (with a direction key)', group: 'Combat' },
  { id: 'heavy', ctx: 'foot', def: 'KeyP', label: 'Heavy attack (or hold left mouse)', group: 'Combat' },
  { id: 'weaponSwap', ctx: 'foot', def: 'KeyU', label: 'Switch weapon / fists', group: 'Combat' },
  { id: 'combatMenu', ctx: 'global', def: 'F2', label: 'Combat & sparring', group: 'Menus' },
  { id: 'map', ctx: 'foot', def: 'KeyM', label: 'Map', group: 'Menus' },
  { id: 'inventory', ctx: 'global', def: 'Tab', label: 'Inventory', group: 'Menus' },
  { id: 'crafting', ctx: 'global', def: 'KeyI', label: 'Crafting', group: 'Menus' },
  { id: 'build', ctx: 'global', def: 'KeyB', label: 'Build mode', group: 'Menus' },
  { id: 'journal', ctx: 'global', def: 'KeyJ', label: 'Journal', group: 'Menus' },
  { id: 'progress', ctx: 'global', def: 'KeyK', label: 'Progression', group: 'Menus' },
  { id: 'forecast', ctx: 'global', def: 'KeyL', label: 'Weather & season forecast', group: 'Menus' }, // Part 16
  { id: 'security', ctx: 'global', def: 'KeyZ', label: 'Security & raids', group: 'Menus' }, // Part 17
  { id: 'territory', ctx: 'global', def: 'KeyY', label: 'Clan territory & wars', group: 'Menus' }, // Part 18
  { id: 'market', ctx: 'global', def: 'Period', label: 'Marketplace', group: 'Menus' }, // Part 23/24
  { id: 'expedition', ctx: 'global', def: 'Comma', label: 'Expedition journal', group: 'Menus' }, // Parts 25/26
  { id: 'chat', ctx: 'global', def: 'KeyT', label: 'Chat', group: 'Menus' },
  { id: 'social', ctx: 'global', def: 'KeyO', label: 'Friends & social', group: 'Menus' },
  { id: 'notifs', ctx: 'global', def: 'KeyN', label: 'Notifications', group: 'Menus' },
  { id: 'rotate', ctx: 'build', def: 'KeyR', label: 'Rotate piece', group: 'Build mode' },
  { id: 'grid', ctx: 'build', def: 'KeyG', label: 'Grid snapping', group: 'Build mode' },
  { id: 'bUpgrade', ctx: 'build', def: 'KeyU', label: 'Upgrade structure', group: 'Build mode' },
  { id: 'bRepair', ctx: 'build', def: 'KeyF', label: 'Repair structure', group: 'Build mode' },
  { id: 'bMove', ctx: 'build', def: 'KeyM', label: 'Move structure', group: 'Build mode' },
  { id: 'bRemove', ctx: 'build', def: 'KeyX', label: 'Remove structure', group: 'Build mode' },
  { id: 'bPaint', ctx: 'build', def: 'KeyP', label: 'Paint structure', group: 'Build mode' },
  { id: 'vAccel', ctx: 'vehicle', def: 'KeyW', label: 'Accelerate', group: 'Vehicle' },
  { id: 'vBrake', ctx: 'vehicle', def: 'KeyS', label: 'Brake / reverse', group: 'Vehicle' },
  { id: 'vLeft', ctx: 'vehicle', def: 'KeyA', label: 'Steer left', group: 'Vehicle' },
  { id: 'vRight', ctx: 'vehicle', def: 'KeyD', label: 'Steer right', group: 'Vehicle' },
  { id: 'vHandbrake', ctx: 'vehicle', def: 'Space', label: 'Handbrake', group: 'Vehicle' },
  { id: 'vExit', ctx: 'vehicle', def: 'KeyE', label: 'Exit vehicle', group: 'Vehicle' },
  { id: 'vEngine', ctx: 'vehicle', def: 'KeyR', label: 'Engine on / off', group: 'Vehicle' }, // Part 22
  { id: 'vHorn', ctx: 'vehicle', def: 'KeyH', label: 'Horn / bell', group: 'Vehicle' },
  { id: 'vLookBack', ctx: 'vehicle', def: 'KeyC', label: 'Look behind', group: 'Vehicle' },
  { id: 'vehicles', ctx: 'global', def: 'F3', label: 'My vehicles & garages', group: 'Menus' },
];
const ACTION_BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
/* keys that stay fixed: menu/pause, chat send, hotbar slots */
const RESERVED_KEYS = ['Escape', 'Enter', 'NumpadEnter', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'MetaLeft', 'MetaRight', 'F5', 'F11', 'F12'];
const ctxClash = (a, b) => a === b || a === 'global' || b === 'global';
const KEY_NAME = (c) => {
  if (!c) return '—';
  const m = { Space: 'Space', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt', Tab: 'Tab', CapsLock: 'Caps', Backspace: '⌫', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
  return m[c] || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
};

/* touch control buttons (positions are % of the screen; centre of the button) */
const TOUCH_BUTTONS = [
  { id: 'jump', icon: '⤒', label: 'Jump', act: 'jump', pos: [92, 82], foot: true },
  { id: 'interact', icon: '✋', label: 'Interact', act: 'interact', hold: true, pos: [83, 72] },
  { id: 'attack', icon: '⚔', label: 'Attack / use', click: true, pos: [92, 62], foot: true },
  { id: 'sprint', icon: '»', label: 'Sprint', act: 'sprint', latch: true, pos: [83, 90], foot: true },
  { id: 'crouch', icon: '⤓', label: 'Crouch', act: 'crouch', latch: true, pos: [75, 90], foot: true },
  { id: 'useItem', icon: '🍽', label: 'Use item', act: 'useItem', pos: [75, 72], foot: true },
  { id: 'inventory', icon: '🎒', label: 'Inventory', act: 'inventory', pos: [96, 44] },
  { id: 'map', icon: '🗺', label: 'Map', act: 'map', pos: [88, 44] },
  { id: 'build', icon: '🔨', label: 'Build', act: 'build', pos: [80, 44], foot: true },
  { id: 'menu', icon: '☰', label: 'Menu', key: 'Escape', pos: [72, 44] },
  { id: 'emote', icon: '😀', label: 'Emotes', act: 'emote', pos: [64, 44], foot: true }, // Part 14
  // Part 21: combat buttons (shown in combat or with a weapon out; see Combat settings)
  { id: 'heavy', icon: '💥', label: 'Heavy', act: 'heavy', pos: [55, 48], left: [26, 62], combat: true, foot: true },
  { id: 'block', icon: '🛡', label: 'Block', act: 'block', pos: [47, 48], left: [26, 78], combat: true, foot: true },
  { id: 'dodge', icon: '💨', label: 'Dodge', act: 'dodge', pos: [39, 48], left: [33, 44], combat: true, foot: true },
  { id: 'wswap', icon: '🔄', label: 'Weapon', act: 'weaponSwap', pos: [31, 48], left: [33, 28], combat: true, foot: true },
  // Part 22: driving buttons (shown only while driving, in the spots the walking-only buttons leave free)
  { id: 'gas', icon: '⏫', label: 'Gas', act: 'vAccel', hold: true, pos: [92, 80], drive: true },
  { id: 'brake', icon: '⏬', label: 'Brake / reverse', act: 'vBrake', hold: true, pos: [83, 89], drive: true },
  { id: 'handbrake', icon: 'Ⓟ', label: 'Handbrake', act: 'vHandbrake', hold: true, pos: [92, 62], drive: true },
  { id: 'engine', icon: '🔑', label: 'Engine', act: 'vEngine', pos: [74, 89], drive: true },
  { id: 'horn', icon: '📯', label: 'Horn', act: 'vHorn', pos: [74, 72], drive: true },
  { id: 'steerL', icon: '◀', label: 'Steer left', act: 'vLeft', hold: true, pos: [9, 78], drive: true, steer: true },
  { id: 'steerR', icon: '▶', label: 'Steer right', act: 'vRight', hold: true, pos: [23, 78], drive: true, steer: true },
];

/* -------- the settings themselves --------
   type: range | toggle | select | info | action ;  live: applied while you move the slider */
const SETTINGS_SCHEMA = [
  // ---------------- graphics ----------------
  { id: 'quality', sec: 'graphics', type: 'select', def: 'high', opts: ['auto', 'low', 'medium', 'high', 'ultra', 'custom'], label: 'Graphics quality', desc: 'Sets shadows, lighting, effects, foliage and view distance together. Changing one of them yourself switches this to Custom.' },
  { id: 'renderScale', sec: 'graphics', type: 'range', def: 1, min: 0.5, max: 1.5, step: 0.05, fmt: 'res', label: 'Resolution', desc: 'Render resolution relative to your screen. Above 100% is supersampling (sharper, slower). The game always fills the browser window.' },
  { id: 'displayMode', sec: 'graphics', type: 'select', def: 'windowed', opts: ['windowed', 'fullscreen'], label: 'Display mode', desc: 'Windowed keeps the browser frame; Fullscreen fills the whole screen (Esc or F11 leaves it).', needs: 'fullscreen' },
  { id: 'textureQuality', sec: 'graphics', type: 'info', label: 'Texture quality', desc: 'Not applicable: every model in this game is vertex-coloured low-poly geometry without texture images, so there is nothing to scale.', value: 'N/A' },
  { id: 'shadowQuality', sec: 'graphics', type: 'select', def: 'medium', opts: ['off', 'low', 'medium', 'high', 'ultra'], gfx: 1, label: 'Shadow quality', desc: 'Shadow map size and edge softness. Off removes real-time shadows.' },
  { id: 'lightingQuality', sec: 'graphics', type: 'select', def: 'high', opts: ['low', 'medium', 'high'], gfx: 1, label: 'Lighting quality', desc: 'How many nearby lights (campfires, torches, lamps) light the scene at once: 1, 2 or 4.' },
  { id: 'effectsQuality', sec: 'graphics', type: 'select', def: 'high', opts: ['low', 'medium', 'high'], gfx: 1, label: 'Effects quality', desc: 'Rain, snow and ash density, fire sparks and the number of clouds.' },
  { id: 'foliageQuality', sec: 'graphics', type: 'select', def: 'high', opts: ['low', 'medium', 'high', 'ultra'], gfx: 1, label: 'Foliage quality', desc: 'Grass density (25–100%) and decorative shrubs.' },
  { id: 'viewDistance', sec: 'graphics', type: 'range', def: 340, min: 150, max: 600, step: 10, gfx: 1, fmt: 'm', label: 'View distance', desc: 'How far objects are drawn before fading into the fog.' },
  { id: 'winSize', sec: 'graphics', type: 'select', def: 'auto', opts: ['auto', '1280x720', '1600x900', '1920x1080', '2560x1440'], needs: 'desktopApp', label: 'Window size', desc: 'Windows app: size of the game window in Windowed mode. Resolution inside the window is set with the Resolution slider.' }, // two-platform builds
  { id: 'antialias', sec: 'graphics', type: 'select', def: 'on', opts: ['off', 'on'], restart: true, label: 'Anti-aliasing', desc: 'Smooths jagged edges (multisampling). Takes effect after the game reloads.' },
  { id: 'vsync', sec: 'graphics', type: 'info', label: 'VSync', desc: 'Browsers always synchronise drawing with the display, so VSync cannot be turned off here. Use the FPS limit to cap the frame rate.', value: 'Always on' },
  { id: 'fpsLimit', sec: 'graphics', type: 'select', def: 0, opts: [0, 30, 60, 120, 144], perf: 1, label: 'FPS limit', desc: 'Caps the frame rate to save power. Unlimited follows your display.' },
  { id: 'brightness', sec: 'graphics', type: 'range', def: 1, min: 0.6, max: 1.4, step: 0.05, fmt: 'pct', label: 'Brightness', desc: 'Overall brightness of the 3D scene.' },
  { id: 'gamma', sec: 'graphics', type: 'range', def: 1, min: 0.7, max: 1.4, step: 0.05, fmt: 'x', label: 'Gamma', desc: 'Lifts or deepens the dark and middle tones.' },
  { id: 'uiScale', sec: 'graphics', type: 'range', def: 1, min: 0.75, max: 1.5, step: 0.05, fmt: 'pct', label: 'UI scaling', desc: 'Size of the HUD, menus and windows.' },
  { id: 'autoAdjust', sec: 'graphics', type: 'toggle', def: true, label: 'Auto-adjust for low performance', desc: 'If the game runs below 24 FPS for a while, lower the graphics preset one step (once per session). You can raise it again any time.' },
  // ---------------- audio ----------------
  { id: 'masterVol', sec: 'audio', type: 'range', def: 0.9, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'Master volume', desc: 'Everything you hear.', test: 'master' },
  { id: 'musicVol', sec: 'audio', type: 'range', def: 0.6, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'Music volume', desc: 'The generative soundtrack.', test: 'music' },
  { id: 'sfxVol', sec: 'audio', type: 'range', def: 0.8, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'Effects volume', desc: 'Tools, animals, vehicles, building and world effects.', test: 'sfx' },
  { id: 'ambientVol', sec: 'audio', type: 'range', def: 0.8, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'Environment volume', desc: 'Wind, waves, rain, thunder, forest, cave, underwater, birds and crickets.', test: 'ambient' },
  { id: 'charVol', sec: 'audio', type: 'range', def: 0.85, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'Character sound volume', desc: 'Your footsteps, jumps, swimming, eating, drinking and getting hurt.', test: 'char' }, // Parts 27/28
  { id: 'voiceVol', sec: 'audio', type: 'range', def: 0.8, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'Voice volume', desc: 'Dialogue voices (synthesised speech sounds; the game has no recorded voice acting).', test: 'voice' },
  { id: 'uiVol', sec: 'audio', type: 'range', def: 0.7, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'UI sound volume', desc: 'Clicks, menus, notifications and chat.', test: 'ui' },
  { id: 'mute', sec: 'audio', type: 'toggle', def: false, label: 'Mute all sound', desc: 'Silences the game without changing your volume levels.' },
  { id: 'musicOn', sec: 'audio', type: 'toggle', def: true, label: 'Music', desc: 'Turn the soundtrack on or off.' },
  { id: 'ambientOn', sec: 'audio', type: 'toggle', def: true, label: 'Ambient sound', desc: 'Turn wind, waves and wildlife ambience on or off.' },
  { id: 'audioTest', sec: 'audio', type: 'action', label: 'Audio test', desc: 'Plays a short sample on each channel so you can hear your levels.' },
  // ---------------- controls ----------------
  { id: 'mouseSens', sec: 'controls', type: 'range', def: 1, min: 0.2, max: 3, step: 0.05, fmt: 'x', label: 'Mouse sensitivity', desc: 'How far the camera turns per mouse movement.', needs: 'mouse' },
  { id: 'keybinds', sec: 'controls', type: 'keys', label: 'Key bindings', needs: 'keyboard' },
  { id: 'padEnabled', sec: 'controls', type: 'toggle', def: true, label: 'Controller', desc: 'Use a connected gamepad (standard layout: Xbox / PlayStation style).' },
  { id: 'padDeadzone', sec: 'controls', type: 'range', def: 0.2, min: 0.05, max: 0.5, step: 0.01, fmt: 'pct', label: 'Stick dead zone', desc: 'Stick movement ignored around the centre.' },
  { id: 'padLookSens', sec: 'controls', type: 'range', def: 1, min: 0.2, max: 3, step: 0.05, fmt: 'x', label: 'Controller look speed', desc: 'Right stick camera speed.' },
  { id: 'touchMode', sec: 'controls', type: 'select', def: 'auto', opts: ['auto', 'on', 'off'], label: 'Touch controls', desc: 'On-screen joystick and buttons. Auto shows them on touch screens.', needs: 'touch' },
  { id: 'vibration', sec: 'controls', type: 'toggle', def: true, needs: 'touch', label: 'Vibration', desc: 'Short vibration when you take damage or level up (phones that support it).' },
  { id: 'touchSize', sec: 'controls', type: 'range', def: 1, min: 0.7, max: 1.5, step: 0.05, fmt: 'pct', label: 'Button size', desc: 'Size of the touch buttons and joystick.', needs: 'touch' },
  { id: 'touchOpacity', sec: 'controls', type: 'range', def: 0.7, min: 0.2, max: 1, step: 0.05, fmt: 'pct', label: 'Button opacity', desc: 'How see-through the touch controls are.', needs: 'touch' },
  { id: 'touchLookSens', sec: 'controls', type: 'range', def: 1, min: 0.3, max: 3, step: 0.05, fmt: 'x', label: 'Swipe look speed', desc: 'Camera speed when you swipe the right side of the screen.', needs: 'touch' },
  { id: 'touchSteer', sec: 'controls', type: 'select', def: 'stick', opts: ['stick', 'buttons'], label: 'Touch steering', desc: 'Steer vehicles with the joystick, or with ◀ ▶ buttons (the joystick hides while you drive). Gas and brake buttons show in both.', needs: 'touch' }, // Part 22
  { id: 'touchLayout', sec: 'controls', type: 'layout', def: {}, label: 'Button positions', desc: 'Drag the buttons where you want them. Buttons that would cover the HUD are marked.', needs: 'touch' },
  // ---------------- camera ----------------
  { id: 'sensitivity', sec: 'camera', type: 'range', def: 1, min: 0.2, max: 3, step: 0.05, fmt: 'x', label: 'Camera sensitivity', desc: 'Overall camera speed for mouse, controller and touch.' },
  { id: 'sensX', sec: 'camera', type: 'range', def: 1, min: 0.3, max: 2, step: 0.05, fmt: 'x', label: 'Horizontal sensitivity', desc: 'Left–right turning speed.' },
  { id: 'sensY', sec: 'camera', type: 'range', def: 1, min: 0.3, max: 2, step: 0.05, fmt: 'x', label: 'Vertical sensitivity', desc: 'Up–down looking speed.' },
  { id: 'invertY', sec: 'camera', type: 'toggle', def: false, label: 'Invert Y axis', desc: 'Moving the mouse or stick up looks down.' },
  { id: 'camDist', sec: 'camera', type: 'range', def: 5.5, min: 2.2, max: 10, step: 0.1, fmt: 'm1', label: 'Camera distance', desc: 'How far behind your survivor the camera sits (the mouse wheel still zooms).' },
  { id: 'fov', sec: 'camera', type: 'range', def: 70, min: 55, max: 100, step: 1, fmt: 'deg', label: 'Field of view', desc: 'Vertical viewing angle.' },
  { id: 'camShake', sec: 'camera', type: 'toggle', def: true, label: 'Camera shake', desc: 'Shake when you are hurt, in explosions, quakes and crashes.' },
  { id: 'shakeIntensity', sec: 'camera', type: 'range', def: 1, min: 0.1, max: 2, step: 0.05, fmt: 'pct', label: 'Shake intensity', desc: 'How strong the shake is.' },
  { id: 'shoulder', sec: 'camera', type: 'select', def: 'right', opts: ['left', 'center', 'right'], label: 'Third-person shoulder', desc: 'Which side of your survivor the camera looks over.' },
  { id: 'camSmooth', sec: 'camera', type: 'range', def: 0.5, min: 0, max: 1, step: 0.05, fmt: 'pct', label: 'Camera smoothing', desc: 'How softly the camera follows (0 = rigid).' },
  { id: 'vehCamDist', sec: 'camera', type: 'range', def: 1, min: 0.7, max: 1.6, step: 0.05, fmt: 'pct', label: 'Vehicle camera distance', desc: 'Chase camera distance while driving or sailing.' },
  { id: 'vehAutoAlign', sec: 'camera', type: 'toggle', def: true, label: 'Vehicle camera follows direction', desc: 'Swing the camera behind the vehicle when you stop moving the mouse.' },
  { id: 'vehShake', sec: 'camera', type: 'toggle', def: true, label: 'Vehicle camera bumps', desc: 'The chase camera follows the suspension a little on rough ground and landings (Part 22).' },
  { id: 'vehAutoEngine', sec: 'gameplay', type: 'toggle', def: true, label: 'Start the engine when you get in', desc: 'Off: press the Engine key to start it yourself (Part 22).' },
  { id: 'vehSpeedUnit', sec: 'gameplay', type: 'select', def: 'kmh', opts: ['kmh', 'mph'], label: 'Speed unit', desc: 'Vehicle speedometer unit (Part 22).' },
  { id: 'vehSpeedFov', sec: 'camera', type: 'toggle', def: true, label: 'Speed field of view', desc: 'Slightly widen the view at high speed.' },
  // ---------------- gameplay ----------------
  { id: 'difficulty', sec: 'gameplay', type: 'select', def: 'normal', opts: ['easy', 'normal', 'hard'], world: 1, label: 'Difficulty', desc: 'Damage you take, wildlife numbers and resource regrowth. Applies to this single-player world (new worlds start with it). Shared worlds use the server\'s difficulty.' },
  { id: 'survivalDifficulty', sec: 'gameplay', type: 'select', def: 'normal', opts: ['relaxed', 'normal', 'harsh'], world: 1, label: 'Survival difficulty', desc: 'How fast hunger and thirst drop in this single-player world.' },
  { id: 'dayMinutes', sec: 'gameplay', type: 'range', def: null, min: 4, max: 40, step: 1, fmt: 'min', label: 'Day length', desc: 'Real minutes per in-game day in single-player (the default comes from the server).' },
  { id: 'crossplay', sec: 'gameplay', type: 'select', def: 'all', opts: ['all', 'same'], label: 'Cross-platform matchmaking', desc: 'All: Android and PC players are matched together. Same platform: you only queue with players on the same kind of device (phones with phones, PCs with PCs). Shared worlds and friends are always cross-platform.' },
  { id: 'cloudSync', sec: 'gameplay', type: 'toggle', def: true, label: 'Cloud sync', desc: 'With an account and the game server: upload your save to the cloud after saving (at most once a minute). Conflicts are never overwritten silently.' }, // Parts 29–31
  { id: 'introMode', sec: 'gameplay', type: 'select', def: 'always', opts: ['always', 'first', 'off'], label: 'Intro cinematic', desc: 'Always: the full intro at every start. First time: full once, then only the logo. Off: straight to loading. You can always skip it.' }, // Parts 27/28
  { id: 'cineEvents', sec: 'gameplay', type: 'select', def: 'full', opts: ['full', 'cards', 'off'], label: 'Cinematic moments', desc: 'Short camera sequences for a new island, chapters, hidden places and important missions. Cards: title cards only, no camera moves. They never start in danger, in combat, underwater or while driving.' },
  { id: 'hud', sec: 'gameplay', type: 'toggle', def: true, label: 'HUD', desc: 'Show the heads-up display (stats, clock, hotbar…). Danger warnings still appear.' },
  { id: 'hudStatus', sec: 'gameplay', type: 'toggle', def: true, label: 'Player status bars', desc: 'Health, stamina, hunger and thirst bars.' },
  { id: 'minimap', sec: 'gameplay', type: 'toggle', def: true, label: 'Mini-map', desc: 'Small map of explored land around you (top right).' },
  { id: 'minimapRotate', sec: 'gameplay', type: 'toggle', def: true, label: 'Rotate mini-map with camera', desc: 'Off keeps north up.' },
  { id: 'minimapZoom', sec: 'gameplay', type: 'select', def: 'normal', opts: ['near', 'normal', 'far'], label: 'Mini-map zoom', desc: 'How much of the area around you the mini-map shows (50 m, 90 m or 150 m). The + / − buttons on the mini-map change it too.' }, // Part 15
  { id: 'compass', sec: 'gameplay', type: 'toggle', def: true, label: 'Compass', desc: 'Compass strip with markers.' },
  { id: 'hudWeather', sec: 'gameplay', type: 'toggle', def: true, label: 'Weather panel', desc: 'Weather, season, wind and temperatures under the clock. Danger warnings still appear.' }, // Part 16
  { id: 'weatherWarnings', sec: 'gameplay', type: 'toggle', def: true, label: 'Weather forecasts & farming notes', desc: 'Early warnings before severe weather and notes on how the weather affects your crops. Freezing and heat alerts always appear.' }, // Part 16
  { id: 'tempUnit', sec: 'gameplay', type: 'select', def: 'c', opts: ['c', 'f'], label: 'Temperature unit', desc: 'Celsius or Fahrenheit for every temperature shown.' }, // Part 16
  { id: 'objectives', sec: 'gameplay', type: 'toggle', def: true, label: 'Objective tracker', desc: 'Tracked quests and goals (top left).' },
  { id: 'notifyLevel', sec: 'gameplay', type: 'select', def: 'all', opts: ['all', 'important', 'minimal'], label: 'Notifications', desc: 'All messages, important ones only, or warnings and rewards only. Danger alerts always show.' },
  { id: 'hints', sec: 'gameplay', type: 'select', def: 'full', opts: ['full', 'minimal', 'off'], label: 'Interaction hints', desc: 'The prompt that names what you look at and the keys to use it.' },
  { id: 'crosshair', sec: 'gameplay', type: 'select', def: 'dot', opts: ['dot', 'cross', 'circle', 'off'], label: 'Crosshair', desc: 'Centre-screen aiming mark.' },
  { id: 'crosshairSize', sec: 'gameplay', type: 'range', def: 1, min: 0.5, max: 2.5, step: 0.1, fmt: 'pct', label: 'Crosshair size', desc: 'Size of the crosshair.' },
  { id: 'autosave', sec: 'gameplay', type: 'select', def: 2, opts: [1, 2, 5, 10, 0], label: 'Autosave', desc: 'How often your single-player world saves itself (minutes). The game also saves when you sleep, quit or close the page.' },
  { id: 'camRecenter', sec: 'gameplay', type: 'toggle', def: false, label: 'Camera re-centres when walking', desc: 'Swing the camera behind you when you walk without moving the mouse for 2 seconds.' },
  { id: 'gps', sec: 'gameplay', type: 'toggle', def: true, label: 'Waypoint guidance', desc: 'Direction and distance to your map waypoint.' },
  { id: 'survivalAlerts', sec: 'gameplay', type: 'toggle', def: true, label: 'Survival reminders', desc: 'Early reminders when hunger and thirst start dropping. Critical warnings (starving, dehydrated) always show.' },
  // ---------------- combat (Part 21) ----------------
  { id: 'combatButtons', sec: 'combat', type: 'select', def: 'auto', opts: ['auto', 'always', 'off'], label: 'Touch combat buttons', desc: 'Heavy, block, dodge and weapon buttons. Auto shows them while you fight or hold a weapon.', needs: 'touch' },
  { id: 'combatHand', sec: 'combat', type: 'select', def: 'right', opts: ['right', 'left'], label: 'Combat button side', desc: 'Puts the combat buttons on the right or left of the screen (you can still drag them in Button positions).', needs: 'touch' },
  { id: 'heavyHold', sec: 'combat', type: 'toggle', def: true, label: 'Hold attack for a heavy attack', desc: 'Holding the attack button / left mouse button charges a heavy attack. Off: heavy attacks only with their own key or button.' },
  { id: 'aimAssist', sec: 'combat', type: 'toggle', def: true, label: 'Turn toward the target', desc: 'When you attack, your survivor turns a little toward the nearest target in front (helps on touch screens).' },
  { id: 'combatFx', sec: 'combat', type: 'select', def: 'full', opts: ['full', 'subtle', 'off'], label: 'Combat visual effects', desc: 'Impact puffs, hit flashes and the short hit pause. Subtle keeps only small puffs.' },
  { id: 'hitNumbers', sec: 'combat', type: 'toggle', def: true, label: 'Damage numbers', desc: 'Small numbers and words (Blocked, Dodged) where hits land.' },
  { id: 'combatVol', sec: 'combat', type: 'range', def: 1, min: 0, max: 1, step: 0.05, fmt: 'pct', live: 1, label: 'Combat sound volume', desc: 'Swings, hits, blocks and dodges (part of the sound effects volume).' },
  { id: 'targetBars', sec: 'combat', type: 'toggle', def: true, label: 'Enemy health bars', desc: 'Health bar of the enemy you are fighting and of players in a match.' },
  // ---------------- accessibility ----------------
  { id: 'subtitles', sec: 'accessibility', type: 'toggle', def: true, label: 'Subtitles', desc: 'Captions in cinematics and speech bubbles over characters. The dialogue window always shows its text (the game has no voice acting).' }, // Parts 27/28
  { id: 'typeSpeed', sec: 'accessibility', type: 'select', def: 'normal', opts: ['instant', 'fast', 'normal', 'slow'], label: 'Dialogue text speed', desc: 'How fast dialogue text appears. Instant shows whole lines at once.' },
  { id: 'textSize', sec: 'accessibility', type: 'range', def: 1, min: 0.85, max: 1.6, step: 0.05, fmt: 'pct', label: 'Text size', desc: 'Text in windows, dialogue, prompts and messages.' },
  { id: 'uiScale', sec: 'accessibility', type: 'ref', label: 'UI scaling' },
  { id: 'subtitleSize', sec: 'accessibility', type: 'range', def: 1, min: 0.8, max: 2, step: 0.05, fmt: 'pct', label: 'Subtitle size', desc: 'The game has no voice-over; this sizes NPC speech bubbles, dialogue lines and story narration.' },
  { id: 'subtitleBg', sec: 'accessibility', type: 'select', def: 'dim', opts: ['off', 'dim', 'solid'], label: 'Subtitle background', desc: 'Backing behind speech and narration text.' },
  { id: 'highContrast', sec: 'accessibility', type: 'toggle', def: false, label: 'High contrast', desc: 'Opaque panels, white borders and brighter text.' },
  { id: 'colorblind', sec: 'accessibility', type: 'select', def: 'off', opts: ['off', 'protanopia', 'deuteranopia', 'tritanopia'], label: 'Colour-blind friendly UI', desc: 'Changes the UI colours for good/bad, status bars, rarities and markers to pairs you can tell apart.' },
  { id: 'reduceCamera', sec: 'accessibility', type: 'toggle', def: false, label: 'Reduced camera movement', desc: 'No camera shake, no automatic camera swings, no speed field of view.' },
  { id: 'reduceEffects', sec: 'accessibility', type: 'toggle', def: false, label: 'Reduced screen effects', desc: 'No lightning flashes or red hurt flash; lighter rain and snow.' },
  { id: 'reduceMotion', sec: 'accessibility', type: 'toggle', def: false, label: 'Motion reduction', desc: 'Turns off menu animations, sliding panels, cinematic camera moves and the level-up animation.' },
  { id: 'toggleSprint', sec: 'accessibility', type: 'toggle', def: false, label: 'Toggle sprint', desc: 'Press once to sprint instead of holding the key.' },
  { id: 'toggleCrouch', sec: 'accessibility', type: 'toggle', def: false, label: 'Toggle crouch', desc: 'Press once to crouch instead of holding.' },
  { id: 'toggleObserve', sec: 'accessibility', type: 'toggle', def: false, label: 'Toggle observe', desc: 'Press once to observe wildlife instead of holding.' },
  { id: 'toggleBlock', sec: 'accessibility', type: 'toggle', def: false, label: 'Toggle block', desc: 'Press block once to raise your guard and again to lower it, instead of holding (Part 21).' },
  { id: 'slowCombat', sec: 'accessibility', type: 'toggle', def: false, label: 'Longer enemy warnings', desc: 'Enemies wind up their attacks 50 % longer, giving more time to block or dodge (single-player and AI enemies; sparring rules stay equal for everyone).' },
  { id: 'tapGather', sec: 'accessibility', type: 'toggle', def: false, label: 'Tap to gather', desc: 'Press interact once to keep chopping/mining; press again or look away to stop.' },
  { id: 'clearPrompts', sec: 'accessibility', type: 'toggle', def: false, label: 'Clear interaction prompts', desc: 'Larger, high-contrast prompts with spelled-out key names.' },
  { id: 'readableFont', sec: 'accessibility', type: 'toggle', def: false, label: 'Readable menus', desc: 'Normal letter spacing and case, heavier text and more line spacing in menus.' },
  { id: 'keyboardNav', sec: 'accessibility', type: 'toggle', def: true, label: 'Keyboard navigation', desc: 'Visible focus outline; Tab / Shift+Tab and arrow keys move through menus, Enter or Space selects.' },
  // ---------------- language ----------------
  { id: 'lang', sec: 'language', type: 'select', def: 'en', opts: ['en', 'bn', 'de'], label: 'Language', desc: 'Menus, settings, HUD, notifications, prompts and translated item names. Text without a translation yet is shown in English.' },
  // ---------------- performance ----------------
  { id: 'perfPreset', sec: 'performance', type: 'select', def: 'quality', opts: ['quality', 'balanced', 'battery', 'custom'], label: 'Performance preset', desc: 'Quality: no limits. Balanced: 60 FPS cap. Battery saver: 30 FPS, shadows every 2nd frame, slower HUD refresh.' },
  { id: 'fpsLimit', sec: 'performance', type: 'ref', label: 'FPS limit' },
  { id: 'showFps', sec: 'performance', type: 'toggle', def: false, label: 'FPS monitor', desc: 'Frame rate, frame time, draw calls and memory (where the browser reports it).' },
  { id: 'shadowRate', sec: 'performance', type: 'select', def: 1, opts: [1, 2, 3], perf: 1, label: 'Shadow update rate', desc: 'Redraw the shadow map every frame, every 2nd or every 3rd frame.' },
  { id: 'hudRate', sec: 'performance', type: 'select', def: 'normal', opts: ['normal', 'low'], perf: 1, label: 'HUD refresh', desc: 'Normal: 10 times a second. Low: 4 times a second (less CPU).' },
  { id: 'menuFps', sec: 'performance', type: 'toggle', def: false, perf: 1, label: 'Low-power menus', desc: 'Cap the frame rate to 30 in menus and the lobby.' },
  { id: 'batteryAuto', sec: 'performance', type: 'toggle', def: true, label: 'Battery saver when low', desc: 'Switch to the Battery saver preset below 20% battery while unplugged (when the device reports its battery).', needs: 'battery' },
  { id: 'adaptiveRes', sec: 'performance', type: 'toggle', def: false, label: 'Adaptive resolution', desc: 'Lowers the render resolution step by step when the frame rate stays below the cap for 20 seconds or more (phones heating up), and raises it again when it is steady. Never goes above your Resolution setting. On by default on Android.' }, // two-platform builds
  { id: 'platformInfo', sec: 'performance', type: 'info', label: 'Platform', value: '' },
  { id: 'autoAdjust', sec: 'performance', type: 'ref', label: 'Auto-adjust' },
];
/* two-platform builds: platform ids the server accepts, and the kind used for optional same-platform matchmaking */
const PLATFORM_KIND = { android: 'mobile', windows: 'pc', 'mobile-web': 'mobile', 'desktop-web': 'pc' };
const SETTING_BY_ID = {};
for (const S of SETTINGS_SCHEMA) if (S.type !== 'ref') SETTING_BY_ID[S.id] = S;
/* two-platform builds: settings that belong to the device, not the account. A cloud restore on another
   device (Android ↔ PC) keeps these as they are, so a phone never receives PC graphics or a PC never gets
   touch-button layouts; everything else (language, audio, camera, gameplay, accessibility, combat, key
   bindings, mouse sensitivity) follows the account. */
const DEVICE_LOCAL_EXTRA = ['vibration', 'detected', 'touchLayout', 'winSize', 'displayMode'];
function settingIsDeviceLocal(k) { const S = SETTING_BY_ID[k]; return (S && (S.sec === 'graphics' || S.sec === 'performance')) || /^touch/.test(k) || DEVICE_LOCAL_EXTRA.includes(k) || PERF_KEYS.includes(k) || GRAPHICS_KEYS.includes(k); }
