<template>
  <transition name="chat-slide">
    <div id="chat" v-if="session.sessionId && voice.isChatOpen">
      <div class="header">
        <select
          :value="voice.chatTarget"
          @change="setTarget($event.target.value)"
          @keyup.stop
          @keydown.stop
        >
          <option
            v-for="option in conversations"
            :key="option.id"
            :value="option.id"
          >
            {{ option.name
            }}{{
              voice.unread[option.id] ? ` (${voice.unread[option.id]})` : ""
            }}
          </option>
        </select>
        <font-awesome-icon
          icon="times-circle"
          class="close"
          @click="$store.commit('voice/toggleChat', false)"
        />
      </div>
      <ul class="messages" ref="messages">
        <li v-if="!visibleMessages.length" class="empty">
          {{
            voice.chatTarget === "*"
              ? $t("Messages to the whole town.")
              : $t("Private messages with {name}.", {
                  name: nameOf(voice.chatTarget)
                })
          }}
        </li>
        <li
          v-for="message in visibleMessages"
          :key="message.id"
          :class="{
            mine: message.from === myId,
            host: message.from === 'host'
          }"
        >
          <span class="author">{{
            message.from === myId ? $t("You") : nameOf(message.from)
          }}</span>
          <span class="time">{{ formatTime(message.ts) }}</span>
          <div class="text">{{ message.text }}</div>
        </li>
      </ul>
      <form class="compose" @submit.prevent="send">
        <input
          ref="input"
          v-model="text"
          maxlength="500"
          :disabled="!canSend"
          :placeholder="
            canSend ? 'Write a message…' : 'You can\'t write here right now'
          "
          @keyup.stop
          @keydown.stop
        />
        <button type="submit" :disabled="!canSend || !text.trim()">
          <font-awesome-icon icon="paper-plane" />
        </button>
      </form>
    </div>
  </transition>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import { HOST } from "../../store/comms";

export default {
  data() {
    return {
      text: ""
    };
  },
  computed: {
    ...mapState(["session", "voice"]),
    ...mapState("players", ["players"]),
    ...mapGetters("voice", ["myId", "rules", "nameOf"]),
    conversationOf() {
      return message =>
        message.to === "*"
          ? "*"
          : message.from === this.myId
            ? message.to
            : message.from;
    },
    conversations() {
      const ids = new Set(["*"]);
      if (this.myId !== HOST) ids.add(HOST);
      this.players.forEach(({ id }) => {
        if (id && id !== this.myId && this.rules.canMessage(this.myId, id)) {
          ids.add(id);
        }
      });
      // keep conversations that already have messages
      this.voice.messages.forEach(message =>
        ids.add(this.conversationOf(message))
      );
      ids.add(this.voice.chatTarget);
      ids.delete(this.myId);
      return [...ids].map(id => ({ id, name: this.nameOf(id) }));
    },
    visibleMessages() {
      return this.voice.messages.filter(
        message => this.conversationOf(message) === this.voice.chatTarget
      );
    },
    canSend() {
      return this.rules.canMessage(this.myId, this.voice.chatTarget);
    }
  },
  watch: {
    visibleMessages() {
      this.$nextTick(this.scrollDown);
    },
    "voice.isChatOpen"(isOpen) {
      if (isOpen) {
        this.$nextTick(() => {
          this.scrollDown();
          if (this.$refs.input) this.$refs.input.focus();
        });
      }
    }
  },
  methods: {
    setTarget(target) {
      this.$store.commit("voice/setChatTarget", target);
    },
    send() {
      if (this.$store.$voice.sendChat(this.voice.chatTarget, this.text)) {
        this.text = "";
      }
    },
    scrollDown() {
      const list = this.$refs.messages;
      if (list) list.scrollTop = list.scrollHeight;
    },
    formatTime(ts) {
      return new Date(ts).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });
    }
  }
};
</script>

<style lang="scss">
@use "../../vars.scss" as *;

#chat {
  position: absolute;
  right: 10px;
  bottom: 60px;
  width: 320px;
  max-width: calc(100% - 20px);
  height: 50%;
  min-height: 250px;
  z-index: 70;
  display: flex;
  flex-direction: column;
  background: rgba(0, 0, 0, 0.8);
  border: 3px solid black;
  border-radius: 10px;
  box-shadow: 0 0 10px black;
  font-size: 85%;

  .header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.2);

    select {
      flex-grow: 1;
      font: inherit;
      background: #222;
      color: white;
      border: 1px solid #555;
      border-radius: 6px;
      padding: 2px 4px;
    }
    .close {
      cursor: pointer;
      &:hover {
        color: red;
      }
    }
  }

  .messages {
    flex-grow: 1;
    overflow-y: auto;
    padding: 6px 8px;

    li {
      margin-bottom: 6px;
      word-wrap: break-word;
    }
    .empty {
      opacity: 0.6;
      font-style: italic;
    }
    .author {
      font-weight: bold;
      margin-right: 6px;
    }
    .host .author {
      color: $fabled;
    }
    .mine .author {
      color: $outsider;
    }
    .time {
      font-size: 80%;
      opacity: 0.5;
    }
    .text {
      white-space: pre-wrap;
    }
  }

  .compose {
    display: flex;
    gap: 4px;
    padding: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.2);

    input {
      flex-grow: 1;
      font: inherit;
      background: #222;
      color: white;
      border: 1px solid #555;
      border-radius: 6px;
      padding: 4px 6px;
    }
    button {
      font: inherit;
      color: white;
      background: linear-gradient(#0031ad, #001142);
      border: 0;
      border-radius: 6px;
      padding: 0 10px;
      cursor: pointer;
      &:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
  }
}

.chat-slide-enter-active,
.chat-slide-leave-active {
  transition: all 200ms;
}
.chat-slide-enter-from,
.chat-slide-leave-to {
  opacity: 0;
  transform: translateY(20px);
}
</style>
