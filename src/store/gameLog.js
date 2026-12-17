/**
 * Keeps the day / night counter and writes the game log on the Storyteller's
 * side (or when playing without a live session). Players receive the public
 * part of the log from the Storyteller.
 */
export default store => {
  const isStoryteller = () => !store.state.session.isSpectator;
  const phase = () => ({
    day: store.state.game.day,
    isNight: store.state.grimoire.isNight
  });
  const log = (type, text, extra = {}) =>
    store.commit("game/addLog", { type, text, ...phase(), ...extra });
  const nameOf = index => {
    const player = store.state.players.players[index];
    return player ? player.name : "?";
  };

  store.subscribe(({ type, payload }, state) => {
    if (!isStoryteller()) return;
    switch (type) {
      case "toggleNight":
        if (state.grimoire.isNight) {
          store.commit("game/setDay", state.game.day + 1);
          store.commit("game/clearNominationRequests");
          log("phase", `Night ${state.game.day} begins.`);
        } else if (state.game.day) {
          log("phase", `Day ${state.game.day} begins.`);
        }
        break;
      case "players/update": {
        const { player, property, value } = payload;
        if (!player) break;
        if (property === "isDead") {
          const index = state.players.players.indexOf(player);
          const isExecution =
            value &&
            !state.grimoire.isNight &&
            index === state.session.markedPlayer;
          log(
            value ? (isExecution ? "execution" : "death") : "revive",
            value
              ? `${player.name} ${isExecution ? "was executed" : "died"}.`
              : `${player.name} is alive again.`
          );
        } else if (property === "role" && state.game.day && value && value.id) {
          // character changes during the game are for the Storyteller only
          log("role", `${player.name} is now the ${value.name}.`, {
            isPrivate: true
          });
        }
        break;
      }
      case "session/nomination": {
        const nomination = payload && (payload.nomination || payload);
        if (!Array.isArray(nomination)) break;
        const nominee = state.players.players[nomination[1]];
        const isExile = nominee && nominee.role.team === "traveler";
        log(
          "nomination",
          isExile
            ? `${nameOf(nomination[0])} called for the exile of ${nameOf(
                nomination[1]
              )}.`
            : `${nameOf(nomination[0])} nominated ${nameOf(nomination[1])}.`,
          { nominator: nameOf(nomination[0]), nominee: nameOf(nomination[1]) }
        );
        break;
      }
      case "session/addHistory": {
        const history = state.session.voteHistory;
        const last = history[history.length - 1];
        if (!last || last.isLogged) break;
        last.isLogged = true;
        log(
          "vote",
          `${last.votes.length} vote${last.votes.length === 1 ? "" : "s"} ` +
            `for ${last.nominee} (majority ${last.majority})` +
            (last.votes.length ? `: ${last.votes.join(", ")}.` : ".")
        );
        break;
      }
      case "session/setMarkedPlayer":
        if (payload >= 0) {
          log("marked", `${nameOf(payload)} is about to be executed.`);
        }
        break;
      case "players/setFabled":
        if (payload && payload.fabled && !Array.isArray(payload.fabled)) {
          log("fabled", `The ${payload.fabled.name} is in play.`);
        }
        break;
    }
  });
};
