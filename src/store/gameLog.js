import { t } from "../i18n";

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
          log("phase", t("Night {day} begins.", { day: state.game.day }));
        } else if (state.game.day) {
          log("phase", t("Day {day} begins.", { day: state.game.day }));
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
              ? t(isExecution ? "{name} was executed." : "{name} died.", {
                  name: player.name
                })
              : t("{name} is alive again.", { name: player.name })
          );
        } else if (property === "role" && state.game.day && value && value.id) {
          // character changes during the game are for the Storyteller only
          log(
            "role",
            t("{name} is now the {role}.", {
              name: player.name,
              role: value.name
            }),
            {
              isPrivate: true
            }
          );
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
            ? t("{nominator} called for the exile of {nominee}.", {
                nominator: nameOf(nomination[0]),
                nominee: nameOf(nomination[1])
              })
            : t("{nominator} nominated {nominee}.", {
                nominator: nameOf(nomination[0]),
                nominee: nameOf(nomination[1])
              }),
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
          t(
            last.votes.length === 1
              ? "{count} vote for {nominee} (majority {majority})"
              : "{count} votes for {nominee} (majority {majority})",
            {
              count: last.votes.length,
              nominee: last.nominee,
              majority: last.majority
            }
          ) + (last.votes.length ? `: ${last.votes.join(", ")}.` : ".")
        );
        break;
      }
      case "session/setMarkedPlayer":
        if (payload >= 0) {
          log(
            "marked",
            t("{name} is about to be executed.", { name: nameOf(payload) })
          );
        }
        break;
      case "players/setFabled":
        if (payload && payload.fabled && !Array.isArray(payload.fabled)) {
          log(
            "fabled",
            t("The {role} is in play.", { role: payload.fabled.name })
          );
        }
        break;
    }
  });
};
