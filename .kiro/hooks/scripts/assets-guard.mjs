// Assets guard.
//   node .kiro/hooks/scripts/assets-guard.mjs   (PreToolUse on file writes and shell commands)
// assets/ holds the pipeline inputs (sheet crops, readings, corrections, OSM, the OIM index, the human
// verification) and stays exactly as delivered. Everything the pipeline computes goes to data/.
import { readHookInput, relToRoot, targetPath, allStrings, block } from "./lib.mjs";

const WRITE_TOOLS = /^(fs_write|fs_append|str_replace|delete_file)$/;
const SHELL_TOOLS = /^(execute_pwsh|execute_bash)$/;
// shell commands that change files there: redirects, removes, moves, writes, in-place edits (reading or copying FROM assets is fine)
const CHANGES = /(>{1,2}\s*\S*assets[\\/])|(\b(rm|del|erase|rmdir|remove-item|ri|mv|move|move-item|mi|set-content|sc|add-content|ac|out-file|new-item|ni|sed\s+-i|truncate)\b[^;|&]*assets[\\/])/i;

const input = readHookInput();
if (!input) process.exit(0);
const tool = String(input.tool_name || "");

if (WRITE_TOOLS.test(tool)) {
  const rel = relToRoot(targetPath(input.tool_input) || "");
  if (rel && /^assets\//i.test(rel)) {
    block(`Assets guard blocked ${tool} on ${rel}: assets/ is the pipeline input and stays as delivered. Write new readings, corrections and every computed file to data/<city>/.`);
  }
} else if (SHELL_TOOLS.test(tool)) {
  const cmd = allStrings(input.tool_input).join("\n");
  if (CHANGES.test(cmd)) {
    block("Assets guard blocked this command: it would change files in assets/, the pipeline input. Write the output to data/<city>/ instead.");
  }
}
