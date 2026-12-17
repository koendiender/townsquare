/**
 * Ready-made info cards the Storyteller shows to players, like the physical
 * info tokens. Each preset builds a card for a target seat from the game.
 * A card is { title, text, players: [names], rolesTitle, roles, alignment }.
 */
const playersOfTeam = (players, team) =>
  players.filter(player => player.role.team === team);

const names = players => players.map(player => player.name);

export const PRESETS = [
  {
    id: "youare",
    name: "You are",
    build: ({ target }) => ({
      title: "You are",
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
    name: "This is the Demon",
    build: ({ players, target }) => ({
      title: "This is the Demon",
      players: names(playersOfTeam(players, "demon")),
      text: (() => {
        const others = playersOfTeam(players, "minion").filter(
          player => player !== target
        );
        return others.length
          ? `Your fellow Minions: ${names(others).join(", ")}`
          : "";
      })()
    })
  },
  {
    id: "minions",
    name: "These are your minions",
    build: ({ players, bluffs }) => ({
      title: "These are your minions",
      players: names(playersOfTeam(players, "minion")),
      rolesTitle: "These characters are not in play",
      roles: bluffs.filter(role => role && role.id)
    })
  },
  {
    id: "bluffs",
    name: "Not in play",
    build: ({ bluffs }) => ({
      title: "These characters are not in play",
      roles: bluffs.filter(role => role && role.id)
    })
  },
  {
    id: "selected",
    name: "This character selected you",
    build: () => ({ title: "This character selected you" })
  },
  {
    id: "ability",
    name: "Use your ability?",
    build: () => ({ title: "Do you want to use your ability?" })
  },
  {
    id: "player",
    name: "This player is",
    build: () => ({ title: "This player is" })
  },
  {
    id: "custom",
    name: "Custom",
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
