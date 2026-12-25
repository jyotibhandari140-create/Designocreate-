# Designocreate

Free, open-source, offline-first **2.5D motion graphics** editor built with React, TypeScript, Vite, and Three.js. No backend, no login, no external CDNs, and no paid services.

## Stage 1 — What Works Now

- **Layers**: Add, select, reorder, lock, hide/show, duplicate, and delete **Image**, **Text**, and **Vector Shape** (`roundedRect`, `rect`, `ellipse`, `star`, `diamond`, `ring`) layers.
- **Local Assets & Samples**: Import PNG/JPEG/WebP/SVG images from your device (stored locally in IndexedDB inside your project) or use the built-in procedural SVG artwork.
- **2.5D Depth & Transforms**: Control `X`, `Y`, `Depth (Z)`, `Scale`, `Rotation`, and `Opacity` from the Properties panel, or drag layers directly on the preview stage.
- **Moving 2.5D Camera**: Animate `Camera X`, `Y`, `Distance Z`, `Look At X/Y`, and `Field of View` with parallax depth across layers.
- **Timeline & Keyframes**: Diamond keyframes on every layer and camera property, easing selection (`linear`, `easeIn`, `easeOut`, `easeInOut`, `hold`), scrubbable playhead, draggable keyframe retiming, zoom, Fit, and duration control.
- **Aspect Ratios**: Switch smoothly between `16:9`, `9:16`, and `1:1` with adapted framing and zero stretching.
- **Save / Load & Undo/Redo**: Debounced autosave to IndexedDB, multi-project manager, `.dcreate.json` project file export/import, versioned project schema (`schemaVersion: 1`), JSON preset validation, and undo/redo history (`Ctrl+Z` / `Ctrl+Shift+Z`).
- **720p 30 FPS Export**: Frame-by-frame local rendering with WebCodecs capability detection (`MP4` via `mp4-muxer` when H.264 is available, `WebM` via `webm-muxer` when VP9/VP8 is available, or `MediaRecorder` WebM fallback), live progress bar, Cancel button, and preview player.
- **Offline-First PWA**: Locally bundled fonts (`@fontsource/outfit`, `@fontsource/dm-sans`, `@fontsource/jetbrains-mono`), Web App Manifest, service worker precaching via `vite-plugin-pwa`, in-app install prompt, and offline status indicator.
- **Desktop & Phone Layouts**: Four-zone desktop editor (Media/Layers, Preview, Properties, Timeline) and responsive phone layout (large preview, swipeable timeline, bottom tabs, slide-up sheets).

## Not Yet Built (Planned for Later Stages)

- Director mode (Project > Scenes > Shots) and one-click Basic presets UI
- Graph editor for bezier velocity curves
- Parenting, null layers, groups, and nested compositions
- Pen tool, path animation, trim paths, and text animators
- Masks, mattes, blend modes, effects, and adjustment layers
- Dynamic lights and depth of field
- Audio tracks, voice recording, and manual captions
- Export resolutions beyond 720p (360p/480p/1080p/1440p/4K), 20–60 FPS slider, Smooth Rendering (motion blur / supersampling), and audio muxing

## Project Architecture

```text
src/
  engine/       Pure TypeScript project schema, easing, keyframe evaluation, history, samples (zero React)
  modules/      Manifest-based extensible registry (shapes, easings, exporters, JSON preset validation)
  storage/      IndexedDB persistence and project listing
  renderer/     Three.js 2.5D scene engine, CanvasTexture builders, and WebCodecs/MediaRecorder exporter
  components/   Desktop and mobile React editor interface
  hooks/        PWA install prompt and connectivity hooks
```

## Development & Testing

```bash
npm install
npm run dev
npx --yes tsx --test src/engine/animation.test.ts
npx --yes tsx --test src/engine/project.test.ts
npm run build
```

## License

Licensed under the [MIT License](LICENSE). Third-party package notices are listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
