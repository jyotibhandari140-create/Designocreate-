# Designocreate – Release & Update Guide

Welcome to the Designocreate Release Guide. This document explains how new versions are created, tested, and published automatically across Windows, macOS, Linux, Android, and Web PWA without manual installers.

---

## 1. Semantic Versioning
Designocreate uses strict semantic versioning (`MAJOR.MINOR.PATCH`, e.g., `1.0.0`):
- **Major (X.0.0):** Large architectural upgrades or major design overhauls.
- **Minor (1.X.0):** New professional features (e.g., new motion effects, export formats).
- **Patch (1.0.X):** Bug fixes, stability improvements, or UI refinements.

---

## 2. Adding a New Feature & Syncing to GitHub
1. Make your changes in the application code.
2. Commit your changes to your local Git repository:
   ```bash
   git add .
   git commit -m "feat: add amazing new motion graphic capability"
   git push origin main
   ```

---

## 3. Approving and Publishing a Release
When you are ready to release a new version to all users:
1. Create and push a new Git version tag (e.g., `v1.1.0`):
   ```bash
   git tag v1.1.0
   git push origin v1.1.0
   ```
2. **GitHub Actions Automation**:
   - The automated workflow `.github/workflows/release.yml` will automatically trigger.
   - It runs the test suite and TypeScript linter.
   - It builds the optimized production web application and installers.
   - It generates the signed `update.json` metadata file.
   - It publishes the official GitHub Release with release notes and download links.

---

## 4. Automatic Updates on Client Devices
- **Windows / macOS / Linux / Android / Web**:
  - The application automatically checks the GitHub repository for new release versions (controlled in the **Software Updates & Version** settings panel).
  - Users receive a notification when a new signed release is available.
  - Clicking update downloads the package, verifies signatures and integrity, and applies the update while **safely preserving all local IndexedDB project data**.
