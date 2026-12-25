import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { evaluateCamera, evaluateLayer, getStageDimensions } from '../engine/animation';
import { resolveVideoSampleTime } from '../engine/timelineMath';
import type {
  AspectRatio,
  CompositionLayer,
  ImageLayer,
  Layer,
  Project,
  ShapeLayer,
  TextLayer,
  VideoLayer,
} from '../engine/types';
import {
  buildBackgroundTexture,
  buildCompositionLayerTexture,
  buildImageLayerTexture,
  buildShapeLayerTexture,
  buildTextLayerTexture,
  buildVideoLayerTexture,
  getCompositionSignature,
  getImageSignature,
  getShapeSignature,
  getTextSignature,
  getVideoSignature,
  loadImageElement,
  paintVideoFrameToCanvas,
} from './layerTextures';

interface LayerNode {
  id: string;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  outline: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
  signature: string;
  worldWidth: number;
  worldHeight: number;
  offsetX: number;
  offsetY: number;
  baseTexture: THREE.CanvasTexture;
  videoCanvas?: HTMLCanvasElement;
  videoCtx?: CanvasRenderingContext2D;
}

interface VideoCacheEntry {
  el: HTMLVideoElement;
  src: string;
  ready: boolean;
  failed: boolean;
  lastTargetTime: number;
  lastPaintedTime: number;
  seekPending: boolean;
}

const _plane = new THREE.Plane();
const _normal = new THREE.Vector3(0, 0, 1);
const _point = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface RendererOptions {
  container?: HTMLElement;
  canvas?: HTMLCanvasElement;
  exportMode?: boolean;
  antialias?: boolean;
  onAssetReady?: () => void;
}

export interface SceneRenderOverride {
  width: number;
  height: number;
  aspectRatio: AspectRatio;
}

