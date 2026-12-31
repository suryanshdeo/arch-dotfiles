import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import Gio from "gi://Gio";
import GObject from "gi://GObject";
import St from "gi://St";
import {
  QuickMenuToggle,
  SystemIndicator,
} from "resource:///org/gnome/shell/ui/quickSettings.js";
import { Slider } from "resource:///org/gnome/shell/ui/slider.js";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import * as PopupMenu from "resource:///org/gnome/shell/ui/popupMenu.js";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";

const PROFILES = [
  {
    id: "Quiet",
    label: "Quiet",
    iconName: "power-profile-power-saver-symbolic",
  },
  {
    id: "Balanced",
    label: "Balanced",
    iconName: "power-profile-balanced-symbolic",
  },
  {
    id: "Performance",
    label: "Performance",
    iconName: "power-profile-performance-symbolic",
  },
];

const PROFILE_MAP = new Map(PROFILES.map((p) => [p.id, p]));
const DBUS_PROFILE_MAP = new Map([
  [0, "Balanced"],
  [1, "Performance"],
  [2, "Quiet"],
]);
const AURA_MODE_MAP = new Map([
  [0, "Static"],
  [1, "Breathe"],
  [2, "Rainbow Cycle"],
  [3, "Rainbow Wave"],
  [10, "Pulse"],
  [12, "Flash"],
]);
const AURA_OBJECT_PATH = "/xyz/ljones/aura/tuf";
const AURA_INTERFACE = "xyz.ljones.Aura";
const BATTERY_MIN = 20;
const BATTERY_MAX = 100;
const BATTERY_STEP = 5;
const BATTERY_DEBOUNCE_MS = 300;
const RETRY_DELAY_MS = 1000;
const MAX_RETRIES = 3;

function parseProfileOutput(output) {
  if (!output) return null;

  // asusctl 6.x prints: "Active profile: Quiet" (older versions may say "Active profile is Quiet")
  const match = output.match(/active\s+profile(?:\s+is)?[^a-z]*([a-z]+)/i);
  const token = (match ? match[1] : output.trim()).toLowerCase();

  if (token === "quiet" || token === "lowpower") return "Quiet";
  if (token === "balanced") return "Balanced";
  if (token === "performance") return "Performance";
  return null;
}

function parseBatteryLimitOutput(output) {
  if (!output) return null;

  // asusctl 6.x prints: "Current battery charge limit: 80"
  const match = output.match(/(\d{1,3})/);
  if (!match) return null;

  const value = Number.parseInt(match[1], 10);
  if (Number.isNaN(value) || value < BATTERY_MIN || value > BATTERY_MAX) {
    return null;
  }
  return value;
}

function sliderToBatteryLimit(value) {
  const clamped = Math.min(1, Math.max(0, value));
  const raw = BATTERY_MIN + clamped * (BATTERY_MAX - BATTERY_MIN);
  const snapped = Math.round(raw / BATTERY_STEP) * BATTERY_STEP;
  return Math.min(BATTERY_MAX, Math.max(BATTERY_MIN, snapped));
}

function batteryLimitToSlider(limit) {
  const clamped = Math.min(BATTERY_MAX, Math.max(BATTERY_MIN, limit));
  return (clamped - BATTERY_MIN) / (BATTERY_MAX - BATTERY_MIN);
}

