import VoiceChat from "./voice";
import { t } from "../i18n";

class LiveSession {
  constructor(store) {
    // by default, connect to the server that serves this page; set
    // VUE_APP_WSS at build time to use a different live session server
    // (e.g. "ws://localhost:8081/" for a local server with NODE_ENV=development)
    this._wss =
      process.env.VUE_APP_WSS ||
      `${window.location.protocol === "https:" ? "wss" : "ws"}://${
        window.location.host
      }/`;
    this._socket = null;
    this._isSpectator = true;
    this._gamestate = [];
    this._store = store;
    this._pingInterval = 30 * 1000; // 30 seconds between pings
    this._pingTimer = null;
    this._reconnectTimer = null;
    this._players = {}; // map of players connected to a session
    this._pings = {}; // map of player IDs to ping
    this._profiles = {}; // map of player IDs to profile names
    this._voice = new VoiceChat(store, this);
    // reconnect to previous session
    if (this._store.state.session.sessionId) {
      this.connect(this._store.state.session.sessionId);
    }
  }

  /**
   * Open a new session for the passed channel.
   * @param channel
   * @private
   */
  _open(channel) {
    this.disconnect();
    this._socket = new WebSocket(
      this._wss +
        channel +
        "/" +
        (this._isSpectator ? this._store.state.session.playerId : "host")
    );
    this._socket.addEventListener("message", this._handleMessage.bind(this));
    this._socket.onopen = this._onOpen.bind(this);
    this._socket.onclose = err => {
      this._socket = null;
      clearInterval(this._pingTimer);
      this._pingTimer = null;
      if (err.code !== 1000) {
        // connection interrupted, reconnect after 3 seconds
        this._store.commit("session/setReconnecting", true);
        this._reconnectTimer = setTimeout(
          () => this.connect(channel),
          3 * 1000
        );
      } else {
        this._store.commit("session/setSessionId", "");
        if (err.reason) alert(err.reason);
      }
    };
  }

  /**
   * Send a message through the socket.
   * @param command
   * @param params
   * @private
   */
  _send(command, params) {
    if (this._socket && this._socket.readyState === 1) {
      this._socket.send(JSON.stringify([command, params]));
    }
  }

  /**
   * Send a voice / chat message to a single participant or everyone ("*").
   * The server relays these to the target and stamps the sender's id.
   * @param to participant id, "host" or "*"
   * @param payload
   */
  sendRtc(to, payload) {
    this._send("rtc", { ...payload, to });
  }

  /**
   * HTTP(S) URL of a path on the live session server.
   * @param path
   * @returns {string}
   */
  httpUrl(path) {
    return this._wss.replace(/^ws/i, "http").replace(/\/?$/, "/") + path;
  }

  get voice() {
    return this._voice;
  }

  /**
   * Send a message directly to a single playerId, if provided.
   * Otherwise broadcast it.
   * @param playerId player ID or "host", optional
   * @param command
   * @param params
   * @private
   */
  _sendDirect(playerId, command, params) {
    if (playerId) {
      this._send("direct", { [playerId]: [command, params] });
    } else {
      this._send(command, params);
    }
  }

  /**
   * Open event handler for socket.
   * @private
   */
  _onOpen() {
    if (this._isSpectator) {
      this._sendDirect(
        "host",
        "getGamestate",
        this._store.state.session.playerId
      );
    } else {
      this.sendGamestate();
    }
    this._ping();
    this._voice.onSocketOpen();
  }

  /**
   * Send a ping message with player ID and ST flag.
   * @private
   */
  _ping() {
    this._handlePing();
    this.sendListing();
    this._send("ping", [
      this._isSpectator
        ? this._store.state.session.playerId
        : Object.keys(this._players).length,
      "latency"
    ]);
    clearTimeout(this._pingTimer);
    this._pingTimer = setTimeout(this._ping.bind(this), this._pingInterval);
  }

