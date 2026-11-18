"""Response-generation service for the DSSAAS chatbot."""

from chatbot.schemas import ChatContext, ChatMessage


class ChatbotService:
    """Generate workflow guidance from a chat message and workspace context."""

    @staticmethod
    def answer(
        message: str,
        context: ChatContext | None = None,
        history: list[ChatMessage] | None = None,
    ) -> tuple[str, list[str]]:
        text = message.lower().strip()
        task = context.task if context and context.task else "AI workflow"
        dataset = (
            context.dataset_name
            if context and context.dataset_name
            else "the selected dataset"
        )

        recent_assistant_messages = [
            item.content.lower()
            for item in (history or [])
            if item.role == "assistant"
        ][-3:]

        if any(word in text for word in ("missing", "null", "clean", "quality", "duplicate")):
            return (
                f"Start with a data-quality review for {dataset}: inspect missing values and duplicates, profile each column's type, and use the CSV Corrector or Data Cleaning workspace before training. Keep an action log so transformations remain reproducible.",
                ["Check missing values", "Open Data Cleaning", "Explain schema risks"],
            )

        if any(word in text for word in ("train", "model", "classification", "regression", "algorithm")):
            return (
                f"For {task}, begin with the ML workspace: select {dataset}, choose a meaningful target column, preserve a test split, train a baseline, and compare validation metrics before changing algorithms. Avoid leaking target-derived columns into features.",
                ["Recommend a target", "Explain model validation", "Suggest next metrics"],
            )

        if any(word in text for word in ("cluster", "group", "segment", "anomal")):
            return (
                f"For {dataset}, consider an unsupervised workflow only after numeric feature selection and scaling. Clustering can reveal segments; anomaly detection can flag unusual records. Review cluster sizes or anomaly counts before interpreting results.",
                ["Choose cluster settings", "Explain silhouette score", "Review anomaly risks"],
            )

        if any(word in text for word in ("why", "insight", "result", "metric", "compare")):
            return (
                f"Interpret results by comparing them with a baseline and a validation split. For {task}, report both the metric values and their limitations: sample size, class balance, missing data, and whether the data represents the production scenario.",
                ["Create an insight summary", "Explain this metric", "Suggest follow-up analysis"],
            )

        if any(word in text for word in ("hello", "hi", "hey", "help")):
            return (
                f"Hello! I can help you plan a {task}, prepare {dataset}, choose a validation strategy, and interpret results. Ask a question or use a suggestion below.",
                ["Which task should I use?", "How do I clean this dataset?", "How should I validate a model?"],
            )

        if recent_assistant_messages:
            follow_up = " Use the earlier assistant guidance when you refine the plan."
        else:
            follow_up = ""

        return (
            f"I can help plan this {task}.{follow_up} To give a useful recommendation for {dataset}, clarify the target outcome, available features, and whether the goal is prediction, grouping, anomaly detection, or insight discovery.",
            ["Describe my prediction goal", "Assess dataset readiness", "Build a workflow plan"],
        )
