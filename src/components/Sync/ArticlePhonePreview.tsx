import { type SyntheticEvent, useEffect, useRef, useState } from "react";

export default function ArticlePhonePreview({
  html,
  original,
  onImageError,
  onImageLoad,
  compact = false,
}: {
  html: string;
  original: boolean;
  onImageError: (event: SyntheticEvent<HTMLDivElement>) => void;
  onImageLoad?: (event: SyntheticEvent<HTMLDivElement>) => void;
  compact?: boolean;
}) {
  const [availableWidth, setAvailableWidth] = useState(0);
  const [availableHeight, setAvailableHeight] = useState(window.innerHeight);
  const stageRef = useRef<HTMLDivElement>(null);
  const scale = Math.max(
    0.1,
    Math.min(
      0.72,
      (availableHeight * (compact ? 0.85 : 1) - (compact ? 235 : 190)) / 872,
      availableWidth ? (availableWidth - 16) / 413 : 0.72,
    ),
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(stage);
    const handleResize = () => setAvailableHeight(window.innerHeight);
    window.addEventListener("resize", handleResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <div className="article-phone-preview">
      <div className="article-phone-stage" ref={stageRef}>
        <div className="article-phone" style={{ width: 413, zoom: scale }}>
          <div className="article-phone-screen" style={{ width: 393, height: 852 }}>
            <div className="article-phone-status" aria-hidden="true">
              <span>9:41</span>
              <span className="article-phone-camera" />
              <span>● ▰</span>
            </div>
            <div
              data-article-preview
              className={`article-phone-content${original ? " md-preview" : ""}`}
              role="region"
              aria-label={chrome.i18n.getMessage("articlePreviewContent")}
              onErrorCapture={onImageError}
              onLoadCapture={onImageLoad}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need to scroll the article preview
              tabIndex={0}
              dangerouslySetInnerHTML={{ __html: html }}
            />
            <div className="article-phone-bottom" aria-hidden="true">
              <span />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
