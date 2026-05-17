import math
import time
import sys
import io
from datetime import datetime

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

# Copia exacta del motor de Continuum Jazz en Python
SCALE = {
    'maj7': [0, 2, 4, 5, 7, 9, 11],
    'min7': [0, 2, 3, 5, 7, 9, 10],
    'dom7': [0, 2, 4, 5, 7, 9, 10],
    'min7b5': [0, 1, 3, 5, 6, 8, 10]
}

PROGRESSIONS = [
    "Blues Jazz F", 
    "Autumn Leaves", 
    "Blue Bossa Cmin", 
    "Rhythm Changes Bb", 
    "Shibuya Sunset", 
    "Circle Minor II-V-I"
]

PERSONALITIES = [
    {'id': 'standard', 'name': 'Ritmo Clásico', 'desc': 'Estructura habitual. Intro y Outro completos.'},
    {'id': 'sudden_drop', 'name': 'Entrada Directa', 'desc': 'Rompe la espera y arranca en el segundo 0.'},
    {'id': 'continuous', 'name': 'Flujo Continuo', 'desc': 'Sin pausa al final. Directo al siguiente minuto.'},
    {'id': 'epic_outro', 'name': 'Cierre Épico', 'desc': 'Acumula tensión durante 15 segundos antes de terminar.'},
    {'id': 'bass_feature', 'name': 'Intro: Solo de Bajo', 'desc': 'El contrabajo protagoniza los primeros segundos.'},
    {'id': 'seamless', 'name': 'Sin Pausas', 'desc': 'Ni intro ni outro. Puro groove ininterrumpido.'},
    {'id': 'piano_solo', 'name': 'Intro: Solo de Piano', 'desc': 'El piano inicia el minuto sin bajo.'},
    {'id': 'drum_solo', 'name': 'Outro: Solo de Batería', 'desc': 'El cierre es puro ritmo y platos.'},
    {'id': 'halftime', 'name': 'Bajo a Medio-Tiempo', 'desc': 'El contrabajo camina lento, marcando la mitad de notas.'},
    {'id': 'frenetic', 'name': 'Bajo a Doble-Tiempo', 'desc': 'Intensidad pura con contrabajo a corcheas.'},
    {'id': 'minimalist', 'name': 'Minimalista', 'desc': 'Pocas notas, mucha atmósfera y silencio.'},
    {'id': 'staccato', 'name': 'Acordes Staccato', 'desc': 'Toques muy cortos y rítmicos en el piano.'},
    {'id': 'chaos', 'name': 'Caos Armónico', 'desc': 'Acordes disonantes y melodías locas.'},
    {'id': 'march', 'name': 'Marcha Militar', 'desc': 'Ritmo muy marcado y bajo implacable.'}
]

ENSEMBLES = [
    {'id': 'standard', 'name': '🎷 Trío Jazz (Piano + Saxo)'},
    {'id': 'vibraphone_trio', 'name': '🎐 Cuarteto con Vibráfono'},
    {'id': 'organ_groove', 'name': '🎹 Trío de Órgano Hammond'},
    {'id': 'ethereal', 'name': '☁️ Atmósfera (Pads y Flauta)'},
    {'id': 'synthwave', 'name': '⚡ Jazz Electrónico'},
    {'id': 'lofi', 'name': '📻 Lo-Fi Chill'},
    {'id': 'orchestral_strings', 'name': '🎻 Cuarteto de Cuerdas'},
    {'id': 'brass_section', 'name': '🎺 Sección de Metales'},
    {'id': 'woodwinds', 'name': '🍃 Ensamble de Maderas'},
    {'id': 'jazz_orchestra', 'name': '🎼 Big Band Orchestral'},
    {'id': 'classical_trio', 'name': '🎹 Trío Clásico (Piano y Violín)'}
]

def seeded_random(seed):
    x = math.sin(seed * 9999.9999) * 10000
    return x - math.floor(x)

def get_energy_level(hour, minute):
    hours = hour + (minute / 60.0)
    return (math.cos((hours - 14) * math.pi / 12) + 1) / 2

