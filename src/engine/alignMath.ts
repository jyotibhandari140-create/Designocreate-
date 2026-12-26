import type { AspectRatio, Layer } from './types';

export interface BoundingBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export function getStageWorldBounds(aspectRatio: AspectRatio = '16:9'): BoundingBox {
  const aspect = aspectRatio === '9:16' ? 9 / 16 : aspectRatio === '1:1' ? 1.0 : 16 / 9;
  const worldHeight = 7.2;
  const worldWidth = worldHeight * aspect;
  const halfW = worldWidth / 2;
  const halfH = worldHeight / 2;
  return {
    minX: -halfW,
    maxX: halfW,
    minY: -halfH,
    maxY: halfH,
    width: worldWidth,
    height: worldHeight,
    centerX: 0,
    centerY: 0,
  };
}

export function computeLayerBoundingBox(layer: Layer): BoundingBox {
  const t = layer.transform;
  const s = (t.scale ?? 100) / 100;

  let baseW = 3.2;
  let baseH = 2.4;

  if (layer.type === 'shape') {
    baseW = layer.content.width || 3.2;
    baseH = layer.content.height || 2.4;
  } else if (layer.type === 'image') {
    baseW = layer.content.width || 4.0;
    baseH = layer.content.height || 3.0;
  } else if (layer.type === 'text') {
    const len = Math.max(1, (layer.content.text || '').length);
    baseW = Math.min(8.0, Math.max(1.5, len * 0.38));
    baseH = 1.6;
  } else if (layer.type === 'video') {
    baseW = 5.2;
    baseH = 3.0;
  } else if (layer.type === 'composition') {
    baseW = layer.content.width || 4.2;
    baseH = layer.content.height || 2.5;
  } else if (layer.type === 'stickman') {
    baseW = layer.content.width || 3.2;
    baseH = layer.content.height || 4.2;
  }

  const w = baseW * s;
  const h = baseH * s;
  const halfW = w / 2;
  const halfH = h / 2;

  return {
    minX: t.x - halfW,
    maxX: t.x + halfW,
    minY: t.y - halfH,
    maxY: t.y + halfH,
    width: w,
    height: h,
    centerX: t.x,
    centerY: t.y,
  };
}

export function computeUnionBounds(layers: Layer[]): BoundingBox {
  if (!layers.length) return getStageWorldBounds();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const l of layers) {
    const b = computeLayerBoundingBox(l);
    if (b.minX < minX) minX = b.minX;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

export type AlignAction =
  | 'left'
  | 'center'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom'
  | 'distributeH'
  | 'distributeV'
  | 'flipH'
  | 'flipV';

export function alignLayers(
  layers: Layer[],
  targetLayerIds: string[],
  action: AlignAction,
  aspectRatio: AspectRatio = '16:9',
): Layer[] {
  const selected = layers.filter((l) => targetLayerIds.includes(l.id));
  if (!selected.length) return layers;

  const stage = getStageWorldBounds(aspectRatio);
  const isMulti = selected.length > 1;
  const refBox = isMulti ? computeUnionBounds(selected) : stage;

  // Single layer aligns directly to composition bounds; multi-selection aligns to its collective boundary
  const alignTargetX = (b: BoundingBox): number => {
    switch (action) {
      case 'left':
        return refBox.minX + b.width / 2;
      case 'center':
        return refBox.centerX;
      case 'right':
        return refBox.maxX - b.width / 2;
      default:
        return b.centerX;
    }
  };

  const alignTargetY = (b: BoundingBox): number => {
    switch (action) {
      case 'top':
        return refBox.maxY - b.height / 2;
      case 'middle':
        return refBox.centerY;
      case 'bottom':
        return refBox.minY + b.height / 2;
      default:
        return b.centerY;
    }
  };

  if (action === 'distributeH' && selected.length >= 3) {
    const sorted = [...selected].sort((a, b) => a.transform.x - b.transform.x);
    const startX = sorted[0].transform.x;
    const endX = sorted[sorted.length - 1].transform.x;
    const step = (endX - startX) / (sorted.length - 1);
    const posMap = new Map<string, number>();
    sorted.forEach((l, idx) => posMap.set(l.id, Number((startX + idx * step).toFixed(2))));
    return layers.map((l) =>
      posMap.has(l.id)
        ? { ...l, transform: { ...l.transform, x: posMap.get(l.id)! } }
        : l,
    );
  }

  if (action === 'distributeV' && selected.length >= 3) {
    const sorted = [...selected].sort((a, b) => a.transform.y - b.transform.y);
    const startY = sorted[0].transform.y;
    const endY = sorted[sorted.length - 1].transform.y;
    const step = (endY - startY) / (sorted.length - 1);
    const posMap = new Map<string, number>();
    sorted.forEach((l, idx) => posMap.set(l.id, Number((startY + idx * step).toFixed(2))));
    return layers.map((l) =>
      posMap.has(l.id)
        ? { ...l, transform: { ...l.transform, y: posMap.get(l.id)! } }
        : l,
    );
  }

  if (action === 'flipH') {
    return layers.map((l) => {
      if (!targetLayerIds.includes(l.id)) return l;
      return {
        ...l,
        transform: {
          ...l.transform,
          rotation: Number((-l.transform.rotation).toFixed(2)),
        },
      };
    });
  }

  if (action === 'flipV') {
    return layers.map((l) => {
      if (!targetLayerIds.includes(l.id)) return l;
      return {
        ...l,
        transform: {
          ...l.transform,
          rotation: Number((180 - l.transform.rotation).toFixed(2)),
        },
      };
    });
  }

  return layers.map((l) => {
    if (!targetLayerIds.includes(l.id)) return l;
    const b = computeLayerBoundingBox(l);
    const nextX =
      action === 'left' || action === 'center' || action === 'right'
        ? Number(alignTargetX(b).toFixed(2))
        : l.transform.x;
    const nextY =
      action === 'top' || action === 'middle' || action === 'bottom'
        ? Number(alignTargetY(b).toFixed(2))
        : l.transform.y;
    return {
      ...l,
      transform: {
        ...l.transform,
        x: nextX,
        y: nextY,
      },
    };
  });
}
