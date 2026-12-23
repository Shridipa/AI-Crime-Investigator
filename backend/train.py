from __future__ import annotations

import argparse
import json

from backend.ml import train_and_compare


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Compare GaussianNB, Random Forest and XGBoost using case-grouped validation."
    )
    parser.add_argument("--data", default="backend/data/training.csv")
    parser.add_argument("--output", default="backend/models")
    args = parser.parse_args()
    print(json.dumps(train_and_compare(args.data, args.output), indent=2))


if __name__ == "__main__":
    main()
