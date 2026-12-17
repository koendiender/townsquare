/**
 * This browser's own data, never shared unless stated: the player's profile
 * (sent to the Storyteller when taking a seat) and private notes.
 */
const state = () => ({
  name: "",
  pronouns: "",
  language: "",
  // free-form notes about the game
  notes: "",
  // notes about players, by player name
  playerNotes: {}
});

const mutations = {
  setProfile(state, { name, pronouns, language } = {}) {
    if (name !== undefined) state.name = String(name).substr(0, 40);
    if (pronouns !== undefined) state.pronouns = String(pronouns).substr(0, 30);
    if (language !== undefined) state.language = language;
  },
  setNotes(state, notes) {
    state.notes = String(notes || "");
  },
  setPlayerNote(state, { name, note }) {
    const playerNotes = { ...state.playerNotes };
    if (note) {
      playerNotes[name] = String(note).substr(0, 500);
    } else {
      delete playerNotes[name];
    }
    state.playerNotes = playerNotes;
  },
  setPlayerNotes(state, playerNotes) {
    state.playerNotes =
      playerNotes && typeof playerNotes === "object" ? playerNotes : {};
  },
  clearNotes(state) {
    state.notes = "";
    state.playerNotes = {};
  }
};

export default {
  namespaced: true,
  state,
  mutations
};
