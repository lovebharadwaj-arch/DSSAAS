import multer from "multer";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const uploadDirectory = path.join(process.cwd(), "uploads", "computer-vision");
fs.mkdirSync(uploadDirectory, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDirectory),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${randomUUID()}${extension}`);
  },
});

const allowedExtensions = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".bmp",
  ".tiff",
  ".webp",
  ".mp4",
  ".avi",
  ".mov",
  ".mkv",
  ".webm",
  ".zip",
]);

const upload = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024, files: 20 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.has(extension)) {
      callback(new Error("Unsupported Computer Vision file type."));
      return;
    }
    callback(null, true);
  },
});

export const uploadCVFiles = upload.array("files", 20);
export const uploadCVImage = upload.single("file");
