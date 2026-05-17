const BPM = 120;
const MS_PER_BEAT = 60000 / BPM;
const BEATS_PER_MEASURE = 4;
const LOOKAHEAD_MS = 2000; 

const SCALE = {
    maj7: [0, 2, 4, 5, 7, 9, 11],
    min7: [0, 2, 3, 5, 7, 9, 10],
    dom7: [0, 2, 4, 5, 7, 9, 10],
    min7b5: [0, 1, 3, 5, 6, 8, 10]
};

const NOTE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const PROGRESSIONS = [
    [ // 0: Blues Jazz F (12 compases, clásico y divertido)
        { root: 53, type: 'dom7', name: 'F7', color: '#ff3366' }, 
        { root: 58, type: 'dom7', name: 'Bb7', color: '#33ccff' },  
        { root: 53, type: 'dom7', name: 'F7', color: '#ff3366' },     
        { root: 53, type: 'dom7', name: 'F7', color: '#ff3366' }, 
        { root: 58, type: 'dom7', name: 'Bb7', color: '#33ccff' },  
        { root: 58, type: 'dom7', name: 'Bb7', color: '#33ccff' },     
        { root: 53, type: 'dom7', name: 'F7', color: '#ff3366' },  
        { root: 62, type: 'dom7', name: 'D7', color: '#ffcc00' },  
        { root: 55, type: 'min7', name: 'Gmin7', color: '#ff66b2' },  
        { root: 60, type: 'dom7', name: 'C7', color: '#66ff66' },     
        { root: 53, type: 'dom7', name: 'F7', color: '#ff3366' },  
        { root: 60, type: 'dom7', name: 'C7', color: '#66ff66' }
    ],
    [ // 1: Autumn Leaves (Ciclo completo de quintas, hermosísimo)
        { root: 62, type: 'min7', name: 'Dmin7', color: '#ff66b2' },  
        { root: 67, type: 'dom7', name: 'G7', color: '#66ff66' },     
        { root: 60, type: 'maj7', name: 'CMaj7', color: '#33ccff' },  
        { root: 65, type: 'maj7', name: 'FMaj7', color: '#ffcc00' },
        { root: 59, type: 'min7b5', name: 'Bmin7b5', color: '#cc66ff' },
        { root: 64, type: 'dom7', name: 'E7', color: '#ff3366' },
        { root: 57, type: 'min7', name: 'Amin7', color: '#9933ff' },
        { root: 57, type: 'min7', name: 'Amin7', color: '#9933ff' }
    ],
    [ // 2: Blue Bossa C minor (Modulación exótica y profundamente melódica)
        { root: 60, type: 'min7', name: 'Cmin7', color: '#33ccff' },
        { root: 65, type: 'min7', name: 'Fmin7', color: '#cc66ff' },
        { root: 59, type: 'min7b5', name: 'Dmin7b5', color: '#ffcc00' },
        { root: 67, type: 'dom7', name: 'G7', color: '#ff3366' },
        { root: 60, type: 'min7', name: 'Cmin7', color: '#33ccff' },
        { root: 61, type: 'maj7', name: 'DbMaj7', color: '#ff99ff' },
        { root: 59, type: 'min7b5', name: 'Dmin7b5', color: '#ffcc00' },
        { root: 67, type: 'dom7', name: 'G7', color: '#ff3366' }
    ],
    [ // 3: Rhythm Changes Bb (Base armónica icónica del swing rápido)
        { root: 58, type: 'maj7', name: 'BbMaj7', color: '#ff3366' },
        { root: 55, type: 'min7', name: 'Gmin7', color: '#33ccff' },
        { root: 60, type: 'min7', name: 'Cmin7', color: '#ff9933' },
        { root: 65, type: 'dom7', name: 'F7', color: '#ffcc00' },
        { root: 58, type: 'maj7', name: 'BbMaj7', color: '#ff3366' },
        { root: 55, type: 'min7', name: 'Gmin7', color: '#33ccff' },
        { root: 60, type: 'min7', name: 'Cmin7', color: '#ff9933' },
        { root: 65, type: 'dom7', name: 'F7', color: '#ffcc00' }
    ],
    [ // 4: Shibuya Sunset / Royal Loop (Gusto neojazz / Lofi hiper-relajante)
        { root: 65, type: 'maj7', name: 'FMaj7', color: '#ff66ff' },
        { root: 67, type: 'dom7', name: 'G7', color: '#66ff66' },
        { root: 64, type: 'min7', name: 'Emin7', color: '#33ccff' },
        { root: 57, type: 'min7', name: 'Amin7', color: '#9933ff' },
        { root: 65, type: 'maj7', name: 'FMaj7', color: '#ff66ff' },
        { root: 67, type: 'dom7', name: 'G7', color: '#66ff66' },
        { root: 64, type: 'min7', name: 'Emin7', color: '#33ccff' },
        { root: 57, type: 'min7', name: 'Amin7', color: '#9933ff' }
    ],
    [ // 5: Romantic Ballad II-V-I Minor (Mellowness absoluto)
        { root: 57, type: 'min7', name: 'Amin7', color: '#9933ff' },
        { root: 57, type: 'min7', name: 'Amin7', color: '#9933ff' },
        { root: 62, type: 'min7', name: 'Dmin7', color: '#33ccff' },
        { root: 67, type: 'dom7', name: 'G7', color: '#66ff66' },
        { root: 60, type: 'maj7', name: 'CMaj7', color: '#ffcc00' },
        { root: 65, type: 'maj7', name: 'FMaj7', color: '#ff66ff' },
        { root: 59, type: 'min7b5', name: 'Bmin7b5', color: '#cc66ff' },
        { root: 64, type: 'dom7', name: 'E7', color: '#ff3366' }
    ]
];

