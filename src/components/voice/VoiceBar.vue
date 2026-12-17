<template>
  <div id="voice-bar" v-if="session.sessionId">
    <!-- Storyteller -->
    <div
      class="storyteller"
      :class="{ speaking: voice.speaking.host, 'has-video': !!stStream }"
      :title="isHost ? 'You (Storyteller)' : 'Storyteller'"
      v-if="voice.isJoined"
    >
      <VideoFeed v-if="stStream" :stream="stStream" :mirrored="isHost" />
      <font-awesome-icon v-else icon="book-open" />
      <span class="label">{{ $t("Storyteller") }}</span>
    </div>

    <div class="bar">
      <div class="status" v-if="statusText">
        <span :style="{ color: roomColor }">{{ statusText }}</span>
        <button
          v-if="myRoom"
          class="leave-room"
          @click="$store.$voice.leaveConversation()"
          :title="$t('Go back to the town square')"
        >
          <font-awesome-icon icon="door-open" /> {{ $t("Leave") }}
        </button>
      </div>

      <div class="buttons">
        <template v-if="!voice.isJoined">
          <button
            class="join"
            @click="join"
            :disabled="voice.isJoining"
            :title="$t('Join voice chat')"
          >
            <font-awesome-icon icon="headphones" />
            {{ voice.isJoining ? $t("Connecting…") : $t("Join voice") }}
          </button>
        </template>
        <template v-else>
          <button
            :class="{ off: !voice.isMicOn, active: isTransmitting }"
            @click="toggleMic"
            :disabled="!canSpeak"
            :title="
              canSpeak
                ? voice.isMicOn
                  ? 'Mute microphone [M]'
                  : 'Unmute microphone [M]'
                : 'You can only listen'
            "
          >
            <font-awesome-icon
              :icon="
                voice.isMicOn && canSpeak ? 'microphone' : 'microphone-slash'
              "
            />
          </button>
          <button
            v-if="voice.isPushToTalk && voice.isMicOn && canSpeak"
            class="ptt"
            :class="{ active: voice.isTalking }"
            @pointerdown.prevent="setTalking(true)"
            @pointerup="setTalking(false)"
            @pointerleave="setTalking(false)"
            :title="$t('Hold to talk (or hold the space bar)')"
          >
            {{ $t("Talk") }}
          </button>
          <button
            :class="{ off: !voice.isCamOn }"
            @click="toggleCam"
            :disabled="!canUseCamera"
            :title="
              canUseCamera
                ? voice.isCamOn
                  ? 'Turn camera off'
                  : 'Turn camera on'
                : 'Claim a seat to use your camera'
            "
          >
            <font-awesome-icon
              :icon="voice.isCamOn ? 'video' : 'video-slash'"
            />
          </button>
          <button
            :class="{ off: voice.isDeafened }"
            @click="$store.commit('voice/setDeafened', !voice.isDeafened)"
            :title="voice.isDeafened ? 'Unmute everyone' : 'Mute everyone'"
          >
            <font-awesome-icon
              :icon="voice.isDeafened ? 'volume-mute' : 'volume-up'"
            />
          </button>
          <button
            @click="$store.commit('toggleModal', 'voiceSettings')"
            :title="$t('Voice & video settings')"
          >
            <font-awesome-icon icon="sliders-h" />
          </button>
          <button
            class="hangup"
            @click="$store.$voice.leave()"
            :title="$t('Leave voice chat')"
          >
            <font-awesome-icon icon="phone-slash" />
          </button>
        </template>
        <button
          :class="{ active: voice.isChatOpen }"
          @click="$store.commit('voice/toggleChat')"
          :title="$t('Chat [T]')"
        >
          <font-awesome-icon icon="comments" />
          <span class="badge" v-if="unreadTotal && !voice.isChatOpen">
            {{ unreadTotal }}
          </span>
        </button>
      </div>

      <div class="hint error" v-if="voice.error">{{ voice.error }}</div>
      <button
        class="enable-audio"
        v-if="voice.needsInteraction"
        @click="$store.$voice.resumeAudio()"
      >
        <font-awesome-icon icon="volume-up" /> {{ $t("Click to enable audio") }}
      </button>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import VideoFeed from "./VideoFeed";
import { HOST, roomColor } from "../../store/comms";

const isTyping = target =>
  !!target &&
  (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
    target.isContentEditable);

