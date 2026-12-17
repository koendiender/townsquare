<template>
  <div class="game-result">
    <h2 :class="result.winner">
      <font-awesome-icon :icon="result.winner === 'good' ? 'sun' : 'skull'" />
      {{ result.winner === "good" ? $t("Good") : $t("Evil") }} wins!
    </h2>
    <div class="meta">
      {{ result.edition.name }} ·
      {{ $t("{count} players", { count: result.players.length }) }} ·
      {{ result.day ? $t("day {day}", { day: result.day }) : "" }} ·
      {{ new Date(result.endedAt).toLocaleString() }}
    </div>
    <ul class="players">
      <li
        v-for="(player, index) in result.players"
        :key="index"
        :class="[player.role ? player.role.team : '', { dead: player.isDead }]"
      >
        <img v-if="player.role" :src="$tokenImage(player.role)" alt="" />
        <span class="name">{{ player.name }}</span>
        <span class="role">{{ player.role ? player.role.name : "–" }}</span>
        <font-awesome-icon
          v-if="player.isDead"
          icon="skull"
          :title="$t('Dead')"
        />
      </li>
    </ul>
    <div class="extras" v-if="result.bluffs.length || result.fabled.length">
      <div v-if="result.bluffs.length">
        <h4>{{ $t("Demon bluffs") }}</h4>
        <span v-for="role in result.bluffs" :key="role.id" class="chip">
          <img :src="$tokenImage(role)" alt="" />{{ role.name }}
        </span>
      </div>
      <div v-if="result.fabled.length">
        <h4>{{ $t("Fabled & Loric") }}</h4>
        <span v-for="role in result.fabled" :key="role.id" class="chip">
          <img :src="$tokenImage(role)" alt="" />{{ role.name }}
        </span>
      </div>
    </div>
    <details v-if="result.log.length">
      <summary>Game log ({{ result.log.length }})</summary>
      <ol>
        <li v-for="entry in result.log" :key="entry.id">
          <font-awesome-icon :icon="entry.isNight ? 'cloud-moon' : 'sun'" />
          {{ entry.day || "–" }} · {{ entry.text }}
        </li>
      </ol>
    </details>
  </div>
</template>

<script>
export default {
  props: {
    result: {
      type: Object,
      required: true
    }
  }
};
</script>

<style lang="scss" scoped>
@use "../vars.scss" as *;

h2 {
  font-family: PiratesBay, sans-serif;
  text-align: center;
  font-size: 220%;
  margin: 0;
  &.good {
    color: $townsfolk;
    text-shadow: 0 0 15px $townsfolk;
  }
  &.evil {
    color: $demon;
    text-shadow: 0 0 15px $demon;
  }
}
.meta {
  text-align: center;
  opacity: 0.7;
  font-size: 80%;
  margin-bottom: 10px;
}
.players {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
  li {
    display: flex;
    flex-direction: column;
    align-items: center;
    background: rgba(0, 0, 0, 0.5);
    border-radius: 10px;
    padding: 6px;
    position: relative;
    img {
      width: 70px;
      height: 70px;
    }
    .name {
      font-weight: bold;
    }
    .role {
      font-size: 80%;
    }
    svg {
      position: absolute;
      top: 6px;
      right: 8px;
      color: #ff6b6b;
    }
    &.dead img {
      filter: grayscale(0.8);
    }
    &.townsfolk .role {
      color: $townsfolk;
    }
    &.outsider .role {
      color: $outsider;
    }
    &.minion .role {
      color: $minion;
    }
    &.demon .role {
      color: $demon;
    }
    &.traveler .role {
      color: $traveler;
    }
  }
}
.extras {
  display: flex;
  gap: 20px;
  flex-wrap: wrap;
  h4 {
    margin: 5px 0;
    font-size: 80%;
    text-transform: uppercase;
    opacity: 0.8;
  }
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-right: 8px;
  font-size: 85%;
  img {
    width: 28px;
    height: 28px;
  }
}
details {
  margin-top: 10px;
  summary {
    cursor: pointer;
    opacity: 0.8;
  }
  ol {
    list-style: none;
    padding: 0;
    max-height: 30vh;
    overflow-y: auto;
    font-size: 85%;
  }
}
</style>
