import { describe, expect, it } from "vitest";
import { clampPan, clampScale, containSize, wheelZoomFactor, zoomAtPoint } from "./panZoom.js";

describe("panZoom", () => {
  it("keeps the anchor point still when zooming", () => {
    const v = zoomAtPoint({ scale: 1, x: 0, y: 0 }, 2, 100, -50);
    // content point under (100,-50) was (100,-50); after zoom it maps to x + 2*c
    expect(v.x + 2 * 100).toBe(100);
    expect(v.y + 2 * -50).toBe(-50);
  });

  it("round-trips zoom in and out to the original view", () => {
    const a = { scale: 1.5, x: 20, y: -10 };
    const b = zoomAtPoint(zoomAtPoint(a, 3, 40, 40), 1.5, 40, 40);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it("clamps pan to the content edges and recenters at 1x", () => {
    expect(clampPan({ scale: 2, x: 999, y: -999 }, 400, 300, 400, 300)).toEqual({ scale: 2, x: 200, y: -150 });
    expect(clampPan({ scale: 1, x: 50, y: 50 }, 400, 300, 400, 300)).toEqual({ scale: 1, x: 0, y: 0 });
    // content narrower than the view stays centered on that axis
    expect(clampPan({ scale: 1.5, x: 80, y: 0 }, 200, 300, 400, 300).x).toBe(0);
  });

  it("clamps and snaps scale", () => {
    expect(clampScale(0.5)).toBe(1);
    expect(clampScale(1.004)).toBe(1);
    expect(clampScale(50, 1, 8)).toBe(8);
  });

  it("fits media with object-fit contain", () => {
    expect(containSize(1920, 1080, 960, 960)).toEqual({ width: 960, height: 540 });
  });

  it("zooms in on wheel up and out on wheel down", () => {
    expect(wheelZoomFactor({ deltaY: -100, deltaMode: 0 })).toBeGreaterThan(1);
    expect(wheelZoomFactor({ deltaY: 100, deltaMode: 0 })).toBeLessThan(1);
  });
});
