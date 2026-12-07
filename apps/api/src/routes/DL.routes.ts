import { parse } from "csv-parse";
import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

import { pool } from "../config/postragesql.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import { authenticateToken } from "../middleware/auth.middleware.ts";
import { requireOrganizationMembership } from "../middleware/organization.middleware.ts";
import { requireOrganizationRole } from "../middleware/rbac.middleware.ts";
import {
  getDeepLearningAlgorithms,
  predictDeepLearningModel,
  retrainDeepLearningModel,
  trainDeepLearningModel,
} from "../services/DL.Service.ts";
import {
  createModelRecord,
  createModelVersionRecord,
  createTrainingJob,
  getModelForOrganization,
  updateTrainingJobStatus,
} from "../services/mlJob.service.ts";

const router = Router({ mergeParams: true });
const uuid = z.string().uuid();
const trainingSchema = z.object({
  datasetId: z.string().uuid(),
  targetColumn: z.string().trim().min(1).max(255).optional(),
  task: z.enum([
    "classification",
    "regression",
    "sequence_prediction",
    "representation_learning",
    "text_classification",
  ]),
  architecture: z.enum([
    "ann_classifier",
    "ann_regressor",
    "autoencoder",
    "cnn_classifier",
    "conv_autoencoder",
    "rnn",
    "lstm",
    "gru",
    "text_classifier",
    "transformer_encoder",
  ]),
  epochs: z.number().int().min(1).max(300).default(30),
  batchSize: z.number().int().min(1).max(1024).default(32),
  learningRate: z.number().positive().max(0.1).default(0.001),
  testSize: z.number().min(0.1).max(0.4).default(0.2),
  hiddenSizes: z
    .array(z.number().int().positive().max(4096))
    .max(10)
    .default([128, 64]),
  dropout: z.number().min(0).max(0.8).default(0.2),
  activation: z
    .enum(["relu", "tanh", "gelu", "sigmoid", "softmax"])
    .default("relu"),
  optimizer: z.enum(["adam", "sgd", "adamw", "rmsprop"]).default("adam"),
  earlyStopping: z.boolean().default(true),
  patience: z.number().int().min(1).max(50).default(5),
  regularization: z.number().min(0).max(1).default(0),
  sequenceLength: z.number().int().min(2).max(365).default(7),
  sourceModelId: z.string().uuid().optional(),
});

router.use(authenticateToken);
router.use(requireOrganizationMembership);

router.get("/algorithms", async (_req, res) => {
  try {
    res.status(200).json(await getDeepLearningAlgorithms());
  } catch (error) {
    res
      .status(502)
      .json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unable to load DL algorithms.",
      });
  }
});

async function loadRows(filePath: string): Promise<Record<string, unknown>[]> {
  const parser = fs
    .createReadStream(filePath)
    .pipe(
      parse({
        bom: true,
        columns: true,
        skip_empty_lines: true,
        relax_column_count: false,
      }),
    );
  const rows: Record<string, unknown>[] = [];
  for await (const record of parser)
    rows.push(record as Record<string, unknown>);
  return rows;
}

