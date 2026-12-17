<template>
  <Modal class="game-log" v-if="modals.gameLog" @close="toggleModal('gameLog')">
    <h3>
      {{ $t("Game log") }}
      <font-awesome-icon icon="scroll" />
      <small>{{ phaseName }}</small>
    </h3>
    <p v-if="!entries.length" class="empty">
      {{
        $t(
          "Nothing has happened yet. Deaths, nominations, votes and the start of each day and night are written here."
        )
      }}
    </p>
    <ol>
      <li
        v-for="entry in entries"
        :key="entry.id"
        :class="[entry.type, { private: entry.isPrivate }]"
      >
        <span class="phase">
          <font-awesome-icon :icon="entry.isNight ? 'cloud-moon' : 'sun'" />
          {{ entry.day || "–" }}
        </span>
        <span class="time">{{ time(entry.at) }}</span>
        <span class="text">{{ entry.text }}</span>
        <font-awesome-icon
          v-if="entry.isPrivate"
          icon="eye-slash"
          :title="$t('Only the Storyteller sees this')"
        />
        <font-awesome-icon
          v-if="!session.isSpectator && entry.type === 'note'"
          icon="trash-alt"
          class="remove"
          :title="$t('Remove')"
          @click="$store.commit('game/removeLog', entry.id)"
        />
      </li>
    </ol>
    <form class="note" v-if="!session.isSpectator" @submit.prevent="addNote">
      <input v-model="note" maxlength="300" :placeholder="$t('Add a note…')" />
      <label :title="'Players ' + (isPublic ? 'see' : 'don\'t see') + ' it'">
        <input type="checkbox" v-model="isPublic" />
        {{ $t("visible to players") }}
      </label>
      <button class="button" type="submit" :disabled="!note.trim()">
        {{ $t("Add") }}
      </button>
    </form>
  </Modal>
</template>

<script>
import { mapGetters, mapMutations, mapState } from "vuex";
import Modal from "./Modal";

export default {
  components: { Modal },
  data() {
    return {
      note: "",
      isPublic: false
    };
  },
  computed: {
    ...mapState(["modals", "session", "game", "grimoire"]),
    ...mapGetters("game", ["phaseName"]),
    entries() {
      return [...this.game.log].reverse();
    }
  },
  methods: {
    time(at) {
      return new Date(at).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });
    },
    addNote() {
      const text = this.note.trim();
      if (!text || this.session.isSpectator) return;
      this.$store.commit("game/addLog", {
        type: "note",
        text,
        isPrivate: !this.isPublic,
        day: this.game.day,
        isNight: this.grimoire.isNight
      });
      this.note = "";
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
@use "../../vars.scss" as *;

h3 small {
  font-size: 60%;
  opacity: 0.7;
  margin-left: 10px;
}
.empty {
  opacity: 0.7;
  text-align: center;
}
ol {
  list-style: none;
  padding: 0;
  margin: 0;
  max-height: 60vh;
  overflow-y: auto;
  min-width: 40vw;
}
li {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 4px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  font-size: 90%;

  .phase {
    width: 40px;
    flex-shrink: 0;
    opacity: 0.7;
  }
  .time {
    font-size: 75%;
    opacity: 0.5;
    flex-shrink: 0;
  }
  .text {
    flex-grow: 1;
  }
  &.phase .text {
    font-weight: bold;
  }
  &.death .text,
  &.execution .text {
    color: #ff6b6b;
  }
  &.nomination .text,
  &.vote .text {
    color: #9fc5ff;
  }
  &.private {
    font-style: italic;
    opacity: 0.85;
  }
  .remove {
    cursor: pointer;
    &:hover {
      color: red;
    }
  }
}
.note {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-top: 10px;
  input:not([type="checkbox"]) {
    flex-grow: 1;
    background: rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(255, 255, 255, 0.5);
    color: white;
    padding: 5px 8px;
    border-radius: 5px;
  }
  label {
    font-size: 75%;
    white-space: nowrap;
  }
  button {
    font-size: 90%;
  }
}
</style>
