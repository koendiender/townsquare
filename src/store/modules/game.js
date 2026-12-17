/**
 * The course of a game: the day / night counter, the game log, the timer and
 * nominations requested by players. The Storyteller's app is the source of
 * truth and syncs the public part to the players (see socket.js).
 */
const MAX_LOG = 500;

const state = () => ({
  // 0 before the first night, then the number of the current night / day
  day: 0,
  // [{ id, at, day, isNight, type, text, isPrivate }]
  log: [],
  // { label, duration, endsAt } or null
  timer: null,
  // Storyteller: nominations players asked for [{ id, nominator, nominee }]
  nominationRequests: [],
  // player: the nomination this player asked for and waits on, or null
  pendingNomination: null,
  // an info card shown full screen:
  // { title, text, players: [names], rolesTitle, roles: [roles], alignment }
  infoCard: null,
  // Storyteller: the card being composed { target, card }
  infoDraft: null,
  // Storyteller: night helper panel and the step it shows
  isNightHelperOpen: false,
  nightStep: 0,
  // Storyteller: seats of the players who wake in the current night step
  wakingPlayers: [],
  // the end of the game, with the full grimoire revealed:
  // { id, winner, endedAt, edition, players, bluffs, fabled, log }
  result: null,
  // finished games saved in this browser, newest first
  history: []
});

const MAX_HISTORY = 50;

let nextId = Date.now();

import { t } from "../../i18n";

const getters = {
  // the public log, as the players see it
  publicLog({ log }) {
    return log.filter(entry => !entry.isPrivate);
  },
  phaseName({ day }, getters, rootState) {
    if (!day) return rootState.grimoire.isNight ? t("Night 1") : t("Setup");
    return t(rootState.grimoire.isNight ? "Night {day}" : "Day {day}", { day });
  },
  // names of players who nominated / were nominated during the current day
  nominationsToday({ log, day }) {
    const today = log.filter(
      entry =>
        entry.day === day && !entry.isNight && entry.type === "nomination"
    );
    return {
      nominators: today.map(entry => entry.nominator),
      nominees: today.map(entry => entry.nominee)
    };
  }
};

const mutations = {
  setDay(state, day) {
    state.day = Math.max(0, parseInt(day, 10) || 0);
  },
  /**
   * Add an entry to the game log.
   * @param state
   * @param entry { type, text, isPrivate, ... } plus the current phase
   */
  addLog(state, entry) {
    state.log = [
      ...state.log,
      { id: nextId++, at: Date.now(), ...entry }
    ].slice(-MAX_LOG);
  },
  removeLog(state, id) {
    state.log = state.log.filter(entry => entry.id !== id);
  },
  // replace the log, e.g. with the public log received from the Storyteller
  setLog(state, log = []) {
    state.log = Array.isArray(log) ? log.slice(-MAX_LOG) : [];
  },
  /**
   * Start, change or stop the timer.
   * @param state
   * @param timer { label, duration, remaining } in ms, or null to stop
   */
  setTimer(state, timer) {
    if (!timer || !(timer.remaining > 0)) {
      state.timer = null;
      return;
    }
    state.timer = {
      label: String(timer.label || "").substr(0, 60),
      duration: timer.duration || timer.remaining,
      endsAt: Date.now() + timer.remaining
    };
  },
  addNominationRequest(state, { nominator, nominee }) {
    if (
      state.nominationRequests.some(
        r => r.nominator === nominator && r.nominee === nominee
      )
    ) {
      return;
    }
    state.nominationRequests = [
      ...state.nominationRequests,
      { id: nextId++, nominator, nominee }
    ];
  },
  removeNominationRequest(state, id) {
    state.nominationRequests = state.nominationRequests.filter(
      request => request.id !== id
    );
  },
  clearNominationRequests(state) {
    state.nominationRequests = [];
  },
  setPendingNomination(state, nomination) {
    state.pendingNomination = nomination || null;
  },
  setInfoCard(state, card) {
    state.infoCard = card || null;
  },
  setInfoDraft(state, draft) {
    state.infoDraft = draft || null;
  },
  toggleNightHelper(state, value) {
    state.isNightHelperOpen =
      value === true || value === false ? value : !state.isNightHelperOpen;
    if (!state.isNightHelperOpen) state.wakingPlayers = [];
  },
  setNightStep(state, step) {
    state.nightStep = Math.max(0, step);
  },
  setWakingPlayers(state, seats = []) {
    state.wakingPlayers = seats;
  },
  setResult(state, result) {
    state.result = result || null;
  },
  // remember a finished game in this browser (once)
  saveToHistory(state, result) {
    if (!result || !result.id) return;
    state.history = [
      result,
      ...state.history.filter(game => game.id !== result.id)
    ].slice(0, MAX_HISTORY);
  },
  removeFromHistory(state, id) {
    state.history = state.history.filter(game => game.id !== id);
  },
  setHistory(state, history) {
    state.history = Array.isArray(history) ? history : [];
  },
  // start over: back to setup, with an empty log
  reset(state) {
    state.day = 0;
    state.log = [];
    state.timer = null;
    state.nominationRequests = [];
    state.pendingNomination = null;
    state.result = null;
  }
};

export default {
  namespaced: true,
  state,
  getters,
  mutations
};
