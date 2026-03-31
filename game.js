const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const settingsModal = document.getElementById('settings');
const perfBar = document.getElementById('perf-bar');
const toolbarWrapper = document.getElementById('toolbar-wrapper');
const uiPanel = document.getElementById('ui');
const toolsContainer = document.getElementById('tools-container');
const authModal = document.getElementById('auth-modal');
const notifyContainer = document.getElementById('notification-container');

const togglePerf = document.getElementById('toggle-perf');
const toggleUI = document.getElementById('toggle-ui');
const toggleToolbar = document.getElementById('toggle-toolbar');

let score = 0;
let isPaused = false;
let stars = [];
let frames = 0;
let lastTime = performance.now();
let currentUser = null;
let isClassroomAccount = false;

function showNotification(message, duration = 3000) {
    const toast = document.createElement('div');
    toast.className = 'notification-toast';
    toast.textContent = message;
    notifyContainer.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(20px)';
        toast.style.transition = '0.3s';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

function playBeep() {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 pitch
    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.3); // 0.3s duration
}

function toggleMinimize(el) {
    el.classList.toggle('minimized');
}

// Admin User Management Logic
window.renderAdminUserList = function() {
    const users = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('user_')) users.push(key.replace('user_', ''));
    }
    if (users.length === 0) return '<div style="font-size:10px; color:#666; padding:5px;">No users found.</div>';
    return users.map(u => `
        <div class="admin-user-item">
            <span style="font-size: 11px; font-family: monospace;">${u}</span>
            <button class="admin-danger" style="padding: 2px 5px; font-size: 10px; margin: 0;" onclick="deleteUser('${u}', this)">Delete</button>
        </div>
    `).join('');
};

window.deleteUser = function(username, btn) {
    if (username === 'opencursor_admin') return showNotification("Security Error: Root Admin cannot be deleted.");
    if (confirm(`Are you sure you want to permanently delete user: ${username}?`)) {
        localStorage.removeItem(`user_${username}`);
        localStorage.removeItem(`tools_${username}`);
        localStorage.removeItem(`class_${username}`);
        showNotification(`Account ${username} and associated data purged.`);
        const list = btn.closest('#admin-user-list');
        if (list) list.innerHTML = renderAdminUserList();
    }
};

// Account Logic
function toggleAuth() { authModal.classList.toggle('hidden'); }

function handleAuthTrigger() {
    if (currentUser) {
        // Logout logic
        currentUser = null;
        document.getElementById('user-display').textContent = 'Guest';
        document.getElementById('auth-trigger').textContent = 'Login/Sign Up';
        toolsContainer.innerHTML = ''; // Clear workspace
        document.getElementById('classroom-btn').classList.add('hidden');
        document.getElementById('admin-btn').classList.add('hidden');
        showNotification("Logged out successfully.");
    } else {
        toggleAuth();
    }
}

function handleAuth(type) {
    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;
    if (!user || !pass) return showNotification("Please fill all fields");

    // Admin Override
    if (user === 'opencursor_admin' && pass === 'open1011') {
        currentUser = user;
        userRole = 'admin';
        isClassroomAccount = true;
        document.getElementById('user-display').textContent = `ADMIN MODE`;
        document.getElementById('auth-trigger').textContent = "Logout";
        document.getElementById('admin-btn').classList.remove('hidden');
        document.getElementById('classroom-btn').classList.remove('hidden');
        toggleAuth();
        showNotification("Welcome, System Administrator.");
        return;
    }

    if (type === 'signup' || type === 'signup_classroom') {
        const userData = { pass, isClassroom: type === 'signup_classroom' };
        localStorage.setItem(`user_${user}`, JSON.stringify(userData));
        showNotification(type === 'signup_classroom' ? "Classroom Account Created!" : "Account Created!");
    } else {
        const stored = localStorage.getItem(`user_${user}`);
        if (!stored) {
            showNotification("User does not exist.");
        } else {
            let userData;
            try {
                userData = JSON.parse(stored);
                if (typeof userData !== 'object') throw new Error();
            } catch (e) {
                userData = { pass: stored, isClassroom: false };
            }

            if (userData.pass !== pass) {
                showNotification("Login Failed: Invalid credentials");
                return;
            }

            if (type === 'login_classroom' && !userData.isClassroom) {
                showNotification("Error: This is not a Classroom account.");
                return;
            }

            currentUser = user;
            isClassroomAccount = userData.isClassroom;
            document.getElementById('user-display').textContent = `Welcome, ${user}`;
            document.getElementById('auth-trigger').textContent = "Logout";
            
            if (isClassroomAccount) {
                document.getElementById('classroom-btn').classList.remove('hidden');
            }

            document.getElementById('username').value = '';
            document.getElementById('password').value = '';
            toggleAuth();
            loadUserTools();
        }
    }
}

