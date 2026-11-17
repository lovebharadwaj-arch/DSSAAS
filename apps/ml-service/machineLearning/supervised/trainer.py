
"""Common supervised training and evaluation entry point.

This module provides a shared training pipeline for:
    1. Classification algorithms
    2. Regression algorithms

Responsibilities:
    - Validate training configuration and dataset.
    - Separate features (X) and target (y).
    - Normalize numeric-looking feature columns.
    - Validate classification and regression targets.
    - Generate feature schemas for prediction forms.
    - Split training and testing datasets.
    - Build preprocessing and model pipelines.
    - Train and evaluate the selected algorithm.
    - Return metrics, predictions, schema and fitted model.
"""

from __future__ import annotations

import math
import warnings
from xml.parsers.expat import model

import numpy as np
import pandas as pd

from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    confusion_matrix,
    explained_variance_score,
    f1_score,
    log_loss,
    matthews_corrcoef,
    mean_absolute_error,
    mean_absolute_percentage_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)

from sklearn.model_selection import (
    train_test_split,
    cross_validate,
    StratifiedKFold,
    KFold,
)
from sklearn.pipeline import Pipeline

from ..preprocessing import make_preprocessor
from .classification import CLASSIFIERS
from .regression import REGRESSORS


# ============================================================
# 1. Convert NumPy and Pandas values into JSON-compatible data
# ============================================================

def _json_value(value):
    """Convert NumPy and pandas values into JSON-compatible values."""

    if isinstance(value, np.generic):
        value = value.item()

    if pd.isna(value):
        return None

    return value


# ============================================================
# 2. Normalize numeric-looking feature columns
# ============================================================

def _normalize_numeric_features(
    features: pd.DataFrame,
) -> pd.DataFrame:
    """
    Convert numeric-looking string columns into numeric columns.

    Example:
        "5.1", "3.5", "1.4" -> 5.1, 3.5, 1.4

    Blank strings are treated as missing values.
    """

    features = features.copy()

    for column in features.columns:

        series = features[column]

        if (
            pd.api.types.is_object_dtype(series)
            or pd.api.types.is_string_dtype(series)
        ):

            cleaned = series.replace(
                r"^\s*$",
                np.nan,
                regex=True,
            )

            non_missing = cleaned.dropna()

            if non_missing.empty:
                features[column] = cleaned
                continue

            converted = pd.to_numeric(
                cleaned,
                errors="coerce",
            )

            if converted.loc[cleaned.notna()].notna().all():
                features[column] = converted
            else:
                features[column] = cleaned

    return features


# ============================================================
# 3. Build feature schema for automatic prediction forms
# ============================================================

def _build_feature_schema(
    features: pd.DataFrame,
) -> list[dict]:
    """
    Generate feature metadata for frontend prediction forms.

    Supported feature types:
        - number
        - boolean
        - category
    """

    schema = []

    for column in features.columns:

        series = features[column]

        if pd.api.types.is_bool_dtype(series):

            feature_type = "boolean"

        elif pd.api.types.is_numeric_dtype(series):

            feature_type = "number"

        else:

            feature_type = "category"

        feature = {
            "name": str(column),
            "type": feature_type,
            "nullable": bool(series.isna().any()),
        }

        if feature_type == "category":

            unique_values = series.dropna().unique().tolist()

            if len(unique_values) <= 100:

                feature["options"] = [
                    str(value)
                    for value in unique_values
                ]

        schema.append(feature)

    return schema


# ============================================================
# 4. Validate classification target
# ============================================================

def _validate_classification_target(y: pd.Series) -> None:
    """
    Validate a classification target.

    Classification targets must contain at least two classes.
    """

    unique_classes = y.nunique()

    if unique_classes < 2:

        raise ValueError(
            "Classification requires at least two target classes."
        )

    if pd.api.types.is_numeric_dtype(y):

        unique_ratio = unique_classes / len(y)

        if unique_ratio > 0.5:

            warnings.warn(
                (
                    "The target contains a high number of unique "
                    "numeric values. Verify that you selected the "
                    "correct task. This may be a regression problem."
                ),
                UserWarning,
                stacklevel=2,
            )


# ============================================================
# 5. Validate regression target
# ============================================================

def _validate_regression_target(y: pd.Series) -> pd.Series:
    """
    Validate and normalize a regression target.

    Non-numeric, NaN and infinite target values are removed.
    """

    numeric_target = pd.to_numeric(
        y,
        errors="coerce",
    )

    valid_target = (
        numeric_target.notna()
        & np.isfinite(numeric_target)
    )

    numeric_target = numeric_target.loc[valid_target]

    if len(numeric_target) < 5:

        raise ValueError(
            "Regression requires at least 5 valid numeric target values."
        )

    if numeric_target.nunique() < 2:

        raise ValueError(
            "Regression requires at least two different target values."
        )

    return numeric_target