  /**
   * Handle an incoming socket message.
   * @param data
   * @private
   */
  _handleMessage({ data }) {
    let command, params;
    try {
      [command, params] = JSON.parse(data);
    } catch {
      console.log("unsupported socket message", data);
    }
    switch (command) {
      case "getGamestate":
        this.sendGamestate(params);
        break;
      case "edition":
        this._updateEdition(params);
        break;
      case "fabled":
        this._updateFabled(params);
        break;
      case "gs":
        this._updateGamestate(params);
        break;
      case "player":
        this._updatePlayer(params);
        break;
      case "claim":
        this._updateSeat(params);
        break;
      case "ping":
        this._handlePing(params);
        break;
      case "nomination":
        if (!this._isSpectator) return;
        if (!params) {
          // create vote history record
          this._store.commit(
            "session/addHistory",
            this._store.state.players.players
          );
        }
        this._store.commit("session/nomination", { nomination: params });
        if (params) this._store.commit("game/setPendingNomination", null);
        break;
      case "swap":
        if (!this._isSpectator) return;
        this._store.commit("players/swap", params);
        break;
      case "move":
        if (!this._isSpectator) return;
        this._store.commit("players/move", params);
        break;
      case "remove":
        if (!this._isSpectator) return;
        this._store.commit("players/remove", params);
        break;
      case "marked":
        if (!this._isSpectator) return;
        this._store.commit("session/setMarkedPlayer", params);
        break;
      case "isNight":
        if (!this._isSpectator) return;
        this._store.commit("toggleNight", params);
        break;
      case "isVoteHistoryAllowed":
        if (!this._isSpectator) return;
        this._store.commit("session/setVoteHistoryAllowed", params);
        this._store.commit("session/clearVoteHistory");
        break;
      case "votingSpeed":
        if (!this._isSpectator) return;
        this._store.commit("session/setVotingSpeed", params);
        break;
      case "clearVoteHistory":
        if (!this._isSpectator) return;
        this._store.commit("session/clearVoteHistory");
        break;
      case "isVoteInProgress":
        if (!this._isSpectator) return;
        this._store.commit("session/setVoteInProgress", params);
        break;
      case "vote":
        this._handleVote(params);
        break;
      case "lock":
        this._handleLock(params);
        break;
      case "bye":
        this._handleBye(params);
        break;
      case "pronouns":
        this._updatePlayerPronouns(params);
        break;
      case "rtc":
        this._voice.handle(params);
        break;
      case "comms":
        if (!this._isSpectator) return;
        this._store.commit("voice/setComms", params);
        break;
      case "day":
        if (!this._isSpectator) return;
        this._store.commit("game/setDay", params);
        break;
      case "log":
        if (!this._isSpectator) return;
        this._store.commit("game/setLog", params);
        break;
      case "logAdd":
        if (!this._isSpectator) return;
        this._store.commit("game/setLog", [
          ...this._store.state.game.log,
          params
        ]);
        break;
      case "timer":
        if (!this._isSpectator) return;
        this._store.commit("game/setTimer", params);
        break;
      case "nominate":
        this._handleNominationRequest(params);
        break;
      case "nominationReply":
        this._handleNominationReply(params);
        break;
      case "info":
        this._handleInfo(params);
        break;
      case "infoSeen":
        this._handleInfoSeen(params);
        break;
      case "profile":
        this._handleProfile(params);
        break;
      case "readyCheck":
        if (!this._isSpectator) return;
        this._store.commit("session/setReadyCheck", params);
        break;
      case "ready":
        if (this._isSpectator || !params) return;
        this._store.commit("session/setReady", params);
        break;
      case "coStoryteller":
        if (!this._isSpectator) return;
        this._store.commit("session/setIsCoStoryteller", params);
        if (!params) this._clearGrimoire();
        break;
      case "grimoire":
        this._handleGrimoire(params);
        break;
      case "coEdit":
        this._handleCoEdit(params);
        break;
      case "gameOver":
        if (!this._isSpectator) return;
        this._handleGameOver(params);
        break;
    }
  }

  /**
   * Connect to a new live session, either as host or spectator.
   * Set a unique playerId if there isn't one yet.
   * @param channel
   */
  connect(channel) {
    if (!this._store.state.session.playerId) {
      this._store.commit(
        "session/setPlayerId",
        Math.random().toString(36).substr(2)
      );
    }
    this._pings = {};
    this._store.commit("session/setPlayerCount", 0);
    this._store.commit("session/setPing", 0);
    this._isSpectator = this._store.state.session.isSpectator;
    this._open(channel);
  }

  /**
   * Close the current session, if any.
   */
  disconnect() {
    this._pings = {};
    this._store.commit("session/setPlayerCount", 0);
    this._store.commit("session/setPing", 0);
    this._store.commit("session/setReconnecting", false);
    clearTimeout(this._reconnectTimer);
    if (this._socket) {
      if (this._isSpectator) {
        this._sendDirect("host", "bye", this._store.state.session.playerId);
      }
      this._socket.close(1000);
      this._socket = null;
    }
  }

  /**
   * Publish the current gamestate.
   * Optional param to reduce traffic. (send only player data)
   * @param playerId
   * @param isLightweight
   */
  sendGamestate(playerId = "", isLightweight = false) {
    if (this._isSpectator) return;
    this._gamestate = this._store.state.players.players.map(player => ({
      name: player.name,
      id: player.id,
      isDead: player.isDead,
      isVoteless: player.isVoteless,
      pronouns: player.pronouns,
      ...(player.role && player.role.team === "traveler"
        ? { roleId: player.role.id }
        : {})
    }));
    if (isLightweight) {
      this._sendDirect(playerId, "gs", {
        gamestate: this._gamestate,
        isLightweight
      });
    } else {
      const { session, grimoire } = this._store.state;
      const { fabled } = this._store.state.players;
      this.sendEdition(playerId);
      this._sendDirect(playerId, "gs", {
        gamestate: this._gamestate,
        isNight: grimoire.isNight,
        isVoteHistoryAllowed: session.isVoteHistoryAllowed,
        nomination: session.nomination,
        votingSpeed: session.votingSpeed,
        lockedVote: session.lockedVote,
        isVoteInProgress: session.isVoteInProgress,
        markedPlayer: session.markedPlayer,
        comms: this._store.state.voice.comms,
        fabled: fabled.map(f => (f.isCustom ? f : { id: f.id })),
        day: this._store.state.game.day,
        log: this._store.getters["game/publicLog"],
        timer: this._timerPayload(),
        result: this._store.state.game.result,
        ...(session.nomination ? { votes: session.votes } : {})
      });
    }
  }

