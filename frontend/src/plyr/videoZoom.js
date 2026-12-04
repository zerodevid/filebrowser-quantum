import {
  clampPan,
  clampScale,
  containSize,
  pointFromCenter,
  wheelZoomFactor,
  zoomAtPoint,
} from "@/utils/panZoom.js";

/**
 * Pan/zoom for a <video> inside a Plyr player.
 *
 * Listeners are registered in the capture phase on the gesture surface so they
 * run before the viewer's swipe / tap / long-press handlers. Events are only
 * taken over while the video is zoomed, or for two-finger pinches and wheel;
 * at 1x every other gesture keeps working as before.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.surface  element receiving pointer events (plyr wrapper)
 * @param {HTMLVideoElement} opts.video
 * @param {(el: Element) => boolean} opts.isControlTarget  true for plyr controls/menus
 * @param {(view: {scale:number,x:number,y:number}) => void} [opts.onChange]
 * @param {() => void} [opts.onGestureStart]  cancel competing gestures (long press, swipe)
 * @param {() => void} [opts.onTap]  single tap while zoomed (we swallow the native one)
 * @param {number} [opts.maxScale]
 */
export function createVideoZoom({
  surface,
  video,
  isControlTarget,
  onChange = () => {},
  onGestureStart = () => {},
  onTap = () => {},
  maxScale = 8,
}) {
  let view = { scale: 1, x: 0, y: 0 };
  let pinch = null; // { dist, mid }
  let drag = null; // { x, y, moved }
  let suppressClickUntil = 0;
  const box = () => video.parentElement || surface;

  function contentSize() {
    const w = video.offsetWidth;
    const h = video.offsetHeight;
    const fitted = containSize(video.videoWidth, video.videoHeight, w, h);
    return { w: fitted.width, h: fitted.height, vw: w, vh: h };
  }

  function apply(animate = false) {
    video.style.transformOrigin = "center center";
    video.style.transition = animate ? "transform 0.18s ease-out" : "none";
    video.style.transform =
      view.scale === 1 ? "" : `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    surface.classList.toggle("video-zoomed", view.scale > 1);
    onChange({ ...view });
  }

  function setView(scale, px = 0, py = 0, animate = false) {
    const s = clampScale(scale, 1, maxScale);
    const { w, h, vw, vh } = contentSize();
    view = clampPan(zoomAtPoint(view, s, px, py), w, h, vw, vh);
    apply(animate);
  }

  const zoomed = () => view.scale > 1;
  const fromCenter = (clientX, clientY) => pointFromCenter(box(), clientX, clientY);
  const handled = (e, prevent = true) => {
    e.stopPropagation();
    if (prevent && e.cancelable) e.preventDefault();
  };

  function onWheel(e) {
    if (isControlTarget(e.target)) return;
    const p = fromCenter(e.clientX, e.clientY);
    setView(view.scale * wheelZoomFactor(e), p.x, p.y);
    handled(e);
  }

  function pinchState(touches) {
    const [a, b] = touches;
    return {
      dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
      mid: fromCenter((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2),
    };
  }

  function onTouchStart(e) {
    if (isControlTarget(e.target)) return;
    if (e.touches.length === 2) {
      onGestureStart();
      drag = null;
      pinch = pinchState(e.touches);
      handled(e);
      return;
    }
    if (e.touches.length === 1 && zoomed()) {
      const t = e.touches[0];
      drag = { x: t.clientX, y: t.clientY, moved: false };
      handled(e, false);
    }
  }

  function onTouchMove(e) {
    if (pinch && e.touches.length >= 2) {
      const next = pinchState(e.touches);
      view = { ...view, x: view.x + next.mid.x - pinch.mid.x, y: view.y + next.mid.y - pinch.mid.y };
      setView(view.scale * (next.dist / pinch.dist), next.mid.x, next.mid.y);
      pinch = next;
      handled(e);
      return;
    }
    if (drag && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - drag.x;
      const dy = t.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      drag.x = t.clientX;
      drag.y = t.clientY;
      view = { ...view, x: view.x + dx, y: view.y + dy };
      setView(view.scale);
      handled(e);
    }
  }

  function onTouchEnd(e) {
    if (pinch) {
      if (e.touches.length < 2) {
        pinch = null;
        // Keep panning with the finger that stays down.
        if (e.touches.length === 1 && zoomed()) {
          const t = e.touches[0];
          drag = { x: t.clientX, y: t.clientY, moved: true };
        }
      }
      handled(e);
      return;
    }
    if (drag) {
      const wasTap = !drag.moved;
      drag = null;
      handled(e); // also blocks the synthesized click
      if (wasTap) onTap();
    }
  }

  function onMouseDown(e) {
    if (e.button !== 0 || !zoomed() || isControlTarget(e.target)) return;
    drag = { x: e.clientX, y: e.clientY, moved: false };
    document.addEventListener("mousemove", onDocMouseMove, true);
    document.addEventListener("mouseup", onDocMouseUp, true);
    handled(e);
  }

  function onDocMouseMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    view = { ...view, x: view.x + dx, y: view.y + dy };
    setView(view.scale);
    e.preventDefault();
  }

  function onDocMouseUp() {
    if (drag?.moved) suppressClickUntil = Date.now() + 350;
    drag = null;
    document.removeEventListener("mousemove", onDocMouseMove, true);
    document.removeEventListener("mouseup", onDocMouseUp, true);
  }

  function onClick(e) {
    if (Date.now() < suppressClickUntil) handled(e);
  }

  const resizeObserver =
    typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => setView(view.scale)) : null;
  resizeObserver?.observe(box());

  const touchOpts = { capture: true, passive: false };
  surface.addEventListener("wheel", onWheel, touchOpts);
  surface.addEventListener("touchstart", onTouchStart, touchOpts);
  surface.addEventListener("touchmove", onTouchMove, touchOpts);
  surface.addEventListener("touchend", onTouchEnd, touchOpts);
  surface.addEventListener("touchcancel", onTouchEnd, touchOpts);
  surface.addEventListener("mousedown", onMouseDown, true);
  surface.addEventListener("click", onClick, true);

  return {
    get scale() {
      return view.scale;
    },
    maxScale,
    zoomIn: () => setView(view.scale * 1.5, 0, 0, true),
    zoomOut: () => setView(view.scale / 1.5, 0, 0, true),
    reset: () => setView(1, 0, 0, true),
    destroy() {
      resizeObserver?.disconnect();
      surface.removeEventListener("wheel", onWheel, touchOpts);
      surface.removeEventListener("touchstart", onTouchStart, touchOpts);
      surface.removeEventListener("touchmove", onTouchMove, touchOpts);
      surface.removeEventListener("touchend", onTouchEnd, touchOpts);
      surface.removeEventListener("touchcancel", onTouchEnd, touchOpts);
      surface.removeEventListener("mousedown", onMouseDown, true);
      surface.removeEventListener("click", onClick, true);
      onDocMouseUp();
      view = { scale: 1, x: 0, y: 0 };
      video.style.transform = "";
      surface.classList.remove("video-zoomed");
    },
  };
}
