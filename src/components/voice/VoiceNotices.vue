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
          <strong>{{ nameOf(invite.from) }}</strong> wants to talk privately
        </span>
        <button class="accept" @click="$store.$voice.acceptInvite(invite.from)">
          Accept
        </button>
        <button @click="$store.$voice.declineInvite(invite.from)">
          Decline
        </button>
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
    ...mapGetters("voice", ["nameOf"])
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
