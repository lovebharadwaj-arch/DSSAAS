"""Computer Vision model and task registry."""

CV_ALGORITHMS = {
    "image_classification": {
        "cnn": {"name": "Custom CNN", "status": "available"},
        "resnet": {"name": "ResNet (transfer learning)", "status": "optional"},
        "vgg": {"name": "VGG", "status": "optional"},
        "mobilenet": {"name": "MobileNet", "status": "optional"},
        "efficientnet": {"name": "EfficientNet", "status": "optional"},
        "vit": {"name": "Vision Transformer", "status": "optional"},
    },
    "object_detection": {
        "yolo": {"name": "YOLO", "status": "available"},
        "rcnn": {"name": "Mask R-CNN", "status": "optional"},
    },
    "segmentation": {
        "unet": {"name": "U-Net", "status": "optional"},
        "mask_rcnn": {"name": "Mask R-CNN", "status": "optional"},
    },
    "ocr": {
        "tesseract": {"name": "Tesseract OCR", "status": "optional"},
    },
    "video": {
        "opencv_tracker": {"name": "OpenCV Object Tracking", "status": "optional"},
        "yolo_tracker": {"name": "YOLO Tracking", "status": "optional"},
    },
}


def get_cv_algorithms() -> dict:
    return CV_ALGORITHMS
