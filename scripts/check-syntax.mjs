import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const extensions = new Set([".ts", ".tsx"]);
const ignored = new Set(["node_modules", "dist", ".astro", ".turbo"]);
const files = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (extensions.has(path.extname(entry.name)) && !entry.name.endsWith(".d.ts")) files.push(full);
  }
}

for (const dir of ["apps", "packages", "services"]) walk(path.join(root, dir));
let errors = 0;
for (const file of files) {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, kind);
  for (const diagnostic of source.parseDiagnostics) {
    errors++;
    const position = source.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
    console.error(`${path.relative(root, file)}:${position.line + 1}:${position.character + 1} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`);
  }
}
console.log(`Parsed ${files.length} TypeScript files; syntax errors: ${errors}`);
if (errors) process.exit(1);