export class DesignocreateRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;
  public readonly canvas: HTMLCanvasElement;

  private readonly exportMode: boolean;
  private readonly maxAnisotropy: number;
  private readonly nodes = new Map<string, LayerNode>();
  private readonly videoCache = new Map<string, VideoCacheEntry>();
  private readonly bgMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly gridGroup: THREE.Group;
  private readonly raycaster = new THREE.Raycaster();
  private readonly onAssetReady?: () => void;

  private bgSignature = '';
  private showGrid = false;
  private selectedLayerId: string | null = null;
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;

  private latestProject: Project | null = null;
  private latestTime = 0;

  constructor(options: RendererOptions = {}) {
    this.exportMode = Boolean(options.exportMode);
    this.onAssetReady = options.onAssetReady;
    this.isSoftwareGl = detectSoftwareGl();

    const useAntialias =
      typeof options.antialias === 'boolean'
        ? options.antialias
        : !this.isSoftwareGl || this.exportMode;

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: useAntialias,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.exportMode,
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.exportMode ? 1 : this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    if (options.container && !options.canvas) {
      options.container.innerHTML = '';
      options.container.appendChild(this.canvas);
    }

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#071126');

    // Studio environment reflection for depth materials & warm/cool lighting rig
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x0b1220, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    keyLight.position.set(6, 8, 12);
    const rimLight = new THREE.DirectionalLight(0x23e2b8, 0.45);
    rimLight.position.set(-7, -3, -8);
    this.scene.add(hemiLight, keyLight, rimLight);

    this.camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
    this.camera.position.set(0, 0, 10.6);

    // Distant backdrop plane so camera parallax subtly moves the composition over depth
    const bgGeo = new THREE.PlaneGeometry(160, 160);
    const bgMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      depthWrite: false,
      toneMapped: false,
    });
    this.bgMesh = new THREE.Mesh(bgGeo, bgMat);
    this.bgMesh.position.set(0, 0, -18);
    this.bgMesh.renderOrder = -100;
    this.scene.add(this.bgMesh);

    // Optional preview alignment grid (never shown in export)
    this.gridGroup = this.buildGuideGrid();
    this.gridGroup.visible = false;
    this.scene.add(this.gridGroup);

    if (!this.exportMode && !this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildGuideGrid(): THREE.Group {
    const group = new THREE.Group();
    const grid = new THREE.GridHelper(24, 16, 0x23e2b8, 0x243652);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -5;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.25;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.25;
    }
    group.add(grid);

    // Rule-of-thirds center crosshair at z=0
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x23e2b8,
      transparent: true,
      opacity: 0.28,
      depthTest: false,
    });
    const crossGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.35, 0, 0),
      new THREE.Vector3(0.35, 0, 0),
      new THREE.Vector3(0, -0.35, 0),
      new THREE.Vector3(0, 0.35, 0),
    ]);
    const cross = new THREE.LineSegments(crossGeo, lineMat);
    cross.renderOrder = 999;
    group.add(cross);
    return group;
  }

  public getMaxRenderSize(): number {
    try {
      const gl = this.renderer.getContext();
      const maxRb = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096);
      const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
      return Math.max(512, Math.min(maxRb, maxTex));
    } catch {
      return 4096;
    }
  }

  public setSize(width: number, height: number): void {
    const safeW = Math.max(2, Math.round(width));
    const safeH = Math.max(2, Math.round(height));
    const pixelRatio = this.renderer.getPixelRatio();
    const targetW = Math.round(safeW * pixelRatio);
    const targetH = Math.round(safeH * pixelRatio);
    if (this.canvas.width === targetW && this.canvas.height === targetH) return;
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(safeW, safeH, false);
    if (this.latestProject) {
      this.syncScene(this.latestProject, this.latestTime);
    }
    this.renderer.render(this.scene, this.camera);
  }

  public setShowGrid(show: boolean): void {
    this.showGrid = show && !this.exportMode;
    this.gridGroup.visible = this.showGrid;
    this.requestRender();
  }

  public setSelectedLayerId(layerId: string | null): void {
    this.selectedLayerId = layerId;
    for (const node of this.nodes.values()) {
      node.outline.visible = !this.exportMode && node.id === layerId;
    }
    this.requestRender();
  }

  public captureThumbnail(maxWidth = 384): string | null {
    if (this.disposed) return null;
    try {
      const prevGrid = this.gridGroup.visible;
      const outlineStates = new Map<string, boolean>();
      for (const node of this.nodes.values()) {
        outlineStates.set(node.id, node.outline.visible);
        node.outline.visible = false;
      }
      this.gridGroup.visible = false;

      // Force synchronous frame so the thumbnail reflects the latest edit
      this.renderer.render(this.scene, this.camera);

      const srcW = Math.max(2, this.canvas.width);
      const srcH = Math.max(2, this.canvas.height);
      const scale = Math.min(1, maxWidth / srcW);
      const out = document.createElement('canvas');
      out.width = Math.max(16, Math.round(srcW * scale));
      out.height = Math.max(16, Math.round(srcH * scale));
      const ctx = out.getContext('2d');
      let dataUrl: string | null = null;
      if (ctx) {
        ctx.drawImage(this.canvas, 0, 0, out.width, out.height);
        dataUrl = out.toDataURL('image/jpeg', 0.78);
      }

      this.gridGroup.visible = prevGrid;
      for (const node of this.nodes.values()) {
        node.outline.visible = outlineStates.get(node.id) ?? false;
      }
      this.renderer.render(this.scene, this.camera);
      return dataUrl;
    } catch {
      return null;
    }
  }

  public syncScene(project: Project, time: number, override?: SceneRenderOverride): void {
    this.latestProject = project;
    this.latestTime = time;

    const effectiveRatio = override?.aspectRatio ?? project.aspectRatio;
    const baseDims = getStageDimensions(effectiveRatio);
    const maxTex = this.getMaxRenderSize();
    const bgW = override ? Math.min(maxTex, Math.max(2, Math.round(override.width))) : baseDims.width;
    const bgH = override ? Math.min(maxTex, Math.max(2, Math.round(override.height))) : baseDims.height;
    const bgSig = `${project.background.type}|${project.background.colorA}|${project.background.colorB}|${project.background.angle}|${effectiveRatio}|${bgW}x${bgH}`;
    if (bgSig !== this.bgSignature) {
      this.bgSignature = bgSig;
      const prev = this.bgMesh.material.map;
      const next = buildBackgroundTexture(project.background, bgW, bgH, this.maxAnisotropy);
      this.bgMesh.material.map = next;
      this.bgMesh.material.needsUpdate = true;
      prev?.dispose();
    }

    // Evaluate camera state at current time and adapt vertical FOV smoothly for narrow ratios
    // so switching between 16:9, 1:1, and 9:16 never stretches or clips the hero composition.
    const cam = evaluateCamera(project.camera, time);
    const aspect = this.camera.aspect || 16 / 9;
    const baseRad = THREE.MathUtils.degToRad(cam.fov);
    const effectiveFov =
      aspect < 16 / 9
        ? THREE.MathUtils.radToDeg(
            2 * Math.atan(Math.tan(baseRad / 2) * Math.min(2.15, (16 / 9) / aspect * 0.85)),
          )
        : cam.fov;
    this.camera.fov = Math.min(92, effectiveFov);
    this.camera.position.set(cam.x, cam.y, cam.z);
    this.camera.lookAt(cam.targetX, cam.targetY, 0);
    this.camera.updateProjectionMatrix();

    // Remove deleted layers and audio-only layers (audio has no stage mesh)
    const activeIds = new Set(project.layers.filter((l) => l.type !== 'audio').map((l) => l.id));
    for (const [id, node] of this.nodes.entries()) {
      if (!activeIds.has(id)) {
        this.disposeNode(node);
        this.nodes.delete(id);
      }
    }

    // Sync/update active visual layers
    project.layers.forEach((layer, index) => {
      if (layer.type === 'audio') return;
      const node = this.ensureNode(layer);
      const evaluated = evaluateLayer(layer, time);
      const t = evaluated.transform;

      let videoActive = true;
      if (layer.type === 'video') {
        videoActive = this.syncVideoNode(node, layer, time);
      }

      node.mesh.visible = evaluated.visibleAtTime && videoActive && t.opacity > 0.1;
      const rad = THREE.MathUtils.degToRad(t.rotation);
      const s = t.scale / 100;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const ox = node.offsetX * s;
      const oy = node.offsetY * s;
      node.mesh.position.set(
        t.x + ox * cos - oy * sin,
        t.y + ox * sin + oy * cos,
        t.z,
      );
      node.mesh.rotation.z = rad;
      node.mesh.scale.set(s, s, 1);
      node.mesh.material.opacity = t.opacity / 100;
      node.mesh.renderOrder = index * 2;
      node.outline.renderOrder = index * 2 + 1;
      node.outline.visible = !this.exportMode && layer.id === this.selectedLayerId && node.mesh.visible;
    });
  }

  public async preloadAssets(project: Project): Promise<void> {
    const loads: Promise<void>[] = [];
    for (const layer of project.layers) {
      if (layer.type === 'image' && layer.content.src) {
        loads.push(
          loadImageElement(layer.content.src)
            .then((img) => {
              const node = this.nodes.get(layer.id);
              if (node && !this.disposed) {
                const rebuilt = buildImageLayerTexture(layer, img, this.maxAnisotropy);
                this.applyTextureToNode(node, rebuilt);
              }
            })
            .catch(() => {
              // Keep graceful fallback texture if image cannot decode
            }),
        );
      } else if (layer.type === 'video' && layer.content.src) {
        const entry = this.getOrCreateVideoEntry(layer);
        if (!entry.ready && !entry.failed) {
          loads.push(
            new Promise<void>((resolve) => {
              const done = () => resolve();
              entry.el.addEventListener('loadeddata', done, { once: true });
              entry.el.addEventListener('error', done, { once: true });
              window.setTimeout(done, 2500);
            }),
          );
        }
      }
    }
    await Promise.all(loads);
  }

  public async seekVideosForTime(project: Project, time: number): Promise<void> {
    const seeks: Promise<void>[] = [];
    for (const layer of project.layers) {
      if (layer.type !== 'video' || !layer.content.src) continue;
      const sample = resolveVideoSampleTime(layer, time);
      if (!sample.active) continue;
      const entry = this.getOrCreateVideoEntry(layer);
      if (entry.failed || !entry.ready) continue;
      const target = Math.max(
        0,
        Math.min(entry.el.duration || layer.content.sourceDuration, sample.sourceTime),
      );
      if (Math.abs(entry.el.currentTime - target) > 0.03) {
        seeks.push(
          new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              const node = this.nodes.get(layer.id);
              if (node?.videoCanvas && node.videoCtx) {
                paintVideoFrameToCanvas(node.videoCtx, node.videoCanvas, layer, entry.el);
                node.baseTexture.needsUpdate = true;
                entry.lastPaintedTime = entry.el.currentTime;
              }
              resolve();
            };
            entry.el.addEventListener('seeked', finish, { once: true });
            window.setTimeout(finish, 400);
            try {
              entry.el.currentTime = target;
            } catch {
              finish();
            }
          }),
        );
      }
    }
    if (seeks.length > 0) await Promise.all(seeks);
  }

  public renderImmediate(project: Project, time: number, override?: SceneRenderOverride): void {
    this.syncScene(project, time, override);
    this.renderer.render(this.scene, this.camera);
  }

  public requestRender(): void {
    if (this.disposed || this.exportMode) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      if (this.latestProject) {
        this.syncScene(this.latestProject, this.latestTime);
      }
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 32);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const deadline = performance.now() + 64;
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && performance.now() < deadline) {
          this.frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 16);
        }
      };
      this.frameId = window.setTimeout(poll, 8);
    } catch {
      this.frameId = window.setTimeout(cb, 32);
    }
  }

  public pickLayer(clientX: number, clientY: number, project: Project): string | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, this.camera);
    const meshes: THREE.Mesh[] = [];
    for (const layer of project.layers) {
      if (!layer.visible) continue;
      const node = this.nodes.get(layer.id);
      if (node && node.mesh.visible) {
        meshes.push(node.mesh);
      }
    }

    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;

    // Sort front-most by z then renderOrder
    hits.sort((a, b) => {
      const dz = b.object.position.z - a.object.position.z;
      if (Math.abs(dz) > 0.01) return dz;
      return b.object.renderOrder - a.object.renderOrder;
    });

    const hitMesh = hits[0].object;
    return (hitMesh.userData.layerId as string) ?? null;
  }

  public projectClientToZPlane(clientX: number, clientY: number, zDepth: number): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, this.camera);
    _point.set(0, 0, zDepth);
    _plane.setFromNormalAndCoplanarPoint(_normal, _point);
    const intersected = this.raycaster.ray.intersectPlane(_plane, _hit);
    if (!intersected) return null;
    return { x: intersected.x, y: intersected.y };
  }

  public projectWorldToViewport(
    wx: number,
    wy: number,
    wz: number,
    viewportWidth: number,
    viewportHeight: number,
  ): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    _hit.set(wx, wy, wz).project(this.camera);
    return {
      x: ((_hit.x + 1) / 2) * viewportWidth,
      y: ((-_hit.y + 1) / 2) * viewportHeight,
    };
  }

  private ensureNode(layer: Layer): LayerNode {
    const sig = this.getSignature(layer);
    const existing = this.nodes.get(layer.id);

    if (existing) {
      if (existing.signature !== sig) {
        const built = this.buildTextureForLayer(layer);
        this.applyTextureToNode(existing, built);
        if (layer.type === 'image') {
          this.scheduleImageDecode(layer);
        }
      }
      return existing;
    }

    const built = this.buildTextureForLayer(layer);
    const geo = new THREE.PlaneGeometry(built.worldWidth, built.worldHeight);
    const mat = new THREE.MeshBasicMaterial({
      map: built.texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.layerId = layer.id;

    const edgeSource = new THREE.PlaneGeometry(built.contentWidth, built.contentHeight);
    const edgeGeo = new THREE.EdgesGeometry(edgeSource);
    edgeSource.dispose();
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x23e2b8,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const outline = new THREE.LineSegments(edgeGeo, edgeMat);
    outline.visible = false;
    mesh.add(outline);

    this.scene.add(mesh);

    const videoBuilt = built as {
      canvas?: HTMLCanvasElement;
      ctx?: CanvasRenderingContext2D;
    };
    const node: LayerNode = {
      id: layer.id,
      mesh,
      outline,
      signature: built.signature,
      worldWidth: built.worldWidth,
      worldHeight: built.worldHeight,
      offsetX: built.offsetX ?? 0,
      offsetY: built.offsetY ?? 0,
      baseTexture: built.texture,
      videoCanvas: videoBuilt.canvas,
      videoCtx: videoBuilt.ctx,
    };

    this.nodes.set(layer.id, node);

    if (layer.type === 'image') {
      this.scheduleImageDecode(layer);
    } else if (layer.type === 'video') {
      this.getOrCreateVideoEntry(layer);
    }

    return node;
  }

  private getSignature(layer: Layer): string {
    if (layer.type === 'text') return getTextSignature(layer);
    if (layer.type === 'shape') return getShapeSignature(layer);
    if (layer.type === 'video') return getVideoSignature(layer);
    if (layer.type === 'composition') return getCompositionSignature(layer);
    if (layer.type === 'image') return getImageSignature(layer);
    return layer.id;
  }

  private buildTextureForLayer(layer: Layer) {
    if (layer.type === 'text') {
      return buildTextLayerTexture(layer as TextLayer, this.maxAnisotropy);
    }
    if (layer.type === 'shape') {
      return buildShapeLayerTexture(layer as ShapeLayer, this.maxAnisotropy);
    }
    if (layer.type === 'composition') {
      return buildCompositionLayerTexture(layer as CompositionLayer, this.maxAnisotropy);
    }
    if (layer.type === 'video') {
      const entry = this.videoCache.get(layer.id);
      return buildVideoLayerTexture(
        layer as VideoLayer,
        entry && entry.src === layer.content.src ? entry.el : null,
        this.maxAnisotropy,
      );
    }
    return buildImageLayerTexture(layer as ImageLayer, null, this.maxAnisotropy);
  }

  private getOrCreateVideoEntry(layer: VideoLayer): VideoCacheEntry {
    const existing = this.videoCache.get(layer.id);
    if (existing && existing.src === layer.content.src) {
      return existing;
    }
    if (existing) {
      existing.el.pause();
      existing.el.removeAttribute('src');
      existing.el.load();
      this.videoCache.delete(layer.id);
    }

    const el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.src = layer.content.src;

    const entry: VideoCacheEntry = {
      el,
      src: layer.content.src,
      ready: false,
      failed: false,
      lastTargetTime: -1,
      lastPaintedTime: -1,
      seekPending: false,
    };

    const repaint = () => {
      if (this.disposed) return;
      const node = this.nodes.get(layer.id);
      const currentLayer = this.latestProject?.layers.find(
        (l): l is VideoLayer => l.id === layer.id && l.type === 'video',
      );
      if (!node || !node.videoCanvas || !node.videoCtx || !currentLayer) return;
      paintVideoFrameToCanvas(node.videoCtx, node.videoCanvas, currentLayer, entry.el);
      node.baseTexture.needsUpdate = true;
      entry.lastPaintedTime = entry.el.currentTime;
      this.onAssetReady?.();
      this.requestRender();
    };

    el.addEventListener('loadeddata', () => {
      entry.ready = true;
      entry.failed = false;
      repaint();
    });
    el.addEventListener('seeked', () => {
      entry.seekPending = false;
      repaint();
    });
    el.addEventListener('error', () => {
      entry.failed = true;
      const node = this.nodes.get(layer.id);
      const currentLayer = this.latestProject?.layers.find(
        (l): l is VideoLayer => l.id === layer.id && l.type === 'video',
      );
      if (node && node.videoCanvas && node.videoCtx && currentLayer) {
        paintVideoFrameToCanvas(
          node.videoCtx,
          node.videoCanvas,
          currentLayer,
          null,
          'Re-import video file',
        );
        node.baseTexture.needsUpdate = true;
        this.requestRender();
      }
    });

    this.videoCache.set(layer.id, entry);
    return entry;
  }

  private syncVideoNode(node: LayerNode, layer: VideoLayer, compTime: number): boolean {
    const sample = resolveVideoSampleTime(layer, compTime);
    if (!sample.active) return false;
    if (!layer.content.src) return true;

    const entry = this.getOrCreateVideoEntry(layer);
    if (entry.failed) return true;

    const targetTime = Math.max(0, Math.min(entry.el.duration || layer.content.sourceDuration, sample.sourceTime));
    entry.lastTargetTime = targetTime;

    if (entry.ready && node.videoCanvas && node.videoCtx) {
      const diff = Math.abs(entry.el.currentTime - targetTime);
      if (diff > 0.045 && !entry.seekPending) {
        try {
          entry.seekPending = true;
          entry.el.currentTime = targetTime;
        } catch {
          entry.seekPending = false;
        }
      } else if (Math.abs(entry.lastPaintedTime - entry.el.currentTime) > 0.01) {
        paintVideoFrameToCanvas(node.videoCtx, node.videoCanvas, layer, entry.el);
        node.baseTexture.needsUpdate = true;
        entry.lastPaintedTime = entry.el.currentTime;
      }
    }

    return true;
  }

  private scheduleImageDecode(layer: ImageLayer): void {
    const src = layer.content.src;
    if (!src) return;
    const expectedSig = getImageSignature(layer);
    loadImageElement(src)
      .then((img) => {
        if (this.disposed) return;
        const node = this.nodes.get(layer.id);
        if (!node || node.signature !== expectedSig) return;
        const built = buildImageLayerTexture(layer, img, this.maxAnisotropy);
        this.applyTextureToNode(node, built);
        this.onAssetReady?.();
        this.requestRender();
      })
      .catch(() => {
        // Fallback surface stays visible
      });
  }

  private applyTextureToNode(
    node: LayerNode,
    built: {
      texture: THREE.CanvasTexture;
      worldWidth: number;
      worldHeight: number;
      contentWidth: number;
      contentHeight: number;
      offsetX?: number;
      offsetY?: number;
      signature: string;
      canvas?: HTMLCanvasElement;
      ctx?: CanvasRenderingContext2D;
    },
  ): void {
    const prevTexture = node.baseTexture;
    const prevGeo = node.mesh.geometry;
    const prevEdge = node.outline.geometry;

    const newGeo = new THREE.PlaneGeometry(built.worldWidth, built.worldHeight);
    const edgeSource = new THREE.PlaneGeometry(built.contentWidth, built.contentHeight);
    node.mesh.geometry = newGeo;
    node.outline.geometry = new THREE.EdgesGeometry(edgeSource);
    edgeSource.dispose();
    node.mesh.material.map = built.texture;
    node.mesh.material.needsUpdate = true;

    node.baseTexture = built.texture;
    node.worldWidth = built.worldWidth;
    node.worldHeight = built.worldHeight;
    node.offsetX = built.offsetX ?? 0;
    node.offsetY = built.offsetY ?? 0;
    node.signature = built.signature;
    if (built.canvas && built.ctx) {
      node.videoCanvas = built.canvas;
      node.videoCtx = built.ctx;
    }

    prevTexture.dispose();
    prevGeo.dispose();
    prevEdge.dispose();
  }

  private disposeNode(node: LayerNode): void {
    this.scene.remove(node.mesh);
    node.mesh.geometry.dispose();
    node.mesh.material.dispose();
    node.outline.geometry.dispose();
    node.outline.material.dispose();
    node.baseTexture.dispose();
    const vid = this.videoCache.get(node.id);
    if (vid) {
      vid.el.pause();
      vid.el.removeAttribute('src');
      vid.el.load();
      this.videoCache.delete(node.id);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    for (const node of this.nodes.values()) {
      this.disposeNode(node);
    }
    this.nodes.clear();
    for (const vid of this.videoCache.values()) {
      vid.el.pause();
      vid.el.removeAttribute('src');
      vid.el.load();
    }
    this.videoCache.clear();

    this.bgMesh.geometry.dispose();
    this.bgMesh.material.map?.dispose();
    this.bgMesh.material.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
