let timeTravelOffsetMs = parseInt(localStorage.getItem('timeTravelOffsetMs') || '0');
function getCurrentTimeMs() {
    return Date.now() + timeTravelOffsetMs;
}

function renderSchedule() {
    const list = document.getElementById('scheduleList');
    if (!list) return;
    list.innerHTML = '';
    
    const nowMs = getCurrentTimeMs();
    const currentMinute = Math.floor(nowMs / 60000);
    
    for (let i = 0; i < 15; i++) { // Mostrar 15 minutos futuros
        const data = getMinuteData(currentMinute + i);
        const isCurrent = i === 0;
        
        const card = document.createElement('div');
        card.className = `schedule-card ${isCurrent ? 'current' : ''}`;
        card.style.borderLeftColor = data.progression[0].color;
        
        // El minuto actual se refresca cada segundo para mostrar progreso? Mejor mostrar HH:MM normal.
        const d = data.date;
        const timeStr = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        
        card.innerHTML = `
            <div class="time-col">
                <span class="time">${timeStr}</span>
                ${isCurrent ? '<span class="badge">AHORA SONANDO</span>' : ''}
            </div>
            <div class="info-col">
                <h3>${data.personality.name}</h3>
                <p class="desc">${data.personality.desc}</p>
                <div class="tags">
                    <span class="tag" style="background: ${data.progression[0].color}22; color: ${data.progression[0].color}; border: 1px solid ${data.progression[0].color}44;">🎵 ${data.progressionName}</span>
                    <span class="tag energy-tag">${data.energyLabel}</span>
                    <span class="tag" style="background: rgba(255,255,255,0.1); color: white;">${data.ensemble.name}</span>
                </div>
            </div>
        `;
        list.appendChild(card);
    }
}

// Inicializar y refrescar
renderSchedule();
// Refrescar la lista exactamente cuando cambie de minuto
setInterval(() => {
    const s = new Date(getCurrentTimeMs()).getSeconds();
    if (s === 0) {
        renderSchedule();
    }
}, 1000);
