<template>
  <div
    v-if="items.length > 1"
    class="filmstrip"
    :class="{ 'filmstrip--hidden': !visible }"
    role="listbox"
    :aria-label="$t('gallery.filmstrip')"
    @mouseenter="setHover(true)"
    @mouseleave="setHover(false)"
    @touchstart.stop
    @mousedown.stop
    @wheel.stop="onWheel"
  >
    <div ref="track" class="filmstrip__track">
      <button
        v-for="item in items"
        :key="item.key"
        :ref="(el) => registerThumb(item, el)"
        type="button"
        role="option"
        class="filmstrip__item"
        :class="{ 'filmstrip__item--active': item.name === currentName }"
        :aria-selected="item.name === currentName"
        :title="item.name"
        @click="open(item)"
      >
        <img v-if="thumbs[item.key]" :src="thumbs[item.key]" alt="" draggable="false" />
        <i v-else class="material-symbols filmstrip__icon">{{ item.isVideo ? 'movie' : 'image' }}</i> <!-- eslint-disable-line @intlify/vue-i18n/no-raw-text -->
        <i v-if="item.isVideo" class="material-symbols filmstrip__badge">play_circle</i>
      </button>
    </div>
  </div>
</template>

<script>
import { resourcesApi } from "@/api";
import { getters, mutations, state } from "@/store";
import { globalVars } from "@/utils/constants";
import { getBestCachedImage, setImageLoaded } from "@/utils/imageCache";
import { getTypeInfo } from "@/utils/mimetype.js";
import { buildItemUrl, joinPath, removeLastDir } from "@/utils/url.js";

/**
 * Thumbnail strip of the images and videos in the current folder, shown along
 * the bottom of the previewer. Thumbnails load lazily as they scroll into view
 * and are shared with the listing's thumbnail cache.
 */
