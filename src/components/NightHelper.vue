<template>
  <div
    id="night-helper"
    v-if="game.isNightHelperOpen && !session.isSpectator && players.length"
  >
    <header @click.self="isCollapsed = !isCollapsed">
      <span @click="isCollapsed = !isCollapsed">
        <font-awesome-icon icon="cloud-moon" />
        {{ isFirstNight ? $t("First night") : `Night ${game.day || ""}` }}
        <small>{{ index + 1 }} / {{ steps.length }}</small>
        <small v-if="isCollapsed && step"> · {{ step.name }}</small>
      </span>
      <font-awesome-icon
        :icon="isCollapsed ? 'chevron-up' : 'chevron-down'"
        class="collapse"
        :title="isCollapsed ? 'Show' : 'Hide'"
        @click="isCollapsed = !isCollapsed"
      />
      <font-awesome-icon
        icon="times-circle"
        class="close"
        :title="$t('Close')"
        @click="$store.commit('game/toggleNightHelper', false)"
      />
    </header>
    <div class="step" v-if="step && !isCollapsed" :class="step.team">
      <div class="title">
        <img v-if="step.role" :src="$tokenImage(step.role)" alt="" />
        <strong>{{ step.name }}</strong>
      </div>
      <div class="who" v-if="step.players.length">
        <span
          v-for="player in step.players"
          :key="player.name"
          :class="{ dead: player.isDead }"
          >{{ player.name }}</span
        >
      </div>
      <p class="reminder">{{ step.text }}</p>
      <div class="actions" v-if="step.info">
        <span
          v-for="action in step.info"
          :key="action.label"
          class="button"
          @click="openInfo(action)"
        >
          <font-awesome-icon icon="eye" />
          {{ action.label }}
        </span>
      </div>
    </div>
    <footer v-if="!isCollapsed">
      <span class="button" :class="{ disabled: index === 0 }" @click="go(-1)">
        <font-awesome-icon icon="chevron-left" /> {{ $t("Back") }}
      </span>
      <label :title="$t('Also list characters of dead players')">
        <input type="checkbox" v-model="showDead" /> {{ $t("dead") }}
      </label>
      <span
        v-if="index < steps.length - 1"
        class="button townsfolk"
        @click="go(1)"
      >
        {{ $t("Next") }} <font-awesome-icon icon="chevron-right" />
      </span>
      <span v-else class="button townsfolk" @click="finishNight">
        <font-awesome-icon icon="sun" /> {{ $t(this.$t("Dawn")) }}
      </span>
    </footer>
    <ol class="overview" v-if="!isCollapsed">
      <li
        v-for="(item, i) in steps"
        :key="item.id"
        :class="{ active: i === index, done: i < index }"
        @click="$store.commit('game/setNightStep', i)"
        :title="item.name"
      >
        <img v-if="item.role" :src="$tokenImage(item.role)" alt="" />
        <font-awesome-icon
          v-else
          :icon="item.id === 'dawn' ? 'sun' : 'cloud-moon'"
        />
      </li>
    </ol>
  </div>
</template>

<script>
import { mapState } from "vuex";
import nightsheet from "../nightsheet.json";