const PERSONALITIES = [
    { id: 'standard', name: 'Ritmo Clásico', desc: 'Estructura habitual. Intro y Outro completos.' },
    { id: 'sudden_drop', name: 'Entrada Directa', desc: 'Rompe la espera y arranca en el segundo 0.' },
    { id: 'continuous', name: 'Flujo Continuo', desc: 'Sin pausa al final. Directo al siguiente minuto.' },
    { id: 'epic_outro', name: 'Cierre Épico', desc: 'Acumula tensión durante 15 segundos antes de terminar.' },
    { id: 'bass_feature', name: 'Intro: Solo de Bajo', desc: 'El contrabajo protagoniza los primeros segundos.' },
    { id: 'seamless', name: 'Sin Pausas', desc: 'Ni intro ni outro. Puro groove ininterrumpido.' },
    { id: 'piano_solo', name: 'Intro: Solo de Piano', desc: 'El piano inicia el minuto sin bajo.' },
    { id: 'drum_solo', name: 'Outro: Solo de Batería', desc: 'El cierre es puro ritmo y platos.' },
    { id: 'halftime', name: 'Bajo a Medio-Tiempo', desc: 'El contrabajo camina lento, marcando la mitad de notas.' },
    { id: 'frenetic', name: 'Bajo a Doble-Tiempo', desc: 'Intensidad pura con contrabajo a corcheas.' },
    { id: 'minimalist', name: 'Minimalista', desc: 'Pocas notas, mucha atmósfera y silencio.' },
    { id: 'staccato', name: 'Acordes Staccato', desc: 'Toques muy cortos y rítmicos en el piano.' },
    { id: 'chaos', name: 'Caos Armónico', desc: 'Acordes disonantes y melodías locas.' },
    { id: 'march', name: 'Marcha Militar', desc: 'Ritmo muy marcado y bajo implacable.' }
];

const ENSEMBLES = [
    { id: 'standard', name: '🎷 Trío Jazz (Piano + Saxo)', chord: 'epiano', melody: 'sax', bass: 'acoustic' },
    { id: 'vibraphone_trio', name: '🎐 Cuarteto con Vibráfono', chord: 'epiano', melody: 'vibraphone', bass: 'acoustic' },
    { id: 'organ_groove', name: '🎹 Trío de Órgano Hammond', chord: 'organ', melody: 'sax', bass: 'acoustic' },
    { id: 'ethereal', name: '☁️ Atmósfera (Pads y Flauta)', chord: 'pad', melody: 'flute', bass: 'acoustic' },
    { id: 'synthwave', name: '⚡ Jazz Electrónico', chord: 'pad', melody: 'sax', bass: 'synth' },
    { id: 'lofi', name: '📻 Lo-Fi Chill', chord: 'organ', melody: 'vibraphone', bass: 'synth' },
    
    // ORQUESTA SNDB
    { id: 'orchestral_strings', name: '🎻 Cuarteto de Cuerdas', chord: 'cello_pad', melody: 'violin', bass: 'contrabass' },
    { id: 'brass_section', name: '🎺 Sección de Metales', chord: 'horn_section', melody: 'trumpet', bass: 'trombone' },
    { id: 'woodwinds', name: '🍃 Ensamble de Maderas', chord: 'pad', melody: 'clarinet', bass: 'bassoon' },
    { id: 'jazz_orchestra', name: '🎼 Big Band Orchestral', chord: 'horn_section', melody: 'trumpet', bass: 'contrabass' },
    { id: 'classical_trio', name: '🎹 Trío Clásico (Piano y Violín)', chord: 'epiano', melody: 'violin', bass: 'contrabass' }
];

