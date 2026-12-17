import { HOST, joinRoom, leaveRoom } from "./comms";
import { t } from "../i18n";

const DEFAULT_ICE_SERVERS = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }
];
// root mean square level above which someone counts as speaking
const SPEAKING_THRESHOLD = 0.015;
// keep the speaking indicator on for a moment after the voice drops
const SPEAKING_HOLD = 400;
// invitations to private conversations expire after this time
const INVITE_TIMEOUT = 2 * 60 * 1000;
const MAX_MESSAGE_LENGTH = 500;
// keep webcams light, everyone sends their camera to everyone
const VIDEO_CONSTRAINTS = {
  width: { ideal: 320 },
  height: { ideal: 240 },
  frameRate: { ideal: 15, max: 20 }
};
const VIDEO_MAX_BITRATE = 250000;

const randomId = () => Math.random().toString(36).substr(2, 10);

/**
 * Voice, webcam and chat for a live session.
 *
 * Media flows peer-to-peer over WebRTC (a full mesh between everyone who
 * joined voice). The live session WebSocket is used for signaling: messages
 * of type "rtc" are relayed by the server to a single participant (or to
 * everyone with to = "*"), and the server stamps them with the sender's id so
 * they can't be forged.
 *
 * Each peer connection always carries one audio and one video transceiver;
 * what is actually sent is switched with replaceTrack() according to the
 * rules in comms.js, so moving between the town square and private
 * conversations never requires renegotiation.
 */
export default class VoiceChat {
  constructor(store, session) {
    this._store = store;
    this._session = session;
    this._peers = new Map();
    this._audioTrack = null;
    this._videoTrack = null;
    this._nonce = "";
    this._iceServers = null;
    this._audioContext = null;
    this._analysers = new Map();
    this._meterTimer = null;
    this._routingQueued = false;
    // Storyteller: invitations waiting for an answer, "from>to" -> timestamp
    this._pendingInvites = new Map();
  }

  get _myId() {
    return this._store.getters["voice/myId"];
  }

  get _rules() {
    return this._store.getters["voice/rules"];
  }

  get _state() {
    return this._store.state.voice;
  }

  get _isHost() {
    return this._myId === HOST;
  }

  _nameOf(id) {
    return this._store.getters["voice/nameOf"](id);
  }

  _notice(text) {
    this._store.commit("voice/addNotice", text);
  }

  /**
   * Send an rtc message through the live session.
   * @param to participant id or "*" for everyone
   * @param payload
   * @private
   */
  _signal(to, payload) {
    this._session.sendRtc(to, { ...payload, nonce: this._nonce });
  }

  /******************** joining and leaving ********************/

  /**
   * Join voice chat: get the microphone and connect to everyone else.
   */
  async join() {
    if (this._state.isJoined || this._state.isJoining) return;
    if (!window.RTCPeerConnection || !navigator.mediaDevices) {
      this._store.commit(
        "voice/setError",
        t("Your browser doesn't support voice chat.")
      );
      return;
    }
    this._store.commit("voice/setJoining", true);
    this._store.commit("voice/setError", "");
    // create the audio context while we still have the user gesture
    this._ensureAudioContext();
    try {
      await this._loadIceServers();
      if (this._state.isMicOn) {
        await this._startMicrophone();
      }
      this._nonce = randomId();
      this._store.commit("voice/setJoined", true);
      if (this._state.isCamOn) {
        this._store.commit("voice/setCamOn", false);
        await this.setCamera(true);
      }
      this._startMeter();
      this._signal("*", { type: "hello", ...this._mediaState() });
    } finally {
      this._store.commit("voice/setJoining", false);
    }
  }

