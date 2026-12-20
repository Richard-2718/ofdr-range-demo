import unittest

import numpy as np

from ofdr import simulate


class RangeTests(unittest.TestCase):
    def test_known_distance_and_bin_spacing(self):
        profiles = simulate()
        self.assertAlmostEqual(profiles.distance_m[1], 0.0025522, places=7)
        peak_m = profiles.distance_m[np.argmax(profiles.reference)]
        self.assertLess(abs(peak_m - 5.0), profiles.distance_m[1] / 2)

    def test_uniform_grid_is_unchanged(self):
        profiles = simulate(ripple=0)
        np.testing.assert_allclose(profiles.raw, profiles.reference)
        np.testing.assert_allclose(profiles.corrected, profiles.reference)

    def test_resampling_concentrates_energy(self):
        profiles = simulate()
        self.assertLess(profiles.energy_fraction(profiles.raw, 5.0), 0.01)
        self.assertGreater(profiles.energy_fraction(profiles.corrected, 5.0), 0.99)

    def test_multiple_target_positions(self):
        for target in (0.6, 3.5, 7.25, 12.1):
            with self.subTest(target=target):
                profiles = simulate(target, ripple=0.05)
                peak_m = profiles.distance_m[np.argmax(profiles.corrected)]
                self.assertLessEqual(abs(peak_m - target), profiles.distance_m[1] / 2)

    def test_bandwidth_halves_bin_size_when_doubled(self):
        narrow = simulate(bandwidth_hz=20e9)
        wide = simulate(bandwidth_hz=40e9)
        self.assertAlmostEqual(narrow.distance_m[1], 2 * wide.distance_m[1])

    def test_invalid_or_undersampled_sweeps(self):
        for settings in ({"samples": 5}, {"ripple": 1}, {"ripple": -0.2},
                         {"bandwidth_hz": 0}, {"target_m": 0}, {"target_m": 50},
                         {"target_m": 20, "ripple": 0.2}):
            with self.subTest(settings=settings), self.assertRaises(ValueError):
                simulate(**settings)


if __name__ == "__main__":
    unittest.main()
