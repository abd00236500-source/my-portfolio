import { auth, db, signInAnonymously } from "./firebase-config.js";
import {
  ref,
  get,
  runTransaction,
  onValue
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const lines = [
  [0,1,2],[3,4,5],[6,7,8],
  [0,3,6],[1,4,7],[2,5,8],
  [0,4,8],[2,4,6]
];

let currentUserPromise = null;

async function currentUser() {
  if (!currentUserPromise) {
    currentUserPromise = (async () => {
      if (auth.authStateReady) await auth.authStateReady();
      if (auth.currentUser) return auth.currentUser.uid;
      const credential = await signInAnonymously(auth);
      return credential.user.uid;
    })();
  }
  return currentUserPromise;
}

function roomScores(room) {
  const scores = {
    X: Number(room?.scores?.X) || 0,
    O: Number(room?.scores?.O) || 0,
    D: Number(room?.scores?.D) || 0
  };

  if (!room?.scores && ["X", "O", "D"].includes(room?.winner)) {
    scores[room.winner] = 1;
  }

  return scores;
}

function generateCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    {length: 6},
    () => chars[Math.floor(Math.random() * chars.length)]
  ).join("");
}

function getWinner(board) {
  for (const [a,b,c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return board.every(Boolean) ? "D" : null;
}

export async function createRoom() {
  const uid = await currentUser();

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const result = await runTransaction(ref(db, "rooms/" + code), room => {
      if (room !== null) return;
      return {
        host: uid,
        guest: "",
        board: ["","","","","","","","",""],
        turn: "X",
        status: "waiting",
        winner: "",
        scores: { X: 0, O: 0, D: 0 }
      };
    });

    if (result.committed) return code;
  }

  throw new Error("تعذر إنشاء الغرفة");
}

export async function joinRoom(code) {
  const uid = await currentUser();
  code = String(code).trim().toUpperCase();

  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new Error("الكود لازم يكون 6 أحرف أو أرقام");
  }

  const roomRef = ref(db, "rooms/" + code);
  const snapshot = await get(roomRef);
  const existingRoom = snapshot.val();

  if (!existingRoom) {
    throw new Error("الغرفة غير موجودة أو ممتلئة");
  }

  if (existingRoom.host === uid) return "X";
  if (existingRoom.guest === uid) return "O";

  if (existingRoom.status !== "waiting" || existingRoom.guest) {
    throw new Error("الغرفة غير موجودة أو ممتلئة");
  }

  const result = await runTransaction(roomRef, room => {
    const currentRoom = room || existingRoom;
    if (!currentRoom || currentRoom.status !== "waiting") return;
    if (currentRoom.host === uid || currentRoom.guest) return;

    return {
      ...currentRoom,
      guest: uid,
      status: "playing"
    };
  });

  if (!result.committed) throw new Error("الغرفة غير موجودة أو ممتلئة");
  return "O";
}

export function listenRoom(code, callback) {
  return onValue(ref(db, "rooms/" + code), snapshot => {
    callback(snapshot.val());
  });
}

export async function makeMove(code, index) {
  const uid = await currentUser();

  if (!Number.isInteger(index) || index < 0 || index > 8) {
    throw new Error("حركة غير صحيحة");
  }

  const roomRef = ref(db, "rooms/" + code);
  const existingRoom = (await get(roomRef)).val();
  if (!existingRoom) throw new Error("الغرفة غير موجودة");

  const result = await runTransaction(roomRef, room => {
    const currentRoom = room || existingRoom;
    if (!currentRoom || currentRoom.status !== "playing") return;

    const mark = currentRoom.host === uid ? "X" :
                 currentRoom.guest === uid ? "O" : "";

    if (!mark || currentRoom.turn !== mark || currentRoom.board[index]) return;

    const nextRoom = {
      ...currentRoom,
      board: [...currentRoom.board]
    };
    nextRoom.board[index] = mark;
    const winner = getWinner(nextRoom.board);

    if (winner) {
      nextRoom.scores = roomScores(currentRoom);
      nextRoom.scores[winner]++;
      nextRoom.winner = winner;
      nextRoom.status = "finished";
    } else {
      nextRoom.turn = mark === "X" ? "O" : "X";
    }

    return nextRoom;
  });

  if (!result.committed) throw new Error("مش دورك أو الخانة محجوزة");
}

export async function resetRoom(code) {
  const uid = await currentUser();
  code = String(code).trim().toUpperCase();

  const roomRef = ref(db, "rooms/" + code);
  const snapshot = await get(roomRef);
  const existingRoom = snapshot.val();

  if (!existingRoom || (existingRoom.host !== uid && existingRoom.guest !== uid)) {
    throw new Error("مش مسموح تبدأ جولة جديدة في الغرفة دي");
  }

  const result = await runTransaction(roomRef, room => {
    const currentRoom = room || existingRoom;
    if (!currentRoom || currentRoom.status !== "finished") return;
    if (currentRoom.host !== uid && currentRoom.guest !== uid) return;

    return {
      ...currentRoom,
      board: ["", "", "", "", "", "", "", "", ""],
      turn: "X",
      status: currentRoom.guest ? "playing" : "waiting",
      winner: "",
      scores: roomScores(currentRoom)
    };
  });

  if (!result.committed) throw new Error("الجولة لسه ما خلصتش");
  return code;
}