  /**
   * Leave voice chat and release microphone and camera.
   */
  leave() {
    if (!this._state.isJoined) return;
    this._signal("*", { type: "bye" });
    this._peers.forEach(peer => this._closePeer(peer.id));
    this._stopMicrophone();
    this._stopCamera();
    this._stopMeter();
    this._store.commit("voice/setJoined", false);
    this._store.commit("voice/clearVideoStreams");
    this._store.commit("voice/clearSpeaking");
    this._store.commit("voice/clearPeerStates");
    this._store.commit("voice/setNeedsInteraction", false);
    this._nonce = "";
  }

  /**
   * Reset everything when the live session ends or changes.
   */
  reset() {
    this.leave();
    this._pendingInvites.clear();
    this._store.commit("voice/setComms");
    this._store.commit("voice/clearInvites");
    this._store.commit("voice/clearMessages");
  }

  /**
   * The live session socket (re)connected.
   */
  onSocketOpen() {
    if (this._state.isJoined) {
      // the others dropped our connections when the socket went away,
      // so start over with fresh ones
      this._peers.forEach(peer => this._closePeer(peer.id));
      this._nonce = randomId();
      this._signal("*", { type: "hello", ...this._mediaState() });
    }
  }

  async _loadIceServers() {
    if (this._iceServers) return;
    this._iceServers = DEFAULT_ICE_SERVERS;
    if (process.env.VUE_APP_ICE_SERVERS) {
      try {
        this._iceServers = JSON.parse(process.env.VUE_APP_ICE_SERVERS);
        return;
      } catch (e) {
        console.warn("invalid VUE_APP_ICE_SERVERS", e);
      }
    }
    // ask the live session server for STUN / TURN servers
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const response = await fetch(this._session.httpUrl("rtc-config"), {
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (response.ok) {
        const { iceServers } = await response.json();
        if (Array.isArray(iceServers) && iceServers.length) {
          this._iceServers = iceServers;
        }
      }
    } catch {
      // keep the default STUN servers
    }
  }

  _mediaState() {
    return {
      mic: !!(this._state.isMicOn && this._audioTrack),
      cam: !!(this._state.isCamOn && this._videoTrack)
    };
  }

  _broadcastState() {
    if (!this._state.isJoined) return;
    this._signal("*", { type: "state", ...this._mediaState() });
  }

  /******************** local media ********************/

  async _startMicrophone() {
    const { audioInput } = this._state.devices;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(audioInput ? { deviceId: { exact: audioInput } } : {}),
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      this._stopMicrophone();
      this._audioTrack = stream.getAudioTracks()[0];
      this._addAnalyser(this._myId, new MediaStream([this._audioTrack]));
      return true;
    } catch (e) {
      console.warn("microphone unavailable", e);
      this._store.commit(
        "voice/setError",
        t("No access to your microphone, you can only listen.")
      );
      this._store.commit("voice/setMicOn", false);
      return false;
    }
  }

  _stopMicrophone() {
    if (this._audioTrack) {
      this._audioTrack.stop();
      this._audioTrack = null;
    }
    this._removeAnalyser(this._myId);
  }

