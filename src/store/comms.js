/**
 * Rules for who can hear, see and message whom in a live session.
 *
 * These functions are shared by the WebRTC engine (which uses them to decide
 * which audio/video tracks to send to each peer) and the UI (which uses them
 * to show indicators). Every participant evaluates the same rules on the same
 * synchronized state, so senders never transmit media to someone who should
 * not receive it, and receivers additionally refuse to play it.
 *
 * Participants are identified by their live session id: "host" for the
 * Storyteller, otherwise the player id of the client (as stored in
 * player.id when the client claimed a seat).
 */

export const HOST = "host";

// how loud the town square is while you are in a private conversation
export const TOWN_VOLUME_IN_ROOM = 0.2;

export const defaultComms = () => ({
  // private conversations: [{ id, members: [participant ids] }]
  rooms: [],
  // whether players may start private conversations among themselves
  isWhisperAllowed: true,
  // whether unseated spectators may talk and chat
  isSpectatorVoice: false,
  // participants muted by the Storyteller
  mutedIds: []
});

/**
 * Build a rules object for the given state.
 * @param comms comms state as synchronized by the Storyteller
 * @param isNight
 * @param seatedIds array or Set of participant ids that claimed a seat
 */
export function createRules(comms, isNight, seatedIds) {
  const seated = seatedIds instanceof Set ? seatedIds : new Set(seatedIds);
  const muted = new Set(comms.mutedIds || []);
  const roomByMember = new Map();
  (comms.rooms || []).forEach(room =>
    room.members.forEach(member => roomByMember.set(member, room))
  );

  const isSeated = id => id === HOST || seated.has(id);
  const roomOf = id => roomByMember.get(id) || null;
  const isMuted = id => id !== HOST && muted.has(id);

  /**
   * Whether this participant may talk at all.
   */
  const canSpeak = id =>
    !!id &&
    !isMuted(id) &&
    (id === HOST || seated.has(id) || !!comms.isSpectatorVoice);

  /**
   * Volume factor (0..1) with which `listener` hears `speaker`.
   */
  const volume = (listener, speaker) => {
    if (!listener || !speaker || listener === speaker) return 0;
    if (!canSpeak(speaker)) return 0;
    const speakerRoom = roomOf(speaker);
    const listenerRoom = roomOf(listener);
    // private conversations can only be heard by their members
    if (speakerRoom) {
      return listenerRoom && listenerRoom.id === speakerRoom.id ? 1 : 0;
    }
    // speaker is in the town square
    if (isNight) {
      // at night only the Storyteller's voice carries through town,
      // and players can only call out to the Storyteller
      if (listenerRoom) return 0;
      if (speaker === HOST || listener === HOST) return 1;
      return 0;
    }
    return listenerRoom ? TOWN_VOLUME_IN_ROOM : 1;
  };

  /**
   * Whether `viewer` may see the camera of `sender`.
   * Only seated players and the Storyteller show up in town.
   */
  const canSee = (viewer, sender) => {
    if (!viewer || !sender || viewer === sender) return false;
    if (!isSeated(sender)) return false;
    if (!isNight) return true;
    // at night, nobody but the Storyteller can see anyone else,
    // unless the Storyteller brought them together
    if (viewer === HOST || sender === HOST) return true;
    const room = roomOf(sender);
    return !!room && room === roomOf(viewer);
  };

  /**
   * Whether a chat message from `from` to `to` ("*" = everyone) is allowed.
   */
  const canMessage = (from, to) => {
    if (!from || !to || from === to) return false;
    if (from === HOST) return true;
    if (to === "*") {
      return !isNight && (seated.has(from) || !!comms.isSpectatorVoice);
    }
    if (to === HOST) return true;
    // private messages between players follow the private conversation rules
    return (
      !isNight && !!comms.isWhisperAllowed && seated.has(from) && seated.has(to)
    );
  };

  /**
   * Whether `from` may invite `to` into a private conversation.
   */
  const canInvite = (from, to) => {
    if (!from || !to || from === to) return false;
    if (!isSeated(from) || !isSeated(to)) return false;
    if (from === HOST) return true;
    if (to === HOST) return true;
    return !isNight && !!comms.isWhisperAllowed;
  };

  return {
    isSeated,
    isMuted,
    roomOf,
    canSpeak,
    volume,
    canSee,
    canMessage,
    canInvite
  };
}

// colors to tell private conversations apart
const ROOM_COLORS = [
  "#e7a33e",
  "#3ec6e7",
  "#b469e8",
  "#5fd35f",
  "#e85a9b",
  "#e8e05a",
  "#ff7f50",
  "#7f9cff"
];

export function roomColor(room) {
  if (!room) return "";
  let hash = 0;
  for (const char of room.id) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return ROOM_COLORS[hash % ROOM_COLORS.length];
}

/**
 * Compute updated rooms after `id` joins `target`'s conversation
 * (or a new one with `target`).
 */
export function joinRoom(rooms, id, target) {
  const targetRoom = rooms.find(room => room.members.includes(target));
  let next = leaveRoom(rooms, id);
  if (targetRoom) {
    next = next.map(room =>
      room.id === targetRoom.id
        ? { ...room, members: [...room.members, id] }
        : room
    );
    // the target's room may have been dissolved when `id` left it
    if (!next.some(room => room.id === targetRoom.id)) {
      next.push({ id: targetRoom.id, members: [target, id] });
    }
  } else {
    next = leaveRoom(next, target);
    next.push({
      id: Math.random().toString(36).substr(2, 8),
      members: [target, id]
    });
  }
  return next;
}

/**
 * Remove `id` from any room, dissolving rooms with fewer than 2 members.
 */
export function leaveRoom(rooms, id) {
  return rooms
    .map(room => ({
      ...room,
      members: room.members.filter(member => member !== id)
    }))
    .filter(room => room.members.length > 1);
}
