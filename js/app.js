// Controller utama LokalMap (Vanilla JavaScript + LocalStorage)
(function () {
  const { loadState, saveState, resetState, slugify, buildDefaultIoT, compressImageFile } = window.LokalStorage;
  const { renderExploreMap, renderMiniMap, initPinPicker, escapeHtml } = window.LokalMapCanvas;

  let appState = loadState();
  let currentView = 'explore'; // 'explore' | 'detail' | 'profile' | 'login'
  let viewHistory = [];
  let activeCategory = 'Semua';
  let searchQuery = '';
  let activePlaceId = appState.places[0]?.id || null;
  let detailPlaceId = appState.places[0]?.id || null;
  let profileTab = 'reviews'; // 'reviews' | 'saved' | 'settings'
  let isRegisterMode = false;

  let photoUploaders = {};

  // ==================== DOM REFERENCES ====================
  const views = {
    explore: document.getElementById('view-explore'),
    detail: document.getElementById('view-detail'),
    profile: document.getElementById('view-profile'),
    login: document.getElementById('view-login'),
  };

  const navSearchWrap = document.getElementById('nav-search-wrap');
  const globalSearchInput = document.getElementById('global-search');
  const navLoginBtn = document.getElementById('nav-login-btn');
  const navAvatarBtn = document.getElementById('nav-avatar-btn');
  const placeListEl = document.getElementById('place-list');
  const placeEmptyEl = document.getElementById('place-empty-state');
  const exploreMapEl = document.getElementById('explore-map');
  const categoryFiltersEl = document.getElementById('category-filters');

  // ==================== HELPERS ====================
  function showToast(message) {
    const toast = document.getElementById('toast-notice');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 2600);
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.remove('hidden');
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
  }

  function persistState() {
    const ok = saveState(appState);
    if (!ok) {
      showToast('Penyimpanan browser penuh. Coba hapus atau perkecil ukuran foto.');
    }
    return ok;
  }

  function openImagePreview(src, caption) {
    if (!src) return;
    document.getElementById('image-preview-full').src = src;
    document.getElementById('image-preview-caption').textContent = caption || 'Pratinjau foto';
    openModal('modal-image-preview');
  }

  function setupPhotoUploader({
    fileInputId,
    previewWrapId,
    previewImgId,
    removeBtnId,
    emptyPlaceholderId = null,
    maxDimension = 720,
    quality = 0.76,
  }) {
    const fileInput = document.getElementById(fileInputId);
    const previewWrap = document.getElementById(previewWrapId);
    const previewImg = document.getElementById(previewImgId);
    const removeBtn = document.getElementById(removeBtnId);
    const emptyEl = emptyPlaceholderId ? document.getElementById(emptyPlaceholderId) : null;
    let currentDataUrl = '';

    function setPhoto(url) {
      currentDataUrl = url || '';
      if (currentDataUrl) {
        previewImg.src = currentDataUrl;
        previewImg.classList.remove('hidden');
        if (!emptyEl) previewWrap.classList.remove('hidden');
        if (emptyEl) emptyEl.classList.add('hidden');
        removeBtn.classList.remove('hidden');
      } else {
        previewImg.src = '';
        if (emptyEl) {
          previewImg.classList.add('hidden');
          emptyEl.classList.remove('hidden');
          removeBtn.classList.add('hidden');
        } else {
          previewWrap.classList.add('hidden');
        }
      }
    }

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const compressed = await compressImageFile(file, maxDimension, quality);
        setPhoto(compressed);
      } catch (err) {
        showToast(err.message || 'Gagal memproses gambar.');
        fileInput.value = '';
      }
    });

    removeBtn.addEventListener('click', () => {
      fileInput.value = '';
      setPhoto('');
    });

    return {
      getPhoto: () => currentDataUrl,
      setPhoto: (url) => {
        fileInput.value = '';
        setPhoto(url);
      },
    };
  }

  function getInitials(name) {
    const parts = String(name || 'NP').trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return (parts[0] || 'NP').slice(0, 2).toUpperCase();
  }

  function getScoreLabel(score) {
    if (score >= 80) return 'Sangat cocok';
    if (score >= 60) return 'Cocok';
    return 'Kurang cocok';
  }

  function getBestActivity(scores) {
    const entries = [
      { label: 'Belajar', value: scores.belajar },
      { label: 'Kerja / WFA', value: scores.kerja },
      { label: 'Santai', value: scores.santai },
      { label: 'Nongkrong', value: scores.nongkrong },
    ];
    entries.sort((a, b) => b.value - a.value);
    return entries[0];
  }

  function getFilteredPlaces() {
    const q = searchQuery.trim().toLowerCase();
    return appState.places.filter((place) => {
      const matchCat = activeCategory === 'Semua' || place.category === activeCategory;
      const matchSearch =
        !q ||
        place.name.toLowerCase().includes(q) ||
        place.category.toLowerCase().includes(q) ||
        place.address.toLowerCase().includes(q) ||
        (place.description || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }

  // ==================== NAVIGATION & VIEW ROUTER ====================
  function updateNavbar() {
    const showSearch = currentView !== 'login';
    navSearchWrap.classList.toggle('hidden', !showSearch);

    if (appState.user.isLoggedIn && currentView !== 'login') {
      navLoginBtn.classList.add('hidden');
      navAvatarBtn.classList.remove('hidden');
      if (appState.user.avatarUrl) {
        navAvatarBtn.innerHTML = `<img src="${escapeHtml(appState.user.avatarUrl)}" alt="${escapeHtml(appState.user.name)}" class="w-full h-full object-cover" />`;
      } else {
        navAvatarBtn.textContent = getInitials(appState.user.name);
      }
      navAvatarBtn.title = appState.user.name;
    } else {
      navLoginBtn.classList.remove('hidden');
      navAvatarBtn.classList.add('hidden');
    }
  }

  function navigateTo(viewName, options = {}) {
    if (!options.isBack && currentView && currentView !== viewName) {
      viewHistory.push(currentView);
      if (viewHistory.length > 20) viewHistory.shift();
    }
    currentView = viewName;

    Object.entries(views).forEach(([key, section]) => {
      if (key === viewName) {
        section.classList.remove('hidden-view', 'view-animate');
        void section.offsetWidth;
        section.classList.add('view-animate');
      } else {
        section.classList.add('hidden-view');
        section.classList.remove('view-animate');
      }
    });

    updateNavbar();

    let targetHash = '#tempat-umum';
    if (viewName === 'explore') {
      targetHash = '#tempat-umum';
      renderExploreView();
    } else if (viewName === 'detail') {
      if (options.placeId) {
        detailPlaceId = options.placeId;
      }
      targetHash = `#detail=${encodeURIComponent(detailPlaceId || '')}`;
      renderDetailView();
    } else if (viewName === 'profile') {
      targetHash = '#profil';
      renderProfileView();
    } else if (viewName === 'login') {
      targetHash = '#masuk';
    }

    if (window.location.hash !== targetHash && !options.fromHash) {
      if (!window.location.hash) {
        history.replaceState(null, '', targetHash);
      } else {
        window.location.hash = targetHash;
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goBack() {
    while (viewHistory.length > 0) {
      const prev = viewHistory.pop();
      if (prev && prev !== currentView) {
        navigateTo(prev, { isBack: true });
        return;
      }
    }
    navigateTo('explore', { isBack: true });
  }

  // ==================== VIEW: TEMPAT UMUM (EXPLORE) ====================
  function renderExploreView() {
    const filtered = getFilteredPlaces();

    // Sinkronkan pill kategori aktif
    categoryFiltersEl.querySelectorAll('[data-category]').forEach((btn) => {
      const isCat = btn.getAttribute('data-category') === activeCategory;
      btn.classList.toggle('is-active', isCat);
    });

    if (filtered.length === 0) {
      placeListEl.innerHTML = '';
      placeEmptyEl.classList.remove('hidden');
      activePlaceId = null;
      renderExploreMap(exploreMapEl, [], null, null, null);
      return;
    }

    placeEmptyEl.classList.add('hidden');

    if (!filtered.some((p) => p.id === activePlaceId)) {
      activePlaceId = filtered[0].id;
    }

    placeListEl.innerHTML = filtered
      .map((place, index) => {
        const isActive = place.id === activePlaceId;
        const scores = place.iot?.scores || { kerja: 80, belajar: 80, nongkrong: 60 };
        const delayMs = Math.min(index, 8) * 45;
        const thumbHtml = place.photoUrl
          ? `<img src="${escapeHtml(place.photoUrl)}" alt="${escapeHtml(place.name)}" class="w-full h-full object-cover rounded-lg" />`
          : `<span class="text-xs text-forest/70">Foto</span>`;

        return `
          <article
            data-place-card="${escapeHtml(place.id)}"
            style="animation-delay: ${delayMs}ms"
            class="wireframe-card card-animate rounded-xl p-3 flex items-center gap-3.5 cursor-pointer ${isActive ? 'is-active' : ''}"
          >
            <div class="wireframe-placeholder w-20 h-20 rounded-lg shrink-0 flex items-center justify-center overflow-hidden">
              ${thumbHtml}
            </div>
            <div class="min-w-0 flex-1 space-y-1">
              <h2 class="text-sm sm:text-base font-bold text-forest truncate">${escapeHtml(place.name)}</h2>
              <p class="text-xs text-forest/75 truncate">${escapeHtml(place.category)} · ${escapeHtml(place.distance || '450 m')}</p>
              <p class="text-xs text-forest/85 font-medium truncate">
                Work ${scores.kerja} · Study ${scores.belajar} · Hangout ${scores.nongkrong}
              </p>
            </div>
          </article>
        `;
      })
      .join('');

    // Event klik kartu -> buka Detail Tempat
    placeListEl.querySelectorAll('[data-place-card]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-place-card');
        activePlaceId = id;
        navigateTo('detail', { placeId: id });
      });

      card.addEventListener('mouseenter', () => {
        const id = card.getAttribute('data-place-card');
        if (activePlaceId !== id) {
          activePlaceId = id;
          updateActiveCardHighlight();
          renderExploreMap(
            exploreMapEl,
            filtered,
            activePlaceId,
            handlePinSelect,
            (pid) => navigateTo('detail', { placeId: pid })
          );
        }
      });
    });

    renderExploreMap(
      exploreMapEl,
      filtered,
      activePlaceId,
      handlePinSelect,
      (pid) => navigateTo('detail', { placeId: pid })
    );
  }

  function updateActiveCardHighlight() {
    placeListEl.querySelectorAll('[data-place-card]').forEach((card) => {
      const isMatch = card.getAttribute('data-place-card') === activePlaceId;
      card.classList.toggle('is-active', isMatch);
    });
  }

  function handlePinSelect(placeId) {
    activePlaceId = placeId;
    updateActiveCardHighlight();
    const filtered = getFilteredPlaces();
    renderExploreMap(
      exploreMapEl,
      filtered,
      activePlaceId,
      handlePinSelect,
      (pid) => navigateTo('detail', { placeId: pid })
    );
  }

  // ==================== VIEW: DETAIL TEMPAT ====================
  function renderDetailView() {
    const place = appState.places.find((p) => p.id === detailPlaceId) || appState.places[0];
    if (!place) {
      navigateTo('explore');
      return;
    }
    detailPlaceId = place.id;

    // Galeri foto
    const galleryEl = document.getElementById('detail-gallery');
    if (place.photoUrl) {
      galleryEl.innerHTML = `<img src="${escapeHtml(place.photoUrl)}" alt="${escapeHtml(place.name)}" class="w-full h-full object-cover cursor-zoom-in" />`;
      galleryEl.querySelector('img').addEventListener('click', () => {
        openImagePreview(place.photoUrl, place.name);
      });
    } else {
      galleryEl.innerHTML = `<span class="text-xs sm:text-sm text-forest/75">[Galeri foto]</span>`;
    }

    // Info utama
    document.getElementById('detail-title').textContent = place.name;
    document.getElementById('detail-meta').textContent = `${place.category} · ${place.hours} · ${place.address}`;

    const descEl = document.getElementById('detail-description');
    if (place.description) {
      descEl.textContent = place.description;
      descEl.classList.remove('hidden');
    } else {
      descEl.classList.add('hidden');
    }

    const supEl = document.getElementById('detail-supporting');
    if (place.supportingInfo) {
      supEl.textContent = `Info pendukung: ${place.supportingInfo}`;
      supEl.classList.remove('hidden');
    } else {
      supEl.classList.add('hidden');
    }

    // Tombol Simpan
    const saveBtn = document.getElementById('btn-save-place');
    const isSaved = appState.savedPlaceIds.includes(place.id);
    saveBtn.textContent = isSaved ? 'Tersimpan' : 'Simpan';
    saveBtn.className = isSaved
      ? 'pill-btn is-active px-4 py-2 rounded-lg text-sm font-medium'
      : 'btn-outline px-4 py-2 rounded-lg text-sm font-medium';

    // Peta mini
    renderMiniMap(document.getElementById('detail-mini-map'), place);

    // Ulasan
    const reviews = Array.isArray(place.reviews) ? place.reviews : [];
    document.getElementById('detail-reviews-heading').textContent = `Ulasan (${reviews.length})`;
    const reviewsListEl = document.getElementById('detail-reviews-list');

    if (reviews.length === 0) {
      reviewsListEl.innerHTML = `
        <p class="py-4 text-sm text-forest/70">Belum ada ulasan untuk tempat ini. Jadilah yang pertama menulis ulasan!</p>
      `;
    } else {
      reviewsListEl.innerHTML = reviews
        .map((rev) => {
          const isCurrentUser = rev.isMine || (appState.user.isLoggedIn && rev.author === appState.user.name);
          const avatarHtml = isCurrentUser && appState.user.avatarUrl
            ? `<img src="${escapeHtml(appState.user.avatarUrl)}" alt="${escapeHtml(rev.author)}" class="w-full h-full object-cover" />`
            : `${escapeHtml(getInitials(rev.author))}`;

          const reviewPhotoHtml = rev.photoUrl
            ? `
              <button type="button" data-preview-photo="${escapeHtml(rev.photoUrl)}" data-preview-caption="Ulasan ${escapeHtml(rev.author)} di ${escapeHtml(place.name)}" class="mt-2 block group focus:outline-none">
                <img src="${escapeHtml(rev.photoUrl)}" alt="Foto ulasan ${escapeHtml(rev.author)}" class="w-32 h-24 object-cover rounded-lg border border-sage group-hover:border-olive transition-colors cursor-zoom-in" />
              </button>
            `
            : '';

          return `
          <div class="py-3.5 flex items-start gap-3">
            <div class="w-9 h-9 rounded-full bg-sage/35 border border-sage shrink-0 flex items-center justify-center overflow-hidden text-xs font-bold text-forest">
              ${avatarHtml}
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-sm text-forest">
                <span class="font-bold">${escapeHtml(rev.author)}</span>
                <span class="text-forest/75"> · Bintang ${rev.rating}/5</span>
                ${rev.timeAgo ? `<span class="text-xs text-forest/60"> · ${escapeHtml(rev.timeAgo)}</span>` : ''}
              </p>
              <p class="text-sm text-forest/85 mt-0.5">${escapeHtml(rev.text)}</p>
              ${reviewPhotoHtml}
            </div>
          </div>
        `;
        })
        .join('');

      reviewsListEl.querySelectorAll('[data-preview-photo]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openImagePreview(btn.getAttribute('data-preview-photo'), btn.getAttribute('data-preview-caption'));
        });
      });
    }

    // Kartu IoT Prototype
    const iot = place.iot;
    document.getElementById('iot-profile-line').textContent = `PROFIL LOKASI · ${iot.environment} · Device ${iot.deviceId}`;
    document.getElementById('iot-updated-line').textContent = iot.updatedAt;

    const best = getBestActivity(iot.scores);
    document.getElementById('iot-best-activity').textContent = best.label;
    document.getElementById('iot-best-score').textContent = best.value;

    document.getElementById('iot-temp-val').textContent = iot.temperature;
    document.getElementById('iot-temp-note').textContent = iot.temperatureNote;
    document.getElementById('iot-humidity-val').textContent = iot.humidity;
    document.getElementById('iot-humidity-note').textContent = iot.humidityNote;
    document.getElementById('iot-noise-val').textContent = iot.noise;
    document.getElementById('iot-noise-note').textContent = iot.noiseNote;
    document.getElementById('iot-air-val').textContent = iot.airQuality;
    document.getElementById('iot-air-note').textContent = iot.airQualityNote;

    const bars = [
      { label: 'Belajar', score: iot.scores.belajar },
      { label: 'Kerja / WFA', score: iot.scores.kerja },
      { label: 'Santai', score: iot.scores.santai },
      { label: 'Nongkrong', score: iot.scores.nongkrong },
    ];

    const barsContainer = document.getElementById('iot-activity-bars');
    barsContainer.innerHTML = bars
      .map(
        (item) => `
        <div class="space-y-1">
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-forest">${item.label}</span>
            <span class="text-forest/80"><strong class="text-forest">${item.score}</strong>/100 · ${getScoreLabel(item.score)}</span>
          </div>
          <div class="score-track">
            <div class="score-fill ${item.score < 60 ? 'is-low' : ''}" data-target-width="${item.score}" style="width: 0%"></div>
          </div>
        </div>
      `
      )
      .join('');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        barsContainer.querySelectorAll('[data-target-width]').forEach((bar) => {
          bar.style.width = `${bar.getAttribute('data-target-width')}%`;
        });
      });
    });
  }

  // ==================== VIEW: PROFIL PENGGUNA ====================
  function getUserReviews() {
    const userReviews = [];
    appState.places.forEach((place) => {
      (place.reviews || []).forEach((rev) => {
        if (rev.isMine || rev.author === appState.user.name) {
          userReviews.push({ place, review: rev });
        }
      });
    });
    return userReviews;
  }

  function renderProfileView() {
    const profileAvatarEl = document.getElementById('profile-avatar-wrap');
    if (appState.user.avatarUrl) {
      profileAvatarEl.innerHTML = `<img src="${escapeHtml(appState.user.avatarUrl)}" alt="${escapeHtml(appState.user.name)}" class="w-full h-full object-cover" />`;
    } else {
      profileAvatarEl.innerHTML = `<span class="text-xs text-forest/75">Foto</span>`;
    }

    document.getElementById('profile-name').textContent = appState.user.name;
    document.getElementById('profile-email').textContent = appState.user.email;

    const myReviews = getUserReviews();
    const savedPlaces = appState.places.filter((p) => appState.savedPlaceIds.includes(p.id));

    document.getElementById('profile-review-count').textContent = myReviews.length;
    document.getElementById('profile-saved-count').textContent = savedPlaces.length;

    document.querySelectorAll('#profile-tabs [data-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === profileTab);
    });

    const contentEl = document.getElementById('profile-tab-content');

    if (profileTab === 'reviews') {
      if (myReviews.length === 0) {
        contentEl.innerHTML = `
          <div class="wireframe-card rounded-xl p-6 text-center">
            <p class="text-sm font-medium text-forest">Anda belum menulis ulasan.</p>
            <p class="text-xs text-forest/70 mt-1">Buka salah satu tempat di Tempat Umum untuk memberikan ulasan.</p>
          </div>
        `;
        return;
      }

      contentEl.innerHTML = myReviews
        .map(({ place, review }) => {
          const thumbSrc = review.photoUrl || place.photoUrl;
          const thumbHtml = thumbSrc
            ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(place.name)}" class="w-full h-full object-cover rounded-lg" />`
            : `<span class="text-xs text-forest/70">Foto</span>`;

          return `
            <div class="wireframe-card rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div class="flex items-center gap-4 min-w-0">
                <div class="wireframe-placeholder w-20 h-16 rounded-lg shrink-0 flex items-center justify-center overflow-hidden">
                  ${thumbHtml}
                </div>
                <div class="min-w-0 space-y-1">
                  <button type="button" data-open-place="${escapeHtml(place.id)}" class="text-base font-bold text-forest hover:text-olive text-left truncate block">
                    ${escapeHtml(place.name)}
                  </button>
                  <p class="text-xs text-forest/75">Bintang ${review.rating}/5 · ${escapeHtml(review.timeAgo || 'Baru saja')}${review.photoUrl ? ' · Dengan foto' : ''}</p>
                  <p class="text-sm text-forest/90 line-clamp-2">${escapeHtml(review.text)}</p>
                </div>
              </div>
              <button
                type="button"
                data-edit-review="${escapeHtml(review.id)}"
                data-edit-place="${escapeHtml(place.id)}"
                class="btn-outline px-4 py-2 rounded-lg text-sm font-medium shrink-0 self-end sm:self-center"
              >
                Edit
              </button>
            </div>
          `;
        })
        .join('');

      contentEl.querySelectorAll('[data-open-place]').forEach((btn) => {
        btn.addEventListener('click', () => {
          navigateTo('detail', { placeId: btn.getAttribute('data-open-place') });
        });
      });

      contentEl.querySelectorAll('[data-edit-review]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.getAttribute('data-edit-place');
          const rid = btn.getAttribute('data-edit-review');
          const place = appState.places.find((p) => p.id === pid);
          const rev = place?.reviews.find((r) => r.id === rid);
          if (!rev) return;

          document.getElementById('edit-review-place-id').value = pid;
          document.getElementById('edit-review-id').value = rid;
          document.getElementById('edit-review-rating').value = String(rev.rating);
          document.getElementById('edit-review-text').value = rev.text;
          photoUploaders.editReview.setPhoto(rev.photoUrl || '');
          openModal('modal-edit-review');
        });
      });
    } else if (profileTab === 'saved') {
      if (savedPlaces.length === 0) {
        contentEl.innerHTML = `
          <div class="wireframe-card rounded-xl p-6 text-center">
            <p class="text-sm font-medium text-forest">Belum ada tempat yang disimpan.</p>
            <p class="text-xs text-forest/70 mt-1">Klik tombol "Simpan" pada halaman detail tempat.</p>
          </div>
        `;
        return;
      }

      contentEl.innerHTML = savedPlaces
        .map((place) => {
          const thumbHtml = place.photoUrl
            ? `<img src="${escapeHtml(place.photoUrl)}" alt="${escapeHtml(place.name)}" class="w-full h-full object-cover rounded-lg" />`
            : `<span class="text-xs text-forest/70">Foto</span>`;

          return `
            <div class="wireframe-card rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div class="flex items-center gap-4 min-w-0">
                <div class="wireframe-placeholder w-20 h-16 rounded-lg shrink-0 flex items-center justify-center overflow-hidden">
                  ${thumbHtml}
                </div>
                <div class="min-w-0 space-y-1">
                  <button type="button" data-open-place="${escapeHtml(place.id)}" class="text-base font-bold text-forest hover:text-olive text-left truncate block">
                    ${escapeHtml(place.name)}
                  </button>
                  <p class="text-xs text-forest/75">${escapeHtml(place.category)} · ${escapeHtml(place.address)}</p>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button type="button" data-open-place="${escapeHtml(place.id)}" class="btn-outline px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium">
                  Lihat
                </button>
                <button type="button" data-unsave-place="${escapeHtml(place.id)}" class="btn-outline px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium">
                  Hapus
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      contentEl.querySelectorAll('[data-open-place]').forEach((btn) => {
        btn.addEventListener('click', () => {
          navigateTo('detail', { placeId: btn.getAttribute('data-open-place') });
        });
      });

      contentEl.querySelectorAll('[data-unsave-place]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.getAttribute('data-unsave-place');
          appState.savedPlaceIds = appState.savedPlaceIds.filter((id) => id !== pid);
          saveState(appState);
          renderProfileView();
          showToast('Tempat dihapus dari daftar tersimpan.');
        });
      });
    } else {
      contentEl.innerHTML = `
        <div class="wireframe-card rounded-xl p-5 space-y-4">
          <div>
            <h2 class="text-base font-bold text-forest">Pengaturan Lokal</h2>
            <p class="text-xs text-forest/75 mt-1">Data tempat, ulasan, dan akun disimpan sementara di browser Anda (LocalStorage).</p>
          </div>
          <div class="pt-2 border-t border-sage/60 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-sm font-medium text-forest">Atur Ulang Data Demo</p>
              <p class="text-xs text-forest/70">Kembalikan daftar tempat dan ulasan ke kondisi awal.</p>
            </div>
            <button id="btn-reset-demo-data" type="button" class="btn-outline px-4 py-2 rounded-lg text-sm font-medium">
              Reset Data
            </button>
          </div>
        </div>
      `;

      document.getElementById('btn-reset-demo-data').addEventListener('click', () => {
        appState = resetState();
        appState.user.isLoggedIn = true;
        saveState(appState);
        renderProfileView();
        showToast('Data demo berhasil dikembalikan ke awal.');
      });
    }
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    // Navbar links
    document.getElementById('nav-brand').addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo('explore');
    });

    document.querySelectorAll('[data-nav="explore"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo('explore');
      });
    });

    navLoginBtn.addEventListener('click', () => navigateTo('login'));
    navAvatarBtn.addEventListener('click', () => navigateTo('profile'));

    document.querySelectorAll('[data-back-btn]').forEach((btn) => {
      btn.addEventListener('click', goBack);
    });

    // Global Search
    globalSearchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      if (currentView !== 'explore') {
        navigateTo('explore');
      } else {
        renderExploreView();
      }
    });

    // Category filter pills
    categoryFiltersEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      activeCategory = btn.getAttribute('data-category');
      renderExploreView();
    });

    // Close modal buttons & backdrop click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    document.querySelectorAll('[id^="modal-"]').forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          closeModal(modal.id);
        }
      });
    });

    // Inisialisasi pengunggah foto dengan kompresi otomatis
    photoUploaders.place = setupPhotoUploader({
      fileInputId: 'place-photo-file',
      previewWrapId: 'place-photo-preview-wrap',
      previewImgId: 'place-photo-preview',
      removeBtnId: 'btn-remove-place-photo',
      maxDimension: 800,
      quality: 0.78,
    });
    photoUploaders.review = setupPhotoUploader({
      fileInputId: 'review-photo-file',
      previewWrapId: 'review-photo-preview-wrap',
      previewImgId: 'review-photo-preview',
      removeBtnId: 'btn-remove-review-photo',
      maxDimension: 720,
      quality: 0.76,
    });
    photoUploaders.editReview = setupPhotoUploader({
      fileInputId: 'edit-review-photo-file',
      previewWrapId: 'edit-review-photo-preview-wrap',
      previewImgId: 'edit-review-photo-preview',
      removeBtnId: 'btn-remove-edit-review-photo',
      maxDimension: 720,
      quality: 0.76,
    });
    photoUploaders.profileAvatar = setupPhotoUploader({
      fileInputId: 'edit-profile-avatar-file',
      previewWrapId: 'edit-profile-avatar-preview-wrap',
      previewImgId: 'edit-profile-avatar-preview',
      removeBtnId: 'btn-remove-profile-avatar',
      emptyPlaceholderId: 'edit-profile-avatar-empty',
      maxDimension: 260,
      quality: 0.8,
    });

    // Open Add Place modal
    document.getElementById('btn-open-add-place').addEventListener('click', () => {
      document.getElementById('form-add-place').reset();
      photoUploaders.place.setPhoto('');
      document.getElementById('place-distance').value = '500 m';
      document.getElementById('place-coord-x').value = '50';
      document.getElementById('place-coord-y').value = '50';
      openModal('modal-add-place');
      initPinPicker(
        document.getElementById('place-pin-picker'),
        document.getElementById('place-coord-x'),
        document.getElementById('place-coord-y')
      );
    });

    // Submit Add Place
    document.getElementById('form-add-place').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('place-name').value.trim();
      const category = document.getElementById('place-category').value;
      const hours = document.getElementById('place-hours').value.trim();
      const address = document.getElementById('place-address').value.trim();
      const description = document.getElementById('place-description').value.trim();
      const environment = document.getElementById('place-env').value;
      const distance = document.getElementById('place-distance').value.trim() || '500 m';
      const deviceId = document.getElementById('place-device').value.trim();
      const supportingInfo = document.getElementById('place-supporting').value.trim();
      const uploadedPhoto = photoUploaders.place.getPhoto();
      const urlPhoto = document.getElementById('place-photo').value.trim();
      const photoUrl = uploadedPhoto || urlPhoto;
      const coordX = Number(document.getElementById('place-coord-x').value || 50);
      const coordY = Number(document.getElementById('place-coord-y').value || 50);

      const newPlace = {
        id: slugify(name),
        name,
        category,
        distance,
        hours,
        address,
        description,
        supportingInfo,
        photoUrl,
        coords: { x: coordX, y: coordY },
        iot: buildDefaultIoT(environment, deviceId),
        reviews: [],
      };

      appState.places.unshift(newPlace);
      if (!persistState()) {
        appState.places.shift();
        return;
      }

      activeCategory = 'Semua';
      searchQuery = '';
      globalSearchInput.value = '';
      activePlaceId = newPlace.id;

      closeModal('modal-add-place');
      renderExploreView();
      showToast(`"${name}" berhasil ditambahkan ke daftar tempat.`);
    });

    // Save / Bookmark place on Detail view
    document.getElementById('btn-save-place').addEventListener('click', () => {
      const idx = appState.savedPlaceIds.indexOf(detailPlaceId);
      if (idx === -1) {
        appState.savedPlaceIds.push(detailPlaceId);
        showToast('Tempat disimpan ke profil Anda.');
      } else {
        appState.savedPlaceIds.splice(idx, 1);
        showToast('Tempat dihapus dari daftar tersimpan.');
      }
      saveState(appState);
      renderDetailView();
    });

    // Open Write Review modal
    document.getElementById('btn-open-review').addEventListener('click', () => {
      document.getElementById('form-add-review').reset();
      photoUploaders.review.setPhoto('');
      document.getElementById('review-author').value = appState.user.isLoggedIn ? appState.user.name : '';
      openModal('modal-add-review');
    });

    // Submit New Review
    document.getElementById('form-add-review').addEventListener('submit', (e) => {
      e.preventDefault();
      const place = appState.places.find((p) => p.id === detailPlaceId);
      if (!place) return;

      const author = document.getElementById('review-author').value.trim() || 'Pengunjung';
      const rating = Number(document.getElementById('review-rating').value);
      const text = document.getElementById('review-text').value.trim();
      const photoUrl = photoUploaders.review.getPhoto();

      const newReview = {
        id: 'rev-' + Date.now().toString(36),
        author,
        rating,
        text,
        photoUrl,
        timeAgo: 'Baru saja',
        isMine: appState.user.isLoggedIn || author === appState.user.name,
      };

      place.reviews.unshift(newReview);
      if (!persistState()) {
        place.reviews.shift();
        return;
      }
      closeModal('modal-add-review');
      renderDetailView();
      showToast('Ulasan Anda berhasil ditambahkan.');
    });

    // Score history modal
    document.getElementById('btn-score-history').addEventListener('click', () => {
      const place = appState.places.find((p) => p.id === detailPlaceId);
      if (!place) return;
      document.getElementById('history-device-subtitle').textContent =
        `${place.name} · Device ${place.iot.deviceId}`;
      const history = place.iot.history || [];
      document.getElementById('score-history-list').innerHTML = history
        .map(
          (item) => `
          <div class="rounded-lg border border-sage/70 bg-cream/50 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <div>
              <p class="font-bold text-forest">${escapeHtml(item.best)}</p>
              <p class="text-forest/70">${escapeHtml(item.time)}</p>
            </div>
            <div class="text-right text-forest/80">
              <p>${escapeHtml(item.temp)}</p>
              <p>${escapeHtml(item.noise)}</p>
            </div>
          </div>
        `
        )
        .join('');
      openModal('modal-score-history');
    });

    // Auth / Login View
    document.getElementById('btn-toggle-register').addEventListener('click', () => {
      isRegisterMode = !isRegisterMode;
      document.getElementById('register-name-wrap').classList.toggle('hidden', !isRegisterMode);
      document.getElementById('auth-heading').textContent = isRegisterMode ? 'Daftar ke LokalMap' : 'Masuk ke LokalMap';
      document.getElementById('auth-submit-btn').textContent = isRegisterMode ? 'Daftar' : 'Masuk';
      document.getElementById('auth-switch-label').textContent = isRegisterMode ? 'Sudah punya akun?' : 'Belum punya akun?';
      document.getElementById('btn-toggle-register').textContent = isRegisterMode ? 'Masuk' : 'Daftar';
    });

    document.getElementById('btn-forgot-password').addEventListener('click', () => {
      showToast('Mode lokal: masukkan email & kata sandi apa saja untuk masuk.');
    });

    document.getElementById('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim() || 'nama@email.com';
      const rawName = document.getElementById('login-name').value.trim();
      const derivedName = rawName || email.split('@')[0] || 'Nama Pengguna';

      appState.user = {
        name: isRegisterMode ? derivedName : (appState.user.name !== 'Nama Pengguna' ? appState.user.name : derivedName),
        email,
        avatarUrl: appState.user.avatarUrl || '',
        isLoggedIn: true,
      };
      persistState();
      showToast(`Selamat datang, ${appState.user.name}!`);
      navigateTo('explore');
    });

    document.getElementById('btn-google-login').addEventListener('click', () => {
      appState.user.isLoggedIn = true;
      persistState();
      showToast(`Masuk sebagai ${appState.user.name}.`);
      navigateTo('explore');
    });

    // Profile Tabs & Actions
    document.getElementById('profile-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      profileTab = btn.getAttribute('data-tab');
      renderProfileView();
    });

    function openEditProfileModal() {
      document.getElementById('edit-profile-name').value = appState.user.name;
      document.getElementById('edit-profile-email').value = appState.user.email;
      photoUploaders.profileAvatar.setPhoto(appState.user.avatarUrl || '');
      openModal('modal-edit-profile');
    }

    document.getElementById('btn-edit-profile').addEventListener('click', openEditProfileModal);
    document.getElementById('profile-avatar-wrap').addEventListener('click', openEditProfileModal);

    document.getElementById('form-edit-profile').addEventListener('submit', (e) => {
      e.preventDefault();
      appState.user.name = document.getElementById('edit-profile-name').value.trim() || 'Nama Pengguna';
      appState.user.email = document.getElementById('edit-profile-email').value.trim() || 'nama@email.com';
      appState.user.avatarUrl = photoUploaders.profileAvatar.getPhoto();
      if (!persistState()) return;
      closeModal('modal-edit-profile');
      updateNavbar();
      renderProfileView();
      showToast('Profil berhasil diperbarui.');
    });

    document.getElementById('form-edit-review').addEventListener('submit', (e) => {
      e.preventDefault();
      const pid = document.getElementById('edit-review-place-id').value;
      const rid = document.getElementById('edit-review-id').value;
      const place = appState.places.find((p) => p.id === pid);
      const rev = place?.reviews.find((r) => r.id === rid);
      if (!rev) return;

      rev.rating = Number(document.getElementById('edit-review-rating').value);
      rev.text = document.getElementById('edit-review-text').value.trim();
      rev.photoUrl = photoUploaders.editReview.getPhoto();
      rev.timeAgo = 'Diedit baru saja';
      if (!persistState()) return;
      closeModal('modal-edit-review');
      renderProfileView();
      showToast('Ulasan berhasil diperbarui.');
    });

    document.getElementById('btn-logout').addEventListener('click', () => {
      appState.user.isLoggedIn = false;
      saveState(appState);
      showToast('Anda telah keluar.');
      navigateTo('login');
    });

    // Hash routing saat load / back-forward
    window.addEventListener('hashchange', syncFromHash);
  }

  function syncFromHash() {
    const hash = window.location.hash.replace(/^#/, '');
    if (hash.startsWith('detail=')) {
      const id = decodeURIComponent(hash.slice(7));
      if (id && appState.places.some((p) => p.id === id)) {
        detailPlaceId = id;
      }
      navigateTo('detail', { placeId: detailPlaceId, fromHash: true });
    } else if (hash === 'profil') {
      navigateTo('profile', { fromHash: true });
    } else if (hash === 'masuk') {
      navigateTo('login', { fromHash: true });
    } else {
      navigateTo('explore', { fromHash: true });
    }
  }

  // ==================== INIT ====================
  bindEvents();
  syncFromHash();
})();
