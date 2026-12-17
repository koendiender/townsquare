<template>
  <Modal
    class="info-composer"
    v-if="modals.infoCard && !session.isSpectator"
    @close="toggleModal('infoCard')"
  >
    <h3>{{ $t("Show info to a player") }}</h3>
    <div class="row">
      <label>{{ $t("Player") }}</label>
      <select v-model.number="target" @change="applyPreset(preset)">
        <option :value="-1">{{ $t("– nobody, show on this screen –") }}</option>
        <option
          v-for="(player, index) in players"
          :key="index"
          :value="index"
          :disabled="!player.name"
        >
          {{ player.name }}{{ player.role.name ? ` (${player.role.name})` : ""
          }}{{ session.sessionId && !player.id ? $t(" – not seated") : "" }}
        </option>
      </select>
    </div>
    <div class="presets">
      <span
        v-for="item in presets"
        :key="item.id"
        class="button"
        :class="{ townsfolk: preset === item.id }"
        @click="applyPreset(item.id)"
        >{{ item.name }}</span
      >
    </div>
    <div class="row">
      <label>{{ $t("Title") }}</label>
      <input v-model="card.title" maxlength="80" />
    </div>
    <div class="row">
      <label>{{ $t("Characters") }}</label>
      <div class="chosen">
        <span
          v-for="(role, index) in card.roles"
          :key="index"
          class="chip"
          :class="role.team"
          @click="card.roles.splice(index, 1)"
          :title="$t('Remove')"
        >
          <img :src="$tokenImage(role)" alt="" />{{ role.name }} ×
        </span>
        <span class="chip add" @click="isPicking = !isPicking">
          <font-awesome-icon icon="plus-circle" /> {{ $t("Add") }}
        </span>
      </div>
    </div>
    <ul class="picker" v-if="isPicking">
      <li
        v-for="role in pickable"
        :key="role.id"
        :class="role.team"
        @click="addRole(role)"
        :title="role.ability"
      >
        <img :src="$tokenImage(role)" alt="" />
        <span>{{ role.name }}</span>
      </li>
    </ul>
    <div class="row" v-if="card.roles.length && card.players.length">
      <label>{{ $t("Characters title") }}</label>
      <input v-model="card.rolesTitle" maxlength="80" />
    </div>
    <div class="row">
      <label>{{ $t("Players") }}</label>
      <div class="chosen">
        <span
          v-for="player in players"
          :key="player.name"
          class="chip toggle"
          :class="{ on: card.players.includes(player.name) }"
          @click="togglePlayer(player.name)"
          >{{ player.name }}</span
        >
      </div>
    </div>
    <div class="row">
      <label>{{ $t("Alignment") }}</label>
      <select v-model="card.alignment">
        <option value="">–</option>
        <option value="good">{{ $t("You are good") }}</option>
        <option value="evil">{{ $t("You are evil") }}</option>
      </select>
    </div>
    <div class="row">
      <label>{{ $t("Text") }}</label>
      <textarea v-model="card.text" rows="2" maxlength="500"></textarea>
    </div>
    <div class="button-group">
      <div
        class="button townsfolk"
        :class="{ disabled: !canSend }"
        @click="send"
        :title="
          canSend
            ? ''
            : 'Only players in a seat of the live session can receive info'
        "
      >
        <font-awesome-icon icon="paper-plane" />
        Send to {{ targetPlayer ? targetPlayer.name : "player" }}
      </div>
      <div class="button" @click="showHere">
        <font-awesome-icon icon="eye" />
        {{ $t("Show on this screen") }}
      </div>
    </div>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";
import { PRESETS, buildCard } from "../../infoCards";

