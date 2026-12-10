// Peta interaktif lokal berbasis SVG & HTML (tanpa library eksternal)
(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function buildCitySvgBackground() {
    return `
      <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <!-- Latar peta -->
        <rect width="800" height="500" fill="#E3E5D1" />

        <!-- Area blok & taman -->
        <rect x="40" y="35" width="180" height="110" rx="8" fill="#D5D9BF" />
        <rect x="260" y="40" width="210" height="120" rx="8" fill="#D8DCC4" />
        <rect x="515" y="45" width="240" height="145" rx="8" fill="#C9D1B3" />
        <rect x="55" y="190" width="175" height="135" rx="8" fill="#D8DCC4" />
        <rect x="275" y="205" width="200" height="125" rx="8" fill="#D2D7BD" />
        <rect x="520" y="230" width="230" height="150" rx="14" fill="#BFC9A8" />
        <rect x="55" y="365" width="210" height="100" rx="8" fill="#D5D9BF" />
        <rect x="305" y="365" width="190" height="100" rx="8" fill="#D8DCC4" />

        <!-- Jalan utama & persimpangan -->
        <path d="M0 172 H800" stroke="#EBEBD8" stroke-width="14" />
        <path d="M0 172 H800" stroke="#9BA685" stroke-width="1" stroke-opacity="0.45" />
        <path d="M0 345 H800" stroke="#EBEBD8" stroke-width="12" />
        <path d="M0 345 H800" stroke="#9BA685" stroke-width="1" stroke-opacity="0.45" />

        <path d="M242 0 V500" stroke="#EBEBD8" stroke-width="14" />
        <path d="M242 0 V500" stroke="#9BA685" stroke-width="1" stroke-opacity="0.45" />
        <path d="M498 0 V500" stroke="#EBEBD8" stroke-width="14" />
        <path d="M498 0 V500" stroke="#9BA685" stroke-width="1" stroke-opacity="0.45" />

        <!-- Jalan penghubung sekunder -->
        <path d="M120 0 V500" stroke="#EBEBD8" stroke-width="6" stroke-opacity="0.8" />
        <path d="M645 0 V500" stroke="#EBEBD8" stroke-width="6" stroke-opacity="0.8" />
        <path d="M0 95 H800" stroke="#EBEBD8" stroke-width="5" stroke-opacity="0.7" />
        <path d="M0 420 H800" stroke="#EBEBD8" stroke-width="5" stroke-opacity="0.7" />

        <!-- Sungai / jalur hijau -->
        <path d="M-20 475 Q 220 430, 420 455 T 820 400" fill="none" stroke="#9BA685" stroke-width="10" stroke-opacity="0.35" />

        <!-- Nama jalan realistis (pahlawan & bunga) -->
        <text x="88" y="176" fill="#455230" fill-opacity="0.52" font-size="11" font-weight="600" font-family="sans-serif">Jl. Melati</text>
        <text x="530" y="176" fill="#455230" fill-opacity="0.52" font-size="11" font-weight="600" font-family="sans-serif">Jl. Jenderal Sudirman</text>
        <text x="315" y="349" fill="#455230" fill-opacity="0.52" font-size="11" font-weight="600" font-family="sans-serif">Jl. Kartini</text>
        <text x="565" y="349" fill="#455230" fill-opacity="0.52" font-size="11" font-weight="600" font-family="sans-serif">Jl. Anggrek Raya</text>
        <text x="246" y="102" fill="#455230" fill-opacity="0.48" font-size="10.5" font-weight="600" font-family="sans-serif" transform="rotate(-90 246 102)">Jl. Diponegoro</text>
        <text x="502" y="295" fill="#455230" fill-opacity="0.48" font-size="10.5" font-weight="600" font-family="sans-serif" transform="rotate(-90 502 295)">Jl. Mawar</text>
      </svg>
    `;
  }

  function renderExploreMap(containerEl, places, activePlaceId, onSelectPin, onOpenDetail) {
    if (!containerEl) return;

    const pinNames = places.map((p) => p.name).join(', ') || 'Belum ada tempat';
    const activePlace = places.find((p) => p.id === activePlaceId) || null;

    let pinsHtml = '';
    places.forEach((place) => {
      const x = Math.min(92, Math.max(8, Number(place.coords?.x ?? 50)));
      const y = Math.min(88, Math.max(12, Number(place.coords?.y ?? 50)));
      const isActive = place.id === activePlaceId;

      pinsHtml += `
        <button
          type="button"
          data-pin-id="${escapeHtml(place.id)}"
          style="left: ${x}%; top: ${y}%;"
          class="map-pin group flex flex-col items-center focus:outline-none ${isActive ? 'is-active' : ''}"
          title="${escapeHtml(place.name)}"
        >
          <span class="px-2 py-0.5 mb-1 rounded-md text-[11px] font-semibold shadow-sm border whitespace-nowrap ${
            isActive
              ? 'bg-forest text-cream border-forest'
              : 'bg-surface text-forest border-sage group-hover:border-olive'
          }">
            ${escapeHtml(place.name)}
          </span>
          <span class="w-4 h-4 rounded-full border-2 border-surface shadow ${
            isActive ? 'bg-forest scale-110 pin-dot-active' : 'bg-olive group-hover:bg-forest'
          }"></span>
        </button>
      `;
    });

    const popupHtml = activePlace
      ? `
        <div class="map-popup-animate absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 bg-surface border-[1.5px] border-forest rounded-xl p-3.5 shadow-md z-30 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-sm font-bold text-forest truncate">${escapeHtml(activePlace.name)}</p>
            <p class="text-xs text-forest/75 truncate">${escapeHtml(activePlace.category)} · ${escapeHtml(activePlace.address)}</p>
            <p class="text-[11px] text-forest/70 mt-0.5">
              Work ${activePlace.iot.scores.kerja} · Study ${activePlace.iot.scores.belajar} · Hangout ${activePlace.iot.scores.nongkrong}
            </p>
          </div>
          <button
            type="button"
            id="map-popup-detail-btn"
            data-place-id="${escapeHtml(activePlace.id)}"
            class="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0"
          >
            Detail
          </button>
        </div>
      `
      : `
        <div class="absolute inset-x-0 bottom-3 flex justify-center pointer-events-none px-4 z-10">
          <span class="px-3 py-1 rounded-full bg-surface/85 border border-sage text-[11px] text-forest/80 truncate max-w-full">
            [Peta interaktif — pin: ${escapeHtml(pinNames)}]
          </span>
        </div>
      `;

    containerEl.innerHTML = `
      ${buildCitySvgBackground()}
      <div class="relative w-full h-full min-h-[300px]">
        ${pinsHtml}
        ${popupHtml}
      </div>
    `;

    containerEl.querySelectorAll('[data-pin-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-pin-id');
        if (onSelectPin) onSelectPin(id);
      });
    });

    const detailBtn = containerEl.querySelector('#map-popup-detail-btn');
    if (detailBtn) {
      detailBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = detailBtn.getAttribute('data-place-id');
        if (onOpenDetail) onOpenDetail(id);
      });
    }
  }

  function renderMiniMap(containerEl, place) {
    if (!containerEl || !place) return;
    const x = Math.min(88, Math.max(12, Number(place.coords?.x ?? 50)));
    const y = Math.min(80, Math.max(20, Number(place.coords?.y ?? 50)));

    containerEl.innerHTML = `
      ${buildCitySvgBackground()}
      <div class="relative w-full h-full">
        <div style="left: ${x}%; top: ${y}%;" class="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center z-10">
          <span class="px-2 py-0.5 mb-1 rounded bg-forest text-cream text-[11px] font-semibold shadow-sm whitespace-nowrap">
            ${escapeHtml(place.name)}
          </span>
          <span class="w-4 h-4 rounded-full bg-olive border-2 border-surface shadow"></span>
        </div>
        <span class="absolute bottom-2 right-2.5 px-2 py-0.5 rounded bg-surface/85 border border-sage text-[11px] text-forest/80 z-10">
          [Peta mini lokasi · ${escapeHtml(place.address)}]
        </span>
      </div>
    `;
  }

  function initPinPicker(pickerEl, xInput, yInput) {
    if (!pickerEl || !xInput || !yInput) return;

    function drawMarker() {
      const x = Number(xInput.value || 50);
      const y = Number(yInput.value || 50);
      pickerEl.innerHTML = `
        ${buildCitySvgBackground()}
        <div style="left: ${x}%; top: ${y}%;" class="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center pointer-events-none z-10">
          <span class="px-2 py-0.5 mb-0.5 rounded bg-forest text-cream text-[10px] font-semibold">Lokasi dipilih</span>
          <span class="w-3.5 h-3.5 rounded-full bg-olive border-2 border-surface shadow"></span>
        </div>
      `;
    }

    drawMarker();

    pickerEl.onclick = function (e) {
      const rect = pickerEl.getBoundingClientRect();
      const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
      const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
      xInput.value = Math.min(92, Math.max(8, x));
      yInput.value = Math.min(88, Math.max(12, y));
      drawMarker();
    };
  }

  window.LokalMapCanvas = {
    renderExploreMap,
    renderMiniMap,
    initPinPicker,
    escapeHtml,
  };
})();
