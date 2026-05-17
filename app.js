let audioCtx;
let masterGain;
let isPlaying = false;
let isZenMode = false;
let nextScheduledBeat = null;
let nextScheduledSecond = null;
let timeTravelOffsetMs = parseInt(localStorage.getItem('timeTravelOffsetMs') || '0');
function getCurrentTimeMs() {
    return Date.now() + timeTravelOffsetMs;
}

let tickBuffer = null;
let sampleBuffer = null;

let activeMelodyVoices = [];

function registerMelodyVoice(gainNode, time, duration) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    
    // Eliminar voces que ya han terminado del registro
    activeMelodyVoices = activeMelodyVoices.filter(v => v.stopTime > now - 0.5);
    
    // Apagar / fadeout rápido de cualquier voz que solape con el inicio de la nueva nota
    activeMelodyVoices.forEach(v => {
        if (v.stopTime > time) {
            try {
                v.gainNode.gain.cancelScheduledValues(time - 0.015);
                v.gainNode.gain.setValueAtTime(0.1, time - 0.015);
                v.gainNode.gain.linearRampToValueAtTime(0, time + 0.005);
                v.stopTime = time + 0.005;
            } catch (e) {}
        }
    });
    
    activeMelodyVoices.push({
        time: time,
        stopTime: time + duration,
        gainNode: gainNode
    });
}

const timelineEvents = [];

function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
}

function freqToMidi(freq) {
    return Math.round(69 + 12 * Math.log2(freq / 440));
}

const SAMPLES = {
    'piano': { start: 0, dur: 2, baseMidi: 60 },
    'bass': { start: 2, dur: 2, baseMidi: 36 },
    'sax': { start: 4, dur: 2, baseMidi: 60 },
    'ride': { start: 6, dur: 2, baseMidi: 60 },
    'crash': { start: 8, dur: 2, baseMidi: 60 },
    'violin': { start: 10, dur: 2, baseMidi: 60 },
    'trumpet': { start: 12, dur: 2, baseMidi: 60 },
    'organ': { start: 14, dur: 2, baseMidi: 60 },
    'pad': { start: 16, dur: 2, baseMidi: 60 },
    'vibraphone': { start: 18, dur: 2, baseMidi: 60 },
    'flute': { start: 20, dur: 2, baseMidi: 60 },
    'clarinet': { start: 22, dur: 2, baseMidi: 60 },
    'trombone': { start: 24, dur: 2, baseMidi: 48 },
    'bassoon': { start: 26, dur: 2, baseMidi: 48 },
    'cello_pad': { start: 28, dur: 2, baseMidi: 48 },
    'synth': { start: 30, dur: 2, baseMidi: 36 },
    'horn_section': { start: 32, dur: 2, baseMidi: 60 }
};

function playSample(instName, midiPitch, time, duration, vol, energy) {
    if (!sampleBuffer) return false;
    const sample = SAMPLES[instName];
    if (!sample) return false;
    
    const source = audioCtx.createBufferSource();
    source.buffer = sampleBuffer;
    
    let rate = 1;
    if (instName !== 'ride' && instName !== 'crash') {
        rate = Math.pow(2, (midiPitch - sample.baseMidi) / 12);
        // Clamp ±1 octave to avoid artifacts
        rate = Math.max(0.5, Math.min(rate, 2.0));
    } else {
        rate = 0.95 + (seededRandom(time) * 0.1); 
    }
    source.playbackRate.value = rate;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    // Warmer filter: lower cutoff reduces harshness from pitch-shifted samples
    filter.frequency.value = 800 + (energy * 3000); 
    
    const gain = audioCtx.createGain();
    source.connect(filter); filter.connect(gain); gain.connect(masterGain);
    
    const attack = (instName === 'violin' || instName === 'cello_pad') ? 0.12 : 0.015;
    
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vol, time + attack);
    
    const maxDur = 1.8 / rate;
    const actualDur = Math.min(duration, maxDur);
    
    if (actualDur > 0.1) {
        gain.gain.setValueAtTime(vol, time + actualDur - 0.08);
        gain.gain.linearRampToValueAtTime(0, time + actualDur);
    }
    
    source.start(time, sample.start);
    source.stop(time + actualDur);
    
    if (['sax', 'vibraphone', 'flute', 'violin', 'trumpet', 'clarinet'].includes(instName)) {
        registerMelodyVoice(gain, time, actualDur);
    }
    
    return true;
}

function clampBass(midi) {
    // Keep bass in range A1(33) to E3(52) - natural upright bass range
    while (midi < 33) midi += 12;
    while (midi > 52) midi -= 12;
    return midi;
}

function getWalkingBassNote(chord, nextChord, beatInMeasure, absoluteBeatNumber) {
    const scale = SCALE[chord.type];
    const seed = absoluteBeatNumber;
    
    if (beatInMeasure === 0) return clampBass(chord.root - 12);
    
    if (beatInMeasure === 3) {
        // Diatonic approach: whole step above or below next root (no chromatic)
        const nextRoot = nextChord.root - 12;
        const rand = seededRandom(seed * 1.1);
        if (rand < 0.5) return clampBass(nextRoot - 2);
        return clampBass(nextRoot + 2);
    }
    
    // Use only root and 5th for clean walking bass
    const chordTones = [0, 4].map(i => scale[i % scale.length]);
    const idx = Math.floor(seededRandom(seed * 1.2) * chordTones.length);
    return clampBass(chord.root - 12 + chordTones[idx]);
}

