<template>
  <div
    class="zoom-bar"
    :class="[`zoom-bar--${placement}`, { 'zoom-bar--hidden': !visible }]"
    role="toolbar"
    :aria-label="$t('gallery.zoomControls')"
    @mousedown.stop
    @touchstart.stop
    @click.stop
    @dblclick.stop
    @wheel.stop
  >
    <button type="button" class="zoom-bar__btn" :disabled="scale <= minScale" :title="$t('gallery.zoomOut')" :aria-label="$t('gallery.zoomOut')" @click="$emit('zoom-out')">
      <i class="material-symbols">zoom_out</i>
    </button>
    <button type="button" class="zoom-bar__level" :title="$t('gallery.resetZoom')" :aria-label="$t('gallery.resetZoom')" @click="$emit('reset')">
      {{ percent }}
    </button>
    <button type="button" class="zoom-bar__btn" :disabled="scale >= maxScale" :title="$t('gallery.zoomIn')" :aria-label="$t('gallery.zoomIn')" @click="$emit('zoom-in')">
      <i class="material-symbols">zoom_in</i>
    </button>
    <span v-if="showActual || canRotate || canFullscreen" class="zoom-bar__sep" aria-hidden="true"></span>
    <button v-if="showActual" type="button" class="zoom-bar__btn" :title="$t('gallery.actualSize')" :aria-label="$t('gallery.actualSize')" @click="$emit('actual')">
      <i class="material-symbols">fit_screen</i>
    </button>
    <button v-if="canRotate" type="button" class="zoom-bar__btn" :title="$t('gallery.rotate')" :aria-label="$t('gallery.rotate')" @click="$emit('rotate')">
      <i class="material-symbols">rotate_right</i>
    </button>
    <button v-if="canFullscreen" type="button" class="zoom-bar__btn" :title="$t('gallery.fullscreen')" :aria-label="$t('gallery.fullscreen')" @click="$emit('fullscreen')">
      <i class="material-symbols">{{ isFullscreen ? 'fullscreen_exit' : 'fullscreen' }}</i> <!-- eslint-disable-line @intlify/vue-i18n/no-raw-text -->
    </button>
  </div>
</template>

<script>
export default {
  name: "ZoomBar",
  props: {
    scale: { type: Number, default: 1 },
    minScale: { type: Number, default: 1 },
    maxScale: { type: Number, default: 8 },
    visible: { type: Boolean, default: true },
    placement: { type: String, default: "bottom" }, // bottom | top
    canRotate: { type: Boolean, default: false },
    showActual: { type: Boolean, default: false },
    canFullscreen: { type: Boolean, default: false },
    isFullscreen: { type: Boolean, default: false },
  },
  emits: ["zoom-in", "zoom-out", "reset", "actual", "rotate", "fullscreen"],
  computed: {
    percent() {
      return `${Math.round(this.scale * 100)}%`;
    },
  },
};
</script>

<style scoped>
.zoom-bar {
  position: absolute;
  right: 1em;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 0.15em;
  padding: 0.25em 0.4em;
  border-radius: 999px;
  background: rgb(20 20 20 / 72%);
  color: #fff;
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 16px rgb(0 0 0 / 35%);
  transition: opacity 0.2s ease, transform 0.2s ease;
  user-select: none;
  touch-action: manipulation;
}

.zoom-bar--bottom {
  bottom: calc(1em + var(--gallery-bottom-inset, 0px));
}

.zoom-bar--top {
  top: 1em;
}

.zoom-bar--hidden {
  opacity: 0;
  pointer-events: none;
  transform: translateY(6px);
}

.zoom-bar__btn,
.zoom-bar__level {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.zoom-bar__btn {
  width: 2.2em;
  height: 2.2em;
}

.zoom-bar__btn .material-symbols {
  font-size: 1.35em;
}

.zoom-bar__level {
  min-width: 3.6em;
  height: 2.2em;
  font-size: 0.85em;
  font-variant-numeric: tabular-nums;
}

.zoom-bar__btn:hover:not(:disabled),
.zoom-bar__level:hover {
  background: rgb(255 255 255 / 15%);
}

.zoom-bar__btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.zoom-bar__sep {
  width: 1px;
  height: 1.4em;
  background: rgb(255 255 255 / 25%);
  margin: 0 0.15em;
}
</style>
