import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { z } from "zod";

import { pool } from "../config/postragesql.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import { authenticateToken } from "../middleware/auth.middleware.ts";
import {
  uploadCVFiles,
  uploadCVImage,
} from "../middleware/cvUpload.middleware.ts";
import { requireOrganizationMembership } from "../middleware/organization.middleware.ts";
import { requireOrganizationRole } from "../middleware/rbac.middleware.ts";
import {
  batchPredictCVModel,
  getCVAlgorithms,
  predictCVModel,
  processCVImage,
  trainCVModel,
  validateCVDataset,
} from "../services/CV.Service.ts";
import {
  createModelRecord,
  createTrainingJob,
  getModelForOrganization,
  updateTrainingJobStatus,
} from "../services/mlJob.service.ts";

const router = Router({ mergeParams: true });
const uuid = z.string().uuid();

router.use(authenticateToken);
router.use(requireOrganizationMembership);

router.get("/algorithms", async (_req, res) => {
  try {
    res.status(200).json(await getCVAlgorithms());
  } catch (error) {
    res
      .status(502)
      .json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unable to load CV algorithms.",
      });
  }
});

function multerError(res: any, error: unknown): void {
  if (error instanceof multer.MulterError) {
    res
      .status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
      .json({
        success: false,
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "CV file exceeds the 250 MB limit."
            : "Invalid CV upload.",
      });
    return;
  }
  res
    .status(400)
    .json({
      success: false,
      message: error instanceof Error ? error.message : "CV upload failed.",
    });
}

