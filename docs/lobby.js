import {realtimeDataBaseMethods as realtimeDB} from "./firebaseApp.js";
import * as authentication from "./authentication.js";
import * as menu from "./menu.js";

let currentLobbyId = null; // Store the current lobby ID

let currentUserIsHost = false; // Store whether the current user is the host
let lobbyListenerUnsubscribe = null;

async function setPlayerConnected(userId, lobbyId) {
    const playerRef = realtimeDB.ref(
        realtimeDB.getDatabase(),
        `lobbies/${lobbyId}/players/${userId}`
    );

    await realtimeDB.onDisconnect(playerRef).remove();
    await realtimeDB.update(playerRef, { connected: true });
}

export function getCurrentLobbyId() {
    if (!currentLobbyId && typeof window !== 'undefined') {
        currentLobbyId = new URLSearchParams(window.location.search).get('lobbyId');
    }
    console.log("Current lobby " + currentLobbyId);
    return currentLobbyId;
}

export async function navigateToLobbyPage(lobbyId = getCurrentLobbyId()) {
    if (!lobbyId) {
        console.error("Cannot return to the lobby page without a lobby ID.");
        return false;
    }

    const userId = authentication.getUserId();
    if (!userId) {
        console.error("Cannot return to the lobby page without an authenticated user.");
        return false;
    }

    const playerRef = realtimeDB.ref(
        realtimeDB.getDatabase(),
        `lobbies/${lobbyId}/players/${userId}`
    );

    try {
        await realtimeDB.onDisconnect(playerRef).cancel();
    } catch (error) {
        console.error("Failed to preserve lobby membership before navigation:", error);
        return false;
    }

    const lobbyPage = new URL("./lobby.html", import.meta.url);
    lobbyPage.searchParams.set("lobbyId", lobbyId);
    window.location.href = lobbyPage.href;
    return true;
}

export function setCurrentLobbyId(lobbyId) {
    currentLobbyId = lobbyId;
}

export function isHost() {
    return currentUserIsHost;
}

export async function removeLobby(lobbyId = getCurrentLobbyId()) {
    if (!lobbyId) {
        console.error("Cannot remove a lobby without a lobby ID.");
        return false;
    }

    const userId = authentication.getUserId();
    if (!userId) {
        console.error("Cannot remove a lobby without an authenticated user.");
        return false;
    }

    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);

    try {
        const snapshot = await realtimeDB.get(lobbyRef);
        if (!snapshot.exists()) {
            console.error(`Lobby ${lobbyId} does not exist.`);
            return false;
        }

        if (snapshot.val().host !== userId) {
            console.error(`User ${userId} is not the host of lobby ${lobbyId}.`);
            return false;
        }

        await realtimeDB.remove(lobbyRef);
        if (lobbyListenerUnsubscribe) {
            lobbyListenerUnsubscribe();
            lobbyListenerUnsubscribe = null;
        }
        currentLobbyId = null;
        currentUserIsHost = false;
        return true;
    } catch (error) {
        console.error(`Failed to remove lobby ${lobbyId}:`, error);
        return false;
    }
}

export async function createLobby() {

    const userId = authentication.getUserId();


      // Generate a 4-digit code (can be improved to avoid collisions)
    const lobbyId = Math.floor(1000 + Math.random() * 9000).toString();
    
    const roomRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);
    
    // Check if room already exists (very unlikely, but just in case)
    

    const lobbyData = {
        host: userId,
        players: {
            [userId]: {
                ready: false,
                playerEndedGame: false
            }
        },
        status: "waiting",
        miniGame: "default",
        GameState: "default",
        GameData: {}
    };
    console.log(`Room ref ${roomRef} created for lobby ${lobbyId}`);
    console.log(`Creating lobby with ID: ${lobbyId} and data: `, lobbyData);

    try {
        await realtimeDB.set(roomRef, lobbyData);
        console.log(`Lobby ${lobbyId} created successfully.`);
    } catch (error) {
        console.error(`Error creating lobby ${lobbyId}:`, error);
        return null;
    }

    const success = await joinLobby(userId, lobbyId);
    if (!success) {
        console.error(`Failed to join lobby ${lobbyId}`);
        return null;
    }

    console.log(`Successfully joined lobby ${lobbyId}`);
    currentLobbyId = lobbyId;
    setCurrentLobbyId(lobbyId);
    return lobbyId;

}

export async function setLobbyMinigame(minigame) {
    const lobbyId = getCurrentLobbyId();
    if (!lobbyId) {
        console.error('Cannot select a minigame without joining a lobby.');
        return false;
    }

    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);
    await realtimeDB.update(lobbyRef, { miniGame: minigame });
    console.log(`Minigame set to ${minigame} for lobby ${lobbyId}`);
    return true;
}



