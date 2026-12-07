"""Canonical registry for modular Deep Learning architectures."""

DEEP_LEARNING_REGISTRY = {
    "tabular": {
        "ann_classifier": {"name": "ANN Classifier", "task": "classification", "implemented": True},
        "ann_regressor": {"name": "ANN Regressor", "task": "regression", "implemented": True},
        "autoencoder": {"name": "Dense Autoencoder", "task": "representation_learning", "implemented": True},
    },
    "computer_vision": {
        "cnn_classifier": {"name": "Convolutional Neural Network", "task": "image_classification", "implemented": True},
        "conv_autoencoder": {"name": "Convolutional Autoencoder", "task": "image_reconstruction", "implemented": True},
    },
    "sequence": {
        "rnn": {"name": "Recurrent Neural Network", "task": "sequence_prediction", "implemented": True},
        "lstm": {"name": "Long Short-Term Memory", "task": "sequence_prediction", "implemented": True},
        "gru": {"name": "Gated Recurrent Unit", "task": "sequence_prediction", "implemented": True},
    },
    "text": {
        "text_classifier": {"name": "Neural Text Classifier", "task": "text_classification", "implemented": True},
        "transformer_encoder": {"name": "Transformer Encoder", "task": "text_classification", "implemented": True},
    },
}


def get_deep_learning_algorithms() -> dict:
    return DEEP_LEARNING_REGISTRY
