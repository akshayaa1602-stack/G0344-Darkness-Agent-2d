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
        BG: '#080b12',
        FLOOR_ALT: '#0b101b',
        GRID: '#131c2e',
        WALL: '#1b263b',
        WALL_TOP: '#2a3a57',
        WALL_BORDER: '#3b5278',
        OBSTACLE: '#1e293b',
        OBSTACLE_BORDER: '#475569',
        SECURITY_FILL: 'rgba(239, 68, 68, 0.09)',
        SECURITY_BORDER: 'rgba(239, 68, 68, 0.45)',
        PLAYER: '#38bdf8',
        PLAYER_CORE: '#e0f2fe',
        FLASHLIGHT: 'rgba(56, 189, 248, 0.18)',
        TEXT_PRIMARY: '#f8fafc',
        TEXT_SECONDARY: '#94a3b8',
        ACCENT: '#38bdf8'
    }
};

const GameState = Object.freeze({
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    GAME_OVER: 'GAME_OVER',
    GAME_WON: 'GAME_WON'
});

/**
 * Reusable canvas rendering helpers.
 */
const RenderUtils = {
    clearCanvas(ctx, width, height) {
        ctx.clearRect(0, 0, width, height);
    },

    drawGrid(ctx, width, height, size, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= width; x += size) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (let y = 0; y <= height; y += size) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
    },

    drawRectWithBorder(ctx, x, y, w, h, fill, stroke, lineWidth = 1.5) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, w, h);
        if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lineWidth;
            ctx.strokeRect(x, y, w, h);
        }
    },

    drawRadialLight(ctx, x, y, radius, color) {
        const grad = ctx.createRadialGradient(x, y, 8, x, y, radius);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
    }
};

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

    update(dt, input, world) {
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

        const solids = [...world.walls, ...world.obstacles];

        // Move X and resolve collisions
        this.x += dx * this.speed * dt;
        this.x = Math.max(this.radius, Math.min(world.width - this.radius, this.x));
        for (const rect of solids) {
            this.resolveCircleRect(rect);
        }

        // Move Y and resolve collisions
        this.y += dy * this.speed * dt;
        this.y = Math.max(this.radius, Math.min(world.height - this.radius, this.y));
        for (const rect of solids) {
            this.resolveCircleRect(rect);
        }

        // Aim toward mouse cursor
        this.angle = Math.atan2(input.mouse.y - this.y, input.mouse.x - this.x);
    }

    resolveCircleRect(rect) {
        const closestX = Math.max(rect.x, Math.min(this.x, rect.x + rect.w));
        const closestY = Math.max(rect.y, Math.min(this.y, rect.y + rect.h));
        const distX = this.x - closestX;
        const distY = this.y - closestY;
        const distSq = distX * distX + distY * distY;

        if (distSq < this.radius * this.radius && distSq > 0) {
            const dist = Math.sqrt(distSq);
            const overlap = this.radius - dist;
            this.x += (distX / dist) * overlap;
            this.y += (distY / dist) * overlap;
        }
    }

    render(ctx) {
        // Vision / flashlight cone with soft radial gradient
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        const coneGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, 190);
        coneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
        coneGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.10)');
        coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 190, -0.36, 0.36);
        ctx.closePath();
        ctx.fillStyle = coneGrad;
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
 * Dark secret facility environment with floors, walls, corridors,
 * security areas, clearly visible obstacles, and lighting effects.
 */
class World {
    constructor(width, height) {
        this.width = width;
        this.height = height;

        // Facility perimeter & interior corridor walls
        this.walls = [
            // Outer perimeter
            { x: 0, y: 0, w: width, h: 16 },
            { x: 0, y: height - 16, w: width, h: 16 },
            { x: 0, y: 0, w: 16, h: height },
            { x: width - 16, y: 0, w: 16, h: height },

            // West wing / Entry airlock partition
            { x: 240, y: 16, w: 20, h: 176 },
            { x: 240, y: 288, w: 20, h: 236 },

            // Central corridor dividers
            { x: 480, y: 144, w: 20, h: 144 },
            { x: 480, y: 384, w: 20, h: 140 },

            // East security vault walls
            { x: 700, y: 16, w: 20, h: 224 },
            { x: 700, y: 336, w: 20, h: 188 }
        ];

        // Clearly visible cover obstacles (crates, server racks, pillars)
        this.obstacles = [
            { x: 96, y: 96, w: 64, h: 48, label: 'CRATE' },
            { x: 96, y: 384, w: 64, h: 48, label: 'CRATE' },
            { x: 336, y: 96, w: 80, h: 40, label: 'SERVER' },
            { x: 336, y: 384, w: 80, h: 40, label: 'SERVER' },
            { x: 560, y: 216, w: 64, h: 64, label: 'PILLAR' },
            { x: 800, y: 112, w: 72, h: 48, label: 'VAULT' },
            { x: 800, y: 380, w: 72, h: 48, label: 'VAULT' }
        ];

        // Marked security / restricted zones
        this.securityAreas = [
            { x: 288, y: 192, w: 160, h: 144, label: 'SEC-A' },
            { x: 720, y: 192, w: 224, h: 192, label: 'RESTRICTED' }
        ];

        // Ambient facility overhead lights
        this.lights = [
            { x: 128, y: 240, r: 150, color: 'rgba(56, 189, 248, 0.08)' },
            { x: 368, y: 264, r: 160, color: 'rgba(239, 68, 68, 0.08)' },
            { x: 592, y: 120, r: 150, color: 'rgba(56, 189, 248, 0.07)' },
            { x: 832, y: 288, r: 180, color: 'rgba(239, 68, 68, 0.10)' }
        ];
    }

