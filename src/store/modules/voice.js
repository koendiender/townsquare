import { markRaw } from "vue";
import { createRules, defaultComms, HOST } from "../comms";

const MAX_MESSAGES = 300;

const state = () => ({
  // local media
  isJoined: false,
  isJoining: false,
  isMicOn: true,
  isCamOn: false,
  isDeafened: false,
  isPushToTalk: false,
  isTalking: false, // push-to-talk key held
  needsInteraction: false, // browser blocked audio playback
  error: "",
  devices: {
    audioInput: "",
    videoInput: "",
    audioOutput: ""
  },
  // media streams by participant id (own id included), not reactive inside
  videoStreams: {},
  speaking: {},
  // what other participants announced about their media
  peerStates: {},
  // local per-participant volume (0..1), persisted
  volumes: {},
  // synchronized by the Storyteller
  comms: defaultComms(),
  // pending private conversation invitations: [{ id, from }]
  invites: [],
  // chat
  messages: [],
  isChatOpen: false,
  chatTarget: "*",
  unread: {},
  // short notices for the user: [{ id, text }]
  notices: []
});

const getters = {
  /**
   * The id under which this client is known in the live session.
   */
  myId: (state, getters, rootState) =>
    rootState.session.sessionId
      ? rootState.session.isSpectator
        ? rootState.session.playerId
        : HOST
      : "",
  seatedIds: (state, getters, rootState) =>
    rootState.players.players.filter(({ id }) => id).map(({ id }) => id),
  rules: (state, getters, rootState) =>
    createRules(state.comms, rootState.grimoire.isNight, getters.seatedIds),
  nameOf: (state, getters, rootState) => id => {
    if (id === HOST) return "Storyteller";
    if (id === "*") return "Town square";
    const player = rootState.players.players.find(p => p.id === id);
    return player ? player.name : "Spectator";
  },
  myRoom: (state, getters) => getters.rules.roomOf(getters.myId),
  /**
   * Whether this client currently transmits its voice.
   */
  isTransmitting: (state, getters) =>
    state.isJoined &&
    state.isMicOn &&
    (!state.isPushToTalk || state.isTalking) &&
    getters.rules.canSpeak(getters.myId),
  unreadTotal: state =>
    Object.values(state.unread).reduce((sum, count) => sum + count, 0)
};

const set = key => (state, value) => {
  state[key] = value;
};

const mutations = {
  setJoined: set("isJoined"),
  setJoining: set("isJoining"),
  setMicOn: set("isMicOn"),
  setCamOn: set("isCamOn"),
  setDeafened: set("isDeafened"),
  setPushToTalk: set("isPushToTalk"),
  setTalking: set("isTalking"),
  setNeedsInteraction: set("needsInteraction"),
  setError: set("error"),
  setDevice(state, { kind, deviceId }) {
    state.devices = { ...state.devices, [kind]: deviceId };
  },
  setVideoStream(state, { id, stream }) {
    const videoStreams = { ...state.videoStreams };
    if (stream) {
      videoStreams[id] = markRaw(stream);
    } else {
      delete videoStreams[id];
    }
    state.videoStreams = videoStreams;
  },
  clearVideoStreams(state) {
    state.videoStreams = {};
  },
  setSpeaking(state, { id, isSpeaking }) {
    if (!!state.speaking[id] === isSpeaking) return;
    state.speaking = { ...state.speaking, [id]: isSpeaking };
  },
  clearSpeaking(state) {
    state.speaking = {};
  },
  setPeerState(state, { id, peerState }) {
    const peerStates = { ...state.peerStates };
    if (peerState) {
      peerStates[id] = peerState;
    } else {
      delete peerStates[id];
    }
    state.peerStates = peerStates;
  },
  clearPeerStates(state) {
    state.peerStates = {};
  },
  setVolume(state, { id, volume }) {
    state.volumes = { ...state.volumes, [id]: volume };
  },
  setVolumes: set("volumes"),
  /**
   * Replace the comms state (received from the Storyteller).
   */
  setComms(state, comms) {
    state.comms = { ...defaultComms(), ...(comms || {}) };
  },
  /**
   * Change the comms state. Storyteller only, this is broadcast.
   */
  updateComms(state, changes) {
    state.comms = { ...state.comms, ...changes };
  },
  addInvite(state, from) {
    if (state.invites.some(invite => invite.from === from)) return;
    state.invites = [
      ...state.invites,
      { id: Math.random().toString(36).substr(2), from }
    ];
  },
  removeInvite(state, from) {
    state.invites = state.invites.filter(invite => invite.from !== from);
  },
  clearInvites(state) {
    state.invites = [];
  },
  addMessage(state, message) {
    const messages = [...state.messages, message];
    state.messages = messages.slice(-MAX_MESSAGES);
  },
  clearMessages(state) {
    state.messages = [];
    state.unread = {};
  },
  addUnread(state, conversation) {
    state.unread = {
      ...state.unread,
      [conversation]: (state.unread[conversation] || 0) + 1
    };
  },
  toggleChat(state, value) {
    state.isChatOpen = value === undefined ? !state.isChatOpen : !!value;
    if (state.isChatOpen) {
      state.unread = { ...state.unread, [state.chatTarget]: 0 };
    }
  },
  setChatTarget(state, target) {
    state.chatTarget = target;
    state.unread = { ...state.unread, [target]: 0 };
  },
  addNotice(state, text) {
    state.notices = [
      ...state.notices,
      { id: Math.random().toString(36).substr(2), text }
    ].slice(-5);
  },
  removeNotice(state, id) {
    state.notices = state.notices.filter(notice => notice.id !== id);
  }
};

export default {
  namespaced: true,
  state,
  getters,
  mutations
};