# ============================================================
# 6. Regression algorithm-specific target validation
# ============================================================

def _validate_regression_algorithm_target(
    y: pd.Series,
    algorithm: str,
) -> None:
    """
    Validate target requirements for specialized regressors.

    Poisson:
        Target must be non-negative.

    Gamma:
        Target must be strictly positive.

    Tweedie with power=1.5:
        Target must be non-negative.
    """

    target_values = pd.to_numeric(
        y,
        errors="coerce",
    )

    if (
        not target_values.notna().all()
        or not np.isfinite(target_values).all()
    ):

        raise ValueError(
            "Regression target must contain only finite numeric values."
        )

    if algorithm == "poisson":

        if (target_values < 0).any():

            raise ValueError(
                "Poisson regression requires non-negative target values."
            )

    elif algorithm == "gamma":

        if (target_values <= 0).any():

            raise ValueError(
                "Gamma regression requires strictly positive target values."
            )

    elif algorithm == "tweedie":

        if (target_values < 0).any():

            raise ValueError(
                "Tweedie regression with power=1.5 requires "
                "non-negative target values."
            )


# ============================================================
# 7. Classification evaluation
# ============================================================


def _evaluate_classification(
    y_test: pd.Series,
    predictions: np.ndarray,
    model: Pipeline,
    X_test: pd.DataFrame,
) -> dict:
    """
    Calculate comprehensive classification evaluation metrics.

    Includes:
        - Accuracy
        - Balanced accuracy
        - Weighted precision, recall and F1
        - Macro precision, recall and F1
        - Matthews correlation coefficient
        - Confusion matrix
        - Per-class precision, recall and F1
        - ROC-AUC when probability predictions are available
        - Log loss when probability predictions are available
    """

    # --------------------------------------------------------
    # Get the classes learned by the model
    # --------------------------------------------------------

    classes = np.asarray(model.classes_)

    # --------------------------------------------------------
    # Basic classification metrics
    # --------------------------------------------------------

    metrics = {
        "accuracy": float(
            accuracy_score(y_test, predictions)
        ),

        "balanced_accuracy": float(
            balanced_accuracy_score(y_test, predictions)
        ),

        "precision_weighted": float(
            precision_score(
                y_test,
                predictions,
                average="weighted",
                zero_division=0,
            )
        ),

        "recall_weighted": float(
            recall_score(
                y_test,
                predictions,
                average="weighted",
                zero_division=0,
            )
        ),

        "f1_weighted": float(
            f1_score(
                y_test,
                predictions,
                average="weighted",
                zero_division=0,
            )
        ),

        "precision_macro": float(
            precision_score(
                y_test,
                predictions,
                average="macro",
                zero_division=0,
            )
        ),

        "recall_macro": float(
            recall_score(
                y_test,
                predictions,
                average="macro",
                zero_division=0,
            )
        ),

        "f1_macro": float(
            f1_score(
                y_test,
                predictions,
                average="macro",
                zero_division=0,
            )
        ),

        "mcc": float(
            matthews_corrcoef(
                y_test,
                predictions,
            )
        ),
    }

    # --------------------------------------------------------
    # Confusion matrix
    # --------------------------------------------------------

    matrix = confusion_matrix(
        y_test,
        predictions,
        labels=classes,
    )

    metrics["confusion_matrix"] = {
        "labels": [
            _json_value(label)
            for label in classes
        ],
        "matrix": matrix.tolist(),
    }

    # --------------------------------------------------------
    # Per-class metrics
    # --------------------------------------------------------

    class_precision = precision_score(
        y_test,
        predictions,
        labels=classes,
        average=None,
        zero_division=0,
    )

    class_recall = recall_score(
        y_test,
        predictions,
        labels=classes,
        average=None,
        zero_division=0,
    )

    class_f1 = f1_score(
        y_test,
        predictions,
        labels=classes,
        average=None,
        zero_division=0,
    )

    metrics["per_class"] = [
        {
            "class": _json_value(label),
            "precision": float(class_precision[index]),
            "recall": float(class_recall[index]),
            "f1": float(class_f1[index]),
            "support": int(matrix[index].sum()),
        }
        for index, label in enumerate(classes)
    ]

    # --------------------------------------------------------
    # Optional probability-based metrics
    # --------------------------------------------------------


    # --------------------------------------------------------
    # Optional probability-based metrics
    # --------------------------------------------------------

    metrics["roc_auc"] = None
    metrics["log_loss"] = None

    if hasattr(model, "predict_proba"):

        try:
            probabilities = model.predict_proba(X_test)

            metrics["log_loss"] = float(
                log_loss(
                    y_test,
                    probabilities,
                    labels=classes,
                )
            )

            if len(classes) == 2:

                metrics["roc_auc"] = float(
                    roc_auc_score(
                        y_test,
                        probabilities[:, 1],
                    )
                )

            elif len(classes) > 2:

                metrics["roc_auc"] = float(
                    roc_auc_score(
                        y_test,
                        probabilities,
                        labels=classes,
                        multi_class="ovr",
                        average="weighted",
                    )
                )

        except (ValueError, TypeError):
            # Some test splits or class distributions do not
            # support these probability-based calculations.
            pass

    return metrics


