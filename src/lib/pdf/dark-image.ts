import sharp from "sharp";

/** Part de pixels sombres au-delà de laquelle une image est une capture en thème sombre. */
const DARK_SHARE = 0.55;
/** Seuil d'un pixel sombre, sur 255 (gris). */
const DARK_PIXEL = 70;

/**
 * Une capture en thème sombre fait un gros pavé noir sur le papier blanc, gourmand en encre et
 * peu lisible imprimé. On la passe en clair : couleurs inversées puis teinte remise en place
 * (rotation de 180°), donc le fond devient blanc, le texte foncé et la lavande reste lavande.
 * Une image claire, ou à moitié sombre (photo, schéma), est rendue telle quelle.
 */
export async function isDarkImage(bytes: Buffer): Promise<boolean> {
  const { data } = await sharp(bytes)
    .flatten({ background: "#ffffff" })
    .greyscale()
    .resize(48, 48, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let dark = 0;
  for (const v of data) if (v < DARK_PIXEL) dark++;
  return dark / data.length >= DARK_SHARE;
}

/** Version claire d'une capture sombre ; toute autre image revient inchangée. */
export async function lightenIfDark(bytes: Buffer, mime: string): Promise<Buffer> {
  try {
    if (!(await isDarkImage(bytes))) return bytes;
    const light = sharp(bytes).negate({ alpha: false }).modulate({ hue: 180 });
    return mime === "image/png"
      ? await light.png({ palette: true, colours: 256, effort: 7 }).toBuffer()
      : await light.jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  } catch (error) {
    console.error("[export PDF] capture sombre non convertie", {
      message: error instanceof Error ? error.message : String(error),
    });
    return bytes;
  }
}
