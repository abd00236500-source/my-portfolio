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

async function currentUser() {
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser.uid;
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
        winner: ""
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

  if (!existingRoom || existingRoom.status !== "waiting" || existingRoom.host === uid || existingRoom.guest) {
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
  return code;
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

  const result = await runTransaction(ref(db, "rooms/" + code), room => {
    if (!room || room.status !== "playing") return;

    const mark = room.host === uid ? "X" :
                 room.guest === uid ? "O" : "";

    if (!mark || room.turn !== mark || room.board[index]) return;

    room.board[index] = mark;
    const winner = getWinner(room.board);

    if (winner) {
      room.winner = winner;
      room.status = "finished";
    } else {
      room.turn = mark === "X" ? "O" : "X";
    }

    return room;
  });

  if (!result.committed) throw new Error("مش دورك أو الخانة محجوزة");
}
