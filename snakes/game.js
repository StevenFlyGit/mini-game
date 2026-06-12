/**
 * Garden Snake (花园小蛇) - Game Logic
 * Fresh, elegant, particle-rich, and Web Audio synthesized sounds.
 */

// Detect if running inside pywebview client or Edge WebView2 container
function checkDesktopPlatform() {
    if (window.pywebview || (window.chrome && window.chrome.webview)) {
        document.documentElement.classList.add('platform-desktop');
        document.body.classList.add('platform-desktop');
    }
}
checkDesktopPlatform();
window.addEventListener('pywebviewready', checkDesktopPlatform);

// --- Constants & Config ---
const GRID_CELLS = 20; // 20x20 grid

// Speed mappings (tick interval in milliseconds)
const SPEED_CONFIG = {
    easy: 150,
    medium: 100,
    hard: 65
};

// Fruit types config
const FRUIT_TYPES = {
    ruby: {
        color: '#e69882',
        shadow: 'rgba(230, 152, 130, 0.4)',
        score: 10,
        name: 'cherry',
        weight: 0.7
    },
    blue: {
        color: '#93b3cc',
        shadow: 'rgba(147, 179, 204, 0.4)',
        score: 20,
        name: 'blueberry',
        weight: 0.2
    },
    gold: {
        color: '#e6c17e',
        shadow: 'rgba(230, 193, 126, 0.4)',
        score: 30,
        name: 'gold_pear',
        weight: 0.1
    }
};

// --- Game State Variables ---
let gameState = 'idle'; // 'idle', 'playing', 'paused', 'gameover'
let currentSpeed = SPEED_CONFIG.medium;
let speedMode = 'medium';
let gameMode = 'classic'; // 'classic', 'garden'
let score = 0;
let highScore = 0;
let snake = [];
let direction = { x: 0, y: 0 };
let nextDirection = { x: 0, y: 0 };
let food = null;
let obstacles = [];
let particles = [];
let lastTickTime = 0;
let animationFrameId = null;

// Sound variables
let audioCtx = null;
let soundEnabled = true;

// DOM Elements
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const currentScoreEl = document.getElementById('current-score');
const highScoreEl = document.getElementById('high-score');
const finalScoreEl = document.getElementById('final-score');
const newRecordTag = document.getElementById('new-record-tag');
const actionBtn = document.getElementById('action-btn');

// Overlays
const startOverlay = document.getElementById('start-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const gameOverOverlay = document.getElementById('game-over-overlay');

// Control toggles
const soundToggle = document.getElementById('sound-toggle');
const speedRadios = document.getElementsByName('game-speed');
const modeRadios = document.getElementsByName('game-mode');

// D-Pad buttons for mobile
const padUp = document.getElementById('pad-up');
const padDown = document.getElementById('pad-down');
const padLeft = document.getElementById('pad-left');
const padRight = document.getElementById('pad-right');

// Buttons
const startBtn = document.getElementById('start-btn');
const resumeBtn = document.getElementById('resume-btn');
const restartBtn = document.getElementById('restart-btn');

// --- Initialization ---
function init() {
    loadHighScore();
    setupEventListeners();
    setupCanvasDPI();
    drawInitialState();
}

// Crisp Canvas on Retina Screens
function setupCanvasDPI() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    
    // Set actual canvas resolution scaled by device pixel ratio
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    
    // Scale drawings back to fit CSS layout size
    ctx.scale(dpr, dpr);
    
    // Save logical width & height for drawing calculations
    canvas.logicalWidth = rect.width;
    canvas.logicalHeight = rect.height;
}

// Load High Score from LocalStorage
function loadHighScore() {
    const saved = localStorage.getItem('garden_snake_highscore');
    if (saved) {
        highScore = parseInt(saved, 10);
        updateScoreDisplay();
    }
}

// Save High Score
function saveHighScore() {
    localStorage.setItem('garden_snake_highscore', highScore.toString());
}