  /**
   * Update the gamestate based on incoming data.
   * @param data
   * @private
   */
  _updateGamestate(data) {
    if (!this._isSpectator) return;
    const {
      gamestate,
      isLightweight,
      isNight,
      isVoteHistoryAllowed,
      nomination,
      votingSpeed,
      votes,
      lockedVote,
      isVoteInProgress,
      markedPlayer,
      fabled,
      comms,
      day,
      log,
      timer,
      result
    } = data;
    const players = this._store.state.players.players;
    // adjust number of players
    if (players.length < gamestate.length) {
      for (let x = players.length; x < gamestate.length; x++) {
        this._store.commit("players/add", gamestate[x].name);
      }
    } else if (players.length > gamestate.length) {
      for (let x = players.length; x > gamestate.length; x--) {
        this._store.commit("players/remove", x - 1);
      }
    }
    // update status for each player
    gamestate.forEach((state, x) => {
      const player = players[x];
      const { roleId } = state;
      // update relevant properties
      ["name", "id", "isDead", "isVoteless", "pronouns"].forEach(property => {
        const value = state[property];
        if (player[property] !== value) {
          this._store.commit("players/update", {
            player,
            property,
            value,
            isFromSockets: true
          });
        }
      });
      // roles are special, because of travelers
      if (roleId && player.role.id !== roleId) {
        const role =
          this._store.state.roles.get(roleId) ||
          this._store.getters.rolesJSONbyId.get(roleId);
        if (role) {
          this._store.commit("players/update", {
            player,
            property: "role",
            value: role,
            isFromSockets: true
          });
        }
      } else if (!roleId && player.role.team === "traveler") {
        this._store.commit("players/update", {
          player,
          property: "role",
          value: {},
          isFromSockets: true
        });
      }
    });
    if (!isLightweight) {
      this._store.commit("toggleNight", !!isNight);
      this._store.commit("session/setVoteHistoryAllowed", isVoteHistoryAllowed);
      this._store.commit("session/nomination", {
        nomination,
        votes,
        votingSpeed,
        lockedVote,
        isVoteInProgress
      });
      this._store.commit("session/setMarkedPlayer", markedPlayer);
      this._store.commit("voice/setComms", comms);
      this._store.commit("game/setDay", day);
      this._store.commit("game/setLog", log);
      this._store.commit("game/setTimer", timer);
      this._handleGameOver(result);
      this._store.commit("players/setFabled", {
        fabled: fabled.map(f => this._store.state.fabled.get(f.id) || f)
      });
    }
  }

  /**
   * Publish an edition update. ST only
   * @param playerId
   */
  sendEdition(playerId = "") {
    if (this._isSpectator) return;
    const { edition } = this._store.state;
    let roles;
    if (!edition.isOfficial) {
      roles = this._store.getters.customRolesStripped;
    }
    this._sendDirect(playerId, "edition", {
      edition: edition.isOfficial ? { id: edition.id } : edition,
      ...(roles ? { roles } : {})
    });
  }

  /**
   * Update edition and roles for custom editions.
   * @param edition
   * @param roles
   * @private
   */
  _updateEdition({ edition, roles }) {
    if (!this._isSpectator) return;
    this._store.commit("setEdition", edition);
    if (roles) {
      this._store.commit("setCustomRoles", roles);
      if (this._store.state.roles.size !== roles.length) {
        const missing = [];
        roles.forEach(({ id }) => {
          if (!this._store.state.roles.get(id)) {
            missing.push(id);
          }
        });
        alert(
          t(
            "This session contains custom characters that can't be found. Please load them before joining! Missing roles: {roles}",
            { roles: missing.join(", ") }
          )
        );
        this.disconnect();
        this._store.commit("toggleModal", "edition");
      }
    }
  }

  /**
   * Publish a fabled update. ST only
   */
  sendFabled() {
    if (this._isSpectator) return;
    const { fabled } = this._store.state.players;
    this._send(
      "fabled",
      fabled.map(f => (f.isCustom ? f : { id: f.id }))
    );
  }

  /**
   * Update fabled roles.
   * @param fabled
   * @private
   */
  _updateFabled(fabled) {
    if (!this._isSpectator) return;
    this._store.commit("players/setFabled", {
      fabled: fabled.map(f => this._store.state.fabled.get(f.id) || f)
    });
  }

  /**
   * Publish a player update.
   * @param player
   * @param property
   * @param value
   */
  sendPlayer({ player, property, value }) {
    if (this._isSpectator || property === "reminders") return;
    const index = this._store.state.players.players.indexOf(player);
    if (property === "role") {
      if (value.team && value.team === "traveler") {
        // update local gamestate to remember this player as a traveler
        this._gamestate[index].roleId = value.id;
        this._send("player", {
          index,
          property,
          value: value.id
        });
      } else if (this._gamestate[index].roleId) {
        // player was previously a traveler
        delete this._gamestate[index].roleId;
        this._send("player", { index, property, value: "" });
      }
    } else {
      this._send("player", { index, property, value });
    }
  }

  /**
   * Update a player based on incoming data. Player only.
   * @param index
   * @param property
   * @param value
   * @private
   */
  _updatePlayer({ index, property, value }) {
    if (!this._isSpectator) return;
    const player = this._store.state.players.players[index];
    if (!player) return;
    // special case where a player stops being a traveler
    if (property === "role") {
      if (!value && player.role.team === "traveler") {
        // reset to an unknown role
        this._store.commit("players/update", {
          player,
          property: "role",
          value: {},
          isFromSockets: true
        });
      } else {
        // load role, first from session, the global, then fail gracefully
        const role =
          this._store.state.roles.get(value) ||
          this._store.getters.rolesJSONbyId.get(value) ||
          {};
        this._store.commit("players/update", {
          player,
          property: "role",
          value: role,
          isFromSockets: true
        });
      }
    } else {
      // just update the player otherwise
      this._store.commit("players/update", {
        player,
        property,
        value,
        isFromSockets: true
      });
    }
  }

