from fastapi import  File, Form, HTTPException, UploadFile
from fastapi import APIRouter, HTTPException

from service.csv_corrector.corrector import correct_csv
from service.csv_corrector.csv_checker import check_csv
from service.csv_corrector.exporter import export_csv
from service.csv_corrector.type_inference import infer_schema

from fastapi.concurrency import run_in_threadpool

from service.distribution_service import (
    DistributionRequest,
    analyze_distribution,
)

router = APIRouter(  tags=["CSV CORRECTOR"]);

# --------------------------------------------------
# Constants
# --------------------------------------------------

MAX_FILE_SIZE = 10 * 1024 * 1024

# --------------------------------------------------
# Distribution Analysis
# --------------------------------------------------

@router.post("/analyze/distribution")
def distribution_endpoint(request: DistributionRequest):
    return analyze_distribution(request)


# --------------------------------------------------
# CSV Correction
# --------------------------------------------------

@router.post("/api/files/correct-csv")
async def correct_csv_endpoint(
    file: UploadFile = File(...),
    trim_whitespace: bool = Form(True),
    standardize_text: bool = Form(False),
    remove_duplicates: bool = Form(True),
    missing_strategy: str = Form("none"),
):
    allowed_extensions = (".csv", ".tsv", ".txt")

    if (
        not file.filename
        or not file.filename.lower().endswith(allowed_extensions)
    ):
        raise HTTPException(
            status_code=400,
            detail="Only CSV, TSV and TXT files are supported.",
        )

    if missing_strategy not in {
        "none",
        "empty",
        "mean",
        "median",
        "mode",
    }:
        raise HTTPException(
            status_code=400,
            detail="Invalid missing-value strategy.",
        )

    try:
        content = await file.read(MAX_FILE_SIZE + 1)

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Maximum file size is 10 MB.",
            )

        if not content:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty.",
            )

        df, report = await run_in_threadpool(
            correct_csv,
            content,
            trim_whitespace=trim_whitespace,
            remove_duplicates=remove_duplicates,
        )

        changes = []

        if trim_whitespace:
            changes.append({
                "operation": "trim_whitespace",
                "status": "applied",
            })

        # Standardize text values
        if standardize_text:
            for column in df.columns:
                df[column] = df[column].map(
                    lambda value: re.sub(r"\s+", " ", value).strip()
                    if isinstance(value, str)
                    else value
                )

            changes.append({
                "operation": "standardize_text",
                "status": "applied",
            })

        # Handle missing values
        if missing_strategy != "none":
            from service.csv_corrector.missing_values import (
                apply_missing_strategies,
            )

            schema = infer_schema(df)
            strategies = {}

            for column, details in schema.items():
                inferred_type = details["inferred_type"]

                if missing_strategy in {"mean", "median"}:
                    if inferred_type not in {"integer", "float"}:
                        continue

                strategies[column] = {
                    "action": (
                        "constant"
                        if missing_strategy == "empty"
                        else missing_strategy
                    ),
                    "value": "",
                }

            df, actions = await run_in_threadpool(
                apply_missing_strategies,
                df,
                strategies,
            )

            changes.append({
                "operation": "missing_values",
                "strategy": missing_strategy,
                "values_filled": sum(
                    action["affected"]
                    for action in actions
                    if action["action"] != "keep"
                ),
            })

        # Duplicate summary
        duplicate_operation = next(
            (
                operation
                for operation in report["operations"]
                if operation["operation"] == "handle_duplicates"
            ),
            {},
        )

        duplicates_removed = int(
            duplicate_operation.get("duplicate_rows_removed", 0)
        )

        missing_remaining = int(df.isna().sum().sum())

        delimiter = report["input"]["delimiter"]

        corrected_csv = export_csv(
            df,
            delimiter=delimiter,
        ).decode("utf-8")

        summary = {
            "original_rows": int(report["input"]["rows"]),
            "corrected_rows": int(len(df)),
            "columns": int(len(df.columns)),
            "duplicates_removed": duplicates_removed,
            "missing_values_remaining": missing_remaining,
        }

        changes.append({
            "operation": "duplicate_handling",
            "duplicates_removed": duplicates_removed,
        })

        changes.append({
            "operation": "missing_value_check",
            "missing_values_remaining": missing_remaining,
        })

        return {
            "filename": file.filename,
            "valid": bool(report["validation"]["valid"]),
            "summary": summary,
            "changes": changes,
            "corrected_csv": corrected_csv,
        }

    except HTTPException:
        raise

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="CSV correction failed.",
        ) from exc

    finally:
        await file.close()


# --------------------------------------------------
# CSV Validation
# --------------------------------------------------

@router.post("/api/files/check-csv")
async def check_csv_endpoint(
    file: UploadFile = File(...),
):
    if (
        not file.filename
        or not file.filename.lower().endswith(
            (".csv", ".tsv", ".txt")
        )
    ):
        raise HTTPException(
            status_code=400,
            detail="Only CSV, TSV and TXT files are supported.",
        )

    try:
        content = await file.read(MAX_FILE_SIZE + 1)

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Maximum file size is 10 MB.",
            )

        if not content:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty.",
            )

        return await run_in_threadpool(
            check_csv,
            content,
        )

    except HTTPException:
        raise

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    finally:
        await file.close()


