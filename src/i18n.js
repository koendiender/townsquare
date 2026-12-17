/**
 * Translations of the app's own text. The English text is the key, so
 * anything without a translation shows in English. Character names and
 * abilities are not translated.
 * Use $t("Text with {name}", { name }) in templates and t() in scripts.
 */
import nl from "./locales/nl.json";

export const LANGUAGES = [
  { id: "en", name: "English" },
  { id: "nl", name: "Nederlands" }
];

const messages = { nl };

let language = "en";

/**
 * The language to use: the one chosen in the profile, otherwise the
 * browser's language if there is a translation for it.
 * @param chosen
 * @returns {string}
 */
export const resolveLanguage = chosen => {
  if (chosen && (chosen === "en" || messages[chosen])) return chosen;
  const browser = (navigator.language || "en").substr(0, 2).toLowerCase();
  return messages[browser] ? browser : "en";
};

export const setLanguage = chosen => {
  language = resolveLanguage(chosen);
  document.documentElement.lang = language;
};

export const t = (text, params = {}) => {
  const translated = (messages[language] && messages[language][text]) || text;
  return translated.replace(/\{(\w+)\}/g, (match, key) =>
    params[key] !== undefined ? params[key] : match
  );
};
