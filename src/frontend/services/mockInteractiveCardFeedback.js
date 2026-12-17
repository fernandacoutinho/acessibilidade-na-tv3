const STORAGE_KEY = "tv3-interactive-card-feedback";

export function saveMockInteractiveCardFeedback(feedback) {
  const savedFeedback = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
  if (!Array.isArray(savedFeedback)) {
    throw new Error("O armazenamento local de feedback está inválido.");
  }

  const existingIndex = savedFeedback.findIndex((item) => item.id === feedback.id);
  if (existingIndex === -1) {
    savedFeedback.push(feedback);
  } else {
    savedFeedback[existingIndex] = feedback;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedFeedback));
}
