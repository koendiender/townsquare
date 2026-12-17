<template>
  <div id="controls">
    <span
      class="nomlog-summary"
      v-show="session.voteHistory.length && session.sessionId"
      @click="toggleModal('voteHistory')"
      :title="
        $t(
          session.voteHistory.length == 1
            ? '{count} recent nomination'
            : '{count} recent nominations',
          { count: session.voteHistory.length }
        )
      "
    >
      <font-awesome-icon icon="book-dead" />
      {{ session.voteHistory.length }}
    </span>
    <span
      class="session"
      :class="{
        spectator: session.isSpectator,
        reconnecting: session.isReconnecting
      }"
      v-if="session.sessionId"
      @click="leaveSession"
      :title="
        $t('{count} other players in this session', {
          count: session.playerCount
        }) + (session.ping ? ' (' + session.ping + 'ms)' : '')
      "
    >
      <font-awesome-icon icon="broadcast-tower" />
      {{ session.playerCount }}
    </span>
    <div class="menu" :class="{ open: grimoire.isMenuOpen }">
      <font-awesome-icon icon="cog" @click="toggleMenu" />
      <ul>
        <li class="tabs" :class="tab">
          <font-awesome-icon icon="book-open" @click="tab = 'grimoire'" />
          <font-awesome-icon icon="scroll" @click="tab = 'game'" />
          <font-awesome-icon icon="broadcast-tower" @click="tab = 'session'" />
          <font-awesome-icon
            icon="users"
            v-if="!session.isSpectator"
            @click="tab = 'players'"
          />
          <font-awesome-icon icon="theater-masks" @click="tab = 'characters'" />
          <font-awesome-icon icon="question" @click="tab = 'help'" />
        </li>

        <template v-if="tab === 'grimoire'">
          <!-- Grimoire -->
          <li class="headline">{{ $t("Grimoire") }}</li>
          <li @click="toggleGrimoire" v-if="players.length">
            <template v-if="!grimoire.isPublic">{{ $t("Hide") }}</template>
            <template v-if="grimoire.isPublic">{{ $t("Show") }}</template>
            <em>[G]</em>
          </li>
          <li @click="toggleNight" v-if="!session.isSpectator">
            <template v-if="!grimoire.isNight">{{
              $t("Switch to Night")
            }}</template>
            <template v-if="grimoire.isNight">{{
              $t("Switch to Day")
            }}</template>
            <em>[S]</em>
          </li>
          <li @click="toggleNightOrder" v-if="players.length">
            {{ $t("Night order") }}
            <em>
              <font-awesome-icon
                :icon="[
                  'fas',
                  grimoire.isNightOrder ? 'check-square' : 'square'
                ]"
              />
            </em>
          </li>
          <li v-if="players.length">
            {{ $t("Zoom") }}
            <em>
              <font-awesome-icon
                @click="setZoom(grimoire.zoom - 1)"
                icon="search-minus"
              />
              {{ Math.round(100 + grimoire.zoom * 10) }}%
              <font-awesome-icon
                @click="setZoom(grimoire.zoom + 1)"
                icon="search-plus"
              />
            </em>
          </li>
          <li @click="setBackground">
            {{ $t("Background image") }}
            <em><font-awesome-icon icon="image" /></em>
          </li>
          <li v-if="!edition.isOfficial" @click="imageOptIn">
            <small>{{ $t("Show Custom Images") }}</small>
            <em
              ><font-awesome-icon
                :icon="[
                  'fas',
                  grimoire.isImageOptIn ? 'check-square' : 'square'
                ]"
            /></em>
          </li>
          <li @click="toggleStatic">
            {{ $t("Disable Animations") }}
            <em
              ><font-awesome-icon
                :icon="['fas', grimoire.isStatic ? 'check-square' : 'square']"
            /></em>
          </li>
          <li @click="toggleMuted">
            {{ $t("Mute Sounds") }}
            <em
              ><font-awesome-icon
                :icon="['fas', grimoire.isMuted ? 'volume-mute' : 'volume-up']"
            /></em>
          </li>
        </template>

        <template v-if="tab === 'game'">
          <!-- Game -->
          <li class="headline">Game · {{ phaseName }}</li>
          <li @click="toggleModal('gameLog')">
            {{ $t("Game log") }}
            <em>[L]</em>
          </li>
          <li
            v-if="!session.isSpectator && players.length"
            @click="$store.commit('game/toggleNightHelper')"
          >
            {{ $t("Night helper") }}
            <em><font-awesome-icon icon="cloud-moon" /></em>
          </li>
          <li
            v-if="!session.isSpectator && players.length"
            @click="toggleModal('infoCard')"
          >
            {{ $t("Show info to a player") }}
            <em><font-awesome-icon icon="eye" /></em>
          </li>
          <li v-if="!session.isSpectator" @click="toggleModal('timer')">
            {{ $t("Start a timer") }}
            <em><font-awesome-icon icon="hourglass-half" /></em>
          </li>
          <li
            v-if="!session.isSpectator && players.length"
            @click="toggleModal('endGame')"
          >
            {{ $t("End the game") }}
            <em><font-awesome-icon icon="flag-checkered" /></em>
          </li>
          <li @click="toggleModal('notes')">
            {{ $t("My notes") }}
            <em><font-awesome-icon icon="pen" /></em>
          </li>
          <li @click="toggleModal('profile')">
            {{ $t("My profile") }}
            <em><font-awesome-icon icon="user" /></em>
          </li>
          <li @click="toggleModal('history')">
            {{ $t("Game history") }}
            <em><font-awesome-icon icon="clock-rotate-left" /></em>
          </li>
          <li v-if="!session.isSpectator" @click="newGame">
            {{ $t("New game") }}
            <em><font-awesome-icon icon="redo-alt" /></em>
          </li>
        </template>

        <template v-if="tab === 'session'">
          <!-- Session -->
          <li class="headline" v-if="session.sessionId">
            {{ session.isSpectator ? $t("Playing") : $t("Hosting") }}
          </li>
          <li class="headline" v-else>{{ $t("Live Session") }}</li>
          <template v-if="!session.sessionId">
            <li @click="hostSession">
              {{ $t("Host (Storyteller)") }}<em>[H]</em>
            </li>
            <li @click="joinSession">{{ $t("Join (Player)") }}<em>[J]</em></li>
            <li @click="toggleModal('publicGames')">
              {{ $t("Browse public games") }}
              <em><font-awesome-icon icon="globe" /></em>
            </li>
          </template>
          <template v-else>
            <li v-if="session.ping">
              Delay to {{ session.isSpectator ? "host" : "players" }}
              <em>{{ session.ping }}ms</em>
            </li>
            <li @click="copySessionUrl">
              {{ $t("Copy player link") }}
              <em><font-awesome-icon icon="copy" /></em>
            </li>
            <li v-if="!session.isSpectator" @click="distributeRoles">
              {{ $t("Send Characters") }}
              <em><font-awesome-icon icon="theater-masks" /></em>
            </li>
            <template v-if="!session.isSpectator">
              <li @click="togglePublic">
                {{ $t("List in public games") }}
                <em>
                  <font-awesome-icon
                    :icon="[
                      'fas',
                      session.isPublic ? 'check-square' : 'square'
                    ]"
                  />
                </em>
              </li>
              <li @click="toggleModal('participants')">
                {{ $t("Participants") }}
                <em>{{ session.participants.length }}</em>
              </li>
              <li @click="toggleReadyCheck">
                {{
                  session.readyCheck ? $t("End ready check") : $t("Ready check")
                }}
                <em v-if="session.readyCheck">
                  {{ session.readyCheck.readyIds.length }} /
                  {{ session.participants.length }}
                </em>
                <em v-else><font-awesome-icon icon="check" /></em>
              </li>
            </template>
            <li v-if="session.isCoStoryteller" class="co-st">
              <small>{{ $t("You are a co-Storyteller") }}</small>
              <em><font-awesome-icon icon="book-open" /></em>
            </li>
            <li
              v-if="session.voteHistory.length || !session.isSpectator"
              @click="toggleModal('voteHistory')"
            >
              {{ $t("Vote history") }}<em>[V]</em>
            </li>
            <li class="headline">{{ $t("Voice & Chat") }}</li>
            <li v-if="!voice.isJoined" @click="$store.$voice.join()">
              {{ $t("Join voice") }}
              <em><font-awesome-icon icon="headphones" /></em>
            </li>
            <li v-else @click="$store.$voice.leave()">
              {{ $t("Leave voice") }}
              <em><font-awesome-icon icon="phone-slash" /></em>
            </li>
            <li @click="toggleModal('voiceSettings')">
              {{ $t("Voice & video settings") }}
              <em><font-awesome-icon icon="sliders-h" /></em>
            </li>
            <li @click="$store.commit('voice/toggleChat')">
              {{ $t("Chat") }}<em>[T]</em>
            </li>
            <template v-if="!session.isSpectator">
              <li @click="toggleComms('isWhisperAllowed')">
                {{ $t("Private conversations") }}
                <em>
                  <font-awesome-icon
                    :icon="[
                      'fas',
                      voice.comms.isWhisperAllowed ? 'check-square' : 'square'
                    ]"
                  />
                </em>
              </li>
              <li @click="toggleComms('isSpectatorVoice')">
                {{ $t("Spectators can talk") }}
                <em>
                  <font-awesome-icon
                    :icon="[
                      'fas',
                      voice.comms.isSpectatorVoice ? 'check-square' : 'square'
                    ]"
                  />
                </em>
              </li>
              <li @click="toggleMuteAll">
                {{
                  isEveryoneMuted
                    ? $t("Unmute all players")
                    : $t("Mute all players")
                }}
                <em>
                  <font-awesome-icon
                    :icon="isEveryoneMuted ? 'microphone' : 'microphone-slash'"
                  />
                </em>
              </li>
              <li
                v-if="voice.comms.rooms.length"
                @click="$store.$voice.closeAllConversations()"
              >
                {{ $t("Call everyone to town") }}
                <em><font-awesome-icon icon="door-open" /></em>
              </li>
            </template>
            <li @click="leaveSession">
              {{ $t("Leave Session") }}
              <em>{{ session.sessionId }}</em>
            </li>
          </template>
        </template>

        <template v-if="tab === 'players' && !session.isSpectator">
          <!-- Users -->
          <li class="headline">{{ $t("Players") }}</li>
          <li @click="addPlayer" v-if="players.length < 20">
            {{ $t("Add") }}<em>[A]</em>
          </li>
          <li @click="randomizeSeatings" v-if="players.length > 2">
            {{ $t("Randomize") }}
            <em><font-awesome-icon icon="dice" /></em>
          </li>
          <li @click="clearPlayers" v-if="players.length">
            {{ $t("Remove all") }}
            <em><font-awesome-icon icon="trash-alt" /></em>
          </li>
        </template>

        <template v-if="tab === 'characters'">
          <!-- Characters -->
          <li class="headline">{{ $t("Characters") }}</li>
          <li v-if="!session.isSpectator" @click="toggleModal('edition')">
            {{ $t("Select Edition") }}
            <em>[E]</em>
          </li>
          <li
            @click="toggleModal('roles')"
            v-if="!session.isSpectator && players.length > 4"
          >
            {{ $t("Choose & Assign") }}
            <em>[C]</em>
          </li>
          <li v-if="!session.isSpectator" @click="toggleModal('fabled')">
            {{ $t("Add Fabled") }}
            <em><font-awesome-icon icon="dragon" /></em>
          </li>
          <li @click="clearRoles" v-if="players.length">
            {{ $t("Remove all") }}
            <em><font-awesome-icon icon="trash-alt" /></em>
          </li>
        </template>

        <template v-if="tab === 'help'">
          <!-- Help -->
          <li class="headline">{{ $t("Help") }}</li>
          <li @click="toggleModal('reference')">
            {{ $t("Reference Sheet") }}
            <em>[R]</em>
          </li>
          <li @click="toggleModal('nightOrder')">
            {{ $t("Night Order Sheet") }}
            <em>[N]</em>
          </li>
          <li @click="toggleModal('gameState')">
            {{ $t("Game State JSON") }}
            <em><font-awesome-icon icon="file-code" /></em>
          </li>
          <li>
            <a href="https://discord.gg/Gd7ybwWbFk" target="_blank">
              {{ $t("Join Discord") }}
            </a>
            <em>
              <a href="https://discord.gg/Gd7ybwWbFk" target="_blank">
                <font-awesome-icon :icon="['fab', 'discord']" />
              </a>
            </em>
          </li>
          <li>
            <a href="https://github.com/bra1n/townsquare" target="_blank">
              {{ $t("Source code") }}
            </a>
            <em>
              <a href="https://github.com/bra1n/townsquare" target="_blank">
                <font-awesome-icon :icon="['fab', 'github']" />
              </a>
            </em>
          </li>
        </template>
      </ul>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapMutations, mapState } from "vuex";