function saveUserTools() {
    if (!currentUser) return;
    const tools = [];
    document.querySelectorAll('.tool-window').forEach(tw => {
        const type = tw.dataset.type;
        const rect = tw.getBoundingClientRect();
        let data = {};
        if (type === 'text' || type === 'note') data.text = tw.querySelector('textarea').value;
        if (type === 'todo') data.tasks = Array.from(tw.querySelectorAll('li')).map(li => li.textContent);
        
        tools.push({
            type,
            left: tw.style.left,
            top: tw.style.top,
            width: tw.style.width,
            height: tw.style.height,
            data
        });
    });
    localStorage.setItem(`tools_${currentUser}`, JSON.stringify(tools));
}

function loadUserTools() {
    const saved = localStorage.getItem(`tools_${currentUser}`);
    if (!saved) return;
    toolsContainer.innerHTML = '';
    const tools = JSON.parse(saved);
    tools.forEach(t => spawnTool(t.type, t));
}

// Initialize a simple starfield background
for (let i = 0; i < 150; i++) {
    stars.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        size: Math.random() * 2,
        speed: Math.random() * 3 + 1
    });
}

// Handle resizing to keep the game full-screen
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const resLabel = document.getElementById('res-label');
    if (resLabel) resLabel.textContent = `${window.innerWidth} x ${window.innerHeight}`;
}
window.addEventListener('resize', resize);
resize();

// Handle "M" key to toggle settings
window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm') {
        isPaused = !isPaused;
        settingsModal.classList.toggle('hidden');
    }
});

// Settings Toggles
togglePerf.addEventListener('change', () => perfBar.classList.toggle('hidden', !togglePerf.checked));
toggleUI.addEventListener('change', () => uiPanel.classList.toggle('hidden', !toggleUI.checked));
toggleToolbar.addEventListener('change', () => toolbarWrapper.classList.toggle('hidden', !toggleToolbar.checked));

// Draggable Logic
let activeTool = null;
let offset = { x: 0, y: 0 };

