// Drawing-buffer pixels for both destinations and their single reusable offscreen target.
export const PORTRAIT_QUERY = '(max-aspect-ratio: 9/10)';

export function paneRects(width, height, portrait) {
  const half = Math.floor((portrait ? height : width) / 2);
  if (portrait) return [
    { x: 0, y: height - half, w: width, h: half },
    { x: 0, y: 0, w: width, h: height - half },
  ];
  return [
    { x: 0, y: 0, w: half, h: height },
    { x: half, y: 0, w: width - half, h: height },
  ];
}
export function sceneSize(width, height, renderScale) {
  const scale = Math.min(renderScale, Math.sqrt(2.6e6 / (2 * width * height)));
  return { w: Math.max(2, Math.floor(width * scale)), h: Math.max(2, Math.floor(height * scale)) };
}
