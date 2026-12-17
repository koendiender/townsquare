/**
 * Ready-made info cards the Storyteller shows to players, like the physical
 * info tokens. Each preset builds a card for a target seat from the game.
 * A card is { title, text, players: [names], rolesTitle, roles, alignment }.
 */
import { t } from "./i18n";

const playersOfTeam = (players, team) =>
  players.filter(player => player.role.team === team);

const names = players => players.map(player => player.name);

export const PRESETS = [
  {
    id: "youare",
    get name() {
      return t("You are");
    },
    build: ({ target }) => ({
      title: t("You are"),
      roles: target && target.role.id ? [target.role] : [],
      alignment: target
        ? ["minion", "demon"].includes(target.role.team)
          ? "evil"
          : ["townsfolk", "outsider"].includes(target.role.team)
            ? "good"
            : ""
        : ""
    })
  },
  {
    id: "demon",
    get name() {
      return t("This is the Demon");
    },
    build: ({ players, target }) => ({
      title: t("This is the Demon"),
      players: names(playersOfTeam(players, "demon")),
      text: (() => {
        const others = playersOfTeam(players, "minion").filter(
          player => player !== target
        );
        return others.length
          ? t("Your fellow Minions: {names}", {
              names: names(others).join(", ")
            })
          : "";
      })()
    })
  },
  {
    id: "minions",
    get name() {
      return t("These are your minions");
    },
    build: ({ players, bluffs }) => ({
      title: t("These are your minions"),
      players: names(playersOfTeam(players, "minion")),
      rolesTitle: t("These characters are not in play"),
      roles: bluffs.filter(role => role && role.id)
    })
  },
  {
    id: "bluffs",
    get name() {
      return t("Not in play");
    },
    build: ({ bluffs }) => ({
      title: t("These characters are not in play"),
      roles: bluffs.filter(role => role && role.id)
    })
  },
  {
    id: "selected",
    get name() {
      return t("This character selected you");
    },
    build: () => ({ title: t("This character selected you") })
  },
  {
    id: "ability",
    get name() {
      return t("Use your ability?");
    },
    build: () => ({ title: t("Do you want to use your ability?") })
  },
  {
    id: "player",
    get name() {
      return t("This player is");
    },
    build: () => ({ title: t("This player is") })
  },
  {
    id: "custom",
    get name() {
      return t("Custom");
    },
    build: () => ({ title: "" })
  }
];

/**
 * Build a card from a preset.
 * @param presetId
 * @param context { players, bluffs, target }
 * @returns {{title, text, players, rolesTitle, roles, alignment}}
 */
export const buildCard = (presetId, context) => {
  const preset = PRESETS.find(p => p.id === presetId) || PRESETS[0];
  return {
    title: "",
    text: "",
    players: [],
    rolesTitle: "",
    roles: [],
    alignment: "",
    ...preset.build(context)
  };
};
