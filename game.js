/**
 * G0344 - Darkness Agent
 * Basic 2D HTML5 Canvas Game Architecture
 */

const CONFIG = {
    WIDTH: 960,
    HEIGHT: 540,
    PLAYER_SPEED: 220,
    PLAYER_RADIUS: 14,
    GRID_SIZE: 48,
    COLORS: {
        BG: '#0d1017',
        GRID: '#151b26',
        WALL: '#1e293b',
        WALL_BORDER: '#334155',
        PLAYER: '#38bdf8',
        PLAYER_CORE: '#e0f2fe',
        FLASHLIGHT: 'rgba(56, 189, 248, 0.14)',
        TEXT_PRIMARY: '#f8fafc',
        TEXT_SECONDARY: '#94a3b8',
        ACCENT: '#38bdf8'
    }
};

const GameState = Object.freeze({
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED'
});

/**
 * Handles keyboard and mouse input state.
 */
class InputHandler {
    constructor(canvas) {
        this.keys = new Set();
        this.justPressed = new Set();
        this.mouse = { x: CONFIG.WIDTH / 2, y: CONFIG.HEIGHT / 2 };

        window.addEventListener('keydown', (e) => {
            const code = e.code;
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
                e.preventDefault();
            }
            if (!this.keys.has(code)) {
                this.justPressed.add(code);
            }
            this.keys.add(code);
        });

        window.addEventListener('keyup', (e) => {
            this.keys.delete(e.code);
        });

        canvas.addEventListener('mousemove', (e) => {
            const rect = canvas.getBoundingClientRect();
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            this.mouse.x = (e.clientX - rect.left) * scaleX;
            this.mouse.y = (e.clientY - rect.top) * scaleY;
        });
    }

    isDown(code) {
        return this.keys.has(code);
    }

    wasPressed(code) {
        return this.justPressed.has(code);
    }

    clearFrame() {
        this.justPressed.clear();
    }
}

/**
 * Represents the player agent.
 */
class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = CONFIG.PLAYER_RADIUS;
        this.speed = CONFIG.PLAYER_SPEED;
        this.angle = 0;
    }

    update(dt, input, bounds) {
        let dx = 0;
        let dy = 0;

        if (input.isDown('KeyW') || input.isDown('ArrowUp')) dy -= 1;
        if (input.isDown('KeyS') || input.isDown('ArrowDown')) dy += 1;
        if (input.isDown('KeyA') || input.isDown('ArrowLeft')) dx -= 1;
        if (input.isDown('KeyD') || input.isDown('ArrowRight')) dx += 1;

        if (dx !== 0 || dy !== 0) {
            const length = Math.hypot(dx, dy);
            dx /= length;
            dy /= length;
        }

        this.x += dx * this.speed * dt;
        this.y += dy * this.speed * dt;

        // Clamp within arena bounds
        this.x = Math.max(this.radius, Math.min(bounds.width - this.radius, this.x));
        this.y = Math.max(this.radius, Math.min(bounds.height - this.radius, this.y));

        // Aim toward mouse cursor
        this.angle = Math.atan2(input.mouse.y - this.y, input.mouse.x - this.x);
    }

    render(ctx) {
        // Vision / flashlight cone stub
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 170, -0.35, 0.35);
        ctx.closePath();
        ctx.fillStyle = CONFIG.COLORS.FLASHLIGHT;
        ctx.fill();

        // Agent body
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.COLORS.PLAYER;
        ctx.fill();

        // Inner core & direction indicator
        ctx.beginPath();
        ctx.arc(4, 0, this.radius * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.COLORS.PLAYER_CORE;
        ctx.fill();

        ctx.restore();
    }
}

/**
 * Basic world/level container.
 */
class World {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.obstacles = [
            { x: 180, y: 120, w: 96, h: 48 },
            { x: 680, y: 140, w: 48, h: 120 },
            { x: 240, y: 360, w: 140, h: 48 },
            { x: 600, y: 370, w: 96, h: 48 }
        ];
    }

    render(ctx) {
        // Background
        ctx.fillStyle = CONFIG.COLORS.BG;
        ctx.fillRect(0, 0, this.width, this.height);

        // Subtle tactical grid
        ctx.strokeStyle = CONFIG.COLORS.GRID;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= this.width; x += CONFIG.GRID_SIZE) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.height);
        }
        for (let y = 0; y <= this.height; y += CONFIG.GRID_SIZE) {
            ctx.moveTo(0, y);
            ctx.lineTo(this.width, y);
        }
        ctx.stroke();

        // Placeholder cover blocks
        for (const obs of this.obstacles) {
            ctx.fillStyle = CONFIG.COLORS.WALL;
            ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
            ctx.strokeStyle = CONFIG.COLORS.WALL_BORDER;
            ctx.lineWidth = 2;
            ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
        }
    }
}

