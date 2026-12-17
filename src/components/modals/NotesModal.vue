<template>
  <Modal class="notes" v-if="modals.notes" @close="toggleModal('notes')">
    <h3>
      {{ $t("My notes") }}
      <font-awesome-icon icon="pen" />
    </h3>
    <p class="hint">
      {{ $t("Only you see these notes. They're kept in this browser.") }}
    </p>
    <textarea
      :value="profile.notes"
      @input="$store.commit('profile/setNotes', $event.target.value)"
      rows="8"
      :placeholder="$t('Claims, suspicions, who said what…')"
    ></textarea>
    <h4>{{ $t("Notes on players") }}</h4>
    <ul>
      <li v-for="player in players" :key="player.name">
        <span class="name">{{ player.name }}</span>
        <input
          :value="profile.playerNotes[player.name] || ''"
          @change="setPlayerNote(player.name, $event.target.value)"
          maxlength="500"
          placeholder="–"
        />
      </li>
    </ul>
    <div class="button-group">
      <div class="button demon" @click="clear">
        <font-awesome-icon icon="trash-alt" /> {{ $t("Clear all notes") }}
      </div>
    </div>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";

export default {
  components: { Modal },
  computed: {
    ...mapState(["modals", "profile"]),
    ...mapState("players", ["players"])
  },
  methods: {
    setPlayerNote(name, note) {
      this.$store.commit("profile/setPlayerNote", { name, note: note.trim() });
    },
    clear() {
      if (confirm(this.$t("Clear all your notes?"))) {
        this.$store.commit("profile/clearNotes");
      }
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
.notes :deep(.modal) {
  width: min(700px, 90vw);
}
.hint {
  opacity: 0.7;
  font-size: 80%;
  margin-top: 0;
}
textarea,
input {
  width: 100%;
  box-sizing: border-box;
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.4);
  color: white;
  border-radius: 5px;
  padding: 6px 8px;
  font-family: inherit;
  font-size: 90%;
}
h4 {
  margin: 12px 0 4px;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0;
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 3px 0;
    .name {
      width: 120px;
      flex-shrink: 0;
      font-weight: bold;
    }
  }
}
.button-group {
  justify-content: center;
}
</style>