  /**
   * Publish a player pronouns update
   * @param player
   * @param value
   * @param isFromSockets
   */
  sendPlayerPronouns({ player, value, isFromSockets }) {
    //send pronoun only for the seated player or storyteller
    //Do not re-send pronoun data for an update that was recieved from the sockets layer
    if (
      isFromSockets ||
      (this._isSpectator && this._store.state.session.playerId !== player.id)
    )
      return;
    const index = this._store.state.players.players.indexOf(player);
    this._send("pronouns", [index, value]);
  }

  /**
   * Update a pronouns based on incoming data.
   * @param index
   * @param value
   * @private
   */
  _updatePlayerPronouns([index, value]) {
    const player = this._store.state.players.players[index];

    this._store.commit("players/update", {
      player,
      property: "pronouns",
      value,
      isFromSockets: true
    });
  }

  /**
   * Handle a ping message by another player / storyteller
   * @param playerIdOrCount
   * @param latency
   * @private
   */
  _handlePing([playerIdOrCount = 0, latency] = []) {
    const now = new Date().getTime();
    if (!this._isSpectator) {
      // remove players that haven't sent a ping in twice the timespan
      for (let player in this._players) {
        if (now - this._players[player] > this._pingInterval * 2) {
          delete this._players[player];
          delete this._pings[player];
        }
      }
      // remove claimed seats from players that are no longer connected
      this._store.state.players.players.forEach(player => {
        if (player.id && !this._players[player.id]) {
          this._store.commit("players/update", {
            player,
            property: "id",
            value: ""
          });
        }
      });
      // store new player data
      if (playerIdOrCount) {
        this._players[playerIdOrCount] = now;
        const ping = parseInt(latency, 10);
        if (ping && ping > 0 && ping < 30 * 1000) {
          // ping to Players
          this._pings[playerIdOrCount] = ping;
          const pings = Object.values(this._pings);
          this._store.commit(
            "session/setPing",
            Math.round(pings.reduce((a, b) => a + b, 0) / pings.length)
          );
        }
      }
    } else if (latency) {
      // ping to ST
      this._store.commit("session/setPing", parseInt(latency, 10));
    }
    // keep the list of participants for the Storyteller's session tab
    if (!this._isSpectator) {
      const ids = Object.keys(this._players).sort();
      if (ids.join() !== this._store.state.session.participants.join()) {
        this._store.commit("session/setParticipants", ids);
      }
    }
    // update player count
    if (!this._isSpectator || playerIdOrCount) {
      this._store.commit(
        "session/setPlayerCount",
        this._isSpectator ? playerIdOrCount : Object.keys(this._players).length
      );
    }
  }

  /**
   * Handle a player leaving the sessions. ST only
   * @param playerId
   * @private
   */
  _handleBye(playerId) {
    if (this._isSpectator) return;
    delete this._players[playerId];
    this._store.commit(
      "session/setPlayerCount",
      Object.keys(this._players).length
    );
  }

  /**
   * Claim a seat, needs to be confirmed by the Storyteller.
   * Seats already occupied can't be claimed.
   * @param seat either -1 to vacate or the index of the seat claimed
   */
  claimSeat(seat) {
    if (!this._isSpectator) return;
    const players = this._store.state.players.players;
    if (players.length > seat && (seat < 0 || !players[seat].id)) {
      this._send("claim", [seat, this._store.state.session.playerId]);
      this.sendProfile();
    }
  }

  /**
   * Tell the Storyteller this player's profile name and pronouns. Player only
   */
  sendProfile() {
    if (!this._isSpectator) return;
    const { name, pronouns } = this._store.state.profile;
    if (!name && !pronouns) return;
    this._sendDirect("host", "profile", {
      playerId: this._store.state.session.playerId,
      name,
      pronouns
    });
  }

  /**
   * A participant's profile: fill in the name and pronouns of their seat if
   * the Storyteller left them empty. ST only
   * @param playerId
   * @param name
   * @param pronouns
   * @private
   */
  _handleProfile({ playerId, name, pronouns } = {}) {
    if (this._isSpectator || !playerId) return;
    this._profiles[playerId] = String(name || "").substr(0, 40);
    this._store.commit("session/setParticipantName", {
      id: playerId,
      name: this._profiles[playerId]
    });
    const player = this._store.state.players.players.find(
      p => p.id === playerId
    );
    if (!player) return;
    if (name && !player.name.trim()) {
      this._store.commit("players/update", {
        player,
        property: "name",
        value: this._profiles[playerId]
      });
    }
    if (pronouns && !player.pronouns) {
      this._store.commit("players/update", {
        player,
        property: "pronouns",
        value: String(pronouns).substr(0, 30)
      });
    }
  }

  /**
   * Update a player id associated with that seat.
   * @param index seat index or -1
   * @param value playerId to add / remove
   * @private
   */
  _updateSeat([index, value]) {
    if (this._isSpectator) return;
    const property = "id";
    const players = this._store.state.players.players;
    // remove previous seat
    const oldIndex = players.findIndex(({ id }) => id === value);
    if (oldIndex >= 0 && oldIndex !== index) {
      this._store.commit("players/update", {
        player: players[oldIndex],
        property,
        value: ""
      });
    }
    // add playerId to new seat
    if (index >= 0) {
      const player = players[index];
      if (!player) return;
      this._store.commit("players/update", { player, property, value });
    }
    // update player session list as if this was a ping
    this._handlePing([value, 0]);
  }

