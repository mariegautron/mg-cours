import type { PdfImage } from "@/lib/pdf/image-size";
import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";

import { PDF_MONO } from "@/lib/pdf/document-fonts";
import { parseMarkdown, type Block, type InlineRun, type ListBlock } from "@/lib/pdf/markdown";
import { pdfText } from "@/lib/pdf/pdf-text";
import { PDF_COLORS as C } from "@/lib/pdf/theme";

/** Nom de fichier → image en URI de données (voir `src/lib/pdf/images.ts`, serveur). */
export type ImageMap = Record<string, PdfImage>;

/** Nom de fichier visé par une image Markdown (dernier segment, décodé). */
function imageName(src: string): string {
  const last = src.split(/[?#]/)[0].split("/").pop() ?? "";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

const styles = StyleSheet.create({
  figure: { marginVertical: 6, alignItems: "center" },
  caption: { marginTop: 3, fontSize: 8.5, color: C.mute, textAlign: "center" },
  // Toujours plus petits que le titre de la fiche (13 pt) : la hiérarchie reste lisible.
  h1: { fontSize: 12, fontWeight: 700, marginTop: 9, marginBottom: 3 },
  h2: { fontSize: 11, fontWeight: 700, marginTop: 8, marginBottom: 3 },
  h3: { fontWeight: 700, marginTop: 6, marginBottom: 2 },
  h4: { fontWeight: 600, fontSize: 9.5, marginTop: 5, marginBottom: 2 },
  p: { marginBottom: 5 },
  li: { flexDirection: "row", marginBottom: 2, marginLeft: 6 },
  bullet: { width: 14 },
  box: {
    width: 8,
    height: 8,
    marginTop: 2,
    marginRight: 6,
    borderWidth: 0.8,
    borderColor: C.ink,
    fontSize: 7,
    lineHeight: 1,
    textAlign: "center",
  },
  muted: { color: C.mute },
  code: {
    fontFamily: PDF_MONO,
    fontSize: 9,
    backgroundColor: "#f6f5f9",
    borderLeftWidth: 2.5,
    borderLeftColor: "#c9c1f5",
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 6,
  },
  quote: {
    marginLeft: 8,
    paddingLeft: 6,
    borderLeftWidth: 2,
    borderLeftColor: C.rule,
    color: C.mute,
  },
  hr: { borderTopWidth: 0.8, borderTopColor: C.line, marginVertical: 8 },
  // Encadré (Notion, « Astuce ») : filet lavande, fond très clair.
  callout: {
    marginBottom: 6,
    paddingTop: 5,
    paddingBottom: 1,
    paddingHorizontal: 9,
    borderLeftWidth: 3,
    borderLeftColor: C.lav,
    backgroundColor: C.soft,
  },
  // Tableau : filets horizontaux seulement, en-tête teinté souligné de lavande.
  table: { marginBottom: 7, fontSize: 9.5 },
  tr: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: C.line },
  th: {
    flex: 1,
    paddingVertical: 4,
    paddingHorizontal: 5,
    fontWeight: 700,
    backgroundColor: C.tint,
  },
  td: { flex: 1, paddingVertical: 4, paddingHorizontal: 5 },
});

const HEADING_STYLE = {
  1: styles.h1,
  2: styles.h2,
  3: styles.h3,
  4: styles.h4,
  5: styles.h4,
  6: styles.h4,
} as const;

/** Morceaux d'une ligne : le gras et l'italique s'ajoutent au style du parent (titre, en-tête). */
function Runs({ runs }: { runs: InlineRun[] }) {
  return (
    <>
      {runs.map((r, i) =>
        "break" in r ? (
          <Text key={i}>{"\n"}</Text>
        ) : (
          <Text
            key={i}
            style={{
              ...(r.code ? { fontFamily: PDF_MONO, fontSize: 9 } : {}),
              ...(r.bold ? { fontWeight: 700 } : {}),
              ...(r.italic ? { fontStyle: "italic" } : {}),
            }}
          >
            {pdfText(r.href ? `${r.text} (${r.href})` : r.text)}
          </Text>
        ),
      )}
    </>
  );
}

function ListItemsView({ block, depth }: { block: ListBlock; depth: number }) {
  return (
    <View>
      {block.items.map((item, i) => (
        <View key={i}>
          <View style={[styles.li, { marginLeft: 6 + depth * 12 }]} wrap={false}>
            {item.checked !== null ? (
              // Case dessinée : aucune police ne garantit les glyphes ☐ / ☑.
              <Text style={styles.box}>{item.checked ? "✓" : " "}</Text>
            ) : (
              <Text style={styles.bullet}>
                {block.ordered ? `${(block.start ?? 1) + i}.` : "•"}
              </Text>
            )}
            <Text style={{ flex: 1 }}>
              <Runs runs={item.runs} />
            </Text>
          </View>
          {item.children.map((child, j) => (
            <ListItemsView key={j} block={child} depth={depth + 1} />
          ))}
        </View>
      ))}
    </View>
  );
}

function BlockView({ block, images }: { block: Block; images?: ImageMap }) {
  switch (block.type) {
    case "heading":
      return (
        <Text style={HEADING_STYLE[block.level]} minPresenceAhead={40}>
          <Runs runs={block.runs} />
        </Text>
      );
    case "paragraph":
      return (
        <Text style={styles.p}>
          <Runs runs={block.runs} />
        </Text>
      );
    case "list":
      return <ListItemsView block={block} depth={0} />;
    case "code":
      return <Text style={styles.code}>{pdfText(block.text)}</Text>;
    case "image": {
      const image = images?.[imageName(block.src)];
      if (!image) {
        return (
          <Text style={[styles.p, styles.muted]}>
            [Image{block.alt ? ` : ${pdfText(block.alt)}` : ""}]
          </Text>
        );
      }
      return (
        <View style={styles.figure} wrap={false}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- composant PDF : la légende ci-dessous porte le texte alternatif */}
          <Image src={image.src} style={{ width: image.width, height: image.height }} />
          {block.alt ? <Text style={styles.caption}>{pdfText(block.alt)}</Text> : null}
        </View>
      );
    }
    case "quote":
      return (
        <Text style={[styles.p, styles.quote]}>
          <Runs runs={block.runs} />
        </Text>
      );
    case "hr":
      return <View style={styles.hr} />;
    case "table": {
      // Le tableau peut se couper entre deux pages (un tableau plus long qu'une page faisait se
      // chevaucher tout le texte) ; une ligne, elle, reste entière.
      const align = (j: number) => ({ textAlign: block.align[j] ?? "left" }) as const;
      return (
        <View style={styles.table}>
          {/* En-tête répété en haut de chaque page où le tableau continue. */}
          <View
            style={[styles.tr, { borderBottomWidth: 1.2, borderBottomColor: C.lav }]}
            wrap={false}
            minPresenceAhead={30}
            fixed
          >
            {block.header.map((cell, i) => (
              <View key={i} style={styles.th}>
                <Text style={align(i)}>
                  <Runs runs={cell} />
                </Text>
              </View>
            ))}
          </View>
          {block.rows.map((row, i) => (
            <View key={i} style={styles.tr} wrap={false}>
              {row.map((cell, j) => (
                <View key={j} style={styles.td}>
                  <Text style={align(j)}>
                    <Runs runs={cell} />
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      );
    }
    case "callout":
      return (
        <View style={styles.callout}>
          {block.blocks.map((b, i) => (
            <BlockView key={i} block={b} images={images} />
          ))}
        </View>
      );
  }
}

/** Texte Markdown (ressources, sujets d'évaluation) rendu en blocs PDF. */
export function MarkdownPdf({ source, images }: { source: string; images?: ImageMap }) {
  return (
    <>
      {parseMarkdown(source).map((b, i) => (
        <BlockView key={i} block={b} images={images} />
      ))}
    </>
  );
}
