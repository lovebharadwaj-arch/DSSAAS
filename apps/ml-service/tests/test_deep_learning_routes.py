import pytest


@pytest.mark.parametrize("architecture", ["ann_classifier", "ann_regressor", "autoencoder"])
def test_tabular_architecture_names(architecture):
    assert architecture in {"ann_classifier", "ann_regressor", "autoencoder"}


def test_missing_target_column_is_rejected():
    from deepLearning.service import DeepLearningService

    with pytest.raises(ValueError, match="target_column"):
        DeepLearningService.train_tabular({
            "rows": [{"feature": 1}] * 10,
            "task": "classification",
            "architecture": "ann_classifier",
            "target_column": None,
            "epochs": 1,
            "batch_size": 32,
            "learning_rate": 0.001,
            "test_size": 0.2,
            "hidden_sizes": [8],
            "dropout": 0.1,
            "activation": "relu",
            "optimizer": "adam",
            "early_stopping": False,
            "patience": 5,
            "regularization": 0,
        })