router.post(
  "/datasets/upload",
  requireOrganizationRole("owner", "admin", "analyst"),
  (req, res, next) => {
    uploadCVFiles(req, res, (error: unknown) => {
      if (error) {
        multerError(res, error);
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const organizationId = req.params.organizationId;
    const userId = (req as AuthenticatedRequest).user?.id;
    if (
      typeof organizationId !== "string" ||
      !uuid.safeParse(organizationId).success ||
      !userId
    ) {
      res
        .status(400)
        .json({
          success: false,
          message: "Invalid organization or authentication.",
        });
      return;
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res
        .status(400)
        .json({
          success: false,
          message: "Upload at least one image, video, or ZIP dataset.",
        });
      return;
    }

    try {
      const datasetName = z
        .string()
        .trim()
        .min(1)
        .max(255)
        .safeParse(req.body?.name);
      const name = datasetName.success
        ? datasetName.data
        : path.parse(files[0].originalname).name;
      const annotationFormat = z
        .enum(["none", "coco", "yolo", "pascal_voc"])
        .safeParse(req.body?.annotationFormat);
      const format = annotationFormat.success ? annotationFormat.data : "none";
      const primary = files[0];

      const validation = await validateCVDataset(primary.path, format);
      const bytes = files.reduce((total, file) => total + file.size, 0);

      const result = await pool.query(
        `INSERT INTO public.datasets
       (organization_id, created_by, name, original_filename, mime_type, file_size_bytes, storage_key, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'ready')
       RETURNING id, organization_id, name, original_filename, file_size_bytes, status, created_at`,
        [
          organizationId,
          userId,
          name,
          primary.originalname,
          primary.mimetype,
          bytes,
          `local/computer-vision/${path.basename(primary.path)}`,
        ],
      );
      const dataset = result.rows[0];

      await pool.query(
        `INSERT INTO public.dataset_versions
       (organization_id, dataset_id, version_number, storage_key, file_size_bytes, schema_snapshot, created_by)
       VALUES ($1,$2,1,$3,$4,$5::jsonb,$6)`,
        [
          organizationId,
          dataset.id,
          `local/computer-vision/${path.basename(primary.path)}`,
          bytes,
          JSON.stringify({
            cvValidation: validation,
            uploadedFiles: files.map((file) => file.originalname),
            annotationFormat: format,
          }),
          userId,
        ],
      );

      res
        .status(201)
        .json({
          success: true,
          message: "Computer Vision dataset uploaded.",
          data: { dataset, validation },
        });
    } catch (error) {
      res
        .status(400)
        .json({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Unable to create CV dataset.",
        });
    }
  },
);

router.post(
  "/process-image",
  requireOrganizationRole("owner", "admin", "analyst"),
  (req, res, next) => {
    uploadCVImage(req, res, (error: unknown) => {
      if (error) {
        multerError(res, error);
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const file = req.file;
    if (!file) {
      res
        .status(400)
        .json({
          success: false,
          message: "Upload an image using the file field.",
        });
      return;
    }
    const width = z.coerce
      .number()
      .int()
      .min(32)
      .max(4096)
      .safeParse(req.body?.width ?? 224);
    const height = z.coerce
      .number()
      .int()
      .min(32)
      .max(4096)
      .safeParse(req.body?.height ?? 224);
    const normalize = String(req.body?.normalize ?? "true") !== "false";
    if (!width.success || !height.success) {
      res
        .status(400)
        .json({ success: false, message: "Invalid processing dimensions." });
      return;
    }
    try {
      res
        .status(200)
        .json(
          await processCVImage(file.path, width.data, height.data, normalize),
        );
    } catch (error) {
      res
        .status(502)
        .json({
          success: false,
          message:
            error instanceof Error ? error.message : "Image processing failed.",
        });
    }
  },
);

router.post(
  "/train",
  requireOrganizationRole("owner", "admin", "analyst"),
  async (req, res) => {
    const organizationId = req.params.organizationId;
    const userId = (req as AuthenticatedRequest).user?.id;
    const schema = z.object({
      datasetId: z.string().uuid(),
      task: z.enum([
        "image_classification",
        "object_detection",
        "segmentation",
        "ocr",
        "video_analysis",
      ]),
      architecture: z.string().trim().min(1).max(100),
      pretrained: z.boolean().default(true),
      epochs: z.number().int().min(1).max(300).default(30),
      batchSize: z.number().int().min(1).max(512).default(16),
      learningRate: z.number().positive().max(0.1).default(0.001),
      imageSize: z.number().int().min(32).max(4096).default(224),
      optimizer: z.enum(["adam", "adamw", "sgd", "rmsprop"]).default("adam"),
      trainSplit: z.number().min(0.5).max(0.95).default(0.8),
      augmentation: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (
      typeof organizationId !== "string" ||
      !uuid.safeParse(organizationId).success ||
      !userId ||
      !parsed.success
    ) {
      res
        .status(400)
        .json({ success: false, message: "Invalid CV training request." });
      return;
    }

    const dataset = await pool.query<{
      id: string;
      name: string;
      storage_key: string;
      status: string;
    }>(
      `SELECT id, name, storage_key, status FROM public.datasets WHERE id=$1 AND organization_id=$2 AND status<> 'deleted' LIMIT 1`,
      [parsed.data.datasetId, organizationId],
    );
    if (!dataset.rows[0]) {
      res
        .status(404)
        .json({
          success: false,
          message: "CV dataset not found in this organization.",
        });
      return;
    }

    const datasetPath = path.resolve(
      process.cwd(),
      "uploads",
      "computer-vision",
      path.basename(dataset.rows[0].storage_key),
    );
    const job = await createTrainingJob({
      organizationId,
      datasetId: dataset.rows[0].id,
      userId,
      task: "classification",
      targetColumn: "cv_task",
      testSize: 1 - parsed.data.trainSplit,
      algorithm: parsed.data.architecture,
    });

    void (async () => {
      try {
        await updateTrainingJobStatus(organizationId, job.id, "running", {
          startedAt: new Date(),
          resultSummary: {
            architecture: parsed.data.architecture,
            task: parsed.data.task,
          },
        });
        const result = await trainCVModel({
          dataset_path: datasetPath,
          task: parsed.data.task,
          architecture: parsed.data.architecture,
          pretrained: parsed.data.pretrained,
          epochs: parsed.data.epochs,
          batch_size: parsed.data.batchSize,
          learning_rate: parsed.data.learningRate,
          image_size: parsed.data.imageSize,
          optimizer: parsed.data.optimizer,
          train_split: parsed.data.trainSplit,
          augmentation: parsed.data.augmentation,
        });
        if (!result?.model_id || typeof result.model_id !== "string") {
          throw new Error("Python Computer Vision service did not return a valid model ID.");
        }
        const model = await createModelRecord({
          organizationId,
          analysisJobId: job.id,
          name: `${dataset.rows[0].name} ${parsed.data.architecture}`,
          algorithm: parsed.data.architecture,
          taskType: parsed.data.task,
          metrics: (result.metrics ?? {}) as Record<string, number>,
          artifactKey: result.model_id,
        });
        const resultSummary = {
          ...result,
          model_record_id: model.id,
          model_family_id: model.model_family_id,
          model_version: model.version,
        };
        await pool.query(
          `UPDATE public.analysis_jobs SET result_summary=$1::jsonb WHERE id=$2 AND organization_id=$3`,
          [JSON.stringify(resultSummary), job.id, organizationId],
        );
        await updateTrainingJobStatus(organizationId, job.id, "completed", {
          finishedAt: new Date(),
          resultSummary,
        });
      } catch (error) {
        await updateTrainingJobStatus(organizationId, job.id, "failed", {
          finishedAt: new Date(),
          errorMessage:
            error instanceof Error ? error.message : "CV training failed.",
        });
      }
    })();

    res
      .status(202)
      .json({
        success: true,
        message: "Computer Vision training started.",
        data: { jobId: job.id, status: "queued" },
      });
  },
);

router.post(
  "/predict",
  requireOrganizationRole("owner", "admin", "analyst"),
  (req, res, next) => {
    uploadCVImage(req, res, (error: unknown) => {
      if (error) {
        multerError(res, error);
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const organizationId = req.params.organizationId;
    const modelId = req.body?.modelId;
    const file = req.file;
    if (
      typeof organizationId !== "string" ||
      !uuid.safeParse(organizationId).success ||
      typeof modelId !== "string" ||
      !uuid.safeParse(modelId).success ||
      !file
    ) {
      res
        .status(400)
        .json({
          success: false,
          message: "Invalid model, organization, or image.",
        });
      return;
    }
    const model = await getModelForOrganization(organizationId, modelId);
    if (!model || model.status !== "ready") {
      res
        .status(404)
        .json({ success: false, message: "CV model not found or not ready." });
      return;
    }
    try {
      res.status(200).json(await predictCVModel(model.artifact_key, file.path));
    } catch (error) {
      res
        .status(502)
        .json({
          success: false,
          message:
            error instanceof Error ? error.message : "CV prediction failed.",
        });
    }
  },
);

router.post(
  "/predict/batch",
  requireOrganizationRole("owner", "admin", "analyst"),
  (req, res, next) => {
    uploadCVFiles(req, res, (error: unknown) => {
      if (error) {
        multerError(res, error);
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const organizationId = req.params.organizationId;
    const modelId = req.body?.modelId;
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (
      typeof organizationId !== "string" ||
      !uuid.safeParse(organizationId).success ||
      typeof modelId !== "string" ||
      !uuid.safeParse(modelId).success ||
      files.length === 0
    ) {
      res
        .status(400)
        .json({
          success: false,
          message: "Invalid model, organization, or images.",
        });
      return;
    }
    const model = await getModelForOrganization(organizationId, modelId);
    if (!model || model.status !== "ready") {
      res
        .status(404)
        .json({ success: false, message: "CV model not found or not ready." });
      return;
    }
    try {
      res.status(200).json(
        await batchPredictCVModel(
          model.artifact_key,
          files.map((file) => file.path),
        ),
      );
    } catch (error) {
      res
        .status(502)
        .json({
          success: false,
          message:
            error instanceof Error ? error.message : "Batch prediction failed.",
        });
    }
  },
);

export default router;
