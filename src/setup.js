import gameJSON from "./game.json";
import { t } from "./i18n";

const TEAMS = ["townsfolk", "outsider", "minion", "demon"];

/**
 * How characters change the setup. Each character has a list of options;
 * every option shifts the team counts (townsfolk absorb the difference so the
 * total stays the same) or makes a count flexible:
 * - outsider: "any" means the Storyteller picks any number of Outsiders
 * - evil: "any" means any split of Minions and Demons (Legion)
 */
const MODIFIERS = {
  baron: [{ outsider: 2 }],
  godfather: [{ outsider: -1 }, { outsider: 1 }],
  fanggu: [{ outsider: 1 }],
  vigormortis: [{ outsider: -1 }],
  balloonist: [{ outsider: 0 }, { outsider: 1 }],
  hermit: [{ outsider: 0 }, { outsider: -1 }],
  // the Lil' Monsta token isn't in the bag, an extra Minion is
  lilmonsta: [{ minion: 1, demon: -1 }],
  lordoftyphon: [{ minion: 1, outsider: "any" }],
  // the Kazali chooses the Minions, so none are in the bag
  kazali: [{ minion: "none", outsider: "any" }],
  xaan: [{ outsider: "any" }],
  summoner: [{ demon: -1 }],
  atheist: [{ minion: "none", demon: "none" }],
  legion: [{ evil: "any" }]
};

// characters that must be in play alongside another one
const REQUIRES = {
  huntsman: "damsel",
  choirboy: "king"
};

// characters the randomizer can't place sensibly on its own
const NOT_RANDOM = ["atheist", "legion", "kazali", "xaan", "summoner"];

/**
 * Base team counts for a number of players (5 to 15, travelers excluded).
 * @param players
 * @returns {{townsfolk: number, outsider: number, minion: number, demon: number}}
 */
export const baseComposition = players =>
  gameJSON[Math.min(Math.max(players, 5), 15) - 5];

// all combinations of the options of the selected setup characters
const combinations = roleIds => {
  let result = [[]];
  roleIds
    .filter(id => MODIFIERS[id])
    .forEach(id => {
      const next = [];
      result.forEach(combination =>
        MODIFIERS[id].forEach(option => next.push([...combination, option]))
      );
      result = next;
    });
  return result;
};

// apply one combination of options to the base composition
const applyOptions = (players, options) => {
  const counts = { ...baseComposition(players) };
  const flags = { anyOutsider: false, anyEvil: false };
  options.forEach(option => {
    Object.entries(option).forEach(([team, value]) => {
      if (value === "any") {
        if (team === "outsider") flags.anyOutsider = true;
        if (team === "evil") flags.anyEvil = true;
      } else if (value === "none") {
        counts.townsfolk += counts[team];
        counts[team] = 0;
      } else {
        counts[team] += value;
        counts.townsfolk -= value;
      }
    });
  });
  TEAMS.forEach(team => (counts[team] = Math.max(counts[team], 0)));
  return { counts, ...flags };
};

/**
 * The expected count range per team for the selected characters.
 * @param players number of players without travelers
 * @param roleIds ids of the selected characters
 * @returns {{townsfolk: {min, max}, outsider: {min, max}, minion: {min, max}, demon: {min, max}}}
 */
export const expectedRanges = (players, roleIds) => {
  const ranges = {};
  TEAMS.forEach(team => (ranges[team] = { min: Infinity, max: -Infinity }));
  combinations(roleIds).forEach(options => {
    const { counts, anyOutsider, anyEvil } = applyOptions(players, options);
    const good = counts.townsfolk + counts.outsider;
    const evil = counts.minion + counts.demon;
    const team = (name, min, max) => {
      ranges[name].min = Math.min(ranges[name].min, min);
      ranges[name].max = Math.max(ranges[name].max, max);
    };
    if (anyOutsider) {
      team("townsfolk", 0, good);
      team("outsider", 0, good);
    } else {
      team("townsfolk", counts.townsfolk, counts.townsfolk);
      team("outsider", counts.outsider, counts.outsider);
    }
    if (anyEvil) {
      team("minion", 0, players - 1);
      team("demon", 1, players);
      team("townsfolk", 0, good);
      team("outsider", 0, good);
    } else {
      team("minion", counts.minion, counts.minion);
      team("demon", counts.demon, counts.demon);
      if (evil === 0) {
        team("minion", 0, 0);
      }
    }
  });
  return ranges;
};

/**
 * Check a selection of characters against the setup rules.
 * @param players number of players without travelers
 * @param selected array of selected roles (duplicates allowed)
 * @returns {{isValid: boolean, problems: string[]}}
 */
