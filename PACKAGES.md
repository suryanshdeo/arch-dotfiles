# Extensions, Apps & Package Restore Guide

Snapshot of installed GNOME Shell extensions, important apps/packages, manual tools, and enabled system services for **Arch Linux (CachyOS / Chaotic-AUR repos)** on **ASUS TUF Gaming A14 (FA401GM)**.

---

## 1. GNOME Shell Extensions (18 installed)

### Custom Local Extensions (2 — backed up in this repo)

These live inside `~/.dotfiles/.local/share/gnome-shell/extensions/` and are restored via Stow / symlinks:

| UUID | Name | Version |
|---|---|---|
| `asusctl-profile-switcher@local` | ASUS Platform Profile Switcher (Quick Settings + Fn+F5 native OSD + battery limit slider) | v2 |
| `dnd-icon@local` | Do Not Disturb Minus Icon | v2 |

### extensions.gnome.org Extensions (16)

| UUID | Name | Version | Source |
|---|---|---|---|
| `app-hider@lynith.dev` | App Hider | v27 | [GitHub](https://github.com/LynithDev/gnome-app-hider) |
| `appindicatorsupport@rgcjonas.gmail.com` | AppIndicator and KStatusNotifierItem Support | v66 | [GitHub](https://github.com/ubuntu/gnome-shell-extension-appindicator) |
| `Bluetooth-Battery-Meter@maniacx.github.com` | Bluetooth Battery Meter | v50 | [GitHub](https://github.com/maniacx/Bluetooth-Battery-Meter) |
| `blur-my-shell@aunetx` | Blur my Shell | v81 | [GitHub](https://github.com/aunetx/blur-my-shell) |
| `caffeine@patapon.info` | Caffeine | v61 | [GitHub](https://github.com/eonpatapon/gnome-shell-extension-caffeine) |
| `dash-to-dock@micxgx.gmail.com` | Dash to Dock | v111 | [Homepage](https://ubuntu.github.io/dash-to-dock/) |
| `dynamic-music-pill@andbal` | Dynamic Music Pill | v1.7.4 | [GitHub](https://github.com/Andbal23/dynamic-music-pill) |
| `gpu-switcher-supergfxctl@chikobara.github.io` | GPU Supergfxctl Switch | v18 | [GitHub](https://github.com/chikobara/GPU-Switcher-Supergfxctl) |
| `just-perfection-desktop@just-perfection` | Just Perfection | v38 | [GitLab](https://gitlab.gnome.org/jrahmatzadeh/just-perfection) |
| `openbar@neuromorph` | Open Bar | v49 | [GitHub](https://github.com/neuromorph/openbar) |
| `space-bar@luchrioh` | Space Bar | v40 | [GitHub](https://github.com/christopher-l/space-bar) |
| `start-overlay-in-application-view@Hex_cz` | Start Overlay in Application View | v15 | [GitHub](https://github.com/Hexcz/Start-Overlay-in-Application-View-for-Gnome-40-) |
| `system-monitor@gnome-shell-extensions.gcampax.github.com` | System Monitor | v51.0 | [GitLab](https://gitlab.gnome.org/GNOME/gnome-shell-extensions) |
| `top-bar-organizer-plus@shibasishpaul.github.com` | Top Bar Organizer Plus | v17.3 | [GitHub](https://github.com/ShibasishPaul/top-bar-organizer-plus) |
| `user-theme@gnome-shell-extensions.gcampax.github.com` | User Themes | v51.0 | [GitLab](https://gitlab.gnome.org/GNOME/gnome-shell-extensions) |
| `vicinae@dagimg-dot` | Vicinae | v1.8.2 | [GitHub](https://github.com/vicinaehq/gnome-extension) |

> **Note:** `enabled-extensions` in gsettings also contained 3 leftover UUIDs that are no longer installed locally: `asusd-quick-controls@gabriel654165.github.io`, `bluetooth-battery@michalw.github.com`, and `vuemeter-system@aldunelabs.com`.

### Restore All Extensions Easily

1. **Symlink the 2 local extensions** from `~/.dotfiles`:
   ```bash
   mkdir -p ~/.local/share/gnome-shell/extensions
   ln -s ../../../../.dotfiles/.local/share/gnome-shell/extensions/asusctl-profile-switcher@local ~/.local/share/gnome-shell/extensions/
   ln -s ../../../../.dotfiles/.local/share/gnome-shell/extensions/dnd-icon@local ~/.local/share/gnome-shell/extensions/
   ```
   *(Or run `stow .` from `~/.dotfiles` if you add a `.stow-local-ignore` for `README.md`, `PACKAGES.md`, and `.zsh_history`.)*

2. **Install the 16 extensions from extensions.gnome.org** (using `gnome-extensions-cli` / `gext`, or manually in **Extension Manager**):
   ```bash
   pip install --user gnome-extensions-cli

   gext install \
     app-hider@lynith.dev \
     appindicatorsupport@rgcjonas.gmail.com \
     Bluetooth-Battery-Meter@maniacx.github.com \
     blur-my-shell@aunetx \
     caffeine@patapon.info \
     dash-to-dock@micxgx.gmail.com \
     dynamic-music-pill@andbal \
     gpu-switcher-supergfxctl@chikobara.github.io \
     just-perfection-desktop@just-perfection \
     openbar@neuromorph \
     space-bar@luchrioh \
     start-overlay-in-application-view@Hex_cz \
     system-monitor@gnome-shell-extensions.gcampax.github.com \
     top-bar-organizer-plus@shibasishpaul.github.com \
     user-theme@gnome-shell-extensions.gcampax.github.com \
     vicinae@dagimg-dot
   ```

3. **Enable them** (then log out and log back in on Wayland):
   ```bash
   for ext in \
     asusctl-profile-switcher@local \
     dnd-icon@local \
     app-hider@lynith.dev \
     appindicatorsupport@rgcjonas.gmail.com \
     Bluetooth-Battery-Meter@maniacx.github.com \
     blur-my-shell@aunetx \
     caffeine@patapon.info \
     dash-to-dock@micxgx.gmail.com \
     dynamic-music-pill@andbal \
     gpu-switcher-supergfxctl@chikobara.github.io \
     just-perfection-desktop@just-perfection \
     openbar@neuromorph \
     space-bar@luchrioh \
     start-overlay-in-application-view@Hex_cz \
     system-monitor@gnome-shell-extensions.gcampax.github.com \
     top-bar-organizer-plus@shibasishpaul.github.com \
     user-theme@gnome-shell-extensions.gcampax.github.com \
     vicinae@dagimg-dot; do
     gnome-extensions enable "$ext"
   done
   ```

---

## 2. Important Apps & Packages

Active pacman repositories in `/etc/pacman.conf`:
`cachyos-znver4`, `cachyos-core-znver4`, `cachyos-extra-znver4`, `cachyos`, `core`, `extra`, `multilib`, `chaotic-aur`, `ogc`.

> Some packages below (e.g. `brave-origin-bin`, `visual-studio-code-bin`, `zen-browser-bin`, `postman-bin`, `antigravity-cli`, `yay`) come from **Chaotic-AUR** / **CachyOS** / **ogc**. On plain Arch without those repos, install them from the AUR with `yay`.

### Terminal, Shell & Development
- `ghostty`, `zsh`, `neovim`, `lazygit`, `git`, `stow`, `wget`
- `bat`, `fzf`, `fastfetch`, `wl-clipboard`, `htop`, `mission-center`
- `visual-studio-code-bin`, `postman-bin`, `antigravity-cli`
- `jdk-openjdk`, `python-pip`, `base-devel`, `sassc`

### Browsers, Media & Desktop Apps
- `brave-origin-bin`, `zen-browser-bin`
- `mpv`, `loupe`, `showtime`, `papers`
- `deckcraft`, `gridcraft`, `pdfcraft`, `photocraft`, `wordcraft`, `nexus-launcher`
- `nautilus-open-any-terminal`, `sushi`
- `extension-manager`, `gnome-tweaks`, `gdm-settings`

### Gaming
- `steam`, `heroic-games-launcher`, `gamemode`, `lib32-gamemode`, `gamescope`

### ASUS Laptop, GPU & System Utilities
- `asusctl`, `rog-control-center`, `supergfxctl`, `switcheroo-control`
- `keyd`, `bpftune-git`, `profile-sync-daemon`, `ufw`, `zram-generator`
- `linux-cachyos-nvidia-open`, `nvidia-prime`, `nvidia-settings`, `opencl-nvidia`, `libva-nvidia-driver`
- `lib32-nvidia-utils`, `lib32-opencl-nvidia`, `lib32-vulkan-icd-loader`, `lib32-vulkan-radeon`, `vulkan-radeon`, `xf86-video-amdgpu`
- `ntfs-3g`, `ntfsprogs`, `gvfs-onedrive`, `gvfs-smb`, `gvfs-mtp`, `gvfs-afc`

### Fonts
- `ttf-jetbrains-mono-nerd`, `ttf-dejavu`, `noto-fonts`, `noto-fonts-cjk`

### AUR / Foreign Packages (`pacman -Qqem`)
- `anker-launcher-bin`
- `budslink-git`
- `prism-download-manager-bin`
- `spotifast-bin`
- `stremio-linux-shell`
- `velo`
- `vicinae-bin`

### Flatpak
- None installed.

---

## 3. Quick Package Restore Commands

```bash
# Core dev, terminal, shell, fonts & GNOME tools (repo / Chaotic-AUR)
sudo pacman -S --needed \
  base-devel git stow wget zsh ghostty neovim lazygit \
  bat fzf fastfetch wl-clipboard htop mission-center \
  jdk-openjdk python-pip sassc \
  visual-studio-code-bin postman-bin antigravity-cli \
  brave-origin-bin zen-browser-bin mpv \
  deckcraft gridcraft pdfcraft photocraft wordcraft nexus-launcher \
  extension-manager gnome-tweaks gdm-settings nautilus-open-any-terminal sushi \
  steam heroic-games-launcher gamemode lib32-gamemode gamescope \
  asusctl rog-control-center supergfxctl switcheroo-control \
  keyd bpftune-git profile-sync-daemon \
  ttf-jetbrains-mono-nerd ttf-dejavu noto-fonts noto-fonts-cjk

# AUR packages (via yay)
yay -S --needed \
  anker-launcher-bin \
  budslink-git \
  prism-download-manager-bin \
  spotifast-bin \
  stremio-linux-shell \
  velo \
  vicinae-bin
```

---

## 4. Manually Installed Tools (`~/.local/bin/`)

Not managed by pacman/AUR — reinstall manually if needed:
- `oh-my-posh`
- `aws` / `aws_completer` (AWS CLI v2 in `~/.local/aws-cli/v2/current/`)
- `gnome-theme-switcher`
- `linuwux`

---

## 5. Notable Enabled System Services

```bash
sudo systemctl enable --now \
  NetworkManager \
  bluetooth \
  ananicy-cpp \
  bpftune \
  keyd \
  supergfxd \
  switcheroo-control \
  nvidia-powerd \
  nvidia-suspend \
  nvidia-hibernate \
  nvidia-resume \
  cachyos-rate-mirrors.timer \
  fstrim.timer
```

> Custom local service also enabled: `asus-rfkill-fix.service` (runs `/usr/local/bin/asus-rfkill-fix.py`).

---

## 6. Keeping This List Up to Date

```bash
# Refresh explicit package lists anytime:
pacman -Qqen > /tmp/pkglist-repo.txt
pacman -Qqem > /tmp/pkglist-aur.txt
ls -1 ~/.local/share/gnome-shell/extensions/
```
