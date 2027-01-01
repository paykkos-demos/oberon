local wezterm = require 'wezterm'
local act = wezterm.action
local config = wezterm.config_builder()

local windows = wezterm.target_triple:find 'windows' ~= nil
local mac = wezterm.target_triple:find 'apple' ~= nil
local program = windows and '\\bin\\oberon.exe' or '/oberon'

config.default_prog = { wezterm.executable_dir .. program }
config.initial_cols = 120
config.initial_rows = 45
config.window_padding = { left = 0, right = 0, top = 0, bottom = 0 }
config.colors = { background = '#1a1b26' }
config.enable_tab_bar = false
config.adjust_window_size_when_changing_font_size = false
config.exit_behavior = 'Close'
config.window_close_confirmation = 'NeverPrompt'
config.check_for_updates = false
config.audible_bell = 'Disabled'
config.hyperlink_rules = {}

local fallback_fonts = { 'Noto Sans CJK JP', 'Noto Sans CJK SC', 'Noto Sans CJK KR' }
if mac then
  fallback_fonts = { 'Hiragino Sans', 'PingFang SC', 'Apple SD Gothic Neo' }
elseif windows then
  fallback_fonts = { 'Yu Gothic UI', 'Microsoft YaHei UI', 'Malgun Gothic' }
end
config.font = wezterm.font_with_fallback { 'JetBrains Mono', table.unpack(fallback_fonts) }
config.harfbuzz_features = { 'calt=0', 'clig=0', 'liga=0' }
config.warn_about_missing_glyphs = false

config.enable_kitty_keyboard = true
config.swallow_mouse_click_on_window_focus = false
config.bypass_mouse_reporting_modifiers = 'CTRL|ALT|SHIFT'

config.disable_default_key_bindings = true
local primary = mac and 'CMD' or 'CTRL'
config.keys = {
  { key = 'v', mods = primary, action = act.PasteFrom 'Clipboard' },
  { key = '=', mods = primary, action = act.IncreaseFontSize },
  { key = '+', mods = primary, action = act.IncreaseFontSize },
  { key = '+', mods = primary .. '|SHIFT', action = act.IncreaseFontSize },
  { key = '-', mods = primary, action = act.DecreaseFontSize },
  { key = '0', mods = primary, action = act.ResetFontSize },
}
if mac then
  table.insert(config.keys, { key = 'q', mods = 'CMD', action = act.SendString '\x1b[113;9u' })
  table.insert(config.keys, { key = 'w', mods = 'CMD', action = act.SendString '\x1b[119;9u' })
  table.insert(config.keys, { key = 'o', mods = 'CMD', action = act.SendString '\x1b[111;9u' })
  table.insert(config.keys, { key = 's', mods = 'CMD', action = act.SendString '\x1b[115;9u' })
  table.insert(config.keys, { key = 'phys:S', mods = 'CMD|OPT', action = act.SendString '\x1b[115;11u' })
  table.insert(config.keys, { key = 'x', mods = 'CMD', action = act.SendString '\x1b[120;9u' })
  table.insert(config.keys, { key = 'c', mods = 'CMD', action = act.SendString '\x1b[99;9u' })
  table.insert(config.keys, { key = 'a', mods = 'CMD', action = act.SendString '\x1b[97;9u' })
  table.insert(config.keys, { key = 'z', mods = 'CMD', action = act.SendString '\x1b[122;9u' })
  table.insert(config.keys, { key = 'z', mods = 'CMD|SHIFT', action = act.SendString '\x1b[122;10u' })
  table.insert(config.keys, { key = 'h', mods = 'CMD', action = act.HideApplication })
  table.insert(config.keys, { key = 'm', mods = 'CMD', action = act.Hide })
  table.insert(config.keys, { key = 'f', mods = 'CMD|CTRL', action = act.ToggleFullScreen })
end

if mac then
  local modifiers = {
    { name = 'SHIFT', press = '\x1b[57441;2u', release = '\x1b[57441;1:3u', held = false },
    { name = 'CTRL', press = '\x1b[57442;5u', release = '\x1b[57442;1:3u', held = false },
    { name = 'SUPER', press = '\x1b[57444;9u', release = '\x1b[57444;1:3u', held = false },
  }
  wezterm.on('update-status', function(window, pane)
    local pressed = window:keyboard_modifiers()
    for _, modifier in ipairs(modifiers) do
      local held = pressed:find(modifier.name) ~= nil
      if held ~= modifier.held then
        modifier.held = held
        pane:send_text(held and modifier.press or modifier.release)
      end
    end
  end)
end

wezterm.on('format-window-title', function()
  return 'Oberon'
end)

return config
