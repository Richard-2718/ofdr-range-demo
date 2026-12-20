"""Range estimation for a synthetic, single-reflector OFDR trace."""

from dataclasses import dataclass

import numpy as np

LIGHT_SPEED = 299_792_458.0  # m/s in vacuum
GROUP_INDEX = 1.4682


@dataclass(frozen=True)
class Profiles:
    distance_m: np.ndarray
    reference: np.ndarray
    raw: np.ndarray
    corrected: np.ndarray

    def energy_fraction(self, amplitude, target_m):
        """Fraction of spectral power within two FFT bins of the true position."""
        near = np.abs(self.distance_m - target_m) <= 2 * self.distance_m[1]
        return np.sum(amplitude[near] ** 2) / np.sum(amplitude ** 2)


def simulate(target_m=5.0, ripple=0.08, *, bandwidth_hz=40e9, samples=16_384):
    """Return Hann-windowed FFT magnitudes on a common one-way distance axis.

    Ripple is the fractional modulation of the sweep rate. Three complete
    sinusoidal periods keep both endpoints on the nominal optical frequency grid.
    """
    if not np.isfinite(bandwidth_hz) or bandwidth_hz <= 0:
        raise ValueError("bandwidth_hz must be finite and positive")
    if not isinstance(samples, int) or samples < 32:
        raise ValueError("samples must be an integer of at least 32")
    if not 0 <= ripple < 1:
        raise ValueError("ripple must be in [0, 1) for a monotone sweep")

    step_hz = bandwidth_hz / (samples - 1)
    scale = LIGHT_SPEED / (2 * GROUP_INDEX)
    axis = scale * np.fft.rfftfreq(samples, d=step_hz)
    # Guard against phase changes of pi or more on the widest local interval.
    upper_m = scale / (2 * step_hz * (1 + ripple))
    if not 2 * axis[1] < target_m < upper_m:
        raise ValueError(f"target_m must lie in ({2 * axis[1]:.6g}, {upper_m:.6g})")

    u = np.linspace(0.0, 1.0, samples)
    grid = bandwidth_hz * u
    actual = grid + bandwidth_hz * ripple * np.sin(6 * np.pi * u) / (6 * np.pi)
    actual[[0, -1]] = grid[[0, -1]]
    delay_s = target_m / scale
    reference = np.cos(2 * np.pi * delay_s * grid)
    measured = np.cos(2 * np.pi * delay_s * actual)
    resampled = np.interp(grid, actual, measured)

    window = np.hanning(samples)

    def spectrum(signal):
        return np.abs(np.fft.rfft((signal - signal.mean()) * window))

    return Profiles(axis, spectrum(reference), spectrum(measured), spectrum(resampled))
