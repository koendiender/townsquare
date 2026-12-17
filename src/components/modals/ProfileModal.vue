<template>
  <Modal class="profile" v-if="modals.profile" @close="toggleModal('profile')">
    <h3>
      {{ $t("My profile") }}
      <font-awesome-icon icon="user" />
    </h3>
    <p class="hint">
      {{
        $t(
          "Kept in this browser. When you take a seat, the Storyteller receives your name and pronouns and fills them in if the seat has none."
        )
      }}
    </p>
    <label>
      {{ $t("Name") }}
      <input v-model.lazy="name" maxlength="40" />
    </label>
    <label>
      {{ $t("Pronouns") }}
      <input
        v-model.lazy="pronouns"
        maxlength="30"
        :placeholder="$t('e.g. she/her')"
      />
    </label>
    <label>
      {{ $t("Language") }}
      <select v-model="language">
        <option value="">{{ $t("Automatic (browser language)") }}</option>
        <option v-for="lang in languages" :key="lang.id" :value="lang.id">
          {{ lang.name }}
        </option>
      </select>
    </label>
    <slot></slot>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";
import { LANGUAGES } from "../../i18n";

export default {
  components: { Modal },
  data: () => ({ languages: LANGUAGES }),
  computed: {
    language: {
      get() {
        return this.profile.language || "";
      },
      set(language) {
        this.$store.commit("profile/setProfile", { language });
      }
    },
    ...mapState(["modals", "profile"]),
    name: {
      get() {
        return this.profile.name;
      },
      set(name) {
        this.$store.commit("profile/setProfile", { name: name.trim() });
      }
    },
    pronouns: {
      get() {
        return this.profile.pronouns;
      },
      set(pronouns) {
        this.$store.commit("profile/setProfile", {
          pronouns: pronouns.trim()
        });
      }
    }
  },
  methods: {
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
.hint {
  opacity: 0.7;
  font-size: 80%;
  max-width: 450px;
}
label {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 8px 0;
  input,
  select {
    flex-grow: 1;
    background: rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(255, 255, 255, 0.4);
    color: white;
    border-radius: 5px;
    padding: 5px 8px;
    font-size: 90%;
  }
}
</style>