export default {
  computed: {
    ...mapState(["grimoire", "session", "edition", "voice"]),
    ...mapState("players", ["players"]),
    ...mapGetters("game", ["phaseName"]),
    seatedIds() {
      return this.players.filter(({ id }) => id).map(({ id }) => id);
    },
    isEveryoneMuted() {
      const { mutedIds } = this.voice.comms;
      return (
        this.seatedIds.length > 0 &&
        this.seatedIds.every(id => mutedIds.includes(id))
      );
    }
  },
  data() {
    return {
      tab: "grimoire"
    };
  },
  methods: {
    toggleComms(key) {
      if (this.session.isSpectator) return;
      this.$store.commit("voice/updateComms", {
        [key]: !this.voice.comms[key]
      });
    },
    toggleMuteAll() {
      if (this.session.isSpectator) return;
      this.$store.commit("voice/updateComms", {
        mutedIds: this.isEveryoneMuted ? [] : [...this.seatedIds]
      });
    },
    setBackground() {
      const background = prompt(this.$t("Enter custom background URL"));
      if (background || background === "") {
        this.$store.commit("setBackground", background);
      }
    },
    hostSession() {
      if (this.session.sessionId) return;
      const sessionId = prompt(
        this.$t(this.$t("Enter a channel number / name for your session")),
        Math.round(Math.random() * 10000)
      );
      if (sessionId) {
        this.$store.commit("session/clearVoteHistory");
        this.$store.commit("session/setSpectator", false);
        this.$store.commit("session/setSessionId", sessionId);
        this.copySessionUrl();
      }
    },
    togglePublic() {
      if (this.session.isSpectator) return;
      if (this.session.isPublic) {
        this.$store.commit("session/setPublic", { isPublic: false });
        return;
      }
      const name = prompt(
        this.$t(this.$t("Name of your game in the public list")),
        this.session.publicName ||
          this.$t("{edition} game", {
            edition: this.edition.name || this.$t("Custom")
          })
      );
      if (name) {
        this.$store.commit("session/setPublic", { isPublic: true, name });
      }
    },
    toggleReadyCheck() {
      if (this.session.isSpectator) return;
      this.$store.commit(
        "session/setReadyCheck",
        this.session.readyCheck ? null : { id: Date.now(), readyIds: [] }
      );
    },
    copySessionUrl() {
      const url = window.location.href.split("#")[0];
      const link = url + "#" + this.session.sessionId;
      navigator.clipboard.writeText(link);
    },
    distributeRoles() {
      if (this.session.isSpectator) return;
      const popup = this.$t(
        "Do you want to distribute assigned characters to all SEATED players?"
      );
      if (confirm(popup)) {
        this.$store.commit("session/distributeRoles", true);
        setTimeout(
          (() => {
            this.$store.commit("session/distributeRoles", false);
          }).bind(this),
          2000
        );
      }
    },
    imageOptIn() {
      const popup = this.$t(
        "Are you sure you want to allow custom images? A malicious script file author might track your IP address this way."
      );
      if (this.grimoire.isImageOptIn || confirm(popup)) {
        this.toggleImageOptIn();
      }
    },
    joinSession() {
      if (this.session.sessionId) return this.leaveSession();
      let sessionId = prompt(
        this.$t(
          this.$t(
            "Enter the channel number / name of the session you want to join"
          )
        )
      );
      if (sessionId.match(/^https?:\/\//i)) {
        sessionId = sessionId.split("#").pop();
      }
      if (sessionId) {
        this.$store.commit("session/clearVoteHistory");
        this.$store.commit("session/setSpectator", true);
        this.$store.commit("toggleGrimoire", false);
        this.$store.commit("session/setSessionId", sessionId);
      }
    },
    leaveSession() {
      if (
        confirm(this.$t("Are you sure you want to leave the active live game?"))
      ) {
        this.$store.commit("session/setSpectator", false);
        this.$store.commit("session/setSessionId", "");
      }
    },
    addPlayer() {
      if (this.session.isSpectator) return;
      if (this.players.length >= 20) return;
      const name = prompt(this.$t("Player name"));
      if (name) {
        this.$store.commit("players/add", name);
      }
    },
    randomizeSeatings() {
      if (this.session.isSpectator) return;
      if (confirm(this.$t("Are you sure you want to randomize seatings?"))) {
        this.$store.dispatch("players/randomize");
      }
    },
    clearPlayers() {
      if (this.session.isSpectator) return;
      if (confirm(this.$t("Are you sure you want to remove all players?"))) {
        // abort vote if in progress
        if (this.session.nomination) {
          this.$store.commit("session/nomination");
        }
        this.$store.commit("players/clear");
      }
    },
    clearRoles() {
      if (
        confirm(this.$t("Are you sure you want to remove all player roles?"))
      ) {
        this.$store.dispatch("players/clearRoles");
      }
    },
    newGame() {
      if (this.session.isSpectator) return;
      if (
        confirm(
          this.$t(
            this.$t(
              "Start a new game? The day counter, game log, timer and vote history are cleared. Players and characters stay."
            )
          )
        )
      ) {
        if (this.session.nomination) {
          this.$store.commit("session/nomination");
        }
        this.$store.commit("session/clearVoteHistory");
        this.$store.commit("session/setMarkedPlayer", -1);
        this.$store.commit("toggleNight", false);
        this.$store.commit("game/reset");
      }
    },
    toggleNight() {
      this.$store.commit("toggleNight");
      if (this.grimoire.isNight) {
        this.$store.commit("session/setMarkedPlayer", -1);
      }
    },
    ...mapMutations([
      "toggleGrimoire",
      "toggleMenu",
      "toggleImageOptIn",
      "toggleMuted",
      "toggleNightOrder",
      "toggleStatic",
      "setZoom",
      "toggleModal"
    ])
  }
};
</script>

<style scoped lang="scss">
@use "../vars.scss" as *;

// success animation
@keyframes greenToWhite {
  from {
    color: green;
  }
  to {
    color: white;
  }
}

// Controls
#controls {
  position: absolute;
  right: 3px;
  top: 3px;
  text-align: right;
  padding-right: 50px;
  z-index: 75;

  svg {
    filter: drop-shadow(0 0 5px rgba(0, 0, 0, 1));
    &.success {
      animation: greenToWhite 1s normal forwards;
      animation-iteration-count: 1;
    }
  }

  > span {
    display: inline-block;
    cursor: pointer;
    z-index: 5;
    margin-top: 7px;
    margin-left: 10px;
  }

  span.nomlog-summary {
    color: $townsfolk;
  }

  span.session {
    color: $demon;
    &.spectator {
      color: $townsfolk;
    }
    &.reconnecting {
      animation: blink 1s infinite;
    }
  }
}

