// main.js — Caja de Skinner
// Fase 1: contingencias ambientales sin aprendizaje.

window.Main = {
    pressCount: 0,
    foodSuppliedCount: 0,
    foodCount: 0,
    rewardCount: 0,     // Reservado para learning.js
    punishmentCount: 0, // Reservado para learning.js
    utCount: 0,
    currentSpeed: 1,
    nextSong: 'css/macarena.mp3',

    // Estados y modos de activación de los dispositivos.
    deviceStates: {
        palanca:  { active: false, activationMode: 'mouse' },
        comedero: { active: false, activationMode: 'both' },
        altavoz:  { active: false, activationMode: 'both' },
        luz:      { active: false, activationMode: 'user' },
        luz2:     { active: false, activationMode: 'both' },
        rejilla:  { active: false, activationMode: 'both' }
    },

    deviceNames: {
        palanca: 'Palanca',
        comedero: 'Comedero',
        altavoz: 'Altavoz',
        luz: 'Luz verde',
        luz2: 'Luz roja',
        rejilla: 'Rejilla eléctrica'
    },

    songs: {
        left: 'css/macarena.mp3',
        right: 'css/sultans.mp3'
    },

    cooldownStates: { palanca: false },
    palancaTouched: false,
    log: [],
    odometer: null,
    utClockInterval: null,

    // ODÓMETRO
    Odometer: class {
        constructor(element) {
            this.element = element;
            this.value = 0;
            this.render();
        }

        render() {
            const digits = String(this.value).padStart(4, '0');
            this.element.innerHTML = '';

            for (const digit of digits) {
                const node = document.createElement('div');
                node.className = 'odometer-digit';
                node.innerHTML = `
                    <div class="odometer-digit-inner">
                        ${Array.from({ length: 10 }, (_, i) =>
                            `<div class="odometer-value">${i}</div>`
                        ).join('')}
                    </div>
                `;
                this.element.appendChild(node);
            }
            this.updateUI();
        }

        update(value) {
            this.value = value;
            if (String(value).padStart(4, '0').length !==
                this.element.children.length) {
                this.render();
            } else {
                this.updateUI();
            }
        }

        updateUI() {
            const digits = String(this.value).padStart(4, '0');
            Array.from(this.element.children).forEach((node, i) => {
                node.querySelector('.odometer-digit-inner').style.transform =
                    `translateY(-${Number(digits[i]) * 10}%)`;
            });
        }
    },

    // INICIALIZACIÓN GENERAL
    initialize() {
        console.log('Inicializando Caja de Skinner...');
        this.setupDevices();
        this.setupSongSlider();
        this.setupSpeedControls();
        this.initializeOdometer();
        this.updateCounters();
        this.startUTClock();
        this.setupDownloadButton();
        this.updateInstructions('Comienza la exploración espontánea.');
    },

    initializeOdometer() {
        const element = document.getElementById('contador');
        if (element) {
            this.odometer = new this.Odometer(element);
            this.odometer.update(this.utCount);
        }
    },

    // SELECTOR MUSICAL
    setupSongSlider() {
        const slider = document.getElementById('songSlider');
        if (!slider) return;

        const initial = slider.getAttribute('data-position') === 'right'
            ? 'right' : 'left';
        slider.setAttribute('data-position', initial);
        this.nextSong = this.songs[initial];

        slider.addEventListener('click', () => {
            const position = slider.getAttribute('data-position') === 'left'
                ? 'right' : 'left';
            slider.setAttribute('data-position', position);
            this.nextSong = this.songs[position];
        });
    },

    // CONTROLES DE VELOCIDAD
    setupSpeedControls() {
        const buttons = document.querySelectorAll('.speed-button');
        buttons.forEach(button => {
            button.addEventListener('click', () => {
                this.changeSpeed(Number(button.dataset.speed));
                buttons.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
            });
        });
    },

    changeSpeed(speed) {
        if (!Number.isFinite(speed) || speed <= 0 ||
            speed === this.currentSpeed) return;

        this.currentSpeed = speed;
        window.Movement?.updateMoveSpeed();
        this.startUTClock();
        this.logEvent('Cambio de Velocidad', `${speed}x`);
    },

    // RELOJ EXPERIMENTAL
    startUTClock() {
        clearInterval(this.utClockInterval);
        this.utClockInterval = setInterval(() => {
            this.utCount++;
            this.odometer?.update(this.utCount);
            this.updateCounters();
        }, 5000 / this.currentSpeed);
    },

    // DIRECCIÓN DEL RATÓN
    setInitialMouseDirection() {
        const mouse = document.getElementById('mouse');
        if (!mouse) return;
        mouse.classList.remove('looking-left', 'looking-right');
        mouse.classList.add(window.Movement?.direction === -1
            ? 'looking-left' : 'looking-right');
    },

    // CONFIGURACIÓN DE DISPOSITIVOS
    setupDevices() {
        Object.keys(this.deviceStates).forEach(id => {
            document.getElementById(id)?.addEventListener('click',
                () => this.handleDeviceInteraction(id));
        });
        const audio = document.getElementById('altavozSound');
        if (audio) audio.loop = true;
    },

    handleDeviceInteraction(id) {
        const device = this.deviceStates[id];
        if (!device || !['user', 'both'].includes(device.activationMode)) return;
        this.setDevice(id, !device.active, 'manual');
    },

    automateDevice(id, activate) {
        const device = this.deviceStates[id];
        if (!device || !['both', 'automatic'].includes(device.activationMode)) return;
        this.setDevice(id, Boolean(activate), 'automática');
    },

    // COMPATIBILIDAD ENTRE DISPOSITIVOS
    deactivateOtherManualDevices(exceptionId) {
        Object.entries(this.deviceStates).forEach(([id, device]) => {
            // La rejilla no se apaga por activar otro dispositivo.
            // Solo se apaga mediante C03 o intervención directa.
            if (id === 'rejilla') return;

            // Luz verde y comedero pueden coexistir (C01).
            if ((exceptionId === 'comedero' && id === 'luz') ||
                (exceptionId === 'luz' && id === 'comedero')) return;

            // Se conserva la exclusividad restante.
            if (id !== exceptionId && device.active &&
                ['user', 'both'].includes(device.activationMode)) {
                this.setDevice(id, false, 'manual automática');
            }
        });
    },

    // GESTIÓN GENERAL DE LOS DISPOSITIVOS
    setDevice(id, activate, origin) {
        const device = this.deviceStates[id];
        if (!device || id === 'palanca' || device.active === activate) return;

        if (activate) this.deactivateOtherManualDevices(id);
        device.active = activate;
        this.updateDeviceState(id);

        if (id === 'comedero' && activate) this.foodSuppliedCount++;

        let info = null;
        if (id === 'altavoz') {
            this.updateAudio(activate);
            if (activate) {
                info = `Canción: ${this.nextSong.split('/').pop().replace('.mp3', '')}`;
            }
        }

        const action = activate ? 'Activación' : 'Desactivación';
        this.logEvent(`${action} ${origin}`, id, info);
        this.updateInstructions(`${this.deviceNames[id]}: ${
            activate ? 'activado' : 'desactivado'}.`);
        this.updateCounters();
    },

    // GESTIÓN DEL SONIDO
    updateAudio(active) {
        const audio = document.getElementById('altavozSound');
        if (!audio) return;
        if (active) {
            audio.src = this.nextSong;
            audio.currentTime = 0;
            audio.play()?.catch(error => {
                console.warn('Audio no reproducido:', error);
            });
        } else {
            audio.pause();
            audio.currentTime = 0;
        }
    },

    // ACCIONAMIENTO DE LA PALANCA
    handlePalancaActivation(activate) {
        const device = this.deviceStates.palanca;
        activate = Boolean(activate);
        if (device.active === activate) return;

        device.active = activate;
        this.updateDeviceState('palanca');

        if (activate) {
            this.pressCount++;
            this.logEvent('Pulsación de palanca', 'palanca');
            this.updateInstructions('El ratón ha pulsado la palanca.');

            // C01: luz verde -> alimento.
            // C02: luz roja -> apagar luz roja y activar rejilla.
            // C03: rejilla activa -> escape (prioridad máxima).
            // Solo se evalúa una vez por pulsación.
            window.Contingencies?.evaluate('palanca', 'press');
        } else {
            // El retorno no cuenta como respuesta ni activa reglas.
            this.logEvent('Retorno de palanca', 'palanca');
        }
        this.updateCounters();
    },

    // REGISTRO DEL ALIMENTO CONSUMIDO
    registerFoodConsumed() {
        if (this.foodCount >= this.foodSuppliedCount) return;
        this.foodCount++;
        this.logEvent('Ración consumida', 'comedero');
        this.updateCounters();
    },

    // ACTUALIZACIÓN VISUAL
    updateDeviceState(id) {
        const element = document.getElementById(id);
        if (element && this.deviceStates[id]) {
            element.classList.toggle('active', this.deviceStates[id].active);
        }
    },

    updateInstructions(message) {
        const element = document.getElementById('instructions');
        if (element) element.textContent = message;
    },

    updateCounters() {
        const element = document.getElementById('counters');
        if (!element) return;
        element.innerHTML = `
            Pulsaciones de palanca: ${this.pressCount}<br>
            Raciones suministradas: ${this.foodSuppliedCount}<br>
            Raciones consumidas: ${this.foodCount}<br>
            Unidades temporales: ${this.utCount}
        `;
    },

    // BITÁCORA EXPERIMENTAL
    logEvent(eventType, details, additionalInfo = null) {
        const event = {
            tipo: eventType,
            detalles: details,
            UT: this.utCount,
            timestamp: new Date().toISOString()
        };
        if (additionalInfo) event.infoAdicional = additionalInfo;
        this.log.push(event);
    },

    setupDownloadButton() {
        document.getElementById('downloadLogButton')?.addEventListener('click', () => {
            const name = prompt('Introduce el nombre del archivo JSON:',
                'bitacora_condicionamiento');
            if (name?.trim()) {
                this.downloadJSON(this.log,
                    name.trim().replace(/\.json$/i, '') + '.json');
            }
        });
    },

    downloadJSON(data, filename) {
        const blob = new Blob([JSON.stringify(data, null, 2)],
            { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || 'bitacora.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
};

// FUNCIONES GLOBALES DE COMPATIBILIDAD
for (const name of [
    'updateDeviceState', 'updateInstructions', 'logEvent',
    'updateCounters', 'setInitialMouseDirection', 'automateDevice',
    'handlePalancaActivation', 'registerFoodConsumed'
]) {
    window[name] = window.Main[name].bind(window.Main);
}

// VARIABLES GLOBALES SINCRONIZADAS
for (const name of [
    'deviceStates', 'cooldownStates', 'palancaTouched',
    'pressCount', 'foodSuppliedCount', 'foodCount',
    'rewardCount', 'punishmentCount', 'utCount', 'log', 'currentSpeed'
]) {
    Object.defineProperty(window, name, {
        configurable: true,
        get: () => window.Main[name],
        set: value => { window.Main[name] = value; }
    });
}

// INICIALIZACIÓN AL CARGAR LA PÁGINA
document.addEventListener('DOMContentLoaded', () => window.Main.initialize());