    render(ctx) {
        // Base facility floor
        ctx.fillStyle = CONFIG.COLORS.BG;
        ctx.fillRect(0, 0, this.width, this.height);

        // Alternating floor panels for depth
        ctx.fillStyle = CONFIG.COLORS.FLOOR_ALT;
        for (let x = 0; x < this.width; x += CONFIG.GRID_SIZE * 2) {
            for (let y = 0; y < this.height; y += CONFIG.GRID_SIZE * 2) {
                ctx.fillRect(x, y, CONFIG.GRID_SIZE, CONFIG.GRID_SIZE);
                ctx.fillRect(x + CONFIG.GRID_SIZE, y + CONFIG.GRID_SIZE, CONFIG.GRID_SIZE, CONFIG.GRID_SIZE);
            }
        }

        // Tactical grid lines
        RenderUtils.drawGrid(ctx, this.width, this.height, CONFIG.GRID_SIZE, CONFIG.COLORS.GRID);

        // Security areas
        for (const zone of this.securityAreas) {
            ctx.fillStyle = CONFIG.COLORS.SECURITY_FILL;
            ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
            ctx.strokeStyle = CONFIG.COLORS.SECURITY_BORDER;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
            ctx.setLineDash([]);

            ctx.fillStyle = 'rgba(248, 113, 113, 0.55)';
            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            ctx.fillText(zone.label, zone.x + 8, zone.y + 18);
        }

        // Overhead facility lighting pools
        for (const light of this.lights) {
            RenderUtils.drawRadialLight(ctx, light.x, light.y, light.r, light.color);
        }

        // Clearly visible obstacles
        for (const obs of this.obstacles) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.fillRect(obs.x + 4, obs.y + 4, obs.w, obs.h);
            RenderUtils.drawRectWithBorder(
                ctx, obs.x, obs.y, obs.w, obs.h,
                CONFIG.COLORS.OBSTACLE, CONFIG.COLORS.OBSTACLE_BORDER, 2
            );
        }

        // Facility walls
        for (const wall of this.walls) {
            RenderUtils.drawRectWithBorder(
                ctx, wall.x, wall.y, wall.w, wall.h,
                CONFIG.COLORS.WALL, CONFIG.COLORS.WALL_BORDER, 1.5
            );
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
        this.player = new Player(80, CONFIG.HEIGHT / 2);
        this.state = GameState.MENU;
        this.selectedLevel = 1;
        this.maxLevel = 3;
        this.lastTime = 0;
        this.rafId = null;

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

    setState(newState) {
        this.state = newState;
        const showMenu = newState === GameState.MENU;
        this.mainMenuEl.classList.toggle('hidden', !showMenu);
        if (!showMenu) {
            this.instructionsEl.classList.add('hidden');
        }
    }

    startGame() {
        this.player = new Player(80, CONFIG.HEIGHT / 2);
        this.setState(GameState.PLAYING);
    }

    nextLevel() {
        if (this.selectedLevel < this.maxLevel) {
            this.selectLevel(this.selectedLevel + 1, document.querySelectorAll('.level-card'));
            this.startGame();
        } else {
            this.setState(GameState.GAME_WON);
        }
    }

    returnToMenu() {
        this.setState(GameState.MENU);
    }

    showInstructions() {
        this.instructionsEl.classList.remove('hidden');
    }

    hideInstructions() {
        this.instructionsEl.classList.add('hidden');
    }

    start() {
        if (this.rafId !== null) return;
        this.lastTime = performance.now();
        this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    loop(timestamp) {
        const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
        this.lastTime = timestamp;

        this.update(dt);
        this.render();
        this.input.clearFrame();

        this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    update(dt) {
        switch (this.state) {
            case GameState.MENU:
                if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
                    this.startGame();
                }
                break;

            case GameState.PLAYING:
                if (this.input.wasPressed('KeyP') || this.input.wasPressed('Escape')) {
                    this.setState(GameState.PAUSED);
                    return;
                }
                this.player.update(dt, this.input, this.world);
                break;

            case GameState.PAUSED:
                if (this.input.wasPressed('KeyP') || this.input.wasPressed('Escape')) {
                    this.setState(GameState.PLAYING);
                } else if (this.input.wasPressed('KeyM')) {
                    this.returnToMenu();
                }
                break;

            case GameState.LEVEL_COMPLETE:
                if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
                    this.nextLevel();
                } else if (this.input.wasPressed('KeyM')) {
                    this.returnToMenu();
                }
                break;

            case GameState.GAME_OVER:
                if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
                    this.startGame();
                } else if (this.input.wasPressed('KeyM')) {
                    this.returnToMenu();
                }
                break;

            case GameState.GAME_WON:
                if (this.input.wasPressed('Enter') || this.input.wasPressed('Space') || this.input.wasPressed('KeyM')) {
                    this.returnToMenu();
                }
                break;
        }
    }

    render() {
        RenderUtils.clearCanvas(this.ctx, CONFIG.WIDTH, CONFIG.HEIGHT);
        this.world.render(this.ctx);
        this.player.render(this.ctx);

        switch (this.state) {
            case GameState.PLAYING:
                this.renderHUD();
                break;
            case GameState.PAUSED:
                this.renderOverlay('PAUSED', 'Press P / ESC to Resume  |  M for Menu');
                break;
            case GameState.LEVEL_COMPLETE:
                this.renderOverlay(`SECTOR 0${this.selectedLevel} COMPLETE`, 'Press ENTER for Next Sector  |  M for Menu');
                break;
            case GameState.GAME_OVER:
                this.renderOverlay('MISSION FAILED', 'Press ENTER to Retry  |  M for Menu');
                break;
            case GameState.GAME_WON:
                this.renderOverlay('ALL SECTORS CLEARED', 'Press ENTER or M for Main Menu');
                break;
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
