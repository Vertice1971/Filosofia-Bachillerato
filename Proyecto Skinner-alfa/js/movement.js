
// movement.js
// Caja de Skinner: exploración espontánea sin aprendizaje.
// Compatible con main.js y Skinner.html.

window.Movement = {

    // =============================================
    // CONFIGURACIÓN GENERAL
    // =============================================

    config: {
        pausaMin: 300,
        pausaMax: 1500,
        marchaMin: 4000,
        marchaMax: 8000,

        velocidad: 16,

        probabilidadPalanca: 0.25,
        duracionPulsacion: 400,
        margenPalanca: 10,
        descansoPalanca: 600,

        margenComedero: 6,
        duracionComida: 5000,

        tick: 40
    },

    // =============================================
    // VARIABLES DE ESTADO
    // =============================================

    direction: 1,
    mouseMoving: false,
    movementInterval: null,

    phase: 'idle',
    remaining: 0,

    leverCooldown: 0,
    leverPulseRemaining: 0,

    lastTick: null,

    position: 10,
    minLeft: 5,
    maxLeft: 95,

    initialized: false,

    // =============================================
    // NÚMEROS ALEATORIOS
    // =============================================

    getRandomInt(min, max) {
        return Math.floor(
            Math.random() * (max - min + 1)
        ) + min;
    },

    // =============================================
    // INICIALIZACIÓN
    // =============================================

    initialize() {

        if (this.initialized) return;

        this.mouse =
            document.getElementById('mouse');

        this.box =
            document.getElementById('skinnerBox');

        this.palanca =
            document.getElementById('palanca');

        this.comedero =
            document.getElementById('comedero');

        if (
            !this.mouse ||
            !this.box ||
            !this.palanca ||
            !this.comedero ||
            !window.Main
        ) {
            console.error(
                'No se pudo inicializar Movement.'
            );

            return;
        }

        this.initialized = true;

        const initial =
            parseFloat(this.mouse.style.left);

        this.position =
            Number.isFinite(initial)
                ? initial
                : 10;

        // Evita retrasos provocados por
        // las transiciones CSS horizontales.

        this.mouse.style.transition = 'none';

        this.mouse.style.left =
            `${this.position}%`;

        window.Main.setInitialMouseDirection();

        this.updateBounds();

        this.startRandomMovement();

        this.setMoveInterval();

        // Recalcula los límites si cambia
        // el tamaño de la ventana.

        window.addEventListener('resize', () => {

            this.updateBounds();
        });

        // Evita saltos temporales al regresar
        // a una pestaña que estaba oculta.

        document.addEventListener(
            'visibilitychange',
            () => {

                this.lastTick = performance.now();
            }
        );
    },

    // =============================================
    // LÍMITES DEL DESPLAZAMIENTO
    // =============================================

    updateBounds() {

        const box =
            this.box.getBoundingClientRect();

        const mouse =
            this.mouse.getBoundingClientRect();

        const width =
            this.mouse.offsetParent?.clientWidth ||
            this.box.clientWidth ||
            box.width;

        if (
            width <= 0 ||
            mouse.width <= 0
        ) return;

        const low =
            this.position +
            (box.left + 3 - mouse.left)
            * 100 / width;

        const high =
            this.position +
            (box.right - 3 - mouse.right)
            * 100 / width;

        if (
            Number.isFinite(low) &&
            Number.isFinite(high) &&
            low < high
        ) {

            this.minLeft = Math.max(0, low);

            this.maxLeft = Math.min(100, high);

            if (this.minLeft > this.maxLeft) {

                this.minLeft = 5;
                this.maxLeft = 95;
            }
        }

        this.setPosition(this.position);
    },

    // =============================================
    // POSICIÓN DEL RATÓN
    // =============================================

    setPosition(value) {

        this.position = Math.max(
            this.minLeft,
            Math.min(this.maxLeft, value)
        );

        this.mouse.style.left =
            `${this.position}%`;
    },

    // =============================================
    // INICIO DE UNA FASE DE DESCANSO
    // =============================================

    startRandomMovement() {

        this.phase = 'idle';

        this.mouseMoving = false;

        this.remaining = this.getRandomInt(
            this.config.pausaMin,
            this.config.pausaMax
        );
    },

    // =============================================
    // TEMPORIZADOR ÚNICO DE MOVIMIENTO
    // =============================================

    setMoveInterval() {

        if (this.movementInterval !== null) {

            clearInterval(this.movementInterval);
        }

        this.lastTick = performance.now();

        this.movementInterval = setInterval(

            () => this.tick(),

            this.config.tick
        );
    },

    // =============================================
    // CAMBIO DE VELOCIDAD
    // =============================================

    updateMoveSpeed() {

        this.lastTick = performance.now();
    },

    // =============================================
    // RELOJ GENERAL DE LA SIMULACIÓN
    // =============================================

    tick() {

        const now = performance.now();

        const elapsed = Math.max(
            0,
            Math.min(
                120,
                now - (this.lastTick ?? now)
            )
        );

        this.lastTick = now;

        if (document.hidden) return;

        let pending =
            elapsed * (window.Main.currentSpeed || 1);

        // Divide el tiempo en pequeños pasos.
        // Evita saltarse dispositivos a velocidades
        // de simulación elevadas.

        while (pending > 0) {

            const dt = Math.min(pending, 40);

            this.step(dt);

            pending -= dt;
        }
    },

    // =============================================
    // GESTIÓN DE CADA PASO DE LA SIMULACIÓN
    // =============================================

    step(dt) {

        const main = window.Main;

        // -----------------------------------------
        // RETORNO AUTOMÁTICO DE LA PALANCA
        // -----------------------------------------

        if (this.leverPulseRemaining > 0) {

            this.leverPulseRemaining = Math.max(
                0,
                this.leverPulseRemaining - dt
            );

            if (
                this.leverPulseRemaining === 0 &&
                main.deviceStates.palanca.active
            ) {

                main.handlePalancaActivation(false);
            }
        }

        // -----------------------------------------
        // ENFRIAMIENTO DE LA PALANCA
        // -----------------------------------------

        this.leverCooldown = Math.max(
            0,
            this.leverCooldown - dt
        );

        main.cooldownStates.palanca =
            this.leverCooldown > 0;

        this.remaining -= dt;

        // -----------------------------------------
        // FASE DE ALIMENTACIÓN
        // -----------------------------------------

        if (this.phase === 'eating') {

            // Si el experimentador retira el alimento,
            // se interrumpe la alimentación.

            if (!main.deviceStates.comedero.active) {

                this.interruptEating();

                return;
            }

            // Si termina el tiempo de alimentación,
            // se registra una ración consumida.

            if (this.remaining <= 0) {

                this.finishEating();
            }

            return;
        }

        // -----------------------------------------
        // FASE DE DESCANSO
        // -----------------------------------------

        if (this.phase === 'idle') {

            if (this.remaining <= 0) {

                this.phase = 'moving';

                this.mouseMoving = true;

                this.remaining =
                    this.getRandomInt(
                        this.config.marchaMin,
                        this.config.marchaMax
                    );
            }

        } else {

            // -------------------------------------
            // FASE DE DESPLAZAMIENTO
            // -------------------------------------

            this.moveMouse(dt);

            if (this.remaining <= 0) {

                this.startRandomMovement();
            }
        }

        // -----------------------------------------
        // COMPROBACIÓN DEL COMEDERO
        // -----------------------------------------

        if (
            main.deviceStates.comedero.active &&
            this.checkCollision(
                this.mouse,
                this.comedero
            )
        ) {

            this.stopToEat(
                this.mouse,
                this.comedero
            );

            return;
        }

        // -----------------------------------------
        // COMPROBACIÓN DE LA PALANCA
        // -----------------------------------------

        this.handlePalancaInteraction();
    },

    // =============================================
    // DESPLAZAMIENTO HORIZONTAL
    // =============================================

    moveMouse(dt = this.config.tick) {

        let next =
            this.position +
            this.direction *
            this.config.velocidad *
            dt / 1000;

        // Extremo derecho.

        if (next >= this.maxLeft) {

            next = this.maxLeft;

            this.direction = -1;

            window.Main.setInitialMouseDirection();

        // Extremo izquierdo.

        } else if (next <= this.minLeft) {

            next = this.minLeft;

            this.direction = 1;

            window.Main.setInitialMouseDirection();
        }

        this.setPosition(next);
    },

    // =============================================
    // INTERACCIÓN ESPONTÁNEA CON LA PALANCA
    // =============================================

    handlePalancaInteraction() {

        const main = window.Main;

        const mouse =
            this.mouse.getBoundingClientRect();

        const lever =
            this.palanca.getBoundingClientRect();

        const margin =
            this.config.margenPalanca;

        // Se comprueba el contacto horizontal.
        // La altura gráfica de la palanca no
        // impide que el ratón pueda accionarla.

        const contact =
            lever.width > 0 &&
            mouse.width > 0 &&
            mouse.right >= lever.left - margin &&
            mouse.left <= lever.right + margin;

        // Cuando abandona la zona de contacto,
        // puede producirse un nuevo encuentro.

        if (!contact) {

            main.palancaTouched = false;

            return;
        }

        // Una sola decisión por encuentro.
        // No se repite mientras siga junto a ella.

        if (main.palancaTouched) return;

        main.palancaTouched = true;

        // Determina si el ratón pulsa la palanca.

        const actuated =
            this.leverCooldown <= 0 &&
            !main.deviceStates.palanca.active &&
            Math.random() <
                this.config.probabilidadPalanca;

        // Registra los contactos, tanto si pulsa
        // la palanca como si no lo hace.

        main.logEvent(

            'Contacto con palanca',

            actuated
                ? 'Accionamiento'
                : 'Sin accionamiento'
        );

        if (!actuated) return;

        // Pulsación momentánea.
        // main.js contabiliza una respuesta operante.

        main.handlePalancaActivation(true);

        this.leverPulseRemaining =
            this.config.duracionPulsacion;

        this.leverCooldown =
            this.config.descansoPalanca;

        main.cooldownStates.palanca = true;
    },

    // =============================================
    // DETECCIÓN DE CONTACTO CON EL COMEDERO
    // =============================================

    checkCollision(mouse, device) {

        const a =
            mouse.getBoundingClientRect();

        const b =
            device.getBoundingClientRect();

        const m =
            this.config.margenComedero;

        return (

            a.width > 0 &&

            b.width > 0 &&

            b.height > 0 &&

            a.right >= b.left - m &&

            a.left <= b.right + m &&

            a.bottom >= b.top - m &&

            a.top <= b.bottom + m
        );
    },

    // =============================================
    // INICIO DE LA ALIMENTACIÓN
    // =============================================

    stopToEat(mouse, comedero) {

        if (this.phase === 'eating') return;

        if (!window.Main.deviceStates.comedero.active) {
            return;
        }

        this.phase = 'eating';

        this.mouseMoving = false;

        this.remaining =
            this.config.duracionComida;

        const a =
            mouse.getBoundingClientRect();

        const b =
            comedero.getBoundingClientRect();

        const width =
            mouse.offsetParent?.clientWidth ||
            this.box.clientWidth;

        // Coloca el hocico del ratón
        // junto al centro del comedero.

        if (width > 0) {

            const center =
                (b.left + b.right) / 2;

            const nose =
                this.direction === 1
                    ? a.right
                    : a.left;

            this.setPosition(

                this.position +

                (center - nose) * 100 / width
            );
        }

        // Aplica la animación de alimentación.

        mouse.classList.remove(

            'looking-left',

            'looking-right'
        );

        mouse.classList.add(

            this.direction === 1
                ? 'eating-right'
                : 'eating-left'
        );

        // Registra el comienzo de la alimentación.

        window.Main.logEvent(

            'Detención para Comer',

            {
                dirección:
                    this.direction === 1
                        ? 'derecha'
                        : 'izquierda',

                posición:
                    `${this.position.toFixed(2)}%`
            }
        );

        window.Main.updateInstructions(

            'El ratón está comiendo.'
        );
    },

    // =============================================
    // RESTAURACIÓN DE LA POSTURA DEL RATÓN
    // =============================================

    restoreMousePosture() {

        this.mouse.classList.remove(

            'eating-right',

            'eating-left'
        );

        window.Main.setInitialMouseDirection();
    },

    // =============================================
    // INTERRUPCIÓN DE LA ALIMENTACIÓN
    // =============================================

    interruptEating() {

        if (this.phase !== 'eating') return;

        // No se contabiliza ninguna ración consumida
        // porque la alimentación no ha finalizado.

        this.restoreMousePosture();

        window.Main.logEvent(

            'Alimentación interrumpida',

            'comedero'
        );

        window.Main.updateInstructions(

            'Se ha interrumpido la alimentación.'
        );

        this.startRandomMovement();
    },

    // =============================================
    // FINALIZACIÓN DE LA ALIMENTACIÓN
    // =============================================

    finishEating() {

        if (this.phase !== 'eating') return;

        const main = window.Main;

        // Comprueba que todavía hay alimento.

        if (!main.deviceStates.comedero.active) {

            this.interruptEating();

            return;
        }

        // Registra una ración efectivamente consumida.
        // El contador se gestiona desde main.js.

        main.registerFoodConsumed();

        // Recupera la postura normal.

        this.restoreMousePosture();

        // Retira el alimento consumido.

        main.automateDevice(

            'comedero',

            false
        );

        main.updateInstructions(

            'El ratón ha consumido una ración.'
        );

        // Reanuda el comportamiento exploratorio.

        this.startRandomMovement();
    }
};

// =============================================
// INICIALIZACIÓN AL CARGAR LA PÁGINA
// =============================================

document.addEventListener(

    'DOMContentLoaded',

    () => window.Movement.initialize()
);

// =============================================
// COMPATIBILIDAD CON MAIN.JS
// =============================================

window.updateMoveSpeed =

    window.Movement.updateMoveSpeed.bind(
        window.Movement
    );
