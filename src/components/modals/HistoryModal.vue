<template>
  <Modal class="history" v-if="modals.history" @close="close">
    <template v-if="selected">
      <span class="back" @click="selectedId = ''">
        <font-awesome-icon icon="chevron-left" /> {{ $t("All games") }}
      </span>
      <GameResult :result="selected" />
    </template>
    <template v-else>
      <h3>{{ $t("Game history") }}</h3>
      <p v-if="!history.length" class="empty">
        {{ $t("Finished games are saved here, in this browser only.") }}
      </p>
      <ul>
        <li
          v-for="game in history"
          :key="game.id"
          @click="selectedId = game.id"
        >
          <span class="winner" :class="game.winner">
            {{ game.winner === "good" ? $t("Good") : $t("Evil") }}
          </span>
          <span class="edition">{{ game.edition.name }}</span>
          <span class="count">{{ game.players.length }} players</span>
          <span class="date">{{
            new Date(game.endedAt).toLocaleString()
          }}</span>
          <font-awesome-icon
            icon="trash-alt"
            class="remove"
            :title="$t('Remove from history')"
            @click.stop="remove(game)"
          />
        </li>
      </ul>
    </template>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";
import GameResult from "../GameResult";

export default {
  components: { Modal, GameResult },
  data() {
    return {
      selectedId: ""
    };
  },
  computed: {
    ...mapState(["modals"]),
    ...mapState("game", ["history"]),
    selected() {
      return this.history.find(game => game.id === this.selectedId) || null;
    }
  },
  methods: {
    remove(game) {
      if (
        confirm(
          this.$t("Remove this {edition} game from the history?", {
            edition: game.edition.name
          })
        )
      ) {
        this.$store.commit("game/removeFromHistory", game.id);
      }
    },
    close() {
      this.selectedId = "";
      this.toggleModal("history");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
@use "../../vars.scss" as *;

.history :deep(.modal) {
  width: min(900px, 90vw);
}
.empty {
  opacity: 0.7;
  text-align: center;
}
.back {
  cursor: pointer;
  opacity: 0.8;
  &:hover {
    color: red;
  }
}
ul {
  list-style: none;
  padding: 0;
  li {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 6px 4px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    cursor: pointer;
    &:hover {
      background: rgba(255, 255, 255, 0.08);
    }
  }
  .winner {
    font-weight: bold;
    width: 50px;
    &.good {
      color: $townsfolk;
    }
    &.evil {
      color: $demon;
    }
  }
  .edition {
    flex-grow: 1;
  }
  .count,
  .date {
    font-size: 80%;
    opacity: 0.7;
  }
  .remove:hover {
    color: red;
  }
}
</style>
