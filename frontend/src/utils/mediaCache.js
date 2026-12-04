/**
 * In-memory cache of full-size images for the previewer.
 *
 * The raw file endpoint answers `Cache-Control: private, no-cache`, so every
 * revisit costs a revalidation round trip (slow through a tunnel) and nothing is
 * downloaded ahead of time. Here neighbouring images are fetched in the
 * background, kept as decoded blob URLs, and handed to the viewer instantly.
 *
 * Entries are keyed by source + path + modified time, so an edited file is
 * fetched again. A byte budget and an entry cap bound memory; the least
 * recently used entries are evicted (and their blob URLs revoked).
 */
import { state } from "@/store";
import { isRawImageMimeType } from "@/utils/mimetype.js";

const MAX_ENTRIES = 40;
const MAX_BYTES = 350 * 1024 * 1024;
const MAX_ITEM_BYTES = 60 * 1024 * 1024; // don't keep huge originals in memory
const MAX_CONCURRENT = 3;

/** key -> { url, bytes } ; Map order = LRU order (oldest first) */
const entries = new Map();
/** key -> Promise<string|null> */
const inflight = new Map();
const queue = [];
let running = 0;
let totalBytes = 0;

export function imageCacheKey(item) {
  if (!item?.path) return "";
  return `${item.source || "share"}|${item.path}|${item.modified || ""}`;
}

/** Images the <img> viewer can show directly (no HEIC/RAW/TIFF conversion path). */
export function isPreloadableImage(item) {
  const type = item?.type || "";
  if (!type.startsWith("image/")) return false;
  if (type === "image/heic" || type === "image/heif" || type === "image/tiff") return false;
  if (isRawImageMimeType(type)) return false;
  return !(item.size && item.size > MAX_ITEM_BYTES);
}

/** Cached blob URL for an item, or null. Marks it as recently used. */
export function getCachedImage(key) {
  const e = key && entries.get(key);
  if (!e) return null;
  entries.delete(key);
  entries.set(key, e);
  return e.url;
}

function evict() {
  while (entries.size > MAX_ENTRIES || totalBytes > MAX_BYTES) {
    const [oldKey, old] = entries.entries().next().value;
    entries.delete(oldKey);
    totalBytes -= old.bytes;
    URL.revokeObjectURL(old.url);
  }
}

async function fetchAndDecode(key, url) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: state.sessionId ? { sessionId: state.sessionId } : {},
  });
  if (!res.ok) return null;
  const blob = await res.blob();
  if (!blob.type.startsWith("image/") || blob.size > MAX_ITEM_BYTES) return null;
  const objectUrl = URL.createObjectURL(blob);
  // Decode now so showing it later doesn't stall a frame.
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
  } catch (_e) {
    // Undecodable here (rare formats) — still usable as a src.
  }
  entries.set(key, { url: objectUrl, bytes: blob.size });
  totalBytes += blob.size;
  evict();
  return objectUrl;
}

function pump() {
  while (running < MAX_CONCURRENT && queue.length) {
    const job = queue.shift();
    running++;
    void fetchAndDecode(job.key, job.url)
      .catch(() => null)
      .then((result) => {
        running--;
        inflight.delete(job.key);
        job.resolve(result);
        pump();
      });
  }
}

/**
 * Fetch an image into the cache (no-op if cached or already queued).
 * `priority` jobs jump the queue (e.g. the very next image).
 */
export function preloadImage(key, url, { priority = false } = {}) {
  if (!key || !url) return Promise.resolve(null);
  if (entries.has(key)) return Promise.resolve(entries.get(key).url);
  if (inflight.has(key)) return inflight.get(key);
  const p = new Promise((resolve) => {
    const job = { key, url, resolve };
    if (priority) queue.unshift(job);
    else queue.push(job);
  });
  inflight.set(key, p);
  pump();
  return p;
}

/** Drop queued (not yet started) preloads, e.g. after jumping far away. */
export function cancelQueuedPreloads() {
  for (const job of queue.splice(0)) {
    inflight.delete(job.key);
    job.resolve(null);
  }
}

export function clearMediaCache() {
  cancelQueuedPreloads();
  for (const e of entries.values()) URL.revokeObjectURL(e.url);
  entries.clear();
  totalBytes = 0;
}
