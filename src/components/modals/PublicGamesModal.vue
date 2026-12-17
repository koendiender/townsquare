<template>
  <Modal
    class="public-games"
    v-if="modals.publicGames"
    @close="toggleModal('publicGames')"
  >
    <h3>
      {{ $t("Public games") }}
      <font-awesome-icon
        icon="redo-alt"
        class="refresh"
        :title="$t('Refresh')"
        @click="load"
      />
    </h3>
    <p v-if="error" class="empty">{{ error }}</p>
    <p v-else-if="loading && !games.length" class="empty">
      {{ $t("Loading…") }}
    </p>
    <p v-else-if="!games.length" class="empty">
      {{
        $t(
          "No public games right now. Storytellers can list their session in the Live Session tab of the menu."
        )
      }}
    </p>
    <ul>
      <li v-for="game in games" :key="game.channel">
        <div class="name">
          <strong>{{ game.name }}</strong>
          <small>{{ game.edition }}</small>
        </div>
        <span class="phase">{{ game.phase }}</span>
        <span class="seats" :title="$t('Seated players / seats')">
          <font-awesome-icon icon="chair" /> {{ game.seated }}/{{ game.seats }}
        </span>
        <span class="connected" :title="$t('Connected')">
          <font-awesome-icon icon="users" /> {{ game.connected }}
        </span>
        <span class="button townsfolk" @click="join(game.channel)">{{
          $t("Join")
        }}</span>
      </li>
    </ul>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";

export default {
  components: { Modal },
  data() {
    return {
      games: [],
      loading: false,
      error: "",
      interval: null
    };
  },
  computed: {
    ...mapState(["modals", "session"])
  },
  watch: {
    "modals.publicGames"(isOpen) {
      clearInterval(this.interval);
      if (isOpen) {
        this.load();
        this.interval = setInterval(this.load, 15 * 1000);
      }
    }
  },
  beforeUnmount() {
    clearInterval(this.interval);
  },
  methods: {
    async load() {
      this.loading = true;
      this.error = "";
      try {
        const response = await fetch(this.$store.$session.httpUrl("sessions"));
        if (!response.ok) throw new Error(response.statusText);
        const games = await response.json();
        this.games = Array.isArray(games) ? games : [];
      } catch (e) {
        this.error = "The list of public games couldn't be loaded.";
        console.warn("couldn't load public games", e);
      }
      this.loading = false;
    },
    join(channel) {
      if (this.session.sessionId) {
        if (!confirm(this.$t("Leave your current session and join this game?")))
          return;
        this.$store.commit("session/setSessionId", "");
      }
      this.$store.commit("session/clearVoteHistory");
      this.$store.commit("session/setSpectator", true);
      this.$store.commit("toggleGrimoire", false);
      this.$store.commit("session/setSessionId", channel);
      this.toggleModal("publicGames");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
.public-games :deep(.modal) {
  width: min(800px, 90vw);
}
.refresh {
  font-size: 70%;
  cursor: pointer;
  margin-left: 10px;
  &:hover {
    color: red;
  }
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
    gap: 15px;
    padding: 6px 4px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    .name {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
      small {
        opacity: 0.7;
      }
    }
    .phase,
    .seats,
    .connected {
      font-size: 85%;
      white-space: nowrap;
    }
  }
}
</style>
