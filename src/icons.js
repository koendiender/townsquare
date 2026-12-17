// all character icons, bundled by webpack
const icons = require.context("./assets/icons", false, /\.webp$/);

/**
 * URL of the bundled icon for a character id (or a generic icon such as
 * "good" or "custom"). Unknown ids fall back to the custom character icon.
 * @param id
 * @returns {string}
 */
export const iconUrl = id => {
  const file = `./${id}.webp`;
  return icons.keys().includes(file) ? icons(file) : icons("./custom.webp");
};

/**
 * URL of the image to show for a role or reminder token: the custom image of
 * homebrew characters if the user opted in, otherwise the bundled icon.
 * @param token role or reminder with image / imageAlt / id / role
 * @param isImageOptIn
 * @returns {string}
 */
export const tokenImage = (token, isImageOptIn) =>
  token.image && isImageOptIn
    ? token.image
    : iconUrl(
        token.imageAlt ||
          (typeof token.role === "string" ? token.role : token.id)
      );
