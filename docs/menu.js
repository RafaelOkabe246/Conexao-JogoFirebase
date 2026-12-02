import * as authentication from "./authentication.js";
import {realtimeDataBaseMethods as realtimeDB} from "./firebaseApp.js";
import * as lobby from "./lobby.js";

const authenticateBtn = document.getElementById("authenticateBtn");
const createLobbyBtn = document.getElementById("createLobbyBtn");
const joinLobbyBtn = document.getElementById("joinLobbyBtn");
const readyBtn = document.getElementById("readyBtn");
const cleanupBtn = document.getElementById("cleanupBtn");
const startGameBtn = document.getElementById("startGameBtn");
const lobbyIdDisplay = document.getElementById("lobbyId");

const leaveBtn = document.getElementById("leaveBtn");

const currentMinigameDisplay = document.getElementById("currentMinigame");

const lobbyContainer = document.getElementById("lobbyContainer");

//===================================
const minigamesOptionsContainer = document.getElementById("minigames-options-container");

//Minigames buttons
const maiorOuMenorBtn = document.getElementById("maiorOuMenorBtn");
const bingoJoyBtn = document.getElementById("bingoJoyBtn");
const sevensBtn = document.getElementById("sevensBtn");

function setDisplay(element, value) {
    if (element) {
        element.style.display = value;
    }
}

//===================================

setDisplay(joinLobbyBtn, "none");
setDisplay(createLobbyBtn, "none");
setDisplay(readyBtn, authenticateBtn ? "none" : "block");
setDisplay(cleanupBtn, "none");
setDisplay(startGameBtn, "none");
setDisplay(lobbyIdDisplay, "none");

if(authenticateBtn) {
    authenticateBtn.addEventListener("click", async () => {
        await authentication.authenticateUser();

        setDisplay(createLobbyBtn, "block");
        setDisplay(joinLobbyBtn, "block");
        setDisplay(readyBtn, "block");
        setDisplay(cleanupBtn, "block");
    });
}
if(createLobbyBtn) {
    createLobbyBtn.addEventListener("click", async () => {
        const lobbyId = await lobby.createLobby();
        if (!lobbyId) {
            console.error('Failed to create or join lobby.');
            return;
        }
        setDisplay(lobbyContainer, "block");
        setDisplay(lobbyIdDisplay, "block");
        lobbyIdDisplay.textContent = `Lobby Id: ${lobbyId}`;
    });
}

if(joinLobbyBtn) {
    console.log("Join lobby button found");
    joinLobbyBtn.addEventListener("click", async () => {
        console.log("Join lobby button clicked");

        const roomCodeInput = document.getElementById("roomCodeInput");
        const roomCode = roomCodeInput ? roomCodeInput.value : "";
        let response = await lobby.enterLobbyCode(roomCode);
        if(response === true) {
            console.log("Successfully joined the lobby with code:", roomCode);
        }
        setDisplay(lobbyContainer, "block");

    });
}

if(readyBtn) {
    readyBtn.addEventListener("click", () => {
        lobby.toggleReadyStatus();
    });
}

if(cleanupBtn) {
    cleanupBtn.addEventListener("click", async () => {
        await lobby.cleanupOldRooms();
    });
}

if(startGameBtn) {
    startGameBtn.addEventListener("click", () => {
        lobby.startGame();
    });
}

if(leaveBtn) {
    leaveBtn.addEventListener("click", async () => {
        const userId = authentication.getUserId();
        const lobbyId = lobby.getCurrentLobbyId();

        //if user is host, remove the lobby from the database and redirect all players to the menu page
        if (lobby.isHost()) {
            const removed = await lobby.removeLobby(lobbyId);
            if (!removed) {
                return;
            }
            window.location.href = "./index.html";
            return;
        }

        if (!userId || !lobbyId) {
            console.error("Cannot leave lobby without an authenticated user and lobby.");
            return;
        }

        await lobby.leaveLobby(userId, lobbyId);
        window.location.href = "./index.html";
    });
}


//Minigames options
if(bingoJoyBtn){
    bingoJoyBtn.addEventListener("click", async () => {
        await lobby.setLobbyMinigame("Bingo Joy");
        currentMinigameDisplay.textContent = "Bingo Joy";
    });
}

if(maiorOuMenorBtn){
    maiorOuMenorBtn.addEventListener("click", async () => {
        await lobby.setLobbyMinigame("Maior ou Menor");
        currentMinigameDisplay.textContent = "Maior ou Menor";
    });
}

if(sevensBtn){
    sevensBtn.addEventListener("click", async () => {
        await lobby.setLobbyMinigame("Sevens");
        currentMinigameDisplay.textContent = "Sevens";
    });
}

export function showStartGameButton() {
    setDisplay(startGameBtn, "block");
}

