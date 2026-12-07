from pathlib import Path

import pytest


def test_registry_contains_core_cv_tasks():
    from computerVision.registry import get_cv_algorithms

    algorithms = get_cv_algorithms()
    assert "image_classification" in algorithms
    assert "object_detection" in algorithms
    assert "segmentation" in algorithms
    assert "ocr" in algorithms


def test_dataset_validation_rejects_missing_path(tmp_path: Path):
    from computerVision.service import ComputerVisionService

    with pytest.raises(FileNotFoundError):
        ComputerVisionService.validate_dataset(str(tmp_path / "missing"), "none")


def test_dataset_validation_rejects_directory_without_media(tmp_path: Path):
    from computerVision.service import ComputerVisionService

    with pytest.raises(ValueError, match="no supported"):
        ComputerVisionService.validate_dataset(str(tmp_path), "none")