// Update DOM score boards
function updateScoreDisplay() {
    currentScoreEl.textContent = score.toString().padStart(3, '0');
    highScoreEl.textContent = highScore.toString().padStart(3, '0');
}

// Draw static board background before game starts
function drawInitialState() {
    ctx.clearRect(0, 0, canvas.logicalWidth, canvas.logicalHeight);
    drawDotGrid();
}

// --- Web Audio Synthesizer (Ambient Soft Chimes) ---
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playSynthesizedSound(type) {
    if (!soundEnabled) return;
    initAudio();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    const now = audioCtx.currentTime;

    switch (type) {
        case 'eat_ruby':
            // Cute soft high pluck
            createPluckNode(523.25, 0.08, 'sine'); // C5
            break;
            
        case 'eat_blue':
            // High slide chime
            createPluckNode(587.33, 0.06, 'sine'); // D5
            setTimeout(() => {
                createPluckNode(659.25, 0.08, 'sine'); // E5
            }, 50);
            break;
            
        case 'eat_gold':
            // Double ringing arpeggio
            createPluckNode(523.25, 0.08, 'triangle'); // C5
            setTimeout(() => {
                createPluckNode(659.25, 0.08, 'triangle'); // E5
            }, 60);
            setTimeout(() => {
                createPluckNode(783.99, 0.12, 'sine'); // G5
            }, 120);
            break;
            
        case 'crash':
            // Low soft organic thud
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(140, now);
            osc.frequency.exponentialRampToValueAtTime(40, now + 0.3);
            
            gain.gain.setValueAtTime(0.3, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
            
            osc.start(now);
            osc.stop(now + 0.4);
            break;
            
        case 'highscore':
            // Sparkly melody
            const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
            notes.forEach((freq, idx) => {
                setTimeout(() => {
                    createPluckNode(freq, 0.15, 'sine');
                }, idx * 100);
            });
            break;
    }
}

function createPluckNode(frequency, duration, type = 'sine') {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    
    osc.start(now);
    osc.stop(now + duration + 0.05);
}

// --- Particle System ---
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.radius = Math.random() * 3.5 + 1.5;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4;
        this.alpha = 1;
        this.life = Math.random() * 20 + 20; // frame count
        this.maxLife = this.life;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.95; // friction
        this.vy *= 0.95;
        this.life--;
        this.alpha = Math.max(0, this.life / this.maxLife);
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function createBurst(x, y, color) {
    const count = 18;
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function updateAndDrawParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        if (p.life <= 0) {
            particles.splice(i, 1);
        } else {
            p.draw();
        }
    }
}

// --- Game Controls and Setup ---

function startGame() {
    initAudio();
    hideAllOverlays();
    
    // Read selections
    speedMode = Array.from(speedRadios).find(r => r.checked).value;
    currentSpeed = SPEED_CONFIG[speedMode];
    gameMode = Array.from(modeRadios).find(r => r.checked).value;
    
    score = 0;
    updateScoreDisplay();
    newRecordTag.style.display = 'none';
    
    // Init Snake in middle heading Right
    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    
    // Set obstacles if garden mode is on
    obstacles = [];
    if (gameMode === 'garden') {
        generateObstacles();
    }
    
    generateFood();
    particles = [];
    
    gameState = 'playing';
    actionBtn.textContent = '暂停 Pause';
    actionBtn.removeAttribute('disabled');
    
    lastTickTime = performance.now();
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    animationFrameId = requestAnimationFrame(gameLoop);
}

function pauseGame() {
    if (gameState !== 'playing') return;
    gameState = 'paused';
    pauseOverlay.classList.add('active');
    actionBtn.textContent = '继续 Resume';
}

function resumeGame() {
    if (gameState !== 'paused') return;
    gameState = 'playing';
    pauseOverlay.classList.remove('active');
    actionBtn.textContent = '暂停 Pause';
    lastTickTime = performance.now();
}

