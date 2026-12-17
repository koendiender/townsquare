<template>
  <Modal class="timer-modal" v-if="modals.timer" @close="toggleModal('timer')">
    <h3>{{ $t("Start a timer") }}</h3>
    <p>
      {{
        $t("Everyone in the session sees the timer and hears when it runs out.")
      }}
    </p>
    <div class="labels">
      <span
        v-for="preset in labels"
        :key="preset"
        class="button"
        :class="{ townsfolk: label === preset }"
        @click="label = preset"
        >{{ preset }}</span
      >
    </div>
    <input
      class="label"
      v-model="label"
      maxlength="60"
      :placeholder="$t('Label (optional)')"
    />
    <div class="button-group">
      <div
        v-for="minutes in durations"
        :key="minutes"
        class="button"
        @click="start(minutes)"
      >
        {{ minutes }} min
      </div>
    </div>
    <div class="custom">
      <input type="number" min="0.25" max="120" step="0.25" v-model="custom" />
      {{ $t("minutes") }}
      <div class="button" @click="start(custom)">{{ $t("Start") }}</div>
    </div>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";

export default {
  components: { Modal },
  data() {
    return {
      label: this.$t("Discussion"),
      labels: [
        this.$t("Discussion"),
        this.$t("Private chats"),
        this.$t("Nominations"),
        this.$t("Night")
      ],
      durations: [1, 2, 3, 5, 8, 10],
      custom: 4
    };
  },
  computed: {
    ...mapState(["modals", "session"])
  },
  methods: {
    start(minutes) {
      if (this.session.isSpectator) return;
      const duration = Math.round(parseFloat(minutes) * 60 * 1000);
      if (!(duration > 0)) return;
      this.$store.commit("game/setTimer", {
        label: this.label,
        duration,
        remaining: duration
      });
      this.toggleModal("timer");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
.timer-modal {
  text-align: center;
}
p {
  opacity: 0.8;
  font-size: 80%;
}
.labels {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  .button {
    font-size: 80%;
    margin: 3px;
  }
}
input {
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.5);
  color: white;
  padding: 5px 8px;
  border-radius: 5px;
  font-size: 100%;
}
input.label {
  width: 80%;
  margin: 10px 0;
}
.custom {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  input {
    width: 70px;
  }
}
</style>
