"""EM_DATASET (testbed | v4) -> the dataset config a stack serves: the one mapping behind `up.ps1 -Dataset` / `up.sh`.

    python -m energymind_services.data.datasets testbed     ->  configs/dataset_testbed.yaml
    python -m energymind_services.data.datasets v4 --clean  ->  configs/dataset_v4_clean.yaml   (calibration view)
"""
from __future__ import annotations

import sys

from ..settings import CONFIGS

DATASETS = ("v4", "testbed")


def config_name(dataset: str, *, clean: bool = False) -> str:
    """The config's path as the services take it (relative to the services package root)."""
    if dataset not in DATASETS:
        raise ValueError(f"EM_DATASET {dataset!r} is not one of {', '.join(DATASETS)}")
    name = f"configs/dataset_{dataset}{'_clean' if clean else ''}.yaml"
    if not (CONFIGS.parent / name).exists():
        raise ValueError(f"{name} does not exist")
    return name


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    print(config_name(args[0] if args else "v4", clean="--clean" in sys.argv))
