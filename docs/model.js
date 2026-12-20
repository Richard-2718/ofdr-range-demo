// One reflector in a fiber with a known, nonuniform optical frequency sweep.
const OFDR = (() => {
  'use strict';

  const scale = 299_792_458 / (2 * 1.4682); // One-way metres per second of round-trip delay.
  const tau = 2 * Math.PI;
  let plan;

  function limit(ripple = 0.08, bandwidthGHz = 40, samples = 16384) {
    if (!Number.isFinite(ripple) || ripple < 0 || ripple >= 1) {
      throw new RangeError('Sweep rate ripple must lie in [0, 1).');
    }
    if (!Number.isFinite(bandwidthGHz) || bandwidthGHz <= 0 || !Number.isFinite(bandwidthGHz * 1e9)) {
      throw new RangeError('Bandwidth must be finite and positive.');
    }
    if (!Number.isInteger(samples) || samples < 32 || samples > 262144 || (samples & (samples - 1))) {
      throw new RangeError('Use a power of two from 32 to 262144 samples.');
    }
    // Keep the phase step below pi even at the highest sweep rate.
    const stepHz = bandwidthGHz * 1e9 / (samples - 1);
    return scale / (2 * stepHz * (1 + ripple));
  }

  // Reuse only the current sample size while the controls are moving.
  function fftPlan(n) {
    if (plan && plan.n === n) return plan;
    const reverse = new Uint32Array(n);
    const window = new Float64Array(n);
    const cos = new Float64Array(n / 2);
    const sin = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) {
      reverse[i] = (reverse[i >> 1] >> 1) | ((i & 1) * (n / 2));
      window[i] = 0.5 - 0.5 * Math.cos(tau * i / (n - 1));
      if (i < n / 2) {
        cos[i] = Math.cos(-tau * i / n);
        sin[i] = Math.sin(-tau * i / n);
      }
    }
    plan = { n, reverse, window, cos, sin };
    return plan;
  }

  // Remove the mean, apply a symmetric Hann window and retain the nonnegative FFT bins.
  function spectrum(signal) {
    const { n, reverse, window, cos, sin } = fftPlan(signal.length);
    const re = new Float64Array(n), im = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += signal[i];
    const mean = sum / n;
    for (let i = 0; i < n; i++) re[reverse[i]] = (signal[i] - mean) * window[i];

    for (let width = 2; width <= n; width *= 2) {
      const half = width / 2, stride = n / width;
      for (let block = 0; block < n; block += width) {
        for (let i = block, k = 0; i < block + half; i++, k += stride) {
          const j = i + half;
          const x = re[j] * cos[k] - im[j] * sin[k];
          const y = re[j] * sin[k] + im[j] * cos[k];
          re[j] = re[i] - x;
          im[j] = im[i] - y;
          re[i] += x;
          im[i] += y;
        }
      }
    }
    const amplitude = new Float64Array(n / 2 + 1);
    for (let i = 0; i < amplitude.length; i++) {
      amplitude[i] = Math.sqrt(re[i] ** 2 + im[i] ** 2);
    }
    return amplitude;
  }

  function simulate(target = 5, ripple = 0.08, bandwidthGHz = 40, samples = 16384) {
    const upper = limit(ripple, bandwidthGHz, samples);
    const bandwidth = bandwidthGHz * 1e9;
    const delayStep = 1 / (samples * (bandwidth / (samples - 1)));
    const bin = scale * delayStep;
    if (!Number.isFinite(target) || !(target > 2 * bin && target < upper)) {
      throw new RangeError('Target must be above two range bins and below the sampling limit.');
    }

    const phase = tau * (target / scale);
    const grid = new Float64Array(samples), actual = new Float64Array(samples);
    const ideal = new Float64Array(samples), measured = new Float64Array(samples);
    const du = 1 / (samples - 1);
    for (let i = 0; i < samples; i++) {
      const u = i === samples - 1 ? 1 : i * du;
      grid[i] = bandwidth * u;
      // Integrate three periods of sinusoidal sweep-rate error.
      actual[i] = i === 0 || i === samples - 1 ? grid[i] :
        grid[i] + bandwidth * ripple * Math.sin(3 * tau * u) / (3 * tau);
      ideal[i] = Math.cos(phase * grid[i]);
      measured[i] = Math.cos(phase * actual[i]);
    }

    // Both frequency grids increase monotonically. One forward pass suffices.
    const resampled = new Float64Array(samples);
    for (let i = 0, j = 0; i < samples; i++) {
      while (j + 1 < samples && actual[j + 1] <= grid[i]) j++;
      if (grid[i] === actual[j]) resampled[i] = measured[j];
      else {
        const slope = (measured[j + 1] - measured[j]) / (actual[j + 1] - actual[j]);
        resampled[i] = measured[j] + slope * (grid[i] - actual[j]);
      }
    }

    const distance = new Float64Array(samples / 2 + 1);
    for (let i = 0; i < distance.length; i++) distance[i] = scale * (i * delayStep);
    const profiles = {
      raw: spectrum(measured),
      corrected: spectrum(resampled),
      reference: spectrum(ideal)
    };
    const peaks = {}, fractions = {};
    for (const [name, a] of Object.entries(profiles)) {
      let peak = 0, near = 0, total = 0;
      for (let i = 0; i < a.length; i++) {
        if (a[i] > a[peak]) peak = i;
        total += a[i] ** 2;
        if (Math.abs(distance[i] - target) <= 2 * bin) near += a[i] ** 2;
      }
      peaks[name] = distance[peak];
      fractions[name] = near / total;
    }
    return { distance, ...profiles, bin, peaks, fractions };
  }
  return Object.freeze({ simulate, limit });
})();

if (typeof module !== 'undefined') module.exports = OFDR;
