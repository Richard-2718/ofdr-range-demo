'use strict';
const assert = require('node:assert/strict');
const { simulate, limit } = require('./docs/model.js');

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected);
}

// Regression values from the Python implementation in ofdr.py.
const p = simulate();
assert.equal(p.distance.length, 8193);
close(p.bin, 2.55222517e-3, 1e-11);
close(p.peaks.raw, 4.624632017);
close(p.peaks.corrected, 4.999809117);
close(p.peaks.reference, 4.999809117);
close(p.fractions.raw, 0.003117536);
close(p.fractions.corrected, 0.999387824);
close(p.fractions.reference, 0.999906574);

// Direct summation for a short sweep checks every FFT bin, including DC and Nyquist.
// This uses a separate interval search and a weighted average for interpolation.
const n = 64, bandwidth = 1.5, z = 0.62, ripple = 0.17;
const test = simulate(z, ripple, bandwidth, n);
const grid = Array.from({ length: n }, (_, i) => i / (n - 1));
const shifted = grid.map(u => u + ripple * Math.sin(6 * Math.PI * u) / (6 * Math.PI));
const cycles = 2 * 1.4682 * z * bandwidth * 1e9 / 299_792_458;
const sample = u => Math.cos(2 * Math.PI * cycles * u);
const measured = shifted.map(sample);
const interpolated = grid.map((u, i) => {
  if (i === 0 || i === n - 1) return measured[i];
  const j = shifted.findIndex(v => v >= u);
  const weight = (u - shifted[j - 1]) / (shifted[j] - shifted[j - 1]);
  return weight * measured[j] + (1 - weight) * measured[j - 1];
});
for (const [signal, amplitudes] of [
  [grid.map(sample), test.reference], [measured, test.raw], [interpolated, test.corrected]
]) {
  const mean = signal.reduce((a, b) => a + b) / n;
  for (let k = 0; k <= n / 2; k++) {
    let real = 0, imag = 0;
    for (let i = 0; i < n; i++) {
      const v = (signal[i] - mean) * Math.sin(Math.PI * grid[i]) ** 2;
      const angle = 2 * Math.PI * i * k / n;
      real += v * Math.cos(angle);
      imag -= v * Math.sin(angle);
    }
    close(amplitudes[k], Math.hypot(real, imag), 1e-10);
  }
}

const uniform = simulate(3.5, 0);
assert.deepEqual(uniform.raw, uniform.reference);
assert.deepEqual(uniform.corrected, uniform.reference);
close(simulate(3, 0.08, 20).bin, 2 * p.bin, 1e-14);

for (const args of [
  [0.6, 0.05, 40, 8192], [4.25, 0.04, 40, 16384], [12.1, 0.05, 40, 16384],
  [6.842, 0.2, 50, 8192], [9.25, 0.15, 80, 32768], [8.75, 0.26, 35.75, 32768]
]) {
  const result = simulate(...args);
  assert.equal(result.distance.length, args[3] / 2 + 1);
  close(result.peaks.corrected, args[0], result.bin / 2);
  assert.ok(result.fractions.corrected > result.fractions.raw);
  for (const name of ['reference', 'raw', 'corrected']) {
    assert.ok(result[name].every(v => v >= 0 && Number.isFinite(v)));
    assert.ok(result.fractions[name] >= 0 && result.fractions[name] <= 1);
  }
}

close(limit(0, 40, 16384), p.distance.at(-1));
close(limit(), limit(0) / 1.08);
for (const args of [[NaN], [0], [2 * p.bin], [limit()], [50], [5, -0.1], [5, 1],
  [5, 0.08, 0], [5, 0, Infinity], [5, 0.1, 40, 0], [5, 0, 40, 15000]]) {
  assert.throws(() => simulate(...args), RangeError);
}
console.log('Passed OFDR regressions, direct DFT comparison, resampling and sampling limits.');
