"""Lazy, modular Computer Vision utilities for image processing and inference."""

from __future__ import annotations

import json
import shutil
import uuid
import zipfile
from pathlib import Path
from typing import Any

ARTIFACT_ROOT = Path(__file__).resolve().parents[1] / "artifacts" / "computer-vision"
ARTIFACT_ROOT.mkdir(parents=True, exist_ok=True)

SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".tiff", ".webp"}
SUPPORTED_VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}


def _require(module_name: str, feature: str):
    try:
        return __import__(module_name)
    except ImportError as exc:
        raise RuntimeError(
            f"Computer Vision dependency '{module_name}' is required for {feature}."
        ) from exc


class ComputerVisionService:
    @staticmethod
    def validate_dataset(dataset_path: str, annotation_format: str = "none") -> dict:
        path = Path(dataset_path)
        if not path.exists():
            raise FileNotFoundError("Dataset path was not found.")

        image_files: list[Path] = []
        video_files: list[Path] = []
        annotation_files: list[Path] = []

        if path.is_dir():
            for file in path.rglob("*"):
                if not file.is_file():
                    continue
                suffix = file.suffix.lower()
                if suffix in SUPPORTED_IMAGE_EXTENSIONS:
                    image_files.append(file)
                elif suffix in SUPPORTED_VIDEO_EXTENSIONS:
                    video_files.append(file)
                elif suffix in {".json", ".xml", ".txt"}:
                    annotation_files.append(file)
        elif path.suffix.lower() == ".zip":
            with zipfile.ZipFile(path) as archive:
                unsafe = [name for name in archive.namelist() if name.startswith("/") or ".." in Path(name).parts]
                if unsafe:
                    raise ValueError("ZIP dataset contains unsafe paths.")
                archive.extractall(path.with_suffix(""))
            return ComputerVisionService.validate_dataset(str(path.with_suffix("")), annotation_format)
        else:
            suffix = path.suffix.lower()
            if suffix in SUPPORTED_IMAGE_EXTENSIONS:
                image_files = [path]
            elif suffix in SUPPORTED_VIDEO_EXTENSIONS:
                video_files = [path]
            else:
                raise ValueError("Unsupported dataset format. Upload an image, video, folder, or ZIP archive.")

        warnings: list[str] = []
        if not image_files and not video_files:
            raise ValueError("Dataset contains no supported images or videos.")
        if annotation_format == "coco" and not any(file.name.lower() == "annotations.json" or file.suffix.lower() == ".json" for file in annotation_files):
            warnings.append("COCO annotation JSON was not detected.")
        if annotation_format == "yolo" and not any(file.suffix.lower() == ".txt" for file in annotation_files):
            warnings.append("YOLO annotation TXT files were not detected.")
        if annotation_format == "pascal_voc" and not any(file.suffix.lower() == ".xml" for file in annotation_files):
            warnings.append("Pascal VOC XML files were not detected.")

        return {
            "success": True,
            "dataset_path": str(path),
            "annotation_format": annotation_format,
            "image_count": len(image_files),
            "video_count": len(video_files),
            "annotation_count": len(annotation_files),
            "warnings": warnings,
            "valid": len(warnings) == 0,
        }

    @staticmethod
    def process_image(image_path: str, width: int = 224, height: int = 224, normalize: bool = True) -> dict:
        cv2 = _require("cv2", "image resizing and preprocessing")
        path = Path(image_path)
        if not path.is_file():
            raise FileNotFoundError("Image file was not found.")

        image = cv2.imread(str(path), cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("The image could not be decoded.")
        resized = cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA)
        if normalize:
            processed = resized.astype("float32") / 255.0
        else:
            processed = resized

        model_id = str(uuid.uuid4())
        output_dir = ARTIFACT_ROOT / model_id
        output_dir.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(output_dir / "processed.jpg"), resized)
        return {
            "success": True,
            "processing_id": model_id,
            "original_size": [int(image.shape[1]), int(image.shape[0])],
            "processed_size": [width, height],
            "normalized": normalize,
            "output_path": str(output_dir / "processed.jpg"),
            "pixel_min": float(processed.min()),
            "pixel_max": float(processed.max()),
        }

    @staticmethod
    def train(request: dict[str, Any]) -> dict:
        """Train a concrete CV backend.

        - image_classification: PyTorch CNN from class-folder or ZIP datasets
        - object_detection: Ultralytics YOLO from a YOLO data.yaml dataset
        """
        import torch
        from PIL import Image, ImageOps

        task = request["task"]
        architecture = request["architecture"].lower()
        dataset_path = Path(request["dataset_path"])
        if not dataset_path.exists():
            raise FileNotFoundError("CV dataset path was not found.")

        if dataset_path.suffix.lower() == ".zip":
            extract_dir = dataset_path.with_suffix("")
            extract_dir.mkdir(parents=True, exist_ok=True)
            import zipfile
            with zipfile.ZipFile(dataset_path) as archive:
                unsafe = [name for name in archive.namelist() if name.startswith("/") or ".." in Path(name).parts]
                if unsafe:
                    raise ValueError("ZIP dataset contains unsafe paths.")
                archive.extractall(extract_dir)
            dataset_path = extract_dir

        model_id = str(uuid.uuid4())
        model_dir = ARTIFACT_ROOT / model_id
        model_dir.mkdir(parents=True, exist_ok=True)

        if task == "image_classification":
            if architecture not in {"cnn", "resnet", "vgg", "mobilenet", "efficientnet", "vit"}:
                raise ValueError("Unsupported image classification architecture.")

            root = dataset_path
            if not root.is_dir():
                raise ValueError("Image classification expects a folder or ZIP containing class folders.")

            class_dirs = sorted([item for item in root.rglob("*") if item.is_dir() and any(child.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS for child in item.iterdir())])
            if len(class_dirs) < 1:
                raise ValueError("No class folders containing images were found.")

            samples: list[tuple[Path, int]] = []
            class_names = sorted({directory.name for directory in class_dirs})
            class_to_index = {name: index for index, name in enumerate(class_names)}
            for directory in class_dirs:
                label = class_to_index[directory.name]
                for file in directory.rglob("*"):
                    if file.is_file() and file.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS:
                        samples.append((file, label))

            if len(samples) < 10:
                raise ValueError("At least 10 labeled images are required.")
            if len(class_names) < 2:
                raise ValueError("Image classification requires at least two classes.")

            import random
            random.Random(42).shuffle(samples)
            split_index = max(1, int(len(samples) * request["train_split"]))
            split_index = min(split_index, len(samples) - 1)
            train_samples = samples[:split_index]
            test_samples = samples[split_index:]

            image_size = request["image_size"]

            class ImageDataset(torch.utils.data.Dataset):
                def __init__(self, items, augment=False):
                    self.items = items
                    self.augment = augment

                def __len__(self):
                    return len(self.items)

                def __getitem__(self, index):
                    file, label = self.items[index]
                    image = Image.open(file).convert("RGB")
                    image = ImageOps.fit(image, (image_size, image_size), method=Image.Resampling.BILINEAR)
                    if self.augment:
                        import torchvision.transforms.functional as TF
                        if random.random() > 0.5:
                            image = TF.hflip(image)
                    import numpy as np
                    array = np.asarray(image, dtype=np.float32) / 255.0
                    array = np.transpose(array, (2, 0, 1))
                    tensor = torch.from_numpy(array)
                    mean = torch.tensor([0.485, 0.456, 0.406]).view(3, 1, 1)
                    std = torch.tensor([0.229, 0.224, 0.225]).view(3, 1, 1)
                    tensor = (tensor - mean) / std
                    return tensor, torch.tensor(label, dtype=torch.long)

            train_dataset = ImageDataset(train_samples, request["augmentation"])
            test_dataset = ImageDataset(test_samples, False)
            train_loader = torch.utils.data.DataLoader(train_dataset, batch_size=request["batch_size"], shuffle=True)

            class CNN(torch.nn.Module):
                def __init__(self, number_of_classes):
                    super().__init__()
                    self.features = torch.nn.Sequential(
                        torch.nn.Conv2d(3, 32, 3, padding=1), torch.nn.ReLU(), torch.nn.MaxPool2d(2),
                        torch.nn.Conv2d(32, 64, 3, padding=1), torch.nn.ReLU(), torch.nn.MaxPool2d(2),
                        torch.nn.Conv2d(64, 128, 3, padding=1), torch.nn.ReLU(),
                        torch.nn.AdaptiveAvgPool2d((1, 1)),
                    )
                    self.classifier = torch.nn.Sequential(
                        torch.nn.Flatten(), torch.nn.Dropout(0.2), torch.nn.Linear(128, number_of_classes)
                    )

                def forward(self, inputs):
                    return self.classifier(self.features(inputs))

            torch.manual_seed(42)
            model = CNN(len(class_names))
            if request["optimizer"] == "sgd":
                optimizer = torch.optim.SGD(model.parameters(), lr=request["learning_rate"], momentum=0.9)
            elif request["optimizer"] == "adamw":
                optimizer = torch.optim.AdamW(model.parameters(), lr=request["learning_rate"])
            elif request["optimizer"] == "rmsprop":
                optimizer = torch.optim.RMSprop(model.parameters(), lr=request["learning_rate"])
            else:
                optimizer = torch.optim.Adam(model.parameters(), lr=request["learning_rate"])

            criterion = torch.nn.CrossEntropyLoss()
            history = {"train_loss": [], "validation_loss": [], "train_accuracy": [], "validation_accuracy": []}

            test_loader = torch.utils.data.DataLoader(test_dataset, batch_size=request["batch_size"])
            for epoch in range(request["epochs"]):
                model.train()
                losses = []
                correct = 0
                total = 0
                for inputs, labels in train_loader:
                    optimizer.zero_grad(set_to_none=True)
                    outputs = model(inputs)
                    loss = criterion(outputs, labels)
                    loss.backward()
                    optimizer.step()
                    losses.append(loss.item())
                    correct += int((outputs.argmax(dim=1) == labels).sum().item())
                    total += len(labels)

                model.eval()
                validation_losses = []
                validation_correct = 0
                validation_total = 0
                with torch.no_grad():
                    for inputs, labels in test_loader:
                        outputs = model(inputs)
                        validation_losses.append(float(criterion(outputs, labels).item()))
                        validation_correct += int((outputs.argmax(dim=1) == labels).sum().item())
                        validation_total += len(labels)

                history["train_loss"].append(float(sum(losses) / max(len(losses), 1)))
                history["validation_loss"].append(float(sum(validation_losses) / max(len(validation_losses), 1)))
                history["train_accuracy"].append(float(correct / max(total, 1)))
                history["validation_accuracy"].append(float(validation_correct / max(validation_total, 1)))

            torch.save(model.state_dict(), model_dir / "model.pt")
            metadata = {
                "model_id": model_id,
                "task": task,
                "architecture": architecture,
                "backbone": architecture,
                "class_names": class_names,
                "image_size": image_size,
            }
            (model_dir / "metadata.json").write_text(json.dumps(metadata), encoding="utf-8")

            return {
                "success": True,
                "model_id": model_id,
                "algorithm": architecture,
                "task": task,
                "total_images": len(samples),
                "training_images": len(train_samples),
                "testing_images": len(test_samples),
                "epochs_run": len(history["train_loss"]),
                "metrics": {
                    "accuracy": history["validation_accuracy"][-1] if history["validation_accuracy"] else 0.0,
                },
                "history": history,
                "class_names": class_names,
                "artifact": {"path": str(model_dir / "model.pt")},
            }

        if task == "object_detection" and architecture in {"yolo", "yolo_tracker"}:
            try:
                from ultralytics import YOLO
            except ImportError as exc:
                raise RuntimeError("Ultralytics YOLO is required for object detection.") from exc

            yaml_files = list(dataset_path.rglob("*.yaml")) + list(dataset_path.rglob("*.yml"))
            if not yaml_files:
                raise ValueError("YOLO training requires a data.yaml file in the uploaded dataset.")

            model = YOLO("yolov8n.pt")
            results = model.train(
                data=str(yaml_files[0]),
                epochs=request["epochs"],
                imgsz=request["image_size"],
                batch=request["batch_size"],
                lr0=request["learning_rate"],
                pretrained=request["pretrained"],
            )
            best_source = Path(results.save_dir) / "weights" / "best.pt"
            if not best_source.exists():
                raise RuntimeError("YOLO training completed but best.pt was not produced.")
            shutil.copy2(best_source, model_dir / "best.pt")

            metrics = {
                "map50": float(getattr(results, "metrics", {}).get("mAP50", 0.0)) if isinstance(getattr(results, "metrics", {}), dict) else 0.0,
            }
            (model_dir / "metadata.json").write_text(json.dumps({
                "model_id": model_id,
                "task": task,
                "architecture": architecture,
                "data_yaml": str(yaml_files[0]),
            }), encoding="utf-8")
            return {
                "success": True,
                "model_id": model_id,
                "algorithm": architecture,
                "task": task,
                "epochs_run": request["epochs"],
                "metrics": metrics,
                "artifact": {"path": str(model_dir / "best.pt")},
            }

        raise NotImplementedError(
            f"CV training backend '{architecture}' is not implemented for task '{task}'. Supported backends: cnn image classification and yolo object detection."
        )

    @staticmethod
    def predict(model_id: str, image_path: str) -> dict:
        import torch
        import cv2
        from PIL import Image, ImageOps

        path = Path(image_path)
        if not path.is_file():
            raise FileNotFoundError("Prediction image was not found.")

        model_dir = ARTIFACT_ROOT / model_id
        metadata_path = model_dir / "metadata.json"
        if not model_dir.exists() or not metadata_path.exists():
            raise FileNotFoundError("CV model artifact or metadata was not found.")

        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        task = metadata["task"]

        if task == "object_detection":
            try:
                from ultralytics import YOLO
            except ImportError as exc:
                raise RuntimeError("Ultralytics YOLO is required for object detection inference.") from exc
            model_path = model_dir / "best.pt"
            if not model_path.exists():
                raise FileNotFoundError("YOLO model weights were not found.")
            model = YOLO(str(model_path))
            results = model.predict(source=str(path), verbose=False)
            detections = []
            for result in results:
                names = result.names
                boxes = result.boxes
                if boxes is None:
                    continue
                for box in boxes:
                    xyxy = box.xyxy[0].detach().cpu().tolist()
                    confidence = float(box.conf[0].detach().cpu().item())
                    class_id = int(box.cls[0].detach().cpu().item())
                    detections.append({
                        "label": names.get(class_id, str(class_id)),
                        "confidence": confidence,
                        "box": [float(value) for value in xyxy],
                    })
            image = cv2.imread(str(path), cv2.IMREAD_COLOR)
            return {
                "success": True,
                "model_id": model_id,
                "task": task,
                "image_path": str(path),
                "image_size": [int(image.shape[1]), int(image.shape[0])] if image is not None else None,
                "detections": detections,
            }

        class_names = metadata["class_names"]
        image_size = metadata["image_size"]
        image = Image.open(path).convert("RGB")
        image = ImageOps.fit(image, (image_size, image_size), method=Image.Resampling.BILINEAR)
        import numpy as np
        array = np.asarray(image, dtype=np.float32) / 255.0
        array = np.transpose(array, (2, 0, 1))
        tensor = torch.from_numpy(array).unsqueeze(0)
        mean = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
        std = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)
        tensor = (tensor - mean) / std

        class CNN(torch.nn.Module):
            def __init__(self, number_of_classes):
                super().__init__()
                self.features = torch.nn.Sequential(
                    torch.nn.Conv2d(3, 32, 3, padding=1), torch.nn.ReLU(), torch.nn.MaxPool2d(2),
                    torch.nn.Conv2d(32, 64, 3, padding=1), torch.nn.ReLU(), torch.nn.MaxPool2d(2),
                    torch.nn.Conv2d(64, 128, 3, padding=1), torch.nn.ReLU(),
                    torch.nn.AdaptiveAvgPool2d((1, 1)),
                )
                self.classifier = torch.nn.Sequential(torch.nn.Flatten(), torch.nn.Dropout(0.2), torch.nn.Linear(128, number_of_classes))

            def forward(self, inputs):
                return self.classifier(self.features(inputs))

        model = CNN(len(class_names))
        model.load_state_dict(torch.load(model_dir / "model.pt", map_location="cpu", weights_only=True))
        model.eval()
        with torch.no_grad():
            probabilities = torch.softmax(model(tensor), dim=1)[0]
            class_id = int(probabilities.argmax().item())
            confidence = float(probabilities[class_id].item())

        decoded = cv2.imread(str(path), cv2.IMREAD_COLOR)
        return {
            "success": True,
            "model_id": model_id,
            "task": task,
            "image_path": str(path),
            "image_size": [int(decoded.shape[1]), int(decoded.shape[0])] if decoded is not None else None,
            "prediction": class_names[class_id],
            "confidence": confidence,
            "detections": [],
        }

    @staticmethod
    def batch_predict(model_id: str, image_paths: list[str]) -> dict:
        results = [ComputerVisionService.predict(model_id, image_path) for image_path in image_paths]
        return {"success": True, "model_id": model_id, "results": results}
