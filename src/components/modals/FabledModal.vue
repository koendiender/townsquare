<template>
  <Modal v-if="modals.fabled && fabled.length" @close="toggleModal('fabled')">
    <template v-for="group in groups" :key="group.team">
      <h3 v-if="group.roles.length">{{ group.title }}</h3>
      <ul class="tokens" v-if="group.roles.length">
        <li
          v-for="role in group.roles"
          :key="role.id"
          @click="setFabled(role)"
          :title="role.ability"
        >
          <Token :role="role" />
        </li>
      </ul>
    </template>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";
import Token from "../Token";

export default {
  components: { Token, Modal },
  computed: {
    ...mapState(["modals", "fabled", "grimoire"]),
    fabled() {
      const fabled = [];
      this.$store.state.fabled.forEach(role => {
        // don't show fabled that are already in play
        if (
          !this.$store.state.players.fabled.some(fable => fable.id === role.id)
        ) {
          fabled.push(role);
        }
      });
      return fabled;
    },
    groups() {
      return [
        {
          team: "fabled",
          title: "Add a Fabled character to the game",
          roles: this.fabled.filter(role => role.team !== "loric")
        },
        {
          team: "loric",
          title: "Add a Loric character to the game",
          roles: this.fabled.filter(role => role.team === "loric")
        }
      ];
    }
  },
  methods: {
    setFabled(role) {
      this.$store.commit("players/setFabled", {
        fabled: role
      });
      this.$store.commit("toggleModal", "fabled");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style scoped lang="scss">
@use "../../vars.scss" as *;

ul.tokens li {
  border-radius: 50%;
  width: 8vw;
  margin: 0.5%;
  transition: transform 500ms ease;

  &:hover {
    transform: scale(1.2);
    z-index: 10;
  }
}
</style>
