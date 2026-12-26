import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasOpaquePixelNear,
  isUvInsideContentBox,
  pickTopmostLayerId,
  sortLayerHitsTopmost,
  uvToCanvasPixel,
  type LayerHitCandidate,
} from './hitTest';

test('sortLayerHitsTopmost prioritizes higher renderOrder (layer stack / draw order) first, then Z', () => {
  const sorted = sortLayerHitsTopmost([
    { id: 'bottom', z: 2.0, renderOrder: 0 },
    { id: 'topSameOrderFrontZ', z: 1.5, renderOrder: 4 },
    { id: 'topSameOrderBackZ', z: 0.2, renderOrder: 4 },
    { id: 'midOrder', z: 1.8, renderOrder: 2 },
  ]);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['topSameOrderFrontZ', 'topSameOrderBackZ', 'midOrder', 'bottom'],
  );
});

test('uvToCanvasPixel and isUvInsideContentBox map PlaneGeometry UVs accurately', () => {
  const topLeft = uvToCanvasPixel(0, 1, 200, 100);
  assert.deepEqual(topLeft, { px: 0, py: 0 });
  const center = uvToCanvasPixel(0.5, 0.5, 200, 100);
  assert.deepEqual(center, { px: 100, py: 50 });

  assert.equal(isUvInsideContentBox(0.5, 0.5, 6, 4, 4, 2), true);
  assert.equal(isUvInsideContentBox(0.05, 0.5, 6, 4, 4, 2), false);
});

test('hasOpaquePixelNear catches thin strokes within neighborhood radius', () => {
  const alphaAt = (x: number, y: number) => (x === 52 && y === 50 ? 255 : 0);
  assert.equal(hasOpaquePixelNear(alphaAt, 50, 50, 100, 100, 3, 12), true);
  assert.equal(hasOpaquePixelNear(alphaAt, 30, 30, 100, 100, 3, 12), false);

  const glyphStroke = (x: number, y: number) => (x === 56 && y === 50 ? 255 : 0);
  assert.equal(hasOpaquePixelNear(glyphStroke, 50, 50, 100, 100, 12, 12), true);
});

test('pickTopmostLayerId selects opaque layer underneath transparent top margin and topmost opaque overlap', () => {
  const topTextWithTransparentCorner: LayerHitCandidate = {
    layerId: 'text-top',
    z: 0,
    renderOrder: 4,
    uvX: 0.1,
    uvY: 0.9,
    worldWidth: 6,
    worldHeight: 3,
    contentWidth: 5,
    contentHeight: 2,
    layerType: 'text',
  };
  const bottomRectOpaque: LayerHitCandidate = {
    layerId: 'rect-bottom',
    z: 0,
    renderOrder: 2,
    uvX: 0.5,
    uvY: 0.5,
    worldWidth: 6,
    worldHeight: 4,
    contentWidth: 5.5,
    contentHeight: 3.5,
    layerType: 'shape',
  };

  // Transparent pixel on topTextWithTransparentCorner falls through to rect-bottom
  const hitUnderTransparentCorner = pickTopmostLayerId(
    [bottomRectOpaque, topTextWithTransparentCorner],
    (c) => (c.layerId === 'rect-bottom' ? true : false),
  );
  assert.equal(hitUnderTransparentCorner, 'rect-bottom');

  // Opaque pixel on both chooses topTextWithTransparentCorner
  const hitWhenBothOpaque = pickTopmostLayerId(
    [bottomRectOpaque, topTextWithTransparentCorner],
    () => true,
  );
  assert.equal(hitWhenBothOpaque, 'text-top');

  // Masked-out region falls through even if underlying pixel is opaque
  const maskedTop: LayerHitCandidate = {
    ...bottomRectOpaque,
    layerId: 'masked-top',
    renderOrder: 6,
    uvX: 0.05,
    uvY: 0.05,
    mask: {
      enabled: true,
      type: 'ellipse',
      x: 0,
      y: 0,
      width: 0.5,
      height: 0.5,
      rotation: 0,
      feather: 0,
      expansion: 0,
      opacity: 100,
      invert: false,
    },
  };
  const hitBehindMask = pickTopmostLayerId([bottomRectOpaque, maskedTop], () => true);
  assert.equal(hitBehindMask, 'rect-bottom');
});
