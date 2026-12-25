import * as THREE from 'three';

export const seasons = ['春日', '盛夏', '金秋', '初雪'];
export const skies = ['晴朗', '多云', '细雨', '雷雨', '薄雾'];
export const pad = (n) => String(Math.floor(n)).padStart(2, '0');
export const hhmm = (m) => pad(m / 60) + ':' + pad(m % 60);

// Follow the device clock. This fictional island uses a northern mid-latitude
// daylight curve, independent of the visitor's location or timezone offset.
export function islandTime(date, override, season) {
  const month = date.getMonth();
  const autoSeason = Math.floor(((month + 10) % 12) / 3);
  const day =
    (Date.UTC(date.getFullYear(), month, date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / 86400000;
  const minutes = override ?? date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  const half = 360 + 77 * Math.sin((2 * Math.PI * (day - 80)) / 365.25);
  const rise = Math.round(720 - half),
    set = 1440 - rise;
  const phase =
    minutes < rise
      ? 0.75 + minutes / (4 * rise)
      : minutes < set
        ? (minutes - rise) / (2 * (set - rise))
        : 0.5 + (minutes - set) / (4 * rise);
  const label =
    Math.abs(minutes - rise) < 30
      ? '日出'
      : Math.abs(minutes - set) < 35
        ? '日落'
        : minutes < rise || minutes > set
          ? '夜晚'
          : minutes < 590
            ? '清晨'
            : minutes < 840
              ? '正午'
              : minutes < set - 90
                ? '午后'
                : '傍晚';
  return { phase, minutes, rise, set, label, season: season < 0 ? autoSeason : season };
}

export function createWeather({ world, scene, sun, hemisphere, oceanMaterial, rand }) {
  const fog = new THREE.Fog(0xd4e5ec, 200, 620);
  scene.fog = fog;
  const drops = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: 0xd7f6ff, transparent: true, opacity: 0.56, depthWrite: false }),
    1900,
  );
  const seeds = Array.from({ length: drops.count }, () => [rand(-87, 87), rand(0, 72), rand(-59, 63)]);
  const temp = new THREE.Object3D();
  drops.frustumCulled = false;
  world.add(drops);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (t, weather, season, phase, night, distance) => {
    const rain = weather === 2 || weather === 3;
    const snow = season === 3 && !rain;
    const overcast = [0, 0.42, 0.73, 0.93, 0.46][weather];
    const mist = Math.max(
      weather === 4 ? 0.74 : 0,
      rain ? 0.34 : 0,
      0.15 * Math.max(0, 1 - Math.abs(phase - 0.024) * 12),
    );
    const flash = weather === 3 && !reduced ? Math.pow(Math.max(0, Math.cos(t * 0.63)), 1500) * 0.56 : 0;
    sun.intensity *= 1 - overcast * 0.91;
    hemisphere.intensity += overcast * 0.14 + flash;
    fog.near = distance - 159;
    fog.far = fog.near + 280 / Math.max(0.002, mist);
    fog.color.set(0xd8f1fa).multiplyScalar(1 - night * 0.91 - overcast * 0.18 + flash);
    const uniforms = oceanMaterial.uniforms;
    for (const name of ['sky', 'shallow', 'deep'])
      uniforms[name].value.lerp(fog.color, mist * 0.51 + overcast * 0.12);
    drops.visible = rain || snow;
    if (drops.visible) {
      drops.count = weather === 3 ? 1900 : 1100;
      for (let i = 0; i < drops.count; i++) {
        const [x, h, z] = seeds[i],
          y = 72 - ((h + t * (snow ? 3 : 40)) % 72);
        temp.position.set(x + (snow ? Math.sin(i + t) : 0.18 * y), y, z);
        temp.rotation.z = snow ? 0 : -0.18;
        if (snow) temp.scale.setScalar(0.14);
        else temp.scale.set(0.026, 0.69, 0.026);
        temp.updateMatrix();
        drops.setMatrixAt(i, temp.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
  };
}

// Synthesized environmental sounds, created only on user interaction.
export function ambience() {
  let audio, chirps;
  function stop() {
    clearInterval(chirps);
    if (audio) audio.close().catch(() => {});
    audio = null;
  }
  function play(mode) {
    stop();
    if (mode === '0') return;
    const ctx = (audio = new AudioContext());
    ctx.resume().catch(() => {});
    const bus = ctx.createGain();
    bus.gain.value = 0.09;
    bus.connect(ctx.destination);
    if (mode === '3') {
      const chirp = () => {
        const oscillator = ctx.createOscillator(),
          voice = ctx.createGain(),
          now = ctx.currentTime;
        oscillator.frequency.setValueAtTime(1850 + Math.random() * 510, now);
        oscillator.frequency.exponentialRampToValueAtTime(3650, now + 0.09);
        oscillator.frequency.exponentialRampToValueAtTime(2200, now + 0.21);
        voice.gain.setValueAtTime(0, now);
        voice.gain.linearRampToValueAtTime(0.31, now + 0.04);
        voice.gain.linearRampToValueAtTime(0, now + 0.23);
        oscillator.connect(voice).connect(bus);
        oscillator.start();
        oscillator.stop(now + 0.26);
      };
      chirp();
      chirps = setInterval(() => {
        if (Math.random() > 0.49) chirp();
      }, 790);
      return;
    }
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    source.buffer = noise;
    source.loop = true;
    filter.type = mode === '4' ? 'highpass' : 'lowpass';
    filter.frequency.value = mode === '1' ? 440 : mode === '2' ? 1100 : 2400;
    bus.gain.value = mode === '4' ? 0.037 : 0.14;
    source.connect(filter).connect(bus);
    if (mode !== '4') {
      const tide = ctx.createOscillator(),
        amount = ctx.createGain();
      tide.frequency.value = mode === '2' ? 0.146 : 0.08;
      amount.gain.value = 0.083;
      tide.connect(amount).connect(bus.gain);
      tide.start();
    }
    source.start();
  }
  return { play, stop };
}