export async function joinLobby(userId, lobbyId) {
    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);

    //Check if room exists
    const roomSnapshot = await realtimeDB.get(lobbyRef);
    if(!roomSnapshot.exists()) {
        console.error(`Lobby ${lobbyId} does not exist.`);
        return false;
    }

    const roomData = roomSnapshot.val();

    // Check if game already started, if so, prevent joining
    if (roomData.status === 'playing') {
        alert('Game already started!');
        return false;
    }


    // Add player to the room
    await setPlayerConnected(userId, lobbyId);
    await realtimeDB.update(lobbyRef, {
        [`players/${userId}/ready`]: false,
        [`players/${userId}/playerEndedGame`]: false
    });

    attachLobbyListener(userId, lobbyId, roomData);
    window.location.href = `./lobby.html?lobbyId=${encodeURIComponent(lobbyId)}`;
    return true;
}

export async function initializeLobby(userId, lobbyId) {
    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);
    const roomSnapshot = await realtimeDB.get(lobbyRef);
    if (!roomSnapshot.exists()) {
        console.error(`Lobby ${lobbyId} does not exist.`);
        return false;
    }

    const roomData = roomSnapshot.val();
    if (!roomData.players?.[userId]) {
        console.error(`User ${userId} is not a member of lobby ${lobbyId}.`);
        return false;
    }

    await setPlayerConnected(userId, lobbyId);
    attachLobbyListener(userId, lobbyId, roomData);
    return true;
}

function attachLobbyListener(userId, lobbyId, roomData) {
    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);
    currentLobbyId = lobbyId;
    currentUserIsHost = roomData.host === userId;

    if (lobbyListenerUnsubscribe) {
        lobbyListenerUnsubscribe();
    }

    let isRedirectingToGame = false;
    lobbyListenerUnsubscribe = realtimeDB.onValue(lobbyRef, async (snapshot) => {
        const updatedRoomData = snapshot.val();
        if (!updatedRoomData) {
            console.log(`Lobby ${lobbyId} was removed. Redirecting to the menu.`);
            if (lobbyListenerUnsubscribe) {
                lobbyListenerUnsubscribe();
                lobbyListenerUnsubscribe = null;
            }
            currentLobbyId = null;
            currentUserIsHost = false;
            window.location.href = "./index.html";
            return;
        }
        console.log(`Lobby ${lobbyId} updated:`, updatedRoomData);
        const lobbyIdDisplay = document.getElementById("lobbyId");
        const currentMinigameDisplay = document.getElementById("currentMinigame");
        const lobbyInfo = document.getElementById("lobbyInfo");
        const playerList = document.getElementById("playerList");
        const readyBtn = document.getElementById("readyBtn");

        if (lobbyIdDisplay) {
            lobbyIdDisplay.textContent = lobbyId;
            lobbyIdDisplay.style.display = "inline-block";
        }
        if (currentMinigameDisplay) {
            currentMinigameDisplay.textContent = updatedRoomData.miniGame || "Not selected";
        }
        if (playerList) {
            playerList.replaceChildren();
            Object.entries(updatedRoomData.players || {}).forEach(([playerId, player], index) => {
                const listItem = document.createElement("li");
                const currentPlayer = playerId === userId ? " (You)" : "";
                const readyStatus = player.ready ? "Ready" : "Not ready";
                listItem.textContent = `Player ${index + 1}${currentPlayer} - ${readyStatus}`;
                playerList.appendChild(listItem);
            });
        }
        if (readyBtn && updatedRoomData.players?.[userId]) {
            readyBtn.textContent = updatedRoomData.players[userId].ready ? "Not Ready" : "Ready";
        }
        if (lobbyInfo) {
            lobbyInfo.textContent = currentUserIsHost ? "You are the host." : "Waiting for the host to start the game.";
        }

        if (currentUserIsHost) {
            const allReady = checkAllPlayersReady(lobbyRef, updatedRoomData);
            if (allReady) {
                menu.showStartGameButton();
            }
        }

        if (updatedRoomData.status === 'starting' && !isRedirectingToGame) {
            console.log('Game started! Redirecting to game page...');
            const minigamePage = returnMinigamePage(updatedRoomData.miniGame);
            if (!minigamePage) {
                return;
            }
            
            isRedirectingToGame = true;
            try {
                const playerRef = realtimeDB.ref(
                    realtimeDB.getDatabase(),
                    `lobbies/${lobbyId}/players/${userId}`
                );
                await realtimeDB.onDisconnect(playerRef).cancel();
                window.location.href = minigamePage;
            } catch (error) {
                isRedirectingToGame = false;
                console.error('Failed to prepare lobby connection for game navigation:', error);
            }
        }
    });
}

