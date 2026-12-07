"""Production-oriented Deep Learning service using lazy optional backends."""

from __future__ import annotations

import json
import math
import pickle
import uuid
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    recall_score,
    r2_score,
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder, StandardScaler

ARTIFACT_ROOT = Path(__file__).resolve().parents[1] / "artifacts"
ARTIFACT_ROOT.mkdir(parents=True, exist_ok=True)


def _require_backend(name: str):
    try:
        if name == "torch":
            import torch
            return torch
    except ImportError as exc:
        raise RuntimeError(
            f"Deep Learning dependency '{name}' is not installed. Install it before using this architecture."
        ) from exc


def _build_activation(torch: Any, name: str):
    return {"relu": torch.nn.ReLU, "tanh": torch.nn.Tanh, "gelu": torch.nn.GELU, "sigmoid": torch.nn.Sigmoid}[name]()


def _build_optimizer(torch: Any, name: str, parameters, learning_rate: float, weight_decay: float):
    name = name.lower()
    if name == "sgd":
        return torch.optim.SGD(parameters, lr=learning_rate, weight_decay=weight_decay)
    if name == "adamw":
        return torch.optim.AdamW(parameters, lr=learning_rate, weight_decay=weight_decay)
    if name == "rmsprop":
        return torch.optim.RMSprop(parameters, lr=learning_rate, weight_decay=weight_decay)
    return torch.optim.Adam(parameters, lr=learning_rate, weight_decay=weight_decay)


def _json_scalar(value: Any):
    if isinstance(value, np.generic):
        return value.item()
    if pd.isna(value):
        return None
    return value