router.post(
  "/train",
  requireOrganizationRole("owner", "admin", "analyst"),
  async (req, res) => {
    try {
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

      const parsed = trainingSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({
            success: false,
            message: "Invalid Deep Learning configuration.",
            errors: parsed.error.issues,
          });
        return;
      }

      const datasetResult = await pool.query<{
        id: string;
        name: string;
        storage_key: string;
        status: string;
      }>(
        `SELECT id, name, storage_key, status FROM public.datasets
       WHERE id = $1 AND organization_id = $2 AND status <> 'deleted' LIMIT 1`,
        [parsed.data.datasetId, organizationId],
      );
      const dataset = datasetResult.rows[0];
      if (!dataset) {
        res
          .status(404)
          .json({
            success: false,
            message: "Dataset not found in this organization.",
          });
        return;
      }
      if (dataset.status !== "ready") {
        res
          .status(409)
          .json({
            success: false,
            message: "Dataset must be ready before training.",
          });
        return;
      }

      const filePath = path.resolve(
        process.cwd(),
        "uploads",
        "datasets",
        path.basename(dataset.storage_key),
      );
      if (!fs.existsSync(filePath)) {
        res
          .status(404)
          .json({ success: false, message: "Dataset file was not found." });
        return;
      }
      const rows = await loadRows(filePath);
      if (rows.length < 10) {
        res
          .status(400)
          .json({
            success: false,
            message:
              "At least 10 rows are required for Deep Learning training.",
          });
        return;
      }

      let sourceModel = null;
      if (parsed.data.sourceModelId) {
        sourceModel = await getModelForOrganization(
          organizationId,
          parsed.data.sourceModelId,
        );
        if (!sourceModel || sourceModel.status !== "ready") {
          res
            .status(404)
            .json({
              success: false,
              message: "Source model not found or is not ready.",
            });
          return;
        }
      }

      const job = await createTrainingJob({
        organizationId,
        datasetId: dataset.id,
        userId,
        task: parsed.data.task,
        targetColumn: parsed.data.targetColumn,
        testSize: parsed.data.testSize,
        algorithm: parsed.data.architecture,
      });

      void (async () => {
        const startedAt = new Date();
        try {
          await updateTrainingJobStatus(organizationId, job.id, "running", {
            resultSummary: {
              dataset_id: dataset.id,
              architecture: parsed.data.architecture,
              task: parsed.data.task,
            },
            startedAt,
          });
          const result = await (parsed.data.sourceModelId
            ? retrainDeepLearningModel({
                rows,
                target_column: parsed.data.targetColumn,
                task: parsed.data.task,
                architecture: parsed.data.architecture,
                epochs: parsed.data.epochs,
                batch_size: parsed.data.batchSize,
                learning_rate: parsed.data.learningRate,
                test_size: parsed.data.testSize,
                hidden_sizes: parsed.data.hiddenSizes,
                dropout: parsed.data.dropout,
                activation: parsed.data.activation,
                optimizer: parsed.data.optimizer,
                early_stopping: parsed.data.earlyStopping,
                patience: parsed.data.patience,
                regularization: parsed.data.regularization,
                sequence_length: parsed.data.sequenceLength,
                source_model_id: parsed.data.sourceModelId,
              })
            : trainDeepLearningModel({
                rows,
                target_column: parsed.data.targetColumn,
                task: parsed.data.task,
                architecture: parsed.data.architecture,
                epochs: parsed.data.epochs,
                batch_size: parsed.data.batchSize,
                learning_rate: parsed.data.learningRate,
                test_size: parsed.data.testSize,
                hidden_sizes: parsed.data.hiddenSizes,
                dropout: parsed.data.dropout,
                activation: parsed.data.activation,
                optimizer: parsed.data.optimizer,
                early_stopping: parsed.data.earlyStopping,
                patience: parsed.data.patience,
                regularization: parsed.data.regularization,
                sequence_length: parsed.data.sequenceLength,
              }));

          if (!result?.model_id || typeof result.model_id !== "string")
            throw new Error(
              "Python Deep Learning service did not return a valid model ID.",
            );
          const modelInput = {
            organizationId,
            analysisJobId: job.id,
            name: `${dataset.name} ${parsed.data.architecture}`,
            algorithm: parsed.data.architecture,
            taskType: parsed.data.task,
            metrics: (result.metrics ?? {}) as Record<string, number>,
            artifactKey: result.model_id,
          };
          const model = sourceModel
            ? await createModelVersionRecord({
                ...modelInput,
                sourceModelId: sourceModel.id,
              })
            : await createModelRecord(modelInput);

          await updateTrainingJobStatus(organizationId, job.id, "completed", {
            resultSummary: {
              ...result,
              model_record_id: model.id,
              model_family_id: model.model_family_id,
              model_version: model.version,
            },
            finishedAt: new Date(),
          });
        } catch (error) {
          await updateTrainingJobStatus(organizationId, job.id, "failed", {
            resultSummary: {},
            errorMessage:
              error instanceof Error
                ? error.message
                : "Deep Learning training failed.",
            finishedAt: new Date(),
          });
        }
      })();

      res
        .status(202)
        .json({
          success: true,
          message: "Deep Learning training started.",
          data: { jobId: job.id, status: "queued" },
        });
    } catch (error) {
      res
        .status(500)
        .json({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Unable to start Deep Learning training.",
        });
    }
  },
);

router.post(
  "/predict",
  requireOrganizationRole("owner", "admin", "analyst"),
  async (req, res) => {
    const organizationId = req.params.organizationId;
    const schema = z.object({
      modelId: z.string().uuid(),
      inputData: z.record(z.string(), z.unknown()),
    });
    const parsed = schema.safeParse(req.body);
    if (
      typeof organizationId !== "string" ||
      !uuid.safeParse(organizationId).success ||
      !parsed.success
    ) {
      res
        .status(400)
        .json({ success: false, message: "Invalid prediction request." });
      return;
    }
    const model = await getModelForOrganization(
      organizationId,
      parsed.data.modelId,
    );
    if (!model || model.status !== "ready") {
      res
        .status(404)
        .json({
          success: false,
          message: "Deep Learning model not found or not ready.",
        });
      return;
    }
    try {
      res
        .status(200)
        .json(
          await predictDeepLearningModel(
            model.artifact_key,
            parsed.data.inputData,
          ),
        );
    } catch (error) {
      res
        .status(502)
        .json({
          success: false,
          message:
            error instanceof Error ? error.message : "Prediction failed.",
        });
    }
  },
);

export default router;