function triggerGameOver() {
    gameState = 'gameover';
    playSynthesizedSound('crash');
    
    // Check and save High Score
    let isNewRecord = false;
    if (score > highScore) {
        highScore = score;
        saveHighScore();
        updateScoreDisplay();
        isNewRecord = true;
        setTimeout(() => {
            playSynthesizedSound('highscore');
        }, 300);
    }
    
    finalScoreEl.textContent = score;
    newRecordTag.style.display = isNewRecord ? 'inline-block' : 'none';
    
    gameOverOverlay.classList.add('active');
    actionBtn.textContent = '暂停 Pause';
    actionBtn.setAttribute('disabled', 'true');
}

function hideAllOverlays() {
    startOverlay.classList.remove('active');
    pauseOverlay.classList.remove('active');
    gameOverOverlay.classList.remove('active');
}

// Generate static boulders or plants for Garden mode
function generateObstacles() {
    // Generate 5-8 random single cells obstacles
    const count = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count; i++) {
        let obsX, obsY;
        let valid = false;
        
        while (!valid) {
            obsX = Math.floor(Math.random() * GRID_CELLS);
            obsY = Math.floor(Math.random() * GRID_CELLS);
            
            // Cannot spawn close to initial snake trajectory (middle row: 10, cols 5-15)
            const closeToSnakeStart = obsY === 10 && obsX >= 5 && obsX <= 15;
            
            // Cannot overlap with existing obstacles
            const overlap = obstacles.some(o => o.x === obsX && o.y === obsY);
            
            if (!closeToSnakeStart && !overlap) {
                valid = true;
            }
        }
        
        obstacles.push({ x: obsX, y: obsY });
    }
}

// Generate Food
function generateFood() {
    let foodX, foodY;
    let valid = false;
    
    // Decide fruit type based on probability
    const rand = Math.random();
    let type = 'ruby';
    if (rand < FRUIT_TYPES.gold.weight) {
        type = 'gold';
    } else if (rand < FRUIT_TYPES.gold.weight + FRUIT_TYPES.blue.weight) {
        type = 'blue';
    }
    
    while (!valid) {
        foodX = Math.floor(Math.random() * GRID_CELLS);
        foodY = Math.floor(Math.random() * GRID_CELLS);
        
        // Cannot spawn on top of snake body
        const hitSnake = snake.some(s => s.x === foodX && s.y === foodY);
        // Cannot spawn on top of obstacles
        const hitObstacle = obstacles.some(o => o.x === foodX && o.y === foodY);
        
        if (!hitSnake && !hitObstacle) {
            valid = true;
        }
    }
    
    food = {
        x: foodX,
        y: foodY,
        type: type,
        config: FRUIT_TYPES[type]
    };
}

// --- Input Handlers ---
function changeDirection(dx, dy) {
    if (gameState !== 'playing') return;
    
    // Prevent 180 degree turns (going backward into oneself)
    if (dx !== 0 && direction.x === -dx) return;
    if (dy !== 0 && direction.y === -dy) return;
    
    nextDirection = { x: dx, y: dy };
}

// Keyboard input
function handleKeyDown(e) {
    switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
            changeDirection(0, -1);
            e.preventDefault();
            break;
        case 'ArrowDown':
        case 's':
        case 'S':
            changeDirection(0, 1);
            e.preventDefault();
            break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
            changeDirection(-1, 0);
            e.preventDefault();
            break;
        case 'ArrowRight':
        case 'd':
        case 'D':
            changeDirection(1, 0);
            e.preventDefault();
            break;
        case ' ':
            // Spacebar Pause/Resume
            if (gameState === 'playing') {
                pauseGame();
            } else if (gameState === 'paused') {
                resumeGame();
            }
            e.preventDefault();
            break;
    }
}

