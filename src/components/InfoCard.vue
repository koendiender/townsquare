<template>
  <transition name="blur">
    <div id="info-card" v-if="card" @click="close">
      <div class="card" :class="card.alignment" @click.stop>
        <h2 v-if="card.title">{{ card.title }}</h2>
        <ul class="roles" v-if="card.roles.length && !card.rolesTitle">
          <li v-for="(role, index) in card.roles" :key="index">
            <Token :role="role" />
            <span class="ability">{{ role.ability }}</span>
          </li>
        </ul>
        <div class="alignment" v-if="card.alignment">
          {{ $t("You are") }} <strong>{{ card.alignment }}</strong>
        </div>
        <ul class="players" v-if="card.players.length">
          <li v-for="name in card.players" :key="name">{{ name }}</li>
        </ul>
        <template v-if="card.roles.length && card.rolesTitle">
          <h3>{{ card.rolesTitle }}</h3>
          <ul class="roles">
            <li v-for="(role, index) in card.roles" :key="index">
              <Token :role="role" />
              <span class="ability">{{ role.ability }}</span>
            </li>
          </ul>
        </template>
        <p class="text" v-if="card.text">{{ card.text }}</p>
        <div class="button" @click="close">
          <font-awesome-icon icon="check" />
          {{ $t("Got it") }}
        </div>
      </div>
    </div>
  </transition>
</template>

<script>
import { mapState } from "vuex";
import Token from "./Token";

export default {
  components: { Token },
  computed: {
    ...mapState("game", { card: "infoCard" })
  },
  methods: {
    close() {
      if (this.card && this.card.isFromStoryteller) {
        this.$store.$session.sendInfoSeen();
      }
      this.$store.commit("game/setInfoCard", null);
    }
  }
};
</script>

<style lang="scss" scoped>
@use "../vars.scss" as *;

#info-card {
  position: fixed;
  inset: 0;
  z-index: 150;
  background: rgba(0, 0, 0, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
}
.card {
  background: radial-gradient(circle at top, #2d2d2d, #0c0c0c);
  border: 3px solid rgba(255, 255, 255, 0.6);
  border-radius: 15px;
  box-shadow: 0 0 30px black;
  padding: 20px 40px;
  max-width: min(90vw, 900px);
  max-height: 90vh;
  overflow-y: auto;
  text-align: center;

  &.good {
    border-color: $townsfolk;
    box-shadow: 0 0 30px $townsfolk;
  }
  &.evil {
    border-color: $demon;
    box-shadow: 0 0 30px $demon;
  }
}
h2 {
  font-family: PiratesBay, sans-serif;
  font-size: 220%;
  margin: 0 0 15px;
  letter-spacing: 1px;
}
h3 {
  font-family: PiratesBay, sans-serif;
  margin: 15px 0 5px;
}
.roles {
  list-style: none;
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 20px;
  padding: 0;
  margin: 0;
  li {
    width: min(25vw, 180px);
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .token {
    width: 100%;
    &:before {
      content: " ";
      display: block;
      padding-top: 100%;
    }
  }
  .ability {
    font-size: 75%;
    margin-top: 5px;
  }
}
.alignment {
  font-size: 140%;
  margin: 10px 0;
  .good & strong {
    color: $townsfolk;
  }
  .evil & strong {
    color: $demon;
  }
}
.players {
  list-style: none;
  padding: 0;
  margin: 10px 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  li {
    font-size: 150%;
    font-weight: bold;
    background: rgba(0, 0, 0, 0.6);
    border: 2px solid rgba(255, 255, 255, 0.5);
    border-radius: 10px;
    padding: 5px 15px;
  }
}
.text {
  font-size: 130%;
  white-space: pre-line;
}
.button {
  display: inline-block;
  margin-top: 15px;
}
</style>
