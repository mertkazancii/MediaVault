import React, { useState } from "react";
import { Image as ImageIcon, Play } from "lucide-react";
import { getMediaUrl, getThumbUrl } from "../utils/constants";

export const ImageThumb = React.memo(function ImageThumb({ path, className = "" }) {
  const [failed, setFailed] = useState(false);
  const [fallbackToFull, setFallbackToFull] = useState(false);

  if (!path || failed) {
    return (
      <div className={`lazy-thumb ${className}`}>
        <div className="asset-loading">
          <ImageIcon size={26} />
        </div>
      </div>
    );
  }

  const src = fallbackToFull ? getMediaUrl(path) : getThumbUrl(path);

  return (
    <div className={`lazy-thumb ${className}`}>
      <img
        className="thumb-media"
        src={src}
        loading="lazy"
        decoding="async"
        draggable="false"
        alt=""
        onError={() => {
          if (!fallbackToFull) setFallbackToFull(true);
          else setFailed(true);
        }}
      />
    </div>
  );
});

export const VideoThumb = React.memo(function VideoThumb({ path, className = "" }) {
  const [failed, setFailed] = useState(false);

  if (!path || failed) {
    return (
      <div className={`lazy-thumb ${className}`}>
        <div className="file-thumb">
          <Play size={30} />
          <span>VIDEO</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`lazy-thumb ${className}`}>
      <img
        className="thumb-media"
        src={getThumbUrl(path)}
        loading="lazy"
        decoding="async"
        draggable="false"
        alt=""
        onError={() => setFailed(true)}
      />
      <span className="video-badge" aria-hidden="true">
        <Play size={11} fill="currentColor" />
      </span>
    </div>
  );
});
