<template>
  <div id="voice-notices" v-if="session.sessionId">
    <transition-group name="notice">
      <div
        class="notice invite"
        v-for="invite in voice.invites"
        :key="invite.id"
      >
        <font-awesome-icon icon="user-secret" />
        <span>
          <strong>{{ nameOf(invite.from) }}</strong>
          {{ $t("wants to talk privately") }}
        </span>
        <button class="accept" @click="$store.$voice.acceptInvite(invite.from)">
          {{ $t("Accept") }}
        </button>
        <button @click="$store.$voice.declineInvite(invite.from)">
          {{ $t("Decline") }}
        </button>
      </div>
      <div
        class="notice invite ready-check"
        v-if="
          session.isSpectator &&
          session.readyCheck &&
          !session.isReady &&
          isSeated
        "
        key="ready-check"
      >
        <font-awesome-icon icon="check" />
        <span>{{ $t("The Storyteller asks if you're ready.") }}</span>
        <button
          class="accept"
          @click="
            $store.commit('session/setReady', { id: session.readyCheck.id })
          "
        >
          {{ $t("I'm ready") }}
        </button>
      </div>
      <div
        class="notice invite nomination"
        v-for="request in nominationRequests"
        :key="'nomination' + request.id"
      >
        <font-awesome-icon icon="hand-point-right" />
        <span>
          <strong>{{ request.nominatorName }}</strong>
          {{ request.isExile ? $t("calls for the exile of") : "nominates" }}
          <strong>{{ request.nomineeName }}</strong>
          <small v-if="request.warning"><br />{{ request.warning }}</small>
        </span>
        <button
          class="accept"
          :disabled="!!session.nomination"
          @click="acceptNomination(request)"
        >
          {{ $t("Start") }}
        </button>
        <button @click="declineNomination(request)">{{ $t("Decline") }}</button>
      </div>
      <div
        class="notice"
        v-for="notice in voice.notices"
        :key="notice.id"
        @click="$store.commit('voice/removeNotice', notice.id)"
      >
        {{ notice.text }}
      </div>
    </transition-group>
  </div>
</template>

<script>
import { mapGetters, mapState } from "vuex";

const NOTICE_DURATION = 5000;

export default {
  computed: {
    ...mapState(["session", "voice"]),
    ...mapGetters("voice", ["nameOf"]),
    ...mapGetters("game", ["nominationsToday"]),
    isSeated() {
      return this.$store.state.players.players.some(
        player => player.id && player.id === this.session.playerId
      );
    },
    nominationRequests() {
      if (this.session.isSpectator) return [];
      const { players } = this.$store.state.players;
      const { nominators, nominees } = this.nominationsToday;
      return this.$store.state.game.nominationRequests
        .filter(
          ({ nominator, nominee }) => players[nominator] && players[nominee]
        )
        .map(request => {
          const nominator = players[request.nominator];
          const nominee = players[request.nominee];
          const isExile = nominee.role.team === "traveler";
          let warning = "";
          if (!isExile && nominators.includes(nominator.name)) {
            warning = this.$t("{name} already nominated today.", {
              name: nominator.name
            });
          } else if (!isExile && nominees.includes(nominee.name)) {
            warning = this.$t("{name} was already nominated today.", {
              name: nominee.name
            });
          } else if (!isExile && nominator.isDead) {
            warning = this.$t("{name} is dead.", { name: nominator.name });
          }
          return {
            ...request,
            isExile,
            warning,
            nominatorName: nominator.name,
            nomineeName: nominee.name,
            playerId: nominator.id
          };
        });
    }
  },
  methods: {
    acceptNomination(request) {
      if (this.session.nomination) return;
      this.$store.commit("session/nomination", {
        nomination: [request.nominator, request.nominee]
      });
      this.$store.$session.replyNomination(request.playerId, true);
      this.$store.commit("game/removeNominationRequest", request.id);
    },
    declineNomination(request) {
      this.$store.$session.replyNomination(request.playerId, false);
      this.$store.commit("game/removeNominationRequest", request.id);
    }
  },
  watch: {
    "voice.notices"(notices, previous = []) {
      notices
        .filter(notice => !previous.includes(notice))
        .forEach(({ id }) =>
          setTimeout(
            () => this.$store.commit("voice/removeNotice", id),
            NOTICE_DURATION
          )
        );
    }
  }
};
</script>

<style lang="scss">
#voice-notices {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;

  .notice {
    pointer-events: auto;
    background: rgba(0, 0, 0, 0.85);
    border: 3px solid black;
    border-radius: 10px;
    box-shadow: 0 0 10px black;
    padding: 4px 12px;
    font-size: 85%;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;

    &.invite {
      cursor: default;
      border-color: #e7a33e;
    }

    button {
      font: inherit;
      color: white;
      border: 0;
      border-radius: 8px;
      padding: 2px 10px;
      cursor: pointer;
      background: linear-gradient(#4e4e4e, #040404);
      &.accept {
        background: linear-gradient(#0f8a4a, #04401f);
      }
      &:hover {
        color: red;
      }
    }
  }
}

.notice-enter-active,
.notice-leave-active {
  transition: all 250ms;
}
.notice-enter-from,
.notice-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
