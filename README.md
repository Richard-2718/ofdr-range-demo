# OFDR range estimation

[**Open the ranging lab**](https://richard-2718.github.io/ofdr-range-demo/) · [中文演示](https://richard-2718.github.io/ofdr-range-demo/?lang=zh)

Try a uniform sweep, restore the ripple and switch to **Peak detail**. Drag across the spectrum to inspect individual FFT bins. The overview follows the simulated reflector. The detailed view spans eight bins on each side of the true position.

Change the bandwidth and sample count to explore the range limit. The distance slider leaves enough margin for the largest available sweep-rate ripple of 15%. When a setting would exceed that limit, the lab shortens the distance and displays the new value.

**Export CSV** saves the full one-sided spectrum in linear amplitude. **Copy link** shares the simulation parameters. The plots use a common ideal peak reference and show magnitudes down to −65 dB.

Download the repository and open `docs/index.html` for offline use. The browser code includes a radix-2 FFT and has no external dependencies. Run `node test.cjs` with Node.js 18 or later to compare the implementation against direct Fourier summation and the Python reference values.

A reflector sits 5 m along a simulated optical fiber. With 8% ripple in the laser sweep rate, a direct FFT puts the strongest peak at **4.62463 m**. Resampling the same signal at uniform optical frequency intervals moves the peak to **4.99981 m**.

![Range profiles before and after resampling, with a close-up of the reflector peak](comparison.png)

## Reproduce the experiment

Use Python 3.10 or later. NumPy runs the simulation and Matplotlib draws the optional graph.

```sh
python -m pip install -r requirements.txt
python demo.py --plot spectrum.png
python demo.py --distance 4.25 --ripple 0.04
python -m unittest -v
```

Try `python demo.py --ripple 0` to check that all three estimates agree.

| Default run | Strongest peak | Spectral power within two bins of 5 m |
| --- | ---: | ---: |
| Uniform sweep | 4.99981 m | 99.99% |
| Nonuniform sweep, direct FFT | 4.62463 m | 0.31% |
| Same sweep, resampled | 4.99981 m | 99.94% |

The power fraction sums squared FFT magnitudes within ±5.10 mm of the known reflector and divides by the full one-sided sum. It measures peak concentration for this synthetic example. The two plots use the same reference magnitude.

## How the model works

Optical frequency domain reflectometry (OFDR) maps optical delay to distance. This example uses a static point reflector and a constant group index of 1.4682.

1. Sample a 40 GHz sweep at 16,384 equally spaced times. The sweep rate oscillates three times, with fractional amplitude `--ripple`.
2. For a one-way distance $z$ in meters, the round-trip delay in seconds is $\tau = 2 n_g z/c$. Generate a real fringe $\cos(2 \pi \tau \Delta\nu)$ at each actual optical frequency offset $\Delta\nu$ in hertz.
3. Interpolate those samples onto a uniform frequency grid. Compare the raw, resampled and ideal signals using mean removal, a Hann window and the same real FFT.
4. For $N$ samples spaced by $\delta\nu$ hertz, the one-way range bin spacing is $c/(2 n_g N \delta\nu)$. The default spacing is 2.5522 mm. Peak locations come directly from the bins.

The model assumes perfect knowledge of the frequency grid and omits detector noise, dispersion and distributed scattering. Linear interpolation leaves small sidelobes. Bin spacing alone does not establish the resolving power of an instrument.

For an experimental treatment, see [Guo et al., *Sensors* 21, 4632 (2021)](https://doi.org/10.3390/s21144632).
