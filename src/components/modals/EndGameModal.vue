<template>
  <Modal
    class="end-game"
    v-if="modals.endGame && !session.isSpectator"
    @close="toggleModal('endGame')"
  >
    <h3>{{ $t("End the game") }}</h3>
    <p>
      {{
        $t(
          "Everyone sees who won and every player's character, the bluffs and the game log. The game is saved to the game history."
        )
      }}
    </p>
    <div class="button-group">
      <div class="button townsfolk" @click="end('good')">
        <font-awesome-icon icon="sun" /> {{ $t("Good wins") }}
      </div>
      <div class="button demon" @click="end('evil')">
        <font-awesome-icon icon="skull" /> {{ $t("Evil wins") }}
      </div>
    </div>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";
import { buildResult } from "../../gameResult";

export default {
  components: { Modal },
  computed: {
    ...mapState(["modals", "session"])
  },
  methods: {
    end(winner) {
      if (this.session.isSpectator) return;
      if (this.session.nomination) {
        this.$store.commit("session/nomination");
      }
      this.$store.commit("game/setTimer", null);
      this.$store.commit("game/addLog", {
        type: "end",
        text: this.$t(winner === "good" ? "Good wins." : "Evil wins."),
        day: this.$store.state.game.day,
        isNight: this.$store.state.grimoire.isNight
      });
      const result = buildResult(this.$store.state, winner);
      this.$store.commit("game/setResult", result);
      this.$store.commit("game/saveToHistory", result);
      this.toggleModal("endGame");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
.end-game {
  text-align: center;
}
p {
  max-width: 500px;
  opacity: 0.85;
}
.button-group {
  justify-content: center;
}
</style>