function returnMinigamePage(minigame) {
    console.log("Current minigame: " + minigame);
    switch (minigame) {
        case "Bingo Joy":
            return `./Minigames/Bingojoy/BingoJoy.html?lobbyId=${currentLobbyId}`;
        case "Maior ou Menor":
            return `./Minigames/MaiorOuMenor/duelo-mais-ou-menos.html?lobbyId=${currentLobbyId}`;
        case "Sevens":
            return `./Minigames/Sevens/Sevens.html?lobbyId=${currentLobbyId}`;
        default:
            console.error(`Unknown minigame: ${minigame}`);
            return null;
    }
}

export async function getIsHost(){
    const lobbyId = getCurrentLobbyId();
    if (!lobbyId) {
        return false;
    }

    setCurrentLobbyId(lobbyId);

    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);
    const snapshot = await realtimeDB.get(lobbyRef);

    if (!snapshot.exists()) {
        return false;
    }

    const roomData = snapshot.val();
    const userId = await authentication.waitForUserId();

    if (!userId) {
        return false;
    }

    if (!roomData.players?.[userId]) {
        return false;
    }

    await setPlayerConnected(userId, lobbyId);
    return roomData.host === userId;
}

export async function getCurrrentLobbyId(){
    const lobbiesRef = realtimeDB.ref(realtimeDB.getDatabase(), "lobbies");
    const snapshot = await realtimeDB.get(lobbiesRef);

    if (snapshot.exists()) {
        const lobbies = snapshot.val();

        for (const lobbyId in lobbies) {
            const players = lobbies[lobbyId]?.players || {};
            if (players[userId]) {
                console.log("Found lobby:", lobbyId);
                return lobbyId;
            }
        }
    }
}


export async function leaveLobby(userId, lobbyId) {
    console.log(`Leaving lobby ${lobbyId} for user ${userId}`);

    if(currentUserIsHost) {
        // If the user is the host, update the lobby status to 'ended'
        const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);
        await realtimeDB.update(lobbyRef, { status: 'ended' });
    }

    const playerRef = realtimeDB.ref(
        realtimeDB.getDatabase(),
        `lobbies/${lobbyId}/players/${userId}`
    );

    await realtimeDB.onDisconnect(playerRef).cancel();
    await realtimeDB.remove(playerRef);

    if (lobbyListenerUnsubscribe) {
        lobbyListenerUnsubscribe();
        lobbyListenerUnsubscribe = null;
    }
    currentLobbyId = null;
    currentUserIsHost = false;
}

export async function toggleReadyStatus() {
    
    const lobbyId = currentLobbyId; // Assuming you have a way to get the current lobby ID
    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);
    const userId = authentication.getUserId();

    const snapshot = await realtimeDB.get(lobbyRef);
    
    const currentReady = snapshot.val().players[userId].ready;

    console.log('Toggling ready state to:', !currentReady);
  
    // Update only the ready field for this player
    
    await realtimeDB.update(realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}/players/${userId}`), {
        ready: !currentReady
    });
    
}


function checkAllPlayersReady(lobbyRef, updatedRoomData) {
        const allReady = Object.values(updatedRoomData.players).every(player => player.ready);
    return allReady;
}

export async function enterLobbyCode(roomCode){
    const userId = authentication.getUserId();
    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${roomCode}`);

    const roomSnapshot = await realtimeDB.get(lobbyRef);
    if(!roomSnapshot.exists()) {
        alert('Lobby does not exist!');
        return false;
    }

    const success = await joinLobby(userId, roomCode);
    if (!success) {
        console.error(`Failed to join lobby ${roomCode}`);
        return false;
    }

    console.log(`Successfully joined lobby ${roomCode}`);
    currentLobbyId = roomCode;
    setCurrentLobbyId(roomCode);
    return true;
}


export async function cleanupOldRooms() {
  const lobbiesRef = realtimeDB.ref(realtimeDB.getDatabase(), 'lobbies');
  const snapshot = await realtimeDB.get(lobbiesRef);
  
  if (!snapshot.exists()) return;
  
  const lobbies = snapshot.val();
  
  for (const lobbyCode in lobbies) {
    const lobby = lobbies[lobbyCode];
    
    // Remove lobbies older than 1 hour that are still waiting
          await realtimeDB.remove(realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyCode}`));

  }
}

export async function startGame() {
    const lobbyId = currentLobbyId;
    const lobbyRef = realtimeDB.ref(realtimeDB.getDatabase(), `lobbies/${lobbyId}`);

    // Update the lobby status to 'playing'
    await realtimeDB.update(lobbyRef, {
        status: 'starting'
    });
}
