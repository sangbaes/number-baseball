const { onSchedule } = require("firebase-functions/v2/scheduler");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");

initializeApp();

/**
 * Scheduled function: runs every hour to clean up stale rooms.
 * Deletes rooms (and their publicRooms entries) older than 24 hours.
 */
exports.cleanupStaleRooms = onSchedule(
  {
    schedule: "every 1 hours",
    timeoutSeconds: 120,
    region: "us-central1",
  },
  async () => {
    const db = getDatabase();
    const now = Date.now();
    const cutoffMs = now - 24 * 60 * 60 * 1000;

    console.log(`[cleanup] Running at ${new Date(now).toISOString()}, cutoff: ${new Date(cutoffMs).toISOString()}`);

    const roomsSnap = await db.ref("rooms").once("value");
    if (!roomsSnap.exists()) {
      console.log("[cleanup] No rooms found.");
      return;
    }

    const rooms = roomsSnap.val();
    const updates = {};
    let deletedCount = 0;

    for (const [roomCode, roomData] of Object.entries(rooms)) {
      const createdAt = roomData.createdAt;
      if (typeof createdAt === "number" && createdAt < cutoffMs) {
        updates[`rooms/${roomCode}`] = null;

        if (roomData.isPublic && roomData.groupCode) {
          updates[`publicRooms/${roomData.groupCode}/${roomCode}`] = null;
        }

        deletedCount++;
      }
    }

    // Clean up orphaned publicRooms entries
    const publicSnap = await db.ref("publicRooms").once("value");
    if (publicSnap.exists()) {
      const publicRooms = publicSnap.val();
      for (const [groupCode, groupData] of Object.entries(publicRooms)) {
        if (typeof groupData !== "object" || groupData === null) continue;
        for (const [roomCode, entry] of Object.entries(groupData)) {
          if (!rooms[roomCode]) {
            updates[`publicRooms/${groupCode}/${roomCode}`] = null;
          } else if (typeof entry.createdAt === "number" && entry.createdAt < cutoffMs) {
            updates[`publicRooms/${groupCode}/${roomCode}`] = null;
          }
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await db.ref().update(updates);
      console.log(`[cleanup] Deleted ${deletedCount} stale rooms. Total updates: ${Object.keys(updates).length}`);
    } else {
      console.log("[cleanup] No stale rooms found.");
    }
  }
);

/**
 * 교실 모드 정리: 수업을 연 지 24시간이 지난 교실의 명단·점수·기록·정답을 지운다.
 * 교실 자체(코드, QR, 선생님 열쇠)는 고정이라 지우지 않는다.
 * 학생 별명과 풀이 기록이 하루 넘게 남지 않게 하기 위한 것.
 */
exports.cleanupStaleClasses = onSchedule(
  {
    schedule: "every 1 hours",
    timeoutSeconds: 120,
    region: "us-central1",
  },
  async () => {
    const db = getDatabase();
    const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    const snap = await db.ref("classes").once("value");
    if (!snap.exists()) return;

    const updates = {};
    let cleared = 0;
    for (const [code, data] of Object.entries(snap.val())) {
      const meta = (data && data.meta) || {};
      const hasSessionData = data.players || data.admitted || data.kicked || data.scores || data.rounds;
      if (!hasSessionData) continue;
      if (typeof meta.openedAt === "number" && meta.openedAt >= cutoffMs) continue;
      for (const key of ["players", "admitted", "kicked", "scores", "rounds"]) {
        updates[`classes/${code}/${key}`] = null;
      }
      updates[`classes/${code}/meta/state`] = "idle";
      updates[`classes/${code}/meta/roundKey`] = null;
      updates[`classes/${code}/meta/startAt`] = null;
      updates[`classSecrets/${code}`] = null;
      cleared++;
    }
    if (cleared > 0) {
      await db.ref().update(updates);
      console.log(`[cleanup] Cleared session data of ${cleared} classes.`);
    }
  }
);
