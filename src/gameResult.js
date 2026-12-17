/**
 * Build the end-of-game record that is revealed to everyone and kept in the
 * local game history.
 */
const roleSummary = role =>
  role && role.id
    ? {
        id: role.id,
        name: role.name,
        team: role.team,
        ...(role.isCustom
          ? {
              ability: role.ability,
              image: role.image,
              imageAlt: role.imageAlt
            }
          : {})
      }
    : null;

export const buildResult = (state, winner) => ({
  id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
  winner,
  endedAt: Date.now(),
  day: state.game.day,
  edition: {
    id: state.edition.id,
    name: state.edition.name || "Custom Script"
  },
  players: state.players.players.map(player => ({
    name: player.name,
    isDead: !!player.isDead,
    role: roleSummary(player.role)
  })),
  bluffs: state.players.bluffs.map(roleSummary).filter(Boolean),
  fabled: state.players.fabled.map(roleSummary).filter(Boolean),
  // everything but the Storyteller's private notes
  log: state.game.log
    .filter(entry => !(entry.isPrivate && entry.type === "note"))
    .map(({ id, day, isNight, type, text }) => ({
      id,
      day,
      isNight,
      type,
      text
    }))
});