export default {
  components: { Modal },
  data() {
    return {
      target: -1,
      preset: "youare",
      presets: PRESETS,
      card: buildCard("custom", { players: [], bluffs: [] }),
      isPicking: false
    };
  },
  computed: {
    ...mapState(["modals", "session", "roles", "fabled"]),
    ...mapState("players", ["players", "bluffs"]),
    targetPlayer() {
      return this.players[this.target] || null;
    },
    canSend() {
      return (
        !!this.session.sessionId &&
        !!this.targetPlayer &&
        !!this.targetPlayer.id
      );
    },
    pickable() {
      const roles = [...this.roles.values()];
      this.$store.state.otherTravelers.forEach(role => roles.push(role));
      this.fabled.forEach(role => roles.push(role));
      return roles;
    }
  },
  watch: {
    "modals.infoCard"(isOpen) {
      if (!isOpen) return;
      const draft = this.$store.state.game.infoDraft;
      if (draft) {
        this.target = draft.target;
        this.applyPreset(draft.preset || "custom");
        if (draft.title) this.card.title = draft.title;
        this.$store.commit("game/setInfoDraft", null);
      } else {
        this.applyPreset(this.preset);
      }
    }
  },
  methods: {
    applyPreset(id) {
      this.preset = id;
      this.card = buildCard(id, {
        players: this.players,
        bluffs: this.bluffs,
        target: this.targetPlayer
      });
    },
    addRole(role) {
      this.card.roles.push(role);
      this.isPicking = false;
    },
    togglePlayer(name) {
      const index = this.card.players.indexOf(name);
      if (index >= 0) {
        this.card.players.splice(index, 1);
      } else {
        this.card.players.push(name);
      }
    },
    send() {
      if (!this.canSend) return;
      this.$store.$session.sendInfo(this.targetPlayer.id, this.card);
      this.$store.commit("game/addLog", {
        type: "info",
        text: `Showed ${this.targetPlayer.name}: ${this.summary()}`,
        isPrivate: true,
        day: this.$store.state.game.day,
        isNight: this.$store.state.grimoire.isNight
      });
      this.$store.commit(
        "voice/addNotice",
        this.$t("Info sent to {name}.", { name: this.targetPlayer.name })
      );
      this.toggleModal("infoCard");
    },
    showHere() {
      this.$store.commit("game/setInfoCard", { ...this.card });
      this.toggleModal("infoCard");
    },
    summary() {
      return [
        this.card.title,
        this.card.players.join(", "),
        this.card.roles.map(role => role.name).join(", "),
        this.card.alignment,
        this.card.text
      ]
        .filter(Boolean)
        .join(" · ");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
@use "../../vars.scss" as *;

.info-composer {
  min-width: 50vw;
}
h3 {
  text-align: center;
}
.row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 6px 0;
  label {
    width: 120px;
    flex-shrink: 0;
    text-align: right;
    opacity: 0.8;
    padding-top: 4px;
    font-size: 85%;
  }
  input,
  select,
  textarea {
    flex-grow: 1;
    background: rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(255, 255, 255, 0.5);
    color: white;
    padding: 4px 8px;
    border-radius: 5px;
    font-size: 90%;
    font-family: inherit;
  }
  option {
    background: #222;
  }
}
@media (max-width: 600px) {
  .info-composer {
    min-width: 0;
  }
  .row {
    flex-direction: column;
    gap: 2px;
    label {
      width: auto;
      text-align: left;
    }
    input,
    select,
    textarea {
      width: 100%;
      box-sizing: border-box;
    }
  }
  .picker {
    margin-left: 0;
  }
}

.presets {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  margin: 8px 0;
  .button {
    font-size: 75%;
    margin: 2px;
  }
}
.chosen {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.4);
  border-radius: 12px;
  padding: 2px 8px;
  font-size: 80%;
  cursor: pointer;
  img {
    width: 22px;
    height: 22px;
  }
  &.toggle {
    opacity: 0.5;
    &.on {
      opacity: 1;
      border-color: white;
      background: rgba(31, 101, 255, 0.5);
    }
  }
  &:hover {
    border-color: red;
  }
}
.picker {
  list-style: none;
  padding: 5px;
  margin: 0 0 0 130px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 200px;
  overflow-y: auto;
  background: rgba(0, 0, 0, 0.4);
  border-radius: 8px;
  li {
    display: flex;
    align-items: center;
    gap: 3px;
    font-size: 75%;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 10px;
    img {
      width: 24px;
      height: 24px;
    }
    &:hover {
      background: rgba(255, 255, 255, 0.15);
    }
    &.townsfolk span {
      color: $townsfolk;
    }
    &.outsider span {
      color: $outsider;
    }
    &.minion span {
      color: $minion;
    }
    &.demon span {
      color: $demon;
    }
    &.traveler span {
      color: $traveler;
    }
    &.fabled span {
      color: $fabled;
    }
    &.loric span {
      color: $loric;
    }
  }
}
.button-group {
  justify-content: center;
}
</style>