  /**
   * Distribute player roles to all seated players in a direct message.
   * This will be split server side so that each player only receives their own (sub)message.
   */
  distributeRoles() {
    if (this._isSpectator) return;
    const message = {};
    this._store.state.players.players.forEach((player, index) => {
      if (player.id && player.role) {
        message[player.id] = [
          "player",
          { index, property: "role", value: player.role.id }
        ];
      }
    });
    if (Object.keys(message).length) {
      this._send("direct", message);
    }
  }

  /**
   * A player nomination. ST only
   * This also syncs the voting speed to the players.
   * Payload can be an object with {nomination} property or just the nomination itself, or undefined.
   * @param payload [nominator, nominee]|{nomination}
   */
  nomination(payload) {
    if (this._isSpectator) return;
    const nomination = payload ? payload.nomination || payload : payload;
    const players = this._store.state.players.players;
    if (
      !nomination ||
      (players.length > nomination[0] && players.length > nomination[1])
    ) {
      this.setVotingSpeed(this._store.state.session.votingSpeed);
      this._send("nomination", nomination);
    }
  }

  /**
   * Set the isVoteInProgress status. ST only
   */
  setVoteInProgress() {
    if (this._isSpectator) return;
    this._send("isVoteInProgress", this._store.state.session.isVoteInProgress);
  }

  /**
   * Send the isNight status. ST only
   */
  setIsNight() {
    if (this._isSpectator) return;
    this._send("isNight", this._store.state.grimoire.isNight);
  }

  /**
   * Send the voice / private conversation state. ST only
   */
  sendComms() {
    if (this._isSpectator) return;
    this._send("comms", this._store.state.voice.comms);
  }

  /**
   * Send the isVoteHistoryAllowed state. ST only
   */
  setVoteHistoryAllowed() {
    if (this._isSpectator) return;
    this._send(
      "isVoteHistoryAllowed",
      this._store.state.session.isVoteHistoryAllowed
    );
  }

  /**
   * Send the voting speed. ST only
   * @param votingSpeed voting speed in seconds, minimum 1
   */
  setVotingSpeed(votingSpeed) {
    if (this._isSpectator) return;
    if (votingSpeed) {
      this._send("votingSpeed", votingSpeed);
    }
  }

  /**
   * Set which player is on the block. ST only
   * @param playerIndex, player id or -1 for empty
   */
  setMarked(playerIndex) {
    if (this._isSpectator) return;
    this._send("marked", playerIndex);
  }

  /**
   * Clear the vote history for everyone. ST only
   */
  clearVoteHistory() {
    if (this._isSpectator) return;
    this._send("clearVoteHistory");
  }

  /**
   * Send a vote. Player or ST
   * @param index Seat of the player
   * @param sync Flag whether to sync this vote with others or not
   */
  vote([index]) {
    const player = this._store.state.players.players[index];
    if (
      this._store.state.session.playerId === player.id ||
      !this._isSpectator
    ) {
      // send vote only if it is your own vote or you are the storyteller
      this._send("vote", [
        index,
        this._store.state.session.votes[index],
        !this._isSpectator
      ]);
    }
  }

  /**
   * Handle an incoming vote, but only if it is from ST or unlocked.
   * @param index
   * @param vote
   * @param fromST
   */
  _handleVote([index, vote, fromST]) {
    const { session, players } = this._store.state;
    const playerCount = players.players.length;
    const indexAdjusted =
      (index - 1 + playerCount - session.nomination[1]) % playerCount;
    if (fromST || indexAdjusted >= session.lockedVote - 1) {
      this._store.commit("session/vote", [index, vote]);
    }
  }

  /**
   * Lock a vote. ST only
   */
  lockVote() {
    if (this._isSpectator) return;
    const { lockedVote, votes, nomination } = this._store.state.session;
    const { players } = this._store.state.players;
    const index = (nomination[1] + lockedVote - 1) % players.length;
    this._send("lock", [this._store.state.session.lockedVote, votes[index]]);
  }

  /**
   * Update vote lock and the locked vote, if it differs. Player only
   * @param lock
   * @param vote
   * @private
   */
  _handleLock([lock, vote]) {
    if (!this._isSpectator) return;
    this._store.commit("session/lockVote", lock);
    if (lock > 1) {
      const { lockedVote, nomination } = this._store.state.session;
      const { players } = this._store.state.players;
      const index = (nomination[1] + lockedVote - 1) % players.length;
      if (this._store.state.session.votes[index] !== vote) {
        this._store.commit("session/vote", [index, vote]);
      }
    }
  }

  /**
   * Send the day counter. ST only
   */
  sendDay() {
    if (this._isSpectator) return;
    this._send("day", this._store.state.game.day);
  }

  /**
   * Send the public game log, or a single new public entry. ST only
   * @param entry optional new entry
   */
  sendLog(entry) {
    if (this._isSpectator) return;
    if (entry) {
      if (!entry.isPrivate) this._send("logAdd", entry);
    } else {
      this._send("log", this._store.getters["game/publicLog"]);
    }
  }

  /**
   * The running timer, with the time left instead of the local end time.
   * @returns {null|{label, duration, remaining}}
   * @private
   */
  _timerPayload() {
    const { timer } = this._store.state.game;
    if (!timer) return null;
    return {
      label: timer.label,
      duration: timer.duration,
      remaining: Math.max(0, timer.endsAt - Date.now())
    };
  }

