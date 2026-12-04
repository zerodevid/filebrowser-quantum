/**
 * Shared pan/zoom math for the image and video viewers.
 *
 * View model: content is centered in its container and drawn with
 * `translate(x, y) scale(scale)` around its own center, so (x, y) is the offset
 * of the content center from the container center, in CSS pixels.
 */

export const MIN_SCALE = 1;

/** Snap values that are "basically 1" so `scale === 1` checks stay reliable. */
export function clampScale(scale, min = MIN_SCALE, max = 8) {
  const s = Math.max(min, Math.min(max, scale));
  return Math.abs(s - 1) < 0.01 ? 1 : s;
}

/**
 * Change the scale while keeping the screen point (px, py) still.
 * px/py are relative to the container center.
 */
export function zoomAtPoint(view, newScale, px, py) {
  const k = newScale / view.scale;
  return {
    scale: newScale,
    x: px - (px - view.x) * k,
    y: py - (py - view.y) * k,
  };
}

/**
 * Keep the content covering the container while zoomed: it can be dragged only
 * as far as its own edges. Content smaller than the container stays centered.
 * contentW/contentH are the unscaled on-screen size of the content.
 */
export function clampPan(view, contentW, contentH, viewW, viewH) {
  if (view.scale <= 1) {
    return { ...view, x: 0, y: 0 };
  }
  const maxX = Math.max(0, (contentW * view.scale - viewW) / 2);
  const maxY = Math.max(0, (contentH * view.scale - viewH) / 2);
  return {
    ...view,
    x: Math.max(-maxX, Math.min(maxX, view.x)),
    y: Math.max(-maxY, Math.min(maxY, view.y)),
  };
}

/** Size of a naturalW x naturalH box drawn with object-fit: contain in boxW x boxH. */
export function containSize(naturalW, naturalH, boxW, boxH) {
  if (!naturalW || !naturalH || !boxW || !boxH) {
    return { width: boxW || 0, height: boxH || 0 };
  }
  const k = Math.min(boxW / naturalW, boxH / naturalH);
  return { width: naturalW * k, height: naturalH * k };
}

/**
 * Multiplicative zoom factor for a wheel event. Mouse wheels give large steps,
 * trackpad pinches (ctrlKey wheel) give many small ones; both feel even.
 */
export function wheelZoomFactor(event) {
  let dy = event.deltaY;
  if (event.deltaMode === 1) dy *= 16; // lines
  else if (event.deltaMode === 2) dy *= 400; // pages
  const speed = event.ctrlKey ? 0.01 : 0.0025;
  const clamped = Math.max(-100, Math.min(100, dy));
  return Math.exp(-clamped * speed);
}

/** Point of a mouse/touch event relative to the center of `el`. */
export function pointFromCenter(el, clientX, clientY) {
  const r = el.getBoundingClientRect();
  return {
    x: clientX - (r.left + r.width / 2),
    y: clientY - (r.top + r.height / 2),
  };
}

/** Scale that shows the media at its native pixel size (1:1), relative to fit. */
export function actualPixelsScale(naturalW, displayedW) {
  if (!naturalW || !displayedW) return 1;
  return naturalW / displayedW;
}
