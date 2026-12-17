async function requestJson(url, options) {
  const response = await fetch(url, options);
  let payload;

  try {
    payload = await response.json();
  } catch {
    throw new Error("Resposta inválida do serviço de acessibilidade.");
  }

  if (!response.ok || payload.success !== true) {
    throw new Error(payload.error || `Falha ao consultar o serviço (${response.status}).`);
  }

  return payload;
}

export function getPlayerAccessibility(contentId, signal) {
  return requestJson(
    `/api/player/contents/${encodeURIComponent(contentId)}/accessibility`,
    { signal }
  );
}

export function requestPlayerGeneration(contentId, resource) {
  return requestJson(
    `/api/player/contents/${encodeURIComponent(contentId)}/accessibility/${resource}`,
    { method: "POST" }
  );
}

export function getPlayerGenerationRequest(
  requestId,
  currentTime = 0,
  sinceVersion = 0,
  signal
) {
  const query = new URLSearchParams({
    currentTime: String(currentTime),
    sinceVersion: String(sinceVersion),
  });
  return requestJson(
    `/api/player/requests/${encodeURIComponent(requestId)}?${query}`,
    { signal }
  );
}