/**
 * Main Game controller managing loop, state, and rendering.
 */
class Game {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.input = new InputHandler(canvas);
        this.world = new World(CONFIG.WIDTH, CONFIG.HEIGHT);
        this.player = new Player(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2);
        this.state = GameState.MENU;
        this.selectedLevel = 1;
        this.lastTime = 0;

        this.mainMenuEl = document.getElementById('main-menu');
        this.instructionsEl = document.getElementById('instructions-panel');
        this.bindMenuEvents();
    }

    bindMenuEvents() {
        const startBtn = document.getElementById('btn-start');
        const instructionsBtn = document.getElementById('btn-instructions');
        const backBtn = document.getElementById('btn-back-instructions');
        const levelCards = document.querySelectorAll('.level-card');

        startBtn.addEventListener('click', () => this.startGame());
        instructionsBtn.addEventListener('click', () => this.showInstructions());
        backBtn.addEventListener('click', () => this.hideInstructions());

        levelCards.forEach((card) => {
            card.addEventListener('click', () => {
                const levelId = Number(card.dataset.level);
                this.selectLevel(levelId, levelCards);
            });
        });
    }

    selectLevel(levelId, levelCards) {
        this.selectedLevel = levelId;
        levelCards.forEach((card) => {
            card.classList.toggle('active', Number(card.dataset.level) === levelId);
        });
    }

    startGame() {
        this.state = GameState.PLAYING;
        this.mainMenuEl.classList.add('hidden');
        this.instructionsEl.classList.add('hidden');
        this.player = new Player(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2);
    }

    showInstructions() {
        this.instructionsEl.classList.remove('hidden');
    }

    hideInstructions() {
        this.instructionsEl.classList.add('hidden');
    }

    start() {
        this.lastTime = performance.now();
        requestAnimationFrame((ts) => this.loop(ts));
    }

    loop(timestamp) {
        const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
        this.lastTime = timestamp;

        this.update(dt);
        this.render();
        this.input.clearFrame();

        requestAnimationFrame((ts) => this.loop(ts));
    }

    update(dt) {
        if (this.state === GameState.MENU) {
            if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
                this.startGame();
            }
            return;
        }

        if (this.input.wasPressed('KeyP') || this.input.wasPressed('Escape')) {
            this.state = this.state === GameState.PLAYING ? GameState.PAUSED : GameState.PLAYING;
            return;
        }

        if (this.state === GameState.PLAYING) {
            this.player.update(dt, this.input, {
                width: this.world.width,
                height: this.world.height
            });
        }
    }

    render() {
        this.world.render(this.ctx);
        this.player.render(this.ctx);

        if (this.state === GameState.PLAYING) {
            this.renderHUD();
        } else if (this.state === GameState.PAUSED) {
            this.renderOverlay('PAUSED', 'Press P or ESC to Resume');
        }
    }

    renderHUD() {
        const ctx = this.ctx;
        ctx.save();
        ctx.fillStyle = CONFIG.COLORS.TEXT_SECONDARY;
        ctx.font = '13px "Segoe UI", sans-serif';
        ctx.fillText(`Sector 0${this.selectedLevel}  |  WASD / Arrows: Move  |  Mouse: Aim  |  P / ESC: Pause`, 16, 24);
        ctx.restore();
    }

    renderOverlay(title, subtitle) {
        const ctx = this.ctx;
        ctx.save();
        ctx.fillStyle = 'rgba(7, 8, 13, 0.78)';
        ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

        ctx.textAlign = 'center';
        ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
        ctx.font = 'bold 36px "Segoe UI", sans-serif';
        ctx.fillText(title, CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 16);

        ctx.fillStyle = CONFIG.COLORS.ACCENT;
        ctx.font = '16px "Segoe UI", sans-serif';
        ctx.fillText(subtitle, CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 24);
        ctx.restore();
    }
}

window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    const game = new Game(canvas);
    game.start();
});
