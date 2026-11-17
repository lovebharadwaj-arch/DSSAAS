
import pandas as pd
import pytest

from service.csv_corrector.missing_values import (
    apply_missing_strategies,
    normalize_missing_values,
)


def test_mean_strategy():
    df = pd.DataFrame({"age": [20, 30, None, 40]})

    result, actions = apply_missing_strategies(
        df,
        {"age": {"action": "mean"}},
    )

    assert result["age"].tolist() == [20, 30, 30, 40]


def test_median_strategy():
    df = pd.DataFrame({"salary": [10, 20, None, 40]})

    result, _ = apply_missing_strategies(
        df,
        {"salary": {"action": "median"}},
    )

    assert result["salary"].tolist() == [10, 20, 20, 40]


def test_mode_strategy():
    df = pd.DataFrame({"city": ["Toronto", None, "Toronto", "Ottawa"]})

    result, _ = apply_missing_strategies(
        df,
        {"city": {"action": "mode"}},
    )

    assert result["city"].tolist() == [
        "Toronto", "Toronto", "Toronto", "Ottawa"
    ]


def test_custom_strategy():
    df = pd.DataFrame({"city": ["Toronto", None]})

    result, _ = apply_missing_strategies(
        df,
        {"city": {"action": "custom", "value": "Unknown"}},
    )

    assert result["city"].tolist() == ["Toronto", "Unknown"]


def test_constant_strategy():
    df = pd.DataFrame({"city": ["Toronto", None]})

    result, _ = apply_missing_strategies(
        df,
        {"city": {"action": "constant", "value": "N/A"}},
    )

    assert result["city"].tolist() == ["Toronto", "N/A"]


def test_drop_rows_strategy():
    df = pd.DataFrame({"age": [20, None, 40]})

    result, _ = apply_missing_strategies(
        df,
        {"age": {"action": "drop_rows"}},
    )

    assert result["age"].tolist() == [20, 40]


def test_keep_strategy():
    df = pd.DataFrame({"age": [20, None, 40]})

    result, _ = apply_missing_strategies(
        df,
        {"age": {"action": "keep"}},
    )

    assert result["age"].isna().sum() == 1


def test_mean_rejects_text_values():
    df = pd.DataFrame({"age": [20, "unknown", None]})

    with pytest.raises(ValueError):
        apply_missing_strategies(
            df,
            {"age": {"action": "mean"}},
        )


def test_normalize_missing_values():
    df = pd.DataFrame({
        "city": ["Toronto", "NA", "N/A", "Ottawa"]
    })

    result, report = normalize_missing_values(df)

    assert result["city"].isna().sum() == 2
    assert report["missing_total"] == 2