def get_energy_label(energy):
    if energy < 0.2: return '🌌 Muy Relax'
    if energy < 0.4: return '🌙 Noche Suave'
    if energy < 0.6: return '🌅 Madrugada/Atardecer'
    if energy < 0.8: return '☀️ Día Activo'
    return '⚡ Máxima Energía'

def simulate_hour_minute(hour, minute):
    now = datetime.now()
    dt = datetime(now.year, now.month, now.day, hour, minute, 0, 0)
    epoch_seconds = time.mktime(dt.timetuple())
    time_ms = int(epoch_seconds * 1000)
    absolute_minute = int(time_ms / 60000)
    
    energy = get_energy_level(hour, minute)
    energy_label = get_energy_label(energy)
    
    prog_idx = int(seeded_random(absolute_minute * 3.14) * len(PROGRESSIONS))
    progression = PROGRESSIONS[prog_idx]
    
    # 1. Filtrado de Ensambles basado en energía
    available_ensembles = ENSEMBLES
    if energy < 0.3:
        available_ensembles = [e for e in ENSEMBLES if e['id'] in ['ethereal', 'lofi', 'orchestral_strings', 'classical_trio', 'vibraphone_trio', 'woodwinds']]
    elif energy > 0.7:
        available_ensembles = [e for e in ENSEMBLES if e['id'] in ['standard', 'organ_groove', 'synthwave', 'brass_section', 'jazz_orchestra', 'classical_trio']]
        
    if not available_ensembles:
        available_ensembles = ENSEMBLES
        
    ens_idx = int(seeded_random(absolute_minute * 5.55) * len(available_ensembles))
    ensemble = available_ensembles[ens_idx]
    
    # 2. Filtrado de Personalidades basado en energía y compatibilidad acústica
    available_personalities = PERSONALITIES
    if energy < 0.3:
        available_personalities = [p for p in PERSONALITIES if p['id'] in ['standard', 'continuous', 'seamless', 'minimalist', 'piano_solo', 'bass_feature', 'halftime']]
    elif energy > 0.7:
        available_personalities = [p for p in PERSONALITIES if p['id'] in ['standard', 'continuous', 'frenetic', 'staccato', 'epic_outro', 'drum_solo', 'sudden_drop', 'march']]
        
    # Reglas acústicas
    if ensemble['id'] in ['ethereal', 'woodwinds', 'orchestral_strings']:
        available_personalities = [p for p in available_personalities if p['id'] not in ['staccato', 'march', 'chaos']]
        
    if ensemble['id'] in ['lofi', 'synthwave']:
        available_personalities = [p for p in available_personalities if p['id'] not in ['march', 'chaos']]
        
    if not available_personalities:
        available_personalities = [p for p in PERSONALITIES if p['id'] == 'standard']
        
    p_idx = int(seeded_random(absolute_minute * 4.44) * len(available_personalities))
    personality = available_personalities[p_idx]
    
    return {
        'hour': f"{hour:02d}:{minute:02d}",
        'energy': f"{energy:.2f} ({energy_label})",
        'progression': progression,
        'personality': personality['name'],
        'ensemble': ensemble['name']
    }

if __name__ == "__main__":
    import sys
    if len(sys.argv) >= 3:
        h = int(sys.argv[1])
        m = int(sys.argv[2])
        res = simulate_hour_minute(h, m)
        print(f"--- Simulación para las {res['hour']} ---")
        print(f"Energía:      {res['energy']}")
        print(f"Progresión:   {res['progression']}")
        print(f"Personalidad: {res['personality']}")
        print(f"Ensamble:     {res['ensemble']}")
    else:
        # Imprimir la simulación de 24 horas inteligente
        print(f"{'HORA':<8} | {'ENERGÍA':<22} | {'PROGRESIÓN':<20} | {'PERSONALIDAD':<22} | {'ENSAMBLE':<30}")
        print("-" * 115)
        for h in range(24):
            res = simulate_hour_minute(h, 0)
            print(f"{res['hour']:<8} | {res['energy']:<22} | {res['progression']:<20} | {res['personality']:<22} | {res['ensemble']:<30}")
