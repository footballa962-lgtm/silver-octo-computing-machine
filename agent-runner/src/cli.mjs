#!/usr/bin/env node
import { parseCommand } from '../../shared/parser.mjs';
import { executePlan } from './execute.mjs';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Lightning local runner

Usage
  node src/cli.mjs --dry-run "open Notes and type hello world"
  node src/cli.mjs --execute "open Notes"

Without --execute the command is planned and not performed.
Real clicks and typing need OS permission (Accessibility on macOS,
xdotool on Linux). See README.md.
`);
  process.exit(0);
}

const execute = args.includes('--execute');
const command = args.filter((arg) => arg !== '--execute' && arg !== '--dry-run').join(' ').trim();

if (!command) {
  console.error('Give a command. Try: node src/cli.mjs --dry-run "open Notes"');
  process.exit(1);
}

const parsed = parseCommand(command);
if (!parsed.actions.length) {
  console.log(JSON.stringify({ ok: false, command, ...parsed }, null, 2));
  process.exit(1);
}

const results = await executePlan(parsed.actions, {
  dryRun: !execute,
  platform: process.platform,
});
const blocked = results.some((item) => item.status === 'blocked' || item.status === 'error');
const payload = {
  ok: !blocked,
  dryRun: !execute,
  command,
  warnings: parsed.warnings,
  actions: parsed.actions,
  results,
};
console.log(JSON.stringify(payload, null, 2));
if (!execute) console.error('Dry run only. Pass --execute to perform real actions.');
process.exit(blocked ? 2 : 0);