  async _startCamera() {
    const { videoInput } = this._state.devices;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          ...VIDEO_CONSTRAINTS,
          ...(videoInput ? { deviceId: { exact: videoInput } } : {})
        }
      });
      this._stopCamera();
      this._videoTrack = stream.getVideoTracks()[0];
      this._store.commit("voice/setVideoStream", {
        id: this._myId,
        stream: new MediaStream([this._videoTrack])
      });
      return true;
    } catch (e) {
      console.warn("camera unavailable", e);
      this._notice(t("No access to your camera."));
      return false;
    }
  }

  _stopCamera() {
    if (this._videoTrack) {
      this._videoTrack.stop();
      this._videoTrack = null;
    }
    this._store.commit("voice/setVideoStream", { id: this._myId });
  }

  /**
   * Turn the microphone on or off.
   */
  async setMicrophone(isOn) {
    if (isOn && this._state.isJoined && !this._audioTrack) {
      this._store.commit("voice/setMicOn", true);
      if (!(await this._startMicrophone())) return;
      this._store.commit("voice/setError", "");
    }
    this._store.commit("voice/setMicOn", isOn);
    this._broadcastState();
    this.updateRouting();
  }

  /**
   * Turn the camera on or off.
   */
  async setCamera(isOn) {
    if (isOn === this._state.isCamOn) return;
    if (isOn && this._state.isJoined) {
      if (!(await this._startCamera())) return;
    } else if (!isOn) {
      this._stopCamera();
    }
    this._store.commit("voice/setCamOn", isOn);
    this._broadcastState();
    this.updateRouting();
  }

  /**
   * Switch to another microphone, camera or speaker.
   */
  async setDevice(kind, deviceId) {
    this._store.commit("voice/setDevice", { kind, deviceId });
    if (!this._state.isJoined) return;
    if (kind === "audioInput" && this._audioTrack) {
      await this._startMicrophone();
    } else if (kind === "videoInput" && this._videoTrack) {
      await this._startCamera();
    } else if (kind === "audioOutput") {
      this._peers.forEach(peer => this._applySink(peer.audioEl));
    }
    this.updateRouting();
  }

  _applySink(audioEl) {
    const { audioOutput } = this._state.devices;
    if (audioEl && audioEl.setSinkId && audioOutput) {
      audioEl.setSinkId(audioOutput).catch(e => console.warn(e));
    }
  }

  /**
   * Resume audio playback after the browser blocked it.
   */
  resumeAudio() {
    this._ensureAudioContext();
    this._peers.forEach(peer => {
      if (peer.audioEl.srcObject) {
        peer.audioEl.play().catch(() => {});
      }
    });
    this._store.commit("voice/setNeedsInteraction", false);
  }

  /******************** peer connections ********************/

  /**
   * Create a fresh peer connection to a participant.
   * The participant with the lower id creates the offer.
   * @private
   */
  _createPeer(id, nonce) {
    this._closePeer(id);
    const isInitiator = this._myId < id;
    const pc = new RTCPeerConnection({ iceServers: this._iceServers });
    const audioEl = new Audio();
    audioEl.autoplay = true;
    this._applySink(audioEl);
    const peer = {
      id,
      nonce,
      pc,
      audioEl,
      isInitiator,
      polite: !isInitiator,
      makingOffer: false,
      ignoreOffer: false,
      audioTx: null,
      videoTx: null,
      sentAudio: null,
      sentVideo: null,
      videoStream: null,
      queue: Promise.resolve()
    };
    this._peers.set(id, peer);

    pc.onnegotiationneeded = async () => {
      try {
        peer.makingOffer = true;
        await pc.setLocalDescription();
        this._signal(id, { type: "sdp", description: pc.localDescription });
      } catch (e) {
        console.warn("negotiation failed", e);
      } finally {
        peer.makingOffer = false;
      }
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        this._signal(id, { type: "ice", candidate });
      }
    };
    pc.ontrack = ({ track, transceiver }) => {
      if (track.kind === "audio") {
        peer.audioTx = peer.audioTx || transceiver;
        const stream = new MediaStream([track]);
        audioEl.srcObject = stream;
        audioEl.play().catch(() => {
          this._store.commit("voice/setNeedsInteraction", true);
        });
        this._addAnalyser(id, stream);
      } else if (track.kind === "video") {
        peer.videoTx = peer.videoTx || transceiver;
        peer.videoStream = new MediaStream([track]);
      }
      this._applyRouting(peer);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" && peer.isInitiator) {
        pc.restartIce();
      }
    };

    if (isInitiator) {
      peer.audioTx = pc.addTransceiver("audio", { direction: "sendrecv" });
      peer.videoTx = pc.addTransceiver("video", { direction: "sendrecv" });
    }
    this._applyRouting(peer);
    return peer;
  }

  _closePeer(id) {
    const peer = this._peers.get(id);
    if (!peer) return;
    this._peers.delete(id);
    try {
      peer.pc.close();
    } catch {
      // already closed
    }
    peer.audioEl.srcObject = null;
    this._removeAnalyser(id);
    this._store.commit("voice/setVideoStream", { id });
    this._store.commit("voice/setSpeaking", { id, isSpeaking: false });
  }

  /**
   * The answering side learns about the transceivers from the offer.
   * @private
   */
  _bindTransceivers(peer) {
    peer.pc.getTransceivers().forEach(transceiver => {
      const kind = transceiver.receiver.track.kind;
      if (kind === "audio" && !peer.audioTx) peer.audioTx = transceiver;
      if (kind === "video" && !peer.videoTx) peer.videoTx = transceiver;
      if (
        (transceiver === peer.audioTx || transceiver === peer.videoTx) &&
        transceiver.direction !== "sendrecv"
      ) {
        transceiver.direction = "sendrecv";
      }
    });
  }

  /**
   * Handle a signaling message (perfect negotiation pattern).
   * @private
   */
  async _handleSignal(peer, message) {
    const { pc } = peer;
    if (message.type === "sdp") {
      const { description } = message;
      const offerCollision =
        description.type === "offer" &&
        (peer.makingOffer || pc.signalingState !== "stable");
      peer.ignoreOffer = !peer.polite && offerCollision;
      if (peer.ignoreOffer) return;
      await pc.setRemoteDescription(description);
      if (description.type === "offer") {
        this._bindTransceivers(peer);
        this._applyRouting(peer);
        await pc.setLocalDescription();
        this._signal(peer.id, {
          type: "sdp",
          description: pc.localDescription
        });
      }
      this._applyRouting(peer);
    } else if (message.type === "ice") {
      try {
        await pc.addIceCandidate(message.candidate);
      } catch (e) {
        if (!peer.ignoreOffer) console.warn("ICE candidate failed", e);
      }
    }
  }

  /******************** routing ********************/

  /**
   * Re-evaluate who receives which media, e.g. after the game state changed.
   */
  updateRouting() {
    if (this._routingQueued) return;
    this._routingQueued = true;
    Promise.resolve().then(() => {
      this._routingQueued = false;
      this._peers.forEach(peer => this._applyRouting(peer));
      // your own camera is only shown when you are seated
      if (this._videoTrack) {
        this._store.commit("voice/setVideoStream", {
          id: this._myId,
          stream: this._rules.isSeated(this._myId)
            ? this._state.videoStreams[this._myId] ||
              new MediaStream([this._videoTrack])
            : null
        });
      }
    });
  }

  _applyRouting(peer) {
    const rules = this._rules;
    const me = this._myId;
    const state = this._state;
    // what we send
    const audio =
      this._audioTrack &&
      this._store.getters["voice/isTransmitting"] &&
      rules.volume(peer.id, me) > 0
        ? this._audioTrack
        : null;
    const video =
      this._videoTrack &&
      state.isCamOn &&
      rules.isSeated(me) &&
      rules.canSee(peer.id, me)
        ? this._videoTrack
        : null;
    if (peer.audioTx && peer.sentAudio !== audio) {
      peer.sentAudio = audio;
      peer.audioTx.sender.replaceTrack(audio).catch(e => console.warn(e));
    }
    if (peer.videoTx && peer.sentVideo !== video) {
      peer.sentVideo = video;
      const { sender } = peer.videoTx;
      sender
        .replaceTrack(video)
        .then(() => {
          if (!video) return;
          const parameters = sender.getParameters();
          if (parameters.encodings && parameters.encodings.length) {
            parameters.encodings[0].maxBitrate = VIDEO_MAX_BITRATE;
            return sender.setParameters(parameters);
          }
        })
        .catch(e => console.warn(e));
    }
    // what we play
    const localVolume =
      state.volumes[peer.id] === undefined ? 1 : state.volumes[peer.id];
    const volume = state.isDeafened
      ? 0
      : Math.max(0, Math.min(1, rules.volume(me, peer.id) * localVolume));
    peer.audioEl.volume = volume;
    peer.audioEl.muted = volume === 0;
    // what we show
    const peerState = state.peerStates[peer.id];
    const stream =
      peer.videoStream &&
      peerState &&
      peerState.cam &&
      rules.canSee(me, peer.id)
        ? peer.videoStream
        : null;
    if ((state.videoStreams[peer.id] || null) !== stream) {
      this._store.commit("voice/setVideoStream", { id: peer.id, stream });
    }
  }

  /******************** speaking detection ********************/

  _ensureAudioContext() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!this._audioContext) {
      this._audioContext = new AudioContext();
    }
    if (this._audioContext.state === "suspended") {
      this._audioContext.resume().catch(() => {});
    }
  }

  _addAnalyser(id, stream) {
    this._removeAnalyser(id);
    if (!this._audioContext) return;
    try {
      const source = this._audioContext.createMediaStreamSource(stream);
      const analyser = this._audioContext.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      this._analysers.set(id, {
        source,
        analyser,
        data: new Float32Array(analyser.fftSize),
        lastLoud: 0
      });
    } catch (e) {
      console.warn("can't analyse audio", e);
    }
  }

  _removeAnalyser(id) {
    const entry = this._analysers.get(id);
    if (!entry) return;
    entry.source.disconnect();
    this._analysers.delete(id);
    this._store.commit("voice/setSpeaking", { id, isSpeaking: false });
  }

  _startMeter() {
    this._stopMeter();
    this._meterTimer = setInterval(() => this._measure(), 100);
  }

  _stopMeter() {
    clearInterval(this._meterTimer);
    this._meterTimer = null;
  }

  _measure() {
    const now = Date.now();
    const me = this._myId;
    this._analysers.forEach((entry, id) => {
      entry.analyser.getFloatTimeDomainData(entry.data);
      let sum = 0;
      for (const sample of entry.data) sum += sample * sample;
      const level = Math.sqrt(sum / entry.data.length);
      const isAudible =
        id === me
          ? this._store.getters["voice/isTransmitting"]
          : this._rules.volume(me, id) > 0;
      if (level > SPEAKING_THRESHOLD && isAudible) {
        entry.lastLoud = now;
      }
      this._store.commit("voice/setSpeaking", {
        id,
        isSpeaking: now - entry.lastLoud < SPEAKING_HOLD
      });
    });
  }

  /**
   * Current microphone level (0..1), for the settings meter.
   */
  getMicLevel() {
    const entry = this._analysers.get(this._myId);
    if (!entry) return 0;
    entry.analyser.getFloatTimeDomainData(entry.data);
    let sum = 0;
    for (const sample of entry.data) sum += sample * sample;
    return Math.min(1, Math.sqrt(sum / entry.data.length) * 5);
  }

  /******************** private conversations ********************/

  /**
   * Ask someone for a private conversation.
   * The Storyteller pulls players into a conversation right away.
   */
  invite(target) {
    const me = this._myId;
    if (!this._rules.canInvite(me, target)) {
      this._notice(t("Private conversations aren't possible right now."));
      return;
    }
    if (this._isHost) {
      this._setRooms(joinRoom(this._state.comms.rooms, target, HOST));
    } else {
      this._session.sendRtc(HOST, { type: "roomInvite", target });
      this._notice(
        t("Asked {name} for a private conversation.", {
          name: this._nameOf(target)
        })
      );
    }
  }

  /**
   * Storyteller only: join the conversation that someone is in.
   */
  joinConversationOf(target) {
    if (!this._isHost) return;
    this._setRooms(joinRoom(this._state.comms.rooms, HOST, target));
  }

  acceptInvite(from) {
    this._store.commit("voice/removeInvite", from);
    if (this._isHost) {
      if (this._rules.canInvite(from, HOST)) {
        this._setRooms(joinRoom(this._state.comms.rooms, HOST, from));
      }
    } else {
      this._session.sendRtc(HOST, { type: "roomAccept", inviter: from });
    }
  }

  declineInvite(from) {
    this._store.commit("voice/removeInvite", from);
    if (this._isHost) {
      this._session.sendRtc(from, {
        type: "notice",
        text: t("The Storyteller can't talk right now.")
      });
    } else {
      this._session.sendRtc(HOST, { type: "roomDecline", inviter: from });
    }
  }

  /**
   * Return to the town square.
   */
  leaveConversation() {
    if (this._isHost) {
      this._setRooms(leaveRoom(this._state.comms.rooms, HOST));
    } else {
      this._session.sendRtc(HOST, { type: "roomLeave" });
    }
  }

  /**
   * Storyteller only: send someone back to the town square.
   */
  removeFromConversation(id) {
    if (!this._isHost) return;
    this._setRooms(leaveRoom(this._state.comms.rooms, id));
  }

  /**
   * Storyteller only: end all private conversations.
   */
  closeAllConversations() {
    if (!this._isHost) return;
    this._setRooms([]);
  }

  _setRooms(rooms) {
    if (!this._isHost) return;
    const current = JSON.stringify(this._state.comms.rooms);
    if (JSON.stringify(rooms) !== current) {
      this._store.commit("voice/updateComms", { rooms });
    }
  }

  /**
   * Storyteller only: drop conversations that are no longer allowed,
   * e.g. after a player left their seat or night fell.
   * @param isDawn whether the day just started (everyone wakes in town)
   */
  pruneConversations(isDawn = false) {
    if (!this._isHost) return;
    const rules = this._rules;
    const isNight = this._store.state.grimoire.isNight;
    const { isWhisperAllowed } = this._state.comms;
    let rooms = this._state.comms.rooms;
    if (isDawn) {
      rooms = [];
    }
    rooms = rooms
      .map(room => ({
        ...room,
        members: room.members.filter(id => rules.isSeated(id))
      }))
      .filter(room => room.members.length > 1)
      // without the Storyteller, conversations need whispers to be allowed
      .filter(
        room => room.members.includes(HOST) || (!isNight && isWhisperAllowed)
      );
    this._setRooms(rooms);
  }

  /**
   * Storyteller: handle conversation requests from players.
   * @private
   */
  _handleRoomRequest(message) {
    if (!this._isHost) return;
    const { type, from } = message;
    const rules = this._rules;
    const rooms = this._state.comms.rooms;
    switch (type) {
      case "roomInvite": {
        const { target } = message;
        if (typeof target !== "string") return;
        if (!rules.canInvite(from, target)) {
          this._session.sendRtc(from, {
            type: "notice",
            text: t("Private conversations aren't allowed right now.")
          });
        } else if (target === HOST) {
          this._store.commit("voice/addInvite", from);
        } else {
          this._pendingInvites.set(`${from}>${target}`, Date.now());
          this._session.sendRtc(target, { type: "invite", inviter: from });
        }
        break;
      }
      case "roomAccept": {
        const key = `${message.inviter}>${from}`;
        const sent = this._pendingInvites.get(key);
        this._pendingInvites.delete(key);
        if (!sent || Date.now() - sent > INVITE_TIMEOUT) return;
        if (!rules.canInvite(message.inviter, from)) return;
        this._setRooms(joinRoom(rooms, from, message.inviter));
        break;
      }
      case "roomDecline": {
        const key = `${message.inviter}>${from}`;
        if (!this._pendingInvites.has(key)) return;
        this._pendingInvites.delete(key);
        this._session.sendRtc(message.inviter, {
          type: "notice",
          text: t("{name} declined your invitation.", {
            name: this._nameOf(from)
          })
        });
        break;
      }
      case "roomLeave":
        this._setRooms(leaveRoom(rooms, from));
        break;
    }
  }

  /******************** chat ********************/

  /**
   * Send a chat message to everyone ("*") or a single participant.
   */
  sendChat(to, text) {
    const me = this._myId;
    text = String(text || "")
      .trim()
      .substr(0, MAX_MESSAGE_LENGTH);
    if (!text) return false;
    if (!this._rules.canMessage(me, to)) {
      this._notice(
        to === "*"
          ? t("You can't talk to the town right now.")
          : t("You can't send messages to {name} right now.", {
              name: this._nameOf(to)
            })
      );
      return false;
    }
    const id = randomId();
    this._store.commit("voice/addMessage", {
      id,
      from: me,
      to,
      text,
      ts: Date.now()
    });
    this._session.sendRtc(to, { type: "chat", id, text });
    return true;
  }

  _handleChat({ from, to, id, text }) {
    const me = this._myId;
    if (to !== "*" && to !== me) return;
    if (typeof text !== "string" || !this._rules.canMessage(from, to)) return;
    this._store.commit("voice/addMessage", {
      id: String(id || randomId()),
      from,
      to,
      text: text.substr(0, MAX_MESSAGE_LENGTH),
      ts: Date.now()
    });
    const conversation = to === "*" ? "*" : from;
    const { isChatOpen, chatTarget } = this._state;
    if (!isChatOpen || chatTarget !== conversation) {
      this._store.commit("voice/addUnread", conversation);
    }
  }

  /******************** incoming messages ********************/

  /**
   * Handle an rtc message relayed by the live session server.
   */
  handle(message) {
    if (!message || typeof message !== "object") return;
    const { type, from } = message;
    if (typeof from !== "string" || from === this._myId) return;
    switch (type) {
      case "hello":
        this._handleHello(message);
        break;
      case "sdp":
      case "ice":
        this._queueSignal(message);
        break;
      case "state":
        if (!this._state.isJoined) return;
        this._store.commit("voice/setPeerState", {
          id: from,
          peerState: { mic: !!message.mic, cam: !!message.cam }
        });
        this.updateRouting();
        break;
      case "leave":
        // the server tells us that someone disconnected
        this._store.commit("voice/removeInvite", from);
        if (this._isHost) {
          this._setRooms(leaveRoom(this._state.comms.rooms, from));
        }
      // falls through
      case "bye":
        this._closePeer(from);
        this._store.commit("voice/setPeerState", { id: from });
        break;
      case "chat":
        this._handleChat(message);
        break;
      case "roomInvite":
      case "roomAccept":
      case "roomDecline":
      case "roomLeave":
        this._handleRoomRequest(message);
        break;
      case "invite":
        if (from === HOST && typeof message.inviter === "string") {
          this._store.commit("voice/addInvite", message.inviter);
        }
        break;
      case "notice":
        if (from === HOST && typeof message.text === "string") {
          this._notice(message.text.substr(0, 200));
        }
        break;
    }
  }

  _handleHello({ from, nonce, reply, mic, cam }) {
    if (!this._state.isJoined || typeof nonce !== "string") return;
    this._store.commit("voice/setPeerState", {
      id: from,
      peerState: { mic: !!mic, cam: !!cam }
    });
    const peer = this._peers.get(from);
    if (!peer || peer.nonce !== nonce) {
      this._createPeer(from, nonce);
    }
    if (!reply) {
      this._signal(from, { type: "hello", reply: true, ...this._mediaState() });
    }
  }

  _queueSignal(message) {
    if (!this._state.isJoined || typeof message.nonce !== "string") return;
    let peer = this._peers.get(message.from);
    if (!peer || peer.nonce !== message.nonce) {
      // only a new offer may (re)create a connection
      if (
        message.type !== "sdp" ||
        !message.description ||
        message.description.type !== "offer"
      ) {
        return;
      }
      peer = this._createPeer(message.from, message.nonce);
    }
    peer.queue = peer.queue
      .then(() => this._handleSignal(peer, message))
      .catch(e => console.warn("signaling failed", e));
  }
}
