<template>
  <video
    ref="video"
    class="video-feed"
    :class="{ mirrored }"
    autoplay
    playsinline
    muted
  ></video>
</template>

<script>
/**
 * Shows a webcam MediaStream. Audio is played separately by the voice engine.
 */
export default {
  props: {
    stream: {
      type: Object,
      default: null
    },
    mirrored: {
      type: Boolean,
      default: false
    }
  },
  watch: {
    stream() {
      this.attach();
    }
  },
  mounted() {
    this.attach();
  },
  beforeUnmount() {
    this.$refs.video.srcObject = null;
  },
  methods: {
    attach() {
      const video = this.$refs.video;
      if (video.srcObject !== this.stream) {
        video.srcObject = this.stream;
        if (this.stream) video.play().catch(() => {});
      }
    }
  }
};
</script>

<style lang="scss">
.video-feed {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  &.mirrored {
    transform: scaleX(-1);
  }
}
</style>
