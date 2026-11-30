// contingencies.js
// Conexiones experimentales de la caja de Skinner.
// Fase 1: contingencias ambientales sin aprendizaje.

window.Contingencies = {

    // Las reglas se evalúan en orden de prioridad.
    // Solo se aplica la primera cuyo contexto coincide.

    rules: [
        {
            id: 'C03',
            enabled: true,
            description: 'Rejilla activa + palanca = escape',

            context: [
                { device: 'rejilla', active: true }
            ],

            behavior: {
                device: 'palanca',
                action: 'press'
            },

            consequences: [
                { device: 'rejilla', active: false }
            ]
        },
        {
            id: 'C02',
            enabled: true,
            description: 'Luz roja + palanca = activación de la rejilla',

            context: [
                { device: 'luz2', active: true },
                { device: 'rejilla', active: false }
            ],

            behavior: {
                device: 'palanca',
                action: 'press'
            },

            consequences: [
                { device: 'luz2', active: false },
                { device: 'rejilla', active: true }
            ]
        },
        {
            id: 'C01',
            enabled: true,
            description: 'Luz verde + palanca = alimento',

            context: [
                { device: 'luz', active: true },
                { device: 'luz2', active: false },
                { device: 'rejilla', active: false }
            ],

            behavior: {
                device: 'palanca',
                action: 'press'
            },

            consequences: [
                { device: 'comedero', active: true }
            ]
        }
    ],

    // Comprueba las contingencias cuando se produce
    // una respuesta operante.

    evaluate(device, action) {

        const main = window.Main;

        if (!main) return;

        // Selecciona una sola regla según el estado
        // ambiental anterior a cualquier consecuencia.

        const rule = this.rules.find(rule =>
            rule.enabled &&
            rule.behavior.device === device &&
            rule.behavior.action === action &&
            rule.context.every(condition =>
                main.deviceStates[condition.device]?.active ===
                condition.active
            )
        );

        // No hay consecuencia en el contexto neutro.

        if (!rule) return;

        // Verifica que todos los dispositivos de la
        // consecuencia admiten activación automática.
        // Evita ejecutar una secuencia incompleta.

        const valid = rule.consequences.every(effect => {
            const target = main.deviceStates[effect.device];

            return target && (
                target.active === effect.active ||
                ['both', 'automatic'].includes(target.activationMode)
            );
        });

        if (!valid) {
            console.warn(
                'Contingencia no ejecutada: revisar main.js.',
                rule.id
            );
            return;
        }

        // No repite una acción si el dispositivo ya
        // está en el estado deseado (p. ej., hay comida).

        const pending = rule.consequences.filter(effect =>
            main.deviceStates[effect.device].active !== effect.active
        );

        if (pending.length === 0) return;

        main.logEvent('Contingencia experimental', {
            id: rule.id,
            descripción: rule.description,
            contexto: rule.context,
            conducta: rule.behavior,
            consecuencia: rule.consequences
        });

        // Ejecuta las acciones en el orden establecido.
        // C02 apaga primero la luz roja y después
        // activa la rejilla. No vuelve a evaluar reglas
        // hasta que se produzca una nueva pulsación.

        for (const effect of pending) {
            main.automateDevice(effect.device, effect.active);
        }
    }
};
