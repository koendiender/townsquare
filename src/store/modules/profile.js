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
  playerNotes: {},
  // custom scripts loaded in this browser, newest first
  scripts: []
});

const MAX_SCRIPTS = 50;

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
  /**
   * Remember a loaded custom script. A script with the same name and
   * author replaces the older copy.
   * @param state
   * @param script { name, author, roles: the script's JSON }
   */
  saveScript(state, { name, author, roles }) {
    if (!Array.isArray(roles) || !roles.length) return;
    name = String(name || "").substr(0, 100);
    author = String(author || "").substr(0, 100);
    const scripts = state.scripts.filter(
      script => script.name !== name || script.author !== author
    );
    scripts.unshift({ name, author, roles, savedAt: Date.now() });
    state.scripts = scripts.slice(0, MAX_SCRIPTS);
  },
  removeScript(state, index) {
    state.scripts.splice(index, 1);
  },
  setScripts(state, scripts) {
    state.scripts = Array.isArray(scripts)
      ? scripts.filter(script => script && Array.isArray(script.roles))
      : [];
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
