const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const http = require('http'); // NOWOŚĆ: Wbudowany moduł HTTP
const { Server } = require('socket.io'); // NOWOŚĆ: Biblioteka WebSocket

const app = express();

app.use(cors());
app.use(express.json());

// NOWOŚĆ: Owijamy aplikację Express w serwer HTTP
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*" } // Pozwalamy na połączenia z Reacta (z dowolnego adresu)
});

const DATA_FILE = path.join(__dirname, 'messages.json');
let messages = [];

// ===================================================================
// INICJALIZACJA BAZY DANYCH
// ===================================================================
if (fs.existsSync(DATA_FILE)) {
    try {
        const rawData = fs.readFileSync(DATA_FILE, 'utf8');
        messages = JSON.parse(rawData);
        console.log(`📂 Wczytano ${messages.length} wiadomości z historii.`);
    } catch (error) {
        console.error('❌ Błąd odczytu pliku historii:', error);
    }
} else {
    messages = [
        {
            id: Date.now(),
            author: "System",
            text: "Witaj na nowym serwerze klasowym WebSocket!",
            timestamp: new Date().toISOString(),
            likes: 0,
            likedBy: []
        }
    ];
    fs.writeFileSync(DATA_FILE, JSON.stringify(messages, null, 2));
    console.log('🆕 Utworzono nową, czystą historię czatu.');
}

// NOWOŚĆ: Nasłuchiwanie na nowe połączenia od uczniów
io.on('connection', (socket) => {
    console.log(`🟢 Nowe połączenie WebSocket: ${socket.id}`);
    // Od razu po podłączeniu, wyślij uczniowi aktualną historię
    socket.emit('chat_update', messages);

  // NOWOŚĆ (4.1): Nasłuchujemy, czy ktoś pisze
    socket.on('typing', (nick) => {
        // Funkcja 'broadcast.emit' wysyła sygnał do WSZYSTKICH podłączonych, OPRÓCZ samego nadawcy!
        socket.broadcast.emit('is_typing', nick);
    });

});