# ============================================================
# 8. Regression evaluation
# ============================================================

def _evaluate_regression(
    y_test: pd.Series,
    predictions: np.ndarray,
    model: Pipeline,
    X_train: pd.DataFrame,
) -> dict:
    """
    Calculate regression evaluation metrics.

    Metrics:
        - MAE
        - MSE
        - RMSE
        - R2
        - Adjusted R2
        - Explained Variance
        - MAPE

    MAPE excludes zero-valued actual targets.
    """

    # --------------------------------------------------------
    # Basic regression metrics
    # --------------------------------------------------------

    mse = float(
        mean_squared_error(
            y_test,
            predictions,
        )
    )

    mae = float(
        mean_absolute_error(
            y_test,
            predictions,
        )
    )

    rmse = float(
        math.sqrt(mse)
    )

    r2 = (
        float(
            r2_score(
                y_test,
                predictions,
            )
        )
        if len(y_test) > 1
        else None
    )

    explained_variance = float(
        explained_variance_score(
            y_test,
            predictions,
        )
    )

    # --------------------------------------------------------
    # Adjusted R-squared
    # --------------------------------------------------------

    # Count features after preprocessing and encoding.
    transformed_feature_count = int(
        model.named_steps["preprocessor"]
        .transform(X_train.iloc[:1])
        .shape[1]
    )

    sample_count = len(y_test)

    if (
        r2 is not None
        and sample_count > transformed_feature_count + 1
    ):

        adjusted_r2 = float(
            1 - (
                (1 - r2)
                * (sample_count - 1)
                / (
                    sample_count
                    - transformed_feature_count
                    - 1
                )
            )
        )

    else:

        adjusted_r2 = None

    # --------------------------------------------------------
    # Mean Absolute Percentage Error
    # --------------------------------------------------------

    actual_values = y_test.to_numpy(
        dtype=float,
    )

    predicted_values = np.asarray(
        predictions,
        dtype=float,
    )

    # MAPE is undefined when actual values are zero.
    nonzero_mask = np.abs(actual_values) > 1e-8

    if nonzero_mask.any():

        mape_percentage = float(
            mean_absolute_percentage_error(
                actual_values[nonzero_mask],
                predicted_values[nonzero_mask],
            ) * 100
        )

    else:

        mape_percentage = None

    # --------------------------------------------------------
    # Return regression metrics
    # --------------------------------------------------------

    return {
        "mae": mae,
        "mse": mse,
        "rmse": rmse,
        "r2": r2,
        "adjusted_r2": adjusted_r2,
        "explained_variance": explained_variance,
        "mape_percentage": mape_percentage,
        "mape_excluded_zero_targets": int(
            (~nonzero_mask).sum()
        ),
    }


# ============================================================
# Cross-validation evaluation
# ============================================================