// --- Main Loop & Calculations ---
function gameLoop(timestamp) {
    if (gameState !== 'playing') {
        // Continue loop to render particles even if game is over/paused/idle
        drawGame();
        animationFrameId = requestAnimationFrame(gameLoop);
        return;
    }

    const elapsed = timestamp - lastTickTime;
    
    if (elapsed >= currentSpeed) {
        // Move snake
        lastTickTime = timestamp;
        direction = nextDirection;
        
        // Calculate new head position
        const head = snake[0];
        const newHead = {
            x: head.x + direction.x,
            y: head.y + direction.y
        };
        
        // Check collisions (walls)
        if (newHead.x < 0 || newHead.x >= GRID_CELLS || newHead.y < 0 || newHead.y >= GRID_CELLS) {
            triggerGameOver();
            drawGame();
            animationFrameId = requestAnimationFrame(gameLoop);
            return;
        }
        
        // Check collisions (own body)
        const bitSelf = snake.some(s => s.x === newHead.x && s.y === newHead.y);
        if (bitSelf) {
            triggerGameOver();
            drawGame();
            animationFrameId = requestAnimationFrame(gameLoop);
            return;
        }
        
        // Check collisions (obstacles)
        const hitObstacle = obstacles.some(o => o.x === newHead.x && o.y === newHead.y);
        if (hitObstacle) {
            triggerGameOver();
            drawGame();
            animationFrameId = requestAnimationFrame(gameLoop);
            return;
        }
        
        // Insert new head at front
        snake.unshift(newHead);
        
        // Check if food eaten
        if (newHead.x === food.x && newHead.y === food.y) {
            // Score increment
            score += food.config.score;
            updateScoreDisplay();
            
            // Synthesizer Audio
            playSynthesizedSound('eat_' + food.type);
            
            // Create burst particles (relative canvas coordinate)
            const cellW = canvas.logicalWidth / GRID_CELLS;
            const cellH = canvas.logicalHeight / GRID_CELLS;
            const partX = (food.x + 0.5) * cellW;
            const partY = (food.y + 0.5) * cellH;
            createBurst(partX, partY, food.config.color);
            
            // Handle Blueberries effect (mini speed-up, dynamic)
            if (food.type === 'blue') {
                const baseSpeed = SPEED_CONFIG[speedMode];
                currentSpeed = Math.max(50, currentSpeed * 0.9); // temporary/accelerated step
                setTimeout(() => {
                    if (gameState === 'playing') {
                        currentSpeed = baseSpeed;
                    }
                }, 6000);
            }
            
            generateFood();
        } else {
            // Remove tail if didn't eat
            snake.pop();
        }
    }
    
    drawGame();
    animationFrameId = requestAnimationFrame(gameLoop);
}

// --- Render Functions ---
function drawGame() {
    // Clear canvas
    ctx.clearRect(0, 0, canvas.logicalWidth, canvas.logicalHeight);
    
    // 1. Draw dot background grid
    drawDotGrid();
    
    // 2. Draw Obstacles (if any)
    drawObstacles();
    
    // 3. Draw Food (if playing/paused)
    if (gameState === 'playing' || gameState === 'paused') {
        drawFoodItem();
    }
    
    // 4. Draw Snake
    drawSnakeBody();
    
    // 5. Draw Particles
    updateAndDrawParticles();
}