class DeepLearningService:
    @staticmethod
    def train_tabular(request: dict[str, Any]) -> dict[str, Any]:
        task = request["task"]
        architecture = request["architecture"]
        target = request.get("target_column")
        if task in {"classification", "regression"} and not request.get("target_column"):
            raise ValueError("A valid target_column is required.")

        torch = _require_backend("torch")

        frame = pd.DataFrame(request["rows"])

        if frame.empty:
            raise ValueError("Training data cannot be empty.")
        if task in {"classification", "regression"}:
            if not target or target not in frame.columns:
                raise ValueError("A valid target_column is required.")

            X = frame.drop(columns=[target]).copy()
            y = frame[target].copy()
            X = X.apply(pd.to_numeric, errors="coerce")

            if task == "classification":
                y = y.astype(str)
                encoder = LabelEncoder()
                y_encoded = encoder.fit_transform(y)
                if len(encoder.classes_) < 2:
                    raise ValueError("Classification requires at least two target classes.")
                stratify = y_encoded if pd.Series(y_encoded).value_counts().min() >= 2 else None
            else:
                y_encoded = pd.to_numeric(y, errors="coerce").to_numpy(dtype=np.float32)
                valid = np.isfinite(y_encoded)
                X = X.loc[valid]
                y_encoded = y_encoded[valid]
                encoder = None
                stratify = None

            X = X.fillna(X.median(numeric_only=True)).fillna(0.0)
            if X.shape[1] == 0:
                raise ValueError("At least one numeric feature is required.")

            X_train, X_test, y_train, y_test = train_test_split(
                X, y_encoded, test_size=request["test_size"], random_state=42, stratify=stratify,
            )
            scaler = StandardScaler()
            X_train_array = scaler.fit_transform(X_train).astype(np.float32)
            X_test_array = scaler.transform(X_test).astype(np.float32)

            torch.manual_seed(42)
            input_size = X_train_array.shape[1]
            hidden_sizes = [int(size) for size in request["hidden_sizes"]]
            if any(size < 1 for size in hidden_sizes):
                raise ValueError("Hidden layer sizes must be positive integers.")

            layers: list[Any] = []
            current = input_size
            for size in hidden_sizes:
                layers.extend([torch.nn.Linear(current, size), _build_activation(torch, request["activation"]), torch.nn.Dropout(request["dropout"])])
                current = size

            if task == "classification":
                output_size = len(encoder.classes_) if len(encoder.classes_) > 2 else 1
                layers.append(torch.nn.Linear(current, output_size))
                model = torch.nn.Sequential(*layers)
                criterion = torch.nn.BCEWithLogitsLoss() if output_size == 1 else torch.nn.CrossEntropyLoss()
            else:
                layers.append(torch.nn.Linear(current, 1))
                model = torch.nn.Sequential(*layers)
                criterion = torch.nn.MSELoss()

            optimizer = _build_optimizer(
                torch, request["optimizer"], model.parameters(), request["learning_rate"], request["regularization"]
            )

            X_train_tensor = torch.from_numpy(X_train_array)
            X_test_tensor = torch.from_numpy(X_test_array)
            if task == "classification":
                y_train_tensor = torch.tensor(y_train, dtype=torch.float32).view(-1, 1) if output_size == 1 else torch.tensor(y_train, dtype=torch.long)
                y_test_tensor = torch.tensor(y_test, dtype=torch.float32).view(-1, 1) if output_size == 1 else torch.tensor(y_test, dtype=torch.long)
            else:
                y_train_tensor = torch.tensor(y_train, dtype=torch.float32).view(-1, 1)
                y_test_tensor = torch.tensor(y_test, dtype=torch.float32).view(-1, 1)

            train_dataset = torch.utils.data.TensorDataset(X_train_tensor, y_train_tensor)
            train_loader = torch.utils.data.DataLoader(train_dataset, batch_size=request["batch_size"], shuffle=True)

            history = {"train_loss": [], "validation_loss": [], "train_accuracy": [], "validation_accuracy": []}
            best_loss = float("inf")
            stale_epochs = 0

            for epoch in range(request["epochs"]):
                model.train()
                losses = []
                for batch_x, batch_y in train_loader:
                    optimizer.zero_grad(set_to_none=True)
                    outputs = model(batch_x)
                    loss = criterion(outputs, batch_y)
                    loss.backward()
                    optimizer.step()
                    losses.append(loss.item())

                model.eval()
                with torch.no_grad():
                    test_outputs = model(X_test_tensor)
                    validation_loss = float(criterion(test_outputs, y_test_tensor).item())
                history["train_loss"].append(float(np.mean(losses)))
                history["validation_loss"].append(validation_loss)

                if task == "classification":
                    if output_size == 1:
                        train_predictions = (torch.sigmoid(model(X_train_tensor)).detach().reshape(-1).cpu().numpy() >= 0.5).astype(int)
                        test_predictions = (torch.sigmoid(test_outputs).detach().reshape(-1).cpu().numpy() >= 0.5).astype(int)
                    else:
                        train_predictions = torch.argmax(model(X_train_tensor), dim=1).detach().cpu().numpy()
                        test_predictions = torch.argmax(test_outputs, dim=1).detach().cpu().numpy()
                    history["train_accuracy"].append(float(accuracy_score(y_train, train_predictions)))
                    history["validation_accuracy"].append(float(accuracy_score(y_test, test_predictions)))

                if request["early_stopping"]:
                    if validation_loss < best_loss:
                        best_loss = validation_loss
                        stale_epochs = 0
                        best_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}
                    else:
                        stale_epochs += 1
                        if stale_epochs >= request["patience"]:
                            break

            if request["early_stopping"] and "best_state" in locals():
                model.load_state_dict(best_state)

            model.eval()
            with torch.no_grad():
                outputs = model(X_test_tensor)
                if task == "classification":
                    if output_size == 1:
                        predicted_encoded = (torch.sigmoid(outputs).detach().reshape(-1).cpu().numpy() >= 0.5).astype(int)
                        actual_values = encoder.inverse_transform(np.asarray(y_test, dtype=int))
                        predicted_values = encoder.inverse_transform(predicted_encoded)
                    else:
                        predicted_encoded = torch.argmax(outputs, dim=1).detach().cpu().numpy()
                        actual_values = encoder.inverse_transform(np.asarray(y_test, dtype=int))
                        predicted_values = encoder.inverse_transform(predicted_encoded)
                    metrics = {
                        "accuracy": float(accuracy_score(actual_values, predicted_values)),
                        "precision_weighted": float(precision_score(actual_values, predicted_values, average="weighted", zero_division=0)),
                        "recall_weighted": float(recall_score(actual_values, predicted_values, average="weighted", zero_division=0)),
                        "f1_weighted": float(f1_score(actual_values, predicted_values, average="weighted", zero_division=0)),
                    }
                else:
                    predicted_values = outputs.detach().cpu().numpy().reshape(-1)
                    actual_values = np.asarray(y_test, dtype=np.float32).reshape(-1)
                    mse = float(mean_squared_error(actual_values, predicted_values))
                    metrics = {
                        "mae": float(mean_absolute_error(actual_values, predicted_values)),
                        "mse": mse,
                        "rmse": float(math.sqrt(mse)),
                        "r2": float(r2_score(actual_values, predicted_values)) if len(actual_values) > 1 else 0.0,
                    }

            model_id = str(uuid.uuid4())
            model_dir = ARTIFACT_ROOT / model_id
            model_dir.mkdir(parents=True, exist_ok=True)
            torch.save(model.state_dict(), model_dir / "model.pt")
            metadata = {
                "model_id": model_id,
                "architecture": architecture,
                "task": task,
                "target_column": target,
                "input_columns": list(X.columns),
                "hidden_sizes": hidden_sizes,
                "output_size": output_size,
                "activation": request["activation"],
                "class_labels": encoder.classes_.tolist() if encoder else None,
                "numeric_columns": list(X.columns),
            }
            (model_dir / "metadata.json").write_text(json.dumps(metadata), encoding="utf-8")
            with (model_dir / "scaler.pkl").open("wb") as handle:
                pickle.dump(scaler, handle)

            sample_predictions = [
                {"actual": _json_scalar(actual), "predicted": _json_scalar(predicted)}
                for actual, predicted in list(zip(actual_values, predicted_values))[:10]
            ]
            return {
                "success": True,
                "model_id": model_id,
                "algorithm": architecture,
                "task": task,
                "target_column": target,
                "total_rows": int(len(frame)),
                "training_rows": int(len(X_train)),
                "testing_rows": int(len(X_test)),
                "epochs_run": len(history["train_loss"]),
                "metrics": metrics,
                "sample_predictions": sample_predictions,
                "history": history,
                "artifact": {"path": str(model_dir / "model.pt")},
            }

        raise NotImplementedError("The selected task/architecture is outside the tabular implementation scope.")

    @staticmethod
    def predict_tabular(model_id: str, input_data: dict[str, Any]) -> dict[str, Any]:
        torch = _require_backend("torch")
        model_dir = ARTIFACT_ROOT / model_id
        if not model_dir.exists():
            raise FileNotFoundError("Deep learning model artifact was not found.")

        metadata_path = model_dir / "metadata.json"
        scaler_path = model_dir / "scaler.pkl"
        model_path = model_dir / "model.pt"
        if not metadata_path.exists() or not scaler_path.exists() or not model_path.exists():
            raise FileNotFoundError("Deep learning model metadata or artifact is incomplete.")

        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        missing = [column for column in metadata["input_columns"] if column not in input_data]
        if missing:
            raise ValueError(f"Missing required input columns: {', '.join(missing)}")

        with scaler_path.open("rb") as handle:
            scaler = pickle.load(handle)
        values = np.array([[float(input_data[column]) for column in metadata["input_columns"]]], dtype=np.float32)
        values = scaler.transform(values).astype(np.float32)

        hidden_sizes = metadata["hidden_sizes"]
        input_size = len(metadata["input_columns"])
        layers: list[Any] = []
        current = input_size
        for size in hidden_sizes:
            layers.extend([
                torch.nn.Linear(current, size),
                _build_activation(torch, metadata["activation"]),
                torch.nn.Dropout(metadata.get("dropout", 0.0)),
            ])
            current = size
        output_size = metadata["output_size"]
        layers.append(torch.nn.Linear(current, output_size if output_size > 0 else 1))
        model = torch.nn.Sequential(*layers)
        model.load_state_dict(torch.load(model_path, map_location="cpu", weights_only=True))
        model.eval()

        with torch.no_grad():
            output = model(torch.from_numpy(values))
            if metadata["task"] == "classification":
                if output_size == 1:
                    encoded = int(torch.sigmoid(output).reshape(-1).item() >= 0.5)
                else:
                    encoded = int(torch.argmax(output, dim=1).item())
                labels = metadata.get("class_labels")
                prediction = labels[encoded] if labels else encoded
                confidence = float(torch.sigmoid(output).item()) if output_size == 1 else float(torch.softmax(output, dim=1).max().item())
                return {"model_id": model_id, "prediction": prediction, "confidence": confidence}

            return {"model_id": model_id, "prediction": float(output.detach().cpu().numpy().reshape(-1)[0])}