function spawnTool(type, saved = null) {
    const iconMap = { timer: '⏱️', text: '📝', image: '🖼️', note: '📌', calc: '🔢', todo: '✅', sketch: '🎨', video: '🎥', clock: '🕒', stopwatch: '⏱️', quote: '🌌', ai: '🤖', classroom: '🏫', admin: '🛡️', games: '🎮' };
    
    const tool = document.createElement('div');
    tool.className = 'tool-window';
    tool.dataset.type = type;
    tool.style.left = saved ? saved.left : '100px';
    tool.style.top = saved ? saved.top : '100px';
    if (saved) { tool.style.width = saved.width; tool.style.height = saved.height; }

    let content = '';
    if (type === 'timer') {
        content = `<div>Timer: <input type="number" value="60">s <button class="start-timer">Start</button></div>`;
    } else if (type === 'text') {
        content = `<textarea placeholder="Write here...">${saved?.data?.text || ''}</textarea>`;
    } else if (type === 'image') {
        content = `<input type="file" accept="image/*" class="img-input"> <div class="img-preview"></div>`;
    } else if (type === 'note') {
        content = `<div style="color:#ffd700">📌 Sticky Note</div><textarea style="background:#333">${saved?.data?.text || ''}</textarea>`;
    } else if (type === 'calc') {
        content = `<div>Calculator</div><input type="text" id="calc-display" style="width:calc(100% - 12px); text-align:right" placeholder="0">
                   <div class="calc-grid"><button onclick="this.closest('.tool-window').querySelector('#calc-display').value+='1'">1</button><button onclick="this.closest('.tool-window').querySelector('#calc-display').value+='2'">2</button><button onclick="this.closest('.tool-window').querySelector('#calc-display').value+='+'">+</button><button onclick="const d=this.closest('.tool-window').querySelector('#calc-display'); try{d.value=eval(d.value)}catch(e){d.value='Error'}">=</button></div>`;
    } else if (type === 'todo') {
        const tasks = saved?.data?.tasks?.map(t => `<li>${t}</li>`).join('') || '';
        content = `<div>Tasks</div><ul id="task-list" style="list-style:none; padding:0">${tasks}</ul><input type="text" style="width:calc(100% - 10px)" placeholder="Add task..." onkeydown="if(event.key==='Enter'){const li=document.createElement('li'); li.textContent='• '+this.value; this.previousSibling.appendChild(li); this.value=''; saveUserTools()}">`;
    } else if (type === 'sketch') {
        content = `<div style="height:100%; display:flex; flex-direction:column;"><div>Sketch</div><canvas class="sketch-pad"></canvas></div>`;
    } else if (type === 'video') {
        content = `<div>Video URL</div><input type="text" placeholder="Paste link..." onchange="this.nextSibling.innerHTML='<iframe width=200 height=120 src='+this.value+'></iframe>'"><div></div>`;
    } else if (type === 'clock') {
        content = `<div class="clock-display" style="font-size:24px; text-align:center; margin-top:10px;">00:00:00</div>`;
    } else if (type === 'stopwatch') {
        content = `<div class="sw-display" style="font-size:24px; text-align:center;">0.00s</div><button class="sw-toggle">Start</button><button class="sw-reset">Reset</button>`;
    } else if (type === 'quote') {
        const quotes = ["The stars don't look bigger, but they do look brighter.", "Across the sea of space, the stars are other suns.", "I don't know what I may seem to the world."];
        content = `<div class="quote-text">${quotes[Math.floor(Math.random()*quotes.length)]}</div>`;
    } else if (type === 'ai') {
        content = `
            <div class="ai-chat-container">
                <div class="ai-messages"><div class="ai-bubble bot">Greetings, Commander. Nova AI online. How can I assist your mission?</div></div>
                <div style="display:flex; gap:5px;">
                    <input type="text" class="ai-input" placeholder="Ask Nova..." style="flex-grow:1">
                    <button class="ai-send">Send</button>
                </div>
            </div>`;
    } else if (type === 'classroom') {
        content = `
            <div class="classroom-container">
                <div class="classroom-nav">
                    <div class="active" onclick="switchClassroomTab(this, 'stream')">Stream</div>
                    <div onclick="switchClassroomTab(this, 'classwork')">Classwork</div>
                    <div onclick="switchClassroomTab(this, 'people')">People</div>
                </div>
                <div class="classroom-body">
                    <div class="classroom-card"><h3>Stream</h3><p>Welcome to Space Class 101. No assignments due today.</p></div>
                </div>
            </div>`;
    } else if (type === 'games') {
        content = `
            <div class="game-hub">
                <h3>Game Hub</h3>
                <div class="game-grid">
                    <div class="game-card" onclick="loadGame(this, 'snake')">🐍 Snake</div>
                    <div class="game-card" onclick="loadGame(this, '2048')">🔢 2048</div>
                    <div class="game-card" onclick="loadGame(this, 'mines')">💣 Mines</div>
                    <div class="game-card" onclick="loadGame(this, 'chess')">♟️ Chess</div>
                </div>
            </div>`;
    } else if (type === 'admin') {
        content = `
            <div class="admin-controls">
                <div class="admin-section">
                    <label>Global Notification:</label>
                    <input type="text" id="admin-notif" placeholder="Enter message...">
                    <button onclick="showNotification('BROADCAST: ' + this.previousSibling.previousSibling.value)">Broadcast</button>
                </div>
                <div class="admin-section">
                    <label>User Manager:</label>
                    <div class="admin-user-list" id="admin-user-list">
                        ${renderAdminUserList()}
                    </div>
                </div>
                <div class="admin-section">
                    <button onclick="score = 0; showNotification('Session time reset.')">Reset Session Clock</button>
                    <button class="admin-danger" onclick="if(confirm('Wipe ALL data?')) {localStorage.clear(); location.reload();}">Wipe System Database</button>
                </div>
                <div class="admin-section">
                    <p style="font-size:10px; color:#aaa;">System: Accessing LocalStorage Node...</p>
                </div>
            </div>`;
    }

    tool.innerHTML = `
        <div class="tool-header">
            <span class="tool-title" onclick="if(this.closest('.tool-window').classList.contains('minimized')) toggleMinimize(this.closest('.tool-window'))">${iconMap[type]}</span>
            <div class="tool-btns">
                <button onclick="toggleMinimize(this.closest('.tool-window'))">—</button>
                <button onclick="this.closest('.tool-window').remove(); saveUserTools()">×</button>
            </div>
        </div>
        <div class="tool-content">${content}</div>
        <div class="resizer"></div>`;

    toolsContainer.appendChild(tool);

    // Handle Timer logic if spawned
    if (type === 'timer') {
        const btn = tool.querySelector('.start-timer');
        const input = tool.querySelector('input');
        btn.onclick = () => {
            let val = parseInt(input.value);
            const interval = setInterval(() => {
                if (val <= 0) {
                    clearInterval(interval);
                    showNotification("⏰ Timer Finished!");
                    playBeep();
                    return;
                }
                val--;
                input.value = val;
            }, 1000);
        };
    }

    // Handle Image logic if spawned
    if (type === 'image') {
        const input = tool.querySelector('.img-input');
        const preview = tool.querySelector('.img-preview');
        input.onchange = (e) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                preview.innerHTML = `<img src="${event.target.result}">`;
                input.style.display = 'none';
            };
            reader.readAsDataURL(e.target.files[0]);
        };
    }

    // Handle Sketchpad
    if (type === 'sketch') {
        const sCanvas = tool.querySelector('.sketch-pad');
        const sCtx = sCanvas.getContext('2d');
        let drawing = false;
        sCanvas.onmousedown = () => drawing = true;
        sCanvas.onmouseup = () => { drawing = false; sCtx.beginPath(); };
        sCanvas.onmousemove = (e) => {
            if (!drawing) return;
            const rect = sCanvas.getBoundingClientRect();
            sCtx.lineWidth = 2; sCtx.lineCap = 'round';
            sCtx.lineTo(e.clientX - rect.left, e.clientY - rect.top); sCtx.stroke();
        };
        
        // Ensure drawing buffer matches the visual size when resized
        const observer = new ResizeObserver(() => {
            const rect = sCanvas.parentElement.getBoundingClientRect();
            sCanvas.width = rect.width;
            sCanvas.height = rect.height - 20; // Adjust for "Sketch" text label
        });
        observer.observe(tool);
    }

    // Handle Clock
    if (type === 'clock') {
        const display = tool.querySelector('.clock-display');
        setInterval(() => {
            display.textContent = new Date().toLocaleTimeString();
        }, 1000);
    }

    // Handle Stopwatch
    if (type === 'stopwatch') {
        let ms = 0, swInterval = null;
        const display = tool.querySelector('.sw-display');
        const btn = tool.querySelector('.sw-toggle');
        btn.onclick = () => {
            if (swInterval) {
                clearInterval(swInterval);
                swInterval = null;
                btn.textContent = 'Start';
            } else {
                swInterval = setInterval(() => { ms += 10; display.textContent = (ms/1000).toFixed(2) + 's'; }, 10);
                btn.textContent = 'Stop';
            }
        };
        tool.querySelector('.sw-reset').onclick = () => { ms = 0; display.textContent = '0.00s'; };
    }

    // Handle AI Assistant
    if (type === 'ai') {
        const input = tool.querySelector('.ai-input');
        const btn = tool.querySelector('.ai-send');
        const msgs = tool.querySelector('.ai-messages');

        const getResponse = (text) => {
            text = text.toLowerCase();
            if (text.includes("hello") || text.includes("hi")) return "Hello Commander. Systems are nominal.";
            if (text.includes("time")) return `The current mission time is ${new Date().toLocaleTimeString()}.`;
            if (text.includes("who are you")) return "I am Nova, your onboard heuristic assistant.";
            if (text.includes("help")) return "I can help manage your tools, calculate trajectories, or keep you company in the void.";
            if (text.includes("star")) return "The stars are billions of miles away, yet they guide our path.";
            return "I'm processing that request. My data banks on that subject are currently being updated.";
        };

        const send = () => {
            const val = input.value.trim();
            if (!val) return;
            const uMsg = document.createElement('div');
            uMsg.className = 'ai-bubble user';
            uMsg.textContent = val;
            msgs.appendChild(uMsg);
            input.value = '';
            msgs.scrollTop = msgs.scrollHeight;

            setTimeout(() => {
                const bMsg = document.createElement('div');
                bMsg.className = 'ai-bubble bot';
                bMsg.textContent = getResponse(val);
                msgs.appendChild(bMsg);
                msgs.scrollTop = msgs.scrollHeight;
            }, 600);
        };
        btn.onclick = send;
        input.onkeydown = (e) => { if(e.key === 'Enter') send(); };
    }

    // Save content changes for text/notes
    if (type === 'text' || type === 'note') {
        tool.querySelector('textarea').addEventListener('input', saveUserTools);
    }

    setupDragging(tool);
    setupResizing(tool);
    if (!saved) saveUserTools();
}