// ===================================================================
// EKRAN DLA PROJEKTORA (HTML, CSS, JS) - Zaktualizowany pod WebSockets!
// ===================================================================
const projectorHTML = `
<!DOCTYPE html>
<html lang="pl">
<head>
    <meta charset="UTF-8">
    <title>Live Chat Logs - Projektor</title>
    <style>
        body { background-color: #121212; color: #00ff00; font-family: monospace; padding: 30px; font-size: 1.8em; margin: 0; }
        h1 { color: #ffffff; text-align: center; border-bottom: 2px dashed #333; padding-bottom: 20px; margin-top: 0; }
        .endpoint-banner { background-color: #282a36; border: 2px solid #bd93f9; color: #f8f8f2; padding: 20px; text-align: center; border-radius: 8px; margin-bottom: 20px; box-shadow: 0 4px 8px rgba(0,0,0,0.5); }
        .endpoint-banner p { margin: 0 0 10px 0; font-size: 0.9em; color: #bfbfbf; }
        .endpoint-url { background-color: #44475a; color: #f1fa8c; padding: 10px 20px; border-radius: 5px; font-weight: bold; font-size: 1.2em; display: inline-block; letter-spacing: 1px;}
        #audio-controls { text-align: center; margin-bottom: 30px; }
        #btn-unlock-audio { background-color: #ff79c6; color: #fff; border: none; padding: 10px 20px; font-size: 1em; font-weight: bold; border-radius: 5px; cursor: pointer; box-shadow: 0 4px 6px rgba(0,0,0,0.3); transition: 0.3s;}
        #btn-unlock-audio:hover { background-color: #ff92d0; }

        #logs-container { display: flex; flex-direction: column; gap: 15px; }
        .msg { background: #1e1e1e; padding: 15px; border-left: 5px solid #00ff00; border-radius: 5px; box-shadow: 0 4px 6px rgba(0,0,0,0.3); display: flex; align-items: center; flex-wrap: wrap;}
        .time { color: #8be9fd; font-size: 0.8em; margin-right: 15px; border-right: 1px solid #444; padding-right: 15px; }
        .author { color: #ff79c6; font-weight: bold; margin-right: 10px;}
        .text { color: #f8f8f2; word-break: break-all; flex-grow: 1; }

        .text a { color: #8be9fd; text-decoration: none; border-bottom: 1px dashed #8be9fd; transition: 0.2s; }
        .text a:hover { color: #ffffff; border-bottom-color: #ffffff; background-color: rgba(139, 233, 253, 0.2); }

        .likes-badge { background-color: #282a36; border: 1px solid #ff79c6; color: #ff79c6; padding: 5px 12px; border-radius: 20px; font-size: 0.8em; font-weight: bold; margin-left: 15px; box-shadow: 0 0 10px rgba(255, 121, 198, 0.2);}

        .system-msg { border-left-color: #ffb86c; }
        .system-msg .author { color: #ffb86c; }

        .project-card { background-color: #282a36; border-left: 4px solid #ff79c6; padding: 10px 15px; margin: 15px 0; border-radius: 0 5px 5px 0; font-size: 0.9em; width: 100%;}
    </style>
</head>
<body>
    <h1>📡 Szkolny Shoutbox - Podgląd na żywo</h1>
    <div class="endpoint-banner">
        <p>Adres Endpointu (GET, POST, PATCH, DELETE):</p>
        <div class="endpoint-url">https://apichat.m89.pl/api/messages</div>
    </div>
    <div id="audio-controls">
        <button id="btn-unlock-audio" onclick="odblokujDzwiek()">🔊 Kliknij, aby odblokować dźwięk powiadomień</button>
    </div>
    <div id="logs-container">Ładowanie logów...</div>

    <script src="/socket.io/socket.io.js"></script>
    <script>
        const dzwiekPowiadomienia = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        let czyDzwiekOdblokowany = false;
        let poprzedniaIloscWiadomosci = -1;

        function odblokujDzwiek() {
            czyDzwiekOdblokowany = true;
            dzwiekPowiadomienia.play().catch(e => console.log(e));
            document.getElementById('btn-unlock-audio').style.display = 'none';
        }

        function zamienLinkiNaTagi(tekst) {
            const regexOgolny = /(https?:\\/\\/[^\\s]+)/g;
            return tekst.replace(regexOgolny, (url) => {
                const regexProjektow = /https?:\\/\\/([a-zA-Z0-9-]+)\\.(github|gitlab)\\.io\\/([a-zA-Z0-9-_.]+)\\/?/i;
                const match = url.match(regexProjektow);

                if (match) {
                    const username = match[1];
                    const platform = match[2];
                    const repoName = match[3];
                    const repoUrl = \`https://\${platform}.com/\${username}/\${repoName}\`;

                    return \`
                    <div class="project-card">
                        <div style="color: #f1fa8c; margin-bottom: 8px;">🚀 <strong>Wykryto projekt (\${platform})!</strong></div>
                        🌐 <strong>Live:</strong> <a href="\${url}" target="_blank">\${url}</a><br>
                        🐙 <strong>Repo:</strong> <a href="\${repoUrl}" target="_blank">\${repoUrl}</a>
                    </div>\`;
                }
                return \`<a href="\${url}" target="_blank">\${url}</a>\`;
            });
        }

        // NOWOŚĆ: Zamiast fetchLogs i setInterval, używamy WebSockets!
        const socket = io();

        socket.on('chat_update', (msgs) => {
            if (poprzedniaIloscWiadomosci !== -1 && msgs.length > poprzedniaIloscWiadomosci) {
                if (czyDzwiekOdblokowany) {
                    dzwiekPowiadomienia.currentTime = 0;
                    dzwiekPowiadomienia.play().catch(err => console.log('Zablokowano dźwięk', err));
                }
            }
            poprzedniaIloscWiadomosci = msgs.length;

            const container = document.getElementById('logs-container');
            container.innerHTML = msgs.map(msg => {
                const dataObiekt = new Date(msg.timestamp);
                const ladnyCzas = dataObiekt.toLocaleTimeString('pl-PL');
                const isSystem = msg.author === 'System' || msg.author === '👑 PROWADZĄCY' ? 'system-msg' : '';

                const klikalnyTekst = zamienLinkiNaTagi(msg.text);
                const iloscLajkow = msg.likes || 0;
                const lajkiHTML = iloscLajkow > 0 ? \`<span class="likes-badge">❤️ \${iloscLajkow}</span>\` : '';

                return \`
                <div class="msg \${isSystem}">
                    <span class="time">\${ladnyCzas}</span>
                    <span class="author">[\${msg.author}]</span>
                    <span class="text">\${klikalnyTekst}</span>
                    \${lajkiHTML}
                </div>\`;
            }).reverse().join('');
        });
    </script>
</body>
</html>
`;