  /**
   * Send the timer. ST only
   */
  sendTimer() {
    if (this._isSpectator) return;
    this._send("timer", this._timerPayload());
  }

  /**
   * Ask the Storyteller to start a nomination. Player only
   * @param nomination [nominator, nominee] seat indices
   */
  requestNomination(nomination) {
    if (!this._isSpectator) return;
    this._sendDirect("host", "nominate", {
      nomination,
      playerId: this._store.state.session.playerId
    });
  }

  /**
   * A player asks for a nomination. Only players can nominate from their own
   * seat. ST only
   * @param nomination
   * @param playerId
   * @private
   */
  _handleNominationRequest({ nomination, playerId } = {}) {
    if (this._isSpectator || !Array.isArray(nomination)) return;
    const { players } = this._store.state.players;
    const [nominator, nominee] = nomination;
    if (
      !players[nominator] ||
      !players[nominee] ||
      !playerId ||
      players[nominator].id !== playerId
    ) {
      return;
    }
    this._store.commit("game/addNominationRequest", { nominator, nominee });
  }

  /**
   * Tell a player whether their nomination was accepted. ST only
   * @param playerId
   * @param accepted
   */
  replyNomination(playerId, accepted) {
    if (this._isSpectator || !playerId) return;
    this._sendDirect(playerId, "nominationReply", { accepted });
  }

  /**
   * The Storyteller answered this player's nomination. Player only
   * @param accepted
   * @private
   */
  _handleNominationReply({ accepted } = {}) {
    if (!this._isSpectator) return;
    this._store.commit("game/setPendingNomination", null);
    if (!accepted) {
      this._store.commit(
        "voice/addNotice",
        t("The Storyteller declined your nomination.")
      );
    }
  }

  /**
   * Show an info card to a player, e.g. "This is the Demon". ST only
   * @param playerId
   * @param card { title, text, players, rolesTitle, roles, alignment }
   */
  sendInfo(playerId, card) {
    if (this._isSpectator || !playerId) return;
    this._sendDirect(playerId, "info", {
      ...card,
      roles: (card.roles || []).map(role =>
        role.isCustom ? role : { id: role.id }
      )
    });
  }

  /**
   * Show an info card from the Storyteller. Player only
   * @param card
   * @private
   */
  _handleInfo(card) {
    if (!this._isSpectator || !card || typeof card !== "object") return;
    const roles = (Array.isArray(card.roles) ? card.roles : []).map(
      role =>
        this._store.state.roles.get(role.id) ||
        this._store.getters.rolesJSONbyId.get(role.id) ||
        this._store.state.fabled.get(role.id) ||
        role
    );
    this._store.commit("game/setInfoCard", {
      title: String(card.title || ""),
      text: String(card.text || ""),
      rolesTitle: String(card.rolesTitle || ""),
      alignment: card.alignment || "",
      players: Array.isArray(card.players) ? card.players.map(String) : [],
      roles,
      isFromStoryteller: true
    });
  }

  /**
   * Tell the Storyteller this player closed the info card. Player only
   */
  sendInfoSeen() {
    if (!this._isSpectator) return;
    this._sendDirect("host", "infoSeen", this._store.state.session.playerId);
  }

  /**
   * A player closed the info card. ST only
   * @param playerId
   * @private
   */
  _handleInfoSeen(playerId) {
    if (this._isSpectator) return;
    const player = this._store.state.players.players.find(
      p => p.id && p.id === playerId
    );
    if (player) {
      this._store.commit(
        "voice/addNotice",
        t("{name} has seen the info.", { name: player.name })
      );
    }
  }

  /**
   * Announce the end of the game with the revealed grimoire. ST only
   */
  sendGameOver() {
    if (this._isSpectator) return;
    this._send("gameOver", this._store.state.game.result);
  }

  /**
   * The game is over: show the reveal, put the revealed characters into this
   * player's grimoire and remember the game. Player only
   * @param result
   * @private
   */
  _handleGameOver(result) {
    if (!this._isSpectator) return;
    if (!result || typeof result !== "object") {
      this._store.commit("game/setResult", null);
      return;
    }
    this._store.commit("game/setResult", result);
    this._store.commit("game/saveToHistory", result);
    const { players } = this._store.state.players;
    (result.players || []).forEach((revealed, index) => {
      const player = players[index];
      if (!player || !revealed.role) return;
      const role =
        this._store.state.roles.get(revealed.role.id) ||
        this._store.getters.rolesJSONbyId.get(revealed.role.id) ||
        revealed.role;
      this._store.commit("players/update", {
        player,
        property: "role",
        value: role,
        isFromSockets: true
      });
    });
  }

  /**
   * Publish or remove the public listing of this session. ST only
   */
  sendListing() {
    if (this._isSpectator) return;
    const { session, edition } = this._store.state;
    const { players } = this._store.state.players;
    this._send("listing", {
      isPublic: session.isPublic,
      name: session.publicName,
      edition: edition.name || "Custom Script",
      phase: this._store.getters["game/phaseName"],
      seats: players.length,
      seated: players.filter(player => player.id).length,
      hasVoice: true
    });
  }

  /**
   * Remove a participant from the session; the server keeps them out. ST only
   * @param playerId
   */
  kick(playerId) {
    if (this._isSpectator || !playerId) return;
    this._send("kick", playerId);
    this._store.state.players.players.forEach(player => {
      if (player.id === playerId) {
        this._store.commit("players/update", {
          player,
          property: "id",
          value: ""
        });
      }
    });
    this._store.commit("session/setCoStoryteller", {
      id: playerId,
      isCoStoryteller: false
    });
    delete this._players[playerId];
    this._handlePing();
  }