window.switchClassroomTab = function(el, tab) {
    const container = el.closest('.classroom-container');
    const navItems = container.querySelectorAll('.classroom-nav div');
    const body = container.querySelector('.classroom-body');
    
    navItems.forEach(item => item.classList.remove('active'));
    el.classList.add('active');
    
    if (tab === 'stream') {
        body.innerHTML = `<div class="classroom-card"><h3>Stream</h3><p>Professor Orion: "Don't forget to submit your galaxy sketches by Friday!"</p></div>`;
    } else if (tab === 'classwork') {
        body.innerHTML = `<div class="classroom-card"><h3>Assignment: Galaxy Sketch</h3><p>Due: May 12</p></div><div class="classroom-card"><h3>Quiz: Constellation ID</h3><p>Due: Tomorrow</p></div>`;
    } else if (tab === 'people') {
        body.innerHTML = `<h4>Teachers</h4><p>Professor Orion</p><h4 style="margin-top:20px">Classmates</h4><p>Cosmo_99</p><p>NebulaExplorer</p><p>AstroNova</p>`;
    }
};

window.loadGame = function(el, gameType) {
    const contentArea = el.closest('.tool-content');
    const hubHtml = `
        <div class="game-hub">
            <h3>Game Hub</h3>
            <div class="game-grid">
                <div class="game-card" onclick="loadGame(this, 'snake')">🐍 Snake</div>
                <div class="game-card" onclick="loadGame(this, '2048')">🔢 2048</div>
                <div class="game-card" onclick="loadGame(this, 'mines')">💣 Mines</div>
                <div class="game-card" onclick="loadGame(this, 'chess')">♟️ Chess</div>
            </div>
        </div>`;

    if (gameType === 'back') {
        contentArea.innerHTML = hubHtml;
        return;
    }

    let src = '';
    if (gameType === 'snake') src = "https://www.google.com/logos/2010/pacman10-i.html";
    else if (gameType === '2048') src = "https://play2048.co/";
    else if (gameType === 'mines') src = "https://minesweeper.online/";
    else if (gameType === 'chess') src = "https://lichess.org/tv/embed";

    contentArea.innerHTML = `
        <button onclick="loadGame(this, 'back')" style="margin-bottom:10px; width:100%;">⬅️ Back to Menu</button>
        <iframe src="${src}" style="width:100%; height:350px; border:none; background:#fff;"></iframe>`;
};