function seededRandom(seed) {
    const x = Math.sin(seed * 9999.9999) * 10000;
    return x - Math.floor(x);
}

function getEnergyLevel(timeMs) {
    const date = new Date(timeMs);
    const hours = date.getHours() + (date.getMinutes() / 60);
    return (Math.cos((hours - 14) * Math.PI / 12) + 1) / 2;
}

function getEnergyLabel(energy) {
    if (energy < 0.2) return '🌌 Muy Relax';
    if (energy < 0.4) return '🌙 Noche Suave';
    if (energy < 0.6) return '🌅 Madrugada/Atardecer';
    if (energy < 0.8) return '☀️ Día Activo';
    return '⚡ Máxima Energía';
}

function getMinuteData(absoluteMinute) {
    const timeMs = absoluteMinute * 60000;
    const energy = getEnergyLevel(timeMs);
    
    const progNames = ["Blues Jazz F", "Autumn Leaves", "Blue Bossa Cmin", "Rhythm Changes Bb", "Shibuya Sunset", "Circle Minor II-V-I"];
    const progIndex = Math.floor(seededRandom(absoluteMinute * 3.14) * PROGRESSIONS.length);
    const progression = PROGRESSIONS[progIndex];
    
    // 1. Filtrado de Ensambles basado en energía
    let availableEnsembles = ENSEMBLES;
    if (energy < 0.3) {
        // Horas relajantes: ensambles acústicos, suaves o atmosféricos
        availableEnsembles = ENSEMBLES.filter(e => ['ethereal', 'lofi', 'orchestral_strings', 'classical_trio', 'vibraphone_trio', 'woodwinds'].includes(e.id));
    } else if (energy > 0.7) {
        // Horas activas: metales, big band, synthwave o grooves intensos
        availableEnsembles = ENSEMBLES.filter(e => ['standard', 'organ_groove', 'synthwave', 'brass_section', 'jazz_orchestra', 'classical_trio'].includes(e.id));
    }
    if (availableEnsembles.length === 0) availableEnsembles = ENSEMBLES;
    const ensIndex = Math.floor(seededRandom(absoluteMinute * 5.55) * availableEnsembles.length);
    const ensemble = availableEnsembles[ensIndex];
    
    // 2. Filtrado de Personalidades basado en energía
    let availablePersonalities = PERSONALITIES;
    if (energy < 0.3) {
        // No permitir ritmos militares, frenéticos o caóticos en la noche/madrugada
        availablePersonalities = PERSONALITIES.filter(p => ['standard', 'continuous', 'seamless', 'minimalist', 'piano_solo', 'bass_feature', 'halftime'].includes(p.id));
    } else if (energy > 0.7) {
        // Evitar personalidades sluggish o ultra-lentas en momentos de máxima actividad
        availablePersonalities = PERSONALITIES.filter(p => ['standard', 'continuous', 'frenetic', 'staccato', 'epic_outro', 'drum_solo', 'sudden_drop', 'march'].includes(p.id));
    }
    
    // 3. Reglas de compatibilidad acústica
    // Pads lentos o soplos no pueden tocar staccato, marchas ni caos
    if (['ethereal', 'woodwinds', 'orchestral_strings'].includes(ensemble.id)) {
        availablePersonalities = availablePersonalities.filter(p => !['staccato', 'march', 'chaos'].includes(p.id));
    }
    // Lo-fi y Synthwave no encajan con marchas ni caos armónico rústico
    if (['lofi', 'synthwave'].includes(ensemble.id)) {
        availablePersonalities = availablePersonalities.filter(p => !['march', 'chaos'].includes(p.id));
    }
    
    // Fallback de seguridad
    if (availablePersonalities.length === 0) {
        availablePersonalities = PERSONALITIES.filter(p => p.id === 'standard');
    }
    
    const pIndex = Math.floor(seededRandom(absoluteMinute * 4.44) * availablePersonalities.length);
    const personality = availablePersonalities[pIndex];
    
    return {
        absoluteMinute,
        timeMs,
        date: new Date(timeMs),
        energy,
        energyLabel: getEnergyLabel(energy),
        progression,
        progressionName: progNames[progIndex],
        personality,
        ensemble
    };
}