// Draw dotted grid (elegant, minimalist design)
function drawDotGrid() {
    const cellW = canvas.logicalWidth / GRID_CELLS;
    const cellH = canvas.logicalHeight / GRID_CELLS;
    
    ctx.fillStyle = 'rgba(47, 79, 63, 0.05)';
    for (let r = 0; r <= GRID_CELLS; r++) {
        for (let c = 0; c <= GRID_CELLS; c++) {
            ctx.beginPath();
            ctx.arc(c * cellW, r * cellH, 1, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// Draw obstacles (cute little round stones with detailing)
function drawObstacles() {
    const cellW = canvas.logicalWidth / GRID_CELLS;
    const cellH = canvas.logicalHeight / GRID_CELLS;
    
    obstacles.forEach(o => {
        const x = o.x * cellW + cellW/2;
        const y = o.y * cellH + cellH/2;
        const r = cellW/2.3;
        
        ctx.save();
        // Stone shadow
        ctx.shadowColor = 'rgba(47, 79, 63, 0.15)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
        
        // Base rock circle
        ctx.fillStyle = '#b5c4ba';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        
        // Stone highlight/texture detail
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#cbd8cf';
        ctx.beginPath();
        ctx.arc(x - r/3, y - r/3, r/3, 0, Math.PI*2);
        ctx.fill();
        
        ctx.restore();
    });
}

// Draw cute food item
function drawFoodItem() {
    if (!food) return;
    
    const cellW = canvas.logicalWidth / GRID_CELLS;
    const cellH = canvas.logicalHeight / GRID_CELLS;
    const x = food.x * cellW + cellW/2;
    const y = food.y * cellH + cellH/2;
    const r = cellW / 2.5;
    
    ctx.save();
    
    // Draw Fruit Shadow
    ctx.shadowColor = food.config.shadow;
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    
    ctx.fillStyle = food.config.color;
    
    if (food.type === 'ruby') {
        // Draw Cherry (cute circle + stem)
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        
        // Stem
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#6e9477';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x + r, y - r, r, Math.PI * 0.8, Math.PI * 1.3);
        ctx.stroke();
    } 
    else if (food.type === 'blue') {
        // Blueberry (smaller circle + tiny details)
        ctx.beginPath();
        ctx.arc(x, y, r * 0.95, 0, Math.PI * 2);
        ctx.fill();
        
        // Crown crown leaf
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#5c7a91';
        ctx.beginPath();
        ctx.moveTo(x - 2, y - r * 0.9);
        ctx.lineTo(x, y - r * 0.7);
        ctx.lineTo(x + 2, y - r * 0.9);
        ctx.fill();
    } 
    else if (food.type === 'gold') {
        // Gold pear shape
        ctx.beginPath();
        // Lower body
        ctx.arc(x, y + r*0.2, r * 0.9, 0, Math.PI * 2);
        // Upper head
        ctx.arc(x, y - r*0.3, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
        
        // Little leaf
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#81a88b';
        ctx.beginPath();
        ctx.ellipse(x + 2, y - r, 3, 5, Math.PI/4, 0, Math.PI*2);
        ctx.fill();
    }
    
    ctx.restore();
}

// Draw snake body with rounded gradients, cute eyes, and orientation
function drawSnakeBody() {
    if (snake.length === 0) return;
    
    const cellW = canvas.logicalWidth / GRID_CELLS;
    const cellH = canvas.logicalHeight / GRID_CELLS;
    
    // Draw body segments
    snake.forEach((segment, idx) => {
        const x = segment.x * cellW + cellW/2;
        const y = segment.y * cellH + cellH/2;
        
        // Size gradient: segments get slightly smaller towards the tail
        const ratio = (snake.length - idx) / snake.length;
        const radius = (cellW / 2.3) * (0.75 + ratio * 0.25);
        
        ctx.save();
        
        if (idx === 0) {
            // Draw head (sage green base)
            ctx.fillStyle = '#739a7b';
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw cute looking eyes
            drawSnakeEyes(x, y, radius);
        } else {
            // Draw body segment (pastel light mint green)
            // Color gradient along body
            ctx.fillStyle = `hsl(135, ${30 + ratio * 10}%, ${62 + (1 - ratio) * 10}%)`;
            
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.restore();
    });
}

function drawSnakeEyes(headX, headY, headRadius) {
    const pupilSize = 1.8;
    const eyeBgSize = 3.5;
    
    // Determine offset based on direction of travel
    let leftEye = { x: 0, y: 0 };
    let rightEye = { x: 0, y: 0 };
    let lookDir = { x: 0, y: 0 };
    
    const dx = direction.x;
    const dy = direction.y;
    
    // Positioning eyes perpendicular to velocity vector, and looking forward
    if (dx === 1) { // Moving Right
        leftEye = { x: headRadius * 0.3, y: -headRadius * 0.45 };
        rightEye = { x: headRadius * 0.3, y: headRadius * 0.45 };
        lookDir = { x: 1, y: 0 };
    } else if (dx === -1) { // Moving Left
        leftEye = { x: -headRadius * 0.3, y: headRadius * 0.45 };
        rightEye = { x: -headRadius * 0.3, y: -headRadius * 0.45 };
        lookDir = { x: -1, y: 0 };
    } else if (dy === 1) { // Moving Down
        leftEye = { x: headRadius * 0.45, y: headRadius * 0.3 };
        rightEye = { x: -headRadius * 0.45, y: headRadius * 0.3 };
        lookDir = { x: 0, y: 1 };
    } else if (dy === -1) { // Moving Up
        leftEye = { x: -headRadius * 0.45, y: -headRadius * 0.3 };
        rightEye = { x: headRadius * 0.45, y: -headRadius * 0.3 };
        lookDir = { x: 0, y: -1 };
    } else { // Idle initial state (defaulting to face right)
        leftEye = { x: headRadius * 0.3, y: -headRadius * 0.45 };
        rightEye = { x: headRadius * 0.3, y: headRadius * 0.45 };
        lookDir = { x: 1, y: 0 };
    }
    
    // Draw left eye white
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(headX + leftEye.x, headY + leftEye.y, eyeBgSize, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw right eye white
    ctx.beginPath();
    ctx.arc(headX + rightEye.x, headY + rightEye.y, eyeBgSize, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw pupils looking forward
    ctx.fillStyle = '#2d4538';
    ctx.beginPath();
    ctx.arc(headX + leftEye.x + lookDir.x * 0.8, headY + leftEye.y + lookDir.y * 0.8, pupilSize, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.beginPath();
    ctx.arc(headX + rightEye.x + lookDir.x * 0.8, headY + rightEye.y + lookDir.y * 0.8, pupilSize, 0, Math.PI * 2);
    ctx.fill();
}

// --- Event Listeners Setup ---
function setupEventListeners() {
    // Keyboard inputs
    window.addEventListener('keydown', handleKeyDown);
    
    // Screen buttons click handlers
    startBtn.addEventListener('click', startGame);
    resumeBtn.addEventListener('click', resumeGame);
    restartBtn.addEventListener('click', startGame);
    
    // Overlay actions or footer controls
    actionBtn.addEventListener('click', () => {
        if (gameState === 'playing') {
            pauseGame();
        } else if (gameState === 'paused') {
            resumeGame();
        }
    });
    
    // Settings change handlers
    soundToggle.addEventListener('change', (e) => {
        soundEnabled = e.target.checked;
    });
    
    // Realtime speed & mode adaptations
    speedRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            if (gameState === 'playing') {
                speedMode = e.target.value;
                currentSpeed = SPEED_CONFIG[speedMode];
            }
        });
    });
    
    // Window resize scaling recalculation
    window.addEventListener('resize', () => {
        setupCanvasDPI();
        drawGame();
    });
    
    // Mobile Virtual controls D-Pad
    padUp.addEventListener('click', () => changeDirection(0, -1));
    padDown.addEventListener('click', () => changeDirection(0, 1));
    padLeft.addEventListener('click', () => changeDirection(-1, 0));
    padRight.addEventListener('click', () => changeDirection(1, 0));
    
    // Touch gestures wrapper to prevent scroll issues while playing on mobile
    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
    }, { passive: false });
}

// --- Run App ---
document.addEventListener('DOMContentLoaded', init);