function setupDragging(el) {
    el.onmousedown = (e) => {
        if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
        activeTool = el;
        offset.x = e.clientX - el.offsetLeft;
        offset.y = e.clientY - el.offsetTop;
        el.style.zIndex = 1000;
    };
}
window.addEventListener('mouseup', saveUserTools);

function setupResizing(el) {
    const resizer = el.querySelector('.resizer');
    resizer.onmousedown = (e) => {
        e.preventDefault();
        e.stopPropagation(); // Prevents dragging while resizing
        
        const startWidth = el.offsetWidth;
        const startHeight = el.offsetHeight;
        const startX = e.clientX;
        const startY = e.clientY;

        function doResize(re) {
            el.style.width = Math.max(150, (startWidth + re.clientX - startX)) + 'px';
            el.style.height = Math.max(100, (startHeight + re.clientY - startY)) + 'px';
        }

        function stopResize() {
            window.removeEventListener('mousemove', doResize);
            window.removeEventListener('mouseup', stopResize);
            saveUserTools();
        }

        window.addEventListener('mousemove', doResize);
        window.addEventListener('mouseup', stopResize);
    };
}

window.onmousemove = (e) => {
    if (activeTool) {
        activeTool.style.left = (e.clientX - offset.x) + 'px';
        activeTool.style.top = (e.clientY - offset.y) + 'px';
    }
};

window.onmouseup = () => {
    if (activeTool) activeTool.style.zIndex = 50;
    activeTool = null;
};

function updatePerformance() {
    frames++;
    const now = performance.now();
    if (now > lastTime + 1000) {
        const fps = Math.round((frames * 1000) / (now - lastTime));
        perfBar.textContent = `FPS: ${fps}`;
        lastTime = now;
        frames = 0;
    }
}

function update() {
    if (isPaused) return;
    
    score += 0.1;
    scoreElement.textContent = Math.floor(score);

    stars.forEach(star => {
        star.y += star.speed;
        if (star.y > canvas.height) {
            star.y = 0;
            star.x = Math.random() * canvas.width;
        }
    });
}

function draw() {
    ctx.fillStyle = '#000814';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#ffffff';
    stars.forEach(star => {
        ctx.fillRect(star.x, star.y, star.size, star.size);
    });

    updatePerformance();

    requestAnimationFrame(() => {
        update();
        draw();
    });
}

draw();