def _run_cross_validation(
    model: Pipeline,
    X_train: pd.DataFrame,
    y_train: pd.Series,
    task: str,
    cv_folds: int = 5,
) -> dict:
    """
    Evaluate a complete preprocessing + model pipeline
    using cross-validation.

    Classification uses StratifiedKFold.
    Regression uses KFold.
    """

    # --------------------------------------------------------
    # Step 1: Configure cross-validation
    # --------------------------------------------------------

    if task == "classification":

        minimum_class_count = int(
            y_train.value_counts().min()
        )

        # Avoid requesting more folds than samples
        # available in the smallest class.
        n_splits = min(
            cv_folds,
            minimum_class_count,
        )

        if n_splits < 2:
            return {
                "status": "skipped",
                "reason": (
                    "At least 2 training samples per class "
                    "are required for cross-validation."
                ),
                "requested_folds": cv_folds,
            }

        cv = StratifiedKFold(
            n_splits=n_splits,
            shuffle=True,
            random_state=42,
        )

        scoring = {
            "accuracy": "accuracy",
            "balanced_accuracy": "balanced_accuracy",
            "precision_weighted": "precision_weighted",
            "recall_weighted": "recall_weighted",
            "f1_weighted": "f1_weighted",
        }

    elif task == "regression":

        n_splits = min(
            cv_folds,
            len(X_train),
        )

        if n_splits < 2:
            return {
                "status": "skipped",
                "reason": (
                    "At least 2 training samples "
                    "are required for cross-validation."
                ),
                "requested_folds": cv_folds,
            }

        cv = KFold(
            n_splits=n_splits,
            shuffle=True,
            random_state=42,
        )

        scoring = {
            "mae": "neg_mean_absolute_error",
            "rmse": "neg_root_mean_squared_error",
            "r2": "r2",
        }

    else:
        raise ValueError(
            "Unsupported cross-validation task."
        )

    # --------------------------------------------------------
    # Step 2: Execute cross-validation
    # --------------------------------------------------------

    results = cross_validate(
        estimator=model,
        X=X_train,
        y=y_train,
        cv=cv,
        scoring=scoring,
        n_jobs=1,
        error_score="raise",
    )

    # --------------------------------------------------------
    # Step 3: Calculate mean and standard deviation
    # --------------------------------------------------------

    metric_results = {}

    for metric_name, scoring_name in scoring.items():

        scores = results[
            f"test_{metric_name}"
        ]

        # sklearn returns negative values for
        # loss-based regression scoring.
        if scoring_name.startswith("neg_"):
            scores = -scores

        metric_results[metric_name] = {
            "mean": float(np.mean(scores)),
            "std": float(np.std(scores)),
            "scores": [
                float(score)
                for score in scores
            ],
        }

    # --------------------------------------------------------
    # Step 4: Return results
    # --------------------------------------------------------

    return {
        "status": "completed",
        "folds": int(n_splits),
        "metrics": metric_results,
    }



# ============================================================
# 9. Main supervised training function
# ============================================================