app.get('/', (req, res) => {
    res.send(projectorHTML);
});

// ===================================================================
// ENDPOINTY API
// ===================================================================

app.get('/api/messages', (req, res) => {
    res.json(messages);
});

app.post('/api/messages', (req, res) => {
    const newMsg = req.body || {};

    if (!newMsg.author || !newMsg.text) {
        return res.status(400).json({ error: "Brakuje autora lub tekstu!" });
    }

    newMsg.id = Date.now();
    newMsg.timestamp = new Date().toISOString();
    newMsg.likes = 0;
    newMsg.likedBy = [];

    const konsolaCzas = new Date(newMsg.timestamp).toLocaleTimeString('pl-PL');
    console.log(`[${konsolaCzas}] 📩 ${newMsg.author}: ${newMsg.text}`);

    messages.push(newMsg);

    if (messages.length > 50) messages.shift();

    fs.writeFile(DATA_FILE, JSON.stringify(messages, null, 2), () => {});
    
    // NOWOŚĆ: Powiadom wszystkich podłączonych, że jest nowa wiadomość!
    io.emit('chat_update', messages);
    
    res.status(201).json({ status: "OK" });
});

// ===================================================================
// TARCZA ANTYSPAMOWA ORAZ PROFESJONALNE LAJKI (PATCH)
// ===================================================================
app.patch('/api/messages/:id/like', (req, res) => {
    const messageId = parseInt(req.params.id);
    const autorLajka = req.body?.author;

    const wiadomosc = messages.find(msg => msg.id === messageId);
    if (!wiadomosc) return res.status(404).json({ error: "Nie znaleziono wiadomości!" });

    if (!wiadomosc.likedBy) wiadomosc.likedBy = [];

    if (autorLajka) {
        if (wiadomosc.likedBy.includes(autorLajka)) {
            wiadomosc.likedBy = wiadomosc.likedBy.filter(nick => nick !== autorLajka);
            console.log(`💔 ${autorLajka} cofnął lajka.`);
        } else {
            wiadomosc.likedBy.push(autorLajka);
            console.log(`❤️ ${autorLajka} polubił wiadomość.`);
        }
        wiadomosc.likes = wiadomosc.likedBy.length;
    } 
    else {
        const now = Date.now();
        if (wiadomosc.lastLikeTime && (now - wiadomosc.lastLikeTime < 500)) {
            console.log(`🛡️ ZABLOKOWANO ATAK SPAMU NA WIADOMOŚĆ ID: ${messageId}`);
            return res.status(429).json({ error: "Rate Limit: Zbyt szybko klikasz!" });
        }

        wiadomosc.lastLikeTime = now;
        wiadomosc.likes = (wiadomosc.likes || 0) + 1;
    }

    fs.writeFile(DATA_FILE, JSON.stringify(messages, null, 2), () => {});
    
    // NOWOŚĆ: Powiadom wszystkich, że zaktualizowano lajki
    io.emit('chat_update', messages);
    
    res.json({ status: "Zaktualizowano", likes: wiadomosc.likes, likedBy: wiadomosc.likedBy });
});

app.delete('/api/messages/:id', (req, res) => {
    const messageId = parseInt(req.params.id);
    const poczatkowaDlugosc = messages.length;
    messages = messages.filter(msg => msg.id !== messageId);

    if (messages.length === poczatkowaDlugosc) {
        return res.status(404).json({ error: "Nie znaleziono wiadomości do usunięcia!" });
    }

    fs.writeFile(DATA_FILE, JSON.stringify(messages, null, 2), () => {});
    console.log(`🗑️ Usunięto wiadomość o ID: ${messageId}`);
    
    // NOWOŚĆ: Powiadom wszystkich, że usunięto wiadomość
    io.emit('chat_update', messages);
    
    res.json({ status: "Skasowano" });
});

const PORT = 3000;
// ZMIANA: Zamiast app.listen odpalamy server.listen!
server.listen(PORT, () => {
    console.log(`🚀 Serwer działa z obsługą WebSocket (Socket.IO)! Zabezpieczenia włączone.`);
});
