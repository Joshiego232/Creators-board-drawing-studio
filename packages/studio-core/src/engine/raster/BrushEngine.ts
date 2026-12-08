import type { BrushPreset, Point2D } from "../../types/studio";

const VERTEX_SHADER = [
  "#version 300 es",
  "in vec2 p;",
  "in vec2 uv;",
  "out vec2 v;",
  "void main() {",
  "  v = uv;",
  "  gl_Position = vec4(p, 0.0, 1.0);",
  "}"
].join("\n");

const BRUSH_FRAGMENT_SHADER = [
  "#version 300 es",
  "precision highp float;",
  "in vec2 v;",
  "uniform sampler2D shapeTex;",
  "uniform sampler2D grainTex;",
  "uniform vec4 ink;",
  "uniform float alpha;",
  "out vec4 outColor;",
  "void main() {",
  "  float shapeAlpha = texture(shapeTex, v).a;",
  "  float grainAlpha = texture(grainTex, v).a;",
  "  float finalAlpha = shapeAlpha * mix(0.72, 1.0, grainAlpha) * alpha * ink.a;",
  "  outColor = vec4(ink.rgb * finalAlpha, finalAlpha);",
  "}"
].join("\n");

const COPY_FRAGMENT_SHADER = [
  "#version 300 es",
  "precision highp float;",
  "in vec2 v;",
  "uniform sampler2D imageTex;",
  "out vec4 outColor;",
  "void main() {",
  "  outColor = texture(imageTex, v);",
  "}"
].join("\n");

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("WebGL shader allocation failed.");

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) ?? "Shader compilation failed.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string
): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error("WebGL program allocation failed.");

  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);

  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) ?? "WebGL program linking failed.";
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

function catmullRom(a: Point2D, b: Point2D, c: Point2D, d: Point2D, t: number): Point2D {
  const t2 = t * t;
  const t3 = t2 * t;
  const interpolate = (p0: number, p1: number, p2: number, p3: number) =>
    .5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);

  return {
    x: interpolate(a.x, b.x, c.x, d.x),
    y: interpolate(a.y, b.y, c.y, d.y),
    pressure: interpolate(a.pressure, b.pressure, c.pressure, d.pressure),
    tiltX: interpolate(a.tiltX, b.tiltX, c.tiltX, d.tiltX),
    tiltY: interpolate(a.tiltY, b.tiltY, c.tiltY, d.tiltY),
    twist: interpolate(a.twist, b.twist, c.twist, d.twist),
    time: interpolate(a.time, b.time, c.time, d.time)
  };
}

const QUAD = new Float32Array([
  -1, -1, 0, 0,
   1, -1, 1, 0,
  -1,  1, 0, 1,
  -1,  1, 0, 1,
   1, -1, 1, 0,
   1,  1, 1, 1
]);

