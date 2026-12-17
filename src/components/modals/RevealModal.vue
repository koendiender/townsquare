<template>
  <Modal class="reveal" v-if="result && result.id !== dismissed" @close="close">
    <GameResult :result="result" />
    <div class="button-group">
      <div class="button" @click="close">{{ $t("Close") }}</div>
      <div
        class="button townsfolk"
        v-if="!session.isSpectator"
        @click="newGame"
      >
        <font-awesome-icon icon="redo-alt" /> {{ $t("New game") }}
      </div>
    </div>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal";
import GameResult from "../GameResult";

export default {
  components: { Modal, GameResult },
  data() {
    return {
      dismissed: ""
    };
  },
  computed: {
    ...mapState(["session"]),
    ...mapState("game", ["result"])
  },
  methods: {
    close() {
      this.dismissed = this.result ? this.result.id : "";
    },
    newGame() {
      if (this.session.isSpectator) return;
      this.$store.commit("session/clearVoteHistory");
      this.$store.commit("session/setMarkedPlayer", -1);
      this.$store.commit("toggleNight", false);
      this.$store.commit("game/reset");
    }
  }
};
</script>

<style lang="scss" scoped>
.reveal :deep(.modal) {
  width: min(900px, 90vw);
}
.button-group {
  justify-content: center;
}
</style>
