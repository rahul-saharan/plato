/**
 * QRCode Component
 *
 * Props:
 *   data        {string}  required  - The URL or text to encode in the QR code
 *   title       {string}  optional  - Label shown below the QR code
 *   description {string}  optional  - Secondary description text
 *   logo        {string}  optional  - Image URL for center logo overlay
 *   size        {number}  optional  - QR code pixel size (default: 200)
 *   accentColor {string}  optional  - Override dot color (default: theme accent #e8831a)
 *
 * Usage:
 *   <QRCode data="https://example.com" title="Scan Me" description="Visit our site" />
 *
 * Dependencies:
 *   npm install qrcode
 *   npm install --save-dev @types/qrcode
 */

import { useEffect, useRef, useState } from "react";
import QRCodeLib from "qrcode";

// ─── Theme ────────────────────────────────────────────────────────────────────

const theme = {
  bgBase:        "#1e2124",
  bgSurface:     "#282b2f",
  bgElevated:    "#33373b",
  bgHover:       "#3e4246",
  accent:        "#e8831a",
  accentHover:   "#d47514",
  accentDim:     "#e8831a1f",
  accentBorder:  "#e8831a47",
  textPrimary:   "#f0f2f4",
  textSecondary: "#b0b6bc",
  textMuted:     "#6b7178",
  border:        "#3a3d42",
  borderLight:   "#4c5057",
} as const;

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface QRCodeProps {
  /** The URL or text to encode. Required. */
  data: string;
  /** Label displayed below the QR code. */
  title?: string;
  /** Secondary muted description text. */
  description?: string;
  /** Image URL to overlay at the center of the QR code. */
  logo?: string;
  /** Canvas size in pixels. Defaults to 200. */
  size?: number;
  /** Override the QR dot color. Defaults to theme accent #e8831a. */
  accentColor?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function QRCode({
  data,
  title,
  description,
  logo,
  size = 200,
  accentColor,
}: QRCodeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const dotColor: string = accentColor ?? theme.accent;

  // Render QR code onto canvas
  useEffect(() => {
    if (!data || !canvasRef.current) return;

    QRCodeLib.toCanvas(canvasRef.current, data, {
      width: size,
      margin: 2,
      color: {
        dark: dotColor,
        light: "#00000000",
      },
      errorCorrectionLevel: logo ? "H" : "M",
    });
  }, [data, size, dotColor, logo]);

  // Draw logo overlay on top of the QR canvas
  useEffect(() => {
    if (!logo || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const logoSize = size * 0.22;
      const x = (size - logoSize) / 2;
      const y = (size - logoSize) / 2;
      const radius = 10;

      ctx.fillStyle = theme.bgSurface;
      ctx.beginPath();
      ctx.roundRect(x - 6, y - 6, logoSize + 12, logoSize + 12, radius);
      ctx.fill();

      ctx.drawImage(img, x, y, logoSize, logoSize);
    };
    img.src = logo;
  }, [logo, size]);

  const handleCopy = (): void => {
    navigator.clipboard.writeText(data).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Syne:wght@600;700&display=swap');

        .qr-card {
          font-family: 'Syne', sans-serif;
          background: ${theme.bgSurface};
          border: 1px solid ${theme.border};
          border-radius: 20px;
          padding: 28px 24px 22px;
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          gap: 0;
          width: fit-content;
          position: relative;
          transition: border-color 0.25s, box-shadow 0.25s;
          box-shadow: 0 4px 24px rgba(0,0,0,0.35);
        }

        .qr-card:hover {
          border-color: ${theme.accentBorder};
          box-shadow: 0 8px 40px rgba(232,131,26,0.10), 0 2px 8px rgba(0,0,0,0.4);
        }

        .qr-canvas-wrap {
          position: relative;
          border-radius: 14px;
          overflow: hidden;
          background: ${theme.bgBase};
          padding: 14px;
          border: 1px solid ${theme.borderLight};
          transition: border-color 0.25s;
        }

        .qr-card:hover .qr-canvas-wrap {
          border-color: ${theme.accentBorder};
        }

        .qr-corner {
          position: absolute;
          width: 18px;
          height: 18px;
          border-color: ${dotColor};
          border-style: solid;
          opacity: 0.7;
        }
        .qr-corner.tl { top: 6px; left: 6px; border-width: 2px 0 0 2px; border-radius: 4px 0 0 0; }
        .qr-corner.tr { top: 6px; right: 6px; border-width: 2px 2px 0 0; border-radius: 0 4px 0 0; }
        .qr-corner.bl { bottom: 6px; left: 6px; border-width: 0 0 2px 2px; border-radius: 0 0 0 4px; }
        .qr-corner.br { bottom: 6px; right: 6px; border-width: 0 2px 2px 0; border-radius: 0 0 4px 0; }

        .qr-info {
          margin-top: 18px;
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
        }

        .qr-title {
          color: ${theme.textPrimary};
          font-size: 15px;
          font-weight: 700;
          letter-spacing: 0.01em;
          text-align: center;
          margin: 0;
          line-height: 1.3;
        }

        .qr-description {
          color: ${theme.textMuted};
          font-size: 12px;
          font-family: 'DM Mono', monospace;
          font-weight: 400;
          text-align: center;
          margin: 0;
          letter-spacing: 0.02em;
          max-width: 220px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .qr-divider {
          width: 100%;
          height: 1px;
          background: ${theme.border};
          margin: 14px 0 12px;
        }

        .qr-actions {
          display: flex;
          gap: 8px;
          width: 100%;
        }

        .qr-btn {
          flex: 1;
          padding: 8px 0;
          border-radius: 10px;
          border: 1px solid ${theme.border};
          background: ${theme.bgElevated};
          color: ${theme.textSecondary};
          font-family: 'DM Mono', monospace;
          font-size: 11px;
          font-weight: 500;
          letter-spacing: 0.05em;
          cursor: pointer;
          transition: all 0.18s;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          text-transform: uppercase;
        }

        .qr-btn:hover {
          background: ${theme.bgHover};
          border-color: ${theme.borderLight};
          color: ${theme.textPrimary};
        }

        .qr-btn.accent {
          background: ${theme.accentDim};
          border-color: ${theme.accentBorder};
          color: ${theme.accent};
        }

        .qr-btn.accent:hover {
          background: ${theme.accent};
          color: #fff;
          border-color: ${theme.accent};
        }

        .qr-badge {
          position: absolute;
          top: -10px;
          right: 16px;
          background: ${dotColor};
          color: #fff;
          font-family: 'DM Mono', monospace;
          font-size: 9px;
          font-weight: 500;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          padding: 3px 9px;
          border-radius: 20px;
        }
      `}</style>

      <div className="qr-card">
        {title && <span className="qr-badge">QR</span>}

        <div className="qr-canvas-wrap">
          <span className="qr-corner tl" />
          <span className="qr-corner tr" />
          <span className="qr-corner bl" />
          <span className="qr-corner br" />
          <canvas ref={canvasRef} />
        </div>

        {(title || description) && (
          <div className="qr-info">
            {title && <p className="qr-title">{title}</p>}
            {description && <p className="qr-description">{description}</p>}
          </div>
        )}

        {/* <div className="qr-divider" /> */}
        {/* <div className="qr-actions">
          <button className="qr-btn accent" onClick={handleCopy}>
            {copied ? (
              <>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Copied
              </>
            ) : (
              <>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                </svg>
                Copy
              </>
            )}
          </button>

          <a
            className="qr-btn"
            href={data}
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none" }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            Open
          </a>
        </div> */}
      </div>
    </>
  );
}