export default {
  name: "Filmstrip",
  data() {
    return {
      thumbs: {}, // key -> url
      hover: false,
      active: false,
      activeTimer: null,
    };
  },
  computed: {
    currentName() {
      return state.req?.name;
    },
    dirPath() {
      return removeLastDir(state.req?.path || "") || "/";
    },
    items() {
      const listing = state.navigation.listing;
      if (!Array.isArray(listing) || !state.req) return [];
      return mutations.sortNavigationItems(listing)
        .filter((it) => it.type !== "directory")
        .map((it) => ({ it, simple: getTypeInfo(it.type).simpleType }))
        .filter(({ simple }) => simple === "image" || simple === "video")
        .map(({ it, simple }) => {
          const path = joinPath(this.dirPath, it.name);
          const source = it.source || state.req.source;
          return {
            name: it.name,
            path,
            source,
            modified: it.modified,
            hasPreview: it.hasPreview !== false,
            isVideo: simple === "video",
            key: `${source}|${path}|${it.modified || ""}`,
          };
        });
    },
    visible() {
      return state.navigation.show || this.hover || this.active;
    },
  },
  watch: {
    currentName() {
      this.$nextTick().then(() => this.scrollToCurrent(true));
    },
    items() {
      this.$nextTick().then(() => this.scrollToCurrent(false));
    },
    visible: {
      immediate: true,
      handler(v) {
        // Lets the zoom bar and other overlays sit above the strip.
        const el = document.getElementById("previewer");
        el?.style.setProperty("--gallery-bottom-inset", v && this.items.length > 1 ? "84px" : "0px");
      },
    },
  },
  created() {
    this.thumbEls = new Map();
    this.loading = new Set();
    this.controllers = new Set();
  },
  mounted() {
    this.observer = new IntersectionObserver(this.onIntersect, {
      root: this.$refs.track || null,
      rootMargin: "0px 400px",
    });
    for (const [el] of this.thumbEls) this.observer.observe(el);
    document.addEventListener("mousemove", this.onActivity, { passive: true });
    this.$nextTick().then(() => this.scrollToCurrent(false));
  },
  beforeUnmount() {
    this.observer?.disconnect();
    for (const c of this.controllers) c.abort();
    document.removeEventListener("mousemove", this.onActivity);
    clearTimeout(this.activeTimer);
    if (this.hover) mutations.setNavigationHover(false);
    document.getElementById("previewer")?.style.removeProperty("--gallery-bottom-inset");
  },
  methods: {
    registerThumb(item, el) {
      if (!el) return;
      if (!this.thumbEls.has(el)) {
        this.thumbEls.set(el, item);
        this.observer?.observe(el);
      } else {
        this.thumbEls.set(el, item);
      }
      if (!this.thumbs[item.key]) {
        const cached = getBestCachedImage(item.source, item.path, item.modified);
        if (cached) this.thumbs[item.key] = cached;
      }
    },
    onIntersect(entries) {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const item = this.thumbEls.get(entry.target);
        if (item) this.loadThumb(item);
      }
    },
    async loadThumb(item) {
      if (!globalVars.enableThumbs || !item.hasPreview) return;
      if (this.thumbs[item.key] || this.loading.has(item.key)) return;
      this.loading.add(item.key);
      const controller = new AbortController();
      this.controllers.add(controller);
      try {
        const url = getters.isShare()
          ? resourcesApi.getPreviewURLPublic(item.path)
          : resourcesApi.getPreviewURL(item.source, item.path, item.modified);
        const blobUrl = await resourcesApi.fetchPreviewImage(url, controller.signal);
        this.thumbs[item.key] = blobUrl;
        setImageLoaded(getters.isShare() ? null : item.source, item.path, "small", item.modified, blobUrl);
      } catch (_e) {
        // Leave the type icon in place.
      } finally {
        this.controllers.delete(controller);
        this.loading.delete(item.key);
      }
    },
    scrollToCurrent(smooth) {
      const track = this.$refs.track;
      const el = track?.querySelector(".filmstrip__item--active");
      if (!track || !el) return;
      const left = el.offsetLeft - track.clientWidth / 2 + el.clientWidth / 2;
      track.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
    },
    open(item) {
      if (item.name === this.currentName) return;
      mutations.setNavigationTransitioning(true);
      this.$router.replace({ path: buildItemUrl(item.source, item.path) });
    },
    onWheel(event) {
      // Vertical wheel scrolls the strip sideways.
      const track = this.$refs.track;
      if (!track || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      track.scrollLeft += event.deltaY;
      event.preventDefault();
    },
    setHover(v) {
      this.hover = v;
      mutations.setNavigationHover(v);
    },
    onActivity() {
      this.active = true;
      clearTimeout(this.activeTimer);
      this.activeTimer = setTimeout(() => {
        this.active = false;
      }, 2500);
    },
  },
};
</script>

<style scoped>
.filmstrip {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 15;
  padding: 10px 0 12px;
  background: linear-gradient(to top, rgb(0 0 0 / 70%), rgb(0 0 0 / 0%));
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.filmstrip--hidden {
  opacity: 0;
  pointer-events: none;
  transform: translateY(12px);
}

.filmstrip__track {
  position: relative;
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 0 50%;
  scrollbar-width: none;
}

.filmstrip__track::-webkit-scrollbar {
  display: none;
}

.filmstrip__item {
  position: relative;
  flex: 0 0 auto;
  width: 62px;
  height: 62px;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 8px;
  overflow: hidden;
  background: rgb(255 255 255 / 8%);
  cursor: pointer;
  opacity: 0.6;
  transition: opacity 0.15s ease, transform 0.15s ease, border-color 0.15s ease;
}

.filmstrip__item:hover {
  opacity: 0.95;
}

.filmstrip__item--active {
  opacity: 1;
  border-color: var(--primaryColor, #2196f3);
  transform: scale(1.08);
}

.filmstrip__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.filmstrip__icon {
  color: rgb(255 255 255 / 70%);
  font-size: 28px;
  line-height: 58px;
}

.filmstrip__badge {
  position: absolute;
  right: 3px;
  bottom: 3px;
  font-size: 18px;
  color: #fff;
  text-shadow: 0 1px 3px rgb(0 0 0 / 80%);
}
</style>