@keyframes blink {
  50% {
    opacity: 0.5;
    color: gray;
  }
}

.menu {
  width: 220px;
  transform-origin: 200px 22px;
  transition: transform 500ms cubic-bezier(0.68, -0.55, 0.27, 1.55);
  transform: rotate(-90deg);
  position: absolute;
  right: 0;
  top: 0;

  &.open {
    transform: rotate(0deg);
  }

  > svg {
    cursor: pointer;
    background: rgba(0, 0, 0, 0.5);
    border: 3px solid black;
    width: 40px;
    height: 50px;
    margin-bottom: -8px;
    border-bottom: 0;
    border-radius: 10px 10px 0 0;
    padding: 5px 5px 15px;
  }

  a {
    color: white;
    text-decoration: none;
    &:hover {
      color: red;
    }
  }

  ul {
    display: flex;
    list-style-type: none;
    padding: 0;
    margin: 0;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 0 10px black;
    border: 3px solid black;
    border-radius: 10px 0 10px 10px;

    li {
      padding: 2px 5px;
      color: white;
      text-align: left;
      background: rgba(0, 0, 0, 0.7);
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 30px;

      &.tabs {
        display: flex;
        padding: 0;
        svg {
          flex-grow: 1;
          flex-shrink: 0;
          height: 35px;
          border-bottom: 3px solid black;
          border-right: 3px solid black;
          padding: 5px 0;
          cursor: pointer;
          transition: color 250ms;
          &:hover {
            color: red;
          }
          &:last-child {
            border-right: 0;
          }
        }
        &.grimoire .fa-book-open,
        &.game .fa-scroll,
        &.players .fa-users,
        &.characters .fa-masks-theater,
        &.session .fa-tower-broadcast,
        &.help .fa-question {
          background: linear-gradient(
            to bottom,
            $townsfolk 0%,
            rgba(0, 0, 0, 0.5) 100%
          );
        }
      }

      &:not(.headline):not(.tabs):hover {
        cursor: pointer;
        color: red;
      }

      em {
        flex-grow: 0;
        font-style: normal;
        margin-left: 10px;
        font-size: 80%;
      }
    }

    .headline {
      font-family: PiratesBay, sans-serif;
      letter-spacing: 1px;
      padding: 0 10px;
      text-align: center;
      justify-content: center;
      background: linear-gradient(
        to right,
        $townsfolk 0%,
        rgba(0, 0, 0, 0.5) 20%,
        rgba(0, 0, 0, 0.5) 80%,
        $demon 100%
      );
    }
  }
}
</style>
