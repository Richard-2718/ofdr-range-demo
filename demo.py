"""Run a synthetic OFDR sweep and plot the resulting range profiles."""

import argparse
from pathlib import Path

import numpy as np

from ofdr import simulate


def plot(profiles, target_m, ripple, output):
    from matplotlib import rc_context
    from matplotlib.figure import Figure

    axis = profiles.distance_m
    offset_mm = 1000 * (axis - target_m)
    ref = profiles.reference.max()

    def db(amplitude):
        return 20 * np.log10(np.maximum(amplitude / ref, 1e-6))

    with rc_context({"font.family": "serif",
                     "font.serif": ["Times New Roman", "DejaVu Serif"],
                     "font.size": 11, "axes.spines.top": False,
                     "axes.spines.right": False}):
        fig = Figure(figsize=(10.2, 4.25), layout="constrained")
        wide, zoom = fig.subplots(1, 2, sharey=True, width_ratios=(1.45, 1))
        fig.suptitle(f"OFDR   /   One reflector at {target_m:g} m, "
                     f"{ripple:.1%} sweep-rate ripple", fontsize=17, weight="bold")
        for panel in (wide, zoom):
            panel.grid(axis="y", color="#dedede", linewidth=0.6)
            panel.axvline(0, color="#555555", linestyle=":", linewidth=1)
            panel.set_ylim(-65, 4)
            panel.set_xlabel("Offset from the reflector (mm)")
            panel.plot(offset_mm, db(profiles.raw), color="#8c2346",
                       linewidth=1.05, label="Raw sweep")
            panel.plot(offset_mm, db(profiles.corrected), color="#007db8",
                       linewidth=1.6, label="Resampled")
        wide.set_xlim(-max(50, 1300 * target_m * ripple),
                      max(50, 1300 * target_m * ripple))
        wide.set_ylabel("Magnitude relative to ideal peak (dB)")
        wide.set_title("Range profile", loc="left")
        zoom.set_xlim(-16, 16)
        zoom.set_title("Peak detail", loc="left")
        zoom.plot(offset_mm, db(profiles.reference), color="#292929",
                  linestyle=(0, (2, 3)), linewidth=1.4, label="Uniform sweep")
        handles, labels = zoom.get_legend_handles_labels()
        fig.legend(handles, labels, loc="outside lower center", ncol=3, frameon=False)
        fig.savefig(output, dpi=155, format="png",
                    metadata={"Title": "OFDR sweep resampling", "Author": "邓卓凡"})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--distance", type=float, default=5, help="reflector position in m")
    parser.add_argument("--ripple", type=float, default=0.08, help="fractional rate modulation")
    parser.add_argument("--plot", type=Path, help="optional output PNG path")
    args = parser.parse_args()
    try:
        profiles = simulate(args.distance, args.ripple)
    except ValueError as error:
        parser.error(str(error))

    print(f"Range bin spacing: {1000 * profiles.distance_m[1]:.4f} mm")
    print("Sweep           Peak (m)    Power within two bins of target")
    for name, amplitude in (("Uniform", profiles.reference), ("Raw", profiles.raw),
                            ("Resampled", profiles.corrected)):
        peak = profiles.distance_m[np.argmax(amplitude)]
        fraction = profiles.energy_fraction(amplitude, args.distance)
        print(f"{name:12s}    {peak:8.5f}    {fraction:7.2%}")
    if args.plot:
        plot(profiles, args.distance, args.ripple, args.plot)


if __name__ == "__main__":
    main()
