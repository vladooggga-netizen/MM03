const firebaseConfig = {
    databaseURL: "https://mm-messenger-default-rtdb.europe-west1.firebasedatabase.app/"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let currentUser = "";
let openChats = {}; 

// ВХІД ТА РЕЄСТРАЦІЯ
function handleAuth(type) {
    const username = document.getElementById('authUsername').value.trim().toLowerCase().replace('@', '');
    const password = document.getElementById('authPassword').value;
    const errorEl = document.getElementById('authError');
    errorEl.innerText = "";

    if (!/^[a-zA-Z0-9]+$/.test(username) || !password) {
        errorEl.innerText = "Заповніть fields (лише букви та цифри)!";
        return;
    }

    db.ref('users/' + username).once('value', (snapshot) => {
        const userData = snapshot.val();
        if (type === 'register') {
            if (userData) { errorEl.innerText = "Цей нік уже зайнятий!"; } 
            else {
                db.ref('users/' + username).set({ password: password }, () => loginUser(username));
            }
        } else {
            if (userData && userData.password === password) { loginUser(username); } 
            else { errorEl.innerText = "Невірний нік або пароль!"; }
        }
    });
}

function loginUser(username) {
    currentUser = username;
    document.getElementById('authModal').classList.add('hidden');
    document.getElementById('mainDashboard').classList.remove('hidden');
    document.getElementById('myUsernameDisplay').innerText = "Ти увійшов як: @" + currentUser;
    
    listenForIncomingChats(); 
}

// ПЕРЕВІРКА КОРИСТУВАЧА І ВІДКРИТТЯ ВІКНА
function checkAndOpenChat() {
    const partner = document.getElementById('userSearchInput').value.trim().toLowerCase().replace('@', '');
    const statusEl = document.getElementById('searchStatus');
    statusEl.innerText = "";

    if (!partner || partner === currentUser) return;

    db.ref('users/' + partner).once('value', (snapshot) => {
        if (snapshot.exists()) {
            statusEl.style.color = "#10b981";
            statusEl.innerText = `Користувача @${partner} знайдено!`;
            
            // Створюємо мітку в базі даних ДЛЯ ОБОХ, щоб вікна відкрилися примусово
            db.ref('users/' + currentUser + '/active_windows/' + partner).set(true);
            db.ref('users/' + partner + '/active_windows/' + currentUser).set(true);
            
            document.getElementById('userSearchInput').value = "";
        } else {
            statusEl.style.color = "#ef4444";
            statusEl.innerText = `Користувача @${partner} НЕ існує!`;
        }
    });
}

// СЛУХАЧ ДЛЯ ОБОХ СТОРІН
function listenForIncomingChats() {
    db.ref('users/' + currentUser + '/active_windows').on('value', (snapshot) => {
        if (!snapshot.exists()) return;
        snapshot.forEach((child) => {
            const partner = child.key;
            createChatWindow(partner);
        });
    });
}

// САМЕ СТВОРЕННЯ ВІКНА З БОКУ
function createChatWindow(partner) {
    if (openChats[partner]) return; 

    const container = document.getElementById('chatWindowsContainer');
    const windowId = `win_${partner}`;
    
    const chatBox = document.createElement('div');
    chatBox.className = 'chat-box';
    chatBox.id = windowId;

    // Рахуємо зсув, щоб нові вікна ставали лівіше і не перекривали одне одного
    const offset = Object.keys(openChats).length * 320;
    chatBox.style.right = `${20 + offset}px`;

    chatBox.innerHTML = `
        <div class="chat-box-header">
            <span class="chat-box-title">@${partner}</span>
            <button class="chat-box-close" onclick="closeChatWindow('${partner}')">❌</button>
        </div>
        <div class="chat-box-messages" id="msg_box_${partner}"></div>
        <div class="chat-box-input">
            <input type="text" id="input_${partner}" placeholder="Повідомлення..." onkeypress="handleChatKey(event, '${partner}')">
            <button onclick="sendPopMessage('${partner}')">>></button>
        </div>
    `;

    container.appendChild(chatBox);
    openChats[partner] = true;

    // Слухаємо повідомлення в кімнаті
    const chatRoomId = currentUser < partner ? `${currentUser}_${partner}` : `${partner}_${currentUser}`;
    db.ref('messages/' + chatRoomId).on('value', (snapshot) => {
        const msgBox = document.getElementById(`msg_box_${partner}`);
        if (!msgBox) return;
        msgBox.innerHTML = "";
        
        if (snapshot.exists()) {
            snapshot.forEach((child) => {
                const data = child.val();
                const msgDiv = document.createElement('div');
                msgDiv.className = `pop-msg ${data.sender === currentUser ? 'out' : 'in'}`;
                msgDiv.innerText = data.text;
                msgBox.appendChild(msgDiv);
            });
            msgBox.scrollTop = msgBox.scrollHeight;
        }
    });
}

function sendPopMessage(partner) {
    const input = document.getElementById(`input_${partner}`);
    const text = input.value.trim();
    if (!text) return;

    const chatRoomId = currentUser < partner ? `${currentUser}_${partner}` : `${partner}_${currentUser}`;
    db.ref('messages/' + chatRoomId).push({
        sender: currentUser,
        text: text
    });

    input.value = "";
}

function handleChatKey(e, partner) { if (e.key === 'Enter') sendPopMessage(partner); }

function closeChatWindow(partner) {
    const win = document.getElementById(`win_${partner}`);
    if (win) win.remove();
    delete openChats[partner];
    db.ref('users/' + currentUser + '/active_windows/' + partner).remove();
    
    // Перебудовуємо координати інших вікон, що залишилися, щоб вони гарно посунулися назад
    const activeWins = document.getElementsByClassName('chat-box');
    for (let i = 0; i < activeWins.length; i++) {
        activeWins[i].style.right = `${20 + (i * 320)}px`;
    }
}