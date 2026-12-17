<template>
  <Modal
    class="voice-settings"
    v-if="modals.voiceSettings"
    @close="toggleModal('voiceSettings')"
  >
    <h3>{{ $t("Voice & Video") }}</h3>
    <ul class="settings">
      <li>
        <label for="voice-mic">{{ $t("Microphone") }}</label>
        <select
          id="voice-mic"
          :value="voice.devices.audioInput"
          @change="setDevice('audioInput', $event.target.value)"
          @keyup.stop
        >
          <option value="">{{ $t("Default") }}</option>
          <option
            v-for="device in devices.audioinput"
            :key="device.deviceId"
            :value="device.deviceId"
          >
            {{ device.label || $t("Microphone") }}
          </option>
        </select>
      </li>
      <li v-if="voice.isJoined">
        <label>{{ $t("Level") }}</label>
        <div class="meter">
          <div class="level" :style="{ width: micLevel * 100 + '%' }"></div>
        </div>
      </li>
      <li>
        <label for="voice-cam">{{ $t("Camera") }}</label>
        <select
          id="voice-cam"
          :value="voice.devices.videoInput"
          @change="setDevice('videoInput', $event.target.value)"
          @keyup.stop
        >
          <option value="">{{ $t("Default") }}</option>
          <option
            v-for="device in devices.videoinput"
            :key="device.deviceId"
            :value="device.deviceId"
          >
            {{ device.label || $t("Camera") }}
          </option>
        </select>
      </li>
      <li v-if="canChooseOutput">
        <label for="voice-speaker">{{ $t("Speaker") }}</label>
        <select
          id="voice-speaker"
          :value="voice.devices.audioOutput"
          @change="setDevice('audioOutput', $event.target.value)"
          @keyup.stop
        >
          <option value="">{{ $t("Default") }}</option>
          <option
            v-for="device in devices.audiooutput"
            :key="device.deviceId"
            :value="device.deviceId"
          >
            {{ device.label || $t("Speaker") }}
          </option>
        </select>
      </li>
      <li class="toggle" @click="togglePushToTalk">
        <label
          >{{ $t("Push to talk") }}
          <small>{{ $t("(hold the space bar)") }}</small></label
        >
        <font-awesome-icon
          :icon="['fas', voice.isPushToTalk ? 'check-square' : 'square']"
        />
      </li>
    </ul>
    <p class="hint">
      {{
        $t(
          "Voice and video connect you directly to the other people in this session. Use headphones to avoid echo. Device names show once you have allowed access to your microphone or camera."
        )
      }}
    </p>
  </Modal>
</template>

<script>
import Modal from "./Modal";
import { mapMutations, mapState } from "vuex";

export default {
  components: { Modal },
  data() {
    return {
      devices: { audioinput: [], videoinput: [], audiooutput: [] },
      micLevel: 0,
      meterTimer: null
    };
  },
  computed: {
    ...mapState(["modals", "voice"]),
    canChooseOutput() {
      return (
        typeof HTMLMediaElement !== "undefined" &&
        "setSinkId" in HTMLMediaElement.prototype
      );
    }
  },
  watch: {
    "modals.voiceSettings": {
      immediate: true,
      handler(isOpen) {
        clearInterval(this.meterTimer);
        if (isOpen) {
          this.loadDevices();
          this.meterTimer = setInterval(() => {
            this.micLevel = this.$store.$voice.getMicLevel();
          }, 100);
        }
      }
    }
  },
  beforeUnmount() {
    clearInterval(this.meterTimer);
  },
  methods: {
    async loadDevices() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices)
        return;
      const devices = { audioinput: [], videoinput: [], audiooutput: [] };
      (await navigator.mediaDevices.enumerateDevices()).forEach(device => {
        if (devices[device.kind] && device.deviceId) {
          devices[device.kind].push(device);
        }
      });
      this.devices = devices;
    },
    setDevice(kind, deviceId) {
      this.$store.$voice.setDevice(kind, deviceId);
    },
    togglePushToTalk() {
      this.$store.commit("voice/setPushToTalk", !this.voice.isPushToTalk);
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss">
.voice-settings {
  .modal {
    min-width: 360px;
  }
  .settings {
    margin: 10px 0;
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 15px;
      margin: 8px 0;
      &.toggle {
        cursor: pointer;
        &:hover {
          color: red;
        }
      }
    }
    label {
      white-space: nowrap;
    }
    select {
      font: inherit;
      font-size: 85%;
      background: #222;
      color: white;
      border: 1px solid #555;
      border-radius: 6px;
      padding: 2px 4px;
      max-width: 260px;
    }
  }
  .meter {
    flex-grow: 1;
    max-width: 260px;
    height: 10px;
    background: #222;
    border-radius: 5px;
    overflow: hidden;
    .level {
      height: 100%;
      background: #3ddc84;
      transition: width 100ms;
    }
  }
  .hint {
    font-size: 75%;
    opacity: 0.7;
    max-width: 420px;
  }
}
</style>
