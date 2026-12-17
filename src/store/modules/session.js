/**
 * Handle a vote request.
 * If the vote is from a seat that is already locked, ignore it.
 * @param state session state
 * @param index seat of the player in the circle
 * @param vote true or false
 */
const handleVote = (state, [index, vote]) => {
  if (!state.nomination) return;
  state.votes = [...state.votes];
  state.votes[index] = vote === undefined ? !state.votes[index] : vote;
};

const state = () => ({
  sessionId: "",
  isSpectator: false,
  isReconnecting: false,
  playerCount: 0,
  ping: 0,
  playerId: "",
  claimedSeat: -1,
  nomination: false,
  votes: [],
  lockedVote: 0,
  votingSpeed: 3000,
  isVoteInProgress: false,
  voteHistory: [],
  markedPlayer: -1,
  isVoteHistoryAllowed: true,
  isRolesDistributed: false,
  // Storyteller: names participants gave in their profile, by player id
  participantNames: {},
  // Storyteller: ids of everyone connected to the session
  participants: [],
  // Storyteller: list the session in the public game browser
  isPublic: false,
  publicName: "",
  // ready check: { id, readyIds } or null; players also keep isReady
  readyCheck: null,
  isReady: false,
  // Storyteller: ids of co-Storytellers; player: whether they are one
  coStorytellers: [],
  isCoStoryteller: false
});

const getters = {};

const actions = {};

// mutations helper functions
const set = key => (state, val) => {
  state[key] = val;
};

const mutations = {
  setPlayerId: set("playerId"),
  setSpectator: set("isSpectator"),
  setReconnecting: set("isReconnecting"),
  setPlayerCount: set("playerCount"),
  setPing: set("ping"),
  setVotingSpeed: set("votingSpeed"),
  setVoteInProgress: set("isVoteInProgress"),
  setMarkedPlayer: set("markedPlayer"),
  setNomination: set("nomination"),
  setVoteHistoryAllowed: set("isVoteHistoryAllowed"),
  claimSeat: set("claimedSeat"),
  setParticipants(state, ids) {
    state.participants = ids;
  },
  setPublic(state, { isPublic, name }) {
    state.isPublic = !!isPublic;
    if (name !== undefined) state.publicName = String(name).substr(0, 60);
  },
  setReadyCheck(state, readyCheck) {
    state.readyCheck = readyCheck
      ? { id: readyCheck.id, readyIds: readyCheck.readyIds || [] }
      : null;
    state.isReady = false;
  },
  setReady(state, { id, playerId }) {
    if (!state.readyCheck || state.readyCheck.id !== id) return;
    if (playerId) {
      if (!state.readyCheck.readyIds.includes(playerId)) {
        state.readyCheck = {
          ...state.readyCheck,
          readyIds: [...state.readyCheck.readyIds, playerId]
        };
      }
    } else {
      state.isReady = true;
    }
  },
  setCoStoryteller(state, { id, isCoStoryteller }) {
    const others = state.coStorytellers.filter(other => other !== id);
    state.coStorytellers = isCoStoryteller ? [...others, id] : others;
  },
  setIsCoStoryteller(state, isCoStoryteller) {
    state.isCoStoryteller = !!isCoStoryteller;
  },
  setParticipantName(state, { id, name }) {
    state.participantNames = { ...state.participantNames, [id]: name };
  },
  distributeRoles: set("isRolesDistributed"),
  setSessionId(state, sessionId) {
    const previous = state.sessionId;
    state.sessionId = sessionId
      .toLocaleLowerCase()
      .replace(/[^0-9a-z]/g, "")
      .substr(0, 10);
    if (state.sessionId !== previous) {
      // per-session state starts fresh
      state.participants = [];
      state.readyCheck = null;
      state.isReady = false;
      state.coStorytellers = [];
      state.isCoStoryteller = false;
      state.isPublic = false;
    }
  },
  nomination(
    state,
    { nomination, votes, votingSpeed, lockedVote, isVoteInProgress } = {}
  ) {
    state.nomination = nomination || false;
    state.votes = votes || [];
    state.votingSpeed = votingSpeed || state.votingSpeed;
    state.lockedVote = lockedVote || 0;
    state.isVoteInProgress = isVoteInProgress || false;
  },
  /**
   * Create an entry in the vote history log. Requires current player array because it might change later in the game.
   * Only stores votes that were completed.
   * @param state
   * @param players
   */
  addHistory(state, players) {
    if (!state.isVoteHistoryAllowed && state.isSpectator) return;
    if (!state.nomination || state.lockedVote <= players.length) return;
    const isExile = players[state.nomination[1]].role.team === "traveler";
    state.voteHistory.push({
      timestamp: new Date(),
      nominator: players[state.nomination[0]].name,
      nominee: players[state.nomination[1]].name,
      type: isExile ? "Exile" : "Execution",
      majority: Math.ceil(
        players.filter(player => !player.isDead || isExile).length / 2
      ),
      votes: players
        .filter((player, index) => state.votes[index])
        .map(({ name }) => name)
    });
  },
  clearVoteHistory(state) {
    state.voteHistory = [];
  },
  /**
   * Store a vote with and without syncing it to the live session.
   * This is necessary in order to prevent infinite voting loops.
   * @param state
   * @param vote
   */
  vote: handleVote,
  voteSync: handleVote,
  lockVote(state, lock) {
    state.lockedVote = lock !== undefined ? lock : state.lockedVote + 1;
  }
};

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
};