function getChordVoicing(chord) {
    const scale = SCALE[chord.type];
    // Guide tones only: 3rd and 7th (the notes that define chord quality)
    const notes = [2, 6].map(i => scale[i % scale.length]); 
    return notes.map(n => {
        let midi = chord.root + n;
        while (midi < 55) midi += 12; 
        while (midi > 72) midi -= 12;
        return midi;
    });
}

let lastMelodyMidi = -1;

function getMelodyNote(chord, eighthNoteAbsolute) {
    const scale = SCALE[chord.type];
    const seed = eighthNoteAbsolute;
    
    if (lastMelodyMidi < 0) {
        // First note: pick a chord tone (root, 3rd, or 5th) one octave up
        const chordToneIdx = [0, 2, 4];
        const pick = chordToneIdx[Math.floor(seededRandom(seed * 2.3) * chordToneIdx.length)];
        lastMelodyMidi = chord.root + scale[pick % scale.length] + 12;
    } else {
        // Stepwise motion: move by 1-2 scale degrees (mostly), rarely 3
        const stepRand = seededRandom(seed * 2.1);
        const step = stepRand < 0.5 ? 1 : (stepRand < 0.85 ? 2 : 3);
        const dir = seededRandom(seed * 2.3) > 0.5 ? 1 : -1;
        
        // Find nearest scale degree to current note
        const noteRel = ((lastMelodyMidi - chord.root) % 12 + 12) % 12;
        let bestIdx = 0;
        let bestDist = 99;
        for (let i = 0; i < scale.length; i++) {
            const d = Math.abs(scale[i] - noteRel);
            if (d < bestDist) { bestDist = d; bestIdx = i; }
        }
        
        // Move along scale
        const newIdx = ((bestIdx + dir * step) % scale.length + scale.length) % scale.length;
        let newNote = chord.root + scale[newIdx];
        
        // Stay close to last note's octave (within a 5th)
        while (newNote < lastMelodyMidi - 7) newNote += 12;
        while (newNote > lastMelodyMidi + 7) newNote -= 12;
        
        lastMelodyMidi = newNote;
    }
    
    // Hard clamp to Bb3(58) - G5(79): natural sax/trumpet/violin range
    while (lastMelodyMidi < 58) lastMelodyMidi += 12;
    while (lastMelodyMidi > 79) lastMelodyMidi -= 12;
    
    return lastMelodyMidi;
}

// Motores de Audio

async function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.35;
    masterGain.connect(audioCtx.destination);
    
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-24, audioCtx.currentTime);
    compressor.knee.setValueAtTime(30, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(12, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.25, audioCtx.currentTime);
    
    masterGain.connect(compressor);
    compressor.connect(audioCtx.destination);

    try {
        const response = await fetch('tick.wav');
        if (response.ok) {
            const arrayBuffer = await response.arrayBuffer();
            tickBuffer = await audioCtx.decodeAudioData(arrayBuffer);
        }
    } catch (e) {}
    
    try {
        const response2 = await fetch('allinstruments.wav');
        if (response2.ok) {
            const arrayBuffer2 = await response2.arrayBuffer();
            sampleBuffer = await audioCtx.decodeAudioData(arrayBuffer2);
        }
    } catch (e) {}
}

function addTimelineEvent(timeMs, type, midi, color) {
    timelineEvents.push({ timeMs, type, midi, color });
}

function playTick(time) {
    if (tickBuffer) {
        const source = audioCtx.createBufferSource();
        source.buffer = tickBuffer;
        const gain = audioCtx.createGain();
        gain.gain.value = 0.5;
        source.connect(gain);
        gain.connect(masterGain);
        source.start(time);
    } else {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1000, time);
        osc.frequency.exponentialRampToValueAtTime(100, time + 0.05);
        gain.gain.setValueAtTime(0.1, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(time);
        osc.stop(time + 0.05);
    }
}

function playCrash(time, energy) {
    if (playSample('crash', 60, time, 2.0, 0.2, energy)) return;
    
    const bufferSize = audioCtx.sampleRate * 2.0; 
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    
    const noise = audioCtx.createBufferSource(); noise.buffer = buffer;
    const filter1 = audioCtx.createBiquadFilter(); filter1.type = 'highpass'; filter1.frequency.value = 3000;
    const filter2 = audioCtx.createBiquadFilter(); filter2.type = 'lowpass'; filter2.frequency.value = 10000;
    const gain = audioCtx.createGain();
    
    noise.connect(filter1); filter1.connect(filter2); filter2.connect(gain); gain.connect(masterGain);
    
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.15 + (energy * 0.1), time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 3.0); 
    noise.start(time);
}