export default {
  components: { VideoFeed },
  computed: {
    ...mapState(["session", "voice", "grimoire"]),
    ...mapGetters("voice", [
      "myId",
      "rules",
      "myRoom",
      "nameOf",
      "isTransmitting",
      "unreadTotal"
    ]),
    isHost() {
      return this.myId === HOST;
    },
    canSpeak() {
      return this.rules.canSpeak(this.myId);
    },
    canUseCamera() {
      return this.rules.isSeated(this.myId);
    },
    stStream() {
      return this.voice.videoStreams[HOST] || null;
    },
    roomColor() {
      return roomColor(this.myRoom);
    },
    statusText() {
      if (this.myRoom) {
        const others = this.myRoom.members
          .filter(id => id !== this.myId)
          .map(id => this.nameOf(id));
        return this.$t("Private conversation with {names}", {
          names: others.join(", ")
        });
      }
      if (!this.voice.isJoined) return "";
      if (this.rules.isMuted(this.myId)) {
        return "The Storyteller muted you";
      }
      if (!this.canSpeak) return "Spectating: you can listen";
      if (this.grimoire.isNight && !this.isHost) {
        return "Night: only the Storyteller can hear you";
      }
      return "";
    }
  },
  mounted() {
    window.addEventListener("keydown", this.keydown);
    window.addEventListener("keyup", this.keyup);
    window.addEventListener("blur", this.release);
  },
  beforeUnmount() {
    window.removeEventListener("keydown", this.keydown);
    window.removeEventListener("keyup", this.keyup);
    window.removeEventListener("blur", this.release);
  },
  methods: {
    join() {
      this.$store.$voice.join();
    },
    toggleMic() {
      this.$store.$voice.setMicrophone(!this.voice.isMicOn);
    },
    toggleCam() {
      this.$store.$voice.setCamera(!this.voice.isCamOn);
    },
    setTalking(isTalking) {
      if (this.voice.isTalking !== isTalking) {
        this.$store.commit("voice/setTalking", isTalking);
      }
    },
    release() {
      this.setTalking(false);
    },
    // push to talk with the space bar
    keydown(event) {
      if (event.key !== " " || !this.voice.isPushToTalk) return;
      if (!this.voice.isJoined || isTyping(event.target)) return;
      event.preventDefault();
      if (!event.repeat) this.setTalking(true);
    },
    keyup(event) {
      if (event.key !== " " || !this.voice.isPushToTalk) return;
      if (isTyping(event.target)) return;
      event.preventDefault();
      this.setTalking(false);
    }
  }
};
</script>

<style lang="scss">
@use "../../vars.scss" as *;

#voice-bar {
  position: absolute;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 60;
  display: flex;
  align-items: flex-end;
  gap: 10px;
  pointer-events: none;

  > * {
    pointer-events: auto;
  }

  .storyteller {
    width: 70px;
    height: 70px;
    border-radius: 50%;
    border: 3px solid black;
    background: rgba(0, 0, 0, 0.6);
    overflow: visible;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 28px;
    box-shadow: 0 0 10px black;
    transition: box-shadow 150ms;

    .video-feed {
      border-radius: 50%;
      position: absolute;
      top: 0;
      left: 0;
    }

    .label {
      position: absolute;
      bottom: -14px;
      font-size: 11px;
      background: rgba(0, 0, 0, 0.7);
      padding: 0 5px;
      border-radius: 6px;
      white-space: nowrap;
    }

    &.speaking {
      box-shadow:
        0 0 0 3px #3ddc84,
        0 0 15px #3ddc84;
    }
  }

  .bar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .status {
    background: rgba(0, 0, 0, 0.7);
    border-radius: 10px;
    padding: 2px 10px;
    font-size: 80%;
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }

  .hint {
    font-size: 75%;
    background: rgba(0, 0, 0, 0.7);
    border-radius: 8px;
    padding: 1px 8px;
    &.error {
      color: #ff8080;
    }
  }

  .buttons {
    display: flex;
    gap: 4px;
    background: rgba(0, 0, 0, 0.6);
    border: 3px solid black;
    border-radius: 25px;
    padding: 4px;
    box-shadow: 0 0 10px black;
  }

  button {
    font: inherit;
    color: white;
    background: linear-gradient(#4e4e4e, #040404);
    border: 0;
    border-radius: 20px;
    min-width: 38px;
    height: 34px;
    padding: 0 10px;
    cursor: pointer;
    white-space: nowrap;

    &:hover:not(:disabled) {
      color: red;
    }
    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    &.off {
      background: linear-gradient(#ad0000, #420000);
    }
    &.active {
      box-shadow: 0 0 0 2px #3ddc84 inset;
    }
    &.join,
    &.ptt.active {
      background: linear-gradient(#0f8a4a, #04401f);
    }
    &.hangup {
      background: linear-gradient(#7a1a1a, #2a0505);
    }
    &.leave-room,
    &.enable-audio {
      height: 24px;
      font-size: 90%;
    }
    &.enable-audio {
      background: linear-gradient(#0031ad, #001142);
    }
  }

  .badge {
    position: absolute;
    top: -4px;
    right: -4px;
    background: $demon;
    border-radius: 10px;
    font-size: 11px;
    line-height: 16px;
    min-width: 16px;
    padding: 0 3px;
  }
}
</style>
