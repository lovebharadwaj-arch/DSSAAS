from __future__ import annotations

import json
from io import BytesIO, StringIO
from typing import Any

import pandas as pd


class PowerBIService:
    @staticmethod
    def inspect(rows: list[dict[str, Any]]) -> dict:
        df = pd.DataFrame(rows)
        columns = []
        for column in df.columns:
            series = df[column]
            columns.append({
                "name": str(column),
                "type": PowerBIService._column_type(series),
                "non_null_count": int(series.notna().sum()),
                "null_count": int(series.isna().sum()),
                "unique_count": int(series.nunique(dropna=True)),
            })
        return {
            "row_count": len(df),
            "column_count": len(df.columns),
            "columns": columns,
        }

    @staticmethod
    def profile(rows: list[dict[str, Any]]) -> dict:
        df = pd.DataFrame(rows)
        result = {}
        for column in df.columns:
            series = df[column]
            numeric = pd.to_numeric(series, errors="coerce")
            result[str(column)] = {
                "count": int(series.count()),
                "missing": int(series.isna().sum()),
                "unique": int(series.nunique(dropna=True)),
                "min": PowerBIService._json_value(numeric.min()) if numeric.notna().any() else None,
                "max": PowerBIService._json_value(numeric.max()) if numeric.notna().any() else None,
                "mean": PowerBIService._json_value(numeric.mean()) if numeric.notna().any() else None,
                "median": PowerBIService._json_value(numeric.median()) if numeric.notna().any() else None,
            }
        return {"columns": result}

    @staticmethod
    def analyze(request: Any) -> dict:
        df = pd.DataFrame(request.rows)

        if request.filter_column:
            if request.filter_column not in df.columns:
                raise ValueError(f"Unknown filter column: {request.filter_column}")
            series = df[request.filter_column]
            normalized = series.astype("string")
            value = request.filter_value or ""

            if request.filter_operator == "equals":
                df = df.loc[normalized.str.strip().str.casefold().eq(value.strip().casefold())]
            elif request.filter_operator == "not_equals":
                df = df.loc[~normalized.str.strip().str.casefold().eq(value.strip().casefold())]
            elif request.filter_operator == "contains":
                df = df.loc[normalized.str.contains(value, case=False, na=False, regex=False)]
            elif request.filter_operator == "greater_than":
                df = df.loc[pd.to_numeric(series, errors="coerce") .gt(float(value))]
            elif request.filter_operator == "less_than":
                df = df.loc[pd.to_numeric(series, errors="coerce") .lt(float(value))]

        if request.group_by:
            missing = [c for c in request.group_by if c not in df.columns]
            if missing:
                raise ValueError(f"Unknown group-by columns: {', '.join(missing)}")
            agg: dict[str, str] = {}
            for column, operation in request.aggregations.items():
                if column not in df.columns:
                    raise ValueError(f"Unknown aggregation column: {column}")
                agg[column] = {"sum": "sum", "avg": "mean", "count": "count", "min": "min", "max": "max"}[operation]
            if not agg:
                df = df.groupby(request.group_by, dropna=False).size().rename("count").reset_index()
            else:
                df = df.groupby(request.group_by, dropna=False).agg(agg).reset_index()
                df.columns = [*request.group_by, *[f"{column}_{operation}" for column, operation in request.aggregations.items()]]

        if request.sort_column:
            if request.sort_column not in df.columns:
                raise ValueError(f"Unknown sort column: {request.sort_column}")
            df = df.sort_values(request.sort_column, ascending=request.sort_direction == "asc", na_position="last")

        df = df.head(request.limit)
        return {
            "row_count": len(df),
            "columns": list(map(str, df.columns)),
            "rows": json.loads(df.where(pd.notna(df), None).to_json(orient="records", date_format="iso")),
        }

    @staticmethod
    def export(request: Any) -> tuple[bytes, str, str]:
        df = pd.DataFrame(request.rows)
        safe_name = "".join(c for c in request.name if c.isalnum() or c in "-_ ").strip() or "powerbi-dataset"
        if request.format == "json":
            content = df.to_json(orient="records", indent=2).encode("utf-8")
            return content, "application/json", f"{safe_name}.json"
        if request.format == "powerbi-schema":
            schema = {
                "name": safe_name,
                "columns": [{"name": str(c), "type": PowerBIService._column_type(df[c])} for c in df.columns],
                "row_count": len(df),
            }
            content = json.dumps(schema, indent=2).encode("utf-8")
            return content, "application/json", f"{safe_name}.schema.json"
        content = df.to_csv(index=False).encode("utf-8")
        return content, "text/csv; charset=utf-8", f"{safe_name}.csv"

    @staticmethod
    def preview(rows: list[dict[str, Any]], limit: int = 100) -> dict:
        df = pd.DataFrame(rows)
        preview = df.head(limit).where(pd.notna(df.head(limit)), None)
        return {"columns": list(map(str, df.columns)), "rows": preview.to_dict(orient="records")}

    @staticmethod
    def _column_type(series: pd.Series) -> str:
        if pd.api.types.is_bool_dtype(series):
            return "boolean"
        if pd.api.types.is_datetime64_any_dtype(series):
            return "dateTime"
        if pd.api.types.is_numeric_dtype(series):
            return "number"
        numeric = pd.to_numeric(series, errors="coerce")
        if numeric.notna().sum() > 0 and numeric.notna().mean() >= 0.9:
            return "number"
        return "text"

    @staticmethod
    def _json_value(value: Any) -> Any:
        if hasattr(value, "item"):
            return value.item()
        return value
