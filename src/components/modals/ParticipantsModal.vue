<template>
  <Modal
    class="participants"
    v-if="modals.participants && !session.isSpectator"
    @close="toggleModal('participants')"
  >
    <h3>{{ $t("Participants") }}</h3>
    <p v-if="!rows.length" class="empty">
      {{ $t("Nobody else is connected yet.") }}
    </p>
    <ul>
      <li v-for="row in rows" :key="row.id">
        <span class="name">
          {{ row.name }}
          <small v-if="row.seat >= 0">seat {{ row.seat + 1 }}</small>
          <small v-else>{{ $t("spectator") }}</small>
        </span>
        <span
          v-if="session.readyCheck"
          class="ready"
          :class="{ yes: row.isReady }"
          :title="row.isReady ? 'Ready' : 'Not ready yet'"
        >
          <font-awesome-icon :icon="row.isReady ? 'check' : 'hourglass-half'" />
        </span>
        <span
          class="button"
          :class="{ townsfolk: row.isCoStoryteller }"
          @click="toggleCoStoryteller(row)"
          :title="
            row.isCoStoryteller
              ? 'Stop sharing the grimoire'
              : 'Share the grimoire and let them edit it'
          "
        >
          <font-awesome-icon icon="book-open" />
          {{
            row.isCoStoryteller
              ? $t("Co-Storyteller")
              : $t("Make co-Storyteller")
          }}
        </span>
        <span class="button demon" @click="kick(row)">
          <font-awesome-icon icon="user-slash" /> {{ $t("Remove") }}
        </span>
      </li>
    </ul>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";

export default {
  components: { Modal },
  computed: {
    ...mapState(["modals", "session"]),
    ...mapState("players", ["players"]),
    rows() {
      return this.session.participants.map(id => {
        const seat = this.players.findIndex(player => player.id === id);
        return {
          id,
          seat,
          name:
            (seat >= 0 && this.players[seat].name) ||
            this.session.participantNames[id] ||
            `Guest ${id.substr(0, 4)}`,
          isReady:
            !!this.session.readyCheck &&
            this.session.readyCheck.readyIds.includes(id),
          isCoStoryteller: this.session.coStorytellers.includes(id)
        };
      });
    }
  },
  methods: {
    toggleCoStoryteller(row) {
      if (
        !row.isCoStoryteller &&
        !confirm(
          this.$t(
            "{name} will see every character and reminder and can change them. Continue?",
            { name: row.name }
          )
        )
      ) {
        return;
      }
      this.$store.commit("session/setCoStoryteller", {
        id: row.id,
        isCoStoryteller: !row.isCoStoryteller
      });
    },
    kick(row) {
      if (
        confirm(this.$t("Remove {name} from this session?", { name: row.name }))
      ) {
        this.$store.$session.kick(row.id);
      }
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
.participants :deep(.modal) {
  width: min(800px, 90vw);
}
.empty {
  opacity: 0.7;
  text-align: center;
}
ul {
  list-style: none;
  padding: 0;
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    .name {
      flex-grow: 1;
      small {
        opacity: 0.6;
        margin-left: 6px;
      }
    }
    .button {
      font-size: 75%;
    }
    .ready {
      opacity: 0.6;
      &.yes {
        color: #3ddc84;
        opacity: 1;
      }
    }
  }
}
</style>
