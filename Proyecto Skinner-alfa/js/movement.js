// movement.js — Exploración espontánea (sin aprendizaje).
// Compatible con Main y con los identificadores del HTML original.
window.Movement = {
    config: {
        pausaMin: 300, pausaMax: 1500,
        marchaMin: 4000, marchaMax: 8000,
        velocidad: 16,             // % de la anchura de la caja por segundo simulado
        probabilidadPalanca: 0.70, // una sola decisión aleatoria por encuentro
        margenPalanca: 10,         // píxeles a cada lado, sobre el eje horizontal
        margenComedero: 6,
        descansoPalanca: 600,      // milisegundos simulados
        duracionComida: 5000,
        tick: 40
    },
    direction: 1,
    mouseMoving: false,
    movementInterval: null,
    phase: 'idle',
    remaining: 0,
    leverCooldown: 0,
    lastTick: null,
    position: 10,
    minLeft: 5,
    maxLeft: 95,
    initialized: false,

    getRandomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    },

    initialize() {
        if (this.initialized) return;
        this.mouse = document.getElementById('mouse');
        this.box = document.getElementById('skinnerBox');
        this.palanca = document.getElementById('palanca');
        this.comedero = document.getElementById('comedero');
        if (!this.mouse || !this.box || !this.palanca || !this.comedero || !window.Main) return;
        this.initialized = true;
        const initial = parseFloat(this.mouse.style.left);
        this.position = Number.isFinite(initial) ? initial : 10;
        // Evita que una transición CSS de left retrase la detección de contactos.
        this.mouse.style.transition = 'none';
        this.mouse.style.left = `${this.position}%`;
        window.Main.setInitialMouseDirection();
        this.updateBounds();
        this.startRandomMovement();
        this.setMoveInterval();
        window.addEventListener('resize', () => this.updateBounds());
        document.addEventListener('visibilitychange', () => { this.lastTick = performance.now(); });
    },

    updateBounds() {
        const box = this.box.getBoundingClientRect();
        const mouse = this.mouse.getBoundingClientRect();
        const width = this.mouse.offsetParent?.clientWidth || this.box.clientWidth || box.width;
        if (width <= 0 || mouse.width <= 0) return;
        // Deriva los límites a partir de la geometría real: funciona también con translateX.
        const low = this.position + (box.left + 3 - mouse.left) * 100 / width;
        const high = this.position + (box.right - 3 - mouse.right) * 100 / width;
        if (Number.isFinite(low) && Number.isFinite(high) && low < high) {
            this.minLeft = Math.max(0, low);
            this.maxLeft = Math.min(100, high);
            if (this.minLeft > this.maxLeft) { this.minLeft = 5; this.maxLeft = 95; }
        }
        this.setPosition(this.position);
    },

    setPosition(value) {
        this.position = Math.max(this.minLeft, Math.min(this.maxLeft, value));
        this.mouse.style.left = `${this.position}%`;
    },

    startRandomMovement() {
        this.phase = 'idle';
        this.mouseMoving = false;
        this.remaining = this.getRandomInt(this.config.pausaMin, this.config.pausaMax);
    },

    setMoveInterval() {
        if (this.movementInterval !== null) clearInterval(this.movementInterval);
        this.lastTick = performance.now();
        this.movementInterval = setInterval(() => this.tick(), this.config.tick);
    },

    updateMoveSpeed() {
        // Main cambia currentSpeed antes de llamar a este método.
        // No reinicia las fases ni crea nuevos temporizadores.
        this.lastTick = performance.now();
    },

    tick() {
        const now = performance.now();
        const elapsed = Math.max(0, Math.min(120, now - (this.lastTick ?? now)));
        this.lastTick = now;
        if (document.hidden) return;
        let pending = elapsed * (window.Main.currentSpeed || 1);
        // Subpasos pequeños: no se salta un dispositivo al usar 2x o 4x.
        while (pending > 0) {
            const dt = Math.min(pending, 40);
            this.step(dt);
            pending -= dt;
        }
    },

    step(dt) {
        this.leverCooldown = Math.max(0, this.leverCooldown - dt);
        window.Main.cooldownStates.palanca = this.leverCooldown > 0;
        this.remaining -= dt;
        if (this.phase === 'eating') {
            if (this.remaining <= 0) this.finishEating();
            return;
        }
        if (this.phase === 'idle') {
            if (this.remaining <= 0) {
                this.phase = 'moving';
                this.mouseMoving = true;
                this.remaining = this.getRandomInt(this.config.marchaMin, this.config.marchaMax);
            }
        } else {
            this.moveMouse(dt);
            if (this.remaining <= 0) this.startRandomMovement();
        }
        // Puede empezar a comer incluso si estaba parado al activarse el comedero.
        if (window.Main.deviceStates.comedero.active && this.checkCollision(this.mouse, this.comedero)) {
            this.stopToEat(this.mouse, this.comedero);
            return;
        }
        this.handlePalancaInteraction();
    },

    moveMouse(dt = this.config.tick) {
        let next = this.position + this.direction * this.config.velocidad * dt / 1000;
        if (next >= this.maxLeft) {
            next = this.maxLeft;
            this.direction = -1;
            window.Main.setInitialMouseDirection();
        } else if (next <= this.minLeft) {
            next = this.minLeft;
            this.direction = 1;
            window.Main.setInitialMouseDirection();
        }
        this.setPosition(next);
    },

    handlePalancaInteraction() {
        const main = window.Main;
        const mouse = this.mouse.getBoundingClientRect();
        const lever = this.palanca.getBoundingClientRect();
        const margin = this.config.margenPalanca;
        // El ratón solo se desplaza horizontalmente. La altura dibujada de la
        // palanca no debe impedir el contacto cuando pasa por su zona de alcance.
        const contact = lever.width > 0 && mouse.width > 0 &&
            mouse.right >= lever.left - margin && mouse.left <= lever.right + margin;
        if (!contact) {
            main.palancaTouched = false;
            return;
        }
        if (main.palancaTouched) return;
        main.palancaTouched = true; // Un encuentro, una sola decisión, incluso si falla.
        const actuated = this.leverCooldown <= 0 && Math.random() < this.config.probabilidadPalanca;
        main.logEvent('Contacto con palanca', actuated ? 'Accionamiento' : 'Sin accionamiento');
        if (!actuated) return;
        // Se conserva el comportamiento de activación/desactivación del Main original.
        main.handlePalancaActivation(!main.deviceStates.palanca.active);
        this.leverCooldown = this.config.descansoPalanca;
        main.cooldownStates.palanca = true;
    },

    checkCollision(mouse, device) {
        const a = mouse.getBoundingClientRect();
        const b = device.getBoundingClientRect();
        const m = this.config.margenComedero;
        return a.width > 0 && b.width > 0 && b.height > 0 &&
            a.right >= b.left - m && a.left <= b.right + m &&
            a.bottom >= b.top - m && a.top <= b.bottom + m;
    },

    stopToEat(mouse, comedero) {
        if (this.phase === 'eating') return;
        this.phase = 'eating';
        this.mouseMoving = false;
        this.remaining = this.config.duracionComida;
        const a = mouse.getBoundingClientRect();
        const b = comedero.getBoundingClientRect();
        const width = mouse.offsetParent?.clientWidth || this.box.clientWidth;
        if (width > 0) {
            const center = (b.left + b.right) / 2;
            const nose = this.direction === 1 ? a.right : a.left;
            this.setPosition(this.position + (center - nose) * 100 / width);
        }
        mouse.classList.remove('looking-left', 'looking-right');
        mouse.classList.add(this.direction === 1 ? 'eating-right' : 'eating-left');
        window.Main.logEvent('Detención para Comer', {
            dirección: this.direction === 1 ? 'derecha' : 'izquierda',
            posición: `${this.position.toFixed(2)}%`
        });
    },

    finishEating() {
        this.mouse.classList.remove('eating-right', 'eating-left');
        window.Main.setInitialMouseDirection();
        if (window.Main.deviceStates.comedero.active) {
            window.Main.automateDevice('comedero', false); // Main registra la desactivación.
        }
        this.startRandomMovement();
    }
};

document.addEventListener('DOMContentLoaded', () => window.Movement.initialize());
window.updateMoveSpeed = window.Movement.updateMoveSpeed.bind(window.Movement);