function playRide(time, isAccent, energy) {
    if (playSample('ride', 60, time, isAccent ? 1.5 : 0.8, isAccent ? 0.15 : 0.06, energy)) return;
    
    const bufferSize = audioCtx.sampleRate * 0.5; 
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource(); noise.buffer = buffer;
    
    const filter1 = audioCtx.createBiquadFilter(); filter1.type = 'highpass'; filter1.frequency.value = 7000 - (energy * 1000);
    const filter2 = audioCtx.createBiquadFilter(); filter2.type = 'bandpass'; filter2.frequency.value = 10000; filter2.Q.value = 1 + energy;
    const gain = audioCtx.createGain();
    
    noise.connect(filter1); filter1.connect(filter2); filter2.connect(gain); gain.connect(masterGain);
    
    const vol = (isAccent ? 0.05 : 0.02) + (energy * 0.04);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + (isAccent ? 0.6 : 0.3));
    noise.start(time);
}

// BASS ENGINE
function playSynthBass(freq, time, energy, duration) {
    const midi = freqToMidi(freq);
    if (playSample('synth', midi, time, duration, 0.45, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'square'; osc.frequency.value = freq / 2;
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    const gain = audioCtx.createGain();
    
    filter.frequency.setValueAtTime(100, time);
    filter.frequency.exponentialRampToValueAtTime(800 + energy * 1000, time + 0.1);
    filter.frequency.exponentialRampToValueAtTime(100, time + duration);
    
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.4, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.start(time); osc.stop(time + duration);
}

function playContrabass(freq, time, energy, duration) {
    const midi = freqToMidi(freq);
    if (playSample('cello_pad', midi, time, duration, 0.4, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = freq;
    const osc2 = audioCtx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(50, time);
    filter.frequency.linearRampToValueAtTime(300 + (energy * 300), time + 0.2);
    filter.frequency.exponentialRampToValueAtTime(100, time + duration);
    osc.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.5, time + 0.1);
    gain.gain.setValueAtTime(0.5, time + duration - 0.2);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    osc.start(time); osc2.start(time); osc.stop(time + duration); osc2.stop(time + duration);
}

function playTrombone(freq, time, energy, duration) {
    const midi = freqToMidi(freq);
    if (playSample('trombone', midi, time, duration, 0.4, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, time);
    filter.frequency.linearRampToValueAtTime(600 + (energy * 500), time + 0.1);
    filter.frequency.exponentialRampToValueAtTime(200, time + duration);
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.6, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.start(time); osc.stop(time + duration);
}

function playBassoon(freq, time, energy, duration) {
    const midi = freqToMidi(freq);
    if (playSample('bassoon', midi, time, duration, 0.4, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'square'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400 + (energy*200), time);
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.6, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.start(time); osc.stop(time + duration);
}

function playBass(freq, time, energy, type, duration = 0.6) {
    if (type === 'synth') return playSynthBass(freq, time, energy, duration);
    if (type === 'contrabass') return playContrabass(freq, time, energy, duration);
    if (type === 'trombone') return playTrombone(freq, time, energy, duration);
    if (type === 'bassoon') return playBassoon(freq, time, energy, duration);
    
    // Acoustic Default
    const midi = freqToMidi(freq);
    if (playSample('bass', midi, time, duration, 0.45, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
    const osc2 = audioCtx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    
    filter.frequency.setValueAtTime(100 + (energy * 400), time);
    filter.frequency.exponentialRampToValueAtTime(100, time + duration);
    
    osc.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.7, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.start(time); osc2.start(time);
    osc.stop(time + duration); osc2.stop(time + duration);
}

// CHORD ENGINE
function playElectricPiano(freq, time, duration, vol, energy) {
    const midi = freqToMidi(freq);
    if (playSample('piano', midi, time, duration, vol * 1.2, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
    const mod = audioCtx.createOscillator(); mod.type = 'sine'; mod.frequency.value = freq * 2; 
    const modGain = audioCtx.createGain(); const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    
    modGain.gain.setValueAtTime(freq * (1 + energy), time);
    modGain.gain.exponentialRampToValueAtTime(1, time + 0.3);
    mod.connect(modGain); modGain.connect(osc.frequency);
    
    filter.frequency.value = 1000 + (energy * 1000);
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    
    mod.start(time); osc.start(time);
    mod.stop(time + duration); osc.stop(time + duration);
}

function playOrgan(freq, time, duration, vol, energy) {
    const midi = freqToMidi(freq);
    if (playSample('organ', midi, time, duration, vol * 0.8, energy)) return;
    
    const o1 = audioCtx.createOscillator(); o1.type = 'sine'; o1.frequency.value = freq;
    const o2 = audioCtx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2;
    const o3 = audioCtx.createOscillator(); o3.type = 'sine'; o3.frequency.value = freq * 3;
    const gain = audioCtx.createGain();
    o1.connect(gain); o2.connect(gain); o3.connect(gain); gain.connect(masterGain);
    o2.frequency.value += 1; // slight detune
    
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vol * 0.4, time + 0.05);
    gain.gain.setValueAtTime(vol * 0.4, time + duration - 0.1);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    o1.start(time); o2.start(time); o3.start(time);
    o1.stop(time + duration); o2.stop(time + duration); o3.stop(time + duration);
}

function playPad(freq, time, duration, vol, energy) {
    const midi = freqToMidi(freq);
    if (playSample('pad', midi, time, duration, vol * 1.0, energy)) return;
    
    const o1 = audioCtx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = freq;
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    const gain = audioCtx.createGain();
    filter.frequency.setValueAtTime(200 + energy * 800, time);
    filter.frequency.linearRampToValueAtTime(600 + energy * 1200, time + duration/2);
    o1.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vol * 0.3, time + duration * 0.3);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    o1.start(time); o1.stop(time + duration);
}

function playCelloPad(freq, time, duration, vol, energy) {
    const midi = freqToMidi(freq);
    if (playSample('cello_pad', midi, time, duration, vol * 0.9, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, time);
    filter.frequency.linearRampToValueAtTime(800 + energy*200, time + duration/2);
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vol * 0.25, time + 0.2);
    gain.gain.setValueAtTime(vol * 0.25, time + duration - 0.2);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    osc.start(time); osc.stop(time + duration);
}

function playHornSection(freq, time, duration, vol, energy) {
    const midi = freqToMidi(freq);
    if (playSample('horn_section', midi, time, duration, vol * 0.9, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, time);
    filter.frequency.linearRampToValueAtTime(1000 + energy*500, time + 0.1);
    filter.frequency.exponentialRampToValueAtTime(400, time + duration);
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vol * 0.3, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.start(time); osc.stop(time + duration);
}

function playChord(chord, time, energy, type, duration = 2.0) {
    const voicings = getChordVoicing(chord);
    voicings.forEach((midi, i) => {
        // Deterministic stagger: 0, 0.06s — sounds like a human arpeggiating lightly
        const offset = i * 0.06;
        const f = midiToFreq(midi);
        const t = time + offset;
        if (type === 'organ') playOrgan(f, t, duration, 0.12, energy);
        else if (type === 'pad') playPad(f, t, duration, 0.14, energy);
        else if (type === 'cello_pad') playCelloPad(f, t, duration, 0.14, energy);
        else if (type === 'horn_section') playHornSection(f, t, duration, 0.14, energy);
        else playElectricPiano(f, t, duration, 0.12, energy);
    });
}

// MELODY ENGINE
function playVibraphone(freq, time, duration, energy) {
    const midi = freqToMidi(freq);
    if (playSample('vibraphone', midi, time, duration, 0.3, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.2, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 2.0);
    osc.start(time); osc.stop(time + 2.0);
    
    registerMelodyVoice(gain, time, 2.0);
}

function playFlute(freq, time, duration, energy) {
    const midi = freqToMidi(freq);
    if (playSample('flute', midi, time, duration, 0.25, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const vib = audioCtx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 5;
    const vibGain = audioCtx.createGain(); vibGain.gain.value = 3;
    vib.connect(vibGain); vibGain.connect(osc.frequency);
    osc.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.1, time + 0.1);
    gain.gain.setValueAtTime(0.1, time + duration - 0.1);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    vib.start(time); osc.start(time);
    vib.stop(time + duration); osc.stop(time + duration);
    
    registerMelodyVoice(gain, time, duration);
}

function playViolin(freq, time, duration, energy) {
    const midi = freqToMidi(freq);
    if (playSample('violin', midi, time, duration, 0.2, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200 + energy*500, time);
    
    const vib = audioCtx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 6;
    const vibGain = audioCtx.createGain(); vibGain.gain.value = 5;
    vib.connect(vibGain); vibGain.connect(osc.frequency);
    
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.08, time + 0.1);
    gain.gain.setValueAtTime(0.08, time + duration - 0.1);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    
    vib.start(time); osc.start(time);
    vib.stop(time + duration); osc.stop(time + duration);
    
    registerMelodyVoice(gain, time, duration);
}

function playTrumpet(freq, time, duration, energy) {
    const midi = freqToMidi(freq);
    if (playSample('trumpet', midi, time, duration, 0.2, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, time);
    filter.frequency.linearRampToValueAtTime(2000 + energy*1000, time + 0.05);
    filter.frequency.exponentialRampToValueAtTime(600, time + duration);
    
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.12, time + 0.02);
    gain.gain.linearRampToValueAtTime(0.05, time + duration - 0.05);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    osc.start(time); osc.stop(time + duration);
    
    registerMelodyVoice(gain, time, duration);
}

function playClarinet(freq, time, duration, energy) {
    const midi = freqToMidi(freq);
    if (playSample('clarinet', midi, time, duration, 0.25, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'square'; osc.frequency.value = freq;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000 + energy*500, time);
    
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.08, time + 0.05);
    gain.gain.setValueAtTime(0.08, time + duration - 0.1);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    osc.start(time); osc.stop(time + duration);
    
    registerMelodyVoice(gain, time, duration);
}

function playMelody(freq, time, duration, energy, type) {
    if (type === 'vibraphone') return playVibraphone(freq, time, duration, energy);
    if (type === 'flute') return playFlute(freq, time, duration, energy);
    if (type === 'violin') return playViolin(freq, time, duration, energy);
    if (type === 'trumpet') return playTrumpet(freq, time, duration, energy);
    if (type === 'clarinet') return playClarinet(freq, time, duration, energy);
    
    // Saxo default
    const midi = freqToMidi(freq);
    if (playSample('sax', midi, time, duration, 0.18, energy)) return;
    
    const osc = audioCtx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = freq;
    const gain = audioCtx.createGain(); const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800 + (energy * 1000), time);
    filter.frequency.exponentialRampToValueAtTime(400, time + duration);
    osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.06 + (energy*0.04), time + 0.05);
    gain.gain.linearRampToValueAtTime(0.03 + (energy*0.02), time + duration - 0.05);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    osc.start(time); osc.stop(time + duration);
    
    registerMelodyVoice(gain, time, duration);
}

// Sincronizador Global

function scheduleSecond(absoluteSecond) {
    const timeMs = absoluteSecond * 1000;
    const timeDeltaMs = timeMs - getCurrentTimeMs();
    const playTime = audioCtx.currentTime + (timeDeltaMs / 1000);
    playTick(playTime);
    addTimelineEvent(timeMs, 'tick', null, '#ffffff');
}

function scheduleBeat(absoluteBeatNumber) {
    const beatTimestamp = absoluteBeatNumber * MS_PER_BEAT;
    const timeDeltaMs = beatTimestamp - getCurrentTimeMs();
    const playTime = audioCtx.currentTime + (timeDeltaMs / 1000);
    
    const absoluteMinute = Math.floor(beatTimestamp / 60000);
    const beatInMinute = absoluteBeatNumber % 120;
    
    const minData = getMinuteData(absoluteMinute);
    const energy = minData.energy;
    const activeProgression = minData.progression;
    const rootChord = activeProgression[0];
    const pid = minData.personality.id;
    const ens = minData.ensemble;
    
    const hasIntro = ['standard', 'continuous', 'epic_outro', 'bass_feature', 'piano_solo', 'halftime', 'minimalist', 'staccato', 'drum_solo', 'march'].includes(pid);
    const hasOutro = ['standard', 'sudden_drop', 'bass_feature', 'piano_solo', 'halftime', 'minimalist', 'staccato', 'march'].includes(pid);
    
    let currentPhase = 'groove';
    if (hasIntro && beatInMinute >= 0 && beatInMinute < 8) currentPhase = 'intro';
    else if (pid === 'epic_outro' && beatInMinute >= 104) currentPhase = 'epic_outro';
    else if (pid === 'drum_solo' && beatInMinute >= 112) currentPhase = 'drum_outro';
    else if (hasOutro && beatInMinute >= 112) currentPhase = 'outro';
    
    const updateUI = (ch) => {
        setTimeout(() => {
            const chordEl = document.getElementById('currentChord');
            if (chordEl) {
                chordEl.innerText = ch.name;
                chordEl.style.color = ch.color;
                chordEl.style.textShadow = `0 0 20px ${ch.color}88`;
                document.getElementById('bg').style.background = `radial-gradient(circle at center, ${ch.color}33 0%, #0a0a1a 60%)`;
                
                const energyText = `${minData.energyLabel} • ${minData.personality.name}`;
                document.getElementById('currentEnergy').innerText = energyText;
                document.getElementById('zenClock').style.color = ch.color;
            }
        }, Math.max(0, timeDeltaMs));
    };

    if (currentPhase === 'intro') {
        if (pid === 'bass_feature') {
            const beatInMeasure = beatInMinute % BEATS_PER_MEASURE;
            const bassMidi = getWalkingBassNote(rootChord, rootChord, beatInMeasure, absoluteBeatNumber);
            playBass(midiToFreq(bassMidi), playTime, energy, ens.bass);
            playRide(playTime, true, energy);
            addTimelineEvent(beatTimestamp, 'bass', bassMidi, '#99aaff');
            if (beatInMinute === 0) updateUI(rootChord);
        } else if (pid === 'piano_solo') {
            if (beatInMinute % 4 === 0) {
                updateUI(rootChord);
                playChord(rootChord, playTime, energy, ens.chord, 2.0);
                addTimelineEvent(beatTimestamp, 'chord', rootChord.root, rootChord.color);
            }
            if (beatInMinute % 2 === 1) playRide(playTime, false, energy);
        } else {
            // standard intro
            if (beatInMinute % 4 === 0) {
                updateUI(rootChord);
                playBass(midiToFreq(rootChord.root - 12), playTime, energy, ens.bass, 2.0);
                playChord(rootChord, playTime, energy, ens.chord, 2.0);
                addTimelineEvent(beatTimestamp, 'chord', rootChord.root, rootChord.color);
            }
            if (beatInMinute % 2 === 1) playRide(playTime, false, energy);
        }
    } 
    else if (currentPhase === 'epic_outro') {
        if (beatInMinute % 4 === 0) {
            let ch;
            if (beatInMinute === 104) ch = { root: rootChord.root + 5, type: 'maj7', name: NOTE_NAMES[(rootChord.root + 5)%12] + 'Maj7', color: '#ffaaaa' };
            else if (beatInMinute === 108) ch = { root: rootChord.root + 5, type: 'min7', name: NOTE_NAMES[(rootChord.root + 5)%12] + 'min7', color: '#aaaaff' };
            else if (beatInMinute === 112) ch = { root: rootChord.root + 7, type: 'dom7', name: NOTE_NAMES[(rootChord.root + 7)%12] + '7', color: '#ff5555' };
            else { ch = { root: rootChord.root, type: 'maj7', name: NOTE_NAMES[(rootChord.root)%12] + 'Maj7', color: '#ffffff' }; playCrash(playTime, energy); }
            
            updateUI(ch);
            const duration = (beatInMinute === 116) ? 4.0 : 2.0;
            playBass(midiToFreq(ch.root - 12), playTime, energy, ens.bass, duration);
            playChord(ch, playTime, energy, ens.chord, duration);
            playRide(playTime, true, energy);
            addTimelineEvent(beatTimestamp, 'chord', ch.root, ch.color);
        }
    }
    else if (currentPhase === 'drum_outro') {
        if (beatInMinute === 112 || beatInMinute === 114) playCrash(playTime, energy);
        else if (beatInMinute === 116) playCrash(playTime, energy);
        
        playRide(playTime, true, energy);
        if (beatInMinute % 2 === 1) playRide(playTime, false, energy);
        if (beatInMinute === 112) updateUI(rootChord);
    }
    else if (currentPhase === 'outro') {
        if (beatInMinute === 112) {
            const iiChord = { root: rootChord.root + 2, type: 'min7', name: NOTE_NAMES[(rootChord.root + 2)%12] + 'min7', color: '#aaaaaa' };
            updateUI(iiChord);
            playBass(midiToFreq(iiChord.root - 12), playTime, energy, ens.bass, 1.0); 
            playChord(iiChord, playTime, energy, ens.chord, 1.0); 
            playRide(playTime, true, energy);
            addTimelineEvent(beatTimestamp, 'chord', iiChord.root, iiChord.color);
        } else if (beatInMinute === 114) {
            const vChord = { root: rootChord.root + 7, type: 'dom7', name: NOTE_NAMES[(rootChord.root + 7)%12] + '7', color: '#ff5555' };
            updateUI(vChord);
            playBass(midiToFreq(vChord.root - 12), playTime, energy, ens.bass, 1.0); 
            playChord(vChord, playTime, energy, ens.chord, 1.0); 
            playRide(playTime, true, energy);
            addTimelineEvent(beatTimestamp, 'chord', vChord.root, vChord.color);
        } else if (beatInMinute === 116) {
            const iChord = { root: rootChord.root, type: 'maj7', name: NOTE_NAMES[(rootChord.root)%12] + 'Maj7', color: '#ffffff' };
            updateUI(iChord);
            playBass(midiToFreq(iChord.root - 12), playTime, energy, ens.bass, 4.0); 
            playChord(iChord, playTime, energy, ens.chord, 4.0); 
            playCrash(playTime, energy);
            addTimelineEvent(beatTimestamp, 'chord', iChord.root, iChord.color);
        }
    } 
    else {
        // Groove phase
        const measureNumber = Math.floor(beatInMinute / BEATS_PER_MEASURE);
        const beatInMeasure = beatInMinute % BEATS_PER_MEASURE;
        const chordIndex = measureNumber % activeProgression.length;
        const chord = activeProgression[chordIndex];
        const nextChord = activeProgression[(chordIndex + 1) % activeProgression.length];
        
        if (beatInMeasure === 0) updateUI(chord);
        
        // Bass Behavior
        let bassPlay = true;
        if (pid === 'halftime' && (beatInMeasure === 1 || beatInMeasure === 3)) bassPlay = false;
        
        if (bassPlay) {
            const bassMidi = getWalkingBassNote(chord, nextChord, beatInMeasure, absoluteBeatNumber);
            playBass(midiToFreq(bassMidi), playTime, energy, ens.bass); 
            addTimelineEvent(beatTimestamp, 'bass', bassMidi, '#99aaff');
        }
        if (pid === 'frenetic') {
            const fMidi = getWalkingBassNote(chord, nextChord, beatInMeasure, absoluteBeatNumber + 0.5);
            playBass(midiToFreq(fMidi), playTime + (MS_PER_BEAT*0.5)/1000, energy, ens.bass, 0.3);
        }
        
        // Chords Behavior: only on beat 1 of each measure — let it breathe
        const cDur = pid === 'staccato' ? 0.4 : 1.8;
        if (beatInMeasure === 0) {
            playChord(chord, playTime, energy, ens.chord, cDur); 
            addTimelineEvent(beatTimestamp, 'chord', chord.root, chord.color);
        }
        
        // Ride: only accents on beats, ghost notes less often
        if (beatInMeasure === 0 || beatInMeasure === 2) {
            playRide(playTime, true, energy); 
        }
        if (beatInMeasure === 1 || beatInMeasure === 3) {
            playRide(playTime + (MS_PER_BEAT * 0.66) / 1000, false, energy);
        }
        
        // Melody: much sparser — aim for ~20-30% density
        let probThreshold = (0.88 - (energy * 0.25)) + (pid === 'minimalist' ? 0.3 : 0); 
        if (pid === 'chaos') probThreshold -= 0.1;
        
        for (let i = 0; i < 2; i++) {
            const eighthNoteAbsolute = absoluteBeatNumber * 2 + i;
            const swingOffsetMs = (i === 0) ? 0 : MS_PER_BEAT * 0.66;
            
            if (seededRandom(eighthNoteAbsolute * 7.7) > probThreshold) {
                let melodyMidi = getMelodyNote(chord, eighthNoteAbsolute);
                
                // Sustained instruments (wind/strings) need long notes; only vibraphone can be short
                const isPercussiveMelody = (ens.melody === 'vibraphone');
                const duration = isPercussiveMelody
                    ? ((seededRandom(eighthNoteAbsolute * 8.8) > 0.5) ? 0.4 : 0.8)
                    : ((seededRandom(eighthNoteAbsolute * 8.8) > 0.6) ? 0.8 : 1.4);
                playMelody(midiToFreq(melodyMidi), playTime + (swingOffsetMs/1000), duration, energy, ens.melody);
                addTimelineEvent(beatTimestamp + swingOffsetMs, 'melody', melodyMidi, '#ffffff');
                if(!isZenMode) {
                    setTimeout(() => createParticle(chord.color), Math.max(0, timeDeltaMs + swingOffsetMs));
                }
            }
        }
    }
}

function schedulerLoop() {
    if (!isPlaying) return;
    const nowTs = getCurrentTimeMs();
    
    let targetBeat = Math.ceil(nowTs / MS_PER_BEAT);
    if (nextScheduledBeat === null) nextScheduledBeat = targetBeat;
    while (nextScheduledBeat * MS_PER_BEAT < nowTs + LOOKAHEAD_MS) {
        scheduleBeat(nextScheduledBeat); nextScheduledBeat++;
    }
    
    let targetSecond = Math.ceil(nowTs / 1000);
    if (nextScheduledSecond === null) nextScheduledSecond = targetSecond;
    while (nextScheduledSecond * 1000 < nowTs + LOOKAHEAD_MS) {
        scheduleSecond(nextScheduledSecond); nextScheduledSecond++;
    }
}

const canvas = document.getElementById('timelineCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;

function renderTimeline() {
    if (!canvas) return;
    requestAnimationFrame(renderTimeline);
    if(isZenMode) return; 
    
    if (canvas.width !== canvas.offsetWidth) canvas.width = canvas.offsetWidth;
    if (canvas.height !== canvas.offsetHeight) canvas.height = canvas.offsetHeight;
    
    const nowMs = getCurrentTimeMs();
    const windowPast = 2000; const windowFuture = 2000; const totalWindow = windowPast + windowFuture;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    while (timelineEvents.length > 0 && timelineEvents[0].timeMs < nowMs - windowPast) {
        timelineEvents.shift();
    }
    
    for (const ev of timelineEvents) {
        const x = ((ev.timeMs - (nowMs - windowPast)) / totalWindow) * canvas.width;
        if (ev.type === 'tick') {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'; ctx.fillRect(x, 0, 1, canvas.height);
        } else {
            const y = canvas.height - ((ev.midi - 40) / 50) * canvas.height;
            ctx.fillStyle = ev.color; ctx.beginPath();
            ctx.arc(x, y, ev.type === 'chord' ? 6 : (ev.type === 'bass' ? 4 : 3), 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// Zen Mode Clock
function initZenClock() {
    const clock = document.getElementById('zenClock');
    if (!clock) return;
    clock.innerHTML = '';
    const structure = ['h1', 'h2', 'colon1', 'm1', 'm2', 'colon2', 's1', 's2'];
    structure.forEach(id => {
        const col = document.createElement('div');
        col.className = id.startsWith('colon') ? 'digit-colon' : 'digit-col';
        col.id = `zen-${id}`;
        
        if (id.startsWith('colon')) col.innerText = ':';
        else {
            const curr = document.createElement('div'); curr.className = 'digit current'; curr.innerText = '0';
            col.appendChild(curr);
        }
        clock.appendChild(col);
    });
}
initZenClock();

let lastTimeStr = "000000";

function updateZenClock(now) {
    if (!isZenMode) return;
    const h = now.getHours().toString().padStart(2, '0');
    const m = now.getMinutes().toString().padStart(2, '0');
    const s = now.getSeconds().toString().padStart(2, '0');
    const timeStr = `${h}${m}${s}`;
    
    if (timeStr === lastTimeStr) return;
    
    const ids = ['h1', 'h2', 'm1', 'm2', 's1', 's2'];
    for (let i = 0; i < 6; i++) {
        if (timeStr[i] !== lastTimeStr[i]) animateDigit(`zen-${ids[i]}`, timeStr[i]);
    }
    lastTimeStr = timeStr;
}

function animateDigit(colId, newChar) {
    const col = document.getElementById(colId);
    if(!col) return;
    const curr = col.querySelector('.current');
    
    const next = document.createElement('div');
    next.className = 'digit up'; 
    next.innerText = newChar;
    col.appendChild(next);
    
    void col.offsetWidth;
    
    if (curr) {
        curr.classList.remove('current');
        curr.classList.add('down'); 
    }
    next.classList.remove('up');
    next.classList.add('current'); 
    
    setTimeout(() => { if (curr && curr.parentNode) curr.parentNode.removeChild(curr); }, 600);
}

function toggleZenMode() {
    isZenMode = !isZenMode;
    const glass = document.getElementById('mainUI');
    const zen = document.getElementById('zenClock');
    if (isZenMode) {
        glass.classList.add('hidden');
        zen.classList.add('active');
        updateZenClock(new Date(getCurrentTimeMs())); 
    } else {
        glass.classList.remove('hidden');
        zen.classList.remove('active');
    }
}

const zenBtn = document.getElementById('zenBtn');
const zenClock = document.getElementById('zenClock');
if(zenBtn) zenBtn.addEventListener('click', toggleZenMode);
if(zenClock) zenClock.addEventListener('click', toggleZenMode);

const playBtn = document.getElementById('playBtn');
if(playBtn) {
    playBtn.addEventListener('click', async () => {
        if (!isPlaying) {
            await initAudio();
            isPlaying = true;
            playBtn.querySelector('.btn-text').innerText = 'Sincronizado al Universo';
            playBtn.style.pointerEvents = 'none';
            playBtn.style.opacity = '0.5';
            
            if(zenBtn) zenBtn.style.display = 'block';
            
            setInterval(schedulerLoop, 50); 
            renderTimeline(); 
        }
    });
}

setInterval(() => {
    const now = new Date(getCurrentTimeMs());
    if (!isZenMode) {
        const timeDisplay = document.getElementById('timeDisplay');
        if (timeDisplay) {
            timeDisplay.innerText = now.toLocaleTimeString('es-ES', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
    } else {
        updateZenClock(now);
    }
}, 50); 

function createParticle(color) {
    const visualizer = document.getElementById('visualizer');
    if(!visualizer) return;
    const particle = document.createElement('div');
    particle.className = 'particle';
    particle.style.left = `${Math.random() * 100}%`;
    particle.style.top = `${Math.random() * 100}%`;
    particle.style.width = '30px';
    particle.style.height = '30px';
    particle.style.background = `radial-gradient(circle, ${color}cc 0%, rgba(255,255,255,0) 70%)`;
    visualizer.appendChild(particle);
    setTimeout(() => particle.remove(), 1500);
}

// Inicialización de la interfaz de Viaje en el Tiempo
const timeInput = document.getElementById('timeTravelInput');
const travelBtn = document.getElementById('timeTravelBtn');
const resetBtn = document.getElementById('resetTimeBtn');

if (timeInput && travelBtn) {
    const updateTimeInputDefault = () => {
        const now = new Date(getCurrentTimeMs());
        const nowStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
        timeInput.value = nowStr;
    };
    
    if (timeTravelOffsetMs !== 0) {
        if (resetBtn) resetBtn.style.display = 'inline-block';
    }
    
    updateTimeInputDefault();
    
    travelBtn.addEventListener('click', () => {
        const selectedTimeVal = timeInput.value;
        if (!selectedTimeVal) return;
        
        const [hours, minutes] = selectedTimeVal.split(':').map(Number);
        
        const now = new Date();
        const targetDate = new Date(now.getTime());
        targetDate.setHours(hours, minutes, 0, 0);
        
        timeTravelOffsetMs = targetDate.getTime() - Date.now();
        localStorage.setItem('timeTravelOffsetMs', timeTravelOffsetMs.toString());
        
        // Reset del planificador para reiniciar el buffer de beats de forma limpia
        nextScheduledBeat = null;
        nextScheduledSecond = null;
        
        if (resetBtn) resetBtn.style.display = 'inline-block';
        
        // Actualizar UI de inmediato
        const virtualNow = new Date(getCurrentTimeMs());
        const timeDisplay = document.getElementById('timeDisplay');
        if (timeDisplay) {
            timeDisplay.innerText = virtualNow.toLocaleTimeString('es-ES', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
    });
    
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            timeTravelOffsetMs = 0;
            localStorage.setItem('timeTravelOffsetMs', '0');
            nextScheduledBeat = null;
            nextScheduledSecond = null;
            resetBtn.style.display = 'none';
            updateTimeInputDefault();
            
            // Actualizar UI de inmediato
            const virtualNow = new Date(getCurrentTimeMs());
            const timeDisplay = document.getElementById('timeDisplay');
            if (timeDisplay) {
                timeDisplay.innerText = virtualNow.toLocaleTimeString('es-ES', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
            }
        });
    }
}
