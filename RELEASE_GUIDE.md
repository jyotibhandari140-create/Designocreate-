# Designocreate – Multi-Platform Release & Distribution Guide

This document explains how Designocreate versions are packaged, tested, and distributed across desktop and laptop platforms (Windows, macOS, Linux, and Web PWA), as well as macOS Gatekeeper notes and device restrictions.

---

## 1. Platform Availability & Mobile Phone Restriction

Designocreate is a high-performance 2.5D motion graphics studio featuring multi-track timeline editing, Bezier curve sculpting, 3D camera staging, and hardware WebCodecs video export.

- **Supported Platforms**: Windows, macOS, Linux (desktops and laptops).
- **Mobile Phone Policy**: Android phones and iPhones are restricted from loading the studio. Accessing Designocreate from mobile phones displays the unsupported-device screen:
  > *"Designocreate is currently available on Desktop and Laptop devices only."*
- **Desktop/Laptop Experience**: Full keyboard shortcut navigation, precision multi-layer timeline, and offline IndexedDB project storage remain active on all desktop/laptop browsers.

---

## 2. Desktop Installers & Supported Formats

- **Windows**: `.exe` (NSIS installer with desktop shortcut and custom installation directory options).
- **macOS**: `.dmg` disk images for both:
  - Apple Silicon (`arm64` – M1/M2/M3/M4 Macs)
  - Intel (`x64` – legacy Mac models)
- **Linux**: `.AppImage` (x86_64 portable binary compatible with Ubuntu, Fedora, Arch, Debian, etc.).
- **Web App / Desktop PWA**: Standalone offline web app installable directly in desktop browsers.

---

## 3. macOS DMG Packaging & Gatekeeper Notes

### Unsigned Build Compatibility
When Apple Developer code-signing credentials are not configured in GitHub Secrets, the automated workflow builds an **unsigned test DMG** (`identity: null`) on a `macos-15` Apple Silicon runner. Unsigned builds allow community testing and open-source distribution without mandatory Apple Developer subscriptions.

### macOS Gatekeeper Notice
Because unsigned builds do not contain an Apple Developer ID signature or notarization ticket, macOS Gatekeeper may display a prompt stating the app cannot be opened because it is from an unidentified developer.

**To run an unsigned build on macOS:**
1. Double-click the downloaded `.dmg` and drag **Designocreate** to `/Applications`.
2. Right-click (or Control-click) **Designocreate** in Finder and choose **Open**.
3. In the dialog that appears, click **Open**.
4. Alternatively, go to **System Settings → Privacy & Security**, scroll down to the Security section, and click **Open Anyway**.

### Signed Releases (Optional Production Signing)
To produce signed and notarized DMGs, configure the following secrets in **GitHub Repository → Settings → Secrets and variables → Actions**:
- `CSC_LINK`: Base64-encoded `.p12` Developer ID Application certificate.
- `CSC_KEY_PASSWORD`: Password for the `.p12` certificate.
- `APPLE_ID`: Apple ID email address.
- `APPLE_APP_SPECIFIC_PASSWORD`: App-specific password generated on appleid.apple.com.
- `APPLE_TEAM_ID`: 10-character Apple Developer Team ID.

When these secrets are provided, electron-builder automatically signs and notarizes the `.app` and `.dmg`.

---

## 4. Automated GitHub Actions Workflows

1. **Tag Push Release (`.github/workflows/release.yml`)**:
   - Triggered automatically when pushing a version tag (e.g. `git tag v1.2.0 && git push origin v1.2.0`).
   - Runs TypeScript linting and unit tests (`100% pass gate`).
   - Builds production web bundle.
   - Matrix builds desktop packages:
     - `windows-latest` → NSIS `.exe`
     - `macos-15` → Apple Silicon (`arm64`) & Intel (`x64`) `.dmg` files
     - `ubuntu-latest` → Linux `.AppImage`
   - Gathers all binaries, generates `SHA256SUMS.txt` and `update.json`.
   - Publishes genuine artifacts to GitHub Releases under tag `v1.2.0`.

2. **Dedicated macOS Upload Workflow (`.github/workflows/macos-release-upload.yml`)**:
   - Dispatchable manually from the GitHub Actions tab (`workflow_dispatch`).
   - Accepts any release tag (default `v1.2.0`).
   - Compiles both `Designocreate-<version>-arm64.dmg` and `Designocreate-<version>-x64.dmg` on `macos-15` runner.
   - Directly attaches and uploads both DMGs to the specified existing GitHub Release without clobbering existing Windows/Linux assets.

---

## 5. Website Live Asset Verification

The Designocreate website (`DownloadWebsite.tsx`) dynamically queries the GitHub Releases API for `jyotibhandari140-create/Designocreate-`.
- Platform cards for **Windows**, **macOS**, and **Linux** display **Download** with real file sizes only when genuine release binaries exist.
- Displays **Coming Soon** when release binaries have not yet been published.
- Mobile phone download options are cleanly hidden.
