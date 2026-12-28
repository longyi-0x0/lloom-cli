#!/usr/bin/env node
const { readFileSync, realpathSync } = require("node:fs");
const { readFile } = require("node:fs/promises");
const { parseArgs } = require("node:util");
const { check, outline, proposePatch, readDocument, revision } = require("@lonyi/lloom-core");
const { planScene } = require("@lonyi/lloom-scene");
const { renderDrawingSvg, renderPlan } = require("@lonyi/lloom-renderer-svg");

const { compileDrawing, decodeDrawing, encodeDrawing } = require("@lonyi/lloom-drawing");

const usage = "Usage: lloom <check|outline|render|check-drawing|propose> <file> [--target path] [--state id] [--width n] [--height n] [--viewport visible|design] [--format svg|drawing] [--font file] [--operations file]\n       lloom preview --help\n       lloom design pack [--root directory] [--output catalog.json]";
const isDocumentFile = file => file.toLowerCase().endsWith(".lloom");

async function runDesign(args) {
  const { values, positionals: [action, ...extra] } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      root: { type: "string" },
      output: { type: "string" },
    },
  });
  if (values.help) return "Usage: lloom design pack [--root directory] [--output catalog.json]";
  if (action !== "pack" || extra.length) throw new Error(usage);
  const { packDesign } = require("@lonyi/lloom-preview-runner");
  return packDesign({ root: values.root, output: values.output });
}

async function run(args) {
  if (args[0] === "preview") return require("./preview.cjs").runPreview(args.slice(1));
  if (args[0] === "design") return runDesign(args.slice(1));
  const { values, positionals: [command, file, ...extra] } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      target: { type: "string" },
      state: { type: "string" },
      width: { type: "string" },
      height: { type: "string" },
      viewport: { type: "string" },
      format: { type: "string" },
      font: { type: "string" },
      operations: { type: "string" },
    },
  });
  if (values.help) return usage;
  if (!["check", "outline", "render", "propose", "check-drawing"].includes(command) || !file || extra.length) throw new Error(usage);
  if (command === "check-drawing") {
    if (Object.keys(values).length) throw new Error(usage);
    decodeDrawing(await readFile(file, "utf8"));
    return "OK";
  }
  if ((values.format !== undefined || values.font !== undefined) && command !== "render") throw new Error(usage);
  if (!isDocumentFile(file)) throw new Error("设计文件后缀必须为 .lloom：" + file);
  if (command !== "render" && values.viewport !== undefined) throw new Error("--viewport 仅用于 render");
  if (command !== "render" && command !== "check" && values.state !== undefined)
    throw new Error("--state 仅用于 render 或 check");
  const size = {};
  for (const key of ["width", "height"]) {
    if (values[key] === undefined) continue;
    if (command !== "render" && command !== "check") throw new Error("--width 和 --height 仅用于 render 或 check");
    size[key] = Number(values[key]);
    if (!Number.isFinite(size[key]) || size[key] <= 0) throw new Error("--" + key + " 需要正数");
  }
  const id = realpathSync(file);
  const source = await readFile(id, "utf8");
  const { projectDocumentOptions } = await import("@lonyi/lloom-project/node");
  const context = projectDocumentOptions(id, file => readFileSync(file, "utf8"));
  const documentOptions = context.options;
  const document = readDocument(source, undefined, documentOptions);
  const rootRevision = await revision(source);
  const snapshot = context.revision(rootRevision);
  if (command === "propose") {
    if (!values.operations || values.target) throw new Error("propose requires --operations <file>");
    const input = JSON.parse(await readFile(values.operations, "utf8"));
    if (input.baseRevision !== snapshot) throw new Error("文件或依赖已变化，请重新读取并生成提案");
    const proposal = await proposePatch({ ...input, source, baseRevision: rootRevision }, undefined, documentOptions);
    return JSON.stringify({ ...proposal, baseRevision: snapshot }, null, 2);
  }
  if (values.operations) throw new Error("--operations is only available for propose");
  const target = values.target;
  if (command === "render") {
    const options = { ...size, target, state: values.state, viewport: values.viewport };
    if (values.format === "drawing" || (values.format === "svg" && values.font)) {
      const { scene, box } = planScene(document, options);
      const drawing = compileDrawing(scene, box);
      if (values.font) drawing.font = (await readFile(values.font)).toString("base64");
      return values.format === "svg" ? renderDrawingSvg(drawing) : encodeDrawing(drawing);
    }
    if (values.font || (values.format && values.format !== "svg")) throw new Error(usage);
    return renderPlan(document, options).markup;
  }
  const rows = command === "check" ? check(document, target, { ...size, state: values.state }) : outline(document, { target });
  return JSON.stringify({ revision: snapshot, rows }, null, 2);
}

run(process.argv.slice(2)).then(output => {
  if (Buffer.isBuffer(output)) process.stdout.write(output);
  else if (output !== undefined) process.stdout.write(output + "\n");
}).catch(error => {
  process.stderr.write(error.message + "\n");
  process.exitCode = 1;
});