export class BrushEngine {
  private readonly gl: WebGL2RenderingContext;
  private readonly brushProgram: WebGLProgram;
  private readonly copyProgram: WebGLProgram;
  private readonly buffer: WebGLBuffer;
  private readonly shapeTexture: WebGLTexture;
  private readonly grainTexture: WebGLTexture;
  private readonly snapshotTexture: WebGLTexture;
  private readonly brushPosition: number;
  private readonly brushUv: number;
  private readonly copyPosition: number;
  private readonly copyUv: number;
  private readonly inkUniform: WebGLUniformLocation;
  private readonly alphaUniform: WebGLUniformLocation;
  private readonly copySamplerUniform: WebGLUniformLocation;
  private readonly shapeSamplerUniform: WebGLUniformLocation;
  private readonly grainSamplerUniform: WebGLUniformLocation;
  private points: Point2D[] = [];
  private activePointer = false;
  private brush: BrushPreset | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true
    });
    if (!gl) throw new Error("WebGL2 is unavailable on this device.");
    this.gl = gl;

    this.brushProgram = createProgram(gl, VERTEX_SHADER, BRUSH_FRAGMENT_SHADER);
    this.copyProgram = createProgram(gl, VERTEX_SHADER, COPY_FRAGMENT_SHADER);

    const buffer = gl.createBuffer();
    const shapeTexture = gl.createTexture();
    const grainTexture = gl.createTexture();
    const snapshotTexture = gl.createTexture();

    if (!buffer || !shapeTexture || !grainTexture || !snapshotTexture) {
      throw new Error("WebGL resource allocation failed.");
    }

    this.buffer = buffer;
    this.shapeTexture = shapeTexture;
    this.grainTexture = grainTexture;
    this.snapshotTexture = snapshotTexture;

    this.brushPosition = gl.getAttribLocation(this.brushProgram, "p");
    this.brushUv = gl.getAttribLocation(this.brushProgram, "uv");
    this.copyPosition = gl.getAttribLocation(this.copyProgram, "p");
    this.copyUv = gl.getAttribLocation(this.copyProgram, "uv");

    const ink = gl.getUniformLocation(this.brushProgram, "ink");
    const alpha = gl.getUniformLocation(this.brushProgram, "alpha");
    const shapeSampler = gl.getUniformLocation(this.brushProgram, "shapeTex");
    const grainSampler = gl.getUniformLocation(this.brushProgram, "grainTex");
    const copySampler = gl.getUniformLocation(this.copyProgram, "imageTex");

    if (ink === null || alpha === null || shapeSampler === null || grainSampler === null || copySampler === null) {
      throw new Error("A required WebGL uniform could not be located.");
    }

    this.inkUniform = ink;
    this.alphaUniform = alpha;
    this.shapeSamplerUniform = shapeSampler;
    this.grainSamplerUniform = grainSampler;
    this.copySamplerUniform = copySampler;

    gl.useProgram(this.brushProgram);
    gl.uniform1i(this.shapeSamplerUniform, 0);
    gl.uniform1i(this.grainSamplerUniform, 1);

    gl.bindTexture(gl.TEXTURE_2D, this.snapshotTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.resize();
  }

  setBrush(brush: BrushPreset): void {
    this.brush = brush;
    this.uploadBrushTexture(this.shapeTexture, brush.shape.width, brush.shape.height, brush.shape.rgba, 0);
    this.uploadBrushTexture(this.grainTexture, brush.grain.width, brush.grain.height, brush.grain.rgba, 1);
  }

  private uploadBrushTexture(
    texture: WebGLTexture,
    width: number,
    height: number,
    data: Uint8Array,
    unit: number
  ): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * pixelRatio));
    const height = Math.max(1, Math.round(rect.height * pixelRatio));
    const previousWidth = this.canvas.width;
    const previousHeight = this.canvas.height;

    if (width === previousWidth && height === previousHeight) return;

    const hadSurface = previousWidth > 0 && previousHeight > 0;
    if (hadSurface) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, this.snapshotTexture);
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, previousWidth, previousHeight, 0);
    }

    this.canvas.width = width;
    this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);

    if (hadSurface) this.drawSnapshot();
  }

  private drawSnapshot(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.useProgram(this.copyProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(this.copyPosition);
    gl.vertexAttribPointer(this.copyPosition, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(this.copyUv);
    gl.vertexAttribPointer(this.copyUv, 2, gl.FLOAT, false, 16, 8);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.snapshotTexture);
    gl.uniform1i(this.copySamplerUniform, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  begin(event: PointerEvent): void {
    this.activePointer = true;
    this.points = [];
    this.canvas.setPointerCapture(event.pointerId);
    this.addPoint(event);
  }

  move(event: PointerEvent): void {
    if (this.activePointer) this.addPoint(event);
  }

  end(event: PointerEvent): void {
    if (!this.activePointer) return;
    this.addPoint(event);
    this.releasePointer(event.pointerId);
  }

  cancel(event: PointerEvent): void {
    if (!this.activePointer) return;
    this.releasePointer(event.pointerId);
  }

  private releasePointer(pointerId: number): void {
    this.activePointer = false;
    this.points = [];
    if (this.canvas.hasPointerCapture(pointerId)) {
      this.canvas.releasePointerCapture(pointerId);
    }
  }

  private addPoint(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const scale = this.canvas.width / Math.max(1, rect.width);
    const previous = this.points.at(-1);
    const streamline = this.brush?.dynamics.streamline ?? 0;
    const raw: Point2D = {
      x: (event.clientX - rect.left) * scale,
      y: (event.clientY - rect.top) * scale,
      pressure: event.pressure > 0 ? event.pressure : .5,
      tiltX: event.tiltX,
      tiltY: event.tiltY,
      twist: event.twist,
      time: event.timeStamp
    };

    const point = previous
      ? {
          ...raw,
          x: previous.x + (raw.x - previous.x) * (1 - streamline * .72),
          y: previous.y + (raw.y - previous.y) * (1 - streamline * .72)
        }
      : raw;

    this.points.push(point);

    if (this.points.length === 1) {
      this.stamp(point);
      return;
    }

    const length = this.points.length;
    const a = this.points[Math.max(0, length - 3)]!;
    const b = this.points[length - 2]!;
    const c = this.points[length - 1]!;
    for (let step = 1; step <= 5; step++) {
      this.stamp(catmullRom(a, b, c, raw, step / 5));
    }
  }

  private stamp(point: Point2D): void {
    const brush = this.brush;
    if (!brush) return;

    const gl = this.gl;
    const pressure = Math.max(.05, point.pressure);
    const diameter = brush.size * (1 - brush.dynamics.sizePressure + brush.dynamics.sizePressure * pressure);
    const halfWidth = diameter / this.canvas.width;
    const halfHeight = diameter / this.canvas.height;
    const x = point.x / this.canvas.width * 2 - 1;
    const y = 1 - point.y / this.canvas.height * 2;
    const vertices = new Float32Array([
      x - halfWidth, y - halfHeight, 0, 0,
      x + halfWidth, y - halfHeight, 1, 0,
      x - halfWidth, y + halfHeight, 0, 1,
      x - halfWidth, y + halfHeight, 0, 1,
      x + halfWidth, y - halfHeight, 1, 0,
      x + halfWidth, y + halfHeight, 1, 1
    ]);

    const color = Number.parseInt(brush.color.replace("#", ""), 16);
    gl.useProgram(this.brushProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(this.brushPosition);
    gl.vertexAttribPointer(this.brushPosition, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(this.brushUv);
    gl.vertexAttribPointer(this.brushUv, 2, gl.FLOAT, false, 16, 8);
    gl.uniform4f(
      this.inkUniform,
      ((color >> 16) & 255) / 255,
      ((color >> 8) & 255) / 255,
      (color & 255) / 255,
      1
    );
    gl.uniform1f(
      this.alphaUniform,
      brush.opacity * (1 - brush.dynamics.opacityPressure + brush.dynamics.opacityPressure * pressure)
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shapeTexture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.grainTexture);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  clear(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    this.gl.clearColor(0, 0, 0, 0);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  exportDataUrl(): string {
    return this.canvas.toDataURL("image/png");
  }

  async loadImage(dataUrl: string): Promise<void> {
    const image = new Image();
    image.decoding = "async";
    image.src = dataUrl;
    await image.decode();

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.snapshotTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    this.drawSnapshot();
  }

  dispose(): void {
    this.gl.deleteBuffer(this.buffer);
    this.gl.deleteTexture(this.shapeTexture);
    this.gl.deleteTexture(this.grainTexture);
    this.gl.deleteTexture(this.snapshotTexture);
    this.gl.deleteProgram(this.brushProgram);
    this.gl.deleteProgram(this.copyProgram);
  }
}
