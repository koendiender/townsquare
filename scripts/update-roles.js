#!/usr/bin/env node
/**
 * Update the character data and icons from the official tool-maker resources
 * published by The Pandemonium Institute:
 * https://github.com/ThePandemoniumInstitute/botc-release/tree/main/resources
 * (use of these assets is subject to the Community Created Content Policy).
 *
 * Usage:
 *   git clone --depth 1 https://github.com/ThePandemoniumInstitute/botc-release
 *   node scripts/update-roles.js path/to/botc-release
 *
 * Writes src/roles.json, src/fabled.json, src/jinxes.json, src/nightsheet.json
 * and copies the character icons to src/assets/icons as WebP files.
 */
const fs = require("fs");
const path = require("path");

const source = process.argv[2];
if (!source) {
  console.error("usage: node scripts/update-roles.js <botc-release checkout>");
  process.exit(1);
}
const resources = path.join(source, "resources");
const dataDir = path.join(resources, "data");
const charactersDir = path.join(resources, "characters");
const srcDir = path.join(__dirname, "..", "src");
const iconDir = path.join(srcDir, "assets", "icons");

const readJSON = file => JSON.parse(fs.readFileSync(file, "utf8"));
const writeJSON = (file, data) =>
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");

const roles = readJSON(path.join(dataDir, "roles.json"));
const jinxes = readJSON(path.join(dataDir, "jinxes.json"));
const nightsheet = readJSON(path.join(dataDir, "nightsheet.json"));

/**
 * The official texts mark reminder tokens as *WORD* and the moment to place a
 * reminder token as ":reminder:". This app shows plain text.
 */
const cleanText = (text = "") =>
  text
    .replace(/\s*:reminder:\s*/g, " ")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

// position in the night sheet; 0 means the character doesn't wake
const nightPosition = (list, id) => Math.max(list.indexOf(id), 0);

const convert = role => {
  const team = role.team === "traveller" ? "traveler" : role.team;
  const converted = {
    id: role.id,
    name: role.name,
    edition: ["tb", "bmr", "snv"].includes(role.edition) ? role.edition : "",
    team,
    firstNight: nightPosition(nightsheet.firstNight, role.id),
    firstNightReminder: cleanText(role.firstNightReminder),
    otherNight: nightPosition(nightsheet.otherNight, role.id),
    otherNightReminder: cleanText(role.otherNightReminder),
    reminders: role.reminders || [],
    setup: !!role.setup,
    ability: role.ability,
    flavor: role.flavor || ""
  };
  if (role.remindersGlobal && role.remindersGlobal.length) {
    converted.remindersGlobal = role.remindersGlobal;
  }
  if (role.special && role.special.length) {
    converted.special = role.special;
  }
  return converted;
};

const converted = roles.map(convert);
const isGlobal = ({ team }) => team === "fabled" || team === "loric";
writeJSON(
  path.join(srcDir, "roles.json"),
  converted.filter(role => !isGlobal(role))
);
writeJSON(path.join(srcDir, "fabled.json"), converted.filter(isGlobal));

// jinxes: [{ id, jinx: [{ id, reason }] }]
writeJSON(
  path.join(srcDir, "jinxes.json"),
  jinxes.map(({ id, jinx }) => ({
    id,
    jinx: jinx.map(({ id, reason }) => ({ id, reason }))
  }))
);

// positions of the steps that aren't characters (dusk, minion info, ...)
const steps = list =>
  Object.fromEntries(
    list
      .map((id, index) => [id, index])
      .filter(([id]) => !roles.some(role => role.id === id))
  );
writeJSON(path.join(srcDir, "nightsheet.json"), {
  firstNight: steps(nightsheet.firstNight),
  otherNight: steps(nightsheet.otherNight)
});

// icons: <id>.webp, or the good / evil variant that fits the character
const findIcon = (folder, id, team) => {
  const evil = ["minion", "demon"].includes(team);
  const candidates = [`${id}.webp`, `${id}_${evil ? "e" : "g"}.webp`];
  candidates.push(`${id}_${evil ? "g" : "e"}.webp`);
  for (const candidate of candidates) {
    const file = path.join(folder, candidate);
    if (fs.existsSync(file)) return file;
  }
  return null;
};
const folders = fs
  .readdirSync(charactersDir)
  .map(folder => path.join(charactersDir, folder))
  .filter(folder => fs.statSync(folder).isDirectory());
const missing = [];
converted.forEach(({ id, team }) => {
  const icon = folders.map(folder => findIcon(folder, id, team)).find(Boolean);
  if (icon) {
    fs.copyFileSync(icon, path.join(iconDir, `${id}.webp`));
  } else {
    missing.push(id);
  }
});
// generic icons for custom characters, see imageAlt in src/store/index.js
const generic = {
  good: "townsfolk_g",
  outsider: "outsider_g",
  minion: "minion_e",
  evil: "demon_e",
  traveler: "traveller",
  fabled: "fabled",
  loric: "loric",
  custom: "custom"
};
Object.entries(generic).forEach(([name, file]) => {
  fs.copyFileSync(
    path.join(charactersDir, "generic", `${file}.webp`),
    path.join(iconDir, `${name}.webp`)
  );
});

console.log(
  `${converted.length} characters, ${jinxes.length} jinx lists` +
    (missing.length ? `, no icon for: ${missing.join(", ")}` : "")
);
