import { Router } from "express";
import { callPythonNLP } from "../services/NLP.Service.ts";

const router = Router();

const analyze =
  (operation: string) => async (req: { body: object }, res: any) => {
    try {
      const result = await callPythonNLP(`/nlp/${operation}`, req.body);
      return res.status(200).json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : `NLP ${operation} failed.`;
      return res.status(502).json({ success: false, message });
    }
  };

router.post("/preprocess", analyze("preprocess") as any);
router.post("/sentiment", analyze("sentiment") as any);
router.post("/batch-sentiment", analyze("batch-sentiment") as any);
router.post("/language", analyze("language") as any);
router.post("/entities", analyze("entities") as any);
router.post("/keywords", analyze("keywords") as any);
router.post("/summarize", analyze("summarize") as any);
router.post("/similarity", analyze("similarity") as any);
router.post("/classify", analyze("classify") as any);

export default router;
