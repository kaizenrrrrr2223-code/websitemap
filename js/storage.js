// Pengelolaan penyimpanan LocalStorage untuk LokalMap
(function () {
  const STORAGE_KEY = 'lokalmap_state_v1';

  function cloneSeed() {
    return JSON.parse(JSON.stringify(window.LOKALMAP_SEED));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = cloneSeed();
        saveState(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.places)) {
        const initial = cloneSeed();
        saveState(initial);
        return initial;
      }

      // Perbarui alamat awal jika masih menggunakan data seed lama
      const addressUpdates = {
        'cafe-example': { old: 'Jl. Contoh No. 1', next: 'Jl. Melati No. 1' },
        'perpustakaan-kota': { old: 'Jl. Pustaka Raya No. 8', next: 'Jl. Jenderal Sudirman No. 8' },
        'taman-balekambang': { old: 'Jl. Balekambang No. 1', next: 'Jl. Anggrek Raya No. 14' },
        'ruang-kerja-bersama': { old: 'Jl. Inovasi No. 15', next: 'Jl. Kartini No. 15' },
      };
      let migrated = false;
      parsed.places.forEach((place) => {
        const rule = addressUpdates[place.id];
        if (rule && place.address === rule.old) {
          place.address = rule.next;
          migrated = true;
        }
      });
      if (migrated) saveState(parsed);

      return parsed;
    } catch (err) {
      const initial = cloneSeed();
      saveState(initial);
      return initial;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.error('Gagal menyimpan ke LocalStorage:', err);
      return false;
    }
  }

  // Kompres gambar agar hemat kapasitas LocalStorage
  function compressImageFile(file, maxDimension = 720, quality = 0.76) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('File bukan gambar yang valid.'));
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Gambar tidak dapat diproses.'));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function resetState() {
    const initial = cloneSeed();
    saveState(initial);
    return initial;
  }

  function slugify(text) {
    return (
      text
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .slice(0, 40) +
      '-' +
      Date.now().toString(36).slice(-4)
    );
  }

  // Membuat data sensor prototipe default untuk tempat baru (siap disambungkan ke perangkat IoT)
  function buildDefaultIoT(environment, deviceId) {
    const isOutdoor = environment === 'Outdoor';
    return {
      environment: environment || 'Indoor',
      deviceId: deviceId || 'AS-' + Math.floor(100 + Math.random() * 900),
      updatedAt: 'Baru ditambahkan (Prototipe)',
      temperature: isOutdoor ? '27,5°C' : '25,0°C',
      temperatureNote: isOutdoor ? 'Udara terbuka' : 'Nyaman',
      humidity: isOutdoor ? '66%' : '58%',
      humidityNote: 'Normal',
      noise: isOutdoor ? 'Sedang' : 'Tenang',
      noiseNote: isOutdoor ? 'Suasana terbuka' : 'Cocok untuk fokus',
      airQuality: 'Baik*',
      airQualityNote: 'Estimasi',
      scores: {
        belajar: isOutdoor ? 74 : 88,
        kerja: isOutdoor ? 70 : 86,
        santai: isOutdoor ? 90 : 82,
        nongkrong: isOutdoor ? 85 : 64,
      },
      history: [
        {
          time: 'Baru saja',
          best: isOutdoor ? 'Santai (90)' : 'Belajar (88)',
          temp: isOutdoor ? '27,5°C' : '25,0°C',
          noise: isOutdoor ? 'Sedang' : 'Tenang',
        },
      ],
    };
  }

  window.LokalStorage = {
    loadState,
    saveState,
    resetState,
    slugify,
    buildDefaultIoT,
    compressImageFile,
  };
})();