def train_supervised(
    data,
    target_column: str,
    task: str,
    algorithm: str = "random_forest",
    test_size: float = 0.2,
    cv_folds: int = 5,
):
    """
    Train and evaluate a supervised machine learning algorithm.

    Parameters:
        data:
            Pandas DataFrame or list of dictionaries.

        target_column:
            Column that the model should predict.

        task:
            classification or regression.

        algorithm:
            Algorithm identifier from CLASSIFIERS or REGRESSORS.

        test_size:
            Percentage of rows used for testing.

    Returns:
        Dictionary containing model, metrics, predictions,
        feature schema and dataset information.
    """

    # --------------------------------------------------------
    # Step 1: Validate training configuration
    # --------------------------------------------------------

    if (
            not isinstance(cv_folds, int)
            or isinstance(cv_folds, bool)
            or not 2 <= cv_folds <= 10
       ):raise ValueError(
        "cv_folds must be an integer between 2 and 10."
    )

    if task not in {"classification", "regression"}:

        raise ValueError(
            "task must be 'classification' or 'regression'."
        )

    try:

        test_size = float(test_size)

    except (TypeError, ValueError):

        raise ValueError(
            "test_size must be a valid number."
        )

    if not 0.1 <= test_size <= 0.4:

        raise ValueError(
            "test_size must be between 0.1 and 0.4."
        )

    # --------------------------------------------------------
    # Step 2: Convert input data into a DataFrame
    # --------------------------------------------------------

    frame = (
        data.copy()
        if isinstance(data, pd.DataFrame)
        else pd.DataFrame(data)
    )

    if frame.empty:

        raise ValueError(
            "The dataset contains no rows."
        )

    if target_column not in frame.columns:

        raise ValueError(
            f"Target column '{target_column}' was not found."
        )

    # --------------------------------------------------------
    # Step 3: Remove rows with missing target values
    # --------------------------------------------------------

    frame = frame.dropna(
        subset=[target_column]
    ).copy()

    if len(frame) < 5:

        raise ValueError(
            "At least 5 rows with a target value are required."
        )

    # --------------------------------------------------------
    # Step 4: Separate features and target
    # --------------------------------------------------------

    X = frame.drop(
        columns=[target_column]
    )

    y = frame[target_column]

    if X.shape[1] == 0:

        raise ValueError(
            "At least one feature column besides the target is required."
        )

    # --------------------------------------------------------
    # Step 5: Normalize feature columns
    # --------------------------------------------------------

    X = _normalize_numeric_features(X)

    # --------------------------------------------------------
    # Step 6: Select task and validate target
    # --------------------------------------------------------

    if task == "classification":

        factory_map = CLASSIFIERS

        _validate_classification_target(y)

        if algorithm not in factory_map:

            raise ValueError(
                f"Unsupported classification algorithm: {algorithm}"
            )

        counts = y.value_counts()

        # Preserve class proportions when possible.
        stratify = (
            y
            if counts.min() >= 2
            else None
        )

        if stratify is not None:

            n_test = math.ceil(
                len(y) * test_size
            )

            n_train = len(y) - n_test

            if (
                n_test < y.nunique()
                or n_train < y.nunique()
            ):

                stratify = None

        scoring_task = "classification"

    else:

        factory_map = REGRESSORS

        if algorithm not in factory_map:

            raise ValueError(
                f"Unsupported regression algorithm: {algorithm}"
            )

        # Convert target values into numeric values.
        numeric_target = pd.to_numeric(
            y,
            errors="coerce",
        )

        # Remove non-numeric, NaN and infinite target rows.
        valid_target = (
            numeric_target.notna()
            & np.isfinite(numeric_target)
        )

        X = X.loc[valid_target]

        y = _validate_regression_target(
            y.loc[valid_target]
        )

        # Validate specialized regression algorithms.
        _validate_regression_algorithm_target(
            y,
            algorithm,
        )

        stratify = None

        scoring_task = "regression"

    # --------------------------------------------------------
    # Step 7: Validate final dataset
    # --------------------------------------------------------

    if len(X) != len(y):

        raise ValueError(
            "Feature and target row counts do not match."
        )

    if len(X) < 5:

        raise ValueError(
            "At least 5 valid rows are required for training."
        )

    # --------------------------------------------------------
    # Step 8: Generate feature schema
    # --------------------------------------------------------

    feature_schema = _build_feature_schema(X)

    # --------------------------------------------------------
    # Step 9: Split training and testing datasets
    # --------------------------------------------------------

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=test_size,
        random_state=42,
        stratify=stratify,
    )

    # --------------------------------------------------------
    # Step 10: Build preprocessing pipeline
    # --------------------------------------------------------

    preprocessor = make_preprocessor(
        X_train,
        scale_numeric=True,
    )

    # --------------------------------------------------------
    # Step 11: Create selected ML algorithm
    # --------------------------------------------------------

    estimator = factory_map[algorithm]()

    model = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("model", estimator),
        ]
    )
    # --------------------------------------------------------
    # Step 12: Cross-validation evaluation
    # --------------------------------------------------------

    cross_validation = _run_cross_validation(
        model=model,
        X_train=X_train,
        y_train=y_train,
        task=scoring_task,
        cv_folds=cv_folds,
    )

    # --------------------------------------------------------
    # Step 12: Train the model
    # --------------------------------------------------------

    model.fit(
        X_train,
        y_train,
    )

    # --------------------------------------------------------
    # Step 13: Generate predictions
    # --------------------------------------------------------

    predictions = model.predict(X_test)

    # --------------------------------------------------------
    # Step 14: Calculate evaluation metrics
    # --------------------------------------------------------

    if scoring_task == "classification":

        metrics = _evaluate_classification(
                y_test,
                predictions,
                model,
                X_test,
            )

    else:

        metrics = _evaluate_regression(
            y_test,
            predictions,
            model,
            X_train,
        )

    # --------------------------------------------------------
    # Step 15: Store sample predictions
    # --------------------------------------------------------

    sample_predictions = [
        {
            "actual": _json_value(actual),
            "predicted": _json_value(predicted),
        }

        for actual, predicted in list(
            zip(
                y_test.tolist(),
                predictions.tolist(),
            )
        )[:10]
    ]

    # --------------------------------------------------------
    # Step 16: Return complete training result
    # --------------------------------------------------------

    return {
        "task": scoring_task,
        "algorithm": algorithm,
        "target_column": target_column,

        # Dataset statistics.
        "total_rows": int(len(X)),
        "training_rows": int(len(X_train)),
        "testing_rows": int(len(X_test)),

        # Evaluation results.
        "metrics": metrics,
        "cross_validation": cross_validation,
        "sample_predictions": sample_predictions,

        # Used for automatic prediction forms.
        "feature_schema": feature_schema,

        # The fitted model is saved by ml_training_service.py.
        # Do not JSON-serialize this object.
        "model": model,
    }
