import type { BrushPreset, BrushTexture, BrushDynamics } from "../../types/studio";

const groups: Array<{ category: string; names: string[]; base: Partial<BrushDynamics>; tags: string[] }> = [
  { category: "Sketching", names: ["HB Pencil", "2B Pencil", "6B Pencil", "Technical Pencil", "Carpenter Pencil", "Col-Erase Pencil", "Mechanical Pencil", "Graphite Grain", "Soft Sketch", "Hard Sketch", "Drafting Lead", "Gesture Pencil"], base: { sizePressure: .72, opacityPressure: .82, spacing: .16, streamline: .22 }, tags: ["dry", "graphite"] },
  { category: "Inking", names: ["G-Pen", "Maru Pen", "Technical Nib", "Dry Ink", "Brush Pen", "Fine Liner", "Monoline", "Fude Pen", "Comic Inker", "Rough Ink", "Mapping Pen", "Tapered Nib"], base: { sizePressure: .88, opacityPressure: .95, spacing: .08, streamline: .35 }, tags: ["ink", "line"] },
  { category: "Painting", names: ["Oil Paint", "Acrylic", "Opaque Gouache", "Palette Knife", "Impasto", "Flat Bristle", "Round Bristle", "Filbert Brush", "Fan Brush", "Dry Brush", "Heavy Body", "Glazing Brush"], base: { sizePressure: .65, opacityPressure: .72, flowPressure: .8, spacing: .12 }, tags: ["paint", "opaque"] },
  { category: "Watercolor & Wet Mix", names: ["Wet Wash", "Watercolor Bleed", "Salt Texture", "Water Blender", "Granulating Wash", "Round Watercolor", "Edge Bloom", "Backrun", "Transparent Glaze", "Wet Detail"], base: { sizePressure: .5, opacityPressure: .48, flowPressure: .55, spacing: .1 }, tags: ["water", "wet-mix"] },
  { category: "Airbrush & Blending", names: ["Soft Airbrush", "Hard Airbrush", "Noise Airbrush", "Smudge Blender", "Gaussian Softener", "Cloud Spray", "Fine Mist", "Dodge Airbrush", "Burn Airbrush", "Wet Smear"], base: { sizePressure: .35, opacityPressure: .45, flowPressure: .6, spacing: .06 }, tags: ["soft", "blend"] },
  { category: "Charcoal & Pastel", names: ["Vine Charcoal", "Compressed Charcoal", "Willow Charcoal", "Soft Pastel", "Oil Pastel", "Chalk Stick", "Square Chalk", "Conté Crayon", "Dusty Charcoal", "Pastel Blender"], base: { sizePressure: .7, opacityPressure: .7, spacing: .19 }, tags: ["chalk", "toothy"] },
  { category: "Textures & Organics", names: ["Foliage Stamp", "Cloud Texture", "Grunge Texture", "Halftone", "Paper Grain", "Stone Texture", "Wood Grain", "Leaf Scatter", "Fabric Texture", "Sponge Dab"], base: { sizePressure: .45, opacityPressure: .62, jitter: .22, scatter: .35, spacing: .3 }, tags: ["texture", "organic"] },
  { category: "Vector Calligraphic", names: ["Tapered Ink", "Ribbon Stroke", "Chalk Vector", "Variable Width", "Broad Nib", "Copperplate", "Brush Script", "Parallel Lines", "Calligraphy Flex", "Monoline Vector"], base: { sizePressure: .92, opacityPressure: 1, spacing: .04, streamline: .55 }, tags: ["vector", "calligraphy"] },
  { category: "3D Sculpt & Material Stamps", names: ["Normal Bump", "Metallic Paint", "Roughness Map", "Fabric Weave", "Clay Build", "Sculpt Draw", "Crease Stamp", "Porous Stone", "Brushed Metal", "Material Dab"], base: { sizePressure: .65, opacityPressure: .8, spacing: .14 }, tags: ["material", "3d"] },
  { category: "Special Effects & Glow", names: ["Luminance Glow", "Bokeh Lights", "Chromatic Edge", "Spark Scatter", "Star Glint", "Neon Tube", "Lens Flare", "Electric Arc", "Particle Burst"], base: { sizePressure: .5, opacityPressure: .8, jitter: .3, scatter: .5, spacing: .25 }, tags: ["effects", "glow"] }
];

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeTexture(seed: number, kind: "shape" | "grain", size = 64): BrushTexture {
  const random = rng(seed);
  const rgba = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - size / 2) / (size / 2);
      const ny = (y - size / 2) / (size / 2);
      const radius = Math.sqrt(nx * nx + ny * ny);
      const noise = random();
      const alpha = kind === "shape"
        ? Math.pow(Math.max(0, Math.min(1, (1 - radius) * 5)), .7 + random() * 1.8) * (.72 + noise * .28)
        : Math.max(0, Math.min(1, (.58 + (noise - .5) * .72) * (.88 + Math.sin(x * .31 + seed) * .06)));
      const offset = (y * size + x) * 4;
      rgba[offset] = 255;
      rgba[offset + 1] = 255;
      rgba[offset + 2] = 255;
      rgba[offset + 3] = Math.round(alpha * 255);
    }
  }

  return { width: size, height: size, rgba, seamless: kind === "grain" };
}

export function generateDefaultBrushLibrary(): BrushPreset[] {
  const brushes: BrushPreset[] = [];
  let index = 0;

  for (const group of groups) {
    for (const name of group.names) {
      const seed = 0x51a7 + index * 7919;
      const base = group.base;
      const dynamics: BrushDynamics = {
        sizePressure: base.sizePressure ?? .7,
        opacityPressure: base.opacityPressure ?? .8,
        flowPressure: base.flowPressure ?? .7,
        tilt: base.tilt ?? .5,
        rotation: base.rotation ?? .25,
        velocitySize: base.velocitySize ?? .15,
        jitter: base.jitter ?? 0,
        scatter: base.scatter ?? 0,
        streamline: base.streamline ?? .25,
        spacing: base.spacing ?? .12
      };

      brushes.push({
        id: "builtin-" + String(index + 1).padStart(3, "0"),
        name,
        category: group.category,
        source: "builtin",
        shape: makeTexture(seed, "shape"),
        grain: makeTexture(seed + 1, "grain"),
        dynamics,
        size: 24 + (index % 7) * 5,
        opacity: 1,
        flow: .85,
        color: "#202020",
        blendMode: "normal",
        tags: [...group.tags]
      });
      index++;
    }
  }

  if (brushes.length !== 105) {
    throw new Error("Expected exactly 105 default brushes.");
  }
  return brushes;
}

export const BRUSH_CATEGORIES = groups.map(({ category, names }) => ({
  category,
  count: names.length
}));
