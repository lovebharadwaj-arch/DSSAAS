import re
from collections import Counter

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics.pairwise import cosine_similarity


class NLPService:
    POSITIVE = {"good", "great", "excellent", "love", "happy", "best", "amazing", "positive", "wonderful", "fast", "helpful", "recommend"}
    NEGATIVE = {"bad", "worst", "hate", "poor", "terrible", "angry", "slow", "broken", "negative", "awful", "disappointed", "problem"}

    @staticmethod
    def preprocess(text: str) -> dict:
        cleaned = re.sub(r"https?://\S+|www\.\S+", " ", text)
        cleaned = re.sub(r"[^\w\s'-]", " ", cleaned, flags=re.UNICODE)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        lower = cleaned.lower()
        tokens = re.findall(r"[\w'-]+", lower, flags=re.UNICODE)
        stop_words = {"a", "an", "the", "and", "or", "but", "is", "are", "was", "were", "of", "to", "for", "in", "on", "with", "it", "this", "that", "as", "at", "by", "from", "be", "have", "has", "had"}
        filtered = [token for token in tokens if token not in stop_words]
        return {"cleaned_text": cleaned, "lowercase_text": lower, "tokens": tokens, "tokens_without_stop_words": filtered}

    @staticmethod
    def sentiment(text: str) -> dict:
        tokens = set(re.findall(r"[a-z]+", text.lower()))
        positive = tokens & NLPService.POSITIVE
        negative = tokens & NLPService.NEGATIVE
        score = len(positive) - len(negative)
        if score > 0:
            label = "positive"
        elif score < 0:
            label = "negative"
        else:
            label = "neutral"
        confidence = abs(score) / max(len(tokens), 1)
        return {"label": label, "score": round(score, 3), "confidence": round(min(1.0, confidence), 3), "positive_terms": sorted(positive), "negative_terms": sorted(negative)}

    @staticmethod
    def language(text: str) -> dict:
        lower = text.lower()
        profiles = {
            "english": set("the and is in of to for with have that this are was were from on by as not".split()),
            "spanish": set("el la los las y de en que un una para con es por como".split()),
            "french": set("le la les et de des en que un une pour avec est dans".split()),
            "german": set("der die das und ist in den von zu mit nicht ein eine".split()),
        }
        tokens = set(re.findall(r"[a-z]+", lower))
        matches = {name: len(tokens & profile) for name, profile in profiles.items()}
        language = max(matches, key=matches.get)
        total = sum(matches.values())
        return {"language": language, "confidence": round(matches[language] / max(total, 1), 3), "matches": matches}

    @staticmethod
    def entities(text: str) -> dict:
        emails = list(dict.fromkeys(re.findall(r"\b[\w.-]+@[\w.-]+\.[A-Za-z]{2,}\b", text)))
        urls = list(dict.fromkeys(re.findall(r"https?://[^\s]+", text)))
        phones = list(dict.fromkeys(re.findall(r"(?:\+?\d{1,3}[ -]?)?(?:\(?\d{2,4}\)?[ -]?){2,3}\d{3,4}", text)))
        dates = list(dict.fromkeys(re.findall(r"\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}/\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4})\b", text, re.I)))
        people = list(dict.fromkeys(re.findall(r"\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}\b", text)))
        return {"emails": emails, "urls": urls, "phone_numbers": phones, "dates": dates, "possible_names": people}

    @staticmethod
    def keywords(text: str, limit: int = 10) -> dict:
        pre = NLPService.preprocess(text)
        counts = Counter(pre["tokens_without_stop_words"])
        items = [{"keyword": word, "score": count / max(len(pre["tokens_without_stop_words"]), 1)} for word, count in counts.most_common(limit)]
        return {"keywords": items}

    @staticmethod
    def summarize(text: str, sentence_count: int = 3) -> dict:
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if len(s.strip()) > 10]
        if not sentences:
            return {"summary": text.strip(), "selected_sentences": 1}
        if len(sentences) <= sentence_count:
            return {"summary": " ".join(sentences), "selected_sentences": len(sentences)}
        vectorizer = TfidfVectorizer(stop_words="english")
        matrix = vectorizer.fit_transform(sentences)
        scores = matrix.sum(axis=1).A1
        ranked = sorted(range(len(sentences)), key=lambda i: scores[i], reverse=True)
        selected = set(ranked[:sentence_count])
        summary = " ".join(sentence for i, sentence in enumerate(sentences) if i in selected)
        return {"summary": summary, "selected_sentences": len(selected)}

    @staticmethod
    def similarity(text_a: str, text_b: str) -> dict:
        vectorizer = TfidfVectorizer(stop_words="english")
        matrix = vectorizer.fit_transform([text_a, text_b])
        score = float(cosine_similarity(matrix[0], matrix[1])[0][0])
        if score >= 0.75:
            level = "very similar"
        elif score >= 0.45:
            level = "similar"
        elif score >= 0.15:
            level = "loosely related"
        else:
            level = "different"
        return {"similarity": round(score, 4), "level": level}

    @staticmethod
    def classify(texts: list[str], labels: list[str], prediction_text: str = "") -> dict:
        if len(texts) != len(labels):
            raise ValueError("texts and labels must contain the same number of items")
        if len(set(labels)) < 2:
            raise ValueError("At least two distinct labels are required")
        vectorizer = TfidfVectorizer(stop_words="english")
        matrix = vectorizer.fit_transform(texts)
        model = LogisticRegression(max_iter=1000)
        model.fit(matrix, labels)
        if not prediction_text:
            return {"success": True, "classes": sorted(set(labels)), "training_samples": len(texts)}
        prediction_matrix = vectorizer.transform([prediction_text])
        predicted = str(model.predict(prediction_matrix)[0])
        probabilities = model.predict_proba(prediction_matrix)[0]
        scores = {str(label): round(float(prob), 4) for label, prob in zip(model.classes_, probabilities)}
        return {"success": True, "prediction": predicted, "probabilities": scores, "classes": sorted(set(labels)), "training_samples": len(texts)}
