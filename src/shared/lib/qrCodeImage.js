import tthQrLogo from "../../assets/logo/tth-logo1.png";

function loadCanvasImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Gambar tidak dapat dimuat."));
    image.src = src;
  });
}

async function addPngPhysicalSize(blob, widthCm, heightCm) {
  const buffer = await blob.arrayBuffer();
  const source = new Uint8Array(buffer);
  const sourceView = new DataView(buffer);
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (
    source.length < 33 ||
    !pngSignature.every((byte, index) => source[index] === byte) ||
    sourceView.getUint32(8, false) !== 13 ||
    String.fromCharCode(...source.subarray(12, 16)) !== "IHDR"
  ) {
    throw new Error("Format PNG QR Code tidak valid.");
  }

  const ihdrEnd = 8 + 12 + sourceView.getUint32(8, false);
  const outputWidth = Math.round((widthCm / 2.54) * 600);
  const outputHeight = Math.round((heightCm / 2.54) * 600);
  const pixelsPerMeterX = Math.round(outputWidth / (widthCm / 100));
  const pixelsPerMeterY = Math.round(outputHeight / (heightCm / 100));
  const chunk = new Uint8Array(21);
  const chunkView = new DataView(chunk.buffer);
  chunkView.setUint32(0, 9, false);
  chunk.set([112, 72, 89, 115], 4);
  chunkView.setUint32(8, pixelsPerMeterX, false);
  chunkView.setUint32(12, pixelsPerMeterY, false);
  chunk[16] = 1;

  let crc = 0xffffffff;
  for (let index = 4; index < 17; index += 1) {
    crc ^= chunk[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  chunkView.setUint32(17, (crc ^ 0xffffffff) >>> 0, false);

  const output = new Uint8Array(source.length + chunk.length);
  output.set(source.subarray(0, ihdrEnd));
  output.set(chunk, ihdrEnd);
  output.set(source.subarray(ihdrEnd), ihdrEnd + chunk.length);
  return new Blob([output], { type: "image/png" });
}

export async function composeQrImageBlob(
  qrBlob,
  {
    nomorAset = "",
    physicalSizeCm = null,
    labelBorder = false,
    assetNumberScale = 1,
  } = {},
) {
  const label = String(nomorAset || "").trim();
  const sourceUrl = URL.createObjectURL(qrBlob);
  try {
    const qrImg = await loadCanvasImage(sourceUrl);
    const logoImg = await loadCanvasImage(tthQrLogo).catch(() => null);

    const qrSize = Math.max(qrImg.naturalWidth || qrImg.width || 256, 400);
    const padding = 16;
    const footerHeight = 64;
    const footerGap = 8;
    const canvasWidth = qrSize + padding * 2;
    const canvasHeight = padding + qrSize + footerGap + footerHeight;
    const outputWidth = physicalSizeCm
      ? Math.round((physicalSizeCm.width / 2.54) * 600)
      : 0;
    const outputHeight = physicalSizeCm
      ? Math.round((physicalSizeCm.height / 2.54) * 600)
      : 0;

    const canvas = document.createElement("canvas");
    canvas.width = physicalSizeCm ? outputWidth : canvasWidth * 2;
    canvas.height = physicalSizeCm ? outputHeight : canvasHeight * 2;

    const ctx = canvas.getContext("2d");
    if (!ctx) return qrBlob;
    if (physicalSizeCm) {
      const margin = Math.round(canvas.height * 0.025);
      const qrSide = canvas.height - margin * 2;
      const gap = Math.round(canvas.height * 0.015);
      const contentLeft = margin + qrSide + gap;
      const contentWidth = canvas.width - margin - contentLeft;
      const contentHeight = canvas.height - margin * 2;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, margin, margin, qrSide, qrSide);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      let logoWidth = 0;
      let logoHeight = 0;
      if (logoImg) {
        const naturalW = logoImg.naturalWidth || logoImg.width || 1024;
        const naturalH = logoImg.naturalHeight || logoImg.height || 607;
        const logoRatio = naturalW / naturalH;
        logoWidth = Math.min(contentWidth, contentHeight * 0.42 * logoRatio);
        logoHeight = logoWidth / logoRatio;
      }

      let fontSize = 0;
      const horizontalTextScale = assetNumberScale > 1 ? 0.75 : 1;
      if (label) {
        fontSize = Math.round(contentHeight * 0.18 * assetNumberScale);
        ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
        while (
          fontSize > 12 &&
          ctx.measureText(label).width * horizontalTextScale > contentWidth
        ) {
          fontSize -= 1;
          ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
        }
      }

      const stackGap = logoImg && label ? Math.round(contentHeight * 0.025) : 0;
      const stackHeight = logoHeight + stackGap + fontSize;
      let stackTop = margin + (contentHeight - stackHeight) / 2;
      if (logoImg) {
        ctx.drawImage(
          logoImg,
          contentLeft,
          stackTop,
          logoWidth,
          logoHeight,
        );
        stackTop += logoHeight + stackGap;
      }
      if (label) {
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#0f172a";
        ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
        ctx.save();
        ctx.translate(contentLeft, stackTop + fontSize / 2);
        ctx.scale(horizontalTextScale, 1);
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
      if (labelBorder) {
        ctx.strokeStyle = "#000000";
        const borderWidth = Math.max(2, Math.round(canvas.height * 0.006));
        const borderInset = Math.round(canvas.height * 0.025);
        ctx.lineWidth = borderWidth;
        ctx.strokeRect(
          borderInset + borderWidth / 2,
          borderInset + borderWidth / 2,
          canvas.width - borderInset * 2 - borderWidth,
          canvas.height - borderInset * 2 - borderWidth,
        );
      }
    } else {
      ctx.scale(2, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, padding, padding, qrSize, qrSize);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const footerCenterY =
        padding + qrSize + footerGap + Math.floor(footerHeight / 2);
      const maxContentWidth = canvasWidth - padding * 2;
      let logoW = 0;
      let logoH = 0;
      if (logoImg) {
        const naturalW = logoImg.naturalWidth || logoImg.width || 1024;
        const naturalH = logoImg.naturalHeight || logoImg.height || 607;
        logoH = footerHeight;
        logoW = Math.round((naturalW / naturalH) * logoH);
      }

      const separatorGap = logoImg && label ? 3 : 0;
      const maxLabelWidth = Math.max(
        60,
        maxContentWidth -
          logoW -
          (separatorGap > 0 ? separatorGap * 2 + 1 : 0),
      );
      let fontSize = 46;
      let labelWidth = 0;
      if (label) {
        ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
        while (fontSize > 11 && ctx.measureText(label).width > maxLabelWidth) {
          fontSize -= 1;
          ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
        }
        labelWidth = ctx.measureText(label).width;
      }
      const separatorWidth = logoImg && label ? separatorGap * 2 + 1 : 0;
      const totalWidth = logoW + separatorWidth + labelWidth;
      let cursorX = Math.round((canvasWidth - totalWidth) / 2);

      if (label) {
        ctx.fillStyle = "#0f172a";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
        ctx.fillText(label, cursorX, footerCenterY);
        cursorX += labelWidth;
      }

      if (logoImg && label) {
        cursorX += separatorGap;
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cursorX + 0.5, footerCenterY - 18);
        ctx.lineTo(cursorX + 0.5, footerCenterY + 18);
        ctx.stroke();
        cursorX += 1 + separatorGap;
      }

      if (logoImg) {
        ctx.drawImage(
          logoImg,
          cursorX,
          Math.round(footerCenterY - logoH / 2),
          logoW,
          logoH,
        );
      }
    }

    const outputBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => {
        if (!result) {
          reject(new Error("Gagal membuat file QR Code."));
          return;
        }
        resolve(result);
      }, "image/png");
    });
    return physicalSizeCm
      ? await addPngPhysicalSize(
          outputBlob,
          physicalSizeCm.width,
          physicalSizeCm.height,
        )
      : outputBlob;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
