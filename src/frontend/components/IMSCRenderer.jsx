
import { useEffect, useRef } from "react";
import imsc from "imsc/dist/imsc.all.min.js";

const STYLE_ATTRIBUTES = {
  fontFamily: "fontFamily",
  color: "color",
  backgroundColor: "backgroundColor",
  fontWeight: "fontWeight",
  fontSize: "fontSize",
  textAlign: "textAlign",
  lineHeight: "lineHeight",
  letterSpacing: "letterSpacing",
  fontStyle: "fontStyle",
  textDecoration: "textDecoration",
  textOutline: "textOutline",
  textShadow: "textShadow",
};

const REGION_ATTRIBUTES = {
  origin: "origin",
  extent: "extent",
  displayAlign: "displayAlign",
  textAlign: "textAlign",
  writingMode: "writingMode",
  overflow: "overflow",
};

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toXmlId(value) {
  return String(value).replace(/[^a-zA-Z0-9_.-]/g, "_") || "style";
}

function secondsToTtmlTime(seconds) {
  const milliseconds = Math.round(seconds * 1000);
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const wholeSeconds = Math.floor((milliseconds % 60_000) / 1000);
  const fractionalMilliseconds = milliseconds % 1000;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(wholeSeconds).padStart(2, "0")}.${String(fractionalMilliseconds).padStart(3, "0")}`;
}

function captionDataToTtml(captionData) {
  const styles = Object.entries(captionData.styles || {});
  const regions = Object.entries(captionData.regions || {});
  const styleIds = new Map(styles.map(([key, style]) => [key, toXmlId(style.id || key)]));
  const regionIds = new Map(regions.map(([key, region]) => [key, toXmlId(region.id || key)]));
  const styleAttributes = (style) =>
    Object.entries(STYLE_ATTRIBUTES)
      .filter(([key]) => style[key] !== undefined && style[key] !== null)
      .map(([key, attribute]) => ` tts:${attribute}="${escapeXml(style[key])}"`)
      .join("");
  const regionAttributes = (region) =>
    Object.entries(REGION_ATTRIBUTES)
      .filter(([key]) => region[key] !== undefined && region[key] !== null)
      .map(([key, attribute]) => ` tts:${attribute}="${escapeXml(region[key])}"`)
      .join("");
  const styleXml = styles
    .map(
      ([key, style]) =>
        `<style xml:id="${styleIds.get(key)}"${styleAttributes(style)}/>`
    )
    .join("");
  const regionXml = regions
    .map(
      ([key, region]) =>
        `<region xml:id="${regionIds.get(key)}"${regionAttributes(region)}/>`
    )
    .join("");
  const subtitleXml = (captionData.subtitles || [])
    .filter(
      (subtitle) =>
        Number.isFinite(subtitle.begin) &&
        Number.isFinite(subtitle.end) &&
        subtitle.begin >= 0 &&
        subtitle.end > subtitle.begin
    )
    .map((subtitle) => {
      const style = captionData.styles?.[subtitle.style] || {};
      const styleId = styleIds.get(subtitle.style);
      const regionId = regionIds.get(subtitle.region);
      const styleAttribute = styleId ? ` style="${styleId}"` : "";
      const regionAttribute = regionId ? ` region="${regionId}"` : "";
      const backgroundColor =
        subtitle.backgroundColor || style.backgroundColor || "#000000";
      const text = String(subtitle.text || "")
        .split(/\r\n?|\n/)
        .map(escapeXml)
        .join("<br/>");

      return `<div${regionAttribute}><p begin="${secondsToTtmlTime(subtitle.begin)}" end="${secondsToTtmlTime(subtitle.end)}"${styleAttribute}><span tts:backgroundColor="${escapeXml(backgroundColor)}">${text}</span></p></div>`;
    })
    .join("");

  return `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:tts="http://www.w3.org/ns/ttml#styling" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xml:lang="${escapeXml(captionData.metadata?.language || "pt-BR")}" ttp:timeBase="media"><head><styling>${styleXml}</styling><layout>${regionXml}</layout></head><body>${subtitleXml}</body></tt>`;
}

export default function IMSCRenderer({ captionUrl, captionData, videoRef }) {
  const subtitlesContainerRef = useRef(null);
  const ttmlDocRef = useRef(null);

  useEffect(() => {
    const video = videoRef?.current;
    const container = subtitlesContainerRef.current;

    if (!video || !container) return;

    // Limpa as legendas quando não houver arquivo selecionado.
    if (!captionUrl && !captionData) {
      container.innerHTML = "";
      ttmlDocRef.current = null;
      return;
    }

    let isMounted = true;

    // Renderiza a legenda correspondente ao tempo atual do vídeo.
    const renderCaptions = () => {
      if (!isMounted) return;

      try {
        const currentTime = video.currentTime;

        if (!ttmlDocRef.current) return;
        const isd = imsc.generateISD(
          ttmlDocRef.current,
          currentTime
        );

        container.innerHTML = "";

        imsc.renderHTML(isd, container);
      } catch (error) {
        console.error(
          "Erro ao renderizar legenda TTML:",
          error
        );
      }
    };

    // Carrega e interpreta o arquivo TTML.
    const loadCaptions = async () => {
      try {
        if (captionData) {
          ttmlDocRef.current = imsc.fromXML(captionDataToTtml(captionData));
          renderCaptions();
          return;
        }

        const response = await fetch(captionUrl);

        if (!response.ok) {
          throw new Error(
            `Não foi possível carregar a legenda: ${response.status}`
          );
        }

        const xmlString = await response.text();

        if (!isMounted) return;

        ttmlDocRef.current = imsc.fromXML(xmlString);

        renderCaptions();
      } catch (error) {
        console.error("Erro ao carregar arquivo TTML:", error);
      }
    };

    // Atualiza as legendas durante a reprodução e navegação no vídeo.
    video.addEventListener("timeupdate", renderCaptions);
    video.addEventListener("seeked", renderCaptions);

    loadCaptions();

    return () => {
      isMounted = false;

      video.removeEventListener("timeupdate", renderCaptions);
      video.removeEventListener("seeked", renderCaptions);

      ttmlDocRef.current = null;
      container.replaceChildren();
    };
  }, [captionData, captionUrl, videoRef]);

  return (
    <div
      ref={subtitlesContainerRef}
      className="imsc-caption-container"
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 2,
      }}
    />
  );
}