const ProfileToggle = GObject.registerClass(
  class ProfileToggle extends QuickMenuToggle {
    _init() {
      super._init({
        title: "Power Mode",
        subtitle: "Loading…",
        iconName: "power-profile-balanced-symbolic",
      });

      this._destroyed = false;
      this._busy = false;
      this._batteryBusy = false;
      this._activeProfile = null;
      this._batteryLimit = null;
      this._updatingSlider = false;
      this._draggingSlider = false;
      this._profileItems = new Map();
      this._retryTimeoutIds = new Set();
      this._batteryDebounceId = null;
      this._dbusSignalId = 0;
      this._auraSignalId = 0;
      this._activeAuraMode = null;

      this.menu.setHeader(
        Gio.ThemedIcon.new("power-profile-balanced-symbolic"),
        "Power Mode",
        "ASUS Platform Profile"
      );

      this._profileSection = new PopupMenu.PopupMenuSection();
      this.menu.addMenuItem(this._profileSection);

      for (const profile of PROFILES) {
        const item = new PopupMenu.PopupImageMenuItem(
          profile.label,
          profile.iconName
        );
        item.connect("activate", () => {
          this._setProfile(profile.id);
        });
        this._profileItems.set(profile.id, item);
        this._profileSection.addMenuItem(item);
      }

      this._buildBatteryLimitSection();

      this._clickedId = this.connect("clicked", () => {
        this._cycleProfile();
      });

      this._menuOpenId = this.menu.connect("open-state-changed", (_menu, isOpen) => {
        if (isOpen) {
          this._fetchCurrentProfile();
          this._fetchBatteryLimit();
        }
      });

      this._subscribeToDBus();
      this._fetchCurrentProfile();
      this._fetchBatteryLimit();
    }

    _buildBatteryLimitSection() {
      this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

      const labelItem = new PopupMenu.PopupBaseMenuItem({
        reactive: false,
        can_focus: false,
      });
      const titleLabel = new St.Label({
        text: "Charge Limit",
        x_expand: true,
        y_align: Clutter.ActorAlign.CENTER,
      });
      this._batteryValueLabel = new St.Label({
        text: "…",
        y_align: Clutter.ActorAlign.CENTER,
      });
      labelItem.add_child(titleLabel);
      labelItem.add_child(this._batteryValueLabel);
      this.menu.addMenuItem(labelItem);

      const sliderItem = new PopupMenu.PopupBaseMenuItem({
        activate: false,
      });
      const batteryIcon = new St.Icon({
        icon_name: "battery-symbolic",
        style_class: "popup-menu-icon",
      });
      this._batterySlider = new Slider(batteryLimitToSlider(80));
      this._batterySlider.x_expand = true;

      this._sliderDragBeginId = this._batterySlider.connect("drag-begin", () => {
        this._draggingSlider = true;
        this._clearBatteryDebounce();
      });

      this._sliderValueId = this._batterySlider.connect("notify::value", () => {
        if (this._updatingSlider || this._destroyed) return;

        const limit = sliderToBatteryLimit(this._batterySlider.value);
        this._batteryValueLabel.text = `${limit}%`;

        if (!this._draggingSlider) {
          this._scheduleBatteryLimit(limit);
        }
      });

      this._sliderDragEndId = this._batterySlider.connect("drag-end", () => {
        this._draggingSlider = false;
        if (this._destroyed) return;

        const limit = sliderToBatteryLimit(this._batterySlider.value);
        this._setSliderPosition(limit);
        this._setBatteryLimit(limit);
      });

      sliderItem.add_child(batteryIcon);
      sliderItem.add_child(this._batterySlider);
      this.menu.addMenuItem(sliderItem);
    }

    _subscribeToDBus() {
      try {
        this._dbusConnection = Gio.DBus.system;
        this._dbusSignalId = this._dbusConnection.signal_subscribe(
          null,
          "org.freedesktop.DBus.Properties",
          "PropertiesChanged",
          "/xyz/ljones",
          "xyz.ljones.Platform",
          Gio.DBusSignalFlags.NONE,
          (_conn, _sender, _path, _iface, _signal, params) => {
            if (!this._destroyed) {
              this._onPropertiesChanged(params);
            }
          }
        );
      } catch (_e) {
        // Fallback: open-state-changed and click still refresh via asusctl
        this._dbusSignalId = 0;
      }

      try {
        this._auraSignalId = this._dbusConnection.signal_subscribe(
          null,
          "org.freedesktop.DBus.Properties",
          "PropertiesChanged",
          AURA_OBJECT_PATH,
          AURA_INTERFACE,
          Gio.DBusSignalFlags.NONE,
          (_conn, _sender, _path, _iface, _signal, params) => {
            if (!this._destroyed) {
              this._onAuraPropertiesChanged(params);
            }
          }
        );
        this._fetchCurrentAuraMode(false);
      } catch (_e) {
        this._auraSignalId = 0;
      }
    }

    _fetchCurrentAuraMode(showOsd = false) {
      if (this._destroyed || !this._dbusConnection) return;

      this._dbusConnection.call(
        "xyz.ljones.Asusd",
        AURA_OBJECT_PATH,
        "org.freedesktop.DBus.Properties",
        "Get",
        new GLib.Variant("(ss)", [AURA_INTERFACE, "LedMode"]),
        new GLib.VariantType("(v)"),
        Gio.DBusCallFlags.NONE,
        -1,
        null,
        (conn, res) => {
          if (this._destroyed) return;
          try {
            const reply = conn.call_finish(res);
            const modeId = reply.get_child_value(0).get_variant().get_uint32();
            this._applyAuraMode(modeId, showOsd);
          } catch (_e) {
            // Ignore if aura device is unavailable
          }
        }
      );
    }

    _onAuraPropertiesChanged(params) {
      let changed = null;
      let invalidated = null;
      try {
        [, changed, invalidated] = params.recursiveUnpack();
      } catch (_e) {
        this._fetchCurrentAuraMode(true);
        return;
      }

      const hasModeChanged =
        (changed && Object.hasOwn(changed, "LedMode")) ||
        (Array.isArray(invalidated) && invalidated.includes("LedMode"));

      if (hasModeChanged) {
        if (changed && Object.hasOwn(changed, "LedMode")) {
          this._applyAuraMode(changed.LedMode, true);
        } else {
          this._fetchCurrentAuraMode(true);
        }
      }
    }

    _applyAuraMode(modeId, showOsd = false) {
      const modeChanged =
        this._activeAuraMode !== null && this._activeAuraMode !== modeId;
      this._activeAuraMode = modeId;

      if (showOsd && modeChanged) {
        const label = AURA_MODE_MAP.get(modeId) ?? `Mode ${modeId}`;
        Main.osdWindowManager.showAll(
          Gio.ThemedIcon.new("keyboard-brightness-symbolic"),
          label,
          null,
          null
        );
      }
    }

    _onPropertiesChanged(params) {
      let changed = null;
      let invalidated = null;
      try {
        [, changed, invalidated] = params.recursiveUnpack();
      } catch (_e) {
        this._fetchCurrentProfile();
        this._fetchBatteryLimit();
        return;
      }

      const hasProfileChanged =
        (changed && Object.hasOwn(changed, "PlatformProfile")) ||
        (Array.isArray(invalidated) &&
          invalidated.includes("PlatformProfile"));
      const hasBatteryChanged =
        (changed && Object.hasOwn(changed, "ChargeControlEndThreshold")) ||
        (Array.isArray(invalidated) &&
          invalidated.includes("ChargeControlEndThreshold"));

      if (hasProfileChanged) {
        const mapped =
          changed && Object.hasOwn(changed, "PlatformProfile")
            ? DBUS_PROFILE_MAP.get(changed.PlatformProfile)
            : null;
        if (mapped) {
          this._applyProfileUI(mapped, true);
        } else {
          this._fetchCurrentProfile(true);
        }
      }

      if (hasBatteryChanged) {
        this._fetchBatteryLimit();
      }
    }

    _runCommand(argv, onSuccess, onFailure, retryCount = 0) {
      if (this._destroyed) return;

      try {
        const proc = Gio.Subprocess.new(
          argv,
          Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
        );

        proc.communicate_utf8_async(null, null, (subproc, res) => {
          if (this._destroyed) return;

          try {
            const [ok, stdout, stderr] = subproc.communicate_utf8_finish(res);
            if (ok && subproc.get_successful()) {
              onSuccess(stdout);
              return;
            }

            if (retryCount < MAX_RETRIES) {
              const timeoutId = GLib.timeout_add(
                GLib.PRIORITY_DEFAULT,
                RETRY_DELAY_MS,
                () => {
                  this._retryTimeoutIds.delete(timeoutId);
                  if (!this._destroyed) {
                    this._runCommand(argv, onSuccess, onFailure, retryCount + 1);
                  }
                  return GLib.SOURCE_REMOVE;
                }
              );
              this._retryTimeoutIds.add(timeoutId);
              return;
            }

            onFailure(stderr || stdout || "Command failed");
          } catch (e) {
            onFailure(String(e));
          }
        });
      } catch (e) {
        onFailure(String(e));
      }
    }

    _clearRetryTimeouts() {
      for (const timeoutId of this._retryTimeoutIds) {
        GLib.source_remove(timeoutId);
      }
      this._retryTimeoutIds.clear();
    }

    _clearBatteryDebounce() {
      if (this._batteryDebounceId !== null) {
        GLib.source_remove(this._batteryDebounceId);
        this._batteryDebounceId = null;
      }
    }

    _scheduleBatteryLimit(limit) {
      this._clearBatteryDebounce();
      this._batteryDebounceId = GLib.timeout_add(
        GLib.PRIORITY_DEFAULT,
        BATTERY_DEBOUNCE_MS,
        () => {
          this._batteryDebounceId = null;
          if (!this._destroyed) {
            this._setSliderPosition(limit);
            this._setBatteryLimit(limit);
          }
          return GLib.SOURCE_REMOVE;
        }
      );
    }

    _setSliderPosition(limit) {
      this._updatingSlider = true;
      this._batterySlider.value = batteryLimitToSlider(limit);
      this._batteryValueLabel.text = `${limit}%`;
      this._updatingSlider = false;
    }

    _fetchCurrentProfile(showOsd = false) {
      this._runCommand(
        ["asusctl", "profile", "get"],
        (stdout) => {
          const profile = parseProfileOutput(stdout);
          if (profile) {
            this._applyProfileUI(profile, showOsd);
          }
        },
        () => {
          if (!this._activeProfile) {
            this.subtitle = "Unavailable";
          }
        }
      );
    }

    _fetchBatteryLimit() {
      if (this._draggingSlider || this._batteryBusy) return;

      this._runCommand(
        ["asusctl", "battery", "info"],
        (stdout) => {
          if (this._draggingSlider || this._batteryBusy) return;

          const limit = parseBatteryLimitOutput(stdout);
          if (limit !== null) {
            this._batteryLimit = limit;
            this._setSliderPosition(limit);
          }
        },
        () => {
          if (this._batteryLimit === null) {
            this._batteryValueLabel.text = "N/A";
          }
        }
      );
    }

    _setBatteryLimit(limit) {
      if (this._batteryBusy || limit === this._batteryLimit) return;

      this._batteryBusy = true;
      this._runCommand(
        ["asusctl", "battery", "limit", String(limit)],
        () => {
          this._batteryBusy = false;
          this._batteryLimit = limit;
          this._setSliderPosition(limit);
        },
        (err) => {
          this._batteryBusy = false;
          Main.notify(
            "ASUS Charge Limit",
            `Failed to set charge limit to ${limit}%: ${err.trim()}`
          );
          if (this._batteryLimit !== null) {
            this._setSliderPosition(this._batteryLimit);
          } else {
            this._fetchBatteryLimit();
          }
        }
      );
    }

    _setProfile(profileId) {
      if (this._busy || profileId === this._activeProfile) return;
      if (!PROFILE_MAP.has(profileId)) return;

      this._busy = true;
      this._runCommand(
        ["asusctl", "profile", "set", profileId],
        () => {
          this._busy = false;
          this._applyProfileUI(profileId);
        },
        (err) => {
          this._busy = false;
          Main.notify(
            "ASUS Platform Profile",
            `Failed to switch to ${profileId}: ${err.trim()}`
          );
          this._fetchCurrentProfile();
        }
      );
    }

    _cycleProfile() {
      if (this._busy) return;

      this._busy = true;
      this._runCommand(
        ["asusctl", "profile", "next"],
        () => {
          this._busy = false;
          this._fetchCurrentProfile();
        },
        (err) => {
          this._busy = false;
          Main.notify(
            "ASUS Platform Profile",
            `Failed to switch profile: ${err.trim()}`
          );
          this._fetchCurrentProfile();
        }
      );
    }

    _applyProfileUI(profileId, showOsd = false) {
      const info = PROFILE_MAP.get(profileId);
      if (!info) return;

      const profileChanged =
        this._activeProfile !== null && this._activeProfile !== profileId;
      this._activeProfile = profileId;
      for (const [id, item] of this._profileItems) {
        item.setOrnament(
          id === profileId
            ? PopupMenu.Ornament.CHECK
            : PopupMenu.Ornament.NONE
        );
      }

      this.set({
        subtitle: info.label,
        iconName: info.iconName,
        checked: profileId !== "Balanced",
      });

      this.menu.setHeader(
        Gio.ThemedIcon.new(info.iconName),
        "Power Mode",
        info.label
      );

      if (showOsd && profileChanged) {
        Main.osdWindowManager.showAll(
          Gio.ThemedIcon.new(info.iconName),
          info.label,
          null,
          null
        );
      }
    }

    destroy() {
      this._destroyed = true;
      this._clearRetryTimeouts();
      this._clearBatteryDebounce();

      if (this._dbusSignalId && this._dbusConnection) {
        this._dbusConnection.signal_unsubscribe(this._dbusSignalId);
        this._dbusSignalId = 0;
      }

      if (this._auraSignalId && this._dbusConnection) {
        this._dbusConnection.signal_unsubscribe(this._auraSignalId);
        this._auraSignalId = 0;
      }

      if (this._batterySlider) {
        if (this._sliderDragBeginId) {
          this._batterySlider.disconnect(this._sliderDragBeginId);
          this._sliderDragBeginId = 0;
        }
        if (this._sliderValueId) {
          this._batterySlider.disconnect(this._sliderValueId);
          this._sliderValueId = 0;
        }
        if (this._sliderDragEndId) {
          this._batterySlider.disconnect(this._sliderDragEndId);
          this._sliderDragEndId = 0;
        }
      }

      if (this._clickedId) {
        this.disconnect(this._clickedId);
        this._clickedId = 0;
      }

      if (this._menuOpenId && this.menu) {
        this.menu.disconnect(this._menuOpenId);
        this._menuOpenId = 0;
      }

      this._profileItems.clear();
      super.destroy();
    }
  }
);

const ProfileIndicator = GObject.registerClass(
  class ProfileIndicator extends SystemIndicator {
    _init() {
      super._init();
      this._toggle = new ProfileToggle();
      this.quickSettingsItems.push(this._toggle);
    }

    destroy() {
      if (this._toggle) {
        const idx = this.quickSettingsItems.indexOf(this._toggle);
        if (idx !== -1) {
          this.quickSettingsItems.splice(idx, 1);
        }
        this._toggle.destroy();
        this._toggle = null;
      }
      super.destroy();
    }
  }
);

export default class AsusControlsExtension extends Extension {
  enable() {
    this._indicator = new ProfileIndicator();
    Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
  }

  disable() {
    if (this._indicator) {
      const parent = this._indicator.get_parent();
      if (parent) {
        parent.remove_child(this._indicator);
      }
      this._indicator.destroy();
      this._indicator = null;
    }
  }
}
