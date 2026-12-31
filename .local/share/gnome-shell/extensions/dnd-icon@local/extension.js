import Gio from "gi://Gio";
import St from "gi://St";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";

const STOCK_ICON_NAME = "notifications-disabled-symbolic";
const HIDE_PANEL_ICON_KEY = "hide-panel-icon";

export default class DndIconExtension extends Extension {
  enable() {
    this._settings = this.getSettings();
    this._gicon = Gio.icon_new_for_string(
      `${this.path}/icons/notifications-disabled-symbolic.svg`
    );
    this._targets = [];
    this._applying = false;
    this._dnd = null;
    this._originalDndVisible = true;
    this._dndVisibleSignalId = 0;

    const dnd = Main.panel.statusArea.quickSettings?._doNotDisturb;
    if (!dnd) return;

    this._dnd = dnd;
    this._originalDndVisible = dnd.visible;

    const indicator =
      dnd._indicator ??
      dnd.get_children().find((child) => child instanceof St.Icon);
    if (indicator) {
      this._overrideIcon(indicator);
    }

    const toggle = dnd.quickSettingsItems?.[0];
    if (toggle) {
      this._overrideIcon(toggle);
    }

    this._settingsChangedId = this._settings.connect(
      `changed::${HIDE_PANEL_ICON_KEY}`,
      () => this._syncPanelVisibility()
    );

    this._dndVisibleSignalId = dnd.connect("notify::visible", () => {
      if (this._settings?.get_boolean(HIDE_PANEL_ICON_KEY) && dnd.visible) {
        dnd.hide();
      }
    });

    this._syncPanelVisibility();
  }

  _syncPanelVisibility() {
    if (!this._dnd || !this._settings) return;

    const hide = this._settings.get_boolean(HIDE_PANEL_ICON_KEY);
    if (hide) {
      this._dnd.hide();
    } else if (this._originalDndVisible) {
      this._dnd.show();
    }
  }

  _overrideIcon(target) {
    const entry = {
      target,
      originalIconName: target.icon_name ?? target.iconName ?? STOCK_ICON_NAME,
      originalGicon: target.gicon ?? null,
      signalIds: [],
    };

    const apply = () => {
      if (this._applying || !this._gicon) return;
      this._applying = true;
      try {
        target.gicon = this._gicon;
      } finally {
        this._applying = false;
      }
    };

    apply();

    entry.signalIds.push(
      target.connect("notify::icon-name", () => {
        if (!this._applying) {
          apply();
        }
      })
    );
    entry.signalIds.push(
      target.connect("notify::gicon", () => {
        if (!this._applying && !target.gicon?.equal?.(this._gicon)) {
          apply();
        }
      })
    );

    this._targets.push(entry);
  }

  disable() {
    if (this._settingsChangedId && this._settings) {
      this._settings.disconnect(this._settingsChangedId);
      this._settingsChangedId = 0;
    }

    if (this._dnd && this._dndVisibleSignalId) {
      this._dnd.disconnect(this._dndVisibleSignalId);
      this._dndVisibleSignalId = 0;
    }

    if (this._dnd) {
      try {
        if (this._originalDndVisible) {
          this._dnd.show();
        }
      } catch (_e) {
        // Ignore if shell is tearing down
      }
      this._dnd = null;
    }

    this._applying = true;
    for (const entry of this._targets) {
      try {
        for (const id of entry.signalIds) {
          entry.target.disconnect(id);
        }
        if (entry.originalGicon) {
          entry.target.gicon = entry.originalGicon;
        } else {
          entry.target.icon_name = entry.originalIconName || STOCK_ICON_NAME;
        }
      } catch (_e) {
        // Ignore if shell is tearing down
      }
    }
    this._targets = [];
    this._gicon = null;
    this._settings = null;
    this._applying = false;
  }
}
