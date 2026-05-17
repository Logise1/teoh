import mido
from mido import Message, MidiFile, MidiTrack

# Configuración del tempo y duración
# 480 ticks por negra es un estándar común en MIDI
TICKS_PER_BEAT = 480 
# Duración de la nota (1 redonda = 4 negras, pero la haremos un poco más corta para que haya silencio entre compases)
# Asumiendo compás de 4/4. Una nota C4 durará 3 tiempos, con 1 tiempo de silencio.
NOTE_DURATION = TICKS_PER_BEAT * 3 
REST_DURATION = TICKS_PER_BEAT * 1

# Nota C4 (Middle C) en MIDI es el valor 60
NOTE_C4 = 60
# Velocidad (volumen) estándar
VELOCITY = 64 

# Mapeo de tus instrumentos a programas General MIDI (GM)
INSTRUMENTS = [
    # --- LOS QUE YA TENÍAS ---
    {"name": "Piano", "program": 0, "is_percussion": False, "note": NOTE_C4},       # 0s - 2s (C4)
    {"name": "Bass", "program": 32, "is_percussion": False, "note": 36},            # 2s - 4s (C2)
    {"name": "Sax", "program": 65, "is_percussion": False, "note": NOTE_C4},        # 4s - 6s (C4)
    {"name": "Ride", "note": 51, "is_percussion": True},                            # 6s - 8s (Ride)
    {"name": "Crash", "note": 49, "is_percussion": True},                           # 8s - 10s (Crash)
    {"name": "Violin", "program": 40, "is_percussion": False, "note": NOTE_C4},     # 10s - 12s (C4)
    {"name": "Trumpet", "program": 56, "is_percussion": False, "note": NOTE_C4},    # 12s - 14s (C4)
    
    # --- NUEVOS INSTRUMENTOS FALTANTES ---
    {"name": "Organ", "program": 16, "is_percussion": False, "note": NOTE_C4},      # 14s - 16s (Órgano Hammond - C4)
    {"name": "Pad", "program": 89, "is_percussion": False, "note": NOTE_C4},        # 16s - 18s (Pad Cálido - C4)
    {"name": "Vibraphone", "program": 11, "is_percussion": False, "note": NOTE_C4},  # 18s - 20s (Vibráfono - C4)
    {"name": "Flute", "program": 73, "is_percussion": False, "note": NOTE_C4},      # 20s - 22s (Flauta - C4)
    {"name": "Clarinet", "program": 71, "is_percussion": False, "note": NOTE_C4},   # 22s - 24s (Clarinete - C4)
    {"name": "Trombone", "program": 57, "is_percussion": False, "note": 48},        # 24s - 26s (Trombón - C3/Midi 48)
    {"name": "Bassoon", "program": 70, "is_percussion": False, "note": 48},         # 26s - 28s (Fagot - C3/Midi 48)
    {"name": "Cello", "program": 42, "is_percussion": False, "note": 48},           # 28s - 30s (Chelo bowed - C3/Midi 48)
    {"name": "SynthBass", "program": 38, "is_percussion": False, "note": 36},       # 30s - 32s (Bajo Sintético - C2/Midi 36)
    {"name": "Horn", "program": 60, "is_percussion": False, "note": NOTE_C4}        # 32s - 34s (Trompa Francesa - C4)
]


# Crear un nuevo archivo MIDI (Formato 1, multi-pista)
mid = MidiFile(ticks_per_beat=TICKS_PER_BEAT, type=1)

# Tiempo total acumulado (para saber en qué compás empezar a tocar)
current_start_time = 0
# Contador para asignar un canal único a cada instrumento melódico
melodic_channel = 0 

# Bucle a través de los instrumentos
for instr in INSTRUMENTS:
    track = MidiTrack()
    mid.tracks.append(track)
    
    # Añadir el nombre de la pista (útil para editores como Flat.io)
    track.append(mido.MetaMessage('track_name', name=instr["name"], time=0))

    if not instr["is_percussion"]:
        # Asignar un canal único (0-8, 11-15)
        current_channel = melodic_channel
        melodic_channel += 1
        if melodic_channel == 9: # El canal 9 (base 0) es exclusivo de percusión GM
            melodic_channel = 10
            
        # 1. Asignar el instrumento a su canal específico
        track.append(Message('program_change', program=instr["program"], channel=current_channel, time=0))
        
        # 2. Silencio inicial (delta time)
        track.append(Message('note_on', note=instr["note"], velocity=VELOCITY, channel=current_channel, time=current_start_time))
        
        # Nota Off (Deja de sonar)
        track.append(Message('note_off', note=instr["note"], velocity=VELOCITY, channel=current_channel, time=NOTE_DURATION))
        
    else:
        percussion_channel = 9 
        percussion_note = instr["note"]
        
        # Nota On (Golpe de platillo) - Espera su turno
        track.append(Message('note_on', note=percussion_note, velocity=VELOCITY, channel=percussion_channel, time=current_start_time))
        
        # Nota Off 
        track.append(Message('note_off', note=percussion_note, velocity=VELOCITY, channel=percussion_channel, time=NOTE_DURATION))

    # Actualizar el tiempo para el *siguiente* instrumento en el bucle principal.
    current_start_time += (NOTE_DURATION + REST_DURATION)

# Guardar el archivo
output_filename = 'instrumentos_por_pista.mid'
mid.save(output_filename)
print(f"Archivo MIDI '{output_filename}' generado con éxito.")
print("Cada compás reproducirá un instrumento distinto en canales separados.")