export default {
  data() {
    return {
      showDead: false,
      isCollapsed: false
    };
  },
  computed: {
    ...mapState(["game", "session", "grimoire"]),
    ...mapState("players", ["players", "fabled", "bluffs"]),
    isFirstNight() {
      return this.game.day <= 1;
    },
    index() {
      return Math.min(this.game.nightStep, Math.max(this.steps.length - 1, 0));
    },
    step() {
      return this.steps[this.index];
    },
    seatsOf() {
      return predicate =>
        this.players
          .map((player, seat) => [player, seat])
          .filter(([player]) => predicate(player))
          .map(([, seat]) => seat);
    },
    steps() {
      const first = this.isFirstNight;
      const key = first ? "firstNight" : "otherNight";
      const reminderKey = first ? "firstNightReminder" : "otherNightReminder";
      const minions = this.seatsOf(p => p.role.team === "minion");
      const demons = this.seatsOf(p => p.role.team === "demon");
      const nonTravelers = this.players.filter(
        p => p.role.team !== "traveler"
      ).length;
      const steps = [
        {
          id: "dusk",
          order: 0,
          name: this.$t("Dusk"),
          text: this.$t(
            "Check that all eyes are closed. Some Travelers and Fabled act."
          ),
          seats: []
        }
      ];
      if (first && nonTravelers >= 7) {
        steps.push(
          {
            id: "minioninfo",
            order: nightsheet.firstNight.minioninfo,
            name: this.$t("Minion info"),
            team: "minion",
            text: this.$t(
              "If there is more than one Minion, they all make eye contact with each other. Show the “This is the Demon” card. Point to the Demon."
            ),
            seats: minions,
            info: minions.map(seat => ({
              label: this.$t("Demon to {name}", {
                name: this.players[seat].name
              }),
              target: seat,
              preset: "demon"
            }))
          },
          {
            id: "demoninfo",
            order: nightsheet.firstNight.demoninfo,
            name: this.$t("Demon info & bluffs"),
            team: "demon",
            text: this.$t(
              "Show the “These are your minions” card. Point to each Minion. Show the “These characters are not in play” card. Show 3 character tokens of good characters not in play."
            ),
            seats: demons,
            info: demons.map(seat => ({
              label: this.$t("Minions & bluffs to {name}", {
                name: this.players[seat].name
              }),
              target: seat,
              preset: "minions"
            }))
          }
        );
      }
      // characters in play, once per character
      const seen = new Set();
      this.players.forEach(player => {
        const role = player.role;
        if (!role || !role.id || !role[key] || seen.has(role.id)) return;
        seen.add(role.id);
        const seats = this.seatsOf(p => p.role.id === role.id);
        const alive = seats.filter(seat => !this.players[seat].isDead);
        if (!alive.length && !this.showDead) return;
        steps.push({
          id: role.id,
          order: role[key],
          name: role.name,
          team: role.team,
          role,
          text: role[reminderKey] || role.ability,
          seats,
          info: seats.map(seat => ({
            label: this.$t("Info to {name}", {
              name: this.players[seat].name
            }),
            target: seat,
            preset: "custom",
            title: role.name
          }))
        });
      });
      // Fabled and Loric
      this.fabled.forEach(role => {
        if (!role[key]) return;
        steps.push({
          id: "fabled-" + role.id,
          order: role[key],
          name: role.name,
          team: role.team,
          role,
          text: role[reminderKey] || role.ability,
          seats: []
        });
      });
      steps.push({
        id: "dawn",
        order: Infinity,
        name: "Dawn",
        text: this.$t(
          "Wait a few seconds. Call for eyes open, then say who died."
        ),
        seats: []
      });
      return steps
        .sort((a, b) => a.order - b.order)
        .map(step => ({
          ...step,
          players: step.seats.map(seat => this.players[seat])
        }));
    }
  },
  watch: {
    step: {
      immediate: true,
      handler(step) {
        this.$store.commit("game/setWakingPlayers", step ? step.seats : []);
      }
    },
    "grimoire.isNight"(isNight) {
      // every night starts at dusk, with the helper open
      if (isNight && !this.session.isSpectator) {
        this.$store.commit("game/setNightStep", 0);
        if (this.players.some(player => player.role.id)) {
          this.$store.commit("game/toggleNightHelper", true);
        }
      }
    }
  },
  methods: {
    go(delta) {
      this.$store.commit("game/setNightStep", this.index + delta);
    },
    openInfo(action) {
      this.$store.commit("game/setInfoDraft", action);
      this.$store.commit("toggleModal", "infoCard");
    },
    finishNight() {
      if (this.grimoire.isNight) {
        this.$store.commit("toggleNight", false);
      }
      this.$store.commit("game/setNightStep", 0);
      this.$store.commit("game/toggleNightHelper", false);
    }
  }
};
</script>

<style lang="scss" scoped>
@use "../vars.scss" as *;

#night-helper {
  position: absolute;
  left: 10px;
  bottom: 60px;
  width: 340px;
  max-width: calc(100vw - 20px);
  z-index: 70;
  background: rgba(0, 0, 0, 0.8);
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-radius: 10px;
  padding: 8px 12px;
  box-shadow: 0 0 10px black;
  font-size: 85%;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-family: PiratesBay, sans-serif;
  letter-spacing: 1px;
  small {
    font-family: "Roboto Condensed", sans-serif;
    opacity: 0.6;
    margin-left: 6px;
  }
  .collapse {
    margin-left: auto;
    margin-right: 10px;
    cursor: pointer;
  }
  .close {
    cursor: pointer;
    &:hover {
      color: red;
    }
  }
}
.step {
  margin: 8px 0;
  .title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 130%;
    img {
      width: 44px;
      height: 44px;
    }
  }
  &.townsfolk strong {
    color: $townsfolk;
  }
  &.outsider strong {
    color: $outsider;
  }
  &.minion strong {
    color: $minion;
  }
  &.demon strong {
    color: $demon;
  }
  &.traveler strong {
    color: $traveler;
  }
  &.fabled strong {
    color: $fabled;
  }
  &.loric strong {
    color: $loric;
  }
  .who {
    margin: 4px 0;
    span {
      background: rgba(255, 255, 255, 0.15);
      border-radius: 8px;
      padding: 1px 8px;
      margin-right: 4px;
      font-weight: bold;
      &.dead {
        text-decoration: line-through;
        opacity: 0.6;
      }
    }
  }
  .reminder {
    margin: 6px 0;
    line-height: 1.3;
  }
  .actions .button {
    font-size: 85%;
    margin: 2px 4px 2px 0;
  }
}
footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  .button {
    font-size: 90%;
  }
  label {
    font-size: 80%;
    opacity: 0.8;
  }
}
@media (max-width: 600px) {
  #night-helper {
    left: 5px;
    right: 5px;
    width: auto;
    bottom: 45px;
    font-size: 80%;
    padding: 6px 8px;
  }
  .step .title img {
    width: 32px;
    height: 32px;
  }
}

.overview {
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  li {
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    cursor: pointer;
    opacity: 0.5;
    img {
      width: 100%;
      height: 100%;
    }
    &.done {
      opacity: 0.25;
    }
    &.active {
      opacity: 1;
      box-shadow: 0 0 6px white;
    }
  }
}
</style>
