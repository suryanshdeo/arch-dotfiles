import Adw from "gi://Adw";
import Gio from "gi://Gio";
import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

const HIDE_PANEL_ICON_KEY = "hide-panel-icon";

export default class DndIconPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    const settings = this.getSettings();

    const page = new Adw.PreferencesPage();
    const group = new Adw.PreferencesGroup({
      title: "Do Not Disturb Icon",
    });

    const hideRow = new Adw.SwitchRow({
      title: "Hide Top Bar Icon",
      subtitle:
        "Completely hide the Do Not Disturb icon from the top bar. The minus-in-a-circle icon remains in Quick Settings.",
    });

    settings.bind(
      HIDE_PANEL_ICON_KEY,
      hideRow,
      "active",
      Gio.SettingsBindFlags.DEFAULT
    );

    group.add(hideRow);
    page.add(group);
    window.add(page);
  }
}