export const validateSetup = (players, selected) => {
  const problems = [];
  const ids = selected.map(role => role.id);
  const actual = {};
  TEAMS.forEach(
    team => (actual[team] = selected.filter(r => r.team === team).length)
  );
  if (selected.length !== players) {
    problems.push(
      t("{count} characters are selected for {players} players.", {
        count: selected.length,
        players
      })
    );
  }
  const isValid = combinations(ids).some(options => {
    const { counts, anyOutsider, anyEvil } = applyOptions(players, options);
    const goodOk = anyOutsider
      ? actual.townsfolk + actual.outsider ===
        counts.townsfolk + counts.outsider
      : actual.townsfolk === counts.townsfolk &&
        actual.outsider === counts.outsider;
    if (anyEvil) {
      // Legion: any split, as long as there is a Demon
      return actual.demon >= 1;
    }
    const evilOk =
      actual.minion === counts.minion && actual.demon === counts.demon;
    return goodOk && evilOk;
  });
  if (!isValid) {
    problems.push(
      t("The number of characters per team doesn't match the setup rules.")
    );
  }
  Object.entries(REQUIRES).forEach(([id, required]) => {
    if (ids.includes(id) && !ids.includes(required)) {
      problems.push(
        t("The {role} needs the {required} in play.", {
          role: nameOf(selected, id),
          required: capitalize(required)
        })
      );
    }
  });
  return { isValid: !problems.length, problems };
};

const capitalize = id => id.charAt(0).toUpperCase() + id.slice(1);
const nameOf = (roles, id) =>
  (roles.find(role => role.id === id) || {}).name || capitalize(id);

const pick = (pool, count) => {
  const shuffled = pool
    .map(role => [Math.random(), role])
    .sort((a, b) => a[0] - b[0])
    .map(([, role]) => role);
  return shuffled.slice(0, count);
};

/**
 * Draw a random, valid set of characters from the script.
 * Setup characters are taken into account: e.g. drawing the Baron adds two
 * Outsiders, and drawing the Huntsman adds the Damsel.
 * @param players number of players without travelers
 * @param roles array of roles on the script
 * @returns {Array} the drawn roles
 */
export const randomSetup = (players, roles) => {
  const byTeam = team =>
    roles.filter(role => role.team === team && !NOT_RANDOM.includes(role.id));
  let fallback = [];
  for (let attempt = 0; attempt < 200; attempt++) {
    const base = baseComposition(players);
    const evil = [
      ...pick(byTeam("demon"), base.demon),
      ...pick(byTeam("minion"), base.minion)
    ];
    // choose one option for every setup character drawn so far
    const evilOptions = evil
      .filter(role => MODIFIERS[role.id])
      .map(role => {
        const options = MODIFIERS[role.id];
        return options[Math.floor(Math.random() * options.length)];
      });
    const { counts } = applyOptions(players, evilOptions);
    // redraw the evil team if a modifier changed the evil counts
    const extraMinions = counts.minion - base.minion;
    if (extraMinions > 0) {
      evil.push(
        ...pick(
          byTeam("minion").filter(role => !evil.includes(role)),
          extraMinions
        )
      );
    }
    if (counts.demon < base.demon) {
      // e.g. Lil' Monsta: its token isn't handed out
      const demons = evil.filter(role => role.team === "demon");
      demons.slice(counts.demon).forEach(role => {
        evil.splice(evil.indexOf(role), 1);
      });
    }
    let outsiders = counts.outsider;
    const good = [];
    const required = [];
    const townsfolk = byTeam("townsfolk");
    // townsfolk that change the outsider count (e.g. Balloonist)
    const drawnTownsfolk = pick(townsfolk, counts.townsfolk);
    drawnTownsfolk.forEach(role => {
      if (MODIFIERS[role.id]) {
        const options = MODIFIERS[role.id];
        const option = options[Math.floor(Math.random() * options.length)];
        if (typeof option.outsider === "number") {
          outsiders += option.outsider;
        }
      }
      if (REQUIRES[role.id]) required.push(REQUIRES[role.id]);
    });
    const outsiderPool = byTeam("outsider");
    outsiders = Math.max(0, Math.min(outsiders, outsiderPool.length));
    const totalGood = players - evil.length;
    const drawnOutsiders = pick(outsiderPool, outsiders);
    drawnOutsiders.forEach(role => {
      if (REQUIRES[role.id]) required.push(REQUIRES[role.id]);
    });
    good.push(...drawnOutsiders);
    good.push(...drawnTownsfolk.slice(0, Math.max(totalGood - outsiders, 0)));
    // add required characters in place of a random one of the same team
    required.forEach(id => {
      const role = roles.find(r => r.id === id);
      if (!role || good.includes(role)) return;
      const sameTeam = good.filter(
        r => r.team === role.team && !Object.values(REQUIRES).includes(r.id)
      );
      if (sameTeam.length) {
        good.splice(good.indexOf(sameTeam[0]), 1, role);
      }
    });
    const selection = [...evil, ...good];
    fallback = selection;
    if (validateSetup(players, selection).isValid) {
      return selection;
    }
  }
  return fallback;
};
