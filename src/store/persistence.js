module.exports = store => {
  const updatePagetitle = isPublic =>
    (document.title = `Blood on the Clocktower ${
      isPublic ? "Town Square" : "Grimoire"
    }`);

  // initialize data
  if (localStorage.getItem("background")) {
    store.commit("setBackground", localStorage.background);
  }
  if (localStorage.getItem("muted")) {
    store.commit("toggleMuted", true);
  }
  if (localStorage.getItem("static")) {
    store.commit("toggleStatic", true);
  }
  if (localStorage.getItem("imageOptIn")) {
    store.commit("toggleImageOptIn", true);
  }
  if (localStorage.getItem("zoom")) {
    store.commit("setZoom", parseFloat(localStorage.getItem("zoom")));
  }
  if (localStorage.getItem("isGrimoire")) {
    store.commit("toggleGrimoire", false);
    updatePagetitle(false);
  }
  if (localStorage.roles !== undefined) {
    store.commit("setCustomRoles", JSON.parse(localStorage.roles));
    store.commit("setEdition", { id: "custom" });
  }
  if (localStorage.edition !== undefined) {
    // this will initialize state.roles for official editions
    store.commit("setEdition", JSON.parse(localStorage.edition));
  }
  if (localStorage.bluffs !== undefined) {
    JSON.parse(localStorage.bluffs).forEach((role, index) => {
      store.commit("players/setBluff", {
        index,
        role: store.state.roles.get(role) || {}
      });
    });
  }
  if (localStorage.fabled !== undefined) {
    store.commit("players/setFabled", {
      fabled: JSON.parse(localStorage.fabled).map(
        fabled => store.state.fabled.get(fabled.id) || fabled
      )
    });
  }
  if (localStorage.players) {
    store.commit(
      "players/set",
      JSON.parse(localStorage.players).map(player => ({
        ...player,
        role:
          store.state.roles.get(player.role) ||
          store.getters.rolesJSONbyId.get(player.role) ||
          {}
      }))
    );
  }
  /**** Voice settings *****/
  try {
    const voice = JSON.parse(localStorage.getItem("voice") || "{}");
    if (voice.devices) {
      Object.entries(voice.devices).forEach(([kind, deviceId]) =>
        store.commit("voice/setDevice", { kind, deviceId })
      );
    }
    if (voice.volumes) store.commit("voice/setVolumes", voice.volumes);
    if (voice.isPushToTalk) store.commit("voice/setPushToTalk", true);
    if (voice.isCamOn) store.commit("voice/setCamOn", true);
    if (voice.isMicOn === false) store.commit("voice/setMicOn", false);
  } catch (e) {
    console.warn("couldn't load voice settings", e);
  }
  /**** Game: day counter and log *****/
  try {
    const game = JSON.parse(localStorage.getItem("game") || "{}");
    if (game.day) store.commit("game/setDay", game.day);
    if (game.log) store.commit("game/setLog", game.log);
    store.commit(
      "game/setHistory",
      JSON.parse(localStorage.getItem("history") || "[]")
    );
  } catch (e) {
    console.warn("couldn't load the game log", e);
  }
  /**** Profile and private notes *****/
  try {
    const profile = JSON.parse(localStorage.getItem("profile") || "{}");
    store.commit("profile/setProfile", profile);
    store.commit("profile/setNotes", profile.notes);
    store.commit("profile/setPlayerNotes", profile.playerNotes);
    store.commit("profile/setScripts", profile.scripts);
  } catch (e) {
    console.warn("couldn't load the profile", e);
  }
  /**** Session related data *****/
  if (localStorage.getItem("playerId")) {
    store.commit("session/setPlayerId", localStorage.getItem("playerId"));
  }
  if (localStorage.getItem("session") && !window.location.hash.substr(1)) {
    const [spectator, sessionId] = JSON.parse(localStorage.getItem("session"));
    store.commit("session/setSpectator", spectator);
    store.commit("session/setSessionId", sessionId);
  }

  // listen to mutations
  store.subscribe(({ type, payload }, state) => {
    switch (type) {
      case "toggleGrimoire":
        if (!state.grimoire.isPublic) {
          localStorage.setItem("isGrimoire", 1);
        } else {
          localStorage.removeItem("isGrimoire");
        }
        updatePagetitle(state.grimoire.isPublic);
        break;
      case "setBackground":
        if (payload) {
          localStorage.setItem("background", payload);
        } else {
          localStorage.removeItem("background");
        }
        break;
      case "toggleMuted":
        if (state.grimoire.isMuted) {
          localStorage.setItem("muted", 1);
        } else {
          localStorage.removeItem("muted");
        }
        break;
      case "toggleStatic":
        if (state.grimoire.isStatic) {
          localStorage.setItem("static", 1);
        } else {
          localStorage.removeItem("static");
        }
        break;
      case "toggleImageOptIn":
        if (state.grimoire.isImageOptIn) {
          localStorage.setItem("imageOptIn", 1);
        } else {
          localStorage.removeItem("imageOptIn");
        }
        break;
      case "setZoom":
        if (payload !== 0) {
          localStorage.setItem("zoom", payload);
        } else {
          localStorage.removeItem("zoom");
        }
        break;
      case "setEdition":
        localStorage.setItem("edition", JSON.stringify(payload));
        if (state.edition.isOfficial) {
          localStorage.removeItem("roles");
        }
        break;
      case "setCustomRoles":
        if (!payload.length) {
          localStorage.removeItem("roles");
        } else {
          localStorage.setItem("roles", JSON.stringify(payload));
        }
        break;
      case "players/setBluff":
        localStorage.setItem(
          "bluffs",
          JSON.stringify(state.players.bluffs.map(({ id }) => id))
        );
        break;
      case "players/setFabled":
        localStorage.setItem(
          "fabled",
          JSON.stringify(
            state.players.fabled.map(fabled =>
              fabled.isCustom ? fabled : { id: fabled.id }
            )
          )
        );
        break;
      case "players/add":
      case "players/update":
      case "players/remove":
      case "players/clear":
      case "players/set":
      case "players/swap":
      case "players/move":
        if (state.players.players.length) {
          localStorage.setItem(
            "players",
            JSON.stringify(
              state.players.players.map(player => ({
                ...player,
                // simplify the stored data
                role: player.role.id || {}
              }))
            )
          );
        } else {
          localStorage.removeItem("players");
        }
        break;
      case "session/setSessionId":
        if (payload) {
          localStorage.setItem(
            "session",
            JSON.stringify([state.session.isSpectator, payload])
          );
        } else {
          localStorage.removeItem("session");
        }
        break;
      case "voice/setDevice":
      case "voice/setVolume":
      case "voice/setPushToTalk":
      case "voice/setCamOn":
      case "voice/setMicOn":
        localStorage.setItem(
          "voice",
          JSON.stringify({
            devices: state.voice.devices,
            volumes: state.voice.volumes,
            isPushToTalk: state.voice.isPushToTalk,
            isCamOn: state.voice.isCamOn,
            isMicOn: state.voice.isMicOn
          })
        );
        break;
      case "game/setDay":
      case "game/addLog":
      case "game/removeLog":
      case "game/setLog":
      case "game/reset":
        localStorage.setItem(
          "game",
          JSON.stringify({ day: state.game.day, log: state.game.log })
        );
        break;
      case "game/saveToHistory":
      case "game/removeFromHistory":
      case "game/setHistory":
        localStorage.setItem("history", JSON.stringify(state.game.history));
        break;
      case "profile/setProfile":
      case "profile/setNotes":
      case "profile/setPlayerNote":
      case "profile/setPlayerNotes":
      case "profile/clearNotes":
      case "profile/saveScript":
      case "profile/removeScript":
        localStorage.setItem("profile", JSON.stringify(state.profile));
        break;
      case "session/setPlayerId":
        if (payload) {
          localStorage.setItem("playerId", payload);
        } else {
          localStorage.removeItem("playerId");
        }
        break;
    }
  });
};
