<template>
  <div id="game-timer" v-if="game.timer" :class="{ done: remaining <= 0 }">
    <audio
      ref="sound"
      src="../assets/sounds/countdown.mp3"
      preload="auto"
    ></audio>
    <div class="label" v-if="game.timer.label">{{ game.timer.label }}</div>
    <div class="time">
      <font-awesome-icon icon="hourglass-half" />
      {{ remaining > 0 ? formatted : $t("Time's up!") }}
    </div>
    <div class="bar">
      <span :style="{ width: progress + '%' }"></span>
    </div>
    <div class="controls" v-if="!session.isSpectator">
      <font-awesome-icon
        icon="minus-circle"
        :title="$t('One minute less')"
        @click="adjust(-60)"
      />
      <font-awesome-icon
        icon="plus-circle"
        :title="$t('One minute more')"
        @click="adjust(60)"
      />
      <font-awesome-icon
        icon="times-circle"
        :title="$t('Stop')"
        @click="stop"
      />
    </div>
  </div>
</template>

<script>
import { mapState } from "vuex";

export default {
  data() {
    return {
      now: Date.now(),
      interval: null,
      hasRung: false
    };
  },
  computed: {
    ...mapState(["game", "session", "grimoire"]),
    remaining() {
      if (!this.game.timer) return 0;
      return Math.max(0, this.game.timer.endsAt - this.now);
    },
    formatted() {
      const seconds = Math.ceil(this.remaining / 1000);
      const minutes = Math.floor(seconds / 60);
      return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
    },
    progress() {
      if (!this.game.timer) return 0;
      return Math.min(100, (this.remaining / this.game.timer.duration) * 100);
    }
  },
  watch: {
    "game.timer"(timer) {
      this.hasRung = false;
      clearInterval(this.interval);
      if (timer) {
        this.now = Date.now();
        this.interval = setInterval(this.tick, 250);
      }
    }
  },
  mounted() {
    if (this.game.timer) {
      this.interval = setInterval(this.tick, 250);
    }
  },
  beforeUnmount() {
    clearInterval(this.interval);
  },
  methods: {
    tick() {
      this.now = Date.now();
      if (this.remaining <= 0 && !this.hasRung) {
        this.hasRung = true;
        if (!this.grimoire.isMuted && this.$refs.sound) {
          this.$refs.sound.currentTime = 0;
          this.$refs.sound.play().catch(() => {});
        }
        // the Storyteller clears the finished timer after a while
        if (!this.session.isSpectator) {
          setTimeout(() => {
            if (this.game.timer && this.remaining <= 0) this.stop();
          }, 10 * 1000);
        }
      }
    },
    adjust(seconds) {
      if (this.session.isSpectator || !this.game.timer) return;
      const remaining = Math.max(1000, this.remaining + seconds * 1000);
      this.$store.commit("game/setTimer", {
        label: this.game.timer.label,
        duration: Math.max(this.game.timer.duration, remaining),
        remaining
      });
    },
    stop() {
      if (this.session.isSpectator) return;
      this.$store.commit("game/setTimer", null);
    }
  }
};
</script>

<style lang="scss" scoped>
#game-timer {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 60;
  background: rgba(0, 0, 0, 0.6);
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-radius: 10px;
  padding: 5px 15px 8px;
  text-align: center;
  min-width: 140px;
  box-shadow: 0 0 10px black;

  .label {
    font-size: 70%;
    text-transform: uppercase;
    opacity: 0.8;
  }
  .time {
    font-size: 140%;
    font-weight: bold;
    font-variant-numeric: tabular-nums;
    svg {
      font-size: 70%;
      margin-right: 5px;
    }
  }
  .bar {
    height: 4px;
    background: rgba(255, 255, 255, 0.2);
    border-radius: 2px;
    overflow: hidden;
    span {
      display: block;
      height: 100%;
      background: white;
      transition: width 250ms linear;
    }
  }
  .controls {
    margin-top: 4px;
    svg {
      margin: 0 5px;
      cursor: pointer;
      &:hover {
        color: red;
      }
    }
  }
  &.done {
    border-color: red;
    animation: pulse 1s infinite alternate;
  }
}

@media (max-width: 600px) {
  #game-timer {
    top: 5px;
    left: 5px;
    transform: none;
    min-width: 0;
    padding: 3px 8px 5px;
    font-size: 80%;
  }
}

@keyframes pulse {
  from {
    box-shadow: 0 0 5px red;
  }
  to {
    box-shadow: 0 0 25px red;
  }
}
</style>