  /**
   * Start or end a ready check. ST only
   */
  sendReadyCheck() {
    if (this._isSpectator) return;
    this._send("readyCheck", this._store.state.session.readyCheck);
  }

  /**
   * Answer the ready check. Player only
   */
  sendReady() {
    if (!this._isSpectator) return;
    const { readyCheck, playerId } = this._store.state.session;
    if (!readyCheck) return;
    this._sendDirect("host", "ready", { id: readyCheck.id, playerId });
  }

  /**
   * Make a participant a co-Storyteller, or not anymore. ST only
   * @param playerId
   * @param isCoStoryteller
   */
  setCoStoryteller(playerId, isCoStoryteller) {
    if (this._isSpectator || !playerId) return;
    this._sendDirect(playerId, "coStoryteller", isCoStoryteller);
    if (isCoStoryteller) this.sendGrimoire(playerId);
  }

  /**
   * Send the full grimoire (characters, reminders, bluffs) to the
   * co-Storytellers, or one of them. ST only
   * @param playerId optional
   */
  sendGrimoire(playerId) {
    if (this._isSpectator) return;
    const ids = playerId
      ? [playerId]
      : this._store.state.session.coStorytellers;
    if (!ids.length) return;
    const { players, bluffs } = this._store.state.players;
    const grimoire = {
      players: players.map(player => ({
        roleId: player.role.id || "",
        reminders: player.reminders
      })),
      bluffs: bluffs.map(role => (role && role.id) || "")
    };
    const message = {};
    ids.forEach(id => (message[id] = ["grimoire", grimoire]));
    this._send("direct", message);
  }

  /**
   * Find a role by id in the session's roles, all roles or the Fabled.
   * @param id
   * @returns {Object}
   * @private
   */
  _findRole(id) {
    return (
      this._store.state.roles.get(id) ||
      this._store.getters.rolesJSONbyId.get(id) ||
      {}
    );
  }

  /**
   * Apply the full grimoire from the Storyteller. Co-Storyteller only
   * @param grimoire
   * @private
   */
  _handleGrimoire(grimoire) {
    if (!this._isSpectator || !this._store.state.session.isCoStoryteller) {
      return;
    }
    if (!grimoire || !Array.isArray(grimoire.players)) return;
    const { players } = this._store.state.players;
    grimoire.players.forEach(({ roleId, reminders }, index) => {
      const player = players[index];
      if (!player) return;
      if ((player.role.id || "") !== roleId) {
        this._store.commit("players/update", {
          player,
          property: "role",
          value: this._findRole(roleId),
          isFromSockets: true
        });
      }
      if (JSON.stringify(player.reminders) !== JSON.stringify(reminders)) {
        this._store.commit("players/update", {
          player,
          property: "reminders",
          value: Array.isArray(reminders) ? reminders : [],
          isFromSockets: true
        });
      }
    });
    (grimoire.bluffs || []).forEach((roleId, index) => {
      const current = this._store.state.players.bluffs[index];
      if (((current && current.id) || "") !== roleId) {
        this._store.commit("players/setBluff", {
          index,
          role: this._findRole(roleId),
          isFromSockets: true
        });
      }
    });
  }

  /**
   * A co-Storyteller is no longer one: forget the grimoire. Player only
   * @private
   */
  _clearGrimoire() {
    this._store.state.players.players.forEach(player => {
      if (player.role.team !== "traveler") {
        this._store.commit("players/update", {
          player,
          property: "role",
          value: {},
          isFromSockets: true
        });
      }
      this._store.commit("players/update", {
        player,
        property: "reminders",
        value: [],
        isFromSockets: true
      });
    });
    this._store.commit("players/setBluff");
  }

  /**
   * Send a change a co-Storyteller made to the Storyteller. Co-ST only
   * @param edit { index, property, value } or { bluff, value }
   */
  sendCoEdit(edit) {
    if (!this._isSpectator || !this._store.state.session.isCoStoryteller) {
      return;
    }
    this._sendDirect("host", "coEdit", {
      ...edit,
      playerId: this._store.state.session.playerId
    });
  }

  /**
   * Apply a change from a co-Storyteller. ST only
   * @param edit
   * @private
   */
  _handleCoEdit(edit) {
    if (this._isSpectator || !edit) return;
    if (!this._store.state.session.coStorytellers.includes(edit.playerId)) {
      return;
    }
    const allowed = ["role", "reminders", "isDead", "isVoteless"];
    if (edit.bluff !== undefined) {
      this._store.commit("players/setBluff", {
        index: Math.max(0, Math.min(2, parseInt(edit.bluff, 10) || 0)),
        role: this._findRole(edit.value)
      });
      return;
    }
    const player = this._store.state.players.players[edit.index];
    if (!player || !allowed.includes(edit.property)) return;
    let value = edit.value;
    if (edit.property === "role") value = this._findRole(value);
    if (edit.property === "reminders" && !Array.isArray(value)) return;
    if (["isDead", "isVoteless"].includes(edit.property)) value = !!value;
    this._store.commit("players/update", {
      player,
      property: edit.property,
      value
    });
  }

  /**
   * Swap two player seats. ST only
   * @param payload
   */
  swapPlayer(payload) {
    if (this._isSpectator) return;
    this._send("swap", payload);
  }

