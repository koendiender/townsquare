import { createApp } from "vue";
import App from "./App";
import store from "./store";
import { iconUrl, tokenImage } from "./icons";
import { t, setLanguage } from "./i18n";
import { library } from "@fortawesome/fontawesome-svg-core";
import { fas } from "@fortawesome/free-solid-svg-icons";
import { fab } from "@fortawesome/free-brands-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";

const faIcons = [
  "AddressCard",
  "BookDead",
  "BookOpen",
  "BroadcastTower",
  "Chair",
  "Check",
  "CheckSquare",
  "ChevronDown",
  "ChevronLeft",
  "ChevronRight",
  "ChevronUp",
  "Clipboard",
  "ClockRotateLeft",
  "CloudMoon",
  "Cog",
  "Comments",
  "Copy",
  "Dice",
  "DoorOpen",
  "Dragon",
  "Envelope",
  "ExchangeAlt",
  "ExclamationTriangle",
  "Eye",
  "EyeSlash",
  "FileCode",
  "FileUpload",
  "FlagCheckered",
  "Globe",
  "HandPaper",
  "HandPointRight",
  "Headphones",
  "Heartbeat",
  "HourglassHalf",
  "Image",
  "Link",
  "Microphone",
  "MicrophoneSlash",
  "MinusCircle",
  "PaperPlane",
  "Pen",
  "PeopleArrows",
  "PhoneSlash",
  "PlusCircle",
  "Question",
  "Random",
  "RedoAlt",
  "Scroll",
  "SearchMinus",
  "SearchPlus",
  "Skull",
  "SlidersH",
  "Square",
  "StickyNote",
  "Sun",
  "TheaterMasks",
  "Times",
  "TimesCircle",
  "TrashAlt",
  "Undo",
  "User",
  "UserEdit",
  "UserFriends",
  "UserSecret",
  "UserSlash",
  "Users",
  "VenusMars",
  "Video",
  "VideoSlash",
  "VolumeMute",
  "VolumeUp",
  "VoteYea",
  "WindowMaximize",
  "WindowMinimize"
];
const fabIcons = ["Github", "Discord"];
library.add(
  ...faIcons.map(i => fas["fa" + i]),
  ...fabIcons.map(i => fab["fa" + i])
);
const app = createApp(App);
// character icons: $icon(id) and $tokenImage(role or reminder)
app.config.globalProperties.$icon = iconUrl;
app.config.globalProperties.$tokenImage = token =>
  tokenImage(token, store.state.grimoire.isImageOptIn);
// translations: reading the language here makes templates update when it
// changes
setLanguage(store.state.profile.language);
store.watch(
  state => state.profile.language,
  language => setLanguage(language)
);
app.config.globalProperties.$t = (text, params) =>
  store.state.profile.language !== null ? t(text, params) : text;
// installable app: cache the app shell (production builds only)
if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(e => {
      console.warn("service worker registration failed", e);
    });
  });
}
app.use(store).component("font-awesome-icon", FontAwesomeIcon).mount("#mount");
