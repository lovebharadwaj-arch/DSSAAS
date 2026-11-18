import json
from io import BytesIO

import pandas as pd

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from service.csv_corrector.corrector import correct_csv


router = APIRouter(
    prefix="/data-cleaning",
    tags=["Data Cleaning"],
)


def apply_column_filters(
    df: pd.DataFrame,
    filters: list[dict],
) -> tuple[pd.DataFrame, dict]:
    result = df.copy()
    applied = []

    for column_filter in filters:
        if not isinstance(column_filter, dict):
            raise ValueError("Each column filter must be an object.")

        column = column_filter.get("column")
        operator = column_filter.get("operator")
        value = str(column_filter.get("value", ""))

        if not isinstance(column, str) or column not in result.columns:
            raise ValueError(f"Unknown filter column: {column}")

        if not isinstance(operator, str):
            raise ValueError("A filter operator is required.")

        series = result[column]
        normalized = series.astype("string").str.strip()

        if operator == "is_empty":
            mask = series.isna() | normalized.eq("")
        elif operator == "is_not_empty":
            mask = series.notna() & normalized.ne("")
        elif not value:
            raise ValueError(f"A value is required for the {operator} filter.")
        elif operator == "equals":
            mask = normalized.str.casefold().eq(value.strip().casefold())
        elif operator == "not_equals":
            mask = normalized.isna() | ~normalized.str.casefold().eq(value.strip().casefold())
        elif operator == "contains":
            mask = normalized.str.contains(value, case=False, na=False, regex=False)
        elif operator == "not_contains":
            mask = normalized.isna() | ~normalized.str.contains(value, case=False, na=False, regex=False)
        elif operator in {
            "greater_than",
            "greater_than_or_equal",
            "less_than",
            "less_than_or_equal",
        }:
            numeric_series = pd.to_numeric(series, errors="coerce")
            numeric_value = pd.to_numeric(pd.Series([value]), errors="coerce").iloc[0]

            if pd.isna(numeric_value):
                raise ValueError(f"Numeric filter value is invalid: {value}")

            if operator == "greater_than":
                mask = numeric_series.gt(numeric_value)
            elif operator == "greater_than_or_equal":
                mask = numeric_series.ge(numeric_value)
            elif operator == "less_than":
                mask = numeric_series.lt(numeric_value)
            else:
                mask = numeric_series.le(numeric_value)
        else:
            raise ValueError(f"Unsupported filter operator: {operator}")

        before = len(result)
        result = result.loc[mask].reset_index(drop=True)
        applied.append({
            "column": column,
            "operator": operator,
            "value": value,
            "rows_removed": before - len(result),
        })

    return result, {
        "filters_applied": len(applied),
        "actions": applied,
    }


@router.post("/process")
@router.post("/missing-values")
async def clean_dataset(
    file: UploadFile = File(...),
    options: str = Form("{}"),
    strategies: str | None = Form(None),
):
    """
    Process CSV cleaning using the unified Python cleaning engine.

    Supports:
    - Whitespace trimming
    - Empty row removal
    - Empty column removal
    - Missing-value strategies
    - Duplicate removal
    """

    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Only CSV files are supported.",
        )

    try:
        content = await file.read()

        if not content:
            raise ValueError("Uploaded CSV is empty.")

        # Parse cleaning options.
        cleaning_options = json.loads(options)

        if not isinstance(cleaning_options, dict):
            raise ValueError("Options must be a JSON object.")

        # Read original data for reporting.
        original_df = pd.read_csv(BytesIO(content))

        if len(original_df.columns) == 0:
            raise ValueError("CSV contains no columns.")

        original_rows = len(original_df)

        rows_with_missing_values = int(
            original_df.apply(
                lambda column: (
                    column.isna()
                    | column.astype(str).str.strip().eq("")
                )
            ).any(axis=1).sum()
        )

        # Parse explicitly supplied missing-value strategies.
        if strategies:
            missing_strategies = json.loads(strategies)

            if not isinstance(missing_strategies, dict):
                raise ValueError(
                    "Strategies must be a JSON object."
                )
        else:
            missing_strategies = (
                cleaning_options.get("missingStrategies") or {}
            )

        if not isinstance(missing_strategies, dict):
            raise ValueError(
                "Missing strategies must be a JSON object."
            )

        # Map existing Node.js missing-value options.
        missing_option = cleaning_options.get(
            "missingValues",
            "keep",
        )

        if missing_option not in {
            "keep",
            "drop_rows",
            "fill_empty",
        }:
            raise ValueError(
                "Unsupported missing-value option."
            )

        if not missing_strategies:
            if missing_option == "drop_rows":
                missing_strategies = {
                    str(column): {"action": "drop_rows"}
                    for column in original_df.columns
                }

            elif missing_option == "fill_empty":
                missing_strategies = {
                    str(column): {
                        "action": "constant",
                        "value": "N/A",
                    }
                    for column in original_df.columns
                }

        # Run the unified Python cleaning engine.
        cleaned_df, report = correct_csv(
            content,
            normalize_column_names=False,
            trim_whitespace=cleaning_options.get(
                "trimWhitespace",
                True,
            ),
            remove_empty_rows=cleaning_options.get(
                "removeEmptyRows",
                False,
            ),
            remove_empty_columns=cleaning_options.get(
                "removeEmptyColumns",
                False,
            ),
            remove_duplicates=cleaning_options.get(
                "removeDuplicates",
                False,
            ),
            missing_strategies=missing_strategies,
        )

        column_filters = cleaning_options.get("columnFilters") or []

        if not isinstance(column_filters, list):
            raise ValueError("Column filters must be a list.")

        cleaned_df, filter_report = apply_column_filters(
            cleaned_df,
            column_filters,
        )

        if filter_report["filters_applied"]:
            report.setdefault("operations", []).append({
                "operation": "apply_column_filters",
                **filter_report,
            })

        # Extract operation reports.
        operations = report.get("operations", [])

        missing_report = next(
            (
                operation
                for operation in operations
                if operation.get("operation")
                == "normalize_missing_values"
            ),
            {},
        )

        missing_actions = next(
            (
                operation.get("actions", [])
                for operation in operations
                if operation.get("operation")
                == "apply_missing_strategies"
            ),
            [],
        )

        duplicate_report = next(
            (
                operation
                for operation in operations
                if operation.get("operation")
                == "handle_duplicates"
            ),
            {},
        )

        # Generate complete CSV output.
        cleaned_csv = cleaned_df.to_csv(index=False)

        # Generate frontend preview.
        preview_df = cleaned_df.head(100)

        preview = (
            preview_df.astype(object)
            .where(pd.notna(preview_df), None)
            .to_dict(orient="records")
        )

        return {
            "success": True,
            "operation": "data_cleaning",
            "original_rows": original_rows,
            "cleaned_rows": len(cleaned_df),
            "columns": [
                str(column)
                for column in cleaned_df.columns
            ],
            "duplicates_removed": duplicate_report.get(
                "duplicate_rows_removed",
                0,
            ),
            "rows_with_missing_values": rows_with_missing_values,
            "missing_report": missing_report,
            "actions": missing_actions,
            "operations": operations,
            "preview": preview,
            "cleaned_csv": cleaned_csv,
        }

    except (ValueError, json.JSONDecodeError) as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    except pd.errors.ParserError as error:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid CSV: {str(error)}",
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Data cleaning failed: {str(error)}",
        )

    finally:
        await file.close()