  /**
   * Move a player to another seat. ST only
   * @param payload
   */
  movePlayer(payload) {
    if (this._isSpectator) return;
    this._send("move", payload);
  }

  /**
   * Remove a player. ST only
   * @param payload
   */
  removePlayer(payload) {
    if (this._isSpectator) return;
    this._send("remove", payload);
  }
}

export default store => {
  // setup
  const session = new LiveSession(store);
  const voice = session.voice;
  store.$voice = voice;
  store.$session = session;
  let currentSessionId = store.state.session.sessionId;

  // listen to mutations
  store.subscribe(({ type, payload }, state) => {
    // voice: keep media routing in sync with the game state
    switch (type) {
      case "toggleNight":
        // at dawn everybody wakes up in the town square
        voice.pruneConversations(!state.grimoire.isNight);
        voice.updateRouting();
        break;
      case "voice/updateComms":
        session.sendComms();
        if (payload && "isWhisperAllowed" in payload) {
          voice.pruneConversations();
        }
        voice.updateRouting();
        break;
      case "players/set":
      case "players/clear":
      case "players/add":
      case "players/remove":
      case "players/swap":
      case "players/move":
        voice.pruneConversations();
        voice.updateRouting();
        break;
      case "players/update":
        if (payload.property === "id") {
          voice.pruneConversations();
          voice.updateRouting();
        }
        break;
      case "voice/setComms":
      case "voice/setDeafened":
      case "voice/setPushToTalk":
      case "voice/setTalking":
      case "voice/setVolume":
      case "voice/setPeerState":
      case "session/setSpectator":
        voice.updateRouting();
        break;
    }

    switch (type) {
      case "session/setSessionId":
        if (state.session.sessionId !== currentSessionId) {
          // a different (or no) session: start voice and chat from scratch
          currentSessionId = state.session.sessionId;
          voice.reset();
        }
        if (state.session.sessionId) {
          session.connect(state.session.sessionId);
        } else {
          window.location.hash = "";
          session.disconnect();
        }
        break;
      case "session/claimSeat":
        session.claimSeat(payload);
        break;
      case "session/distributeRoles":
        if (payload) {
          session.distributeRoles();
        }
        break;
      case "session/nomination":
      case "session/setNomination":
        session.nomination(payload);
        break;
      case "session/setVoteInProgress":
        session.setVoteInProgress(payload);
        break;
      case "session/voteSync":
        session.vote(payload);
        break;
      case "session/lockVote":
        session.lockVote();
        break;
      case "session/setVotingSpeed":
        session.setVotingSpeed(payload);
        break;
      case "session/clearVoteHistory":
        session.clearVoteHistory();
        break;
      case "session/setVoteHistoryAllowed":
        session.setVoteHistoryAllowed();
        break;
      case "toggleNight":
        session.setIsNight();
        break;
      case "setEdition":
        session.sendEdition();
        break;
      case "players/setFabled":
        session.sendFabled();
        break;
      case "session/setMarkedPlayer":
        session.setMarked(payload);
        break;
      case "players/swap":
        session.swapPlayer(payload);
        break;
      case "players/move":
        session.movePlayer(payload);
        break;
      case "players/remove":
        session.removePlayer(payload);
        break;
      case "players/set":
      case "players/clear":
      case "players/add":
        session.sendGamestate("", true);
        session.sendGrimoire();
        break;
      case "game/setDay":
        session.sendDay();
        break;
      case "game/addLog":
        session.sendLog(state.game.log[state.game.log.length - 1] || undefined);
        break;
      case "game/removeLog":
      case "game/setLog":
        session.sendLog();
        break;
      case "game/reset":
        session.sendDay();
        session.sendLog();
        session.sendTimer();
        session.sendGameOver();
        break;
      case "game/setTimer":
        session.sendTimer();
        break;
      case "game/setResult":
        session.sendGameOver();
        break;
      case "session/setPublic":
        session.sendListing();
        break;
      case "session/setReadyCheck":
        session.sendReadyCheck();
        break;
      case "session/setReady":
        if (!payload.playerId) session.sendReady();
        break;
      case "session/setCoStoryteller":
        session.setCoStoryteller(payload.id, payload.isCoStoryteller);
        break;
      case "players/update":
        if (payload.property === "pronouns") {
          session.sendPlayerPronouns(payload);
        } else {
          session.sendPlayer(payload);
        }
        if (
          state.session.isCoStoryteller &&
          !payload.isFromSockets &&
          ["role", "reminders", "isDead", "isVoteless"].includes(
            payload.property
          )
        ) {
          // a co-Storyteller's changes go to the Storyteller
          session.sendCoEdit({
            index: state.players.players.indexOf(payload.player),
            property: payload.property,
            value:
              payload.property === "role"
                ? payload.value.id || ""
                : payload.value
          });
        }
        if (["role", "reminders"].includes(payload.property)) {
          session.sendGrimoire();
        }
        break;
      case "players/setBluff":
        if (
          state.session.isCoStoryteller &&
          payload &&
          payload.index !== undefined &&
          !payload.isFromSockets
        ) {
          session.sendCoEdit({
            bluff: payload.index,
            value: (payload.role && payload.role.id) || ""
          });
        }
        session.sendGrimoire();
        break;
    }
  });

  // check for session Id in hash
  const sessionId = window.location.hash.substr(1);
  if (sessionId) {
    store.commit("session/setSpectator", true);
    store.commit("session/setSessionId", sessionId);
    store.commit("toggleGrimoire", false);
  }
};
